/**
 * Minimal drawing surface used by all arena and mech drawing code.
 * Implemented by Skia in the app (skiaPainter.ts) and by CanvasKit in Node
 * (scripts/snapshot.ts), so frames can be rendered to PNG without a device.
 */
export type Align = 'left' | 'center' | 'right';

/** How a sprite is coloured when drawn. */
export type SpriteOpts = {
  /** Colour multiplied into the sprite's paint mask (the parts drawn in key green). */
  tint?: string;
  /** Flat colour laid over the whole sprite silhouette, for hit flash and far-side shading. */
  overlay?: string;
  overlayAlpha?: number;
  alpha?: number;
};

export interface Painter {
  save(): void;
  restore(): void;
  translate(x: number, y: number): void;
  scale(sx: number, sy: number): void;
  /** Degrees, clockwise, around (cx, cy). */
  rotate(degrees: number, cx: number, cy: number): void;
  rect(x: number, y: number, w: number, h: number, color: string, alpha?: number): void;
  roundRect(x: number, y: number, w: number, h: number, r: number, color: string, alpha?: number): void;
  circle(cx: number, cy: number, r: number, color: string, alpha?: number): void;
  /** Filled polygon from flat [x0, y0, x1, y1, ...]. */
  poly(points: readonly number[], color: string, alpha?: number): void;
  line(x0: number, y0: number, x1: number, y1: number, width: number, color: string, alpha?: number): void;
  /** `y` is the text baseline. Bold game font. */
  text(text: string, x: number, y: number, size: number, color: string, align?: Align, alpha?: number): void;
  /** Pixel size of a loaded sprite, or null when it has no art yet (callers fall back to shapes). */
  spriteSize(key: string): { w: number; h: number } | null;
  /** Draws a loaded sprite stretched into the rect. Does nothing if it isn't loaded. */
  sprite(key: string, x: number, y: number, w: number, h: number, opts?: SpriteOpts): void;
}

const hexToRgb = (h: string) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgbToHex = (r: number, g: number, b: number) =>
  '#' + [r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');

/** Linear blend of two #rrggbb colors. */
export function mix(a: string, b: string, t: number): string {
  const A = hexToRgb(a);
  const B = hexToRgb(b);
  const k = Math.max(0, Math.min(1, t));
  return rgbToHex(A[0] + (B[0] - A[0]) * k, A[1] + (B[1] - A[1]) * k, A[2] + (B[2] - A[2]) * k);
}

/** Stable pseudo-random in [0, 1) from an integer, for flicker-free effects. */
export function noise(n: number): number {
  let t = (n | 0) + 0x6d2b79f5;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
