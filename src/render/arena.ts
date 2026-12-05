import { planOf } from '../game/fightPlan';
import { ARMS, BACKS } from '../game/parts';
import { ARENA_WIDTH, TICKS_PER_SECOND, arenaBounds, MAX_TICKS, type Side } from '../sim/simulate';
import { clamp01, mix, noise, type Painter } from './painter';
import { INK, UI, heatColor } from './palette';
import { drawMech, rigAnchors, type Pose } from './rig';
import { eventRange, sample, type Frame, type Timeline } from './timeline';

/** Screen layout in points for a portrait phone. */
export type View = { w: number; h: number; s: number; hudH: number; groundY: number; panelY: number };

export function makeView(w: number, h: number): View {
  const s = w / 390;
  const hudH = 96 * s;
  const panelY = h - 200 * s;
  const groundY = Math.min(panelY - 54 * s, hudH + 430 * s);
  return { w, h, s, hudH, groundY, panelY };
}

const TPS = TICKS_PER_SECOND;
/** World units a mech's rig spans (bodies nearly touch at the sim's 400-unit minimum gap). */
const MECH_WORLD_WIDTH = 500;
const RIG_WIDTH = 80;

type Camera = { cx: number; vw: number; shakeX: number; shakeY: number };

function cameraTarget(tl: Timeline, t: number) {
  const f = sample(tl, t);
  const l = f.sides[0].x;
  const r = f.sides[1].x;
  // Extra room once the fight ends so a toppled machine stays in frame.
  const after = t > tl.duration ? Math.min(1, (t - tl.duration) / 0.6) * 1100 : 0;
  const vw = Math.max(1300, Math.min(ARENA_WIDTH, (r - l) * 1.05 + 1100 + after));
  // The camera may look past the arena ends so a machine pinned there stays in frame.
  const margin = 900;
  const cx = Math.max(vw / 2 - margin, Math.min(ARENA_WIDTH - vw / 2 + margin, (l + r) / 2));
  return { cx, vw };
}

/** Averages a few past targets: smooth, and identical every time for the same t. */
function camera(tl: Timeline, t: number, view: View, still = false): Camera {
  let cx = 0;
  let vw = 0;
  const taps = [0, 0.12, 0.24, 0.36, 0.48];
  for (const d of taps) {
    const c = cameraTarget(tl, Math.max(0, t - d));
    cx += c.cx;
    vw += c.vw;
  }
  cx /= taps.length;
  vw /= taps.length;
  // Heavy hits shake the screen.
  let shake = 0;
  const tick = t * TPS;
  const [lo, hi] = eventRange(tl, tick - 5, tick);
  for (let k = lo; k < hi; k++) {
    const e = tl.events[k];
    if (e.type === 'hit' && e.damage >= 28) shake = Math.max(shake, (e.damage / 6) * (1 - (tick - e.t) / 5));
    if (e.type === 'ko') shake = Math.max(shake, 10 * (1 - (tick - e.t) / 5));
  }
  const n = Math.floor(tick);
  if (still) shake = 0;
  return { cx, vw, shakeX: (noise(n * 2) - 0.5) * shake * view.s, shakeY: (noise(n * 2 + 1) - 0.5) * shake * view.s };
}

export type FrameInfo = {
  names: readonly [string, string];
  /** Accessibility: no screen shake or jumping crowd. */
  reduceMotion?: boolean;
};

