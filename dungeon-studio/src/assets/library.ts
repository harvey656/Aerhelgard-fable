import type { AssetCategory, EmitterEl } from '../core/types';
import { fxParamsOf } from '../core/fx';
import type { AssetLookup, AssetMeta } from '../core/elements';
import { uid } from '../core/ids';
import type { Asset, SerializedAsset } from './asset';
import { CUSTOM_FX } from '../core/fx';
import { buildDefaultAssets } from './builtin';
import { loadImage, readAsDataURL, traceAlphaContour, type ImportEntry, detectCategory, prettify } from './importing';

export interface ImportOptions {
  category: AssetCategory;
  folder: string;          // override of the target folder ('' = derive from paths)
  autoDetect: boolean;     // sniff category from folder names
  blocksLight: boolean;
  tileSquares: number;     // tiles/walls: squares covered by one texture repeat
  gridSize: number;
  name?: string;           // single-file rename
}

/** Registry of built-in and imported assets. Also the AssetLookup the core engine reads. */
export class AssetLibrary implements AssetLookup {
  private byId = new Map<string, Asset>();
  private patterns = new Map<string, CanvasPattern>();
  private scratch: CanvasRenderingContext2D | null = null;
  /** Folders created by the user before anything was imported into them. */
  emptyFolders: { category: AssetCategory; path: string }[] = [];
  /** Bumped whenever contents change so caches (terrain strokes, UI) can invalidate. */
  version = 0;
  private listeners = new Set<() => void>();

  constructor() {
    for (const a of buildDefaultAssets()) this.byId.set(a.id, a);
  }

  subscribe(fn: () => void): () => void { this.listeners.add(fn); return () => this.listeners.delete(fn); }
  private changed() { this.version++; this.listeners.forEach((l) => l()); }

  get(id: string): Asset | undefined { return this.byId.get(id); }
  meta(id: string): AssetMeta | undefined { return this.byId.get(id); }
  all(): Asset[] { return [...this.byId.values()]; }
  list(category: AssetCategory): Asset[] { return this.all().filter((a) => a.category === category); }
  custom(): Asset[] { return this.all().filter((a) => !a.builtin); }

  /** Repeating pattern for tiles/walls, scaled so one repeat covers `tileSize` world px. */
  pattern(id: string | undefined): CanvasPattern | null {
    if (!id) return null;
    const hit = this.patterns.get(id);
    if (hit) return hit;
    const a = this.byId.get(id);
    if (!a) return null;
    this.scratch ??= document.createElement('canvas').getContext('2d')!;
    const p = this.scratch.createPattern(a.image, 'repeat');
    if (!p) return null;
    const iw = (a.image as HTMLImageElement).naturalWidth || a.image.width;
    if (a.tileSize && iw && a.tileSize !== iw) p.setTransform(new DOMMatrix().scale(a.tileSize / iw));
    this.patterns.set(id, p);
    return p;
  }

  add(asset: Asset): void {
    this.byId.set(asset.id, asset);
    this.patterns.delete(asset.id);
    this.changed();
  }

  /** Stores a placed emitter's recipe as a reusable FX asset (same sprite, current settings). */
  savePreset(el: EmitterEl, name: string): Asset | null {
    const sprite = this.byId.get(el.assetId);
    if (!sprite) return null;
    let src = sprite.src;
    if (!src) {
      const img = sprite.image as HTMLCanvasElement & HTMLImageElement;
      const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      c.getContext('2d')!.drawImage(sprite.image, 0, 0);
      src = c.toDataURL('image/png');
    }
    const t = document.createElement('canvas'); t.width = t.height = 64;
    const g = t.getContext('2d')!;
    g.fillStyle = '#16181d'; g.fillRect(0, 0, 64, 64);
    g.drawImage(sprite.image, 4, 4, 56, 56);
    if (el.tint) { g.globalCompositeOperation = 'source-atop'; g.globalAlpha = 0.6; g.fillStyle = el.colorA; g.fillRect(0, 0, 64, 64); }
    const asset: Asset = {
      id: uid('custom'), name: name.trim() || 'My Effect', category: 'fx', folder: 'My Effects', builtin: false,
      image: sprite.image, src, thumbUrl: t.toDataURL(), fx: fxParamsOf(el),
    };
    this.add(asset);
    return asset;
  }

  remove(id: string): void {
    const a = this.byId.get(id);
    if (!a || a.builtin) return;
    this.byId.delete(id);
    this.patterns.delete(id);
    this.changed();
  }

  addFolder(category: AssetCategory, path: string): void {
    if (!this.emptyFolders.some((f) => f.category === category && f.path === path)) this.emptyFolders.push({ category, path });
    this.changed();
  }

