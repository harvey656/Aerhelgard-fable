import type { LightEl, MapDoc } from '../core/types';
import type { AssetLibrary } from '../assets/library';
import type { Occluder } from '../core/elements';
import { clipRay, hexToRgba, pointInPolygon, pointToSegmentDist } from '../core/geometry';
import { drawStamps, drawWallCaps } from './elements';
import { blitSurface, getSurface, scaleOf } from './surface';

/**
 * Per-light shadow bitmaps are cached while the view only pans/zooms; they are rebuilt when the light,
 * the occluders or the (bucketed) scale change. Exports bypass the cache and render at the exact scale.
 */
const lightCache = new Map<string, { key: string; canvas: HTMLCanvasElement }>();
const MAX_CACHE_PIXELS = 48_000_000;
let cachePixels = 0;

function hashOccluders(occ: Occluder[]): number {
  let h = 2166136261;
  for (const o of occ) {
    h = Math.imul(h ^ Math.round(o.x1 * 8), 16777619); h = Math.imul(h ^ Math.round(o.y1 * 8), 16777619);
    h = Math.imul(h ^ Math.round(o.x2 * 8), 16777619); h = Math.imul(h ^ Math.round(o.y2 * 8), 16777619);
    h = Math.imul(h ^ Math.round(o.height * 8), 16777619);
  }
  return h >>> 0;
}

/** World-space rectangle currently visible through the context's transform. */
function visibleRect(ctx: CanvasRenderingContext2D) {
  const inv = ctx.getTransform().invertSelf();
  const a = inv.transformPoint({ x: 0, y: 0 }), b = inv.transformPoint({ x: ctx.canvas.width, y: ctx.canvas.height });
  return { x0: Math.min(a.x, b.x), y0: Math.min(a.y, b.y), x1: Math.max(a.x, b.x), y1: Math.max(a.y, b.y) };
}

/** Sun pass: height-scaled directional shadows, clipped by walls, then a colour wash. */
function renderSun(ctx: CanvasRenderingContext2D, doc: MapDoc, assets: AssetLibrary, occluders: Occluder[], mapW: number, mapH: number) {
  const sun = doc.sunlight;
  const rad = (sun.angle * Math.PI) / 180;
  const baseX = Math.cos(rad) * sun.shadowLength, baseY = Math.sin(rad) * sun.shadowLength;
  const walls = occluders.filter((o) => !o.isStamp).map((o) => ({ ...o }));

  const surf = getSurface('sun', ctx);
  const s = surf.ctx;
  s.fillStyle = '#080a12';
  s.beginPath();
  for (const seg of occluders) {
    const f = Math.max(0.15, seg.height / 10);
    const dx = baseX * f, dy = baseY * f;
    const e1 = seg.isStamp ? clipRay(seg.x1, seg.y1, seg.x1 + dx, seg.y1 + dy, walls, seg.owner) : { x: seg.x1 + dx, y: seg.y1 + dy };
    const e2 = seg.isStamp ? clipRay(seg.x2, seg.y2, seg.x2 + dx, seg.y2 + dy, walls, seg.owner) : { x: seg.x2 + dx, y: seg.y2 + dy };
    s.moveTo(seg.x1, seg.y1); s.lineTo(seg.x2, seg.y2); s.lineTo(e2.x, e2.y); s.lineTo(e1.x, e1.y); s.closePath();
  }
  s.fill();
  blitSurface(ctx, surf, Math.min(1, 0.8 * sun.intensity));

  drawStamps(ctx, doc, assets);
  drawWallCaps(ctx, doc, assets);

  ctx.save();
  ctx.globalCompositeOperation = 'overlay';
  ctx.fillStyle = hexToRgba(sun.color, 0.26);
  ctx.fillRect(0, 0, mapW, mapH);
  ctx.restore();
}

