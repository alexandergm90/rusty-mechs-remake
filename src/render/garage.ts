import type { Build } from '../game/buildCode';
import { BACKS, type Slot } from '../game/parts';
import { clamp01, noise, type Painter } from './painter';
import { INK, PAINTS } from './palette';
import { IDLE_POSE, drawMech, rigAnchors, type PartOffsets, type Pose } from './rig';

/**
 * The garage stage: the player's machine on a turntable in the workshop.
 * A pure function of (build, recent animations, t), so the snapshot script
 * renders it exactly like the app.
 */

export type GarageSlot = Slot | 'paint';
export type GarageAnim =
  | { kind: 'swap'; slot: GarageSlot; from: Build; start: number }
  | { kind: 'flex'; slot: Slot; start: number };

export const SWAP_TIME = 0.85;
export const FLEX_TIME = 1.0;
/** Point in a swap where the new part lands (for haptics). */
export const SWAP_LAND = 0.62;

export type GarageLayout = { cx: number; groundY: number; scale: number };

export function garageLayout(w: number, h: number): GarageLayout {
  // The tallest rig is about 145 units including the boiler chimney.
  const scale = Math.min(w / 210, (h * 0.66) / 150);
  return { cx: w * 0.47, groundY: h * 0.84, scale };
}

const easeOut = (k: number) => 1 - (1 - k) ** 3;
function bounce(k: number) {
  // Lands at 0.36, two small hops after.
  if (k < 0.36) return (k / 0.36) ** 2;
  if (k < 0.72) return 1 - 0.18 * Math.sin(((k - 0.36) / 0.36) * Math.PI);
  return 1 - 0.05 * Math.sin(((k - 0.72) / 0.28) * Math.PI);
}

/** Which part a tap at (x, y) lands on, for flex animations. */
export function hitSlot(w: number, h: number, build: Build, x: number, y: number): Slot | null {
  const { cx, groundY, scale } = garageLayout(w, h);
  const lx = (x - cx) / scale;
  const ly = (y - groundY) / scale;
  const a = rigAnchors(build);
  if (lx > a.shoulder.x - 8 && lx < a.shoulder.x + 70 && Math.abs(ly - a.shoulder.y) < 26) return 'arms';
  if (Math.hypot(lx - a.core.x, ly - a.core.y) < 14) return 'core';
  if (lx < -a.halfW + 8 && lx > -a.halfW - 30 && ly > a.top - 16 && ly < a.top + 56) return 'back';
  if (ly > a.hipY && ly < 6 && Math.abs(lx) < 50) return 'legs';
  if (Math.abs(lx) <= a.halfW && ly >= a.top - 16 && ly <= a.hipY) return 'hull';
  return null;
}

function socket(build: Build, slot: GarageSlot) {
  const a = rigAnchors(build);
  switch (slot) {
    case 'arms': return { x: a.shoulder.x + 14, y: a.shoulder.y };
    case 'back': return { x: a.backSocket.x - 6, y: a.backSocket.y + 14 };
    case 'legs': return { x: 0, y: a.hipY + 6 };
    default: return { x: a.core.x, y: (a.top + a.hipY) / 2 };
  }
}

