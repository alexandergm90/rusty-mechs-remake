import AsyncStorage from '@react-native-async-storage/async-storage';

import type { Build } from './buildCode';
import { LOW_HP_ACTIONS, LOW_HP_PERCENT, PRIORITIES, RANGES, STANCES, VENT_PERCENT } from './fightPlan';

/**
 * Saved Fight Plans the player switches between per rival. Only the active
 * plan is part of the build code, so presets are a local convenience and
 * never change how a machine fights on the boards.
 */

export const PLAN_FIELDS = ['stance', 'range', 'vent', 'priority', 'lowHp', 'lowHpAction'] as const;
export type PlanFields = Pick<Build, (typeof PLAN_FIELDS)[number]>;
/** Slot index → saved plan, or null for an empty slot. */
export type PlanPresets = (PlanFields | null)[];

const KEY = 'rusty.plans.v1';
const SIZES: Record<(typeof PLAN_FIELDS)[number], number> = {
  stance: STANCES.length, range: RANGES.length, vent: VENT_PERCENT.length,
  priority: PRIORITIES.length, lowHp: LOW_HP_PERCENT.length, lowHpAction: LOW_HP_ACTIONS.length,
};

export const planFields = (b: Build): PlanFields =>
  ({ stance: b.stance, range: b.range, vent: b.vent, priority: b.priority, lowHp: b.lowHp, lowHpAction: b.lowHpAction });

export const samePlan = (a: PlanFields, b: PlanFields) => PLAN_FIELDS.every((f) => a[f] === b[f]);

function valid(v: unknown): PlanFields | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  for (const f of PLAN_FIELDS) {
    const n = o[f];
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 0 || n >= SIZES[f]) return null;
  }
  return planFields(o as unknown as Build);
}

export async function loadPresets(): Promise<PlanPresets> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    const list = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(list) ? list.map(valid) : [];
  } catch {
    return [];
  }
}

export async function savePresets(presets: PlanPresets): Promise<void> {
  await AsyncStorage.setItem(KEY, JSON.stringify(presets));
}
