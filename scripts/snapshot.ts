/// <reference types="node" />
/**
 * Renders arena frames to PNG with CanvasKit (the same Skia engine as the
 * app) so rendering can be checked without an iPhone.
 * Run: npm run snapshot [-- --left 0 --right 1 --seed 7 --times 0.5,4,10 --out .snapshots]
 *      npm run snapshot -- --scene garage --left 0 [--swap arms:1 | --swap paint:4 | --flex core] --times 0.2,0.5
 */
import CanvasKitInit from 'canvaskit-wasm';
import type { CanvasKit, Canvas, Font, Image as CkImage, Paint as CkPaint } from 'canvaskit-wasm';
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';

import { opponent, weekOf } from '../src/game/league';
import { PRESETS } from '../src/game/presets';
import type { Build } from '../src/game/buildCode';
import { drawFrame, makeView } from '../src/render/arena';
import { drawGarage, type GarageAnim, type GarageSlot } from '../src/render/garage';
import type { Align, Painter, SpriteOpts } from '../src/render/painter';
import { paintKey } from '../src/render/spriteKeys';
import { buildTimeline, EPILOGUE } from '../src/render/timeline';
import { simulate } from '../src/sim/simulate';

const arg = (name: string, fallback: string) => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : fallback;
};

class CkPainter implements Painter {
  private paint: CkPaint;
  private imgPaint: CkPaint;
  private fonts = new Map<number, Font>();
  constructor(
    private ck: CanvasKit,
    private c: Canvas,
    private typeface: ReturnType<CanvasKit['Typeface']['MakeFreeTypeFaceFromData']>,
    private images: Map<string, CkImage>,
  ) {
    this.paint = new ck.Paint();
    this.paint.setAntiAlias(true);
    this.imgPaint = new ck.Paint();
  }
  spriteSize(key: string) {
    const img = this.images.get(key);
    return img ? { w: img.width(), h: img.height() } : null;
  }
  sprite(key: string, x: number, y: number, w: number, h: number, o: SpriteOpts = {}) {
    const img = this.images.get(key);
    if (!img) return;
    const ck = this.ck;
    const mask = this.images.get(paintKey(key));
    const p = this.imgPaint;
    const dst = ck.XYWHRect(x, y, w, h);
    const draw = (image: CkImage) =>
      this.c.drawImageRectOptions(image, ck.XYWHRect(0, 0, image.width(), image.height()), dst, ck.FilterMode.Linear, ck.MipmapMode.Linear, p);
    const alpha = o.alpha ?? 1;
    p.setAlphaf(alpha);
    p.setColorFilter(null);
    draw(img);
    if (mask && o.tint) {
      p.setColorFilter(ck.ColorFilter.MakeBlend(ck.parseColorString(o.tint), ck.BlendMode.Modulate));
      draw(mask);
    }
    if (o.overlay && o.overlayAlpha && o.overlayAlpha > 0) {
      p.setAlphaf(alpha * o.overlayAlpha);
      p.setColorFilter(ck.ColorFilter.MakeBlend(ck.parseColorString(o.overlay), ck.BlendMode.SrcIn));
      draw(img);
      if (mask) draw(mask);
    }
  }
  private use(color: string, alpha = 1) {
    const col = this.ck.parseColorString(color);
    col[3] = alpha;
    this.paint.setColor(col);
    this.paint.setStyle(this.ck.PaintStyle.Fill);
    return this.paint;
  }
  save() { this.c.save(); }
  restore() { this.c.restore(); }
  translate(x: number, y: number) { this.c.translate(x, y); }
  scale(sx: number, sy: number) { this.c.scale(sx, sy); }
  rotate(d: number, cx: number, cy: number) { this.c.rotate(d, cx, cy); }
  rect(x: number, y: number, w: number, h: number, color: string, alpha = 1) {
    if (alpha > 0) this.c.drawRect(this.ck.XYWHRect(x, y, w, h), this.use(color, alpha));
  }
  roundRect(x: number, y: number, w: number, h: number, r: number, color: string, alpha = 1) {
    if (alpha > 0) this.c.drawRRect(this.ck.RRectXY(this.ck.XYWHRect(x, y, w, h), r, r), this.use(color, alpha));
  }
  circle(cx: number, cy: number, r: number, color: string, alpha = 1) {
    if (alpha > 0 && r > 0) this.c.drawCircle(cx, cy, r, this.use(color, alpha));
  }
  poly(points: readonly number[], color: string, alpha = 1) {
    if (alpha <= 0 || points.length < 6) return;
    const b = new this.ck.PathBuilder();
    b.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) b.lineTo(points[i], points[i + 1]);
    b.close();
    const path = b.detach();
    this.c.drawPath(path, this.use(color, alpha));
    path.delete();
    b.delete();
  }
  line(x0: number, y0: number, x1: number, y1: number, width: number, color: string, alpha = 1) {
    if (alpha <= 0) return;
    const paint = this.use(color, alpha);
    paint.setStyle(this.ck.PaintStyle.Stroke);
    paint.setStrokeWidth(width);
    paint.setStrokeCap(this.ck.StrokeCap.Round);
    this.c.drawLine(x0, y0, x1, y1, paint);
  }
  text(text: string, x: number, y: number, size: number, color: string, align: Align = 'left', alpha = 1) {
    if (alpha <= 0) return;
    let font = this.fonts.get(size);
    if (!font) {
      font = new this.ck.Font(this.typeface, size);
      this.fonts.set(size, font);
    }
    const ids = font.getGlyphIDs(text);
    const width = Array.from(font.getGlyphWidths(ids)).reduce((a, b) => a + b, 0);
    const dx = align === 'center' ? -width / 2 : align === 'right' ? -width : 0;
    this.c.drawText(text, x + dx, y, this.use(color, alpha), font);
  }
}

