import * as THREE from 'three/webgpu'; import type { MapHost } from './map'; import { ICONS, type Pins } from './pins'; import { height, waterAt } from '../sim/terrain';
/** The sign over the place he follows: it stands in the world where the place is, says how far away, and waits at the edge of the picture when he looks somewhere else. When he arrives it is done. */
export class Guide {
  private box = document.createElement('div'); private i = document.createElement('i'); private b = document.createElement('b'); private v = new THREE.Vector3(); private was: unknown = null; private y = 0; private began = false;
  constructor(hud: HTMLElement, private h: MapHost, private pins: Pins) { this.box.id = 'way'; this.box.hidden = true; this.box.setAttribute('aria-hidden', 'true'); this.box.append(this.i, this.b); hud.append(this.box); }
  update() {
    const w = this.pins.way, B = this.box; if (!w) { if (!B.hidden) B.hidden = true; this.was = null; return; } const p = this.h.hero(), d = Math.hypot(w.x - p.x, w.z - p.z);
    if (this.was !== w) { this.was = w; this.began = d > 16; this.y = Math.max(height(w.x, w.z), waterAt(w.x, w.z)) + 2.6; const q = w.kind === 'pin' ? this.pins.list.find(q => q.id === w.ref) : null; this.i.innerHTML = q ? `<svg viewBox="-12 -12 24 24" style="fill:${ICONS[q.k].c}"><path d="${ICONS[q.k].d}"/></svg>` : ''; this.i.className = q ? 'pin' : ''; }
    if (d < 9 && this.began && Math.abs(p.y - this.y) < 40) { this.pins.follow(null); B.hidden = true; this.h.there(w.name); return; } if (d > 16) this.began = true; /* the story already shows the same place */ const g = this.h.goal(); if (g && Math.hypot(g.x - w.x, g.z - w.z) < 40) { B.hidden = true; return; }
    const v = this.v.set(w.x, this.y + Math.min(14, d * .02), w.z).project(this.h.camera), back = v.z > 1, k = back ? -1 : 1, x = Math.max(-.93, Math.min(.93, back ? Math.sign(v.x * k || 1) * .93 : v.x)), y = Math.max(-.62, Math.min(.66, v.y * k)); B.hidden = false; B.style.transform = `translate(${((x * .5 + .5) * innerWidth).toFixed(1)}px,${((-y * .5 + .5) * innerHeight).toFixed(1)}px)`; const t = d < 1000 ? Math.round(d) + ' m' : (d / 1000).toFixed(1) + ' km'; if (this.b.textContent !== t) this.b.textContent = t;
  }
}