/** Draws one complete frame at `t` seconds (negative t shows the intro). */
export function drawFrame(p: Painter, view: View, tl: Timeline, t: number, info: FrameInfo) {
  const time = Math.max(0, t);
  const frame = sample(tl, time);
  const cam = camera(tl, time, view, info.reduceMotion);
  const toScreen = (x: number) => view.w / 2 + (x - cam.cx) * (view.w / cam.vw) + cam.shakeX;
  const rigScale = (MECH_WORLD_WIDTH / RIG_WIDTH) * (view.w / cam.vw);

  p.save();
  p.translate(0, cam.shakeY);
  drawBackground(p, view, cam, tl, frame, info.reduceMotion);
  drawWalls(p, view, frame, toScreen);
  for (const side of [0, 1] as const) drawShadow(p, view, toScreen(frame.sides[side].x), rigScale);
  // Draw the attacker of the latest hit last so strikes overlap the target.
  const order: Side[] = latestAttacker(tl, frame.tick) === 0 ? [1, 0] : [0, 1];
  for (const side of order) {
    p.save();
    p.translate(toScreen(frame.sides[side].x), view.groundY);
    p.scale(rigScale * (side === 0 ? 1 : -1), rigScale);
    drawMech(p, tl.builds[side], pose(tl, frame, side, time));
    p.restore();
  }
  drawEffects(p, view, tl, frame, time, toScreen, rigScale);
  p.restore();

  drawHud(p, view, tl, frame, info);
  drawPanel(p, view, tl, frame);
  drawBanners(p, view, tl, t, info);
}

function latestAttacker(tl: Timeline, tick: number): Side | null {
  const [lo, hi] = eventRange(tl, tick - 12, tick);
  for (let k = hi - 1; k >= lo; k--) {
    const e = tl.events[k];
    if (e.type === 'attack') return e.side;
  }
  return null;
}

function pose(tl: Timeline, frame: Frame, side: Side, t: number): Pose {
  const s = frame.sides[side];
  const tick = frame.tick;
  let attack = 0;
  let backRecoil = 0;
  let boosting = false;
  let flash = 0;
  let collapse = 0;
  const [lo, hi] = eventRange(tl, tick - 20, tick + 12);
  for (let k = lo; k < hi; k++) {
    const e = tl.events[k];
    const et = e.t / TPS;
    if (e.type === 'attack' && e.side === side) {
      if (e.slot === 'arms') {
        // Strike lands on the event: wind-up starts 0.2 s earlier.
        const u = (t - (et - 0.2)) / 0.5;
        if (u >= 0 && u <= 1) attack = u;
      } else {
        const u = (t - (et - 0.5)) / 0.3;
        if (u >= 0 && u <= 1) backRecoil = 1 - u;
      }
    } else if (e.type === 'dash' && e.side === side && t >= et && t - et < 0.3) {
      boosting = true;
    } else if (e.type === 'hit' && e.side === side && e.damage > 0 && t >= et && t - et < 0.12) {
      flash = Math.max(flash, 1 - (t - et) / 0.12);
    }
  }
  if (s.down) collapse = clamp01((t - tl.koTick / TPS) / 0.8);
  return {
    t, walk: (s.travel * Math.PI * 2) / 420, attack, backRecoil, boosting, heatRatio: s.heatRatio,
    hullRatio: s.hullRatio, flash, overheated: s.overheated, venting: s.venting,
    armsBroken: s.armsBroken, legsBroken: s.legsBroken, backBroken: s.backBroken, collapse,
  };
}

// ---------------------------------------------------------------- background

