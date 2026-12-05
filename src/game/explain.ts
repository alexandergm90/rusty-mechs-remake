import { TICKS_PER_SECOND, type SimResult, type Side } from '../sim/simulate';
import type { Build } from './buildCode';
import { STANCES, VENT_PERCENT, planOf } from './fightPlan';
import { ARMS, BACKS, CORES, HULLS, LEGS } from './parts';
import { summarize } from './stats';

/**
 * Plain-language reasons a fight went the way it did, each with a fix the
 * player can make in the garage or the Fight Plan (pillar 2: lose,
 * understand, re-engineer). Reads only the sim's result and the two builds.
 */

export type Insight = {
  text: string;
  /** What to change. */
  fix?: string;
  /** Where the fix is made. */
  where?: 'plan' | 'garage';
};

export type Explanation = { headline: string; insights: Insight[] };

const secs = (ticks: number) => Math.round(ticks / TICKS_PER_SECOND);
const ARMOR_STANCE: Record<string, number> = { aggressive: 80, balanced: 100, defensive: 140, counter: 100 };
const RADIATOR = CORES.findIndex((c) => c.ability.kind === 'flush');
const BOOSTER = BACKS.findIndex((b) => b.ability?.kind === 'dash');
const STURDIEST_LEGS = LEGS.reduce((best, l, i) => (l.hp > LEGS[best].hp ? i : best), 0);

/** The build's longest-reaching attack. */
function longestAttack(b: Build) {
  const options = [ARMS[b.arms].ability, BACKS[b.back].ability];
  let best: { name: string; minRange: number; maxRange: number } | null = null;
  for (const a of options) if (a?.kind === 'attack' && (!best || a.maxRange > best.maxRange)) best = a;
  return best;
}

