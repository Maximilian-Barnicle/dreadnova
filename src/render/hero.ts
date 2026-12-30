import * as THREE from 'three/webgpu';
import type { Player } from '../sim/player';
import type { Guns } from '../sim/guns';
import { Body, View } from './body'; import { N, NAMES, ease, spring } from './motion';
import { Wings } from './wings';
import { suitParts, PLATES, stir, helmet, worn } from './suit';
import { Swoosh } from './swoosh'; import { solid, plainMaterial, stamp } from './rig'; import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'; import { Fn, bool, dot, fract, float, mix, positionGeometry, screenCoordinate, smoothstep, uniform, vec2 } from './tsl';

const HOT = new THREE.Color(.35, 1.5, 2.6), V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp;
/** Change of view: his body dissolves before the arms move to the camera, and the arms come up only when it is gone. x: body, y: arms and pistols, 0 there … 1 gone */
const gone = uniform(new THREE.Vector2());
const dissolve = (m: THREE.Material, what: 'all' | 'arm' | 'body') => { const g = gone as any, arm = smoothstep(.17, .21, positionGeometry.x.abs()), k = what === 'arm' ? g.y : what === 'body' ? g.x : mix(g.x, g.y, arm); (m as any).maskNode = Fn(() => fract(float(52.9829189).mul(fract(dot(screenCoordinate.xy, vec2(.06711056, .00583715))))).greaterThanEqual(k))(); (m as any).maskShadowNode = bool(true); };
interface Arm { s: 1 | -1; up: THREE.Bone; lo: THREE.Bone; hand: THREE.Bone; a: number; b: number; gun: THREE.Object3D; off: THREE.Quaternion; grip: THREE.Vector3; tip: THREE.Object3D; w: number; e: number[]; dir: THREE.Vector3; size: number; off0?: boolean; fingers: { b: THREE.Bone; grip: THREE.Quaternion; calm: THREE.Quaternion; fist: THREE.Quaternion; wide: THREE.Quaternion }[] }
export class Hero {
  root = new THREE.Group(); private pivot = new THREE.Group(); model: THREE.Object3D; /** poses, transitions, feet and hands */ body: Body; private skel: THREE.Bone[] = []; arms: Arm[] = []; private bones: Record<string, THREE.Bone> = {};
  private tail: { p: THREE.Vector3[]; o: THREE.Vector3[]; mesh: THREE.Mesh; side: number }[] = []; private yaw = 0; private bob = 0; private armed = 0; private grow = 0; private growV = 0; /** 0 cold metal … 1 pistols that are just made out of liquid */ private melt = uniform(0); /** something the head turns to, and whether a fight is on */ focus: { x: number; y: number; z: number } | null = null; alert = false; /** wind that hits him: a guardian's voice */ gust = V(); muzzles = [V(), V()]; private kickV = 0; private lift = .1; /** armour, and how much of it is there without the helmet */ private plates!: THREE.BufferGeometry; private bare = 0; private hair: THREE.Mesh[] = []; private cq = Qn();
  wings!: Wings; /** the tips of his feet */ toes = [V(), V()]; private trails: Swoosh[] = [];
  constructor(scene: THREE.Scene, gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }, pistol: THREE.Object3D, /** recordings of real people, if they could be loaded */ moves: any = null) {
    const gun = new THREE.Group(); gun.add(solid(pistol, plainMaterial(this.melt, [HOT.r * 3.2, HOT.g * 3.2, HOT.b * 3.2]))); this.model = gltf.scene; this.model.rotation.y = Math.PI; this.pivot.add(this.model); this.root.add(this.pivot); scene.add(this.root);
    this.model.traverse(o => { if ((o as THREE.Bone).isBone) this.bones[o.name] = o as THREE.Bone; const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } });
    const parts = suitParts(), plates: [THREE.SkinnedMesh, string][] = []; this.model.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const n = (m.material as THREE.Material).name; if (PLATES[n]) plates.push([m as THREE.SkinnedMesh, n]); else if (parts[n]) m.material = parts[n]; else if (n.startsWith('MI_Hair')) this.hair.push(m); });
    { const cap = (n: string) => /^(helm|visor)/.test(n) ? 1 : 0; plates.sort((a, b) => cap(a[1]) - cap(b[1])); const G = plates.map(([m, n]) => { const g = new THREE.BufferGeometry(), P = PLATES[n]; for (const k of ['position', 'normal', 'skinIndex', 'skinWeight']) g.setAttribute(k, m.geometry.attributes[k]); g.setIndex(m.geometry.index); stamp(g, 'plate', P.slice(0, 4)); return stamp(g, 'kind', P.slice(4)); }), one = plates[0][0], g = mergeGeometries(G)!; this.bare = plates.reduce((s, [m, n]) => s + (cap(n) ? 0 : m.geometry.index!.count), 0); one.geometry = this.plates = g; one.material = parts.plates; for (const [m] of plates.slice(1)) m.removeFromParent(); }
    this.body = new Body(this.model, gltf.animations, moves); this.skel = NAMES.slice(0, N).map(n => this.bones[n]);
    this.root.updateMatrixWorld(true);
    // how a pistol sits in each hand, measured in the bind pose
    const grab = gltf.animations.find(a => a.name === 'Pistol_Aim_Neutral')!;
    for (const s of [1, -1] as const) {
      const n = s > 0 ? 'l' : 'r', up = this.bones['upperarm_' + n], lo = this.bones['lowerarm_' + n], hand = this.bones['hand_' + n], P = (o: THREE.Object3D) => o.getWorldPosition(V()), pu = P(up), pl = P(lo), ph = P(hand), f = ph.clone().sub(pl).normalize(), fr = V().set(0, 0, 1).applyQuaternion(this.model.getWorldQuaternion(Qn()));
      const M = new THREE.Matrix4().makeBasis(fr.clone().cross(f.clone().negate()).normalize(), fr, f.clone().negate()), G = Qn().setFromRotationMatrix(M), H = hand.getWorldQuaternion(Qn()), off = H.clone().invert().multiply(G), hs = hand.getWorldScale(V()).x;
      const gp = ph.clone().addScaledVector(f, .088).addScaledVector(V().set(0, -1, 0), .022).addScaledVector(fr, -.012), grip = gp.sub(ph).applyQuaternion(H.clone().invert());
      const g = gun.clone(true); g.traverse(o => { (o as THREE.Mesh).castShadow = true; o.frustumCulled = false; }); const holder = new THREE.Group(); holder.quaternion.copy(off); holder.position.copy(grip).divideScalar(hs); holder.scale.setScalar(1 / hs); g.position.set(0, .012, 0); holder.add(g); const tip = new THREE.Object3D(); tip.position.set(0, .078, -.30); holder.add(tip); hand.add(holder);
      const fingers: Arm['fingers'] = [], of = (clip: string, bone: string, mirror: boolean) => { const t = gltf.animations.find(a => a.name === clip)!.tracks.find(t => t.name === bone + '.quaternion'), q = Qn(); if (t) q.fromArray(Array.from(t.values).slice(0, 4)); else q.copy(this.bones[bone].quaternion); if (mirror) { q.y *= -1; q.z *= -1; } return q; };
      for (const b of Object.values(this.bones)) if (/^(index|middle|ring|pinky|thumb)_0[123]/.test(b.name) && b.name.endsWith('_' + n)) { const r = b.name.slice(0, -1) + 'r', flat = b.quaternion.clone(), grip = of(grab.name, r, s > 0), thumb = b.name.startsWith('thumb'), first = b.name.includes('_01'); /* the clip only closes the right hand well, so the left one mirrors it */
        const wide = flat.clone(); if (first && !thumb) wide.multiply(Qn().setFromAxisAngle(V().set(0, 0, 1), ({ index: 1, middle: .25, ring: -.45, pinky: -1.1 } as Record<string, number>)[b.name.split('_')[0]] * .20 * s)); fingers.push({ b, grip, calm: flat.clone().slerp(grip, thumb ? .35 : first ? .30 : .38), fist: thumb ? grip.clone() : flat.clone().slerp(grip, 1.12), wide: wide.slerp(grip, .06) }); }
      this.arms.push({ s, up, lo, hand, a: pu.distanceTo(pl), b: pl.distanceTo(ph), gun: holder, off, grip, tip, w: 0, e: [0, 0], dir: V(), size: 1 / hs, fingers });
    }
    let cloth: THREE.Material | null = null; this.model.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.name === 'scarf') cloth = m; });
    for (const side of [0, 1]) { const n = 9, g = new THREE.BufferGeometry(), I: number[] = []; for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) { const o = i * 5 + k; I.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 15), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 15), 3)); g.setIndex(I); const mt = (cloth! as THREE.MeshStandardMaterial).clone(); mt.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, mt); mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh); this.tail.push({ p: Array.from({ length: n }, () => V()), o: Array.from({ length: n }, () => V()), mesh, side }); }
    this.trails = [new Swoosh(scene), new Swoosh(scene)]; this.wings = new Wings(scene, this.pivot);
    const seen = new Set<THREE.Material>(), once = (m: THREE.Material, w: 'all' | 'arm' | 'body') => { if (m && !seen.has(m)) { seen.add(m); dissolve(m, w); } }; gun.traverse(o => once((o as THREE.Mesh).material as THREE.Material, 'arm')); for (const T of this.tail) once(T.mesh.material as THREE.Material, 'body'); this.model.traverse(o => once((o as THREE.Mesh).material as THREE.Material, 'all'));
  }
  /** everything that happens in the game and moves his body */
  on(e: any, me: Player) { this.body.on(e, me); if (e.t === 'shot') this.armed = 3; }
  says() { return this.body.says(); }
  private hold = { yaw: 0, pitch: 0, x: [0, 0], y: [0, 0], z: [0, 0], r: [0, 0] };
  private view: View = { yaw: 0, pitch: 0, aim: false, fp: 0, at: null, alert: false };
  /** fpK: 0 third person … 1 first person */
  update(dt: number, me: Player, guns: Guns, p: THREE.Vector3, camera: THREE.PerspectiveCamera, aim: THREE.Vector3, fpK: number, charge: number) {
    const body = this.body, W = this.view, wild = Math.max(me.spinRate || ['dive', 'roll', 'slide'].includes(me.state) || me.kick && me.kick !== 'snap' ? .8 : 0, charge, Math.sin(Math.PI * fpK), guns.recoil * .5); stir.value += (Math.min(1, wild) - stir.value) * Math.min(1, 7 * dt);
    // the helmet closes for first person, in a dive, while swimming and at high speed
    const shut = worn.value < .9 ? 0 : me.fp || me.state === 'dive' || me.state === 'glide' || me.state === 'swim' || me.state === 'board' || Math.hypot(me.v.x, me.v.y, me.v.z) > 17 ? 1 : 0, hv = helmet.value as number; helmet.value = clamp(hv + clamp(shut - hv, -dt * 2.6, dt * 5), 0, 1); this.plates.setDrawRange(0, helmet.value > .01 ? Infinity : this.bare); for (const h of this.hair) h.visible = helmet.value < .8;
    const aiming = fpK > .4 || guns.aimT > 0 && !['roll', 'ledge', 'climb'].includes(me.state) && me.dead <= 0; W.yaw = Math.atan2(-aim.x, -aim.z); W.pitch = Math.asin(clamp(aim.y, -1, 1)); W.aim = aiming; W.fp = fpK; W.at = aiming ? null : this.focus; W.alert = this.alert;
    body.update(dt, me, p, W); this.yaw = body.yaw; this.skel.forEach((b, i) => { const q = body.pose, k = i * 4; b.quaternion.set(q[k], q[k + 1], q[k + 2], q[k + 3]); }); this.skel[0].position.set(body.pose[N * 4], body.pose[N * 4 + 1], body.pose[N * 4 + 2]);
    this.root.position.copy(p); this.root.rotation.set(0, body.turnY, 0); { const R = body.R, S = body.shift, h = body.centre; this.pivot.quaternion.set(R[0], R[1], R[2], R[3]); this.pivot.position.set(0, h, 0).applyQuaternion(this.pivot.quaternion); this.pivot.position.x += S[0]; this.pivot.position.y += S[1]; this.pivot.position.z += S[2]; this.model.position.set(0, -h, 0); }
    // Nuvok makes the pistols out of his own metal: they grow out of the gauntlets when they are needed and melt away again
    this.armed = aiming || guns.charge > 0 || this.alert && !body.busy ? Math.max(this.armed, aiming ? 3 : .8) : this.armed - dt; const need = worn.value > .97 && (fpK > .1 || this.armed > 0 && (!body.busy || aiming)) ? 1 : 0; this.growV += ((need - this.grow) * (need ? 2300 : 900) - this.growV * (need ? 62 : 60)) * Math.min(dt, .02); this.grow = clamp(this.grow + this.growV * Math.min(dt, .02), 0, 1.15); if (fpK > .5) { this.grow = Math.max(this.grow, .9); }
    { const g = this.grow, melt = clamp(Math.abs(this.growV) * .05 + (1 - g) * (need ? 1 : .3), 0, 1); for (const A of this.arms) { A.gun.visible = g > .03; const a = Math.min(1.15, g), l = Math.min(1.1, g * g * 1.05); A.gun.scale.set(A.size * (.35 + .65 * a), A.size * (.35 + .65 * a), A.size * Math.max(.02, l)); } this.melt.value = melt; }
    this.wings.update(dt, me, fpK); const B = this.bones; this.root.updateMatrixWorld(true);
    const hide = fpK > .5 ? .0001 : 1; B.neck_01.scale.setScalar(hide); { const s = THREE.MathUtils.smoothstep; /* with a wall in the back the camera comes so close that it would look into his head: then he turns into fine dots */ const c = camera.position, close = 1 - s(Math.hypot(c.x - p.x, c.z - p.z, Math.max(0, c.y - p.y - 1.62 * me.h / 1.8, p.y - c.y)), .42, .95) ; (gone.value as THREE.Vector2).set(Math.max(close * (1 - s(fpK, 0, .5)), s(fpK, .04, .46) * (1 - s(fpK, .93, 1))), Math.max(close * (1 - s(fpK, 0, .5)), s(fpK, .04, .46) * (1 - s(fpK, .50, .80)))); }
    // arms: solved so each pistol points exactly at the target
    this.bob += dt * (me.grounded ? me.speed * 1.55 : 1.2); this.kickV += (guns.recoil - this.kickV) * Math.min(1, 40 * dt); const cq = this.cq.copy(camera.quaternion), bobA = Math.min(1, me.speed / 6) * (me.grounded ? 1 : .2);
    // First person: the pistols have weight. They lag behind when he looks around, ride the steps, sink when he lands and lean when he goes sideways.
    { const h = this.hold, yaw = Math.atan2(-aim.x, -aim.z), pitch = Math.asin(clamp(aim.y, -1, 1)), dy = Math.atan2(Math.sin(yaw - h.yaw), Math.cos(yaw - h.yaw)) / Math.max(dt, 1e-3), dp = (pitch - h.pitch) / Math.max(dt, 1e-3); h.yaw = yaw; h.pitch = pitch; const c = Math.cos(yaw), z = Math.sin(yaw), side = me.v.x * c - me.v.z * z, ahead = -me.v.x * z - me.v.z * c; spring(h.x, clamp(dy, -9, 9) * .0075, 15, .55, dt); spring(h.y, clamp(dp, -8, 8) * -.0065, 15, .6, dt); spring(h.r, clamp(-side * .010, -.09, .09), 12, .7, dt); spring(h.z, clamp(-ahead * .0022, -.02, .02) + clamp(me.v.y * .0035, -.05, .03) * (me.grounded ? 0 : 1), 13, .6, dt); }
    this.arms.forEach((A, i) => {
      const own = guns.recoil * (guns.hand === (A.s > 0 ? 1 : 0) ? .35 : 1), want = aiming ? 1 : 0; A.w = clamp(ease(A.e, want, fpK > .1 ? .018 : want ? .030 : .055, dt), 0, 1); const w = Math.max(A.w, fpK > .5 ? 1 : 0);
      { const g = clamp(this.grow * 1.3, 0, 1), fist = body.fist, wide = body.spread; for (const f of A.fingers) { const q = f.b.quaternion.copy(f.calm); if (g < 1) { if (wide > .01) q.slerp(f.wide, wide); if (fist > .01) q.slerp(f.fist, fist); } if (g > 0) q.slerp(f.grip, g); } } if (w < .01) { if (A.off0) { A.off0 = false; A.up.position.copy(A.up.userData.rest); A.hand.position.copy(A.hand.userData.rest ?? A.hand.position); } return; } A.off0 = true;
      A.up.position.copy(A.up.userData.rest ??= A.up.position.clone()); A.up.updateMatrixWorld(true);
      // first person: the shoulders ride with the camera, so the arms always come in from below
      if (fpK > .5) { const at = V().set((A.s > 0 ? -1 : 1) * .235, -.40, .02).applyQuaternion(cq).add(camera.position); A.up.position.copy(A.up.parent!.worldToLocal(at)); A.up.updateMatrixWorld(true); }
      if (w < .05 && A.w < .05 || fpK > .5) A.dir.copy(aim); else A.dir.lerp(aim, 1 - Math.exp(-dt * 30)).normalize(); if (A.dir.dot(aim) < -.2) A.dir.addScaledVector(V().set(-aim.z, 0, aim.x), .4 * (A.dir.x * -aim.z + A.dir.z * aim.x < 0 ? -1 : 1)).normalize(); const at = A.dir, sp = A.up.getWorldPosition(V()), G = Qn(), T = V(), side = A.s > 0 ? -1 : 1, H = this.hold, a2 = me.gait * Math.PI * 2, sway = V().set(Math.sin(a2) * .015, -Math.abs(Math.cos(a2)) * .017, 0).multiplyScalar(bobA).add(V().set(clamp(H.x[0], -.07, .07), clamp(H.y[0], -.06, .06) + body.sinks * .30, 0)), breath = Math.sin(performance.now() * .0014 + i) * .0022;
      const tp = sp.clone().addScaledVector(at, .47 - own * .05).add(V().set(0, .015, 0)), m4 = new THREE.Matrix4().lookAt(V(), at, V().set(0, 1, 0)), gq = Qn().setFromRotationMatrix(m4); gq.multiply(Qn().setFromEuler(new THREE.Euler(own * .28, 0, side * -.06)));
      const off = V().set(side * (.185 - charge * .055), -.175 + breath + charge * .02 - Math.max(0, me.v.y * -.002), -.40 + own * .055).add(sway), fq = cq.clone().multiply(Qn().setFromEuler(new THREE.Euler(own * .13 + H.z[0] * 1.5 + body.sinks * .42 - H.y[0] * .9, side * .035 + H.x[0] * 1.1, side * (-.05 + charge * .22) + H.r[0] + H.x[0] * .8 + Math.sin(a2) * .012 * bobA))), fpT = off.applyQuaternion(cq).add(camera.position);
      if (guns.locked > 0) { fpT.y -= .035; fq.multiply(Qn().setFromEuler(new THREE.Euler(.35, 0, side * -.25))); } if (me.kickT > 0) fpT.y -= .03;
      T.lerpVectors(tp, fpT, fpK); G.slerpQuaternions(gq, fq, fpK); this.solve(A, sp, T, G, w, fpK);
    });
    this.root.updateMatrixWorld(true); this.arms.forEach(A => A.tip.getWorldPosition(this.muzzles[A.s > 0 ? 0 : 1]));
    this.scarf(dt, me, fpK < .5, camera); this.streak(dt, fpK);
  }
  /** the trail of a kicking foot: blue plasma from the suit, a breath of air without it */
  private streak(dt: number, fpK: number) {
    const [foot, k] = this.body.strike, on = worn.value > .5, c = on ? [.55, 2.5, 5.6] : [.34, .36, .38];
    for (const i of [0, 1]) {
      const n = i ? '_r' : '_l', ball = this.bones['ball' + n].getWorldPosition(V()), heel = this.bones['foot' + n].getWorldPosition(V()), toe = this.toes[i].copy(ball).addScaledVector(V().copy(ball).sub(heel), .55), fly = this.body.name === 'flykick' && foot === i, both = foot === 2 || fly;
      if (both) { const s = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(i ? .10 : -.10); this.trails[i].update(dt, V().copy(ball).add(s), V().copy(ball).addScaledVector(s, -1.2), fpK > .5 ? 0 : k * (fly ? .7 : 1), c, on ? .8 : .2); }
      else this.trails[i].update(dt, toe, heel.lerp(this.bones['calf' + n].getWorldPosition(V()), .55), foot === i && fpK < .5 ? k : 0, c, on ? 1.5 : .25);
    }
  }
  /** rotates a bone by q given in world space */
  private turn(b: THREE.Bone, q: THREE.Quaternion) { const pq = b.parent!.getWorldQuaternion(Qn()); b.quaternion.premultiply(pq).premultiply(q).premultiply(pq.clone().invert()); b.updateMatrixWorld(true); }
  private setWorld(b: THREE.Bone, q: THREE.Quaternion, w: number) { const l = b.parent!.getWorldQuaternion(Qn()).invert().multiply(q); w >= 1 ? b.quaternion.copy(l) : b.quaternion.slerp(l, w); b.updateMatrixWorld(true); }
  private solve(A: Arm, S: THREE.Vector3, T: THREE.Vector3, G: THREE.Quaternion, w: number, fpK: number) {
    const H = G.clone().multiply(A.off.clone().invert()), wrist = T.clone().sub(A.grip.clone().applyQuaternion(H)), d = wrist.clone().sub(S), l = clamp(d.length(), .12, (A.a + A.b) * .998); d.normalize();
    const pole = V().set((A.s > 0 ? -1 : 1) * .55, -1, .1).applyQuaternion(Qn().setFromAxisAngle(V().set(0, 1, 0), Math.atan2(-d.x, -d.z))), ca = clamp((A.a * A.a + l * l - A.b * A.b) / (2 * A.a * l), -1, 1), n = (fpK > .5 ? pole.set((A.s > 0 ? -1 : 1) * .7, -1, .2).applyQuaternion(this.cq) : pole).addScaledVector(d, -pole.dot(d)).normalize(), E = S.clone().addScaledVector(d, A.a * ca).addScaledVector(n, A.a * Math.sqrt(1 - ca * ca)), W = S.clone().addScaledVector(d, l);
    const cur = A.lo.getWorldPosition(V()).sub(S).normalize(); this.setWorld(A.up, Qn().setFromUnitVectors(cur, E.clone().sub(S).normalize()).multiply(A.up.getWorldQuaternion(Qn())), w);
    const lp = A.lo.getWorldPosition(V()), c2 = A.hand.getWorldPosition(V()).sub(lp).normalize(); this.setWorld(A.lo, Qn().setFromUnitVectors(c2, W.sub(lp).normalize()).multiply(A.lo.getWorldQuaternion(Qn())), w); this.setWorld(A.hand, H, w);
    // in first person the pistol must stay on screen even when the arm is too short, so the hand may slide a little
    if (fpK > .5) { const hp = A.hand.getWorldPosition(V()); A.hand.position.add(A.lo.worldToLocal(wrist.clone()).sub(A.lo.worldToLocal(hp))); A.hand.updateMatrixWorld(true); } else A.hand.position.copy(A.hand.userData.rest ??= A.hand.position.clone());
  }
  /** Two short ends of cloth. The wind of his own movement carries them backwards, waves run down to the tips, and they never rise over his shoulders far enough to hide the head. */
  private tame = 1; private scarf(dt: number, me: Player, show: boolean, cam: THREE.Camera) {
    const nk = this.bones.neck_01, base = this.bones.spine_03.getWorldPosition(V()), back = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), right = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), up = nk.getWorldPosition(V()).sub(base).normalize(), t = performance.now() * .001, st = Math.min(dt, 1 / 30), wild = !me.onFeet && !!me.spinRate || me.state === 'roll' && !me.onFeet || me.state === 'dive' || me.state === 'belly' || me.state === 'swim';
    this.tame = wild ? 0 : Math.min(1, this.tame + dt / .20); /* after a roll they come down softly */
    // how high the ends may point: flat behind him when he runs, half way up in a long fall
    const fall = clamp((-me.v.y - 4) / 14, 0, 1) * (me.grounded ? 0 : 1); this.lift += ((.10 + .85 * fall) - this.lift) * (1 - Math.exp(-dt * 6)); const pace = clamp(me.speed / 9, 0, 1);
    // seen by the player the ends never stand higher than the neck: in a jump the camera is below him, and cloth that lies flat behind him would cover the head
    const E = cam.getWorldPosition(V()), F = V().set(0, 0, -1).applyQuaternion(cam.getWorldQuaternion(Qn())), U = V().set(0, 1, 0).applyQuaternion(cam.getWorldQuaternion(Qn())), high = (x: THREE.Vector3) => { const z = Math.max(.3, (x.x - E.x) * F.x + (x.y - E.y) * F.y + (x.z - E.z) * F.z); return ((x.x - E.x) * U.x + (x.y - E.y) * U.y + (x.z - E.z) * U.z) / z; };
    for (const T of this.tail) {
      T.mesh.visible = show; if (!show) { T.p.forEach(p => p.copy(base)); T.o.forEach(p => p.copy(base)); continue; }
      const out = V().crossVectors(right, up).normalize(); if (out.dot(back) < 0 && !me.spinRate) out.negate(); const a = base.clone().addScaledVector(up, .19).addScaledVector(out, .115).addScaledVector(right, T.side ? .05 : -.045), n = T.p.length, L = T.side ? .062 : .050;
      if (T.p[0].distanceTo(a) > 3) { T.p.forEach((p, i) => p.copy(a).add(V().set(0, -i * L, 0))); T.o.forEach((p, i) => p.copy(T.p[i])); }
      // air that stands still brakes the cloth, sideways waves run from the neck to the tips and grow on the way
      const gx = this.gust.x, gz = this.gust.z, gust = this.gust.length(), sx = Math.exp(-st * 7), sy = Math.exp(-st * 4);
      for (let i = 1; i < n; i++) { const p = T.p[i], o = T.o[i], f = i / (n - 1), vx = (p.x - o.x) * sx, vy = (p.y - o.y) * sy, vz = (p.z - o.z) * sx, w = Math.sin(t * (7 + 9 * pace) - i * .95 + T.side * 1.9) * (1.5 + 26 * pace + 16 * fall) * f, h = Math.sin(t * (5.3 + 8 * pace) - i * .7 + T.side) * (.8 + 9 * pace) * f; o.copy(p); p.x += vx + (right.x * w + .5) * st * st; p.y += vy + (h - 9.8) * st * st; p.z += vz + right.z * w * st * st; if (gust > .03) { const g = 46 + 26 * Math.sin(t * 31 + i * 1.7 + T.side * 2); p.x += gx * g * st * st; p.z += gz * g * st * st; p.y += (9 + 16 * Math.sin(t * 37 + i * 1.3 + T.side)) * gust * st * st; } }
      T.p[0].copy(a); const /* in a roll they stay below the highest part of his back */ ends = Math.max(base.y, this.bones.pelvis.getWorldPosition(V()).y) + .10, neck = high(a) - .006, c = base.clone().addScaledVector(up, -.10).addScaledVector(out, .06);
      for (let k = 0; k < 5; k++) for (let i = 1; i < n; i++) {
        const p = T.p[i], q2 = T.p[i - 1], d = p.clone().sub(q2), l = d.length() || 1; d.multiplyScalar((l - L) / l); i === 1 ? p.sub(d) : (p.addScaledVector(d, -.5), q2.addScaledVector(d, .5)); const e = p.clone().sub(c), el = e.length(); if (el < .27) p.addScaledVector(e, (.27 - el) / (el || 1));
        if (me.state === 'roll' && p.y > ends) p.y += (ends - p.y) * .6; if (!wild) { const y = p.y - a.y, b2 = (p.x - a.x) * back.x + (p.z - a.z) * back.z, top = this.lift * Math.max(0, b2) + .02; if (y > top) { const over = (y - top) * this.tame; p.y -= over; p.x += back.x * over * .8; p.z += back.z * over * .8; } const o2 = high(p) - neck; if (o2 > 0) p.y -= o2 * p.distanceTo(E) * this.tame; }
        T.p[0].copy(a);
      }
      const P = T.mesh.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < n; i++) {   // five points across: soft folds that travel down the cloth, and an end cut at a slant
        const f = i / (n - 1), w = .030 + .036 * Math.sin(Math.min(1, f * 1.25) * 1.57), tw = Math.sin(t * 3 + i * .7) * .25, r = right.clone().addScaledVector(back, tw).normalize(), d = T.p[Math.min(n - 1, i + 1)].clone().sub(T.p[Math.max(0, i - 1)]).normalize(), nn = V().crossVectors(d, r).normalize();
        for (let k = 0; k < 5; k++) { const u = k / 2 - 1, fold = Math.cos(u * 4.2 + i * .55 + t * 2.1) * .013 * (.5 + f), slant = f === 1 ? (T.side ? u : -u) * .045 - Math.abs(Math.sin(k * 2.2)) * .012 : 0; P.setXYZ(i * 5 + k, T.p[i].x + r.x * w * u + nn.x * fold + d.x * slant, T.p[i].y + r.y * w * u + nn.y * fold + d.y * slant, T.p[i].z + r.z * w * u + nn.z * fold + d.z * slant); }
      } P.needsUpdate = true; T.mesh.geometry.computeVertexNormals();
    }
  }
}
