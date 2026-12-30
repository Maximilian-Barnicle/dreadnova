import * as THREE from 'three/webgpu';
const all = new Set<Lamp>();
/** Something that shines: a flash at the muzzle, the core of a guardian, a drop of Nuvok. It is only a wish: two or three real lights go to the lamps that count most at the moment, because every real light costs every pixel of the picture. */
export class Lamp {
  position = new THREE.Vector3(); color: THREE.Color; intensity = 0;
  /** `on`: the thing it hangs on, then `position` is a place on that thing */
  constructor(color: THREE.ColorRepresentation, public distance: number, public decay: number, public on: THREE.Object3D | null = null) { this.color = new THREE.Color(color); all.add(this); }
}
export class Lamps {
  private real: { l: THREE.PointLight; of: Lamp | null }[] = [];
  /** all real lights are there from the start: a new one would make every material of the world build itself again */
  constructor(scene: THREE.Scene, n: number) { for (let i = 0; i < n; i++) { const l = new THREE.PointLight(0xffffff, 0, 20, 1.6); this.real.push({ l, of: null }); scene.add(l); } }
  update(eye: THREE.Vector3) {
    const p = new THREE.Vector3(), L: { a: Lamp; p: THREE.Vector3; v: number }[] = [];
    for (const a of all) { if (a.intensity < .02) continue; p.copy(a.position); if (a.on) { let o: THREE.Object3D | null = a.on, seen = true; while (o) { seen &&= o.visible; o = o.parent; } if (!seen) continue; p.applyMatrix4(a.on.matrixWorld); } const d = p.distanceTo(eye); if (d > a.distance * 1.5 + 60) continue; L.push({ a, p: p.clone(), v: a.intensity / (1 + d * d * .02) * (this.real.some(r => r.of === a) ? 1.6 : 1) }); }
    L.sort((x, y) => y.v - x.v); L.length = Math.min(L.length, this.real.length); for (const r of this.real) if (!L.some(q => q.a === r.of)) r.of = null;
    for (const q of L) { const r = this.real.find(r => r.of === q.a) ?? this.real.find(r => !r.of)!; r.of = q.a; r.l.position.copy(q.p); r.l.color.copy(q.a.color); r.l.distance = q.a.distance; r.l.decay = q.a.decay; }
    for (const r of this.real) r.l.intensity = r.of ? r.of.intensity : 0;
  }
}
