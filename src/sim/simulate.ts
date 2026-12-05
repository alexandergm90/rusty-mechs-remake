import type { Build } from '../game/buildCode';
import { RANGE_DISTANCE, planOf, type AbilitySlot, type FightPlan, type Range, type Stance } from '../game/fightPlan';
import { ARMS, BACKS, CORES, HULLS, LEGS, type Ability } from '../game/parts';
import { createRng, type Rng } from './rng';

/**
 * Deterministic battle simulation: the result is a pure function of
 * (left build, right build, seed). Integer math only, no Math.random, no Date.
 * The renderer replays `events` (and `frames` when recorded); it never decides
 * outcomes. Changing anything here changes how saved rival builds fight.
 */

export const TICKS_PER_SECOND = 20;
export const MAX_TICKS = 90 * TICKS_PER_SECOND;
export const ARENA_WIDTH = 10_000;
const MIN_GAP = 400;
const START_X = [2500, 7500] as const;
const RANGE_SLACK = 150;
const MOVE_HEAT = 1;
const VENT_UNTIL_PERCENT = 25;
const VENT_COOLING_MULTIPLIER = 3;
const OVERHEAT_STALL_TICKS = 60;
const RIPOSTE_TICKS = 30;
/** Sudden death: the arena walls close in from 60s to 75s, down to this width. */
export const WALLS_START_TICK = 60 * TICKS_PER_SECOND;
const WALLS_END_TICK = 75 * TICKS_PER_SECOND;
const WALLS_FINAL_WIDTH = 1000;

/** Arena bounds [lo, hi] at a tick. */
export function arenaBounds(tick: number): [number, number] {
  if (tick < WALLS_START_TICK) return [0, ARENA_WIDTH];
  const progress = Math.min(tick - WALLS_START_TICK, WALLS_END_TICK - WALLS_START_TICK);
  const shrink = Math.floor(((ARENA_WIDTH - WALLS_FINAL_WIDTH) / 2) * progress / (WALLS_END_TICK - WALLS_START_TICK));
  return [shrink, ARENA_WIDTH - shrink];
}

export type Side = 0 | 1;
export type HitPart = 'hull' | 'arms' | 'legs' | 'back';

export type SimEvent =
  | { t: number; side: Side; type: 'attack'; slot: AbilitySlot; name: string }
  | { t: number; side: Side; type: 'hit'; part: HitPart; damage: number; absorbed: number }
  | { t: number; side: Side; type: 'break'; part: Exclude<HitPart, 'hull'> }
  | { t: number; side: Side; type: 'shield' | 'dash' | 'flush' | 'overclock' | 'repair'; name: string; amount: number }
  | { t: number; side: Side; type: 'vent' | 'ventEnd' | 'overheat' | 'recover' | 'lowHp' | 'ko' }
  | { t: number; type: 'walls' };

export type SideStats = {
  damageDealt: number;
  damageTaken: number;
  damageAbsorbed: number;
  overheats: number;
  ticksStalled: number;
  ticksVenting: number;
  /** Ticks where no attack ability could reach the enemy. */
  ticksOutOfRange: number;
  partsLost: number;
};

export type SimResult = {
  /** null is a draw. */
  winner: Side | null;
  reason: 'ko' | 'timeout' | 'doubleKo';
  ticks: number;
  hullPercent: [number, number];
  stats: [SideStats, SideStats];
  events: SimEvent[];
  /** When recorded: per tick [leftX, rightX, leftHeat, rightHeat]. */
  frames?: number[];
};

type Parts = { hull: number; arms: number; legs: number; back: number };

type Fighter = {
  side: Side;
  /** League plating: percent added to max HP and damage (0 for normal fights). */
  boost: number;
  plan: FightPlan;
  x: number;
  hp: Parts;
  maxHp: Parts;
  armor: number;
  speed: number;
  stability: number;
  heat: number;
  heatCap: number;
  cooling: number;
  abilities: Record<AbilitySlot, Ability | null>;
  cooldowns: Record<AbilitySlot, number>;
  stall: number;
  venting: boolean;
  shield: number;
  shieldTicks: number;
  overclock: number;
  riposte: number;
  lowHp: boolean;
  stats: SideStats;
};

type Tactics = { stance: Stance; range: Range; ventPercent: number; priority: readonly AbilitySlot[] };
type Intent = { move: number; use: AbilitySlot | null; startVent: boolean };