function buildLightBitmap(light: LightEl, occluders: Occluder[], px: number, canvas: HTMLCanvasElement) {
  const r = light.radius || 280;
  const z = light.height ?? 7;
  if (canvas.width !== px || canvas.height !== px) { canvas.width = px; canvas.height = px; }
  const l = canvas.getContext('2d')!;
  const k = px / (2 * r);
  l.setTransform(1, 0, 0, 1, 0, 0);
  l.globalCompositeOperation = 'source-over';
  l.clearRect(0, 0, px, px);
  l.setTransform(k, 0, 0, k, -(light.x - r) * k, -(light.y - r) * k); // draw in world coords

  const color = light.color || '#ff9838';
  const g = l.createRadialGradient(light.x, light.y, 4, light.x, light.y, r);
  g.addColorStop(0, '#ffffff');
  g.addColorStop(0.2, color);
  g.addColorStop(0.65, hexToRgba(color, 0.35));
  g.addColorStop(1, 'rgba(0,0,0,0)');
  l.fillStyle = g;
  l.fillRect(light.x - r, light.y - r, r * 2, r * 2);

  l.globalCompositeOperation = 'destination-out';
  l.fillStyle = '#000';
  const far = r * 25;
  for (const seg of occluders) {
    // A light sitting inside an object (torch on a brazier) must not be shadowed by it.
    if (seg.poly && pointInPolygon(light.x, light.y, seg.poly)) continue;
    const d = pointToSegmentDist(light.x, light.y, seg.x1, seg.y1, seg.x2, seg.y2);
    if (d > r) continue;
    let proj = far;
    // Objects shorter than the light cast finite shadows; taller ones cast to infinity.
    if (seg.height < z) proj = Math.max(18, Math.min(far, d * (seg.height / Math.max(0.5, z - seg.height)) * 1.35));
    const a1 = Math.hypot(seg.x1 - light.x, seg.y1 - light.y) || 1;
    const a2 = Math.hypot(seg.x2 - light.x, seg.y2 - light.y) || 1;
    const d1x = (seg.x1 - light.x) / a1, d1y = (seg.y1 - light.y) / a1;
    const d2x = (seg.x2 - light.x) / a2, d2y = (seg.y2 - light.y) / a2;
    let mx = d1x + d2x, my = d1y + d2y;
    const ml = Math.hypot(mx, my);
    if (ml < 1e-6) { mx = -d1y; my = d1x; } else { mx /= ml; my /= ml; }
    l.beginPath();
    l.moveTo(seg.x1, seg.y1);
    l.lineTo(seg.x2, seg.y2);
    l.lineTo(seg.x2 + d2x * proj, seg.y2 + d2y * proj);
    l.lineTo((seg.x1 + seg.x2) / 2 + mx * proj * 1.15, (seg.y1 + seg.y2) / 2 + my * proj * 1.15);
    l.lineTo(seg.x1 + d1x * proj, seg.y1 + d1y * proj);
    l.closePath();
    l.fill();
  }
}

let scratch: HTMLCanvasElement | null = null;

function renderPointLight(ctx: CanvasRenderingContext2D, light: LightEl, occluders: Occluder[], occHash: number, live: boolean) {
  const r = light.radius || 280;
  let devScale = Math.min(scaleOf(ctx), 2048 / (2 * r));
  let canvas: HTMLCanvasElement;

  if (live) {
    // Bucket the scale in steps of sqrt(2) so wheel-zooming doesn't invalidate the cache on every tick.
    devScale = Math.min(2 ** (Math.ceil(Math.log2(devScale) * 2) / 2), 2048 / (2 * r));
    const px = Math.max(2, Math.ceil(2 * r * devScale));
    const key = `${light.x}|${light.y}|${r}|${light.color}|${light.height}|${px}|${occHash}`;
    let entry = lightCache.get(light.id);
    if (!entry || entry.key !== key) {
      if (entry) cachePixels -= entry.canvas.width * entry.canvas.height;
      const c = entry?.canvas ?? document.createElement('canvas');
      buildLightBitmap(light, occluders, px, c);
      entry = { key, canvas: c };
      cachePixels += px * px;
    } else lightCache.delete(light.id); // refresh LRU position
    lightCache.set(light.id, entry);
    while (cachePixels > MAX_CACHE_PIXELS && lightCache.size > 1) {
      const [oldId, old] = lightCache.entries().next().value!;
      if (oldId === light.id) break;
      cachePixels -= old.canvas.width * old.canvas.height;
      lightCache.delete(oldId);
    }
    canvas = entry.canvas;
  } else {
    scratch ??= document.createElement('canvas');
    buildLightBitmap(light, occluders, Math.max(2, Math.ceil(2 * r * devScale)), scratch);
    canvas = scratch;
  }

  ctx.save();
  ctx.globalCompositeOperation = 'screen';
  let remaining = ((light.opacity ?? 100) / 100) * (light.intensity ?? 1);
  while (remaining > 0.001) {
    ctx.globalAlpha = Math.min(1, remaining);
    ctx.drawImage(canvas, light.x - r, light.y - r, 2 * r, 2 * r);
    remaining -= 1;
  }
  ctx.restore();
}

export function renderLighting(ctx: CanvasRenderingContext2D, doc: MapDoc, assets: AssetLibrary, lights: LightEl[], occluders: Occluder[], live = true) {
  const mapW = doc.cols * doc.gridSize, mapH = doc.rows * doc.gridSize;
  if (doc.sunlight.enabled) renderSun(ctx, doc, assets, occluders, mapW, mapH);
  if (doc.ambientDarkness > 0) {
    ctx.save();
    ctx.fillStyle = hexToRgba(doc.ambientColor, doc.ambientDarkness);
    ctx.fillRect(0, 0, mapW, mapH);
    ctx.restore();
  }
  const view = live ? visibleRect(ctx) : null;
  const occHash = live ? hashOccluders(occluders) : 0;
  for (const light of lights) {
    const r = light.radius || 280;
    // Skip lights whose glow can't reach the screen (large maps zoomed in).
    if (view && (light.x + r < view.x0 || light.x - r > view.x1 || light.y + r < view.y0 || light.y - r > view.y1)) continue;
    renderPointLight(ctx, light, occluders, occHash, live);
  }
  if (lights.length > 0) drawWallCaps(ctx, doc, assets);
}
