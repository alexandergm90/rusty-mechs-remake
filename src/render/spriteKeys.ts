import { CATALOG } from '../game/parts';

/**
 * Every sprite piece the rig can draw, as `slot/partId/piece`. The art import
 * script checks drops against this list, and docs/ART_SPEC.md describes each.
 * Cores have no visible piece: their heat shows in the hull's core window.
 */
export function piecesFor(slot: 'hull' | 'arms' | 'legs' | 'back', id: number): readonly string[] {
  switch (slot) {
    case 'hull':
      return ['body'];
    case 'arms':
      return ['tool', 'shoulder'];
    case 'back':
      return ['unit'];
    case 'legs':
      return id === 0 ? ['tread', 'strut'] : id === 3 ? ['upper', 'foot'] : ['upper', 'lower', 'foot'];
  }
}

export function allSpriteKeys(): string[] {
  const keys: string[] = [];
  for (const slot of ['hull', 'arms', 'legs', 'back'] as const) {
    CATALOG[slot].forEach((_, id) => {
      for (const piece of piecesFor(slot, id)) keys.push(`${slot}/${id}/${piece}`);
    });
  }
  return keys;
}

/** The paint mask of a sprite is stored as a second image under this key. */
export const paintKey = (key: string) => `${key}#paint`;