  removeFolder(category: AssetCategory, path: string): number {
    let n = 0;
    for (const a of this.custom()) {
      if (a.category === category && (a.folder === path || a.folder.startsWith(path + '/'))) { this.byId.delete(a.id); this.patterns.delete(a.id); n++; }
    }
    this.emptyFolders = this.emptyFolders.filter((f) => !(f.category === category && (f.path === path || f.path.startsWith(path + '/'))));
    this.changed();
    return n;
  }

  /** Imports image files; failures are collected instead of aborting the batch. */
  async importEntries(entries: ImportEntry[], opts: ImportOptions): Promise<{ added: Asset[]; failed: string[] }> {
    const added: Asset[] = [];
    const failed: string[] = [];
    for (const { file, path } of entries) {
      try {
        const detected = detectCategory(path.length ? path : [], opts.category, opts.autoDetect && path.length > 0);
        const category = detected.category;
        let folder = opts.folder.trim();
        if (!folder) folder = detected.segments.map(prettify).filter(Boolean).join('/') || 'Imported Art';
        else if (detected.segments.length > 1) folder = [folder, ...detected.segments.slice(1).map(prettify)].join('/');
        const src = await readAsDataURL(file);
        const img = await loadImage(src);
        const nw = img.naturalWidth || 140, nh = img.naturalHeight || 140;
        const base = file.name.replace(/\.[^/.]+$/, '');
        const asset: Asset = {
          id: uid('custom'), name: opts.name?.trim() || prettify(base) || 'Asset', category, folder, builtin: false,
          image: img, src, thumbUrl: src,
        };
        if (category === 'tiles' || category === 'walls') {
          asset.tileSize = Math.max(16, Math.round(opts.tileSquares * opts.gridSize));
          asset.defaultHeight = category === 'walls' ? 10 : 0;
        } else if (category === 'objects') {
          const k = Math.min(1, (opts.gridSize * 4) / Math.max(nw, nh));
          asset.w = Math.max(8, Math.round(nw * k)); asset.h = Math.max(8, Math.round(nh * k));
          asset.defaultHeight = 5;
          asset.blocksLight = opts.blocksLight;
          asset.contour = traceAlphaContour(img);
          asset.shadowShape = asset.contour ? 'custom' : 'rect';
        } else if (category === 'fx') {
          asset.fx = { ...CUSTOM_FX };
        } else if (category === 'portals') { // door art: one grid square wide, keeps its proportions
          asset.w = opts.gridSize; asset.h = Math.max(6, Math.round((opts.gridSize * nh) / nw));
        } else if (category === 'stairs') {
          asset.w = opts.gridSize * 2; asset.h = Math.max(8, Math.round((opts.gridSize * 2 * nh) / nw));
        } else {
          asset.color = '#ffaa44'; asset.radius = 280;
        }
        this.byId.set(asset.id, asset);
        added.push(asset);
      } catch (err) {
        failed.push(`${file.name}${err instanceof Error ? ` (${err.message})` : ''}`);
      }
    }
    if (added.length) this.changed();
    return { added, failed };
  }

  // ---- persistence (assets travel inside the project file)
  serializeCustom(): SerializedAsset[] {
    return this.custom().filter((a) => a.src).map((a) => ({
      id: a.id, name: a.name, category: a.category, folder: a.folder, src: a.src!,
      w: a.w, h: a.h, defaultHeight: a.defaultHeight, blocksLight: a.blocksLight, shadowShape: a.shadowShape,
      contour: a.contour, isDoor: a.isDoor, tileSize: a.tileSize, color: a.color, radius: a.radius, lightSize: a.lightSize, fx: a.fx,
    }));
  }

  /** Replaces all imported assets with those from a project. Corrupt entries are skipped. */
  async loadSerialized(list: SerializedAsset[] | undefined, folders?: { category: AssetCategory; path: string }[]): Promise<string[]> {
    for (const a of this.custom()) { this.byId.delete(a.id); this.patterns.delete(a.id); }
    this.emptyFolders = (folders ?? []).filter((f) => f && typeof f.path === 'string');
    const failed: string[] = [];
    for (const s of list ?? []) {
      try {
        if (typeof s.src !== 'string' || !s.src.startsWith('data:image/')) throw new Error('bad source');
        const img = await loadImage(s.src);
        this.byId.set(s.id, { ...s, builtin: false, image: img, thumbUrl: s.src });
      } catch { failed.push(s.name || s.id); }
    }
    this.changed();
    return failed;
  }
}
