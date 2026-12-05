# Dungeon Studio Pro

A battlemap designer in the spirit of Dungeon Painter Studio: paint terrain, lay out rooms, walls and
props, light the scene with height-aware shadows, then export to PNG or Universal VTT.
Runs as a desktop app (Electron) or in any modern browser.

## Run

```bash
npm install
npm run dev          # web dev server
npm run build        # production web build -> dist/
npm run app          # build, then launch in Electron
npm run dist         # package installers with electron-builder -> release/
npm run typecheck && npm test
npm run test:e2e     # browser smoke test (Playwright)
```

## Features

- Stairs (S): click to place, drag to aim the run; up, down (drawn sunk below the floor with a shaded stairwell) and spiral, in stone or wood. A staircase can create its reversed partner on the adjacent level and jump to it.
- Effects (X): frozen particle plumes for fire, torch flame, embers, smoke, steam, dust motes, mist, magic motes and poison gas. Click to place, drag to aim and stretch the plume; handles set area and drift. Each has a seed ("Reroll pattern"), so the same map exports identically. Glowing effects draw above the lighting, and fire/magic can also light the room. Particle sprites are assets: import any image into the FX tab for your own effect, and save any tweaked effect from the inspector as a reusable preset.
- Custom art: the Doors and Stairs tabs take imported images that replace the drawn door/window/stairs (doors still swing, down stairs still get the sunken shading). Folders named FX, Doors or Stairs sort automatically on import.
- Importing packs (Ctrl+I): drop or choose images, folders or `.zip` archives. Pack layouts are detected automatically (or forced with Pack type): Dungeondraft pack folders (objects, walls, paths, portals, lights, scaled from 256 px/square), Foundry VTT modules/worlds (tokens fit one square), ProFantasy folders of exported PNG fills and symbols, plain folders (sorted by folder name) and Dungeon Studio packs. Sprite sheets slice by columns × rows, or by a companion TexturePacker-style `.json`. Proprietary formats (`.dungeondraft_pack`, ProFantasy `.fsc`/`.sym`/`.fcw`) can't be read; the import notes say what to export instead. File → Export Asset Pack saves all your imported art as a `.zip` that re-imports with every setting intact.
- Lighting: Fast (hard shadows) or Ray traced (soft shadows from sized light sources, Low–Ultra quality, glow and bounce). Lights multiply over the artwork rather than adding white, so lit areas keep their true colours. Light 'Source size' sets shadow softness.
- Levels: multiple floors per map, shown as tabs next to the map title. PgUp/PgDn switches, Shift-click + duplicates the current level, the level below shows faintly underneath, and export picks a level or all levels (one PNG or .dd2vtt per level, since Universal VTT has no multi-level concept).
- Layers and groups: visibility, lock, opacity, blend modes, drag-to-reorder.
- Tools: select/transform, rooms (box, ellipse, polygon), walls (line, chain, curve), doors and windows, terrain brush, stamps, lights, measure, eraser, pan.
- Labels: click to place and type in place (Enter finishes, double-click edits). Font, size, colour, outline, rotation; "above lighting" keeps them readable in the dark; "GM only" labels never export.
- Portals: doors, double doors, windows, archways, portcullis, secret doors and openings. They glue to walls, cut the wall away, and let light through (closed doors block it). Each has art styles (wood, iron-banded, iron, stone doors; glass, barred, shuttered windows). Exported to VTT as portals.
- Selection: move, 8-handle resize, rotate, polygon vertex editing, wall endpoints, marquee, multi-select, nudge.
- Lighting: dynamic point lights with wall and object shadows, sun, ambient colour. Shadow bitmaps are cached while panning and zooming.
- Assets: procedural built-in textures, stamps and light presets; import images (drag and drop, auto-categorised, alpha contour tracing for shadows).
- Undo/redo, copy/paste, duplicate, snap-to-grid (hold Ctrl/Cmd to bypass).
- Projects: `.dps` JSON (v2, assets embedded). Original-app files still load. Autosave with crash recovery.
- Export: PNG at any scale (size-guarded), Universal VTT (`.dd2vtt`) with walls, portals, lights and image.

## Architecture

- `src/core`: framework-free document model and `Editor` (pub/sub, history, selection, camera).
- `src/render`: Canvas 2D renderer (scene, terrain, lighting, overlay). Painted on demand, HiDPI aware.
- `src/tools`: pointer tools. `src/io`: project, export, UVTT, platform and autosave.
- `src/ui`: Preact components. `electron/`: sandboxed main process and preload.

## Improvements over the original single-file app

On-demand rendering instead of a permanent animation loop, a proper undo system with memory caps,
validated file loading, HiDPI, touch support, resize/rotate handles, cached lighting and terrain,
export size limits, safe file I/O in Electron, and automated tests.
