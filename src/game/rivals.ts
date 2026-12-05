import { isPlayable } from '../sim/simulate';
import { decodeBuild, encodeBuild, type Build, type BuildCode } from './buildCode';
import { opponent } from './league';

/**
 * Rival machines from the leaderboards. Each Game Center entry carries the
 * build code of the run that set it, so a rival can be inspected and fought
 * with no server. Challenges never submit scores.
 */

export type RivalBuild = { ok: true; build: Build } | { ok: false; reason: 'update' | 'invalid' };

/** Decodes a leaderboard build code; `update` means a newer app version made it. */
export function readRival(code: BuildCode): RivalBuild {
  const build = decodeBuild(code);
  if (!build) return { ok: false, reason: /^[0-9a-f]{16}$/i.test(code) ? 'update' : 'invalid' };
  if (!isPlayable(build)) return { ok: false, reason: 'update' };
  return { ok: true, build };
}

/**
 * The fight seed for challenging a machine. Fixed per rival build, so the
 * result is a pure function of your machine and theirs: only re-engineering
 * changes it, never rerolling.
 */
export function challengeSeed(code: BuildCode): number {
  const hi = parseInt(code.slice(0, 8).padStart(8, '0'), 16) >>> 0;
  const lo = parseInt(code.slice(8).padStart(8, '0'), 16) >>> 0;
  return ((Math.imul(hi ^ 0x27d4eb2f, 0x165667b1) ^ lo) >>> 1) % 2 ** 31;
}

export type SampleRow = { rank: number; score: number; build: BuildCode; player: string; name: string };

/**
 * Stand-in rows for builds without the Game Center module (Expo Go, the
 * simulator), so the boards screen can be laid out and tested. Never shown in
 * release builds.
 */
export function sampleRows(week: number, count = 12): SampleRow[] {
  return Array.from({ length: count }, (_, i) => {
    const o = opponent(week + 1000, 22 - i);
    return { rank: i + 1, score: Math.max(1, 14 - i), build: encodeBuild(o.build), player: `sample-${i}`, name: o.name };
  });
}
