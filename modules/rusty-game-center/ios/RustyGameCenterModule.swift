import ExpoModulesCore
import GameKit
import UIKit

private final class DashboardDelegate: NSObject, GKGameCenterControllerDelegate {
  func gameCenterViewControllerDidFinish(_ controller: GKGameCenterViewController) {
    controller.dismiss(animated: true)
  }
}

/// Game Center for Rusty Mechs, adapted from the Rites Below module.
///
/// - Sign-in UI is shown only after the player taps a Game Center control.
/// - Each player's best unsent score per board is kept in UserDefaults and retried.
/// - Recurring scores are bound to Apple's current occurrence (start + duration).
/// - Each score carries a 64-bit build code in the leaderboard `context`, so other
///   players can load and fight that machine without a server.
public final class RustyGameCenterModule: Module {
  private let dashboardDelegate = DashboardDelegate()
  private var started = false
  private var signIn: UIViewController?
  /// When the player last tapped while no sign-in controller was available.
  private var signInRequested: Date?
  private var sending = Set<String>()
  private var delayed = Set<String>()
  private var expired = Set<String>()

  // GameKit callbacks can arrive on any queue. Keep all mutable state on main.
  public func definition() -> ModuleDefinition {
    Name("RustyGameCenter")
    Events("changed")

    AsyncFunction("connect") { () -> Void in
      if !self.started {
        self.started = true
        self.authenticate()
      }
      self.flush()
    }.runOnQueue(.main)

    /// Returns "dashboard", "signIn", "requested" (GameKit asked for a fresh
    /// sign-in sheet; it appears when ready) or "unavailable".
    AsyncFunction("open") { () -> String in
      if !GKLocalPlayer.local.isAuthenticated {
        if let login = self.signIn, let host = self.presentableHost() {
          // A GameKit sign-in controller is single-use. Drop it once shown; the
          // next tap re-runs authentication instead of waiting for a relaunch.
          self.signIn = nil
          host.present(login, animated: true)
          return "signIn"
        }
        guard self.started else { return "unavailable" }
        self.signInRequested = Date()
        self.authenticate()
        return "requested"
      }
      guard let host = self.presentableHost() else { return "unavailable" }
      self.flush()
      let dashboard = GKGameCenterViewController(state: .leaderboards)
      dashboard.gameCenterDelegate = self.dashboardDelegate
      host.present(dashboard, animated: true)
      return "dashboard"
    }.runOnQueue(.main)

    AsyncFunction("currentPlayer") { () -> String in
      self.playerID ?? ""
    }.runOnQueue(.main)

    /// `build` is the 16-digit hex build code stored as the score context.
    AsyncFunction("record") { (score: Int, build: String, deadlines: [String: Double], player: String) -> Void in
      guard score > 0, !player.isEmpty, player == self.playerID, let context = Self.context(build) else { return }
      self.expired.remove(player)
      var scores = self.pending(player)
      let now = Date().timeIntervalSince1970
      for (board, end) in deadlines {
        guard end == 0 || end > now else { continue }
        // Keep the build that earned the best score; ties keep the earlier build.
        if let best = scores[board]?["score"], best >= score { continue }
        scores[board] = ["score": score, "end": Int(end), "context": context]
      }
      self.save(scores, player)
      self.flush()
    }.runOnQueue(.main)

    AsyncFunction("status") { () -> String in
      guard let player = self.playerID else { return "signedOut" }
      let scores = self.pending(player)
      if scores.keys.contains(where: { self.delayed.contains(player + "/" + $0) }) { return "delayed" }
      if !scores.isEmpty { return "pending" }
      return self.expired.contains(player) ? "expired" : "ready"
    }.runOnQueue(.main)

    /// Loads a page of entries with their build codes for rival inspection.
    /// `scope` is "global" or "friends". Ranks start at 1.
    AsyncFunction("entries") { (board: String, scope: String, start: Int, length: Int, promise: Promise) in
      guard let player = self.playerID else { return promise.resolve(["status": "signedOut"]) }
      let load = {
        GKLeaderboard.loadLeaderboards(IDs: [board]) { boards, _ in
          guard let leaderboard = boards?.first else {
            return DispatchQueue.main.async { promise.resolve(["status": "unavailable"]) }
          }
          leaderboard.loadEntries(
            for: scope == "friends" ? .friendsOnly : .global,
            timeScope: .allTime,
            range: NSRange(location: max(1, start), length: min(max(1, length), 100))
          ) { local, entries, total, error in
            DispatchQueue.main.async {
              guard self.playerID == player else { return promise.resolve(["status": "signedOut"]) }
              guard error == nil else { return promise.resolve(["status": "unavailable"]) }
              var result: [String: Any] = [
                "status": "ok",
                "total": total,
                "entries": (entries ?? []).map(Self.row),
              ]
              if let local { result["local"] = Self.row(local) }
              promise.resolve(result)
            }
          }
        }
      }
      guard scope == "friends" else { return load() }
      // Friends lists need the player's consent (NSGKFriendListUsageDescription).
      GKLocalPlayer.local.loadFriendsAuthorizationStatus { status, _ in
        DispatchQueue.main.async {
          switch status {
          case .authorized: load()
          case .notDetermined:
            GKLocalPlayer.local.loadFriends { _, error in
              DispatchQueue.main.async {
                if error == nil { load() } else { promise.resolve(["status": "friendsDenied"]) }
              }
            }
          default: promise.resolve(["status": "friendsDenied"])
          }
        }
      }
    }.runOnQueue(.main)
  }

