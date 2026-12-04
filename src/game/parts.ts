/**
 * Parts catalog. A part's ID is its index in its slot's array, and IDs live
 * inside leaderboard build codes (6 bits per slot, so at most 64 per slot).
 *
 * APPEND ONLY. Never reorder, remove or reuse an entry. To retire a part, keep
 * it in place and hide it from the shop. Stat changes alter how old rival
 * builds fight, so batch them into balance patches.
 *
 * Units: distance in arena units (arena is 10_000 wide), time in sim ticks
 * (20 per second), heat in heat points. All values are integers.
 */

export type Slot = 'hull' | 'arms' | 'core' | 'legs' | 'back';
export const SLOTS: readonly Slot[] = ['hull', 'arms', 'core', 'legs', 'back'];

export type Ability =
  /** Hits the enemy if distance is within [minRange, maxRange]. */
  | { kind: 'attack'; name: string; damage: number; minRange: number; maxRange: number; knockback: number; cooldown: number; heat: number }
  /** Absorbs up to `amount` damage for `duration` ticks. */
  | { kind: 'shield'; name: string; amount: number; duration: number; cooldown: number; heat: number }
  /** Instantly moves up to `distance` toward the preferred range. */
  | { kind: 'dash'; name: string; distance: number; cooldown: number; heat: number }
  /** Removes `percent` of max heat. */
  | { kind: 'flush'; name: string; percent: number; cooldown: number; heat: number }
  /** Cooldowns tick twice as fast for `duration` ticks; ability heat +50%. */
  | { kind: 'overclock'; name: string; duration: number; cooldown: number; heat: number }
  /** Restores `amount` hull HP. */
  | { kind: 'repair'; name: string; amount: number; cooldown: number; heat: number };

export type Hull = { name: string; hp: number; armor: number; mass: number; heatCap: number };
export type Arms = { name: string; hp: number; mass: number; ability: Ability };
export type Core = { name: string; cooling: number; heatCap: number; ability: Ability };
export type Legs = { name: string; hp: number; speed: number; carry: number; stability: number };
/** `cooling` is added to the core's cooling (open racks vent better). */
export type Back = { name: string; hp: number; mass: number; cooling: number; ability: Ability | null };

export const HULLS: readonly Hull[] = [
  { name: 'Scrap Shell', hp: 320, armor: 3, mass: 30, heatCap: 0 },
  { name: 'Boiler Hull', hp: 340, armor: 3, mass: 40, heatCap: 350 },
  { name: 'Riveted Plate', hp: 350, armor: 4, mass: 58, heatCap: -150 },
  { name: 'Featherframe', hp: 320, armor: 2, mass: 16, heatCap: 350 },
];

export const ARMS: readonly Arms[] = [
  {
    name: 'Spring Fist', hp: 120, mass: 20,
    ability: { kind: 'attack', name: 'Spring Punch', damage: 26, minRange: 0, maxRange: 1300, knockback: 250, cooldown: 15, heat: 100 },
  },
  {
    name: 'Steam Hammer', hp: 140, mass: 34,
    ability: { kind: 'attack', name: 'Hammer Blow', damage: 52, minRange: 0, maxRange: 1100, knockback: 600, cooldown: 36, heat: 290 },
  },
  {
    name: 'Rivet Gun', hp: 100, mass: 18,
    ability: { kind: 'attack', name: 'Rivet Burst', damage: 15, minRange: 600, maxRange: 3800, knockback: 60, cooldown: 8, heat: 75 },
  },
  {
    name: 'Hook Claw', hp: 130, mass: 24,
    ability: { kind: 'attack', name: 'Hook', damage: 20, minRange: 0, maxRange: 1700, knockback: -500, cooldown: 13, heat: 75 },
  },
];

export const CORES: readonly Core[] = [
  {
    name: 'Coal Furnace', cooling: 5, heatCap: 1000,
    ability: { kind: 'overclock', name: 'Stoke', duration: 100, cooldown: 320, heat: 0 },
  },
  {
    name: 'Radiator Core', cooling: 8, heatCap: 900,
    ability: { kind: 'flush', name: 'Coolant Flush', percent: 55, cooldown: 260, heat: 0 },
  },
  {
    name: 'Pressure Boiler', cooling: 4, heatCap: 1400,
    ability: { kind: 'overclock', name: 'Blow-off', duration: 60, cooldown: 240, heat: 0 },
  },
  {
    name: 'Clockwork Core', cooling: 6, heatCap: 1000,
    ability: { kind: 'repair', name: 'Self-Repair', amount: 45, cooldown: 200, heat: 90 },
  },
];

export const LEGS: readonly Legs[] = [
  { name: 'Stub Treads', hp: 150, speed: 32, carry: 80, stability: 55 },
  { name: 'Twin Pistons', hp: 120, speed: 44, carry: 70, stability: 30 },
  { name: 'Strider Legs', hp: 95, speed: 58, carry: 55, stability: 15 },
  { name: 'Anchor Feet', hp: 180, speed: 24, carry: 100, stability: 85 },
];

export const BACKS: readonly Back[] = [
  { name: 'Empty Rack', hp: 0, mass: 0, cooling: 3, ability: null },
  {
    name: 'Guard Plate', hp: 120, mass: 22, cooling: 0,
    ability: { kind: 'shield', name: 'Brace', amount: 35, duration: 80, cooldown: 190, heat: 50 },
  },
  {
    name: 'Jump Booster', hp: 90, mass: 14, cooling: 0,
    ability: { kind: 'dash', name: 'Boost', distance: 1800, cooldown: 90, heat: 90 },
  },
  {
    name: 'Flak Mortar', hp: 100, mass: 26, cooling: 0,
    ability: { kind: 'attack', name: 'Mortar Shell', damage: 34, minRange: 2000, maxRange: 10_000, knockback: 150, cooldown: 60, heat: 120 },
  },
];

export const CATALOG = { hull: HULLS, arms: ARMS, core: CORES, legs: LEGS, back: BACKS } as const;
