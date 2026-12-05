import tuningJson from '../../assets/parts/tuning.json';
import type { Build } from '../game/buildCode';
import { mix, noise, type Painter, type SpriteOpts } from './painter';
import { INK, METAL, PAINTS, heatColor, type Paint } from './palette';

/**
 * Procedural mech rig. Local space: origin at ground under the hip, facing
 * +x, y negative is up, about 140 units tall. Every part attaches at points
 * derived from the hull and legs, so any combination assembles. The garage
 * draws the same rig at a larger scale.
 *
 * Sprites: each part piece has a key like `hull/0/body` (see docs/ART_SPEC.md).
 * When the art for a piece is loaded it is drawn into the same box or bone the
 * shapes use; otherwise the procedural shapes are drawn. Art can arrive piece
 * by piece. assets/parts/tuning.json nudges a sprite (dx, dy in rig units, scale).
 */

type Tuning = { dx?: number; dy?: number; scale?: number };
const TUNING = tuningJson as Record<string, Tuning>;

type Fit = 'bottom' | 'left' | 'right' | 'center';

/** Fits a sprite inside a box keeping its aspect, pinned to one side. False if it has no art. */
function spriteBox(p: Painter, key: string, x: number, y: number, w: number, h: number, fit: Fit, o: SpriteOpts): boolean {
  const size = p.spriteSize(key);
  if (!size) return false;
  const t = TUNING[key];
  const k = Math.min(w / size.w, h / size.h) * (t?.scale ?? 1);
  const dw = size.w * k;
  const dh = size.h * k;
  let dx = x + (w - dw) / 2;
  let dy = y + (h - dh) / 2;
  if (fit === 'bottom') dy = y + h - dh;
  if (fit === 'left') dx = x;
  if (fit === 'right') dx = x + w - dw;
  p.sprite(key, dx + (t?.dx ?? 0), dy + (t?.dy ?? 0), dw, dh, o);
  return true;
}

/** Stretches a vertical limb sprite along a bone (top of the image at the first joint). */
function spriteBone(p: Painter, key: string, x0: number, y0: number, x1: number, y1: number, o: SpriteOpts): boolean {
  const size = p.spriteSize(key);
  if (!size) return false;
  const t = TUNING[key];
  const len = Math.hypot(x1 - x0, y1 - y0) * 1.18 * (t?.scale ?? 1);
  const w = (len * size.w) / size.h;
  p.save();
  p.rotate((Math.atan2(y1 - y0, x1 - x0) * 180) / Math.PI - 90, x0, y0);
  p.sprite(key, x0 - w / 2 + (t?.dx ?? 0), y0 - len * 0.09 + (t?.dy ?? 0), w, len, o);
  p.restore();
  return true;
}

export type Pose = {
  /** Seconds, for idle motion. */
  t: number;
  /** Walk cycle in radians (from distance travelled). */
  walk: number;
  /** 0..1 arm attack animation (wind-up < 0.4 < strike < 1 recover). */
  attack: number;
  /** 0..1 back weapon recoil. */
  backRecoil: number;
  boosting: boolean;
  heatRatio: number;
  hullRatio: number;
  /** 0..1 white hit flash. */
  flash: number;
  overheated: boolean;
  venting: boolean;
  armsBroken: boolean;
  legsBroken: boolean;
  backBroken: boolean;
  /** 0..1 knock-out collapse. */
  collapse: number;
};

export const IDLE_POSE: Pose = {
  t: 0, walk: 0, attack: 0, backRecoil: 0, boosting: false, heatRatio: 0.2, hullRatio: 1, flash: 0,
  overheated: false, venting: false, armsBroken: false, legsBroken: false, backBroken: false, collapse: 0,
};

type HullShape = { w: number; h: number };
const HULL_SHAPES: readonly HullShape[] = [
  { w: 62, h: 54 }, // Scrap Shell
  { w: 68, h: 62 }, // Boiler Hull
  { w: 76, h: 58 }, // Riveted Plate
  { w: 54, h: 50 }, // Featherframe
];
const HIP_HEIGHT = [38, 46, 60, 34]; // per legs part