const STANCE_DAMAGE: Record<Stance, number> = { aggressive: 115, balanced: 100, defensive: 95, counter: 90 };
const STANCE_ARMOR: Record<Stance, number> = { aggressive: 80, balanced: 100, defensive: 140, counter: 100 };
const STANCE_HEAT: Record<Stance, number> = { aggressive: 100, balanced: 100, defensive: 80, counter: 100 };
const RIPOSTE_DAMAGE = 118;

/** True if every part ID exists in this app's catalog. Newer builds may not. */
export function isPlayable(build: Build): boolean {
  return build.hull < HULLS.length && build.arms < ARMS.length && build.core < CORES.length &&
    build.legs < LEGS.length && build.back < BACKS.length;
}

/**
 * League plating: scales a value by `boost` percent. League gauntlet opponents
 * get it so later rounds escalate; every other fight uses 0, which leaves the
 * value untouched.
 */
export function boosted(value: number, boost: number): number {
  return boost === 0 ? value : Math.max(1, Math.floor((value * (100 + boost)) / 100));
}

function createFighter(build: Build, side: Side, boost: number): Fighter {
  const hull = HULLS[build.hull];
  const arms = ARMS[build.arms];
  const core = CORES[build.core];
  const legs = LEGS[build.legs];
  const back = BACKS[build.back];
  const mass = hull.mass + arms.mass + back.mass;
  // A missing back unit (0 HP) stays missing under plating.
  const maxHp = {
    hull: boosted(hull.hp, boost), arms: boosted(arms.hp, boost),
    legs: boosted(legs.hp, boost), back: back.hp ? boosted(back.hp, boost) : 0,
  };
  return {
    side,
    boost,
    plan: planOf(build),
    x: START_X[side],
    hp: { ...maxHp },
    maxHp,
    armor: hull.armor,
    // Overloaded legs slow down in proportion to the excess mass.
    speed: mass <= legs.carry ? legs.speed : Math.floor((legs.speed * legs.carry) / mass),
    stability: legs.stability,
    heat: 0,
    heatCap: core.heatCap + hull.heatCap,
    cooling: core.cooling + back.cooling,
    abilities: { arms: arms.ability, back: back.ability, core: core.ability },
    cooldowns: { arms: 0, back: 0, core: 0 },
    stall: 0,
    venting: false,
    shield: 0,
    shieldTicks: 0,
    overclock: 0,
    riposte: 0,
    lowHp: false,
    stats: {
      damageDealt: 0, damageTaken: 0, damageAbsorbed: 0, overheats: 0,
      ticksStalled: 0, ticksVenting: 0, ticksOutOfRange: 0, partsLost: 0,
    },
  };
}

function tactics(f: Fighter): Tactics {
  const { stance, range, ventPercent, priority } = f.plan;
  const base: Tactics = { stance, range, ventPercent, priority };
  if (!f.lowHp) return base;
  switch (f.plan.lowHpAction) {
    case 'hold': return base;
    case 'retreat': return { ...base, range: 'far', stance: 'defensive' };
    case 'closeIn': return { ...base, range: 'close', stance: 'aggressive' };
    case 'allIn': return { ...base, stance: 'aggressive', ventPercent: 100 };
    case 'shieldUp': return { ...base, stance: 'defensive', priority: ['back', ...priority.filter((s) => s !== 'back')] };
    case 'coreFirst': return { ...base, priority: ['core', ...priority.filter((s) => s !== 'core')] };
    case 'safeVent': return { ...base, ventPercent: Math.min(ventPercent, 50) };
    case 'kite': return { ...base, range: 'far' };
  }
}

function slotWorks(f: Fighter, slot: AbilitySlot): boolean {
  if (slot === 'arms') return f.hp.arms > 0;
  if (slot === 'back') return f.hp.back > 0;
  return true;
}

function abilityHeat(f: Fighter, ability: Ability, stance: Stance): number {
  const overclocked = f.overclock > 0 ? 150 : 100;
  return Math.floor((ability.heat * overclocked * STANCE_HEAT[stance]) / 10_000);
}

function canReach(f: Fighter, dist: number): boolean {
  for (const slot of ['arms', 'back'] as const) {
    const a = f.abilities[slot];
    if (a?.kind === 'attack' && slotWorks(f, slot) && dist >= a.minRange && dist <= a.maxRange) return true;
  }
  return false;
}

