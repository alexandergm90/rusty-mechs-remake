import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import * as Haptics from 'expo-haptics';

import type { Haptic, SoundName } from '@/render/cues';
import { feel } from './feel';

/** Bundled effects (scripts/audio/synth.ts). Replace a file to change a sound. */
const SOURCES: Record<SoundName, number> = {
  punch: require('../../assets/audio/punch.wav'),
  hammer: require('../../assets/audio/hammer.wav'),
  rivet: require('../../assets/audio/rivet.wav'),
  hook: require('../../assets/audio/hook.wav'),
  mortar: require('../../assets/audio/mortar.wav'),
  blast: require('../../assets/audio/blast.wav'),
  hit: require('../../assets/audio/hit.wav'),
  heavyHit: require('../../assets/audio/heavyHit.wav'),
  block: require('../../assets/audio/block.wav'),
  break: require('../../assets/audio/break.wav'),
  steam: require('../../assets/audio/steam.wav'),
  overheat: require('../../assets/audio/overheat.wav'),
  ko: require('../../assets/audio/ko.wav'),
  bell: require('../../assets/audio/bell.wav'),
  walls: require('../../assets/audio/walls.wav'),
  cheer: require('../../assets/audio/cheer.wav'),
  clank: require('../../assets/audio/clank.wav'),
  tick: require('../../assets/audio/tick.wav'),
  win: require('../../assets/audio/win.wav'),
  lose: require('../../assets/audio/lose.wav'),
};

/** Players per sound, so rapid repeats (rivets, both machines hitting) can overlap. */
const POOL: Partial<Record<SoundName, number>> = { rivet: 4, hit: 3, punch: 2, heavyHit: 2, block: 2, steam: 2, mortar: 2, blast: 2, clank: 2, tick: 2 };

type Slot = { players: AudioPlayer[]; next: number };
let slots: Partial<Record<SoundName, Slot>> | null = null;

/**
 * Creates the players once, at launch. Effects mix with the player's own music
 * and respect the silent switch, like most games.
 */
export function initSound() {
  if (slots) return;
  slots = {};
  setAudioModeAsync({ playsInSilentMode: false, interruptionMode: 'mixWithOthers' }).catch(() => {});
  for (const name of Object.keys(SOURCES) as SoundName[]) {
    try {
      const players = Array.from({ length: POOL[name] ?? 1 }, () => createAudioPlayer(SOURCES[name]));
      slots[name] = { players, next: 0 };
    } catch {
      // A missing sound stays silent; the game never depends on audio.
    }
  }
}

export function playSound(name: SoundName, volume = 1) {
  if (!feel.sound || !slots) return;
  const slot = slots[name];
  if (!slot) return;
  const player = slot.players[slot.next];
  slot.next = (slot.next + 1) % slot.players.length;
  try {
    player.volume = Math.max(0, Math.min(1, volume));
    player.seekTo(0).catch(() => {});
    player.play();
  } catch {
    // Ignore: audio is decoration.
  }
}

let lastHaptic = 0;

/** Fight haptics, rate-limited so a flurry of hits doesn't buzz continuously. */
export function playHaptic(kind: Haptic) {
  if (!feel.haptics) return;
  const now = Date.now();
  if (now - lastHaptic < 90) return;
  lastHaptic = now;
  const run =
    kind === 'warning'
      ? Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning)
      : Haptics.impactAsync(kind === 'heavy' ? Haptics.ImpactFeedbackStyle.Heavy : kind === 'medium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light);
  run.catch(() => {});
}