function drawBackground(p: Painter, view: View, cam: Camera, tl: Timeline, frame: Frame, still = false) {
  const { w, s, groundY } = view;
  // Back wall.
  p.rect(0, 0, w, groundY, '#2a2230');
  const wallTop = view.hudH;
  // The backdrop uses a fixed zoom and scrolls with the camera centre only.
  const bg = w / 3200;
  const par = (factor: number) => -cam.cx * bg * factor;
  const brickW = 36 * s;
  const brickH = 14 * s;
  for (let row = 0; row * brickH < groundY - wallTop; row++) {
    const y = wallTop + row * brickH;
    const off = (((par(0.5) + (row % 2) * brickW * 0.5) % brickW) + brickW) % brickW;
    p.rect(0, y, w, 1.5 * s, '#211a27');
    for (let x = off - brickW; x < w; x += brickW) p.rect(x, y, 1.5 * s, brickH, '#211a27');
  }
  // Tall factory windows at fixed backdrop positions.
  for (let k = -2; k < 12; k++) {
    const ww = 70 * s;
    const x = w / 2 + par(0.5) + (k * 1100 - 1600) * bg;
    if (x < -ww - 10 * s || x > w + 10 * s) continue;
    const wy = wallTop + 26 * s;
    const wh = (groundY - wallTop) * 0.5;
    p.roundRect(x - 4 * s, wy - 4 * s, ww + 8 * s, wh + 8 * s, 30 * s, '#17121b');
    p.roundRect(x, wy, ww, wh, 26 * s, '#5a4a6e');
    p.roundRect(x + 6 * s, wy + 6 * s, ww - 12 * s, wh * 0.45, 20 * s, '#7a68a0', 0.6);
    for (let i = 1; i < 3; i++) p.rect(x + (ww * i) / 3 - 2 * s, wy, 4 * s, wh, '#17121b');
    p.rect(x, wy + wh * 0.5, ww, 4 * s, '#17121b');
  }
  // Hanging lamps and light cones.
  for (let k = 0; k < 3; k++) {
    const lx = (w * (k + 0.5)) / 3;
    p.line(lx, wallTop, lx, wallTop + 30 * s, 2 * s, '#120e15');
    p.poly([lx - 14 * s, wallTop + 40 * s, lx + 14 * s, wallTop + 40 * s, lx + 8 * s, wallTop + 30 * s, lx - 8 * s, wallTop + 30 * s], '#3a3236');
    p.poly([lx - 12 * s, wallTop + 40 * s, lx + 12 * s, wallTop + 40 * s, lx + 70 * s, groundY, lx - 70 * s, groundY], '#ffd88a', 0.07);
    p.circle(lx, wallTop + 41 * s, 4 * s, '#ffe9b0');
  }
  // Crowd behind the rail; they jump on big hits.
  let cheer = 0;
  const [lo, hi] = eventRange(tl, frame.tick - 10, frame.tick);
  for (let k = lo; k < hi; k++) {
    const e = tl.events[k];
    if (e.type === 'hit' && e.damage >= 20) cheer = Math.max(cheer, 1 - (frame.tick - e.t) / 10);
    if (e.type === 'break' || e.type === 'ko') cheer = 1;
  }
  const crowdY = groundY - 46 * s;
  for (let i = 0; i < 22; i++) {
    const cx = (((i * 23 * s + par(0.75)) % (w + 40 * s)) + w + 40 * s) % (w + 40 * s) - 20 * s;
    const jump = still ? 0 : cheer * (noise(i * 7 + Math.floor(frame.tick / 3)) * 8 * s);
    const hy = crowdY - noise(i) * 10 * s - jump;
    p.circle(cx, hy, 7 * s, '#1a1420');
    p.rect(cx - 9 * s, hy + 5 * s, 18 * s, 40 * s, '#1a1420');
    if (noise(i + 99) > 0.6) {
      p.rect(cx - 4 * s, hy - 1 * s, 2 * s, 2 * s, '#ffb04a', 0.8);
      p.rect(cx + 2 * s, hy - 1 * s, 2 * s, 2 * s, '#ffb04a', 0.8);
    }
  }
  // Rail.
  p.rect(0, groundY - 30 * s, w, 4 * s, '#4a3e3a');
  for (let x = ((par(0.9) % (40 * s)) + 40 * s) % (40 * s); x < w; x += 40 * s) p.rect(x, groundY - 30 * s, 3 * s, 30 * s, '#3a302e');
  // Floor plates.
  p.rect(0, groundY, w, view.panelY - groundY, '#2e3034');
  p.rect(0, groundY, w, 5 * s, '#6a6e72');
  const plate = 60 * s;
  for (let x = ((par(1) % plate) + plate) % plate; x < w; x += plate) {
    p.rect(x, groundY + 5 * s, 2 * s, view.panelY - groundY, '#1f2124');
    p.rect(x + 6 * s, groundY + 12 * s, 3 * s, 3 * s, '#4a4e52');
  }
}

