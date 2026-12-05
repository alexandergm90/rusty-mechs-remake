import type { Build } from '../game/buildCode';
import { CORES, HULLS } from '../game/parts';
import { TICKS_PER_SECOND, boosted, type HitPart, type SimEvent, type SimResult, type Side } from '../sim/simulate';

/**
 * Precomputed playback data for one recorded fight. The renderer only reads
 * this; it never runs game logic. Because the whole fight is known up front,
 * effects can start before their event (wind-ups, mortar arcs).
 */
export type Timeline = {
  builds: readonly [Build, Build];
  result: SimResult;
  ticks: number;
  /** Seconds of fight, excluding the epilogue. */
  duration: number;
  x: readonly [Int32Array, Int32Array];
  heat: readonly [Int32Array, Int32Array];
  heatCap: readonly [number, number];
  /** Hull HP at the end of each tick. */
  hull: readonly [Int32Array, Int32Array];
  maxHull: readonly [number, number];
  /** Cumulative distance walked, for leg cycles. */
  travel: readonly [Float64Array, Float64Array];
  /** Tick each limb broke, or Infinity. */
  broken: readonly [Record<Exclude<HitPart, 'hull'>, number>, Record<Exclude<HitPart, 'hull'>, number>];
  /** Per-tick flags: 1 venting, 2 overheated. */
  status: readonly [Uint8Array, Uint8Array];
  events: readonly SimEvent[];
  koTick: number;
  wallsTick: number;
};

/** Seconds shown after the last tick (KO collapse, banner). */
export const EPILOGUE = 2.5;

/** `boost` must match the plating the fight was simulated with. */
export function buildTimeline(builds: readonly [Build, Build], result: SimResult, boost: readonly [number, number] = [0, 0]): Timeline {
  const frames = result.frames;
  if (!frames) throw new Error('buildTimeline needs a recorded fight: simulate(..., { record: true })');
  const n = result.ticks;
  const x = [new Int32Array(n), new Int32Array(n)] as const;
  const heat = [new Int32Array(n), new Int32Array(n)] as const;
  const travel = [new Float64Array(n), new Float64Array(n)] as const;
  for (let i = 0; i < n; i++) {
    for (const s of [0, 1] as const) {
      x[s][i] = frames[i * 4 + s];
      heat[s][i] = frames[i * 4 + 2 + s];
      travel[s][i] = i === 0 ? 0 : travel[s][i - 1] + Math.abs(x[s][i] - x[s][i - 1]);
    }
  }

  const maxHull = [boosted(HULLS[builds[0].hull].hp, boost[0]), boosted(HULLS[builds[1].hull].hp, boost[1])] as const;
  const hull = [new Int32Array(n), new Int32Array(n)] as const;
  const status = [new Uint8Array(n), new Uint8Array(n)] as const;
  const broken = [
    { arms: Infinity, legs: Infinity, back: Infinity },
    { arms: Infinity, legs: Infinity, back: Infinity },
  ] as Timeline['broken'];
  let koTick = Infinity;
  let wallsTick = Infinity;

  const hp = [maxHull[0], maxHull[1]];
  const flag = [0, 0];
  let e = 0;
  const events = result.events;
  for (let i = 0; i < n; i++) {
    for (; e < events.length && events[e].t === i; e++) {
      const ev = events[e];
      if (ev.type === 'walls') {
        wallsTick = i;
        continue;
      }
      const s = ev.side;
      switch (ev.type) {
        case 'hit': if (ev.part === 'hull') hp[s] = Math.max(0, hp[s] - ev.damage); break;
        case 'repair': hp[s] += ev.amount; break;
        case 'break': broken[s][ev.part] = i; break;
        case 'vent': flag[s] = 1; break;
        case 'ventEnd': flag[s] = 0; break;
        case 'overheat': flag[s] = 2; break;
        case 'recover': flag[s] = 0; break;
        case 'ko': koTick = Math.min(koTick, i); break;
      }
    }
    for (const s of [0, 1] as const) {
      hull[s][i] = hp[s];
      status[s][i] = flag[s];
    }
  }

  const heatCap = [0, 1].map((s) => CORES[builds[s].core].heatCap + HULLS[builds[s].hull].heatCap) as [number, number];
  return {
    builds, result, ticks: n, duration: n / TICKS_PER_SECOND, x, heat, heatCap, hull, maxHull,
    travel, broken, status, events, koTick, wallsTick,
  };
}

export type SideFrame = {
  x: number;
  heat: number;
  heatRatio: number;
  hull: number;
  hullRatio: number;
  travel: number;
  venting: boolean;
  overheated: boolean;
  armsBroken: boolean;
  legsBroken: boolean;
  backBroken: boolean;
  /** True once this side has been knocked out. */
  down: boolean;
};

export type Frame = {
  /** Seconds since the fight started, clamped to duration + EPILOGUE. */
  t: number;
  /** Fractional tick, clamped to the last tick. */
  tick: number;
  sides: [SideFrame, SideFrame];
  over: boolean;
};

/** Sample interpolated state at `t` seconds. */
export function sample(tl: Timeline, t: number): Frame {
  const time = Math.max(0, Math.min(t, tl.duration + EPILOGUE));
  const tick = Math.min(time * TICKS_PER_SECOND, tl.ticks - 1);
  const i = Math.floor(tick);
  const j = Math.min(i + 1, tl.ticks - 1);
  const f = tick - i;
  const side = (s: Side): SideFrame => {
    const heat = tl.heat[s][i] + (tl.heat[s][j] - tl.heat[s][i]) * f;
    return {
      x: tl.x[s][i] + (tl.x[s][j] - tl.x[s][i]) * f,
      heat,
      heatRatio: Math.min(1, heat / tl.heatCap[s]),
      hull: tl.hull[s][i],
      hullRatio: tl.hull[s][i] / tl.maxHull[s],
      travel: tl.travel[s][i] + (tl.travel[s][j] - tl.travel[s][i]) * f,
      venting: tl.status[s][i] === 1,
      overheated: tl.status[s][i] === 2,
      armsBroken: tl.broken[s].arms <= i,
      legsBroken: tl.broken[s].legs <= i,
      backBroken: tl.broken[s].back <= i,
      down: tl.hull[s][i] <= 0 && tl.koTick <= i,
    };
  };
  return { t: time, tick, sides: [side(0), side(1)], over: time >= tl.duration };
}

/** Index range [lo, hi) of events with tick in [fromTick, toTick]. */
export function eventRange(tl: Timeline, fromTick: number, toTick: number): [number, number] {
  const ev = tl.events;
  const first = (tick: number) => {
    let lo = 0;
    let hi = ev.length;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (ev[mid].t < tick) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  };
  return [first(Math.ceil(fromTick)), first(Math.floor(toTick) + 1)];
}