/** Points other code needs (effects, garage hotspots), in local space. */
export function rigAnchors(build: Build) {
  const shape = HULL_SHAPES[build.hull] ?? HULL_SHAPES[0];
  const hip = HIP_HEIGHT[build.legs] ?? 40;
  const top = -hip - shape.h;
  return {
    hipY: -hip,
    top,
    halfW: shape.w / 2,
    shoulder: { x: shape.w / 2 - 6, y: top + 20 },
    backSocket: { x: -shape.w / 2 + 2, y: top + 12 },
    core: { x: 2, y: top + shape.h * 0.58 },
    vent: { x: -shape.w / 4, y: top },
    height: hip + shape.h,
  };
}

/** Per-part displacement for garage swaps: a part can fly off or bolt on alone. */
export type PartOffset = { dx: number; dy: number; rot: number };
export type PartOffsets = Partial<Record<'hull' | 'arms' | 'legs' | 'back', PartOffset>>;

export function drawMech(p: Painter, build: Build, pose: Pose, offsets: PartOffsets = {}) {
  const paint = PAINTS[build.paint] ?? PAINTS[0];
  const a = rigAnchors(build);
  const flash = pose.flash;
  const tint = (c: string) => (flash > 0 ? mix(c, '#ffffff', flash * 0.75) : c);
  const pc: Paint = { base: tint(paint.base), light: tint(paint.light), dark: tint(paint.dark), trim: tint(paint.trim) };
  const metal = { base: tint(METAL.base), light: tint(METAL.light), dark: tint(METAL.dark) };
  const so: SpriteOpts = { tint: paint.light, overlay: '#ffffff', overlayAlpha: flash * 0.75 };

  p.save();
  // Overheated machines slump; knocked-out ones crumple backwards and sink.
  const slump = pose.overheated ? 4 + Math.sin(pose.t * 9) * 1.5 : 0;
  const bob = pose.collapse > 0 ? 0 : Math.sin(pose.walk * 2) * 1.5 + Math.sin(pose.t * 2.2) * 0.8;
  if (pose.collapse > 0) {
    p.translate(0, pose.collapse * 10);
    p.rotate(-pose.collapse * 28, -a.halfW, 0);
  }
  const part = (key: keyof PartOffsets, pivotX: number, pivotY: number, dy: number, draw: () => void) => {
    const o = offsets[key];
    p.save();
    p.translate(0, dy);
    if (o) {
      p.translate(o.dx, o.dy);
      if (o.rot) p.rotate(o.rot, pivotX, pivotY);
    }
    draw();
    p.restore();
  };
  const body = slump + bob;
  const hullMid = (a.top + a.hipY) / 2;

  // Far side first.
  part('back', a.backSocket.x, a.backSocket.y, 0, () => drawBack(p, build.back, a, pose, metal, body, so));
  part('legs', 0, a.hipY, 0, () => drawLegs(p, build.legs, a, pose, pc, metal, 'far', so));
  part('hull', 0, hullMid, body, () => drawHull(p, build.hull, a, pose, pc, so));
  part('legs', 0, a.hipY, 0, () => drawLegs(p, build.legs, a, pose, pc, metal, 'near', so));
  part('arms', a.shoulder.x, a.shoulder.y, body, () => drawArm(p, build.arms, a, pose, pc, metal, so));
  p.restore();
}

type Anchors = ReturnType<typeof rigAnchors>;
type Metal = { base: string; light: string; dark: string };

/** Outlined block, the basic pixel-art primitive. */
function block(p: Painter, x: number, y: number, w: number, h: number, fill: string, light?: string) {
  p.rect(x - 2, y - 2, w + 4, h + 4, INK);
  p.rect(x, y, w, h, fill);
  if (light) p.rect(x, y, w, Math.max(2, Math.floor(h / 5)), light);
}

function rivets(p: Painter, x: number, y: number, w: number, count: number, color: string) {
  for (let i = 0; i < count; i++) p.rect(x + (w * (i + 0.5)) / count - 1.5, y, 3, 3, color);
}

