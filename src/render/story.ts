import * as THREE from 'three/webgpu';
import { Lamp } from './lamps';
import { BUDDY, START } from '../sim/level';
import { surface } from '../sim/terrain';
import type { Buddy } from './buddy';
import type { Player } from '../sim/player';
import { worn, stir, helmet } from './suit';

/** how high the one drop hangs that he has to jump for */ const HIGH = 3.0;
const V = () => new THREE.Vector3(), PATH: [number, number][] = [[START.x + 6, START.z + 1], [-210, -157], [-193, -141], [-170, -136], [-143, -121], [-134, -88], [BUDDY.x - 3, BUDDY.z - 5]];
/** The first minutes: a lost human follows drops of living metal along the shore to a broken shell, and what waits there becomes the suit. */
export class Opening {
  /** seconds into the meeting, or -1 */ t = -1; on = false; private drops: { m: THREE.Mesh; v: THREE.Vector3; home: THREE.Vector3; mine: number; /** hangs so high that he has to jump */ high: boolean }[] = []; shell = new THREE.Group(); private n = 0; at = new THREE.Vector3(BUDDY.x, 0, BUDDY.z); private light = new Lamp(0x4db8ff, 16, 1.6); /** seconds until Nuvok calls again */ said = 0; private clock = 0;
  constructor(scene: THREE.Scene, private buddy: Buddy, private say: (mood: string, d: number) => void, pod: THREE.Object3D) {
    this.at.y = surface(BUDDY.x, BUDDY.z); const g = new THREE.IcosahedronGeometry(1, 4);
    let left = 6; for (let i = 0; i < PATH.length - 1; i++) { const [ax, az] = PATH[i], [bx, bz] = PATH[i + 1], l = Math.hypot(bx - ax, bz - az); for (; left < l; left += 13) { const x = ax + (bx - ax) * left / l, z = az + (bz - az) * left / l, m = new THREE.Mesh(g, buddy.metal), high = this.drops.length === 5, h = V().set(x, surface(x, z) + (high ? HIGH : .75), z); m.position.copy(h); m.scale.setScalar(.12); m.frustumCulled = false; m.renderOrder = 4; this.drops.push({ m, v: V(), home: h, mine: -1, high }); this.shell.add(m); } left -= l; }
    // the shell he fell from the sky in: armoured petals burst open around an empty cradle
    pod.traverse(o => { const m = o as THREE.Mesh; if (m.isMesh) m.castShadow = m.receiveShadow = true; }); pod.position.copy(this.at).y -= .06; this.shell.add(pod);
    this.light.position.copy(this.at).add(V().set(0, 1.6, 0)); scene.add(this.shell); this.shell.visible = true;
  }
  /** for the first lessons: how many drops follow him, the next one on the way, and the high one as long as it hangs there */
  get drift() { const D = this.drops, last = D.reduce((a, d, i) => d.mine >= 0 ? i : a, -1), next = D.find((d, i) => i > last && d.mine < 0), high = D.find(d => d.high && d.mine < 0); return { n: this.n, next: next?.home ?? null, high: high?.home ?? null }; }
  begin() { this.on = true; this.t = -1; this.n = 0; worn.value = 0; for (const d of this.drops) { d.m.visible = true; d.m.position.copy(d.home); d.mine = -1; } }
  end() { this.on = false; this.t = -1; worn.value = 1; this.buddy.hold = null; this.buddy.pour = false; this.light.intensity = 0; for (const d of this.drops) d.m.visible = false; }
  /** the player has seen enough: the suit is there at once */ skip() { if (this.t >= 0) this.t = Math.max(this.t, 9.6); }
  /** 0..1 how far the suit has formed; true when the scene has just finished */
  update(dt: number, me: Player, pos: THREE.Vector3, /** where the camera looks */ view: number): boolean {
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
      const p = d.m.position, w = (d.high && d.mine < 0 ? .15 : .10) + .025 * Math.sin(T * 3 + i * 2); if (d.mine < 0 && (d.high ? !me.grounded && Math.hypot(p.x - chest.x, p.z - chest.z) < 1.9 && p.y - chest.y < .95 : p.distanceTo(chest) < 4.2)) { d.mine = this.n++; this.say('drop', this.n); }
      const a = T * 1.7 + d.mine * 2.4, go = d.mine < 0 ? d.home.clone().add(V().set(0, Math.sin(T * 1.6 + i) * .12, 0)) : this.t > 1 ? this.buddy.root.position : /* they play behind him and at his sides as the camera sees him, never in front of him */ chest.clone().add(V().set(-Math.sin(view + Math.sin(a) * 1.75) * (1.15 + d.mine % 4 * .16), .1 + .45 * Math.sin(a * .7 + d.mine), -Math.cos(view + Math.sin(a) * 1.75) * (1.15 + d.mine % 4 * .16)));
      const run = V().set(me.v.x, me.v.y * .6, me.v.z).multiplyScalar(d.mine >= 0 && this.t < 1 ? .9 : 0); d.v.addScaledVector(V().copy(go).sub(p), (d.mine < 0 ? 12 : 46) * h).sub(run).multiplyScalar(Math.exp(-(d.mine < 0 ? 3 : 7) * h)).add(run); p.addScaledVector(d.v, h); if (d.mine >= 0 && this.t < 1) this.buddy.aside.push(dt, p, d.v, .66); const sp = Math.min(1.2, d.v.length() * .07); d.m.scale.set(w / (1 + sp * .4), w / (1 + sp * .4), w * (1 + sp)); if (sp > .05) d.m.lookAt(p.x + d.v.x, p.y + d.v.y, p.z + d.v.z); if (this.t > 1.4 && p.distanceTo(this.buddy.root.position) < .35) d.m.visible = false; if (d.m.visible) c++;
    } void c; return false;
  }
}