function drawWalls(p: Painter, view: View, frame: Frame, toScreen: (x: number) => number) {
  // Fixed end walls, replaced by the yellow press walls during sudden death.
  const [lo, hi] = arenaBounds(Math.floor(frame.tick));
  const closing = lo > 0;
  const { s, groundY, hudH } = view;
  // The sim bounds a machine's centre; the wall face sits half a machine further out.
  for (const [edge, dir] of [[lo - MECH_WORLD_WIDTH / 2, -1], [hi + MECH_WORLD_WIDTH / 2, 1]] as const) {
    const x = toScreen(edge);
    const wallW = 40 * s;
    const left = dir < 0 ? x - wallW : x;
    p.rect(left - 2 * s, hudH, wallW + 4 * s, groundY - hudH, INK);
    if (!closing) {
      // Off-arena floor reads as a raised steel bulkhead.
      const outer = dir < 0 ? 0 : x + wallW;
      p.rect(outer, hudH, dir < 0 ? Math.max(0, left) : Math.max(0, view.w - outer), groundY - hudH, '#1c171f', 0.85);
      p.rect(left, hudH, wallW, groundY - hudH, '#4a4e52');
      for (let y = hudH + 10 * s; y < groundY; y += 24 * s) p.rect(left + 6 * s, y, wallW - 12 * s, 3 * s, '#2e3034');
      continue;
    }
    p.rect(left, hudH, wallW, groundY - hudH, '#e8b82a');
    for (let y = hudH; y < groundY; y += 26 * s) {
      p.poly([left, y, left + wallW, y - 14 * s, left + wallW, y, left, y + 14 * s], INK);
    }
    // Steam where the press meets the floor.
    for (let i = 0; i < 4; i++) {
      const a = noise(Math.floor(frame.tick) + i * 13);
      p.circle(x - dir * (6 + a * 18) * s, groundY - a * 20 * s, (6 + a * 6) * s, '#e8e2d4', 0.35);
    }
  }
}

function drawShadow(p: Painter, view: View, x: number, rigScale: number) {
  p.save();
  p.translate(x, view.groundY + 2 * view.s);
  p.scale(1, 0.22);
  p.circle(0, 0, 44 * rigScale, '#000000', 0.35);
  p.restore();
}

// ---------------------------------------------------------------- effects

