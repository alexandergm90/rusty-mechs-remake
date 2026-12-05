import { TICKS_PER_SECOND, type SimResult } from '../sim/simulate';
import { decodeBuild, type Build } from './buildCode';
import { PRESETS } from './presets';

/**
 * The onboarding fight: the starter machine against a weak opponent on a fixed
 * seed, chosen so it wins by knock-out in about 20 s, vents once and takes real
 * damage. Always the starter build, whatever the garage holds, so the script holds.
 */
export const TUTORIAL = {
  name: 'Rustbucket',
  build: decodeBuild('0006a14030010c31') as Build,
  seed: 2,
  plating: -20,
  starter: PRESETS[0].build,
};

export type Callout = { t: number; title: string; text: string };

/** Pause-and-explain moments, placed on the fight's own events (playback seconds). */
export function tutorialCallouts(result: SimResult, name: string): Callout[] {
  const at = (tick: number) => tick / TICKS_PER_SECOND;
  const kept: Callout[] = [
    { t: 0.4, title: 'It fights on its own', text: `${name} follows its Fight Plan. You don't steer it: the work happens in the garage, before the fight.` },
  ];
  /** Places a callout on the first matching event that doesn't crowd one already placed. */
  const place = (match: (e: SimResult['events'][number]) => boolean, offset: number, title: string, text: string) => {
    for (const e of result.events) {
      if (!match(e)) continue;
      const t = at(e.t) + offset;
      if (t >= 1 && kept.every((k) => Math.abs(k.t - t) >= 1.8)) {
        kept.push({ t, title, text });
        return;
      }
    }
  };
  // In priority order: earlier lines get first pick of the moments.
  place((e) => e.type === 'hit' && e.side === 0 && e.damage > 0, 0.2, 'Hull', 'The bars at the top are hull HP. When a hull empties, that machine is knocked out.');
  place((e) => e.type === 'attack' && e.side === 0, 0.15, 'Weapons fire themselves', 'Whenever a weapon is ready and the enemy is in reach, your machine attacks.');
  place((e) => e.type === 'vent' && e.side === 0, 0.1, 'Heat and venting', 'Attacks build heat on the dial below. At the vent level in its Fight Plan, your machine stands still to cool off.');
  // Shells launch half a second before they land: explain one while it's in the air.
  place((e) => e.type === 'attack' && e.side === 1 && e.name === 'Mortar Shell', -0.3, 'Every part changes the fight', 'Their back-mounted mortar lobs shells across the arena. Parts like this decide how a fight plays out.');
  return kept.sort((a, b) => a.t - b.t);
}
