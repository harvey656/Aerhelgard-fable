import type { MapElement, ShadowShape } from '../../core/types';
import { useEditor, useTopics } from '../hooks';
import { Check, ColorField, NumField, Select, Slider } from '../controls';
import { findElement, typeLabel } from '../../core/elements';

const SHAPES: { value: ShadowShape; label: string }[] = [
  { value: 'auto', label: 'Auto (from asset)' }, { value: 'rect', label: 'Rotated Box' }, { value: 'circle', label: 'Circular / Pillar' }, { value: 'custom', label: 'Polygon / Alpha' },
];

function pos(el: MapElement) {
  switch (el.type) {
    case 'wall': return { x: el.x1, y: el.y1 };
    case 'polygon': case 'terrain': return { x: el.points[0].x, y: el.points[0].y };
    default: return { x: el.x, y: el.y };
  }
}
function setPos(el: MapElement, nx: number | null, ny: number | null) {
  const p = pos(el);
  const dx = nx === null ? 0 : nx - p.x, dy = ny === null ? 0 : ny - p.y;
  switch (el.type) {
    case 'wall': el.x1 += dx; el.x2 += dx; el.y1 += dy; el.y2 += dy; break;
    case 'polygon': case 'terrain': for (const pt of el.points) { pt.x += dx; pt.y += dy; } break;
    default: el.x += dx; el.y += dy;
  }
}