function drawEffects(
  p: Painter, view: View, tl: Timeline, frame: Frame, t: number,
  toScreen: (x: number) => number, rigScale: number,
) {
  const tick = frame.tick;
  const [lo, hi] = eventRange(tl, tick - 40, tick + 12);
  const local = (side: Side, lx: number, ly: number) => ({
    x: toScreen(frame.sides[side].x) + lx * rigScale * (side === 0 ? 1 : -1),
    y: view.groundY + ly * rigScale,
  });

  // Continuous steam and smoke, spawned on a fixed grid so paused frames hold still.
  for (const side of [0, 1] as const) {
    const a = rigAnchors(tl.builds[side]);
    const period = 0.07;
    for (let k = Math.floor((t - 1.2) / period); k <= Math.floor(t / period); k++) {
      const spawn = k * period;
      if (spawn < 0) continue;
      const st = tl.status[side][Math.min(tl.ticks - 1, Math.floor(spawn * TPS))];
      const age = t - spawn;
      const boiler = tl.builds[side].hull === 1 && k % 4 === 0;
      if (!st && !boiler && !(frame.sides[side].hullRatio < 0.3 && k % 3 === 0)) continue;
      const r = noise(k * 2 + side * 7919);
      const origin = boiler && !st ? local(side, -a.halfW * 0.64, a.top - 16) : local(side, a.vent.x, a.vent.y);
      const rise = age * (st === 1 ? 70 : 40) * view.s;
      const drift = (r - 0.5) * 30 * view.s * age;
      const size = (5 + age * (st === 1 ? 22 : 14)) * view.s * Math.max(0.5, rigScale);
      const color = st === 2 || frame.sides[side].hullRatio < 0.3 ? '#3a3236' : '#ece6da';
      p.circle(origin.x + drift, origin.y - rise, size, color, (st ? 0.55 : 0.3) * (1 - age / 1.2));
    }
    if (frame.sides[side].overheated) {
      const c = local(side, a.core.x, a.core.y);
      p.circle(c.x, c.y, 26 * rigScale * (1 + Math.sin(t * 12) * 0.15), '#ff5a1e', 0.22);
    }
  }

  for (let k = lo; k < hi; k++) {
    const e = tl.events[k];
    const et = e.t / TPS;
    const age = t - et;
    if (e.type === 'walls' || e.type === 'ko' && age < 0) continue;
    switch (e.type) {
      case 'hit': {
        if (age < 0 || age > 0.9) break;
        const target = e.side;
        const a = rigAnchors(tl.builds[target]);
        const y = e.part === 'legs' ? a.hipY + 10 : e.part === 'back' ? a.backSocket.y + 14 : a.core.y - 6;
        const c = local(target, a.halfW - 4, y);
        if (age < 0.35) {
          const sparks = Math.min(14, 4 + Math.floor((e.damage + e.absorbed) / 4));
          for (let i = 0; i < sparks; i++) {
            const ang = noise(k * 31 + i) * Math.PI * 2;
            const sp = (60 + noise(k * 17 + i) * 160) * view.s;
            const dx = Math.cos(ang) * sp * age;
            const dy = Math.sin(ang) * sp * age + 300 * view.s * age * age;
            const col = e.absorbed > 0 && e.damage === 0 ? '#9fe8ff' : i % 3 === 0 ? '#ffffff' : '#ffd25f';
            p.rect(c.x + dx - 1.5 * view.s, c.y + dy - 1.5 * view.s, 3 * view.s, 3 * view.s, col, 1 - age / 0.35);
          }
          if (age < 0.1) p.circle(c.x, c.y, (10 + e.damage * 0.5) * view.s, '#fff3c4', 0.8 * (1 - age / 0.1));
        }
        const label = e.damage > 0 ? String(e.damage) : 'BLOCK';
        const ty = view.groundY + a.top * rigScale - (8 + age * 40) * view.s;
        const size = (e.damage >= 30 ? 26 : e.damage >= 15 ? 20 : 15) * view.s;
        const col = e.damage === 0 ? '#9fe8ff' : e.damage >= 30 ? '#ffb02a' : '#fff1c4';
        // Stagger numbers so quick hits don't stack.
        const tx = toScreen(frame.sides[target].x) + (noise(k * 5) - 0.5) * 50 * view.s;
        p.text(label, tx + 1.5 * view.s, ty + 1.5 * view.s, size, INK, 'center', 1 - age / 0.9);
        p.text(label, tx, ty, size, col, 'center', 1 - age / 0.9);
        break;
      }
      case 'attack': {
        const attacker = e.side;
        const target = (1 - attacker) as Side;
        if (e.slot === 'arms' && ARMS[tl.builds[attacker].arms].name === 'Rivet Gun') {
          if (age < 0 || age > 0.07) break;
          const a = rigAnchors(tl.builds[attacker]);
          const from = local(attacker, a.shoulder.x + 44, a.shoulder.y);
          const b = rigAnchors(tl.builds[target]);
          const to = local(target, b.halfW - 6, b.core.y);
          p.line(from.x, from.y, to.x, to.y, 2.5 * view.s, '#ffe27a', 1 - age / 0.07);
        } else if (e.slot === 'back') {
          // Mortar shell arcs in, launched 0.5 s before it lands.
          const flight = 0.5;
          const u = (t - (et - flight)) / flight;
          if (u >= 0 && u < 1) {
            const a = rigAnchors(tl.builds[attacker]);
            const from = local(attacker, a.backSocket.x + 10, a.backSocket.y - 10);
            const b = rigAnchors(tl.builds[target]);
            const to = local(target, 0, b.top);
            const x = from.x + (to.x - from.x) * u;
            const y = from.y + (to.y - from.y) * u - Math.sin(u * Math.PI) * 150 * view.s;
            p.circle(x, y, 5 * view.s, INK);
            p.circle(x, y, 3.5 * view.s, '#8a8f94');
            p.circle(x - (to.x - from.x) * 0.03, y + 4 * view.s, 3 * view.s, '#ffb04a', 0.6);
          }
          if (age >= 0 && age < 0.3) {
            const b = rigAnchors(tl.builds[target]);
            const c = local(target, 0, b.top + 10);
            p.circle(c.x, c.y, (20 + age * 120) * view.s, '#ff8a2a', 0.6 * (1 - age / 0.3));
            p.circle(c.x, c.y, (10 + age * 60) * view.s, '#fff3c4', 0.8 * (1 - age / 0.3));
          }
        }
        break;
      }
      case 'break': {
        if (age < 0 || age > 1.4) break;
        const a = rigAnchors(tl.builds[e.side]);
        const start = e.part === 'arms' ? a.shoulder : e.part === 'back' ? a.backSocket : { x: 0, y: a.hipY + 10 };
        const c = local(e.side, start.x, start.y);
        const away = e.side === 0 ? -1 : 1;
        const x = c.x + away * 90 * view.s * age;
        const y = c.y - 160 * view.s * age + 420 * view.s * age * age;
        const floorY = view.groundY - 6 * view.s;
        p.save();
        p.rotate(age * 540 * away, x, Math.min(y, floorY));
        p.rect(x - 9 * view.s, Math.min(y, floorY) - 7 * view.s, 18 * view.s, 14 * view.s, INK);
        p.rect(x - 7 * view.s, Math.min(y, floorY) - 5 * view.s, 14 * view.s, 10 * view.s, '#8a8f94');
        p.restore();
        if (age < 0.25) p.circle(c.x, c.y, 24 * view.s, '#ffd25f', 0.7 * (1 - age / 0.25));
        break;
      }
      case 'shield': {
        const dur = shieldDuration(tl, e.side) / TPS;
        if (age < 0 || age > dur) break;
        const a = rigAnchors(tl.builds[e.side]);
        const c = local(e.side, a.halfW + 18, a.hipY - (a.height - (-a.hipY)) / 2 - 10);
        const fade = age > dur - 0.4 ? (dur - age) / 0.4 : Math.min(1, age / 0.1);
        const hgt = a.height * rigScale * 0.9;
        p.roundRect(c.x - 5 * view.s, c.y - hgt / 2, 10 * view.s, hgt, 5 * view.s, '#9fe8ff', 0.45 * fade);
        p.roundRect(c.x - 2 * view.s, c.y - hgt / 2 + 6 * view.s, 4 * view.s, hgt - 12 * view.s, 2 * view.s, '#ffffff', 0.5 * fade);
        break;
      }
      case 'flush':
      case 'overclock':
      case 'repair': {
        if (age < 0 || age > 1) break;
        const a = rigAnchors(tl.builds[e.side]);
        const c = local(e.side, 0, a.top);
        const label = e.type === 'flush' ? 'FLUSH' : e.type === 'overclock' ? 'OVERCLOCK' : `+${e.amount}`;
        const col = e.type === 'repair' ? '#7fe07a' : e.type === 'flush' ? '#9fe8ff' : '#ffb02a';
        p.text(label, c.x, c.y - (24 + age * 30) * view.s, 14 * view.s, col, 'center', 1 - age);
        if (e.type === 'flush') {
          for (let i = 0; i < 8; i++) {
            const ang = (i / 8) * Math.PI * 2;
            p.circle(c.x + Math.cos(ang) * age * 70 * view.s, c.y + 30 * view.s + Math.sin(ang) * age * 40 * view.s, (8 + age * 16) * view.s, '#ece6da', 0.5 * (1 - age));
          }
        }
        break;
      }
      case 'overheat': {
        if (age < 0 || age > 1.2) break;
        const a = rigAnchors(tl.builds[e.side]);
        const c = local(e.side, 0, a.top);
        p.text('OVERHEAT!', c.x, c.y - (20 + age * 20) * view.s, 16 * view.s, '#ff5a1e', 'center', 1 - age / 1.2);
        break;
      }
      case 'ko': {
        if (age < 0 || age > 1) break;
        const a = rigAnchors(tl.builds[e.side]);
        const c = local(e.side, 0, a.core.y);
        for (let i = 0; i < 18; i++) {
          const ang = noise(k * 13 + i) * Math.PI * 2;
          const d = age * (120 + noise(i) * 160) * view.s;
          p.circle(c.x + Math.cos(ang) * d, c.y + Math.sin(ang) * d, (4 + noise(i + 5) * 6) * view.s, i % 2 ? '#ff8a2a' : '#ffe27a', 1 - age);
        }
        break;
      }
    }
  }
}