/** `side` is the player's side. `plating` is the opponent's league plating percent, if any. */
export function explainFight(result: SimResult, builds: readonly [Build, Build], side: Side, plating = 0): Explanation {
  const me = builds[side];
  const op = builds[1 - side];
  const mine = result.stats[side];
  const theirs = result.stats[1 - side];
  const won = result.winner === side;
  const length = secs(result.ticks);
  const hull = (s: Side) => result.hullPercent[s];

  let headline: string;
  if (result.winner === null) headline = result.reason === 'doubleKo' ? `Both machines went down at ${length}s` : `Dead even on hull at time (${hull(side)}%)`;
  else if (result.reason === 'timeout') headline = won ? `Won on time: ${hull(side)}% hull vs ${hull(1 - side as Side)}%` : `Lost on time: ${hull(side)}% hull vs ${hull(1 - side as Side)}%`;
  else headline = won ? `Knock-out in ${length}s` : `Knocked out after ${length}s`;

  // Each candidate carries a weight; the strongest few are shown.
  const found: (Insight & { weight: number })[] = [];
  const add = (weight: number, insight: Insight) => found.push({ ...insight, weight });

  if (won) {
    add(1, { text: `Dealt ${mine.damageDealt} damage and took ${mine.damageTaken}.` });
    if (!mine.overheats) add(0.5, { text: 'Never overheated.' });
    if (theirs.overheats) add(0.8, { text: `They overheated ${theirs.overheats}× and stalled for ${secs(theirs.ticksStalled)}s.` });
    if (theirs.partsLost) add(0.7, { text: `You broke ${theirs.partsLost} of their parts.` });
    if (result.reason === 'timeout') add(0.9, { text: 'It went the distance. A harder-hitting plan would finish fights sooner.', fix: 'Try an aggressive stance.', where: 'plan' });
  } else {
    const plan = planOf(me);
    const sMe = summarize(me);
    const sOp = summarize(op);

    if (mine.overheats) {
      const fix = plan.stance === 'aggressive'
        ? 'An aggressive stance fires even when it overheats. Balanced holds back.'
        : me.vent > 0
          ? `Vent earlier: ${VENT_PERCENT[Math.max(0, me.vent - 2)]}% instead of ${plan.ventPercent}%.`
          : me.core !== RADIATOR ? `Fit the ${CORES[RADIATOR].name}: it flushes heat on demand.` : 'Fit lighter weapons that make less heat.';
      add(3 + mine.overheats, {
        text: `Overheated ${mine.overheats}× and stood stalled for ${secs(mine.ticksStalled)}s.`,
        fix, where: plan.stance === 'aggressive' || me.vent > 0 ? 'plan' : 'garage',
      });
    }

    const outShare = mine.ticksOutOfRange / Math.max(1, result.ticks);
    if (outShare > 0.25 && secs(mine.ticksOutOfRange) >= 5) {
      const outranged = sOp.reach > sMe.reach + 400;
      const slower = sOp.speed > sMe.speed;
      const farthest = longestAttack(op);
      const myArms = ARMS[me.arms].ability;
      const crowded = myArms.kind === 'attack' && myArms.minRange > 0 && sOp.reach < myArms.minRange * 3;
      const time = `Out of reach for ${secs(mine.ticksOutOfRange)}s`;
      if (crowded && myArms.kind === 'attack') {
        add(2 + outShare * 4, {
          text: `${time}: they got inside your ${myArms.name}'s minimum range.`,
          fix: plan.range === 'far' ? 'Fit legs with more stability so hooks and rushes move you less, or a close-range back weapon.' : 'Set your preferred range to far to keep them off.',
          where: plan.range === 'far' ? 'garage' : 'plan',
        });
      } else {
        add(2 + outShare * 4, {
          text: outranged && farthest ? `${time}: their ${farthest.name} hits from further away than you can.` : `${time} of ${length}s.`,
          fix: me.back !== BOOSTER && (outranged || slower)
            ? `A ${BACKS[BOOSTER].name} closes the gap, or a longer-reaching weapon can answer back.`
            : slower ? `Faster legs would close in: their ${LEGS[op.legs].name} outrun your ${LEGS[me.legs].name}.` : 'Fit a longer-reaching weapon.',
          where: 'garage',
        });
      }
    }

    if (sMe.overload > 0) {
      add(2 + sMe.overload / 15, {
        text: `Overloaded: your ${LEGS[me.legs].name} carry ${sMe.carry} but the machine weighs ${sMe.mass}, so you move ${sMe.overload}% slower.`,
        fix: 'Fit a lighter hull or back unit, or stronger legs.', where: 'garage',
      });
    }

    // Armour that eats small hits.
    const myAttack = ARMS[me.arms].ability;
    if (myAttack.kind === 'attack') {
      const soaked = Math.floor((HULLS[op.hull].armor * ARMOR_STANCE[STANCES[op.stance]]) / 100);
      if (soaked > 0 && soaked * 100 >= myAttack.damage * 25) {
        add(1.8, {
          text: `Their ${HULLS[op.hull].name} armour soaks ${soaked} of every ${myAttack.damage}-damage ${myAttack.name}.`,
          fix: 'Fewer, heavier hits beat armour: try the Steam Hammer.', where: 'garage',
        });
      }
    }

    const broke = result.events.filter((e) => e.type === 'break' && e.side === side);
    for (const e of broke) {
      if (e.type !== 'break') continue;
      const at = secs(e.t);
      if (e.part === 'arms') {
        add(2.5, plan.stance === 'defensive'
          ? { text: `Your arms broke at ${at}s and stopped attacking.`, fix: 'Sturdier arms or a shield on your back would keep them working longer.', where: 'garage' }
          : { text: `Your arms broke at ${at}s and stopped attacking.`, fix: 'A defensive stance takes less damage; a shield buys time.', where: 'plan' });
      } else if (e.part === 'legs') {
        add(1.6, me.legs === STURDIEST_LEGS
          ? { text: `Your legs broke at ${at}s and slowed you to a crawl.` }
          : { text: `Your legs broke at ${at}s and slowed you to a crawl.`, fix: `Sturdier legs: ${LEGS[STURDIEST_LEGS].name} have the most HP.`, where: 'garage' });
      }
      else add(1.2, { text: `Your back unit broke at ${at}s and its ability went with it.` });
    }

    if (secs(mine.ticksVenting) >= 8 && !mine.overheats) {
      add(1.4, {
        text: `Spent ${secs(mine.ticksVenting)}s venting instead of fighting.`,
        fix: plan.ventPercent < 100 ? `Vent later than ${plan.ventPercent}%, or fit a core with more cooling.` : 'Fit a core with more cooling.',
        where: plan.ventPercent < 100 ? 'plan' : 'garage',
      });
    }

    if (theirs.damageAbsorbed >= 60) add(1.3, { text: `Their shield blocked ${theirs.damageAbsorbed} damage.`, fix: 'Shields have cooldowns: a fast, steady weapon wears through.' });

    if (result.reason === 'timeout') add(1.5, { text: 'Time ran out with less hull left than them.', fix: 'Hit harder or protect your hull: try a different stance.', where: 'plan' });

    add(1, { text: `Dealt ${mine.damageDealt} damage, took ${mine.damageTaken}.` });
  }

  if (plating > 0) add(won ? 0.6 : 1.1, { text: `League plating gave them +${plating}% HP and damage.` });

  found.sort((a, b) => b.weight - a.weight);
  return { headline, insights: found.slice(0, won ? 3 : 4).map(({ weight: _w, ...i }) => i) };
}
