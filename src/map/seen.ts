import { OX, OZ } from '../sim/terrain';
/** Which places somebody has been to. The world is cut into 128 x 128 squares of about 94 metres; one bit for each is saved on the device (two kilobytes). */
export const G = 128, /** the map data is 12 km wide */ WIDE = 12000, SQ = WIDE / G; const KEY = 'dn-map';
export class Seen {
  readonly bits = new Uint8Array(G * G); changed = true; count = 0; /** goes up whenever something new was seen; `drawn` = what the small map already shows */ version = 1; drawn = 0; private wait = 0; private saved = 0;
  constructor() { try { const s = atob(localStorage.getItem(KEY) ?? ''); for (let i = 0; i < s.length && i < G * G / 8; i++) for (let k = 0; k < 8; k++) if (s.charCodeAt(i) >> k & 1) { this.bits[i * 8 + k] = 255; this.count++; } } catch { /* storage can be blocked */ } }
  /** lifts the fog around a place */
  lift(x: number, z: number, r: number) {
    const u = (x + OX) / SQ, v = (z + OZ) / SQ, n = r / SQ; for (let j = Math.max(0, Math.floor(v - n)); j <= Math.min(G - 1, v + n); j++) for (let i = Math.max(0, Math.floor(u - n)); i <= Math.min(G - 1, u + n); i++) if (Math.hypot(i + .5 - u, j + .5 - v) <= n + .35 && !this.bits[j * G + i]) { this.bits[j * G + i] = 255; this.count++; this.changed = true; this.version++; this.saved = 1; }
  }
  has(x: number, z: number) { const i = Math.floor((x + OX) / SQ), j = Math.floor((z + OZ) / SQ); return i >= 0 && j >= 0 && i < G && j < G && this.bits[j * G + i] > 0; }
  /** is anything known around here? */ near(x: number, z: number, r: number) { for (let b = -r; b <= r; b += SQ) for (let a = -r; a <= r; a += SQ) if (this.has(x + a, z + b)) return true; return false; }
  /** called while he plays: from high up he sees farther */
  walk(dt: number, x: number, z: number, high: number) { if ((this.wait -= dt) > 0) return; this.wait = .4; this.lift(x, z, 190 + Math.min(650, Math.max(0, high) * 1.6)); if (this.saved && (this.saved += .4) > 9) this.save(); }
  save() { if (!this.saved) return; this.saved = 0; let s = ''; for (let i = 0; i < G * G / 8; i++) { let b = 0; for (let k = 0; k < 8; k++) if (this.bits[i * 8 + k]) b |= 1 << k; s += String.fromCharCode(b); } try { localStorage.setItem(KEY, btoa(s)); } catch { /* full or blocked */ } }
}
