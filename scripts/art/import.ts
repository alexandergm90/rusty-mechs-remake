/// <reference types="node" />
/**
 * Turns raw part art into game sprites. See docs/ART_SPEC.md.
 *
 *   npm run art:import                 # art/incoming/*.png -> assets/parts/, regenerate the manifest
 *   npm run art:import -- --check      # only report which pieces have art
 *   npm run art:import -- --in dir --out dir
 *
 * For each `slot-id-piece.png` (for example `hull-0-body.png`):
 * 1. If the image has no transparency, the flat background touching the edges is removed.
 * 2. Pixels in the key green become the paint mask (`-paint.png`, grey shading the game tints
 *    with the machine's paint); everything else stays in the colour sprite.
 * 3. The art is trimmed to its pixels and scaled down to at most MAX px on the long side.
 */
import CanvasKitInit from 'canvaskit-wasm';
import type { CanvasKit } from 'canvaskit-wasm';
import { existsSync, mkdirSync, readdirSync, readFileSync, unlinkSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, relative, resolve } from 'node:path';

import { allSpriteKeys } from '../../src/render/spriteKeys';

const ROOT = join(__dirname, '..', '..');
const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};
const MAX = Number(arg('max', '512'));
const NAME = /^([a-z]+)-(\d+)-([a-z]+)\.png$/;
const OUT_NAME = /^([a-z]+)-(\d+)-([a-z]+)(-paint)?\.png$/;

type Pixels = { w: number; h: number; d: Uint8Array };

function hsv(r: number, g: number, b: number) {
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const v = max / 255;
  const s = max === 0 ? 0 : (max - min) / max;
  let hue = 0;
  if (max !== min) {
    if (max === r) hue = 60 * (((g - b) / (max - min)) % 6);
    else if (max === g) hue = 60 * ((b - r) / (max - min) + 2);
    else hue = 60 * ((r - g) / (max - min) + 4);
  }
  return { h: (hue + 360) % 360, s, v };
}

/** Key green: the colour paintable panels are drawn in. */
const isKey = (r: number, g: number, b: number) => {
  const c = hsv(r, g, b);
  return c.h >= 80 && c.h <= 160 && c.s >= 0.35 && c.v >= 0.12;
};

function removeBackground({ w, h, d }: Pixels) {
  let opaque = true;
  for (let i = 3; i < d.length; i += 4) if (d[i] < 250) { opaque = false; break; }
  if (!opaque) return false;
  // Background colour: average of the four corners.
  const corners = [0, w - 1, (h - 1) * w, h * w - 1];
  const bg = [0, 1, 2].map((c) => corners.reduce((s, i) => s + d[i * 4 + c], 0) / 4);
  const dist = (i: number) => Math.hypot(d[i * 4] - bg[0], d[i * 4 + 1] - bg[1], d[i * 4 + 2] - bg[2]);
  const TOL = 42;
  const seen = new Uint8Array(w * h);
  const stack: number[] = [];
  for (let x = 0; x < w; x++) stack.push(x, (h - 1) * w + x);
  for (let y = 0; y < h; y++) stack.push(y * w, y * w + w - 1);
  while (stack.length) {
    const i = stack.pop()!;
    if (seen[i] || dist(i) > TOL) continue;
    seen[i] = 1;
    d[i * 4 + 3] = 0;
    const x = i % w;
    if (x > 0) stack.push(i - 1);
    if (x < w - 1) stack.push(i + 1);
    if (i >= w) stack.push(i - w);
    if (i < w * (h - 1)) stack.push(i + w);
  }
  // Soften the cut: edge pixels close to the background become partly transparent.
  for (let i = 0; i < w * h; i++) {
    if (seen[i]) continue;
    const x = i % w;
    const edge = (x > 0 && seen[i - 1]) || (x < w - 1 && seen[i + 1]) || (i >= w && seen[i - w]) || (i < w * (h - 1) && seen[i + w]);
    if (edge) d[i * 4 + 3] = Math.round(255 * Math.min(1, Math.max(0.25, (dist(i) - TOL) / (TOL * 1.5))));
  }
  return true;
}

/** Splits key-green pixels into a grey paint mask; returns null when the piece has no paint. */
function splitPaint({ w, h, d }: Pixels): Pixels | null {
  const mask = new Uint8Array(w * h * 4);
  const values: number[] = [];
  for (let i = 0; i < w * h; i++) {
    if (d[i * 4 + 3] === 0) continue;
    if (isKey(d[i * 4], d[i * 4 + 1], d[i * 4 + 2])) values.push(hsv(d[i * 4], d[i * 4 + 1], d[i * 4 + 2]).v);
  }
  if (values.length < 20) return null;
  values.sort((a, b) => a - b);
  const vk = values[Math.floor(values.length * 0.6)];
  for (let i = 0; i < w * h; i++) {
    const [r, g, b, a] = [d[i * 4], d[i * 4 + 1], d[i * 4 + 2], d[i * 4 + 3]];
    if (a === 0) continue;
    const c = hsv(r, g, b);
    if (isKey(r, g, b)) {
      const grey = Math.round(255 * Math.min(1, (c.v / vk) * 0.8));
      mask.set([grey, grey, grey, a], i * 4);
      d[i * 4 + 3] = 0;
    } else if (c.h >= 80 && c.h <= 160 && c.s > 0.15) {
      // Anti-aliased fringe between panel and outline: drop the green cast.
      const grey = Math.round(c.v * 255 * 0.6);
      d.set([grey, grey, grey], i * 4);
    }
  }
  return { w, h, d: mask };
}

