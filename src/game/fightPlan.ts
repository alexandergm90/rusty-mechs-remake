import type { Build } from './buildCode';

/**
 * Fight Plan option tables. The build code stores indexes into these tables,
 * so they are APPEND ONLY within their bit width (see buildCode.ts).
 */

export const STANCES = ['aggressive', 'balanced', 'defensive', 'counter'] as const;
export type Stance = (typeof STANCES)[number];

export const RANGES = ['close', 'mid', 'far'] as const;
export type Range = (typeof RANGES)[number];
/** Distance each range band tries to hold, in arena units. */
export const RANGE_DISTANCE: Record<Range, number> = { close: 800, mid: 2400, far: 5200 };

/** Vent voluntarily at this percent of max heat. 100 means never vent early. */
export const VENT_PERCENT = [50, 57, 64, 71, 78, 85, 92, 100] as const;

export type AbilitySlot = 'arms' | 'back' | 'core';
export const PRIORITIES: readonly (readonly AbilitySlot[])[] = [
  ['arms', 'back', 'core'],
  ['arms', 'core', 'back'],
  ['back', 'arms', 'core'],
  ['back', 'core', 'arms'],
  ['core', 'arms', 'back'],
  ['core', 'back', 'arms'],
];

/** Low-HP rule fires once hull HP drops to this percent or below. */
export const LOW_HP_PERCENT = [25, 40, 55, 70] as const;

export const LOW_HP_ACTIONS = [
  'hold', // keep the plan
  'retreat', // far range, defensive stance
  'closeIn', // close range, aggressive stance
  'allIn', // aggressive, never vent early
  'shieldUp', // back ability first, defensive stance
  'coreFirst', // core ability first
  'safeVent', // vent at 50% heat
  'kite', // far range, keep stance
] as const;
export type LowHpAction = (typeof LOW_HP_ACTIONS)[number];

export type FightPlan = {
  stance: Stance;
  range: Range;
  ventPercent: number;
  priority: readonly AbilitySlot[];
  lowHpPercent: number;
  lowHpAction: LowHpAction;
};

/** Index fields are range-checked by encodeBuild; out-of-table indexes fall back to the first option. */
export function planOf(build: Build): FightPlan {
  return {
    stance: STANCES[build.stance] ?? STANCES[0],
    range: RANGES[build.range] ?? RANGES[0],
    ventPercent: VENT_PERCENT[build.vent] ?? VENT_PERCENT[0],
    priority: PRIORITIES[build.priority] ?? PRIORITIES[0],
    lowHpPercent: LOW_HP_PERCENT[build.lowHp] ?? LOW_HP_PERCENT[0],
    lowHpAction: LOW_HP_ACTIONS[build.lowHpAction] ?? LOW_HP_ACTIONS[0],
  };
}
