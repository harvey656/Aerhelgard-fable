import type { LightingQuality, MapDoc, MapElement } from '../core/types';
import type { AssetLibrary } from '../assets/library';
import { collectScene, sortedByHeight } from '../core/elements';
import { hexToRgba } from '../core/geometry';
import { drawElement, drawTopFx, drawTopLabels, layerNeedsSurface, setLabelMode, setWallCuts } from './elements';
import { collectCuts } from '../core/portals';
import { renderLighting } from './lighting';
import { blitSurface, getSurface, scaleOf } from './surface';

export interface SceneOptions {
  showGrid: boolean;
  showLighting: boolean;
  /** Draw the board drop shadow (interactive viewport only). */
  backdrop: boolean;
  /** Live viewport (cache + cull) vs. export (exact scale, everything drawn). Defaults to `backdrop`. */
  live?: boolean;
  /** Overrides the document's lighting quality (exports can render at ultra). */
  lightingQuality?: LightingQuality;
  /** Which labels to draw: everything (editor), only player-facing ones, or none (exports). */
  labels?: 'all' | 'public' | 'none';
  /** Layers of another level drawn faintly underneath (live view only). */
  underlay?: MapDoc['layers'] | null;
  /** A not-yet-committed element shown while drawing. */
  preview?: { layerId: string; el: MapElement } | null;
}

export function drawGrid(ctx: CanvasRenderingContext2D, doc: MapDoc) {
  const w = doc.cols * doc.gridSize, h = doc.rows * doc.gridSize;
  ctx.save();
  ctx.strokeStyle = hexToRgba(doc.gridColor, doc.gridOpacity);
  ctx.lineWidth = Math.max(1, 1 / scaleOf(ctx));
  ctx.beginPath();
  for (let x = 0; x <= w; x += doc.gridSize) { ctx.moveTo(x, 0); ctx.lineTo(x, h); }
  for (let y = 0; y <= h; y += doc.gridSize) { ctx.moveTo(0, y); ctx.lineTo(w, y); }
  ctx.stroke();
  ctx.restore();
}

/**
 * Paints the whole map. The caller sets the transform (camera for the viewport, export scale for PNGs),
 * so the same code produces the live view and the exported image.
 */
export function renderScene(ctx: CanvasRenderingContext2D, doc: MapDoc, assets: AssetLibrary, opts: SceneOptions): void {
  const mapW = doc.cols * doc.gridSize, mapH = doc.rows * doc.gridSize;
  setWallCuts(collectCuts(doc));
  setLabelMode(opts.labels ?? 'all');
  ctx.save();

  if (opts.backdrop) {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.75)';
    ctx.shadowBlur = 28 * scaleOf(ctx);
    ctx.shadowOffsetY = 8 * scaleOf(ctx);
    ctx.fillStyle = '#111215';
    ctx.fillRect(0, 0, mapW, mapH);
    ctx.restore();
  } else {
    ctx.fillStyle = '#111215';
    ctx.fillRect(0, 0, mapW, mapH);
  }

  ctx.save();
  ctx.beginPath(); ctx.rect(0, 0, mapW, mapH); ctx.clip();

  if (opts.underlay?.length) {
    setWallCuts(collectCuts({ layers: opts.underlay } as MapDoc));
    ctx.save();
    ctx.globalAlpha = 0.3;
    for (let l = opts.underlay.length - 1; l >= 0; l--) {
      if (!opts.underlay[l].visible) continue;
      for (const el of sortedByHeight(opts.underlay[l].elements)) drawElement(ctx, el, assets);
    }
    ctx.restore();
    setWallCuts(collectCuts(doc));
  }

  for (let l = doc.layers.length - 1; l >= 0; l--) {
    const layer = doc.layers[l];
    if (!layer.visible) continue;
    const grouped = layerNeedsSurface(layer);
    const surf = grouped ? getSurface('layer', ctx) : null;
    const target = surf ? surf.ctx : ctx;
    if (!grouped) { ctx.save(); }
    for (const el of sortedByHeight(layer.elements)) drawElement(target, el, assets);
    if (opts.preview && opts.preview.layerId === layer.id) drawElement(target, opts.preview.el, assets);
    if (surf) blitSurface(ctx, surf, layer.opacity / 100, layer.blendMode);
    else ctx.restore();
  }

  if (opts.showLighting) {
    const { occluders, lights } = collectScene(doc, assets);
    renderLighting(ctx, doc, assets, lights, occluders, opts.live ?? opts.backdrop, opts.lightingQuality);
  }
  drawTopFx(ctx, doc, assets);
  if (opts.showGrid) drawGrid(ctx, doc);
  if ((opts.labels ?? 'all') !== 'none') drawTopLabels(ctx, doc);

  ctx.restore();
  ctx.restore();
}
