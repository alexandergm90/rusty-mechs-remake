import type { Build } from './buildCode';
import { RANGE_DISTANCE } from './fightPlan';
import { ARMS, BACKS, CORES, HULLS, LEGS, type Ability, type Slot } from './parts';

/**
 * Garage numbers derived with the same formulas as src/sim/simulate.ts, in
 * player units (per second). Display only: the sim never reads these.
 */

const TPS = 20;

export type BuildSummary = {
  mass: number;
  carry: number;
  /** Percent speed lost to overload (0 when within carry). */
  overload: number;
  /** Arena units per second after overload. */
  speed: number;
  hullHp: number;
  armor: number;
  heatCap: number;
  coolingPerSec: number;
  /** Damage per second if every attack fires on cooldown. */
  dps: number;
  /** Heat per second while attacking on cooldown, before cooling. */
  attackHeatPerSec: number;
  /** Seconds of nonstop attacking before overheating, or null if cooling keeps up. */
  secondsToOverheat: number | null;
  /** Longest weapon reach, in arena units. */
  reach: number;
};

const attacks = (b: Build): Ability[] =>
  [ARMS[b.arms].ability, BACKS[b.back].ability].filter((a): a is Ability => a?.kind === 'attack');

export function summarize(b: Build): BuildSummary {
  const hull = HULLS[b.hull];
  const legs = LEGS[b.legs];
  const core = CORES[b.core];
  const back = BACKS[b.back];
  const mass = hull.mass + ARMS[b.arms].mass + back.mass;
  const speedTick = mass <= legs.carry ? legs.speed : Math.floor((legs.speed * legs.carry) / mass);
  const heatCap = core.heatCap + hull.heatCap;
  const cooling = (core.cooling + back.cooling) * TPS;
  let dps = 0;
  let heat = 0;
  let reach = 0;
  for (const a of attacks(b)) {
    if (a.kind !== 'attack') continue;
    dps += (a.damage * TPS) / a.cooldown;
    heat += (a.heat * TPS) / a.cooldown;
    reach = Math.max(reach, a.maxRange);
  }
  const net = heat - cooling;
  return {
    mass,
    carry: legs.carry,
    overload: Math.round((1 - speedTick / legs.speed) * 100),
    speed: speedTick * TPS,
    hullHp: hull.hp,
    armor: hull.armor,
    heatCap,
    coolingPerSec: cooling,
    dps: Math.round(dps * 10) / 10,
    attackHeatPerSec: Math.round(heat),
    secondsToOverheat: net > 0 ? Math.round((heatCap / net) * 10) / 10 : null,
    reach,
  };
}

/** Range band words for a weapon span. */
export function reachLabel(minRange: number, maxRange: number): string {
  const band = (d: number) => (d <= RANGE_DISTANCE.close + 500 ? 'Close' : d <= RANGE_DISTANCE.mid + 1400 ? 'Mid' : 'Far');
  const lo = band(Math.max(minRange, 1));
  const hi = band(maxRange);
  return lo === hi ? lo : `${lo}–${hi}`;
}

export type Stat = { label: string; value: number; text: string; better: 'higher' | 'lower' };

const stat = (label: string, value: number, text: string | number = value, better: Stat['better'] = 'higher'): Stat =>
  ({ label, value, text: String(text), better });

function abilityStats(a: Ability | null): Stat[] {
  if (!a) return [];
  switch (a.kind) {
    case 'attack':
      return [
        stat('Damage', a.damage),
        stat('Hits/s', Math.round((TPS / a.cooldown) * 10) / 10),
        stat('Heat/hit', a.heat, a.heat, 'lower'),
        stat('Reach', a.maxRange, reachLabel(a.minRange, a.maxRange)),
      ];
    case 'shield': return [stat('Blocks', a.amount), stat('Every', a.cooldown / TPS, `${a.cooldown / TPS}s`, 'lower')];
    case 'dash': return [stat('Boost', a.distance), stat('Every', a.cooldown / TPS, `${a.cooldown / TPS}s`, 'lower')];
    case 'flush': return [stat('Vents', a.percent, `${a.percent}%`), stat('Every', a.cooldown / TPS, `${a.cooldown / TPS}s`, 'lower')];
    case 'overclock': return [stat('Boost for', a.duration / TPS, `${a.duration / TPS}s`), stat('Every', a.cooldown / TPS, `${a.cooldown / TPS}s`, 'lower')];
    case 'repair': return [stat('Repairs', a.amount), stat('Every', a.cooldown / TPS, `${a.cooldown / TPS}s`, 'lower')];
  }
}

/** Card stats for one part, comparable across parts of the same slot. */
export function partStats(slot: Slot, id: number): Stat[] {
  switch (slot) {
    case 'hull': {
      const h = HULLS[id];
      return [stat('Hull HP', h.hp), stat('Armor', h.armor), stat('Heat cap', h.heatCap, h.heatCap > 0 ? `+${h.heatCap}` : h.heatCap), stat('Mass', h.mass, h.mass, 'lower')];
    }
    case 'arms': {
      const a = ARMS[id];
      return [...abilityStats(a.ability), stat('Mass', a.mass, a.mass, 'lower')];
    }
    case 'core': {
      const c = CORES[id];
      return [stat('Cooling/s', c.cooling * TPS), stat('Heat cap', c.heatCap), ...abilityStats(c.ability)];
    }
    case 'legs': {
      const l = LEGS[id];
      return [stat('Speed', l.speed), stat('Carry', l.carry), stat('Stability', l.stability), stat('Leg HP', l.hp)];
    }
    case 'back': {
      const b = BACKS[id];
      const extra = b.cooling ? [stat('Cooling/s', b.cooling * TPS, `+${b.cooling * TPS}`)] : [];
      return [...abilityStats(b.ability), ...extra, stat('Mass', b.mass, b.mass, 'lower')];
    }
  }
}