/** `still` (reduce motion) drops the screen shake. */
export function drawGarage(p: Painter, w: number, h: number, build: Build, anims: readonly GarageAnim[], t: number, still = false) {
  const L = garageLayout(w, h);
  const s = w / 390;
  const swap = [...anims].reverse().find((a) => a.kind === 'swap' && t - a.start < SWAP_TIME) as
    Extract<GarageAnim, { kind: 'swap' }> | undefined;
  const flex = [...anims].reverse().find((a) => a.kind === 'flex' && t - a.start < FLEX_TIME) as
    Extract<GarageAnim, { kind: 'flex' }> | undefined;

  // Mech state for this frame.
  let shown = build;
  const offsets: PartOffsets = {};
  const pose: Pose = { ...IDLE_POSE, t, heatRatio: 0.22 + Math.sin(t * 1.3) * 0.04 };
  let hookTo: number | null = null;
  let shake = 0;

  if (swap) {
    const u = (t - swap.start) / SWAP_TIME;
    const slot = swap.slot;
    if (slot === 'hull' || slot === 'paint') {
      if (u < 0.45) shown = swap.from;
      else pose.flash = Math.max(0, 1 - (u - 0.45) / 0.3);
      if (slot === 'hull') hookTo = 1;
    } else if (u < 0.4) {
      shown = swap.from;
      const k = u / 0.4;
      if (slot === 'arms') offsets.arms = { dx: 50 * k, dy: -24 * k + 170 * k * k, rot: 200 * k };
      if (slot === 'back') offsets.back = { dx: -46 * k, dy: -24 * k + 170 * k * k, rot: -170 * k };
      if (slot === 'legs') offsets.legs = { dx: -190 * easeOut(k), dy: 0, rot: 0 };
    } else {
      const k = (u - 0.4) / 0.6;
      if (slot === 'arms') offsets.arms = { dx: 0, dy: -120 * (1 - bounce(k)), rot: 0 };
      if (slot === 'back') offsets.back = { dx: 0, dy: -120 * (1 - bounce(k)), rot: 0 };
      if (slot === 'legs') offsets.legs = { dx: 190 * (1 - easeOut(k)), dy: 0, rot: 0 };
      if (k > 0.3 && k < 0.55) shake = (1 - (k - 0.3) / 0.25) * 3;
    }
    if (slot === 'legs') hookTo = 1;
  }

  if (flex) {
    const k = (t - flex.start) / FLEX_TIME;
    switch (flex.slot) {
      case 'arms': pose.attack = clamp01(k / 0.6); break;
      case 'legs': pose.walk = (t - flex.start) * 11; break;
      case 'core': pose.heatRatio = 0.22 + Math.sin(Math.min(1, k * 1.4) * Math.PI) * 0.78; break;
      case 'hull': offsets.hull = { dx: 0, dy: -Math.sin(k * Math.PI) * 6, rot: Math.sin(k * Math.PI * 5) * 5 * (1 - k) }; break;
      case 'back': {
        const kind = BACKS[build.back].ability?.kind;
        if (kind === 'attack') pose.backRecoil = Math.max(0, 1 - k * 2.5);
        if (kind === 'dash') pose.boosting = k < 0.6;
        break;
      }
    }
  }

  p.save();
  if (shake && !still) p.translate((noise(Math.floor(t * 60)) - 0.5) * shake * 2 * s, (noise(Math.floor(t * 60) + 7) - 0.5) * shake * s);
  drawWorkshop(p, w, h, L, t, s);
  drawHook(p, L, shown, t, hookTo, s);
  drawTurntable(p, L, t, s);

  p.save();
  p.translate(L.cx, L.groundY);
  p.scale(L.scale, L.scale);
  drawMech(p, shown, pose, offsets);
  p.restore();

  drawGarageEffects(p, L, build, swap, flex, t, s);
  p.restore();
}

function drawWorkshop(p: Painter, w: number, h: number, L: GarageLayout, t: number, s: number) {
  p.rect(0, 0, w, h, '#2a2230');
  const brickW = 34 * s;
  const brickH = 13 * s;
  for (let row = 0; row * brickH < L.groundY; row++) {
    const y = row * brickH;
    p.rect(0, y, w, 1.5 * s, '#211a27');
    const off = (row % 2) * brickW * 0.5;
    for (let x = off - brickW; x < w; x += brickW) p.rect(x, y, 1.5 * s, brickH, '#211a27');
  }
  // Window with a light shaft and drifting dust.
  const wx = w * 0.66;
  const wy = 24 * s;
  const ww = 92 * s;
  const wh = L.groundY * 0.42;
  p.roundRect(wx - 5 * s, wy - 5 * s, ww + 10 * s, wh + 10 * s, 34 * s, '#17121b');
  p.roundRect(wx, wy, ww, wh, 30 * s, '#8a78b0');
  p.roundRect(wx + 8 * s, wy + 8 * s, ww - 16 * s, wh * 0.42, 24 * s, '#b4a6d4', 0.6);
  for (let i = 1; i < 3; i++) p.rect(wx + (ww * i) / 3 - 2 * s, wy, 4 * s, wh, '#17121b');
  for (let i = 1; i < 3; i++) p.rect(wx, wy + (wh * i) / 3, ww, 4 * s, '#17121b');
  p.poly([wx, wy + wh, wx + ww, wy + wh, wx - 30 * s, L.groundY, wx - 190 * s, L.groundY], '#ffe6b0', 0.08);
  for (let i = 0; i < 14; i++) {
    const k = (noise(i) + t * (0.02 + noise(i + 30) * 0.03)) % 1;
    const dx = wx - 20 * s - k * 150 * s + Math.sin(t * 0.7 + i) * 6 * s;
    const dy = wy + wh + k * (L.groundY - wy - wh) - noise(i + 9) * 40 * s;
    p.circle(dx, dy, (1 + noise(i + 3)) * s, '#fff2cc', 0.5 * Math.sin(k * Math.PI));
  }
  // Banner with crossed wrenches.
  const bx = 26 * s;
  p.rect(bx - 2 * s, 18 * s, 54 * s, 88 * s, INK);
  p.poly([bx, 20 * s, bx + 50 * s, 20 * s, bx + 50 * s, 98 * s, bx + 25 * s, 86 * s, bx, 98 * s], '#8a2e24');
  p.line(bx + 12 * s, 40 * s, bx + 38 * s, 70 * s, 6 * s, '#e8d8b8');
  p.line(bx + 38 * s, 40 * s, bx + 12 * s, 70 * s, 6 * s, '#e8d8b8');
  // Tool rack.
  const ry = L.groundY * 0.52;
  p.rect(14 * s, ry, 92 * s, 6 * s, '#3a2e28');
  for (let i = 0; i < 4; i++) {
    const tx = 24 * s + i * 22 * s;
    p.line(tx, ry + 6 * s, tx, ry + (24 + (i % 2) * 10) * s, 4 * s, '#6a6e72');
    p.circle(tx, ry + (26 + (i % 2) * 10) * s, 5 * s, '#6a6e72');
  }
  // Floor.
  p.rect(0, L.groundY, w, h - L.groundY, '#2e3034');
  p.rect(0, L.groundY, w, 4 * s, '#55595d');
}