function usable(f: Fighter, slot: AbilitySlot, dist: number, t: Tactics): boolean {
  const ability = f.abilities[slot];
  if (!ability || f.cooldowns[slot] > 0 || !slotWorks(f, slot)) return false;
  const heat = abilityHeat(f, ability, t.stance);
  // Only aggressive machines will take an action that overheats them.
  if (t.stance !== 'aggressive' && f.heat + heat >= f.heatCap) return false;
  switch (ability.kind) {
    case 'attack': return dist >= ability.minRange && dist <= ability.maxRange;
    case 'shield': return f.shieldTicks === 0;
    case 'dash': return Math.abs(dist - holdDistance(f, t.range)) > 1000;
    case 'flush': return f.heat * 100 >= f.heatCap * 50;
    case 'overclock': return f.overclock === 0 && canReach(f, dist);
    case 'repair': return f.hp.hull * 100 <= f.maxHp.hull * 80;
  }
}

/** Reads state only. Both sides decide from the same snapshot. */
function decide(f: Fighter, dist: number): Intent {
  const idle: Intent = { move: 0, use: null, startVent: false };
  if (f.stall > 0 || f.venting) return idle;
  const t = tactics(f);
  if (t.ventPercent < 100 && f.heat * 100 >= f.heatCap * t.ventPercent) return { ...idle, startVent: true };
  const use = t.priority.find((slot) => usable(f, slot, dist, t)) ?? null;
  const target = holdDistance(f, t.range);
  const speed = f.hp.legs > 0 ? f.speed : Math.floor(f.speed / 3);
  // Positive move means toward the enemy.
  let move = 0;
  if (dist > target + RANGE_SLACK) move = Math.min(speed, dist - target);
  else if (dist < target - RANGE_SLACK) move = -Math.min(speed, target - dist);
  return { move, use, startVent: false };
}

const toward = (side: Side) => (side === 0 ? 1 : -1);

/**
 * The distance a machine tries to hold: its preferred range, clamped into the
 * span its working weapons can reach. A machine with no working weapon keeps
 * its preferred range.
 */
function holdDistance(f: Fighter, range: Range): number {
  let lo = Infinity;
  let hi = -Infinity;
  for (const slot of ['arms', 'back'] as const) {
    const a = f.abilities[slot];
    if (a?.kind !== 'attack' || !slotWorks(f, slot)) continue;
    lo = Math.min(lo, a.minRange);
    hi = Math.max(hi, a.maxRange);
  }
  const preferred = RANGE_DISTANCE[range];
  if (hi < 0) return preferred;
  return Math.max(lo + 200, Math.min(preferred, hi - 200));
}

/** Keep both machines inside the walls and at least MIN_GAP apart, left on the left. */
function clampPositions(left: Fighter, right: Fighter, tick: number) {
  const [lo, hi] = arenaBounds(tick);
  left.x = Math.max(lo, Math.min(left.x, hi - MIN_GAP));
  right.x = Math.max(lo + MIN_GAP, Math.min(right.x, hi));
  const overlap = left.x + MIN_GAP - right.x;
  if (overlap > 0) {
    const half = Math.floor(overlap / 2);
    left.x -= half;
    right.x += overlap - half;
    if (left.x < lo) { right.x += lo - left.x; left.x = lo; }
    if (right.x > hi) { left.x -= right.x - hi; right.x = hi; }
  }
}

export type SimOptions = {
  record?: boolean;
  /** League plating per side in percent, for gauntlet opponents. Default [0, 0]. */
  boost?: readonly [number, number];
};

