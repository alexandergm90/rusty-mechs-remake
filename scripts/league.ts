/// <reference types="node" />
/**
 * Prints a week's gauntlet and how far machines get through it, to tune the
 * difficulty curve in src/game/league.ts.
 *
 *   npm run league [-- --week 2914 --rounds 20 --sample 400]
 */
import { CATALOG } from '../src/game/parts';
import { opponent, weekOf } from '../src/game/league';
import { PRESETS } from '../src/game/presets';
import type { Build } from '../src/game/buildCode';
import { createRng } from '../src/sim/rng';
import { simulate } from '../src/sim/simulate';
import { randomBuild } from './lib';

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const WEEK = arg('week', weekOf(Date.now()));
const ROUNDS = arg('rounds', 20);
const SAMPLE = arg('sample', 400);

/** Rounds cleared by a build this week (stops at 60). */
function cleared(build: Build, week = WEEK): number {
  for (let r = 1; r <= 60; r++) {
    const o = opponent(week, r);
    const { winner } = simulate(build, o.build, o.seed, { boost: [0, o.plating] });
    if (winner !== 0) return r - 1;
  }
  return 60;
}

console.log(`Week ${WEEK}`);
for (let r = 1; r <= ROUNDS; r++) {
  const o = opponent(WEEK, r);
  const b = o.build;
  console.log(`  ${String(r).padStart(2)} ${o.tier.name.padEnd(11)} ${o.name.padEnd(14)} plating ${String(o.plating).padStart(3)}%  ` +
    `${CATALOG.hull[b.hull].name} / ${CATALOG.arms[b.arms].name} / ${CATALOG.legs[b.legs].name} / ${CATALOG.back[b.back].name}`);
}

console.log('\nPresets:');
for (const p of PRESETS) console.log(`  ${p.name.padEnd(12)} clears ${cleared(p.build)}`);

const rng = createRng(7);
const scores = Array.from({ length: SAMPLE }, () => cleared(randomBuild(rng))).sort((a, b) => a - b);
const q = (p: number) => scores[Math.floor((scores.length - 1) * p)];
console.log(`\n${SAMPLE} random builds clear: median ${q(0.5)}, 75% ${q(0.75)}, 90% ${q(0.9)}, 99% ${q(0.99)}, best ${q(1)}`);

// Best of the sample across several weeks, to check a strong machine's ceiling.
const best = Array.from({ length: SAMPLE }, () => randomBuild(rng))
  .map((b) => ({ b, s: cleared(b) }))
  .sort((a, b) => b.s - a.s)[0];
const weeks = Array.from({ length: 8 }, (_, i) => cleared(best.b, WEEK + i));
console.log(`best sampled build over 8 weeks: ${weeks.join(' ')}`);
