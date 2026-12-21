// Quality tiers + dynamic resolution. The governor only ever moves internal resolution; TSR hides the change.
import { F } from './globals.js';
export const TIERS = {
  low:    { id: 'low',    maxOut: 1280 * 800,   scale: .62, minScale: .45, shadow: 1024, ao: true,  vol: 12, mirror: .4,  flora: .35, particles: .4,  clouds: .5,  gi: 0, texture: 512 },
  medium: { id: 'medium', maxOut: 1920 * 1200,  scale: .67, minScale: .5,  shadow: 1536, ao: true,  vol: 16, mirror: .5,  flora: .6,  particles: .7,  clouds: .75, gi: 1, texture: 1024 },
  high:   { id: 'high',   maxOut: 2560 * 1600,  scale: .75, minScale: .5,  shadow: 2048, ao: true,  vol: 20, mirror: .6,  flora: 1,   particles: 1,   clouds: 1,   gi: 1, texture: 1024 },
  ultra:  { id: 'ultra',  maxOut: 3840 * 2160,  scale: .75, minScale: .5,  shadow: 2048, ao: true,  vol: 28, mirror: .75, flora: 1.4, particles: 1.5, clouds: 1.3, gi: 2, texture: 2048 },
};
export function guessTier(gl) {
  const mobile = matchMedia('(pointer: coarse)').matches; const mem = navigator.deviceMemory || 8; let name = '';
  try { const e = gl.getExtension('WEBGL_debug_renderer_info'); name = String(gl.getParameter(e ? e.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { /* masked */ }
  if (mobile) return /Apple (A1[6-9]|A2|M)|Adreno \(TM\) (7[3-9]|8)|Immortalis|Xclipse 9/i.test(name) ? 'medium' : 'low';
  if (/RTX [3-9]0[6-9]0|RTX [45]0|RX (6[7-9]|7[6-9]|9)\d\d|M[1-9] (Max|Ultra)|M[4-9]/i.test(name)) return 'ultra';
  if (/Intel|UHD|Iris|Mali|SwiftShader|llvmpipe|Basic Render/i.test(name) || mem <= 4) return 'medium';
  return 'high';
}
export class Governor { // keeps frame time inside budget by nudging internal resolution, with hysteresis
  constructor(engine, target = 1000 / 60) { this.e = engine; this.target = target; this.avg = target; this.cool = 3; this.enabled = true; this.good = 0; }
  tick(ms, dt) {
    if (!this.enabled || F.test || document.hidden || ms > 250) return; this.avg += (ms - this.avg) * .06; this.cool -= dt; if (this.cool > 0) return;
    const q = this.e.quality, s = this.e.scale, over = this.avg / this.target;
    if (over > 1.22 && s > q.minScale) { this.e.setScale(Math.max(q.minScale, s * Math.max(.8, 1 / Math.sqrt(over)))); this.cool = 1.6; this.good = 0; }
    else if (over < 1.06 && s < q.scale) { if ((this.good += dt) > 5) { this.e.setScale(Math.min(q.scale, s * 1.1)); this.cool = 4; this.good = 0; } } else this.good = 0;
  }
}
