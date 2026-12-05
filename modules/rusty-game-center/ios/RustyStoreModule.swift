import ExpoModulesCore
import StoreKit

// StoreKit 2 verifies signed transactions locally. Adapted from Rites Below.
// Rusty Mechs sells only non-consumable cosmetics: ownership comes from
// current entitlements, and the game finishes a transaction only after it has
// saved the unlock locally.
public final class RustyStoreModule: Module {
  private var observer: Task<Void, Never>?

  public func definition() -> ModuleDefinition {
    Name("RustyStore")
    Events("transactionsChanged")

    AsyncFunction("observe") { () -> Void in
      guard self.observer == nil else { return }
      self.observer = Task { [weak self] in
        for await _ in Transaction.updates {
          guard !Task.isCancelled else { return }
          self?.sendEvent("transactionsChanged")
        }
      }
    }.runOnQueue(.main)

    OnDestroy { [weak self] in self?.observer?.cancel() }

    AsyncFunction("prices") { (ids: [String]) async throws -> [String: String] in
      let products = try await Product.products(for: ids)
      return Dictionary(uniqueKeysWithValues: products.map { ($0.id, $0.displayPrice) })
    }

    AsyncFunction("buy") { (id: String, consumable: Bool, price: String) async throws -> String in
      guard AppStore.canMakePayments else { return "restricted" }
      guard let product = try await Product.products(for: [id]).first,
            product.type == (consumable ? .consumable : .nonConsumable),
            product.displayPrice == price else { return "unavailable" }
      switch try await product.purchase() {
      case .success(.verified(let tx)): return "verified/" + String(tx.id)
      case .success(.unverified(_, _)): return "unverified"
      case .pending: return "pending"
      case .userCancelled: return "cancelled"
      @unknown default: return "unavailable"
      }
    }

    AsyncFunction("restore") { () async throws -> Void in
      try await AppStore.sync()
    }

    AsyncFunction("receipt") { (promise: Promise) -> Void in
      Task {
        var owned: [String] = []
        var transactions: [[String: Any]] = []
        var unverified = false
        for await result in Transaction.currentEntitlements {
          guard case .verified(let tx) = result else { unverified = true; continue }
          if tx.productType == .nonConsumable && tx.revocationDate == nil {
            owned.append(tx.productID)
          }
        }
        for await result in Transaction.unfinished {
          guard case .verified(let tx) = result else { unverified = true; continue }
          transactions.append(["id": String(tx.id), "product": tx.productID,
                               "quantity": tx.purchasedQuantity, "revoked": tx.revocationDate != nil])
        }
        promise.resolve(["owned": owned, "transactions": transactions, "unverified": unverified] as [String: Any])
      }
    }

    AsyncFunction("finish") { (ids: [String]) async -> Void in
      let delivered = Set(ids)
      for await result in Transaction.unfinished {
        if case .verified(let tx) = result, delivered.contains(String(tx.id)) {
          await tx.finish()
        }
      }
    }
  }
}
