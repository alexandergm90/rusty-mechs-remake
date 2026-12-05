import { createRng } from '../sim/rng';
import { decodeBuild, type Build } from './buildCode';
import POOL from './leaguePool.json';

/**
 * The Weekly League gauntlet. Opponents are a pure function of (week, round),
 * so every player on the same app version faces the same ladder all week, and
 * a run is a pure function of (week, your build): anyone can replay a
 * leaderboard build code through the rounds and get the same result.
 *
 * A run locks in the machine it started with and ends at the first loss or
 * draw. The score is the number of rounds cleared. Attempts are unlimited.
 */

const DAY = 86_400_000;
const WEEK = 7 * DAY;
/** Monday 1970-01-05 00:00 UTC: league weeks start on Mondays, like the recurring Game Center board. */
const EPOCH = 4 * DAY;

export const weekOf = (now: number) => Math.floor((now - EPOCH) / WEEK);
export const weekStart = (week: number) => EPOCH + week * WEEK;
export const weekEnd = (week: number) => weekStart(week + 1);

/** Opponent machines ranked weakest first (scripts/league-pool.ts). */
const RANKED: readonly Build[] = (POOL.builds as [string, number][]).map(([code]) => {
  const b = decodeBuild(code);
  if (!b) throw new Error(`bad league pool code ${code}`);
  return b;
});

export type Tier = { name: string; from: number };
/** Tier names shown on the opponent card, by first round. */
export const TIERS: readonly Tier[] = [
  { name: 'Scrapyard', from: 1 },
  { name: 'Workshop', from: 4 },
  { name: 'Foundry', from: 8 },
  { name: 'Iron League', from: 11 },
];
export const tierOf = (round: number) => [...TIERS].reverse().find((t) => round >= t.from)!;

/**
 * League plating, in percent of HP and damage. Early rounds are softened so a
 * starter machine gets going; from round 11 every round adds 6%, so every run
 * ends somewhere and high rounds mean something.
 */
export function platingOf(round: number): number {
  if (round <= 3) return -(4 - round) * 10;
  if (round <= 10) return 0;
  return (round - 10) * 6;
}

/** Fraction into the ranked pool (0 weakest, 1 strongest) that a round draws from. */
const bandOf = (round: number) => Math.min(0.94, 0.06 + 0.09 * (round - 1));
const BAND_WIDTH = 0.06;

const FIRST = ['Rust', 'Copper', 'Boiler', 'Brass', 'Cinder', 'Gear', 'Iron', 'Soot', 'Piston', 'Rivet', 'Valve', 'Scrap', 'Tin', 'Coal', 'Bolt', 'Steam'];
const SECOND = ['jaw', 'fox', 'back', 'knuckle', 'hound', 'box', 'belly', 'wick', 'jack', 'monger', 'grinder', 'crow', 'tooth', 'heart', 'lugs', 'wright'];

export type Opponent = {
  round: number;
  name: string;
  build: Build;
  /** League plating percent (negative softens early rounds). */
  plating: number;
  /** Fight seed: the same for everyone this week. */
  seed: number;
  tier: Tier;
};

export function opponent(week: number, round: number): Opponent {
  const rng = createRng((Math.imul(week, 0x9e3779b1) ^ Math.imul(round, 0x85ebca77)) >>> 0);
  const n = RANKED.length;
  const center = bandOf(round) * (n - 1);
  const half = Math.max(1, Math.floor(BAND_WIDTH * n));
  const lo = Math.max(0, Math.floor(center - half));
  const hi = Math.min(n - 1, Math.floor(center + half));
  const base = RANKED[lo + rng.int(hi - lo + 1)];
  const name = FIRST[rng.int(FIRST.length)] + SECOND[rng.int(SECOND.length)];
  const paint = rng.int(16);
  const seed = rng.int(2 ** 31);
  return { round, name, build: { ...base, paint }, plating: platingOf(round), seed, tier: tierOf(round) };
}
