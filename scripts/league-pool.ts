/// <reference types="node" />
/**
 * Builds the league opponent pool: random machines ranked by how well they do
 * against a fixed benchmark field. The weekly gauntlet (src/game/league.ts)
 * draws early rounds from the weak end and late rounds from the strong end.
 *
 *   npm run league:pool [-- --candidates 900 --field 160 --seed 1]
 *
 * Every player must have the same pool to face the same gauntlet, so changing
 * it changes the current week's opponents for anyone on the new app version.
 * Bump POOL_VERSION in league.ts when you regenerate it after a release.
 */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { encodeBuild } from '../src/game/buildCode';
import { createRng } from '../src/sim/rng';
import { simulate } from '../src/sim/simulate';
import { randomBuild } from './lib';

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const CANDIDATES = arg('candidates', 900);
const FIELD = arg('field', 160);

const rng = createRng(arg('seed', 1));
const seen = new Set<string>();
const candidates = [];
while (candidates.length < CANDIDATES) {
  // Paint is cosmetic; the gauntlet repaints opponents anyway.
  const b = { ...randomBuild(rng), paint: 0 };
  const code = encodeBuild(b);
  if (seen.has(code)) continue;
  seen.add(code);
  candidates.push({ b, code });
}
const field = Array.from({ length: FIELD }, () => randomBuild(rng));

const started = Date.now();
const ranked = candidates.map(({ b, code }, i) => {
  let points = 0;
  field.forEach((f, k) => {
    // Alternate sides; win 2, draw 1.
    const left = k % 2 === 0;
    const r = simulate(left ? b : f, left ? f : b, rng.int(2 ** 31));
    if (r.winner === null) points += 1;
    else if ((r.winner === 0) === left) points += 2;
  });
  if (i % 100 === 99) console.log(`${i + 1}/${CANDIDATES} ranked (${((Date.now() - started) / 1000).toFixed(0)}s)`);
  return [code, Math.round((points * 1000) / (FIELD * 2))] as const;
});
ranked.sort((a, b) => a[1] - b[1] || (a[0] < b[0] ? -1 : 1));

const out = join(__dirname, '..', 'src', 'game', 'leaguePool.json');
writeFileSync(out, JSON.stringify({ builds: ranked }) + '\n');
const q = (p: number) => ranked[Math.floor((ranked.length - 1) * p)][1] / 10;
console.log(`wrote ${ranked.length} machines; score at 10/50/90/100%: ${q(0.1)}% ${q(0.5)}% ${q(0.9)}% ${q(1)}%`);