function drawHull(p: Painter, hull: number, a: Anchors, pose: Pose, pc: Paint, so: SpriteOpts) {
  const w = a.halfW * 2;
  const x = -a.halfW;
  const y = a.top;
  const h = a.hipY - a.top;
  if (!spriteBox(p, `hull/${hull}/body`, x, y, w, h, 'bottom', so)) drawHullShape(p, hull, a, pose, pc, x, y, w, h);

  // Core window shows heat (drawn over art too: it is the heat gauge).
  const core = heatColor(pose.heatRatio);
  p.circle(a.core.x, a.core.y, 9, INK);
  p.circle(a.core.x, a.core.y, 7, mix(core, INK, 0.25));
  p.circle(a.core.x - 1.5, a.core.y - 1.5, 3.5, mix(core, '#ffffff', 0.4));
  if (pose.heatRatio > 0.7) p.circle(a.core.x, a.core.y, 13 + Math.sin(pose.t * 14) * 2, core, 0.25);

  // Battle damage.
  if (pose.hullRatio < 0.65) {
    const marks = pose.hullRatio < 0.3 ? 5 : 3;
    for (let i = 0; i < marks; i++) {
      const sx = x + 6 + noise(hull * 31 + i) * (w - 12);
      const sy = y + 6 + noise(hull * 17 + i + 9) * (h - 12);
      p.circle(sx, sy, 3 + noise(i + 40) * 3, INK, 0.55);
    }
  }
}

function drawHullShape(p: Painter, hull: number, a: Anchors, pose: Pose, pc: Paint, x: number, y: number, w: number, h: number) {
  switch (hull) {
    case 1: // Boiler Hull: barrel with chimney
      block(p, x + w * 0.18, y - 16, 12, 18, METAL.dark, METAL.base);
      p.roundRect(x - 2, y - 2, w + 4, h + 4, 16, INK);
      p.roundRect(x, y, w, h, 14, pc.base);
      p.roundRect(x + 4, y + 3, w - 8, 8, 4, pc.light);
      for (const band of [0.32, 0.72]) p.rect(x, y + h * band, w, 4, pc.dark);
      rivets(p, x + 4, y + h * 0.32 + 0.5, w - 8, 6, pc.trim);
      break;
    case 2: // Riveted Plate: heavy box
      block(p, x, y, w, h, pc.base, pc.light);
      p.rect(x, y + h - 10, w, 10, pc.dark);
      rivets(p, x + 2, y + 6, w - 4, 7, pc.trim);
      rivets(p, x + 2, y + h - 7, w - 4, 7, pc.trim);
      for (let i = 0; i < 3; i++) p.rect(x + 6 + i * 6, y + 14, 3, h - 30, pc.dark);
      break;
    case 3: // Featherframe: lattice
      block(p, x, y, w, h, pc.dark);
      p.rect(x + 4, y + 4, w - 8, h - 8, mix(pc.dark, INK, 0.4));
      p.line(x + 4, y + 4, x + w - 4, y + h - 4, 4, pc.base);
      p.line(x + w - 4, y + 4, x + 4, y + h - 4, 4, pc.base);
      p.rect(x, y, w, 6, pc.light);
      break;
    default: // Scrap Shell: patched plates
      block(p, x, y, w, h, pc.base, pc.light);
      p.rect(x + 6, y + h * 0.55, w * 0.4, h * 0.3, pc.dark);
      p.rect(x + w * 0.55, y + 8, w * 0.32, h * 0.28, mix(pc.base, METAL.base, 0.35));
      rivets(p, x + w * 0.55, y + 10, w * 0.32, 3, pc.trim);
      break;
  }

  // Visor (sprite hulls paint their own).
  const eye = pose.overheated ? '#ff4a2a' : pose.collapse > 0 ? '#3a2a2a' : '#7ff0ff';
  block(p, a.halfW - 24, y + 8, 22, 9, INK);
  p.rect(a.halfW - 22, y + 10, 18, 5, eye);
  if (pose.collapse === 0) p.rect(a.halfW - 22, y + 10, 18, 2, mix(eye, '#ffffff', 0.5));
}

