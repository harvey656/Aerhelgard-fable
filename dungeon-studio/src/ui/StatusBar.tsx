import { useEditor, useTopics } from './hooks';
import { uiStore } from './ui-store';
import { allElements } from '../core/elements';
import { Maximize, ZoomIn, ZoomOut } from './icons';

export function DocTab() {
  const ed = useEditor();
  useTopics(ed, 'meta', 'doc');
  const d = ed.doc;
  return (
    <div class="doctab">
      <button class="doc-title" onClick={() => uiStore.open('settings')} title="Map settings">
        <span class="mono">{d.title}</span>{ed.dirty && <span class="dirty" title="Unsaved changes">●</span>}
        <span class="dim">({d.cols}×{d.rows} @ {d.gridSize}px)</span>
      </button>
    </div>
  );
}

export function StatusBar() {
  const ed = useEditor();
  useTopics(ed, 'cursor', 'view', 'doc', 'meta', 'selection');
  const { x, y } = ed.cursor, g = ed.doc.gridSize;
  return (
    <footer class="statusbar">
      <span>Zoom <b class="mono">{Math.round(ed.view.zoom * 100)}%</b></span>
      <button class="icon-btn" title="Zoom out (−)" aria-label="Zoom out" onClick={() => ed.zoomAt(ed.viewport.w / 2, ed.viewport.h / 2, 0.8)}><ZoomOut size={13} /></button>
      <button class="icon-btn" title="Zoom in (+)" aria-label="Zoom in" onClick={() => ed.zoomAt(ed.viewport.w / 2, ed.viewport.h / 2, 1.25)}><ZoomIn size={13} /></button>
      <button class="icon-btn" title="Fit map on screen (0)" aria-label="Fit map" onClick={() => ed.fitToScreen()}><Maximize size={13} /></button>
      <span class="sep" />
      <span class="mono" data-testid="coords">X {Math.round(x)}, Y {Math.round(y)} · Sq {Math.floor(x / g)}, {Math.floor(y / g)}</span>
      <span class="sep" />
      <span>Elements <b class="mono">{allElements(ed.doc).length}</b></span>
      {ed.selection.length > 0 && <span>· Selected <b class="mono">{ed.selection.length}</b></span>}
      <span class="grow" />
      <span>Layer: <b>{ed.activeLayer?.name ?? '—'}</b></span>
    </footer>
  );
}
