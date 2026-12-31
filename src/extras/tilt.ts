import { settings, on } from '../options';
/** Aiming by tilting the phone: how fast it turns around its axes becomes how fast he looks around, whichever way the phone is held. iPhones ask for permission first. */
export class Tilt {
  /** what the phone turned since the last picture, in radians */ private x = 0; private y = 0; private on = false; /** it was asked and refused, or there is no such sensor */ denied = false;
  constructor() { on('tilt', () => void this.start()); if (settings.tilt !== 'off') { /* the permission needs a touch: the first one does it */ addEventListener('pointerup', () => void this.start(), { once: true }); } }
  private async start() {
    if (settings.tilt === 'off' || this.on) return; const E = (window as any).DeviceMotionEvent; if (!E) { this.denied = true; return; } try { if (E.requestPermission && await E.requestPermission() !== 'granted') { this.denied = true; return; } } catch { this.denied = true; return; }
    this.on = true; this.denied = false; addEventListener('devicemotion', e => { const r = e.rotationRate; if (!r || settings.tilt === 'off') return; const dt = Math.min(.05, (e.interval > 1 ? e.interval / 1000 : e.interval) || .016), a = (screen.orientation?.angle ?? (window as any).orientation ?? 0) * Math.PI / 180, /* around the long and the short side of the phone */ b = r.alpha ?? 0, g = r.beta ?? 0, c = Math.cos(a), s = Math.sin(a), k = dt * Math.PI / 180; this.x += (g * c + b * s) * k; this.y += (b * c - g * s) * k; });
  }
  /** adds it to the look; `ok` = he aims right now */
  take(inp: { lookX: number; lookY: number }, ok: boolean) { const { x, y } = this; this.x = this.y = 0; if (settings.tilt === 'off' || settings.tilt === 'zoom' && !ok) return; inp.lookX -= x * settings.tiltSpeed; inp.lookY -= y * settings.tiltSpeed; }
}
