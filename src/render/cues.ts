import type { Side } from '../sim/simulate';
import { TICKS_PER_SECOND } from '../sim/simulate';
import type { Timeline } from './timeline';

/**
 * Sound and haptic cues for a recorded fight, in playback seconds. Built once
 * per fight from the events, like the visual effects, and fired by the arena
 * as playback passes them. Display only: never affects the outcome.
 */

export const SOUND_NAMES = [
  'punch', 'hammer', 'rivet', 'hook', 'mortar', 'blast', 'hit', 'heavyHit', 'block', 'break',
  'steam', 'overheat', 'ko', 'bell', 'walls', 'cheer', 'clank', 'tick', 'win', 'lose',
] as const;
export type SoundName = (typeof SOUND_NAMES)[number];
export type Haptic = 'light' | 'medium' | 'heavy' | 'warning';

export type Cue = { t: number; sound?: SoundName; volume: number; haptic?: Haptic };

/** Mortar shells launch this long before they land (matches the arena's arc). */
const MORTAR_LEAD = 0.5;

/** Sound a weapon makes when it connects, by ability name. */
const IMPACT: Record<string, SoundName> = { 'Spring Punch': 'punch', 'Hammer Blow': 'hammer', 'Mortar Shell': 'blast' };

/** `player` is the side whose hits and losses get haptics, or null for none. */
export function buildCues(tl: Timeline, player: Side | null): Cue[] {
  const cues: Cue[] = [{ t: 0, sound: 'bell', volume: 0.6 }];
  const at = (tick: number) => tick / TICKS_PER_SECOND;
  const lastAttack: [string, string] = ['', ''];
  let lastCheer = -10;
  const cheer = (t: number, volume: number) => {
    if (t - lastCheer < 2) return;
    lastCheer = t;
    cues.push({ t, sound: 'cheer', volume });
  };

  for (const e of tl.events) {
    const t = at(e.t);
    switch (e.type) {
      case 'attack':
        lastAttack[e.side] = e.name;
        if (e.name === 'Rivet Burst') cues.push({ t, sound: 'rivet', volume: 0.45 });
        else if (e.name === 'Hook') cues.push({ t, sound: 'hook', volume: 0.6 });
        else if (e.name === 'Mortar Shell') cues.push({ t: Math.max(0, t - MORTAR_LEAD), sound: 'mortar', volume: 0.7 });
        break;
      case 'hit': {
        const weapon = lastAttack[1 - e.side];
        const mine = e.side === player;
        if (e.damage === 0) {
          cues.push({ t, sound: 'block', volume: 0.5 });
          break;
        }
        const impact = IMPACT[weapon] ?? (e.damage >= 28 ? 'heavyHit' : 'hit');
        cues.push({
          t, sound: impact, volume: impact === 'hit' ? (weapon === 'Rivet Burst' ? 0.25 : 0.45) : 0.8,
          haptic: mine ? (e.damage >= 40 ? 'heavy' : e.damage >= 20 ? 'medium' : undefined) : e.damage >= 40 && player !== null ? 'light' : undefined,
        });
        if (e.damage >= 40) cheer(t + 0.1, 0.35);
        break;
      }
      case 'break':
        cues.push({ t, sound: 'break', volume: 0.8, haptic: e.side === player ? 'medium' : undefined });
        cheer(t + 0.15, 0.5);
        break;
      case 'shield':
      case 'repair':
      case 'overclock':
        cues.push({ t, sound: 'clank', volume: 0.45 });
        break;
      case 'dash':
        cues.push({ t, sound: 'steam', volume: 0.4 });
        break;
      case 'flush':
      case 'vent':
        cues.push({ t, sound: 'steam', volume: e.type === 'flush' ? 0.7 : 0.5 });
        break;
      case 'overheat':
        cues.push({ t, sound: 'overheat', volume: 0.3, haptic: e.side === player ? 'warning' : undefined });
        break;
      case 'walls':
        cues.push({ t, sound: 'walls', volume: 0.7 });
        cheer(t + 0.2, 0.4);
        break;
      case 'ko':
        cues.push({ t, sound: 'ko', volume: 1, haptic: player !== null ? 'heavy' : undefined });
        lastCheer = -10;
        cheer(t + 0.3, 0.8);
        break;
    }
  }

  if (player !== null) {
    const { winner } = tl.result;
    cues.push({ t: tl.duration + 1, sound: winner === player ? 'win' : 'lose', volume: 0.5 });
  }
  return cues.sort((a, b) => a.t - b.t);
}