function shieldDuration(tl: Timeline, side: Side): number {
  const ability = BACKS[tl.builds[side].back].ability;
  return ability?.kind === 'shield' ? ability.duration : 0;
}

// ---------------------------------------------------------------- HUD

function drawHud(p: Painter, view: View, tl: Timeline, frame: Frame, info: FrameInfo) {
  const { w, s } = view;
  p.rect(0, 0, w, view.hudH, UI.panelDark);
  p.rect(0, view.hudH - 3 * s, w, 3 * s, INK);
  const panelW = 150 * s;
  for (const side of [0, 1] as const) {
    const x = side === 0 ? 10 * s : w - 10 * s - panelW;
    const f = frame.sides[side];
    p.roundRect(x, 14 * s, panelW, 30 * s, 6 * s, UI.panelEdge);
    p.roundRect(x + 2 * s, 16 * s, panelW - 4 * s, 26 * s, 5 * s, UI.panel);
    p.text(info.names[side], x + panelW / 2, 35 * s, 17 * s, UI.text, 'center');
    const barY = 50 * s;
    p.roundRect(x, barY, panelW, 24 * s, 6 * s, INK);
    p.roundRect(x + 3 * s, barY + 3 * s, panelW - 6 * s, 18 * s, 4 * s, UI.hpBack);
    const fill = (panelW - 6 * s) * clamp01(f.hullRatio);
    const color = side === 0 ? UI.hpGood : UI.hpBad;
    if (fill > 0) {
      const fx = side === 0 ? x + 3 * s : x + panelW - 3 * s - fill;
      p.roundRect(fx, barY + 3 * s, fill, 18 * s, 4 * s, color);
      p.rect(fx + 2 * s, barY + 5 * s, Math.max(0, fill - 4 * s), 4 * s, mix(color, '#ffffff', 0.35));
    }
    p.text(`${Math.max(0, f.hull)} / ${tl.maxHull[side]}`, x + panelW / 2, barY + 18 * s, 14 * s, '#ffffff', 'center');
  }
  // Clock between the panels.
  const cx = w / 2;
  p.circle(cx, 46 * s, 26 * s, INK);
  p.circle(cx, 46 * s, 23 * s, UI.panelEdge);
  p.circle(cx, 46 * s, 19 * s, UI.panel);
  const remaining = Math.max(0, Math.ceil(MAX_TICKS / TPS - frame.t));
  const sudden = frame.tick >= tl.wallsTick;
  p.text(String(Math.min(remaining, Math.ceil(MAX_TICKS / TPS))), cx, 54 * s, 22 * s, sudden ? '#ff6a3a' : UI.gold, 'center');
}

