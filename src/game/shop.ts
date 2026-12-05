/**
 * Cosmetic purchases. Everything here is non-consumable and changes looks or
 * convenience only: a rival's machine must be beatable by engineering alone,
 * so nothing sold changes how a machine fights. Product IDs must match App
 * Store Connect (store/1.0/products.csv).
 */

export type Product = {
  id: string;
  name: string;
  blurb: string;
  /** Paint indexes this product unlocks. */
  paints?: readonly number[];
  /** Extra Fight Plan preset slots. */
  planSlots?: number;
  /** Other products this one includes. */
  includes?: readonly string[];
};

export const FREE_PAINTS = 8;
export const FREE_PLAN_SLOTS = 2;

export const PRODUCTS: readonly Product[] = [
  {
    id: 'com.rustymechs.game.paints.foundry',
    name: 'Foundry Paints',
    blurb: 'Navy, bone, plum and black iron, with matching trim.',
    paints: [8, 9, 10, 11],
  },
  {
    id: 'com.rustymechs.game.paints.hazard',
    name: 'Hazard Paints',
    blurb: 'Teal, mustard, white enamel and hazard yellow.',
    paints: [12, 13, 14, 15],
  },
  {
    id: 'com.rustymechs.game.planslots',
    name: 'Plan Workshop',
    blurb: `Save ${6} more Fight Plans and switch between them for each rival.`,
    planSlots: 6,
  },
  {
    id: 'com.rustymechs.game.supporter',
    name: 'Supporter Pack',
    blurb: 'Both paint packs and the Plan Workshop, and a thank-you from the scrapyard.',
    includes: ['com.rustymechs.game.paints.foundry', 'com.rustymechs.game.paints.hazard', 'com.rustymechs.game.planslots'],
  },
];

export const PRODUCT_IDS = PRODUCTS.map((p) => p.id);
const BY_ID = new Map(PRODUCTS.map((p) => [p.id, p]));

/** Product IDs in effect, with bundles expanded. */
export function expand(owned: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const id of owned) {
    const p = BY_ID.get(id);
    if (!p) continue;
    out.add(id);
    for (const inner of p.includes ?? []) out.add(inner);
  }
  return out;
}

export type Unlocks = { paints: (paint: number) => boolean; planSlots: number; supporter: boolean };

export function unlocksOf(owned: Iterable<string>): Unlocks {
  const all = expand(owned);
  const paints = new Set<number>();
  let slots = FREE_PLAN_SLOTS;
  for (const id of all) {
    const p = BY_ID.get(id)!;
    for (const paint of p.paints ?? []) paints.add(paint);
    slots += p.planSlots ?? 0;
  }
  return {
    paints: (paint) => paint < FREE_PAINTS || paints.has(paint),
    planSlots: slots,
    supporter: all.has('com.rustymechs.game.supporter'),
  };
}

/** The product that unlocks a paint, for the garage's "get it in the shop" link. */
export const productForPaint = (paint: number) => PRODUCTS.find((p) => p.paints?.includes(paint));

/** True if buying `id` would add nothing (already owned directly or through a bundle). */
export const covered = (id: string, owned: Iterable<string>) => expand(owned).has(id);
