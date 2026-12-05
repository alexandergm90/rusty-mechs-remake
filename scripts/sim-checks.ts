/// <reference types="node" />
/**
 * Battle sim checks: determinism, invariants, side fairness and the golden
 * replay hash. Run: npm run sim:check  (add --update-golden after an
 * intentional sim or balance change, and note it in the commit message,
 * because it changes how saved rival builds fight).
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import { decodeBuild, encodeBuild } from '../src/game/buildCode';
import { opponent } from '../src/game/league';
import { CATALOG } from '../src/game/parts';
import { createRng } from '../src/sim/rng';
import { ARENA_WIDTH, MAX_TICKS, simulate, type SimResult } from '../src/sim/simulate';
import { deepFreeze, randomBuild, sha256 } from './lib';

const GOLDEN = join(__dirname, 'sim-golden.json');
const updateGolden = process.argv.includes('--update-golden');
let failures = 0;
const check = (ok: boolean, message: string) => {
  if (!ok) {
    failures++;
    console.error('FAIL', message);
  }
};

// Any mutation of shared catalog data would leak between fights. Make it throw.
deepFreeze(CATALOG);

const rng = createRng(0x5eed);
const matchups = Array.from({ length: 400 }, () => ({ a: randomBuild(rng), b: randomBuild(rng), seed: rng.int(2 ** 31) }));

// 1. Same inputs give byte-identical replays, regardless of what ran before.
const forward = matchups.map(({ a, b, seed }) => sha256(simulate(a, b, seed, { record: true })));
const reverse = [...matchups].reverse().map(({ a, b, seed }) => sha256(simulate(a, b, seed, { record: true }))).reverse();
check(forward.every((h, i) => h === reverse[i]), 'replays differ between runs (hidden shared state?)');

for (const { a, b, seed } of matchups) {
  const full = simulate(a, b, seed, { record: true });
  const lean = simulate(a, b, seed);
  const { frames, ...rest } = full;
  check(sha256(rest) === sha256(lean), 'recording frames changed the outcome');

  // 2. Build codes carry everything a fight needs.
  const da = decodeBuild(encodeBuild(a));
  const db = decodeBuild(encodeBuild(b));
  check(da !== null && db !== null && sha256(simulate(da, db, seed)) === sha256(lean), 'build code round trip changed the fight');

  // 3. Invariants.
  checkInvariants(full, frames ?? []);
}

function checkInvariants(r: SimResult, frames: number[]) {
  check(r.ticks > 0 && r.ticks <= MAX_TICKS, `ticks out of range: ${r.ticks}`);
  check(frames.length === r.ticks * 4, 'one frame per tick');
  for (let i = 0; i < frames.length; i += 4) {
    const [lx, rx, lh, rh] = frames.slice(i, i + 4);
    if (lx < 0 || rx > ARENA_WIDTH || rx - lx < 400 || lh < 0 || rh < 0) {
      check(false, `bad frame at tick ${i / 4}: ${lx} ${rx} ${lh} ${rh}`);
      break;
    }
  }
  const kos = r.events.flatMap((e) => (e.type === 'ko' ? [e.side] : []));
  if (r.reason === 'ko') check(kos.length === 1 && r.winner === 1 - kos[0], 'KO winner mismatch');
  if (r.reason === 'doubleKo') check(kos.length === 2 && r.winner === null, 'double KO must be a draw');
  if (r.reason === 'timeout') check(kos.length === 0 && r.ticks === MAX_TICKS, 'timeout without full length');
  check(r.events.every((e, i) => i === 0 || e.t >= r.events[i - 1].t), 'events out of order');
  for (const side of [0, 1] as const) {
    const dealt = r.events.filter((e) => e.type === 'hit' && e.side !== side).reduce((s, e) => s + (e.type === 'hit' ? e.damage : 0), 0);
    check(dealt === r.stats[side].damageDealt, 'damage stats disagree with hit events');
  }
}

// 4. Side fairness: mirror matches should split evenly.
let leftWins = 0;
let decided = 0;
for (let i = 0; i < 300; i++) {
  const build = randomBuild(rng);
  for (let s = 0; s < 10; s++) {
    const { winner } = simulate(build, build, rng.int(2 ** 31));
    if (winner !== null) {
      decided++;
      if (winner === 0) leftWins++;
    }
  }
}
const leftRate = leftWins / decided;
check(leftRate > 0.46 && leftRate < 0.54, `mirror matches favor one side: left wins ${(leftRate * 100).toFixed(1)}%`);

// 5. League plating: zero plating is exactly a normal fight, and plating helps its side.
{
  const { a, b, seed } = matchups[0];
  check(sha256(simulate(a, b, seed, { boost: [0, 0] })) === sha256(simulate(a, b, seed)), 'zero plating changed a fight');
  let platedWins = 0;
  let plainWins = 0;
  for (const m of matchups.slice(0, 200)) {
    if (simulate(m.a, m.b, m.seed, { boost: [0, 30] }).winner === 1) platedWins++;
    if (simulate(m.a, m.b, m.seed).winner === 1) plainWins++;
  }
  check(platedWins > plainWins, `plating did not help: ${platedWins} vs ${plainWins} wins`);
}

// 6. Golden hashes: fixed matchups whose replays, and the league's weekly
// opponents, must not change by accident.
const golden = sha256(forward.slice(0, 100));
const leagueGolden = sha256([3000, 3001].flatMap((week) => Array.from({ length: 25 }, (_, r) => opponent(week, r + 1))));
if (updateGolden) {
  writeFileSync(GOLDEN, JSON.stringify({ hash: golden, league: leagueGolden }, null, 2) + '\n');
  console.log('golden hashes updated:', golden, leagueGolden);
} else {
  let saved: { hash?: string; league?: string } = {};
  try {
    saved = JSON.parse(readFileSync(GOLDEN, 'utf8'));
  } catch {
    check(false, 'missing scripts/sim-golden.json (run with --update-golden)');
  }
  if (saved.hash) check(saved.hash === golden, 'golden replay hash changed: the sim now fights differently. If intended, run with --update-golden.');
  check(saved.league === leagueGolden, 'league opponents changed: players on different app versions would face different gauntlets. If intended, run with --update-golden.');
}

console.log(`${matchups.length} matchups x3 runs, mirror left-win ${(leftRate * 100).toFixed(1)}% of ${decided}`);
if (failures) {
  console.error(`${failures} check(s) failed`);
  process.exit(1);
}
console.log('sim checks passed');
