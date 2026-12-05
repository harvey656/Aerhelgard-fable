import { useEffect, useRef, useState } from 'preact/hooks';
import { useEditor } from './hooks';
import { ViewportController } from './viewport';
import { collectDropped } from '../assets/importing';
import { uiStore } from './ui-store';
import { importEntries } from './importer';

declare global { interface Window { __viewport?: ViewportController } }

export function Viewport() {
  const ed = useEditor();
  const host = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const [dragging, setDragging] = useState(false);

  useEffect(() => {
    const vc = new ViewportController(ed, canvas.current!, host.current!);
    window.__viewport = vc; // exposed for automated tests/screenshots
    return () => vc.destroy();
  }, [ed]);

  const onDrop = async (e: DragEvent) => {
    e.preventDefault();
    setDragging(false);
    if (!e.dataTransfer) return;
    const entries = await collectDropped(e.dataTransfer);
    if (entries.length) await importEntries(ed, entries, { ...uiStore.importSettings, category: ed.tool === 'wall' || ed.tool === 'wallbox' ? 'walls' : ed.tool === 'stamp' ? 'objects' : uiStore.importSettings.category });
  };

  return (
    <div
      class={`viewport checkerboard ${dragging ? 'dragging' : ''}`} ref={host}
      onDragOver={(e) => { if (e.dataTransfer?.types.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={() => setDragging(false)} onDrop={onDrop}
    >
      <canvas ref={canvas} data-testid="battlemap" />
      {dragging && <div class="drop-hint">Drop images or folders to import them into the asset library</div>}
    </div>
  );
}