function drawLegs(p: Painter, legs: number, a: Anchors, pose: Pose, pc: Paint, m: Metal, which: 'near' | 'far', so: SpriteOpts) {
  const hip = a.hipY;
  const far = which === 'far';
  const shade = (c: string) => (far ? mix(c, INK, 0.35) : c);
  // The far leg is the same art, darkened (unless a hit flash is showing).
  const lo: SpriteOpts = far && !(so.overlayAlpha && so.overlayAlpha > 0) ? { ...so, overlay: INK, overlayAlpha: 0.35 } : so;
  const key = (piece: string) => `legs/${legs}/${piece}`;
  const ox = far ? -10 : 8;
  const phase = pose.walk + (far ? Math.PI : 0);
  const stride = pose.legsBroken ? 2 : 7;
  const lift = Math.max(0, Math.sin(phase)) * (pose.legsBroken ? 1 : 5);
  const footX = ox + Math.cos(phase) * stride;

  switch (legs) {
    case 0: { // Stub Treads: strut and tread block, with a far tread behind
      const tx = far ? -4 : 0;
      if (!spriteBox(p, key('strut'), tx - 9, hip - 3, 18, -23 - hip, 'center', lo)) {
        block(p, tx - 8, hip - 2, 16, 18, shade(m.dark), shade(m.base));
      }
      const jiggle = pose.legsBroken ? 0 : Math.sin(pose.walk * 4) * 0.6;
      if (spriteBox(p, key('tread'), tx - 37, -27 + jiggle, 74, 27, 'bottom', lo)) break;
      p.roundRect(tx - 36, -26, 72, 26, 12, INK);
      p.roundRect(tx - 34, -24, 68, 22, 10, shade(m.dark));
      for (let i = 0; i < 4; i++) {
        const cx = tx - 24 + i * 16;
        p.circle(cx, -13, 7, shade(m.base));
        const ang = pose.walk * 0.8 + i;
        p.rect(cx + Math.cos(ang) * 4 - 1.5, -13 + Math.sin(ang) * 4 - 1.5, 3, 3, INK);
      }
      // Tread cleats scroll with distance.
      const off = ((pose.walk * 3) % 8 + 8) % 8;
      for (let i = 0; i < 9; i++) p.rect(tx - 32 + ((i * 8 + off) % 64), -3, 4, 3, shade(pc.dark));
      break;
    }
    case 1: { // Twin Pistons
      const kneeX = ox + 4 + Math.cos(phase) * 3;
      const kneeY = hip / 2 - lift;
      if (!spriteBone(p, key('upper'), ox, hip, kneeX, kneeY, lo)) {
        p.line(ox, hip, kneeX, kneeY, 10, INK);
        p.line(ox, hip, kneeX, kneeY, 6, shade(pc.base));
      }
      if (!spriteBone(p, key('lower'), kneeX, kneeY, footX, -6 - lift, lo)) {
        p.line(kneeX, kneeY, footX, -6 - lift, 8, INK);
        p.line(kneeX, kneeY, footX, -6 - lift, 4, shade(m.light));
        p.circle(kneeX, kneeY, 5, INK);
        p.circle(kneeX, kneeY, 3, shade(METAL.brass));
      }
      if (!spriteBox(p, key('foot'), footX - 13, -10 - lift, 26, 10, 'bottom', lo)) {
        block(p, footX - 12, -8 - lift, 24, 8, shade(m.dark), shade(m.base));
      }
      break;
    }
    case 2: { // Strider Legs: tall, backward knee
      const kneeX = ox - 12 + Math.cos(phase) * 4;
      const kneeY = hip * 0.45 - lift;
      if (!spriteBone(p, key('upper'), ox, hip, kneeX, kneeY, lo)) {
        p.line(ox, hip, kneeX, kneeY, 8, INK);
        p.line(ox, hip, kneeX, kneeY, 4, shade(pc.base));
      }
      if (!spriteBone(p, key('lower'), kneeX, kneeY, footX + 6, -5 - lift, lo)) {
        p.line(kneeX, kneeY, footX + 6, -5 - lift, 6, INK);
        p.line(kneeX, kneeY, footX + 6, -5 - lift, 3, shade(m.light));
      }
      if (!spriteBox(p, key('foot'), footX - 5, -9 - lift, 22, 9, 'bottom', lo)) {
        p.poly([footX - 4, -lift, footX + 16, -lift, footX + 10, -7 - lift, footX + 2, -7 - lift], shade(m.dark));
      }
      break;
    }
    default: { // Anchor Feet: stubby, huge spiked feet
      if (!spriteBone(p, key('upper'), ox, hip, ox, -12, lo)) {
        block(p, ox - 7, hip, 14, -hip - 12, shade(m.dark), shade(m.base));
      }
      const fy = -12 - lift * 0.4;
      if (!spriteBox(p, key('foot'), footX - 19, fy - 2, 38, 18 + lift * 0.4 - 2, 'bottom', lo)) {
        block(p, footX - 18, fy, 36, 12, shade(pc.dark), shade(pc.base));
        for (let i = 0; i < 3; i++) p.poly([footX - 16 + i * 14, 0, footX - 12 + i * 14, 0, footX - 14 + i * 14, 4], INK);
      }
      break;
    }
  }
}

