import {
  BlendMode, FilterMode, matchFont, MipmapMode, PaintStyle, Skia, StrokeCap,
  type SkCanvas, type SkColor, type SkFont, type SkImage, type SkPicture,
} from '@shopify/react-native-skia';

import { drawFrame, type FrameInfo, type View } from './arena';
import type { Align, Painter, SpriteOpts } from './painter';
import { paintKey } from './spriteKeys';
import { spriteImage } from './spriteStore';
import type { Timeline } from './timeline';

const colors = new Map<string, SkColor>();
const color = (c: string) => {
  let v = colors.get(c);
  if (!v) {
    v = Skia.Color(c);
    colors.set(c, v);
  }
  return v;
};

const fonts = new Map<number, SkFont>();
const font = (size: number) => {
  const key = Math.round(size * 2) / 2;
  let f = fonts.get(key);
  if (!f) {
    f = matchFont({ fontFamily: 'Helvetica', fontSize: key, fontWeight: 'bold' });
    fonts.set(key, f);
  }
  return f;
};

/** Skia implementation of the shared Painter. A picture records paint by value, so one paint is reused. */
export class SkiaPainter implements Painter {
  private paint = Skia.Paint();
  private imgPaint = Skia.Paint();
  constructor(private c: SkCanvas) {
    this.paint.setAntiAlias(true);
  }
  private fill(c: string, alpha: number) {
    this.paint.setStyle(PaintStyle.Fill);
    this.paint.setColor(color(c));
    this.paint.setAlphaf(alpha);
    return this.paint;
  }
  save() { this.c.save(); }
  restore() { this.c.restore(); }
  translate(x: number, y: number) { this.c.translate(x, y); }
  scale(sx: number, sy: number) { this.c.scale(sx, sy); }
  rotate(d: number, cx: number, cy: number) { this.c.rotate(d, cx, cy); }
  rect(x: number, y: number, w: number, h: number, c: string, alpha = 1) {
    if (alpha > 0) this.c.drawRect(Skia.XYWHRect(x, y, w, h), this.fill(c, alpha));
  }
  roundRect(x: number, y: number, w: number, h: number, r: number, c: string, alpha = 1) {
    if (alpha > 0) this.c.drawRRect(Skia.RRectXY(Skia.XYWHRect(x, y, w, h), r, r), this.fill(c, alpha));
  }
  circle(cx: number, cy: number, r: number, c: string, alpha = 1) {
    if (alpha > 0 && r > 0) this.c.drawCircle(cx, cy, r, this.fill(c, alpha));
  }
  poly(points: readonly number[], c: string, alpha = 1) {
    if (alpha <= 0 || points.length < 6) return;
    const b = Skia.PathBuilder.Make();
    b.moveTo(points[0], points[1]);
    for (let i = 2; i < points.length; i += 2) b.lineTo(points[i], points[i + 1]);
    b.close();
    this.c.drawPath(b.detach(), this.fill(c, alpha));
  }
  line(x0: number, y0: number, x1: number, y1: number, width: number, c: string, alpha = 1) {
    if (alpha <= 0) return;
    const p = this.fill(c, alpha);
    p.setStyle(PaintStyle.Stroke);
    p.setStrokeWidth(width);
    p.setStrokeCap(StrokeCap.Round);
    this.c.drawLine(x0, y0, x1, y1, p);
  }
  text(text: string, x: number, y: number, size: number, c: string, align: Align = 'left', alpha = 1) {
    if (alpha <= 0) return;
    const f = font(size);
    const width = align === 'left' ? 0 : f.getTextWidth(text);
    const dx = align === 'center' ? -width / 2 : align === 'right' ? -width : 0;
    this.c.drawText(text, x + dx, y, this.fill(c, alpha), f);
  }
  spriteSize(key: string) {
    const img = spriteImage(key);
    return img ? { w: img.width(), h: img.height() } : null;
  }
  sprite(key: string, x: number, y: number, w: number, h: number, o: SpriteOpts = {}) {
    const img = spriteImage(key);
    if (!img) return;
    const mask = spriteImage(paintKey(key));
    const dst = Skia.XYWHRect(x, y, w, h);
    const p = this.imgPaint;
    const draw = (image: SkImage) =>
      this.c.drawImageRectOptions(image, Skia.XYWHRect(0, 0, image.width(), image.height()), dst, FilterMode.Linear, MipmapMode.Linear, p);
    const alpha = o.alpha ?? 1;
    p.setAlphaf(alpha);
    p.setColorFilter(null);
    draw(img);
    if (mask && o.tint) {
      p.setColorFilter(Skia.ColorFilter.MakeBlend(color(o.tint), BlendMode.Modulate));
      draw(mask);
    }
    if (o.overlay && o.overlayAlpha && o.overlayAlpha > 0) {
      p.setAlphaf(alpha * o.overlayAlpha);
      p.setColorFilter(Skia.ColorFilter.MakeBlend(color(o.overlay), BlendMode.SrcIn));
      draw(img);
      if (mask) draw(mask);
    }
  }
}

/** Record one arena frame as a picture in screen points. */
export function renderArenaFrame(view: View, tl: Timeline, t: number, info: FrameInfo): SkPicture {
  const rec = Skia.PictureRecorder();
  const canvas = rec.beginRecording(Skia.XYWHRect(0, 0, view.w, view.h));
  drawFrame(new SkiaPainter(canvas), view, tl, t, info);
  return rec.finishRecordingAsPicture();
}
