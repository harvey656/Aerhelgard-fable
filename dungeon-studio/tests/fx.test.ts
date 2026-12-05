import { describe, expect, it } from 'vitest';
import { emitterParticles, fxParamsOf, FX_PRESETS } from '../src/core/fx';
import { makeEmitter, hitTest, collectScene, elementBounds } from '../src/core/elements';
import { createDoc, normalizeDoc } from '../src/core/doc';
import type { EmitterEl } from '../src/core/types';

const fire = FX_PRESETS[0].params;

describe('effects', () => {
  it('particle plumes are deterministic per seed', () => {
    const a = makeEmitter({ x: 0, y: 0, assetId: 'fx_fire', ...fire, seed: 7 });
    const b = makeEmitter({ x: 0, y: 0, assetId: 'fx_fire', ...fire, seed: 7 });
    const c = makeEmitter({ x: 0, y: 0, assetId: 'fx_fire', ...fire, seed: 8 });
    expect(emitterParticles(a)).toEqual(emitterParticles(b));
    expect(emitterParticles(a)).not.toEqual(emitterParticles(c));
    expect(emitterParticles(a)).toHaveLength(fire.count);
  });

  it('drifts in the chosen direction', () => {
    const up = makeEmitter({ x: 0, y: 0, assetId: 's', ...fire, angle: -90, seed: 1, turbulence: 0 });
    const ps = emitterParticles(up);
    const oldest = ps[0], youngest = ps[ps.length - 1];
    expect(oldest.y).toBeLessThan(youngest.y); // older particles are further up the map
  });

  it('dust with no drift stays inside its area', () => {
    const d = FX_PRESETS.find((p) => p.id === 'fx_dust')!.params;
    const el = makeEmitter({ x: 100, y: 100, assetId: 's', ...d, turbulence: 0, seed: 3 });
    for (const p of emitterParticles(el)) expect(Math.hypot(p.x - 100, p.y - 100)).toBeLessThanOrEqual(d.radius + 0.01);
  });

  it('survives normalisation, is hit-testable and contributes a light when it has one', () => {
    const d = createDoc();
    const el = makeEmitter({ x: 50, y: 60, assetId: 'fx_fire', ...fire, seed: 5 });
    d.layers[0].elements.push(el);
    const back = normalizeDoc(JSON.parse(JSON.stringify(d)));
    const e2 = back.layers[0].elements.find((e) => e.type === 'emitter') as EmitterEl;
    expect(e2.seed).toBe(5);
    expect(e2.count).toBe(fire.count);
    expect(hitTest(e2, 52, 62)).toBe(true);
    expect(elementBounds(e2, { get: () => undefined }).w).toBeGreaterThan(20);
    const { lights } = collectScene(back, { get: () => undefined });
    expect(lights.some((l) => l.radius === fire.lightRadius)).toBe(true);
  });

  it('extracts just the recipe from an emitter', () => {
    const el = makeEmitter({ x: 5, y: 5, assetId: 'fx_fire', ...fire, count: 12, seed: 9 });
    const p = fxParamsOf(el) as unknown as Record<string, unknown>;
    expect(p.count).toBe(12);
    expect('seed' in p || 'x' in p || 'id' in p).toBe(false);
  });
});