function drawArm(p: Painter, arms: number, a: Anchors, pose: Pose, pc: Paint, m: Metal, so: SpriteOpts) {
  const { x: sx, y: sy } = a.shoulder;
  const key = (piece: string) => `arms/${arms}/${piece}`;
  if (pose.armsBroken) {
    block(p, sx - 6, sy - 6, 12, 12, m.dark);
    if (noise(Math.floor(pose.t * 12)) > 0.6) p.circle(sx + 6, sy, 3, '#ffd25f');
    return;
  }
  // Wind-up pulls back (0..0.4), strike snaps out (0.4..0.55), recover eases back.
  const k = pose.attack;
  const strike = k <= 0 ? 0 : k < 0.4 ? -k / 0.4 * 0.35 : k < 0.55 ? -0.35 + ((k - 0.4) / 0.15) * 1.35 : 1 - (k - 0.55) / 0.45;
  const shoulder = () => {
    if (!spriteBox(p, key('shoulder'), sx - 10, sy - 10, 20, 20, 'center', so)) block(p, sx - 8, sy - 8, 16, 16, pc.dark, pc.base);
  };

  switch (arms) {
    case 1: { // Steam Hammer: overhead swing, the whole arm is one piece
      const angle = strike < 0 ? strike * 160 : -56 + strike * 76;
      p.save();
      p.rotate(angle, sx, sy);
      if (!spriteBox(p, key('tool'), sx - 4, sy - 15, 54, 30, 'left', so)) {
        p.line(sx, sy, sx + 34, sy, 10, INK);
        p.line(sx, sy, sx + 34, sy, 6, m.light);
        block(p, sx + 30, sy - 14, 18, 28, m.dark, m.base);
        p.rect(sx + 30, sy - 4, 18, 4, METAL.brass);
      }
      p.restore();
      shoulder();
      break;
    }
    case 2: { // Rivet Gun: barrel with recoil and flash
      const recoil = k > 0.4 && k < 0.7 ? -4 : 0;
      if (!spriteBox(p, key('tool'), sx - 4 + recoil, sy - 9, 44, 24, 'left', so)) {
        block(p, sx - 2 + recoil, sy - 7, 30, 14, m.dark, m.base);
        block(p, sx + 26 + recoil, sy - 4, 12, 7, INK);
        p.rect(sx + 4 + recoil, sy + 7, 8, 8, pc.dark);
      }
      shoulder();
      if (k > 0.4 && k < 0.6) {
        p.circle(sx + 46, sy - 1, 7, '#ffe27a');
        p.circle(sx + 46, sy - 1, 4, '#ffffff');
      }
      break;
    }
    case 3: { // Hook Claw: rod extends, hook curls
      const reach = 22 + Math.max(0, strike) * 34;
      p.line(sx, sy, sx + reach, sy + 2, 6, INK);
      p.line(sx, sy, sx + reach, sy + 2, 3, m.light);
      const hx = sx + reach;
      if (!spriteBox(p, key('tool'), hx - 2, sy - 10, 20, 24, 'left', so)) {
        p.poly([hx, sy - 8, hx + 14, sy - 6, hx + 16, sy + 6, hx + 8, sy + 12, hx + 6, sy + 6, hx + 10, sy + 3, hx + 8, sy - 2, hx, sy + 2], INK);
        p.poly([hx + 2, sy - 5, hx + 12, sy - 4, hx + 13, sy + 5, hx + 8, sy + 9, hx + 8, sy + 5, hx + 11, sy + 2, hx + 8, sy - 1, hx + 2, sy], METAL.brass);
      }
      shoulder();
      break;
    }
    default: { // Spring Fist: coils stretch, the fist is the art
      const reach = 16 + Math.max(0, strike) * 40 + Math.min(0, strike) * 20;
      const coils = 5;
      for (let i = 0; i < coils; i++) {
        const cx = sx + 4 + (reach * (i + 0.5)) / coils;
        p.rect(cx - 2, sy - 7, 4, 14, INK);
        p.rect(cx - 1, sy - 6, 2, 12, m.light);
      }
      if (!spriteBox(p, key('tool'), sx + reach - 1, sy - 13, 26, 26, 'left', so)) {
        block(p, sx + reach, sy - 11, 22, 22, METAL.brass, mix(METAL.brass, '#ffffff', 0.35));
        p.rect(sx + reach + 14, sy - 11, 3, 22, METAL.brassDark);
      }
      shoulder();
      break;
    }
  }
}