function drawPanel(p: Painter, view: View, tl: Timeline, frame: Frame) {
  const { w, h, s, panelY } = view;
  p.rect(0, panelY, w, h - panelY, UI.panelDark);
  p.rect(0, panelY, w, 3 * s, INK);
  for (const side of [0, 1] as const) {
    const cx = side === 0 ? w * 0.27 : w * 0.73;
    const cy = panelY + 92 * s;
    const r = 56 * s;
    const f = frame.sides[side];
    // Dial: a half circle split into colored bands.
    p.circle(cx, cy, r + 6 * s, INK);
    p.circle(cx, cy, r + 3 * s, UI.panelEdge);
    const bands = 18;
    for (let i = 0; i < bands; i++) {
      const a0 = Math.PI + (i / bands) * Math.PI;
      const a1 = Math.PI + ((i + 1) / bands) * Math.PI;
      const col = heatColor(i / (bands - 1));
      p.poly([
        cx + Math.cos(a0) * r, cy + Math.sin(a0) * r, cx + Math.cos(a1) * r, cy + Math.sin(a1) * r,
        cx + Math.cos(a1) * r * 0.7, cy + Math.sin(a1) * r * 0.7, cx + Math.cos(a0) * r * 0.7, cy + Math.sin(a0) * r * 0.7,
      ], col, i / bands <= f.heatRatio ? 1 : 0.25);
    }
    p.rect(cx - r - 8 * s, cy, (r + 8 * s) * 2, r + 8 * s, UI.panelDark);
    // Vent threshold notch from the Fight Plan.
    const vent = planOf(tl.builds[side]).ventPercent / 100;
    if (vent < 1) {
      const va = Math.PI + vent * Math.PI;
      p.line(cx + Math.cos(va) * r * 0.62, cy + Math.sin(va) * r * 0.62, cx + Math.cos(va) * (r + 4 * s), cy + Math.sin(va) * (r + 4 * s), 3 * s, '#ffffff');
    }
    // Needle.
    const na = Math.PI + clamp01(f.heatRatio) * Math.PI;
    p.line(cx, cy, cx + Math.cos(na) * r * 0.85, cy + Math.sin(na) * r * 0.85, 4 * s, INK);
    p.line(cx, cy, cx + Math.cos(na) * r * 0.85, cy + Math.sin(na) * r * 0.85, 2 * s, '#f4ead2');
    p.circle(cx, cy, 7 * s, INK);
    p.circle(cx, cy, 4 * s, UI.gold);
    const label = f.overheated ? 'OVERHEAT' : f.venting ? 'VENTING' : 'HEAT';
    const col = f.overheated ? '#ff5a1e' : f.venting ? '#9fe8ff' : UI.text;
    p.text(label, cx, cy + 26 * s, 16 * s, col, 'center');
  }
}