/** Colossus Nine does not strike back when he loses. He bows to Nuvok and gives him a note: the end of chapter 0. */
export class Bow {
  on = false; light = new Lamp(0x5cc8ff, 30, 1.4); private drop: THREE.Mesh; private old = 0;
  constructor(scene: THREE.Scene, private buddy: Buddy, private say: (mood: string, d: number) => void) { this.drop = new THREE.Mesh(new THREE.IcosahedronGeometry(1, 5), buddy.metal); this.drop.renderOrder = 5; this.drop.frustumCulled = false; this.drop.visible = false; scene.add(this.drop); }
  /** how blue his core shines, 0..1 */ blue = 0;
  update(dt: number, dead: number, head: { x: number; y: number; z: number }, core: { x: number; y: number; z: number }, me: THREE.Vector3) {
    if (dead < 0 || dead > 9.6) { if (this.on) { this.on = false; this.buddy.hold = null; this.drop.visible = false; this.light.intensity = 0; } this.blue = Math.max(0, this.blue - dt * 1.4); this.old = dead; return; }
    this.on = true; const t0 = this.old, t = this.old = dead, once = (a: number) => t0 < a && t >= a, H = V().set(head.x, head.y, head.z), C = V().set(core.x, core.y, core.z), to = V().set(me.x - H.x, 0, me.z - H.z).normalize(), G = surface(H.x + to.x * 3, H.z + to.z * 3), face = V().set(H.x + to.x * 2.9, Math.max(G + 1.5, H.y - 1.5), H.z + to.z * 2.9);
    // he hides behind the hero, creeps out, stops in front of the huge head
    if (t < 1.6) this.buddy.hold = null; else if (t < 4.6) { const k = Math.min(1, (t - 1.6) / 2.6), e = k * k * (3 - 2 * k); this.buddy.hold = V().set(me.x, me.y + 1.5, me.z).lerp(face, e); this.buddy.hold.y += Math.sin(t * 7) * .10 * (1 - k); } else this.buddy.hold = face.clone().add(V().set(0, Math.sin(t * 2) * .07, 0));
    if (once(1.7)) this.say('curious', 0); if (once(4.7)) this.say('note', 0); if (once(6.1)) this.say('deep', 1); if (once(7.7)) this.say('note', 1); if (once(8.6)) this.say('think', 0);
    this.blue = Math.min(1, Math.max(0, (t - 5.6) / .8)) * (1 - Math.max(0, (t - 8.4) / 1.2)); const k = Math.min(1, Math.max(0, (t - 6.3) / 1.3)), e = k * k * (3 - 2 * k); this.drop.visible = k > 0 && k < 1; this.drop.position.copy(C).lerp(this.buddy.root.position, e); this.drop.position.y += Math.sin(e * Math.PI) * 1.1; this.drop.scale.setScalar(.17 + .03 * Math.sin(t * 18));
    this.light.position.copy(this.drop.visible ? this.drop.position : k >= 1 ? this.buddy.root.position : C); this.light.intensity = 90 * this.blue + (k > 0 && k < 1 ? 60 : 0);
  }
}