export function simulate(leftBuild: Build, rightBuild: Build, seed: number, options: SimOptions = {}): SimResult {
  if (!isPlayable(leftBuild) || !isPlayable(rightBuild)) throw new RangeError('Build uses parts this app does not have');
  const rng = createRng(seed);
  const boost = options.boost ?? [0, 0];
  const fighters = [createFighter(leftBuild, 0, boost[0]), createFighter(rightBuild, 1, boost[1])] as const;
  const [left, right] = fighters;
  const events: SimEvent[] = [];
  const frames: number[] | undefined = options.record ? [] : undefined;
  let tick = 0;

  for (; tick < MAX_TICKS; tick++) {
    if (tick === WALLS_START_TICK) events.push({ t: tick, type: 'walls' });
    for (const f of fighters) upkeep(f, tick, events);

    const dist = right.x - left.x;
    const intents = [decide(left, dist), decide(right, dist)] as const;

    // Movement resolves together; abilities use the snapshot distance.
    for (const f of fighters) {
      const intent = intents[f.side];
      if (intent.startVent) {
        f.venting = true;
        events.push({ t: tick, side: f.side, type: 'vent' });
      }
      if (intent.move !== 0) {
        f.x += intent.move * toward(f.side);
        f.heat += MOVE_HEAT;
      }
      if (!canReach(f, dist)) f.stats.ticksOutOfRange++;
    }
    clampPositions(left, right, tick);

    // Phase 1: self effects and attack rolls for both sides. Phase 2: hits land.
    // Nothing a hit changes (shield, riposte, HP) can affect the other side's roll.
    const attacks: (PendingAttack | null)[] = [null, null];
    for (const f of fighters) {
      const slot = intents[f.side].use;
      if (slot) attacks[f.side] = activate(f, fighters[1 - f.side], slot, dist, tick, rng, events);
    }
    for (const f of fighters) {
      const attack = attacks[f.side];
      if (attack) land(f, fighters[1 - f.side], attack, tick, rng, events);
    }
    clampPositions(left, right, tick); // knockback and dashes
    for (const f of fighters) checkHeat(f, tick, events);

    if (frames) frames.push(left.x, right.x, left.heat, right.heat);

    const leftDown = left.hp.hull <= 0;
    const rightDown = right.hp.hull <= 0;
    if (leftDown || rightDown) {
      if (leftDown) events.push({ t: tick, side: 0, type: 'ko' });
      if (rightDown) events.push({ t: tick, side: 1, type: 'ko' });
      return finish(fighters, leftDown && rightDown ? null : leftDown ? 1 : 0,
        leftDown && rightDown ? 'doubleKo' : 'ko', tick + 1, events, frames);
    }
  }

  // Timeout: the healthier hull (by percent) wins.
  const pct = (f: Fighter) => Math.floor((f.hp.hull * 1000) / f.maxHp.hull);
  const winner = pct(left) === pct(right) ? null : pct(left) > pct(right) ? 0 : 1;
  return finish(fighters, winner, 'timeout', tick, events, frames);
}

function upkeep(f: Fighter, tick: number, events: SimEvent[]) {
  const tickDown = f.overclock > 0 ? 2 : 1;
  for (const slot of ['arms', 'back', 'core'] as const) f.cooldowns[slot] = Math.max(0, f.cooldowns[slot] - tickDown);
  if (f.overclock > 0) f.overclock--;
  if (f.riposte > 0) f.riposte--;
  if (f.shieldTicks > 0 && --f.shieldTicks === 0) f.shield = 0;

  let cooling = f.cooling;
  if (f.venting) {
    cooling *= VENT_COOLING_MULTIPLIER;
    f.stats.ticksVenting++;
  } else if (f.stall > 0) {
    cooling *= 2;
    f.stats.ticksStalled++;
  }
  f.heat = Math.max(0, f.heat - cooling);

  if (f.venting && f.heat * 100 <= f.heatCap * VENT_UNTIL_PERCENT) {
    f.venting = false;
    events.push({ t: tick, side: f.side, type: 'ventEnd' });
  }
  if (f.stall > 0 && --f.stall === 0) events.push({ t: tick, side: f.side, type: 'recover' });

  if (!f.lowHp && f.hp.hull * 100 <= f.maxHp.hull * f.plan.lowHpPercent) {
    f.lowHp = true;
    events.push({ t: tick, side: f.side, type: 'lowHp' });
  }
}

function checkHeat(f: Fighter, tick: number, events: SimEvent[]) {
  if (f.heat < f.heatCap || f.stall > 0) return;
  f.heat = f.heatCap;
  f.stall = OVERHEAT_STALL_TICKS;
  f.venting = false;
  f.stats.overheats++;
  events.push({ t: tick, side: f.side, type: 'overheat' });
}

type PendingAttack = { damage: number; knockback: number };