function drawHook(p: Painter, L: GarageLayout, build: Build, t: number, hookTo: number | null, s: number) {
  const a = rigAnchors(build);
  const restY = 70 * s + Math.sin(t * 0.9) * 3 * s;
  // The hook's tip sits 14 points below its anchor; rest it on the hull top.
  const holdY = L.groundY + a.top * L.scale - 14 * s;
  const y = hookTo ? holdY : restY;
  const x = L.cx + Math.sin(t * 0.6) * (hookTo ? 0 : 3) * s;
  for (let cy = 0; cy < y - 12 * s; cy += 10 * s) {
    p.roundRect(x - 3 * s, cy, 6 * s, 12 * s, 3 * s, INK);
    p.roundRect(x - 1.5 * s, cy + 1.5 * s, 3 * s, 9 * s, 1.5 * s, '#8a8f94');
  }
  p.rect(x - 8 * s, y - 14 * s, 16 * s, 10 * s, INK);
  p.rect(x - 6 * s, y - 12 * s, 12 * s, 6 * s, '#c79a3e');
  p.line(x, y - 4 * s, x, y + 8 * s, 5 * s, '#c79a3e');
  p.line(x, y + 8 * s, x + 8 * s, y + 14 * s, 5 * s, '#c79a3e');
}

function drawTurntable(p: Painter, L: GarageLayout, t: number, s: number) {
  const r = 104 * s;
  const y = L.groundY;
  const x = L.cx;
  // Side band with scrolling hazard stripes reads as rotation.
  p.rect(x - r - 2 * s, y - 2 * s, r * 2 + 4 * s, 18 * s, INK);
  p.rect(x - r, y, r * 2, 14 * s, '#e8b82a');
  const off = (t * 18 * s) % (20 * s);
  for (let sx = x - r - 20 * s + off; sx < x + r; sx += 20 * s) {
    const x0 = Math.max(x - r, sx);
    const x1 = Math.min(x + r, sx + 10 * s);
    if (x1 > x0) p.poly([x0, y + 14 * s, x1, y + 14 * s, Math.min(x + r, x1 + 6 * s), y, Math.min(x + r, x0 + 6 * s), y], INK);
  }
  // Top face.
  p.save();
  p.translate(x, y);
  p.scale(1, 0.18);
  p.circle(0, 0, r + 2 * s, INK);
  p.circle(0, 0, r, '#4a4e52');
  p.circle(0, 0, r * 0.72, '#55595d');
  p.circle(0, 0, r * 0.3, '#3a3e42');
  p.restore();
}