function drawBack(p: Painter, back: number, a: Anchors, pose: Pose, m: Metal, dy: number, so: SpriteOpts) {
  const { x: bx } = a.backSocket;
  const by = a.backSocket.y + dy;
  const key = `back/${back}/unit`;
  if (pose.backBroken && back !== 0) {
    block(p, bx - 8, by, 10, 10, m.dark);
    return;
  }
  switch (back) {
    case 1: // Guard Plate
      if (spriteBox(p, key, bx - 18, by - 14, 20, 56, 'right', so)) break;
      block(p, bx - 14, by - 12, 14, 52, '#e8b82a');
      for (let i = 0; i < 5; i++) p.poly([bx - 14, by - 4 + i * 10, bx, by - 12 + i * 10, bx, by - 6 + i * 10, bx - 14, by + 2 + i * 10], INK);
      break;
    case 2: { // Jump Booster
      if (!spriteBox(p, key, bx - 20, by, 22, 42, 'right', so)) {
        block(p, bx - 16, by + 2, 14, 30, m.dark, m.base);
        block(p, bx - 18, by + 32, 18, 8, INK);
      }
      if (pose.boosting) {
        const flick = 6 + noise(Math.floor(pose.t * 30)) * 8;
        p.poly([bx - 16, by + 40, bx - 2, by + 40, bx - 9, by + 58 + flick], '#ff8a2a');
        p.poly([bx - 13, by + 40, bx - 5, by + 40, bx - 9, by + 50 + flick], '#ffe27a');
      }
      break;
    }
    case 3: { // Flak Mortar: tube angled up and forward
      const recoil = pose.backRecoil * 6;
      p.save();
      p.rotate(-35, bx - 6, by + 10);
      if (!spriteBox(p, key, bx - 30 - recoil, by, 44, 20, 'right', so)) {
        block(p, bx - 26 - recoil, by + 2, 34, 16, m.dark, m.base);
        p.rect(bx + 6 - recoil, by + 2, 4, 16, METAL.brass);
      }
      p.restore();
      break;
    }
    default: // Empty Rack: vent grille
      if (spriteBox(p, key, bx - 10, by + 2, 13, 26, 'right', so)) break;
      block(p, bx - 8, by + 4, 10, 22, m.dark);
      for (let i = 0; i < 4; i++) p.rect(bx - 7, by + 7 + i * 5, 8, 2, INK);
      break;
  }
}