function activate(
  f: Fighter, enemy: Fighter, slot: AbilitySlot, dist: number, tick: number, rng: Rng, events: SimEvent[],
): PendingAttack | null {
  const ability = f.abilities[slot];
  if (!ability) return null;
  const t = tactics(f);
  f.cooldowns[slot] = ability.cooldown;
  f.heat += abilityHeat(f, ability, t.stance);
  const side = f.side;
  switch (ability.kind) {
    case 'attack': {
      events.push({ t: tick, side, type: 'attack', slot, name: ability.name });
      const stanceDamage = t.stance === 'counter' && f.riposte > 0 ? RIPOSTE_DAMAGE : STANCE_DAMAGE[t.stance];
      const variance = 90 + rng.int(21);
      const raw = boosted(Math.floor((ability.damage * stanceDamage * variance) / 10_000), f.boost);
      const armor = Math.floor((enemy.armor * STANCE_ARMOR[tactics(enemy).stance]) / 100);
      return { damage: Math.max(1, raw - armor), knockback: ability.knockback };
    }
    case 'shield':
      f.shield = ability.amount;
      f.shieldTicks = ability.duration;
      events.push({ t: tick, side, type: 'shield', name: ability.name, amount: ability.amount });
      return null;
    case 'dash': {
      // Uses the tick's snapshot distance so the other side's dash cannot affect it.
      const target = holdDistance(f, t.range);
      const delta = Math.min(ability.distance, Math.abs(dist - target));
      f.x += (dist > target ? delta : -delta) * toward(side);
      events.push({ t: tick, side, type: 'dash', name: ability.name, amount: delta });
      return null;
    }
    case 'flush': {
      const removed = Math.min(f.heat, Math.floor((f.heatCap * ability.percent) / 100));
      f.heat -= removed;
      events.push({ t: tick, side, type: 'flush', name: ability.name, amount: removed });
      return null;
    }
    case 'overclock':
      f.overclock = ability.duration;
      events.push({ t: tick, side, type: 'overclock', name: ability.name, amount: ability.duration });
      return null;
    case 'repair': {
      const healed = Math.min(ability.amount, f.maxHp.hull - f.hp.hull);
      f.hp.hull += healed;
      events.push({ t: tick, side, type: 'repair', name: ability.name, amount: healed });
      return null;
    }
  }
}

function land(attacker: Fighter, target: Fighter, attack: PendingAttack, tick: number, rng: Rng, events: SimEvent[]) {
  hit(attacker, target, attack.damage, tick, rng, events);
  if (attack.knockback !== 0) {
    // Positive pushes the target away, negative (hooks) pulls it in.
    const push = Math.floor((attack.knockback * (100 - target.stability)) / 100);
    target.x += push * toward(attacker.side);
  }
}

function hit(attacker: Fighter, target: Fighter, damage: number, tick: number, rng: Rng, events: SimEvent[]) {
  const roll = rng.int(100);
  let part: HitPart = roll < 55 ? 'hull' : roll < 75 ? 'arms' : roll < 90 ? 'legs' : 'back';
  if (part !== 'hull' && target.hp[part] <= 0) part = 'hull';

  const absorbed = Math.min(target.shield, damage);
  target.shield -= absorbed;
  const dealt = damage - absorbed;
  target.stats.damageAbsorbed += absorbed;
  events.push({ t: tick, side: target.side, type: 'hit', part, damage: dealt, absorbed });
  if (dealt === 0) return;

  target.hp[part] = Math.max(0, target.hp[part] - dealt);
  attacker.stats.damageDealt += dealt;
  target.stats.damageTaken += dealt;
  if (tactics(target).stance === 'counter') target.riposte = RIPOSTE_TICKS;
  if (part !== 'hull' && target.hp[part] === 0) {
    target.stats.partsLost++;
    events.push({ t: tick, side: target.side, type: 'break', part });
  }
}

function finish(
  fighters: readonly [Fighter, Fighter], winner: Side | null, reason: SimResult['reason'],
  ticks: number, events: SimEvent[], frames: number[] | undefined,
): SimResult {
  const pct = (f: Fighter) => Math.max(0, Math.floor((f.hp.hull * 100) / f.maxHp.hull));
  return {
    winner,
    reason,
    ticks,
    hullPercent: [pct(fighters[0]), pct(fighters[1])],
    stats: [fighters[0].stats, fighters[1].stats],
    events,
    ...(frames ? { frames } : {}),
  };
}
