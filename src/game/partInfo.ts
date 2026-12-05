import type { Slot } from './parts';

/** One-line descriptions for the garage, indexed like the catalog. */
export const PART_INFO: Record<Slot, readonly string[]> = {
  hull: [
    'Patched-together plating. Nothing special, nothing missing.',
    'Stores extra heat in its boiler. Built for long brawls.',
    'Thick armor shrugs off rapid fire, but it is heavy and runs hot.',
    'Light lattice frame. Barely loads the legs and holds extra heat.',
  ],
  arms: [
    'Quick spring-loaded punches that shove the target back.',
    'Slow, crushing blows with big knockback. Very hot.',
    'Rapid rivets from mid range. Armor blunts every shot.',
    'Hooks the target and drags it into your reach.',
  ],
  core: [
    'Stoke it for a burst of faster attacks.',
    'Best cooling, plus a coolant flush that dumps heat on demand.',
    'Huge heat capacity, weak cooling. Blow-off speeds up attacks.',
    'Steady cooling and a self-repair that patches the hull.',
  ],
  legs: [
    'Slow and steady. Carries a lot and resists knockback.',
    'Balanced pistons. A solid all-rounder.',
    'Fast, light striders that buckle under heavy loads.',
    'Barely moves, but almost nothing knocks it back.',
  ],
  back: [
    'Empty rack: open vents add cooling.',
    'Raises a guard that blocks the next blows.',
    'Boosts to the preferred range in an instant.',
    'Lobs shells from far away. Useless up close.',
  ],
};

export const SLOT_LABELS: Record<Slot, string> = { hull: 'Hull', arms: 'Arms', core: 'Core', legs: 'Legs', back: 'Back' };