function drawBanners(p: Painter, view: View, tl: Timeline, t: number, info: FrameInfo) {
  const { w, s } = view;
  const mid = view.hudH + (view.groundY - view.hudH) * 0.36;
  const banner = (text: string, color: string, alpha: number, size = 44) => {
    if (alpha <= 0) return;
    p.rect(0, mid - 34 * s, w, 50 * s, INK, 0.55 * alpha);
    p.text(text, w / 2 + 3 * s, mid + 7 * s, size * s, INK, 'center', alpha);
    p.text(text, w / 2, mid + 4 * s, size * s, color, 'center', alpha);
  };
  if (t < 0.4) banner(t < 0 ? 'READY' : 'FIGHT!', UI.gold, t < 0 ? 1 : 1 - t / 0.4);
  const walls = tl.wallsTick / TPS;
  if (t >= walls && t < walls + 1.8) banner('SUDDEN DEATH', '#ff6a3a', 1 - (t - walls) / 1.8, 34);
  if (t >= tl.duration) {
    const a = clamp01((t - tl.duration) / 0.4);
    const { winner, reason } = tl.result;
    const title = reason === 'timeout' ? 'TIME!' : 'K.O.';
    banner(title, UI.gold, a);
    const sub = winner === null ? 'DRAW' : `${info.names[winner]} WINS`;
    p.text(sub, w / 2, mid + 44 * s, 20 * s, UI.text, 'center', a);
  }
}
