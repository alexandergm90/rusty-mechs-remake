/**
 * Round-robin balance audit. Random builds fight random opponents on both
 * sides. Reports score (win 1, draw 0.5) per part and per Fight Plan option, fight length,
 * timeouts and overheats, and flags outliers.
 * Run: npm run balance [-- --builds 400 --opponents 40 --seed 1]
 */
import type { Build } from '../src/game/buildCode';
import { LOW_HP_ACTIONS, LOW_HP_PERCENT, PRIORITIES, RANGES, STANCES, VENT_PERCENT } from '../src/game/fightPlan';
import { CATALOG, SLOTS } from '../src/game/parts';
import { createRng } from '../src/sim/rng';
import { TICKS_PER_SECOND, simulate } from '../src/sim/simulate';
import { describe, pct, randomBuild } from './lib';

const arg = (name: string, fallback: number) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? Number(process.argv[i + 1]) : fallback;
};
const BUILDS = arg('builds', 400);
const OPPONENTS = arg('opponents', 40);
const HIGH = 0.58;
const LOW = 0.42;

const rng = createRng(arg('seed', 1));
const builds = Array.from({ length: BUILDS }, () => randomBuild(rng));
const wins = new Array<number>(BUILDS).fill(0);
const games = new Array<number>(BUILDS).fill(0);
let fights = 0;
let ticks = 0;
let timeouts = 0;
let draws = 0;
let overheats = 0;

for (let i = 0; i < BUILDS; i++) {
  for (let k = 0; k < OPPONENTS; k++) {
    const j = rng.int(BUILDS);
    if (j === i) continue;
    // Alternate sides so no build benefits from always starting left.
    const left = k % 2 === 0 ? i : j;
    const right = left === i ? j : i;
    const r = simulate(builds[left], builds[right], rng.int(2 ** 31));
    fights++;
    ticks += r.ticks;
    overheats += r.stats[0].overheats + r.stats[1].overheats;
    if (r.reason === 'timeout') timeouts++;
    games[left]++;
    games[right]++;
    // Score: win 1, draw 0.5. `wins` holds doubled points to stay integer.
    if (r.winner === null) {
      draws++;
      wins[left]++;
      wins[right]++;
    } else wins[r.winner === 0 ? left : right] += 2;
  }
}

const flags: string[] = [];
function table(title: string, options: readonly string[], pick: (b: Build) => number) {
  console.log(`\n${title}`);
  options.forEach((name, value) => {
    let w = 0;
    let g = 0;
    builds.forEach((b, i) => {
      if (pick(b) === value) {
        w += wins[i];
        g += games[i] * 2;
      }
    });
    const rate = g ? w / g : 0;
    const flag = g && rate > HIGH ? '  << strong' : g && rate < LOW ? '  << weak' : '';
    if (flag) flags.push(`${title}: ${name} ${pct(w, g).trim()}`);
    console.log(`  ${name.padEnd(16)} ${pct(w, g)}  (${g / 2} games)${flag}`);
  });
}

for (const slot of SLOTS) table(`Slot: ${slot}`, CATALOG[slot].map((p) => p.name), (b) => b[slot]);
table('Stance', STANCES, (b) => b.stance);
table('Range', RANGES, (b) => b.range);
table('Vent at', VENT_PERCENT.map((v) => `${v}%`), (b) => b.vent);
table('Priority', PRIORITIES.map((p) => p.join('>')), (b) => b.priority);
table('Low HP at', LOW_HP_PERCENT.map((v) => `${v}%`), (b) => b.lowHp);
table('Low HP action', LOW_HP_ACTIONS, (b) => b.lowHpAction);

const ranked = builds.map((b, i) => ({ b, rate: games[i] ? wins[i] / (games[i] * 2) : 0, g: games[i] }))
  .filter((x) => x.g >= OPPONENTS)
  .sort((x, y) => y.rate - x.rate);
console.log('\nTop builds');
for (const { b, rate } of ranked.slice(0, 5)) console.log(`  ${(rate * 100).toFixed(0).padStart(3)}%  ${describe(b)}`);

const seconds = ticks / fights / TICKS_PER_SECOND;
console.log(`\n${fights} fights, avg ${seconds.toFixed(1)}s, timeouts ${pct(timeouts, fights).trim()}, draws ${pct(draws, fights).trim()}, ` +
  `overheats/fight ${(overheats / fights).toFixed(2)}`);
if (seconds < 15 || seconds > 60) flags.push(`average fight ${seconds.toFixed(1)}s (target 15–60s)`);
if (timeouts / fights > 0.1) flags.push(`timeouts ${pct(timeouts, fights).trim()} (target under 10%)`);
console.log(flags.length ? `\nFlags (${flags.length}):\n  ${flags.join('\n  ')}` : '\nNo balance flags.');
