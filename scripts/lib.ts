/// <reference types="node" />
import { createHash } from 'node:crypto';

import type { Build } from '../src/game/buildCode';
import { LOW_HP_ACTIONS, LOW_HP_PERCENT, PRIORITIES, RANGES, STANCES, VENT_PERCENT } from '../src/game/fightPlan';
import { CATALOG, SLOTS } from '../src/game/parts';
import type { Rng } from '../src/sim/rng';

export function randomBuild(rng: Rng): Build {
  return {
    hull: rng.int(CATALOG.hull.length),
    arms: rng.int(CATALOG.arms.length),
    core: rng.int(CATALOG.core.length),
    legs: rng.int(CATALOG.legs.length),
    back: rng.int(CATALOG.back.length),
    paint: rng.int(16),
    stance: rng.int(STANCES.length),
    range: rng.int(RANGES.length),
    vent: rng.int(VENT_PERCENT.length),
    priority: rng.int(PRIORITIES.length),
    lowHp: rng.int(LOW_HP_PERCENT.length),
    lowHpAction: rng.int(LOW_HP_ACTIONS.length),
  };
}

export function describe(b: Build): string {
  const parts = SLOTS.map((slot) => CATALOG[slot][b[slot]].name).join(' / ');
  return `${parts} | ${STANCES[b.stance]} ${RANGES[b.range]} vent ${VENT_PERCENT[b.vent]}% ` +
    `${PRIORITIES[b.priority].join('>')} lowHP ${LOW_HP_PERCENT[b.lowHp]}%→${LOW_HP_ACTIONS[b.lowHpAction]}`;
}

export const sha256 = (value: unknown) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

export function deepFreeze<T>(value: T): T {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.freeze(value);
    for (const child of Object.values(value)) deepFreeze(child);
  }
  return value;
}

export const pct = (n: number, d: number) => (d === 0 ? '  -  ' : `${((n * 100) / d).toFixed(1).padStart(5)}%`);
