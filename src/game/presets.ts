import type { Build } from './buildCode';

/**
 * Named machines: index 0 is the player's starter, the rest are the rivals
 * offered until the league (milestone 5) exists. Field values index the
 * tables in parts.ts and fightPlan.ts.
 */
export type Preset = { name: string; build: Build };

export const PRESETS: readonly Preset[] = [
  {
    name: 'Rivet',
    build: { hull: 0, arms: 0, core: 0, legs: 0, back: 0, paint: 0, stance: 0, range: 0, vent: 4, priority: 0, lowHp: 1, lowHpAction: 3 },
  },
  {
    name: 'Mule',
    build: { hull: 1, arms: 3, core: 1, legs: 1, back: 1, paint: 1, stance: 3, range: 0, vent: 5, priority: 2, lowHp: 2, lowHpAction: 4 },
  },
  {
    name: 'CopperFox',
    build: { hull: 3, arms: 2, core: 1, legs: 2, back: 2, paint: 6, stance: 1, range: 1, vent: 3, priority: 0, lowHp: 1, lowHpAction: 7 },
  },
  {
    name: 'IronWarden',
    build: { hull: 2, arms: 1, core: 3, legs: 3, back: 1, paint: 12, stance: 2, range: 0, vent: 2, priority: 1, lowHp: 2, lowHpAction: 5 },
  },
  {
    name: 'Sprocket',
    build: { hull: 3, arms: 2, core: 2, legs: 1, back: 3, paint: 2, stance: 0, range: 2, vent: 6, priority: 0, lowHp: 0, lowHpAction: 3 },
  },
  {
    name: 'Ash',
    build: { hull: 1, arms: 1, core: 0, legs: 0, back: 2, paint: 9, stance: 3, range: 0, vent: 7, priority: 2, lowHp: 3, lowHpAction: 2 },
  },
];
