import * as THREE from 'three/webgpu';
import { BUDDY, START } from '../sim/level';
import { surface } from '../sim/terrain';
import type { Buddy } from './buddy';
import type { Player } from '../sim/player';
import { worn, stir, helmet } from './suit';

const V = () => new THREE.Vector3(), PATH: [number, number][] = [[START.x + 8, START.z + 14], [-420, -270], [-376, -210], [-300, -150], [-235, -100], [BUDDY.x - 5, BUDDY.z - 4]];
/** The first minutes: a lost human follows drops of living metal along the shore to a broken shell, and what waits there becomes the suit. */
export class Opening {
  /** seconds into the meeting, or -1 */ t = -1; on = false; private drops: { m: THREE.Mesh; v: THREE.Vector3; home: THREE.Vector3; mine: number }[] = []; private shell = new THREE.Group(); private n = 0; at = new THREE.Vector3(BUDDY.x, 0, BUDDY.z); private light = new THREE.PointLight(0x4db8ff, 0, 16, 1.6); private said = 0; private clock = 0;
  constructor(scene: THREE.Scene, private buddy: Buddy, private say: (mood: string, d: number) => void) {
    this.at.y = surface(BUDDY.x, BUDDY.z); const g = new THREE.IcosahedronGeometry(1, 4);
    let left = 6; for (let i = 0; i < PATH.length - 1; i++) { const [ax, az] = PATH[i], [bx, bz] = PATH[i + 1], l = Math.hypot(bx - ax, bz - az); for (; left < l; left += 17) { const x = ax + (bx - ax) * left / l, z = az + (bz - az) * left / l, m = new THREE.Mesh(g, buddy.metal), h = V().set(x, surface(x, z) + .75, z); m.position.copy(h); m.scale.setScalar(.12); m.frustumCulled = false; m.renderOrder = 4; this.drops.push({ m, v: V(), home: h, mine: -1 }); this.shell.add(m); } left -= l; }
    // the shell he fell from the sky in: five dark petals, burst open, still glowing at the edges
    const dark = new THREE.MeshStandardMaterial({ color: 0x1b2026, metalness: .85, roughness: .5, side: THREE.DoubleSide }), glow = new THREE.MeshStandardMaterial({ color: 0x0a2a3a, emissive: 0x39c4ff, emissiveIntensity: 2.4 });
    for (let i = 0; i < 5; i++) { const p = new THREE.Group(), w = 1.02, s = new THREE.SphereGeometry(1.9, 14, 12, -w / 2, w, .25, 1.45), rim = new THREE.TorusGeometry(1.9, .035, 6, 22, 1.45); rim.rotateZ(Math.PI / 2 - .25 - 1.45); for (const k of [-1, 1]) { const e = new THREE.Mesh(rim, glow); e.rotation.y = -Math.PI + k * w / 2 + Math.PI; p.add(e); }
      const o = new THREE.Mesh(s, dark), inn = new THREE.Mesh(s, dark); inn.scale.setScalar(.95); o.castShadow = o.receiveShadow = true; p.add(o, inn); p.rotation.set(0, 0, -(.75 + .22 * Math.sin(i * 2.3))); const h = new THREE.Group(); h.add(p); p.position.set(.35, -.15, 0); h.rotation.y = i / 5 * Math.PI * 2; h.position.copy(this.at).add(V().set(0, .35, 0)); this.shell.add(h); }
    this.light.position.copy(this.at).add(V().set(0, 1.6, 0)); scene.add(this.shell, this.light); this.shell.visible = true;
  }
  begin() { this.on = true; this.t = -1; worn.value = 0; for (const d of this.drops) { d.m.visible = true; d.m.position.copy(d.home); d.mine = -1; } }
  end() { this.on = false; this.t = -1; worn.value = 1; this.buddy.hold = null; this.buddy.pour = false; this.light.intensity = 0; for (const d of this.drops) d.m.visible = false; }
  /** 0..1 how far the suit has formed; true when the scene has just finished */
  update(dt: number, me: Player, pos: THREE.Vector3): boolean {
    if (!this.on) return false; const T = this.clock += dt, far = Math.hypot(pos.x - this.at.x, pos.z - this.at.z), chest = V().set(pos.x, pos.y + 1.25, pos.z), h = Math.min(dt, 1 / 30);
    this.light.intensity = 26 + 8 * Math.sin(T * 2.2); const rest = V().copy(this.at).add(V().set(0, 1.55 + .12 * Math.sin(T * 1.4), 0));
    if (this.t < 0) { this.buddy.hold = rest; if ((this.said -= dt) < 0) { this.said = far < 40 ? 4.5 : 9; this.say(far < 40 ? 'call' : 'far', far); } if (far < 5.2 && me.grounded) { this.t = 0; this.say('curious', 0); } }
    else {
      const t0 = this.t, t = this.t += dt, once = (a: number) => t0 < a && t >= a;
      // shy look from both sides, a circle around the stranger, a moment of quiet, then in
      const f = V().set(Math.sin(me.yaw), 0, Math.cos(me.yaw)), front = chest.clone().addScaledVector(f, -1.5), side = V().set(f.z, 0, -f.x);
      this.buddy.hold = t < 1.6 ? front.clone().addScaledVector(side, Math.sin(t * 4) * .5) : t < 4.2 ? chest.clone().add(V().set(Math.cos(t * 3.1) * 1.35, .15 + .3 * Math.sin(t * 2), Math.sin(t * 3.1) * 1.35)) : t < 5.5 ? front.clone().add(V().set(Math.sin(t * 40) * .02, .1, 0)) : chest.clone().addScaledVector(f, -.1);
      if (once(1.6)) this.say('happy', 0); if (once(4.2)) this.say('think', 0); if (once(5.3)) this.say('dive', 0); if (once(5.8)) this.say('suit', 0); if (once(8.6)) this.say('yes', 0);
      this.buddy.pour = t > 5.75 && t < 9;
      const k = Math.min(1, Math.max(0, (t - 5.75) / 2.5)); worn.value = k * k * (3 - 2 * k); if (t > 5.5 && t < 8.6) stir.value = 1; if (t > 7.6 && t < 9.4) helmet.value = Math.min(1, (helmet.value as number) + dt * 4);
      if (t > 9.6) { this.end(); return true; }
    }
    // drops hover over the ground, join whoever walks by, and melt back into the buddy in the end
    let c = 0; for (const [i, d] of this.drops.entries()) {
      const p = d.m.position, w = .10 + .025 * Math.sin(T * 3 + i * 2); if (d.mine < 0 && p.distanceTo(chest) < 4.2) { d.mine = this.n++; this.say('drop', this.n); }
      const a = T * 1.7 + d.mine * 2.4, go = d.mine < 0 ? d.home.clone().add(V().set(0, Math.sin(T * 1.6 + i) * .12, 0)) : this.t > 1 ? this.buddy.root.position : chest.clone().add(V().set(Math.cos(a) * (.8 + d.mine % 4 * .13), .1 + .45 * Math.sin(a * .7 + d.mine), Math.sin(a) * (.8 + d.mine % 4 * .13)));
      d.v.addScaledVector(V().copy(go).sub(p), (d.mine < 0 ? 12 : 46) * h).multiplyScalar(Math.exp(-(d.mine < 0 ? 3 : 7) * h)); p.addScaledVector(d.v, h); const sp = Math.min(1.2, d.v.length() * .07); d.m.scale.set(w / (1 + sp * .4), w / (1 + sp * .4), w * (1 + sp)); if (sp > .05) d.m.lookAt(p.x + d.v.x, p.y + d.v.y, p.z + d.v.z); if (this.t > 1.4 && p.distanceTo(this.buddy.root.position) < .35) d.m.visible = false; if (d.m.visible) c++;
    } void c; return false;
  }
}
