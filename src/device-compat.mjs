// Device helpers are independent of game progression and combat rules.
export function renderSize(width, height, ratio, quality) {
  const limits = { low: [1, 1200000], balanced: [1.5, 2200000], high: [2, 4000000] };
  const [cap, pixels] = limits[quality] || limits.balanced;
  const w = Math.max(1, width), h = Math.max(1, height);
  const scale = Math.min(ratio || 1, cap, Math.sqrt(pixels / (w * h)), 4096 / w, 4096 / h);
  return { width: Math.max(1, Math.floor(w * scale)), height: Math.max(1, Math.floor(h * scale)), scale };
}
export function readGamepad(nav) {
  try {
    const pads = Array.from(nav.getGamepads?.() || []).filter(p => p && p.connected !== false);
    const gp = pads.find(p => p.mapping === 'standard') || pads[0];
    if (!gp) return null;
    const dz = v => Number.isFinite(v) && Math.abs(v) > .16 ? Math.max(-1, Math.min(1, v)) : 0;
    const down = n => !!(gp.buttons?.[n]?.pressed || gp.buttons?.[n]?.value >= .5);
    return {
      lx: dz(gp.axes?.[0]) || Number(down(15)) - Number(down(14)),
      ly: -dz(gp.axes?.[1]) || Number(down(12)) - Number(down(13)),
      rx: dz(gp.axes?.[2]), ry: dz(gp.axes?.[3]),
      fire: down(7) || down(0), boost: down(6), missile: down(5) || down(1),
      roll: down(4) || down(2), emp: down(3), start: down(9)
    };
  } catch { return null; }
}
export class AutoQuality {
  constructor() { this.reset(); }
  reset() { this.total = 0; this.frames = 0; this.cooldown = 0; }
  sample(dt, current) {
    if (!(dt > 0 && dt < .25)) return current;
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.total += dt; this.frames++;
    if (this.total < 3) return current;
    const mean = this.total / this.frames;
    this.total = 0; this.frames = 0;
    if (this.cooldown) return current;
    const levels = ['low', 'balanced', 'high'];
    const i = levels.indexOf(current);
    const next = levels[Math.max(0, Math.min(2, i + (mean > .028 ? -1 : mean < .017 ? 1 : 0)))];
    if (next !== current) this.cooldown = 9;
    return next;
  }
}
