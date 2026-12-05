import type { Editor } from '../core/editor';
import type { ImportEntry } from '../assets/importing';
import type { ImportSettings } from './ui-store';

/** Shared by the import dialog, the asset panel and drag-and-drop. */
export async function importEntries(ed: Editor, entries: ImportEntry[], s: ImportSettings): Promise<number> {
  ed.toast(`Importing ${entries.length} image${entries.length > 1 ? 's' : ''}…`);
  const { added, failed } = await ed.assets.importEntries(entries, {
    category: s.category, folder: s.folder, autoDetect: s.autoDetect, blocksLight: s.blocksLight,
    tileSquares: s.tileSquares, gridSize: ed.doc.gridSize, name: entries.length === 1 ? s.name : undefined,
  });
  if (added.length) {
    ed.dirty = true;
    const last = added[added.length - 1];
    ed.chooseAsset(last);
    ed.emit('meta');
  }
  ed.toast(failed.length ? `Imported ${added.length}; ${failed.length} failed (${failed[0]})` : `Imported ${added.length} asset${added.length === 1 ? '' : 's'}`);
  return added.length;
}