export function InspectorPanel() {
  const ed = useEditor();
  useTopics(ed, 'selection', 'doc', 'assets');
  const els = ed.selectedElements();
  const el = ed.primary;
  const many = els.length > 1;

  // `live` edits stream while dragging; `commit` ends the gesture with one undo step.
  const edit = (fn: (e: MapElement) => void, commit = true) => {
    ed.mutateSelected(fn);
    if (commit) ed.commit();
  };
  const layerOf = el ? findElement(ed.doc, el.id)?.layer : undefined;
  const asset = el && 'assetId' in el ? ed.assets.get(el.assetId) : null;

  return (
    <section class="panel inspector" aria-label="Properties inspector">
      <div class="panel-header">
        <span>Properties &amp; FX Inspector</span>
        <span class={`badge ${el ? 'on' : ''}`}>{many ? `${els.length} items` : el ? el.type.toUpperCase() : 'No selection'}</span>
      </div>
      {!el ? (
        <div class="empty pad">Select an element with the Move tool (V) to edit its transform, texture, elevation and shadows. Drag handles on the canvas to resize, rotate or reshape it.</div>
      ) : (
        <div class="form scroll">
          <div class="form-title">
            <b>{many ? 'Multiple elements' : typeLabel(el)}</b>
            {!many && <span class="dim">{asset?.name ?? ('color' in el ? el.color : '')}</span>}
          </div>

          {!many && (
            <div class="row">
              <NumField label="X" value={pos(el).x} onCommit={(v) => edit((e) => setPos(e, v, null))} width={70} />
              <NumField label="Y" value={pos(el).y} onCommit={(v) => edit((e) => setPos(e, null, v))} width={70} />
            </div>
          )}
          {!many && (el.type === 'box' || el.type === 'wallbox' || el.type === 'stamp') && (
            <div class="row">
              <NumField label="W" value={el.w} min={10} onCommit={(v) => edit((e) => { if ('w' in e) e.w = v; })} width={70} />
              <NumField label="H" value={el.h} min={10} onCommit={(v) => edit((e) => { if ('h' in e) e.h = v; })} width={70} />
            </div>
          )}
          {!many && el.type === 'stamp' && (
            <Slider label="Rotation" value={Math.round(el.rotation || 0)} min={0} max={359} format={(v) => `${v}°`}
              onLive={(v) => edit((e) => { if (e.type === 'stamp') e.rotation = v; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'stamp') e.rotation = v; })} />
          )}
          {!many && (el.type === 'wall' || el.type === 'wallbox') && (
            <Slider label="Thickness" value={el.thickness} min={4} max={60} format={(v) => `${v}px`}
              onLive={(v) => edit((e) => { if (e.type === 'wall' || e.type === 'wallbox') e.thickness = v; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'wall' || e.type === 'wallbox') e.thickness = v; })} />
          )}
          {(el.type === 'box' || el.type === 'polygon') && !many && (
            <>
              <Check checked={el.autoWall} onChange={(v) => edit((e) => { if (e.type === 'box' || e.type === 'polygon') { e.autoWall = v; if (v && e.height <= 0) e.height = 10; } })} label="Auto-wall around floor" />
              {el.autoWall && (
                <Slider label="Wall" value={el.wallThickness} min={4} max={60} format={(v) => `${v}px`}
                  onLive={(v) => edit((e) => { if (e.type === 'box' || e.type === 'polygon') e.wallThickness = v; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'box' || e.type === 'polygon') e.wallThickness = v; })} />
              )}
            </>
          )}
          {el.type === 'terrain' && !many && (
            <>
              <Slider label="Brush" value={el.brushSize} min={20} max={500} step={5} format={(v) => `${v}px`}
                onLive={(v) => edit((e) => { if (e.type === 'terrain') e.brushSize = v; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'terrain') e.brushSize = v; })} />
              <Slider label="Softness" value={Math.round(el.softness * 100)} min={0} max={100} format={(v) => `${v}%`}
                onLive={(v) => edit((e) => { if (e.type === 'terrain') e.softness = v / 100; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'terrain') e.softness = v / 100; })} />
            </>
          )}

          <Slider label="Opacity" value={Math.round(el.opacity)} min={0} max={100} format={(v) => `${v}%`}
            onLive={(v) => edit((e) => { e.opacity = v; }, false)} onCommit={(v) => edit((e) => { e.opacity = v; })} />
          <Slider label="Elevation" value={el.height} min={0} max={30} step={0.5} format={(v) => `${v} ft`}
            onLive={(v) => edit((e) => { e.height = v; }, false)} onCommit={(v) => edit((e) => { e.height = v; })} />
          <div class="note">Higher elements draw above lower ones and cast longer shadows.</div>

          {el.type === 'light' && !many && (
            <div class="group">
              <div class="group-title">Light</div>
              <ColorField label="Color" value={el.color} onLive={(v) => edit((e) => { if (e.type === 'light') e.color = v; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'light') e.color = v; })} />
              <Slider label="Radius" value={el.radius} min={40} max={1200} step={5} format={(v) => `${v}px`}
                onLive={(v) => edit((e) => { if (e.type === 'light') e.radius = v; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'light') e.radius = v; })} />
              <Slider label="Intensity" value={Math.round((el.intensity ?? 1) * 100)} min={0} max={200} format={(v) => `${v}%`}
                onLive={(v) => edit((e) => { if (e.type === 'light') e.intensity = v / 100; }, false)} onCommit={(v) => edit((e) => { if (e.type === 'light') e.intensity = v / 100; })} />
            </div>
          )}

          {el.type !== 'light' && (
            <div class="group">
              <div class="group-title">Shadows &amp; Occlusion</div>
              <Check checked={el.dropShadow} onChange={(v) => edit((e) => { e.dropShadow = v; })} label="Contact shadow" />
              <Check checked={el.blocksLight} onChange={(v) => edit((e) => { e.blocksLight = v; })} label="Casts light & sun shadows" />
              <Slider label="Shadow blur" value={el.shadowBlur} min={0} max={60} format={(v) => `${v}px`}
                onLive={(v) => edit((e) => { e.shadowBlur = v; }, false)} onCommit={(v) => edit((e) => { e.shadowBlur = v; })} />
              {!many && el.type === 'stamp' && (
                <Select label="Shape" value={el.shadowShape} options={SHAPES} onChange={(v) => edit((e) => { if (e.type === 'stamp') e.shadowShape = v; })} />
              )}
            </div>
          )}

          <div class="group">
            <div class="group-title">Arrange</div>
            <Select
              label="Layer" value={layerOf?.id ?? ''} width={170}
              options={ed.doc.layers.map((l) => ({ value: l.id, label: l.name }))}
              onChange={(id) => ed.moveSelectionToLayer(id)}
            />
            <div class="row">
              <button class="btn-mini" onClick={() => ed.duplicateSelection()}>Duplicate</button>
              <button class="btn-mini danger" onClick={() => ed.deleteSelection()}>Delete</button>
            </div>
          </div>
        </div>
      )}
    </section>
  );
}
