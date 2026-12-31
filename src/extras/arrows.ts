import { settings } from '../options';
/** Signs around the middle of the picture that show where a sound came from, for everybody who does not hear it.
 *  A triangle is a guardian or an enemy, a ring something else in the world, a bar a weapon. The louder it was, the larger the sign. */
type P3 = { x: number; y: number; z: number }; const MOST = 8, STAY = 1.1;
export class Arrows {
  private box = document.createElement('div'); private all: { e: HTMLElement; p: P3; kind: string; loud: number; t: number }[] = [];
  constructor(hud: HTMLElement) { this.box.id = 'heard'; this.box.setAttribute('aria-hidden', 'true'); hud.append(this.box); }
  hear(p: P3, bus: string, loud: number) {
    if (!settings.arrows || loud < .06) return; const kind = bus === 'boss' ? 'boss' : bus === 'weapon' ? 'weapon' : 'world'; let o = this.all.find(a => a.kind === kind && a.t < STAY && Math.hypot(a.p.x - p.x, a.p.z - p.z) < 6);
    if (!o) { if (this.all.length < MOST) { const e = document.createElement('i'); e.append(document.createElement('b')); this.box.append(e); this.all.push(o = { e, p, kind, loud, t: 9 }); } else o = this.all.reduce((a, b) => b.t > a.t ? b : a); if (o.t < STAY && o.loud > loud) return; }
    Object.assign(o, { p: { ...p }, kind, loud: o.t < STAY ? Math.max(o.loud * .8, loud) : loud, t: 0 }); o.e.className = kind;
  }
  /** ear = where he is, yaw = where he looks */
  frame(dt: number, ear: P3, yaw: number) {
    for (const o of this.all) { if (o.t > STAY) continue; o.t += dt; const dx = o.p.x - ear.x, dz = o.p.z - ear.z, s = Math.sin(yaw), c = Math.cos(yaw), right = dx * c - dz * s, front = -dx * s - dz * c, a = Math.atan2(right, front); o.e.style.transform = `rotate(${a.toFixed(3)}rad)`; o.e.style.opacity = String(o.t > STAY || !settings.arrows ? 0 : Math.min(1, (STAY - o.t) * 2.5)); (o.e.firstChild as HTMLElement).style.scale = (.65 + Math.min(1, o.loud) * .75).toFixed(2); }
  }
}
