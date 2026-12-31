import * as THREE from 'three/webgpu';
import { uniform } from 'three/tsl'; import { settings, on } from '../options';
/** A square of ground around the player that remembers where feet, slides and barrels pressed it. It wraps around, so it can follow the player without copying. */
export const RANGE = 64, N = 384;
/** how strongly tracks show, 1 = as always */ export const tracks = uniform(settings.trails) as any; on('trails', () => { tracks.value = settings.trails; });
export class Trample {
  data = new Uint8Array(N * N * 4); tex: THREE.DataTexture; private cx = 1e9; private cz = 1e9; private dirty = false; private wait = 0;
  constructor() { const t = this.tex = new THREE.DataTexture(this.data, N, N, THREE.RGBAFormat, THREE.UnsignedByteType); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = t.magFilter = THREE.LinearFilter; t.generateMipmaps = false; t.needsUpdate = true; }
  /** r = depth pressed, g = raised rim */
  stamp(x: number, z: number, r: number, strength: number) {
    const s = N / RANGE, px = x * s, pz = z * s, R = r * s, q = Math.ceil(R * 1.7);
    for (let j = -q; j <= q; j++) for (let i = -q; i <= q; i++) {
      const X = Math.floor(px) + i, Z = Math.floor(pz) + j, d = Math.hypot(X + .5 - px, Z + .5 - pz) / R; if (d > 1.7) continue;
      const k = ((Z % N + N) % N * N + (X % N + N) % N) * 4, press = Math.min(1, Math.max(0, 1.25 - d)) * strength * 255, rim = Math.max(0, 1 - Math.abs(d - 1.22) * 2.6) * strength * 170;
      if (press > this.data[k]) this.data[k] = press; if (rim > this.data[k + 1]) this.data[k + 1] = rim;
    } this.dirty = true;
  }
  update(dt: number, x: number, z: number) {
    // forget the strip that has just wrapped around to the far side
    const s = N / RANGE, half = N / 2, nx = Math.floor(x * s), nz = Math.floor(z * s);
    if (Math.abs(nx - this.cx) > half || Math.abs(nz - this.cz) > half) { this.data.fill(0); this.dirty = true; } else {
      const wipe = (col: boolean, at: number) => { const c = ((at % N) + N) % N; for (let k = 0; k < N; k++) { const o = (col ? k * N + c : c * N + k) * 4; this.data[o] = this.data[o + 1] = 0; } this.dirty = true; };
      for (let c = this.cx; c !== nx; c += Math.sign(nx - this.cx)) wipe(true, c + (nx > this.cx ? half : -half)); for (let c = this.cz; c !== nz; c += Math.sign(nz - this.cz)) wipe(false, c + (nz > this.cz ? half : -half));
    } this.cx = nx; this.cz = nz;
    if ((this.wait -= dt) <= 0 && this.dirty) { this.wait = .05; this.dirty = false; this.tex.needsUpdate = true; }
  }
}
