import type { PortalEl } from '../core/types';
import { DEG, hexToRgb } from '../core/geometry';
import { scaleOf } from './surface';

const shade = (hex: string, k: number) => {
  const { r, g, b } = hexToRgb(hex);
  const f = (v: number) => Math.max(0, Math.min(255, Math.round(k < 0 ? v * (1 + k) : v + (255 - v) * k)));
  return `rgb(${f(r)},${f(g)},${f(b)})`;
};

/** Draws a door/window/etc. in its own local frame (u along the wall, v across it). */
export function drawPortal(ctx: CanvasRenderingContext2D, el: PortalEl): void {
  const hw = el.w / 2, t = el.thickness, ht = t / 2;
  const jamb = Math.max(5, t * 0.5);
  const dir = el.flip ? -1 : 1;
  const edge = shade(el.color, -0.6);
  const lw = Math.max(1, t * 0.09);
  ctx.save();
  ctx.translate(el.x, el.y);
  ctx.rotate((el.rotation || 0) * DEG);
  ctx.lineJoin = 'round'; ctx.lineWidth = lw; ctx.strokeStyle = edge;

  const jambs = () => {
    ctx.fillStyle = '#6a6e78';
    for (const x of [-hw, hw - jamb]) { ctx.fillRect(x, -ht, jamb, t); ctx.strokeRect(x, -ht, jamb, t); }
  };
  const leaf = (x: number, y: number, w: number, h: number) => {
    ctx.save();
    ctx.shadowColor = 'rgba(0,0,0,0.55)'; ctx.shadowBlur = 4 * scaleOf(ctx); ctx.shadowOffsetY = 1.5 * scaleOf(ctx);
    ctx.fillStyle = el.color; ctx.fillRect(x, y, w, h);
    ctx.restore();
    ctx.strokeRect(x, y, w, h);
    // plank lines along the long side
    ctx.save(); ctx.strokeStyle = shade(el.color, -0.35); ctx.lineWidth = Math.max(0.6, lw * 0.5); ctx.beginPath();
    if (w >= h) for (let i = 1; i < 4; i++) { ctx.moveTo(x, y + (h * i) / 4); ctx.lineTo(x + w, y + (h * i) / 4); }
    else for (let i = 1; i < 4; i++) { ctx.moveTo(x + (w * i) / 4, y); ctx.lineTo(x + (w * i) / 4, y + h); }
    ctx.stroke(); ctx.restore();
  };
  const knob = (x: number, y: number) => { ctx.fillStyle = '#d9b44a'; ctx.beginPath(); ctx.arc(x, y, Math.max(1.5, t * 0.1), 0, Math.PI * 2); ctx.fill(); };

  switch (el.kind) {
    case 'door': {
      jambs();
      const lt = t * 0.72;
      if (!el.open) { leaf(-hw + jamb, -lt / 2, el.w - jamb * 2, lt); knob(hw - jamb * 1.7, 0); }
      else { const len = el.w - jamb * 1.2; leaf(-hw + 1, dir > 0 ? 0 : -len, lt * 0.8, len); }
      break;
    }
    case 'double': {
      jambs();
      const lt = t * 0.72, half = (el.w - jamb * 2) / 2;
      if (!el.open) { leaf(-hw + jamb, -lt / 2, half, lt); leaf(-hw + jamb + half, -lt / 2, half, lt); knob(-t * 0.15, 0); knob(t * 0.15, 0); }
      else { const len = half; leaf(-hw + 1, dir > 0 ? 0 : -len, lt * 0.8, len); leaf(hw - lt * 0.8 - 1, dir > 0 ? 0 : -len, lt * 0.8, len); }
      break;
    }
    case 'window': {
      jambs();
      ctx.fillStyle = '#3a4350'; ctx.fillRect(-hw + jamb, -t * 0.34, el.w - jamb * 2, t * 0.68);
      ctx.fillStyle = el.color; ctx.fillRect(-hw + jamb + 1.2, -t * 0.22, el.w - jamb * 2 - 2.4, t * 0.44);
      ctx.strokeStyle = '#3a4350'; ctx.lineWidth = Math.max(1, t * 0.1); ctx.beginPath(); ctx.moveTo(0, -t * 0.34); ctx.lineTo(0, t * 0.34); ctx.stroke();
      break;
    }
    case 'arch': {
      ctx.fillStyle = el.color;
      for (const x of [-hw, hw - jamb * 1.5]) { ctx.fillRect(x, -ht, jamb * 1.5, t); ctx.strokeRect(x, -ht, jamb * 1.5, t); }
      break;
    }
    case 'gate': {
      jambs();
      ctx.strokeStyle = el.color; ctx.lineWidth = Math.max(1.6, t * 0.16);
      ctx.beginPath();
      if (!el.open) {
        const n = Math.max(3, Math.round(el.w / 11));
        for (let i = 0; i <= n; i++) { const x = -hw + jamb + ((el.w - jamb * 2) * i) / n; ctx.moveTo(x, -ht * 0.8); ctx.lineTo(x, ht * 0.8); }
        ctx.moveTo(-hw + jamb, -ht * 0.35); ctx.lineTo(hw - jamb, -ht * 0.35); ctx.moveTo(-hw + jamb, ht * 0.35); ctx.lineTo(hw - jamb, ht * 0.35);
      } else {
        for (const x of [-hw + jamb + 3, hw - jamb - 3]) { ctx.moveTo(x, -ht * 0.8); ctx.lineTo(x, ht * 0.8); }
      }
      ctx.stroke();
      break;
    }
    case 'opening': {
      ctx.strokeStyle = shade(el.color, -0.2); ctx.lineWidth = Math.max(1.5, t * 0.16);
      ctx.beginPath(); for (const x of [-hw, hw]) { ctx.moveTo(x, -ht); ctx.lineTo(x, ht); } ctx.stroke();
      break;
    }
    case 'secret': break; // invisible in the final map; the editor overlay marks it
  }
  ctx.restore();
}