function drawGarageEffects(
  p: Painter, L: GarageLayout, build: Build,
  swap: Extract<GarageAnim, { kind: 'swap' }> | undefined,
  flex: Extract<GarageAnim, { kind: 'flex' }> | undefined,
  t: number, s: number,
) {
  const toScreen = (lx: number, ly: number) => ({ x: L.cx + lx * L.scale, y: L.groundY + ly * L.scale });
  const a = rigAnchors(build);

  // Idle: a lazy puff from the vent every few seconds.
  const idleAge = t % 4;
  if (idleAge < 1.4) {
    const o = toScreen(a.vent.x, a.vent.y);
    p.circle(o.x - idleAge * 8 * s, o.y - idleAge * 40 * s, (4 + idleAge * 12) * s, '#ece6da', 0.35 * (1 - idleAge / 1.4));
  }

  if (swap) {
    const u = (t - swap.start) / SWAP_TIME;
    const sock = socket(build, swap.slot);
    const c = toScreen(sock.x, sock.y);
    if (swap.slot === 'hull' || swap.slot === 'paint') {
      // Steam burst for a hull, spray mist for paint.
      const color = swap.slot === 'paint' ? (PAINTS[build.paint] ?? PAINTS[0]).light : '#ece6da';
      const k = Math.sin(clamp01(u / 0.9) * Math.PI);
      for (let i = 0; i < 16; i++) {
        const ang = noise(i * 3) * Math.PI * 2;
        const d = (20 + noise(i + 5) * 50) * L.scale * (0.4 + u);
        p.circle(c.x + Math.cos(ang) * d, c.y + Math.sin(ang) * d * 0.8, (10 + noise(i + 11) * 14) * L.scale * k, color, 0.75 * k);
      }
    } else {
      const k = (u - 0.4) / 0.6;
      // Sparks and a ring when the new part bolts on.
      if (k > 0.3 && k < 0.75) {
        const age = (k - 0.3) / 0.45;
        for (let i = 0; i < 14; i++) {
          const ang = -Math.PI / 2 + (noise(i * 7) - 0.5) * Math.PI * 1.6;
          const sp = (40 + noise(i + 2) * 90) * s;
          const x = c.x + Math.cos(ang) * sp * age;
          const y = c.y + Math.sin(ang) * sp * age + 120 * s * age * age;
          p.rect(x - 1.5 * s, y - 1.5 * s, 3 * s, 3 * s, i % 3 ? '#ffd25f' : '#ffffff', 1 - age);
        }
        p.circle(c.x, c.y, (8 + age * 30) * s, '#fff3c4', 0.5 * (1 - age));
      }
      if (u < 0.4) {
        // The removed part leaves a puff of dust at its socket.
        const k0 = u / 0.4;
        p.circle(c.x, c.y, (6 + k0 * 18) * s, '#bdb6a8', 0.4 * (1 - k0));
      }
    }
  }

  if (flex) {
    const k = (t - flex.start) / FLEX_TIME;
    if (flex.slot === 'core' && k > 0.45) {
      const age = (k - 0.45) / 0.55;
      const o = toScreen(a.vent.x, a.vent.y);
      for (let i = 0; i < 5; i++) {
        p.circle(o.x + (noise(i) - 0.5) * 20 * s, o.y - age * (50 + i * 10) * s, (8 + age * 18) * s, '#ece6da', 0.6 * (1 - age));
      }
    }
    if (flex.slot === 'back') {
      const kind = BACKS[build.back].ability?.kind;
      if (kind === 'shield' || !kind) {
        const o = toScreen(a.halfW + 16, (a.top + a.hipY) / 2);
        const fade = Math.sin(clamp01(k) * Math.PI);
        if (kind === 'shield') p.roundRect(o.x - 5 * s, o.y - a.height * L.scale * 0.42, 10 * s, a.height * L.scale * 0.84, 5 * s, '#9fe8ff', 0.5 * fade);
        else {
          const v = toScreen(a.backSocket.x - 4, a.backSocket.y + 14);
          p.circle(v.x - k * 30 * s, v.y - k * 20 * s, (6 + k * 16) * s, '#ece6da', 0.5 * (1 - k));
        }
      }
      if (kind === 'attack' && k < 0.4) {
        const m = toScreen(a.backSocket.x + 14, a.backSocket.y - 16);
        p.circle(m.x, m.y, (6 + k * 30) * s, '#ffb04a', 0.8 * (1 - k / 0.4));
      }
    }
    if (flex.slot === 'hull' && k < 0.8) {
      for (let i = 0; i < 4; i++) {
        const gx = toScreen(-a.halfW + noise(i + 20) * a.halfW * 2, a.top + noise(i + 40) * (a.hipY - a.top));
        const tw = Math.sin(clamp01((k - i * 0.12) / 0.3) * Math.PI);
        if (tw > 0) {
          p.line(gx.x - 6 * s * tw, gx.y, gx.x + 6 * s * tw, gx.y, 2 * s, '#ffffff', tw);
          p.line(gx.x, gx.y - 6 * s * tw, gx.x, gx.y + 6 * s * tw, 2 * s, '#ffffff', tw);
        }
      }
    }
  }
}