async function main() {
  const require = createRequire(__filename);
  const ck = await CanvasKitInit({ locateFile: (file: string) => require.resolve(`canvaskit-wasm/bin/${file}`) });
  const fontPath = arg('font', 'C:/Windows/Fonts/arialbd.ttf');
  const data = readFileSync(fontPath);
  const typeface = ck.Typeface.MakeFreeTypeFaceFromData(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength));

  const w = Number(arg('w', '390'));
  const h = Number(arg('h', '844'));
  const scale = Number(arg('scale', '2'));
  const out = arg('out', '.snapshots');
  // Part art: files named like hull-0-body.png (and hull-0-body-paint.png), as written by the art importer.
  const images = new Map<string, CkImage>();
  const spriteDir = arg('sprites', 'assets/parts');
  if (existsSync(spriteDir)) {
    for (const file of readdirSync(spriteDir)) {
      const m = /^([a-z]+)-(\d+)-([a-z]+)(-paint)?\.png$/.exec(file);
      if (!m) continue;
      const img = ck.MakeImageFromEncoded(readFileSync(join(spriteDir, file)));
      const key = `${m[1]}/${m[2]}/${m[3]}`;
      if (img) images.set(m[4] ? paintKey(key) : key, img);
    }
  }
  mkdirSync(out, { recursive: true });
  const render = (file: string, draw: (p: Painter) => void, height = h) => {
    const surface = ck.MakeSurface(w * scale, height * scale);
    if (!surface) throw new Error('CanvasKit could not make a raster surface');
    const canvas = surface.getCanvas();
    canvas.scale(scale, scale);
    draw(new CkPainter(ck, canvas, typeface, images));
    const png = surface.makeImageSnapshot().encodeToBytes();
    if (!png) throw new Error('PNG encode failed');
    writeFileSync(join(out, file), png);
    console.log('wrote', join(out, file));
    surface.delete();
  };

  if (arg('scene', 'arena') === 'garage') {
    const base = PRESETS[Number(arg('left', '0'))].build;
    let build: Build = base;
    const anims: GarageAnim[] = [];
    const swapArg = arg('swap', '');
    if (swapArg) {
      const [slot, id] = swapArg.split(':') as [GarageSlot, string];
      build = { ...base, [slot]: Number(id) };
      anims.push({ kind: 'swap', slot, from: base, start: 0 });
    }
    const flexArg = arg('flex', '');
    if (flexArg) anims.push({ kind: 'flex', slot: flexArg as Exclude<GarageSlot, 'paint'>, start: 0 });
    const gh = Number(arg('gh', '420'));
    for (const t of arg('times', '0.1,0.3,0.5,0.7').split(',').map(Number)) {
      const tag = swapArg ? `swap-${swapArg.replace(':', '')}` : flexArg ? `flex-${flexArg}` : 'idle';
      render(`garage-${tag}-t${t.toFixed(2)}.png`, (p) => drawGarage(p, w, gh, build, anims, t), gh);
    }
    return;
  }

  // `--round N` fights this week's league round N (or `--week W`) instead of a preset rival.
  const round = Number(arg('round', '0'));
  const left = PRESETS[Number(arg('left', '0'))];
  const o = round ? opponent(Number(arg('week', String(weekOf(Date.now())))), round) : null;
  const right = o ? { name: o.name, build: o.build } : PRESETS[Number(arg('right', '1'))];
  const seed = o ? o.seed : Number(arg('seed', '7'));
  const boost = [0, o ? o.plating : 0] as const;
  const builds = [left.build, right.build] as const;
  const result = simulate(left.build, right.build, seed, { record: true, boost });
  const tl = buildTimeline(builds, result, boost);
  console.log(`${left.name} vs ${right.name}: ${result.reason}, winner ${result.winner === null ? 'draw' : [left.name, right.name][result.winner]}, ${tl.duration.toFixed(1)}s`);

  const view = makeView(w, h);
  const times = arg('times', `-0.5,2,${(tl.duration * 0.5).toFixed(2)},${(tl.duration - 0.3).toFixed(2)},${(tl.duration + EPILOGUE - 0.2).toFixed(2)}`)
    .split(',').map(Number);

  for (const t of times) {
    render(`arena-${left.name}-${right.name}-t${t.toFixed(1)}.png`, (p) => drawFrame(p, view, tl, t, { names: [left.name, right.name] }));
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