  // MARK: - Authentication

  private func authenticate() {
    // Assigning the handler starts authentication; GameKit calls it again
    // whenever the player's state changes.
    GKLocalPlayer.local.authenticateHandler = { [weak self] controller, _ in
      DispatchQueue.main.async {
        guard let self else { return }
        self.signIn = controller
        // Only present without a fresh tap if the player asked moments ago.
        if let controller, let asked = self.signInRequested, Date().timeIntervalSince(asked) < 15,
           let host = self.presentableHost() {
          self.signIn = nil
          host.present(controller, animated: true)
        }
        self.signInRequested = nil
        self.flush()
      }
    }
  }

  private func presentableHost() -> UIViewController? {
    guard let host = appContext?.utilities?.currentViewController(),
          host.viewIfLoaded?.window != nil, host.presentedViewController == nil else { return nil }
    return host
  }

  private var playerID: String? {
    let player = GKLocalPlayer.local
    return player.isAuthenticated ? player.gamePlayerID : nil
  }

  // MARK: - Build codes

  static func context(_ hex: String) -> Int? {
    guard hex.count <= 16, let bits = UInt64(hex, radix: 16) else { return nil }
    return Int(Int64(bitPattern: bits))
  }

  static func hex(_ context: Int) -> String {
    let digits = String(UInt64(bitPattern: Int64(context)), radix: 16)
    return String(repeating: "0", count: 16 - digits.count) + digits
  }

  static func row(_ entry: GKLeaderboard.Entry) -> [String: Any] {
    [
      "rank": entry.rank,
      "score": entry.score,
      "build": hex(entry.context),
      "player": entry.player.gamePlayerID,
      "name": entry.player.displayName,
    ]
  }

  // MARK: - Pending scores

  // Keep at most one best score per board per authenticated player across launches.
  private typealias Scores = [String: [String: Int]]

  private func pending(_ player: String) -> Scores {
    let saved = UserDefaults.standard.dictionary(forKey: "rusty.scores." + player) as? Scores ?? [:]
    let now = Int(Date().timeIntervalSince1970)
    let valid = saved.filter { _, score in
      guard let end = score["end"] else { return false }
      return end == 0 || end > now
    }
    if valid.count < saved.count {
      expired.insert(player)
      save(valid, player)
    }
    return valid
  }

  private func save(_ scores: Scores, _ player: String) {
    UserDefaults.standard.set(scores, forKey: "rusty.scores." + player)
  }

  private func flush() {
    defer { sendEvent("changed") }
    guard let player = playerID else { return }
    let scores = pending(player)
    guard !scores.isEmpty else { return }
    GKLeaderboard.loadLeaderboards(IDs: Array(scores.keys)) { [weak self] boards, _ in
      DispatchQueue.main.async {
        guard let self, self.playerID == player else { return }
        let loaded = Set((boards ?? []).map { $0.baseLeaderboardID })
        for id in scores.keys where !loaded.contains(id) {
          self.delayed.insert(player + "/" + id)
        }
        self.sendEvent("changed")
        for board in boards ?? [] {
          self.submit(board, player)
        }
      }
    }
  }

  private func submit(_ board: GKLeaderboard, _ player: String) {
    let id = board.baseLeaderboardID
    guard let score = pending(player)[id], let value = score["score"], let end = score["end"] else { return }
    // Bind the submission to Apple's actual occurrence, even if the device clock is wrong.
    if end != 0 {
      guard let start = board.startDate, Int(start.timeIntervalSince1970 + board.duration) == end else {
        delayed.insert(player + "/" + id)
        sendEvent("changed")
        return
      }
    }
    let key = player + "/" + id
    guard sending.insert(key).inserted else { return }
    board.submitScore(value, context: score["context"] ?? 0, player: GKLocalPlayer.local) { [weak self] error in
      DispatchQueue.main.async {
        guard let self else { return }
        self.sending.remove(key)
        guard error == nil else {
          self.delayed.insert(key)
          self.sendEvent("changed")
          return
        }
        self.delayed.remove(key)
        var remaining = self.pending(player)
        if remaining[id] == score {
          remaining.removeValue(forKey: id)
          self.save(remaining, player)
        }
        // A better score or a new recurrence may have arrived during submission.
        if remaining[id] != nil && self.playerID == player {
          self.flush()
        } else {
          self.sendEvent("changed")
        }
      }
    }
  }
}
