import type { Layer, MapDoc, MapElement } from '../core/types';
import type { AssetLibrary } from '../assets/library';
import { DEG } from '../core/geometry';
import { elevation, hasWallStroke, sortedByHeight } from '../core/elements';
import { drawTerrain } from './terrain';
import { scaleOf } from './surface';

const FALLBACK_FLOOR = '#3d4047';
const FALLBACK_WALL = '#222428';

function applyDropShadow(ctx: CanvasRenderingContext2D, el: MapElement) {
  const z = elevation(el);
  if (!el.dropShadow || z <= 0) return;
  // Canvas shadow parameters are in device pixels (they ignore the transform), so scale them.
  const k = Math.max(0.4, Math.min(3.5, z / 5)) * scaleOf(ctx);
  ctx.shadowColor = 'rgba(0, 0, 0, 0.75)';
  ctx.shadowBlur = (el.shadowBlur ?? 12) * k;
  ctx.shadowOffsetX = 2.5 * k;
  ctx.shadowOffsetY = 3.5 * k;
}

function strokeWall(ctx: CanvasRenderingContext2D, assets: AssetLibrary, assetId: string | undefined, width: number) {
  ctx.strokeStyle = assets.pattern(assetId) ?? FALLBACK_WALL;
  ctx.lineWidth = width;
}

function placeholder(ctx: CanvasRenderingContext2D, w: number, h: number) {
  ctx.fillStyle = 'rgba(255,0,255,0.18)';
  ctx.strokeStyle = '#ff4fd8';
  ctx.setLineDash([6, 4]);
  ctx.lineWidth = 2;
  ctx.fillRect(-w / 2, -h / 2, w, h);
  ctx.strokeRect(-w / 2, -h / 2, w, h);
}

export function drawElement(ctx: CanvasRenderingContext2D, el: MapElement, assets: AssetLibrary): void {
  if (el.hidden || el.type === 'light') return;
  ctx.save();
  ctx.globalAlpha *= (el.opacity ?? 100) / 100;
  applyDropShadow(ctx, el);

  switch (el.type) {
    case 'box': {
      ctx.fillStyle = assets.pattern(el.assetId) ?? FALLBACK_FLOOR;
      ctx.fillRect(el.x, el.y, el.w, el.h);
      if (el.autoWall && el.wallThickness > 0) {
        strokeWall(ctx, assets, el.wallAssetId || 'wall_stone', el.wallThickness);
        ctx.lineJoin = 'miter';
        ctx.strokeRect(el.x, el.y, el.w, el.h);
      }
      break;
    }
    case 'wallbox': {
      strokeWall(ctx, assets, el.assetId || 'wall_stone', el.thickness || 14);
      ctx.lineJoin = 'miter';
      ctx.strokeRect(el.x, el.y, el.w, el.h);
      break;
    }
    case 'polygon': {
      if (el.points.length < 3) break;
      ctx.beginPath();
      el.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath();
      ctx.fillStyle = assets.pattern(el.assetId) ?? FALLBACK_FLOOR;
      ctx.fill();
      if (el.autoWall && el.wallThickness > 0) {
        strokeWall(ctx, assets, el.wallAssetId || 'wall_stone', el.wallThickness);
        ctx.lineJoin = 'round';
        ctx.stroke();
      }
      break;
    }
    case 'terrain': drawTerrain(ctx, el, assets); break;
    case 'wall': {
      strokeWall(ctx, assets, el.assetId || 'wall_stone', el.thickness || 14);
      ctx.lineCap = 'square';
      ctx.beginPath(); ctx.moveTo(el.x1, el.y1); ctx.lineTo(el.x2, el.y2); ctx.stroke();
      break;
    }
    case 'stamp': {
      const a = assets.get(el.assetId);
      ctx.translate(el.x, el.y);
      ctx.rotate((el.rotation || 0) * DEG);
      if (a?.image) ctx.drawImage(a.image, -el.w / 2, -el.h / 2, el.w, el.h);
      else placeholder(ctx, el.w, el.h);
      break;
    }
  }
  ctx.restore();
}

/** Strokes only the wall part of an element (no floor fill). */
function strokeWallOf(ctx: CanvasRenderingContext2D, el: MapElement, assets: AssetLibrary) {
  ctx.save();
  switch (el.type) {
    case 'wall':
      strokeWall(ctx, assets, el.assetId || 'wall_stone', el.thickness || 14);
      ctx.lineCap = 'square';
      ctx.beginPath(); ctx.moveTo(el.x1, el.y1); ctx.lineTo(el.x2, el.y2); ctx.stroke();
      break;
    case 'wallbox':
      strokeWall(ctx, assets, el.assetId || 'wall_stone', el.thickness || 14);
      ctx.lineJoin = 'miter'; ctx.strokeRect(el.x, el.y, el.w, el.h);
      break;
    case 'box':
      strokeWall(ctx, assets, el.wallAssetId || 'wall_stone', el.wallThickness);
      ctx.lineJoin = 'miter'; ctx.strokeRect(el.x, el.y, el.w, el.h);
      break;
    case 'polygon':
      strokeWall(ctx, assets, el.wallAssetId || 'wall_stone', el.wallThickness);
      ctx.lineJoin = 'round';
      ctx.beginPath();
      el.points.forEach((p, i) => (i ? ctx.lineTo(p.x, p.y) : ctx.moveTo(p.x, p.y)));
      ctx.closePath(); ctx.stroke();
      break;
  }
  ctx.restore();
}

/** Walls are re-stroked over shadows and light so masonry tops stay crisp. */
export function drawWallCaps(ctx: CanvasRenderingContext2D, doc: MapDoc, assets: AssetLibrary): void {
  for (let l = doc.layers.length - 1; l >= 0; l--) {
    const layer = doc.layers[l];
    if (!layer.visible) continue;
    for (const el of layer.elements) {
      if (!el.hidden && el.blocksLight && hasWallStroke(el)) strokeWallOf(ctx, el, assets);
    }
  }
}

/** Used by the sun pass to put objects back on top of their own cast shadows. */
export function drawStamps(ctx: CanvasRenderingContext2D, doc: MapDoc, assets: AssetLibrary): void {
  for (let l = doc.layers.length - 1; l >= 0; l--) {
    const layer = doc.layers[l];
    if (!layer.visible) continue;
    for (const el of sortedByHeight(layer.elements)) {
      if (!el.hidden && el.type === 'stamp') drawElement(ctx, { ...el, dropShadow: false }, assets);
    }
  }
}

export function layerNeedsSurface(layer: Layer): boolean {
  return layer.opacity < 100 || layer.blendMode !== 'source-over';
}