function bounds({ w, h, d }: Pixels, extra?: Pixels | null) {
  let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = (y * w + x) * 4 + 3;
      if (d[i] > 8 || (extra && extra.d[i] > 8)) {
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
      }
    }
  }
  if (x1 < 0) return null;
  const pad = 2;
  return { x: Math.max(0, x0 - pad), y: Math.max(0, y0 - pad), w: Math.min(w, x1 + pad + 1) - Math.max(0, x0 - pad), h: Math.min(h, y1 + pad + 1) - Math.max(0, y0 - pad) };
}

function encode(ck: CanvasKit, px: Pixels, box: { x: number; y: number; w: number; h: number }) {
  const info = { width: px.w, height: px.h, colorType: ck.ColorType.RGBA_8888, alphaType: ck.AlphaType.Unpremul, colorSpace: ck.ColorSpace.SRGB };
  const src = ck.MakeImage(info, px.d, px.w * 4);
  if (!src) throw new Error('could not build image');
  const k = Math.min(1, MAX / Math.max(box.w, box.h));
  const ow = Math.max(1, Math.round(box.w * k));
  const oh = Math.max(1, Math.round(box.h * k));
  const surface = ck.MakeSurface(ow, oh);
  if (!surface) throw new Error('could not make surface');
  const canvas = surface.getCanvas();
  canvas.clear(ck.TRANSPARENT);
  const paint = new ck.Paint();
  canvas.drawImageRectOptions(src, ck.XYWHRect(box.x, box.y, box.w, box.h), ck.XYWHRect(0, 0, ow, oh), ck.FilterMode.Linear, ck.MipmapMode.Linear, paint);
  const png = surface.makeImageSnapshot().encodeToBytes();
  surface.delete();
  src.delete();
  paint.delete();
  if (!png) throw new Error('PNG encode failed');
  return { png, ow, oh };
}

function writeManifest(outDir: string) {
  const files = existsSync(outDir) ? readdirSync(outDir).filter((f) => OUT_NAME.test(f)).sort() : [];
  const genFile = join(ROOT, 'src', 'render', 'sprites.generated.ts');
  const rel = relative(join(ROOT, 'src', 'render'), outDir).split('\\').join('/');
  const lines = files.map((f) => {
    const m = OUT_NAME.exec(f)!;
    const key = `${m[1]}/${m[2]}/${m[3]}${m[4] ? '#paint' : ''}`;
    return `  '${key}': require('${rel}/${f}'),`;
  });
  writeFileSync(
    genFile,
    `// Generated by scripts/art/import.ts. Do not edit; run \`npm run art:import\`.\n` +
      `export const SPRITE_MODULES: Record<string, number> = {${lines.length ? `\n${lines.join('\n')}\n` : ''}};\n`,
  );
  return files;
}

function report(outDir: string) {
  const have = new Set(
    (existsSync(outDir) ? readdirSync(outDir) : []).map((f) => OUT_NAME.exec(f)).filter((m) => m && !m[4]).map((m) => `${m![1]}/${m![2]}/${m![3]}`),
  );
  const keys = allSpriteKeys();
  const missing = keys.filter((k) => !have.has(k));
  console.log(`art: ${keys.length - missing.length}/${keys.length} pieces have sprites`);
  if (missing.length) console.log(`still drawn as shapes: ${missing.join(', ')}`);
}

async function main() {
  const inDir = resolve(ROOT, arg('in', 'art/incoming'));
  const outDir = resolve(ROOT, arg('out', 'assets/parts'));
  if (process.argv.includes('--check')) {
    report(outDir);
    return;
  }
  const require = createRequire(__filename);
  const ck = await CanvasKitInit({ locateFile: (file: string) => require.resolve(`canvaskit-wasm/bin/${file}`) });
  const valid = new Set(allSpriteKeys());
  mkdirSync(outDir, { recursive: true });
  const inputs = existsSync(inDir) ? readdirSync(inDir).filter((f) => f.toLowerCase().endsWith('.png')) : [];
  let errors = 0;
  for (const file of inputs) {
    const m = NAME.exec(file);
    const key = m ? `${m[1]}/${m[2]}/${m[3]}` : '';
    if (!m || !valid.has(key)) {
      console.error(`skip ${file}: not a known piece name (see docs/ART_SPEC.md, e.g. hull-0-body.png)`);
      errors++;
      continue;
    }
    const img = ck.MakeImageFromEncoded(readFileSync(join(inDir, file)));
    if (!img) {
      console.error(`skip ${file}: not a readable PNG`);
      errors++;
      continue;
    }
    const w = img.width();
    const h = img.height();
    const d = img.readPixels(0, 0, { width: w, height: h, colorType: ck.ColorType.RGBA_8888, alphaType: ck.AlphaType.Unpremul, colorSpace: ck.ColorSpace.SRGB });
    img.delete();
    if (!d) throw new Error(`could not read ${file}`);
    const px: Pixels = { w, h, d: new Uint8Array(d) };
    const cut = removeBackground(px);
    const paint = splitPaint(px);
    const box = bounds(px, paint);
    if (!box) {
      console.error(`skip ${file}: nothing left after removing the background`);
      errors++;
      continue;
    }
    const base = file.slice(0, -4);
    const color = encode(ck, px, box);
    writeFileSync(join(outDir, `${base}.png`), color.png);
    const paintFile = join(outDir, `${base}-paint.png`);
    // A piece re-imported without paint must not keep an old mask.
    if (paint) writeFileSync(paintFile, encode(ck, paint, box).png);
    else if (existsSync(paintFile)) unlinkSync(paintFile);
    console.log(`${file}: ${color.ow}x${color.oh}${cut ? ', background removed' : ''}${paint ? ', paint mask' : ', no paint'}`);
  }
  const files = writeManifest(outDir);
  console.log(`manifest: ${files.length} images`);
  report(outDir);
  if (errors) process.exitCode = 1;
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
