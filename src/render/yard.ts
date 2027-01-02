import * as THREE from 'three/webgpu'; import { leave } from './pieces';
import { Fn, float, vec3, texture, positionWorld, normalWorldGeometry, mix, smoothstep, materialColor } from './tsl';
import { ARENA } from '../sim/terrain';
import { Smoke } from './smoke';
import type { Tex } from './ground';

/** the wrecked factory around the first boss; soot rises from the floor, dust lies on everything that looks up */
export function buildYard(scene: THREE.Scene, src: THREE.Object3D, t: Tex) {
  const g = new THREE.Group(); g.position.set(ARENA.x, ARENA.y, ARENA.z);
  src.updateMatrixWorld(true); const list: THREE.Mesh[] = []; src.traverse(o => { if ((o as THREE.Mesh).isMesh) list.push(o as THREE.Mesh); });
  const far: [THREE.Mesh, number][] = []; for (const o of list) {
    const old = o.material as THREE.MeshStandardMaterial, n = old.name, glass = n.includes('glass'), brick = n.endsWith('_brick'), m = new THREE.MeshStandardNodeMaterial();
    m.map = old.map; m.normalMap = old.normalMap; m.roughnessMap = old.roughnessMap; m.metalnessMap = old.metalnessMap; m.roughness = old.roughness; m.metalness = old.metalness; m.side = brick || glass || n.includes('windows') ? THREE.DoubleSide : THREE.FrontSide;
    if (glass) { m.transparent = true; m.opacity = .55; m.color.set(0x1c2426); m.roughness = .16; m.metalness = 0; m.map = m.roughnessMap = m.metalnessMap = null; m.depthWrite = false; }
    else m.colorNode = Fn(() => {
      const p = positionWorld, side = p.x.add(p.z), y = p.y.sub(ARENA.y), a = texture(t.floor_c, vec3(side.mul(.045), y.mul(.06), 0).xy).g, b = texture(t.debris_c, vec3(side.mul(.012).add(.3), y.mul(.006), 0).xy).g;
      const c = materialColor.mul(n.startsWith('yard_concrete') ? vec3(1.75, 1.72, 1.70) : n.startsWith('Barrel') || n.startsWith('concrete') ? vec3(.62, .58, .54) : vec3(1)).toVar();
      const soot = smoothstep(5.5, 0, y.add(a.mul(14))).mul(.42).add(smoothstep(.30, .16, b).mul(.35)); c.mulAssign(float(1).sub(soot));
      return mix(c, vec3(.27, .245, .21), smoothstep(.55, .95, normalWorldGeometry.y).mul(.5));
    })();
    const x = new THREE.Mesh(o.geometry, m); x.applyMatrix4(o.matrixWorld); x.castShadow = !glass; x.receiveShadow = true; x.name = n; g.add(x); far.push([x, /Barrel|concrete_road|glass|door|debris|cart|pipe|crate/i.test(n) ? 200 : /trim|garage/.test(n) ? 420 : 760]);
  }
  scene.add(g); for (const [o, d] of far) leave(o, d); return g;
}

/** fires that still burn in the ruins, smoke from the stacks, and embers in the wind */
export class Embers {
  private fire: Smoke; private smoke: Smoke; private t = 0; private n = 0; k = 0;
  static spots: [number, number, number, number][] = [[-38, .6, 37, 1.5], [22, .5, 40, 1.15], [40, .6, -10, 1.3], [-23, .4, -41, 1.1], [41, .5, 19, .9]];
  static stacks: [number, number, number, number][] = [[30, 35, 58, 3.2], [40, 21, 61, 2.6], [62, 28.5, -18, 2.8], [-38, 3, 37, 1.6], [40, 3, -10, 1.4]];
  constructor(scene: THREE.Scene, fireT: THREE.Texture, puffT: THREE.Texture) { this.fire = new Smoke(scene, 60, fireT, true); this.smoke = new Smoke(scene, 90, puffT, false); this.fire.mesh.renderOrder = 4; this.smoke.mesh.renderOrder = 3; }
  /** warm: seconds to run ahead, so that the smoke already stands when the player arrives */
  update(dt: number, cam: THREE.Camera, fx: { glow: { add: (...a: any[]) => void } }, on: number) {
    const d = Math.hypot(cam.position.x - ARENA.x, cam.position.z - ARENA.z); if (d > 420) { this.fire.mesh.visible = this.smoke.mesh.visible = false; return; }
    const step = (s: number) => {
      this.t -= s; if (this.t < 0) { this.t += .16; const i = this.n++, R = Math.random, F = Embers.spots[i % 5], S = Embers.stacks[i % 5];
        if (d < 170) { const [x, y, z, r] = F; this.fire.add({ x: ARENA.x + x + (R() - .5) * r * 1.3, y: ARENA.y + y + r * .5, z: ARENA.z + z + (R() - .5) * r * 1.3 }, { x: .5, y: 1.5 + R(), z: .2 }, 1.1 + R() * .5, r * .75, r * 1.25, [.13, .12, .115, .55], -.8, .5, 7, 40); }
        const [x, y, z, r] = S; this.smoke.add({ x: ARENA.x + x + (R() - .5), y: ARENA.y + y, z: ARENA.z + z + (R() - .5) }, { x: 2.6 + R(), y: 3.4 + R() * 1.4, z: 1.2 }, 13 + R() * 4, r, r * 4.2, [.16, .15, .145, .62], -.12, .10); }
      this.fire.update(s, cam); this.smoke.update(s, cam);
    };
    if (!this.k) { this.k = 1; for (let i = 0; i < 90; i++) step(.16); } step(dt);
    if (on > .05 && Math.random() < dt * 26 * on) { const p = cam.position, a = Math.random() * 6.283, r = 3 + Math.random() * 17; fx.glow.add({ x: p.x + Math.cos(a) * r, y: p.y - 1.5 + Math.random() * 5, z: p.z + Math.sin(a) * r }, { x: 1.6 + Math.random() * 2, y: .3 + Math.random() * 1.2, z: .8 }, 2.4 + Math.random() * 2, .03, .012, [5, 1.7, .35, 1], -.15, .12); }
  }
}
