import * as THREE from 'three/webgpu';
import type { Player } from '../sim/player';
import { wrap } from '../sim/player';
import type { Guns } from '../sim/guns';
import { MOVE } from '../config';
import { Wings } from './wings';
import { suitParts, stir, helmet, worn } from './suit';

const V = () => new THREE.Vector3(), Qn = () => new THREE.Quaternion(), clamp = THREE.MathUtils.clamp;
interface Arm { s: 1 | -1; up: THREE.Bone; lo: THREE.Bone; hand: THREE.Bone; a: number; b: number; gun: THREE.Object3D; off: THREE.Quaternion; grip: THREE.Vector3; tip: THREE.Object3D; w: number; fingers: { b: THREE.Bone; q: THREE.Quaternion }[] }
const CLIPS: Record<string, [string, boolean]> = { idle: ['Idle_Loop', true], walk: ['Walk_Loop', true], jog: ['Jog_Fwd_Loop', true], sprint: ['Sprint_Loop', true], crouch: ['Crouch_Idle_Loop', true], sneak: ['Crouch_Fwd_Loop', true], jump: ['Jump_Start', false], fall: ['Jump_Loop', true], land: ['Jump_Land', false], roll: ['Roll', false], slide: ['Slide_Loop', true], tuck: ['NinjaJump_Idle_Loop', true], climb: ['ClimbUp_1m', false], swim: ['Swim_Fwd_Loop', true], float: ['Swim_Idle_Loop', true], hang: ['Pistol_Aim_Up', true], down: ['Hit_Knockback', false] };

export class Hero {
  root = new THREE.Group(); private pivot = new THREE.Group(); model: THREE.Object3D; private mix: THREE.AnimationMixer; private act: Record<string, THREE.AnimationAction> = {}; private cur = ''; arms: Arm[] = []; private bones: Record<string, THREE.Bone> = {};
  private tail: { p: THREE.Vector3[]; o: THREE.Vector3[]; mesh: THREE.Mesh; side: number }[] = []; private yaw = 0; private lean = 0; private lift = 0; private pitch = 0; private landT = 0; private bob = 0; private bend = 0; private twist = 0; muzzles = [V(), V()]; private kickV = 0; private helm: THREE.Mesh[] = []; private hair: THREE.Mesh[] = []; private cq = Qn();
  wings!: Wings;
  constructor(scene: THREE.Scene, gltf: { scene: THREE.Group; animations: THREE.AnimationClip[] }, gun: THREE.Group) {
    this.model = gltf.scene; this.model.rotation.y = Math.PI; this.pivot.add(this.model); this.root.add(this.pivot); scene.add(this.root);
    this.model.traverse(o => { if ((o as THREE.Bone).isBone) this.bones[o.name] = o as THREE.Bone; const m = o as THREE.SkinnedMesh; if (m.isMesh) { m.castShadow = m.receiveShadow = true; m.frustumCulled = false; } });
    const parts = suitParts(); this.model.traverse(o => { const m = o as THREE.Mesh; if (!m.isMesh) return; const n = (m.material as THREE.Material).name; if (parts[n]) { m.material = parts[n]; if (/^(helm|visor)/.test(n)) this.helm.push(m); } else if (n.startsWith('MI_Hair')) this.hair.push(m); });
    this.mix = new THREE.AnimationMixer(this.model);
    for (const [k, [n, loop]] of Object.entries(CLIPS)) { const c = gltf.animations.find(a => a.name === n)!.clone(); c.tracks = c.tracks.filter(t => !t.name.endsWith('.scale')); const a = this.act[k] = this.mix.clipAction(c); if (!loop) { a.setLoop(THREE.LoopOnce, 1); a.clampWhenFinished = true; } }
    this.root.updateMatrixWorld(true);
    // how a pistol sits in each hand, measured in the bind pose
    const grab = gltf.animations.find(a => a.name === 'Pistol_Aim_Neutral')!;
    for (const s of [1, -1] as const) {
      const n = s > 0 ? 'l' : 'r', up = this.bones['upperarm_' + n], lo = this.bones['lowerarm_' + n], hand = this.bones['hand_' + n], P = (o: THREE.Object3D) => o.getWorldPosition(V()), pu = P(up), pl = P(lo), ph = P(hand), f = ph.clone().sub(pl).normalize(), fr = V().set(0, 0, 1).applyQuaternion(this.model.getWorldQuaternion(Qn()));
      const M = new THREE.Matrix4().makeBasis(fr.clone().cross(f.clone().negate()).normalize(), fr, f.clone().negate()), G = Qn().setFromRotationMatrix(M), H = hand.getWorldQuaternion(Qn()), off = H.clone().invert().multiply(G), hs = hand.getWorldScale(V()).x;
      const gp = ph.clone().addScaledVector(f, .088).addScaledVector(V().set(0, -1, 0), .022).addScaledVector(fr, -.012), grip = gp.sub(ph).applyQuaternion(H.clone().invert());
      const g = gun.clone(true); g.traverse(o => { (o as THREE.Mesh).castShadow = true; o.frustumCulled = false; }); const holder = new THREE.Group(); holder.quaternion.copy(off); holder.position.copy(grip).divideScalar(hs); holder.scale.setScalar(1 / hs); g.position.set(0, .012, 0); holder.add(g); const tip = new THREE.Object3D(); tip.position.set(0, .078, -.30); holder.add(tip); hand.add(holder);
      const fingers: Arm['fingers'] = []; for (const t of grab.tracks) { const [bn, prop] = t.name.split('.'); if (prop === 'quaternion' && /^(index|middle|ring|pinky|thumb)/.test(bn) && bn.endsWith('_r')) { const q = Qn().fromArray(Array.from(t.values).slice(0, 4)); if (s > 0) { q.y *= -1; q.z *= -1; } fingers.push({ b: this.bones[bn.slice(0, -1) + n], q }); } }   // the clip only closes the right hand well, so the left one mirrors it
      this.arms.push({ s, up, lo, hand, a: pu.distanceTo(pl), b: pl.distanceTo(ph), gun: holder, off, grip, tip, w: 0, fingers });
    }
    let cloth: THREE.Material | null = null; this.model.traverse(o => { const m = (o as THREE.Mesh).material as THREE.MeshStandardMaterial; if (m?.name === 'scarf') cloth = m; });
    for (const side of [0, 1]) { const n = 9, g = new THREE.BufferGeometry(), I: number[] = []; for (let i = 0; i < n - 1; i++) for (let k = 0; k < 4; k++) { const o = i * 5 + k; I.push(o, o + 1, o + 5, o + 1, o + 6, o + 5); } g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 15), 3).setUsage(THREE.DynamicDrawUsage)); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array(n * 15), 3)); g.setIndex(I); const mt = (cloth! as THREE.MeshStandardMaterial).clone(); mt.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, mt); mesh.frustumCulled = false; mesh.castShadow = true; scene.add(mesh); this.tail.push({ p: Array.from({ length: n }, () => V()), o: Array.from({ length: n }, () => V()), mesh, side }); }
    this.wings = new Wings(scene, this.pivot); this.play('idle', 0);
  }
  private side = 0;
  private play(k: string, fade = .14, speed = 1) { const a = this.act[k]; a.timeScale = speed; if (k === this.cur) return; const old = this.act[this.cur]; a.reset(); a.timeScale = speed; a.play(); if (old) { old.fadeOut(fade); a.fadeIn(fade); } this.cur = k; }
  onLand(v: number) { if (v > 9) this.landT = .22; }
  private pick(me: Player, dt: number) {
    const s = me.speed, st = me.state; this.landT -= dt;
    if (st === 'board') { this.play('crouch', .14); return; } if (st === 'glide') { this.play('swim', .22, 0); this.act.swim.time = .27; return; } if (st === 'slide') return this.play('slide', .1); if (st === 'roll') { this.play('roll', .06, 1.9); return; } if (st === 'dive') { this.play('swim', .10, .0); this.act.swim.time = .27; return; }
    if (st === 'belly') { this.play('swim', .1, 0); return; } if (st === 'climb') return this.play('climb', .08, 1.5); if (st === 'ledge') return this.play('fall', .1, .25); if (st === 'wall') return this.play('tuck', .1, .3); if (st === 'swim') return s > 1 || me.under && Math.abs(me.v.y) > 1.4 ? this.play('swim', .25, me.dashT > 0 ? .2 : .55 + Math.hypot(s, me.v.y) / 7.5) : this.play('float', .3);
    if (st === 'air') { if (me.spinRate) return this.play('tuck', .07); if (me.jumpKind === 'long') { this.play('jump', .1, 0); this.act.jump.time = .62; return; } if (me.v.y > 1 && !me.fp) { this.play('jump', .08, 0); this.act.jump.time = .5; return; } return this.play('fall', .2); }
    if (me.stun > 0 || this.landT > 0 && s < 2) return this.play('land', .06, 1.6);
    if (me.stance === 'prone') return this.play('swim', .22, Math.min(1, s * .75));
    if (me.stance === 'crouch') return s > .4 ? this.play('sneak', .16, clamp(s / 2.1, .5, 1.8)) : this.play('crouch', .16);
    if (s < .35) this.play('idle', .2); else if (s < 4.4) this.play('walk', .16, clamp(s / 1.75, .6, 1.9)); else if (s < 9) this.play('jog', .16, clamp(s / 6.2, .7, 1.45)); else this.play('sprint', .16, clamp(s / 9.4, .85, 1.5));
  }
  /** fpK: 0 third person … 1 first person */
  update(dt: number, me: Player, guns: Guns, p: THREE.Vector3, camera: THREE.PerspectiveCamera, aim: THREE.Vector3, fpK: number, charge: number) {
    this.pick(me, dt); this.mix.update(dt); const wild = Math.max(me.spinRate || ['dive', 'roll', 'slide'].includes(me.state) ? .8 : 0, charge, Math.sin(Math.PI * fpK), guns.recoil * .5); stir.value += (Math.min(1, wild) - stir.value) * Math.min(1, 7 * dt);
    // the helmet closes for first person, in a dive, while swimming and at high speed
    const shut = worn.value < .9 ? 0 : me.fp || me.state === 'dive' || me.state === 'glide' || me.state === 'swim' || me.state === 'board' || Math.hypot(me.v.x, me.v.y, me.v.z) > 17 ? 1 : 0, hv = helmet.value as number; helmet.value = clamp(hv + clamp(shut - hv, -dt * 2.6, dt * 5), 0, 1); for (const h of this.helm) h.visible = helmet.value > .01; for (const h of this.hair) h.visible = helmet.value < .8;
    for (const A of this.arms) A.gun.visible = worn.value > .97;
    const turn = me.fp ? 30 : 16, old = this.yaw; this.yaw += wrap(me.yaw - this.yaw) * Math.min(1, turn * dt); if (fpK > .98) this.yaw = me.yaw;
    const rate = wrap(this.yaw - old) / Math.max(dt, .001), flat = me.state === 'dive' || me.state === 'belly' || me.stance === 'prone' && me.state === 'ground' || me.state === 'swim' && me.speed > 1;
    this.lean += (clamp(rate * (me.state === 'glide' ? .52 : .035), me.state === 'glide' ? -.85 : -.22, me.state === 'glide' ? .85 : .22) * Math.min(1, me.speed / 7) - this.lean) * Math.min(1, 8 * dt);
    const lift = me.state === 'dive' ? .75 : me.state === 'glide' ? 1.0 : me.state === 'belly' || me.stance === 'prone' && me.state === 'ground' ? .20 : me.state === 'swim' ? (me.speed > 1 || me.under && Math.abs(me.v.y) > 1.4 ? 1.16 : .1) : 0; this.lift += (lift - this.lift) * Math.min(1, 14 * dt);
    const slope = me.grounded && (me.state === 'slide' || me.state === 'belly' || me.stance === 'prone') ? Math.asin(clamp(-(me.normal.x * -Math.sin(this.yaw) + me.normal.z * -Math.cos(this.yaw)), -.9, .9)) : 0, dive = me.state === 'glide' ? Math.atan2(-me.v.y, Math.max(8, me.speed)) * .8 : me.state === 'dive' ? Math.atan2(-me.v.y, Math.max(6, me.speed)) * .95 : me.under && Math.hypot(me.speed, me.v.y) > 1.2 ? Math.atan2(-me.v.y, Math.max(1.2, me.speed)) * .85 : 0;
    this.pitch += (-slope + dive - this.pitch) * Math.min(1, 12 * dt); void flat;
    const riding = me.state === 'board', aimed = guns.aimT > 0; this.side += ((riding && fpK < .5 ? aimed ? -.5 : -1.12 : 0) - this.side) * Math.min(1, 9 * dt); if (riding) { this.lean += (-me.carve * .55 - this.lean) * Math.min(1, 9 * dt); this.pitch *= Math.exp(-8 * dt); }
    this.root.position.copy(p); this.root.rotation.set(0, this.yaw + (riding ? me.trick : 0), 0); const h = me.spinRate ? .92 : me.state === 'dive' ? .75 : me.state === 'glide' ? 1.0 : me.under ? 1.1 : .1; this.pivot.position.set(0, h, 0); this.model.position.set(0, -h + this.lift, 0); this.pivot.rotation.set(0, 0, this.lean); this.model.rotation.set(0, Math.PI + this.side, 0);
    const spin = me.spin * (me.state === 'roll' ? 0 : 1); this.pivot.rotation.x = spin - this.pitch; if (fpK > .5) { this.pivot.rotation.set(0, 0, 0); this.model.position.set(0, 0, .13); }
    this.wings.update(dt, me, fpK);
    // torso looks where the pistols point
    const B = this.bones, aimYaw = Math.atan2(-aim.x, -aim.z), aimP = Math.asin(clamp(aim.y, -1, 1)), aiming = fpK > .4 || guns.aimT > 0 && !['roll', 'ledge', 'climb'].includes(me.state), tw = aiming ? clamp(wrap(aimYaw - this.yaw - this.side), -1.25, 1.25) : 0; this.twist += (tw - this.twist) * Math.min(1, 16 * dt); this.bend += ((aiming ? aimP * (fpK > .4 ? .55 : .35) : 0) - this.bend) * Math.min(1, 16 * dt);
    this.root.updateMatrixWorld(true);
    if (Math.abs(this.twist) > .01 || Math.abs(this.bend) > .01) { const q = Qn().setFromAxisAngle(V().set(0, 1, 0), this.twist * .5), right = V().set(Math.cos(aimYaw), 0, -Math.sin(aimYaw)); q.premultiply(Qn().setFromAxisAngle(right, this.bend * .5)); for (const n of ['spine_01', 'spine_03']) this.turn(B[n], q); }
    if (me.kickT > 0 && fpK < .9) { const k = Math.sin(Math.PI * Math.min(1, (.42 - me.kickT) / .36)), right = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)); this.turn(B.thigh_r, Qn().setFromAxisAngle(right, k * 1.5)); this.turn(B.calf_r, Qn().setFromAxisAngle(right, k * .15)); }
    const hide = fpK > .72 ? .0001 : 1; B.neck_01.scale.setScalar(hide);
    // arms: solved so each pistol points exactly at the target
    this.bob += dt * (me.grounded ? me.speed * 1.55 : 1.2); this.kickV += (guns.recoil - this.kickV) * Math.min(1, 40 * dt); const cq = this.cq.copy(camera.quaternion), bobA = Math.min(1, me.speed / 6) * (me.grounded ? 1 : .2);
    this.arms.forEach((A, i) => {
      const own = guns.recoil * (guns.hand === (A.s > 0 ? 1 : 0) ? .35 : 1), want = aiming ? 1 : 0; A.w += (want - A.w) * Math.min(1, (fpK > .1 ? 26 : 18) * dt); const w = Math.max(A.w, fpK > .5 ? 1 : 0);
      for (const f of A.fingers) f.b.quaternion.copy(f.q); if (w < .01) return;
      A.up.position.copy(A.up.userData.rest ??= A.up.position.clone()); A.up.updateMatrixWorld(true);
      // first person: the shoulders ride with the camera, so the arms always come in from below
      if (fpK > .5) { const at = V().set((A.s > 0 ? -1 : 1) * .235, -.40, .02).applyQuaternion(cq).add(camera.position); A.up.position.copy(A.up.parent!.worldToLocal(at)); A.up.updateMatrixWorld(true); }
      const sp = A.up.getWorldPosition(V()), G = Qn(), T = V(), side = A.s > 0 ? -1 : 1, sway = V().set(Math.sin(this.bob) * .012, -Math.abs(Math.cos(this.bob)) * .014, 0).multiplyScalar(bobA), breath = Math.sin(performance.now() * .0014 + i) * .0022;
      const tp = sp.clone().addScaledVector(aim, .47 - own * .05).add(V().set(0, .015, 0)), m4 = new THREE.Matrix4().lookAt(V(), aim, V().set(0, 1, 0)), gq = Qn().setFromRotationMatrix(m4); gq.multiply(Qn().setFromEuler(new THREE.Euler(own * .28, 0, side * -.06)));
      const off = V().set(side * (.185 - charge * .055), -.175 + breath + charge * .02 - Math.max(0, me.v.y * -.002), -.40 + own * .055).add(sway), fq = cq.clone().multiply(Qn().setFromEuler(new THREE.Euler(own * .13, side * .035, side * (-.05 + charge * .22)))), fpT = off.applyQuaternion(cq).add(camera.position);
      if (guns.locked > 0) { fpT.y -= .035; fq.multiply(Qn().setFromEuler(new THREE.Euler(.35, 0, side * -.25))); } if (me.kickT > 0) fpT.y -= .03;
      T.lerpVectors(tp, fpT, fpK); G.slerpQuaternions(gq, fq, fpK); this.solve(A, sp, T, G, w, fpK);
    });
    this.root.updateMatrixWorld(true); this.arms.forEach(A => A.tip.getWorldPosition(this.muzzles[A.s > 0 ? 0 : 1]));
    this.scarf(dt, me, fpK < .72);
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
  private scarf(dt: number, me: Player, show: boolean) {
    const nk = this.bones.neck_01, base = this.bones.spine_03.getWorldPosition(V()), q = this.bones.spine_03.getWorldQuaternion(Qn()), back = V().set(Math.sin(this.yaw), 0, Math.cos(this.yaw)), right = V().set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)), up = nk.getWorldPosition(V()).sub(base).normalize(), t = performance.now() * .001, st = Math.min(dt, 1 / 30); void q;
    for (const T of this.tail) {
      T.mesh.visible = show; if (!show) { T.p.forEach(p => p.copy(base)); T.o.forEach(p => p.copy(base)); continue; }
      const out = V().crossVectors(right, up).normalize(); if (out.dot(back) < 0 && !me.spinRate) out.negate(); const a = base.clone().addScaledVector(up, .19).addScaledVector(out, .115).addScaledVector(right, T.side ? .05 : -.045), n = T.p.length, L = T.side ? .092 : .072;
      if (T.p[0].distanceTo(a) > 3) { T.p.forEach((p, i) => p.copy(a).add(V().set(0, -i * L, 0))); T.o.forEach((p, i) => p.copy(T.p[i])); }
      for (let i = 1; i < n; i++) { const p = T.p[i], v = p.clone().sub(T.o[i]).multiplyScalar(Math.pow(.05, st)); T.o[i].copy(p); p.add(v); p.y -= 9 * st * st; p.x += (Math.sin(t * 5.1 + i * .9 + T.side) * .9 + .5) * st * st * i * .5; p.z += Math.cos(t * 4.3 + i * .8 + T.side * 2) * .8 * st * st * i * .5; }
      T.p[0].copy(a); const c = base.clone().addScaledVector(up, -.10).addScaledVector(out, .06);
      for (let k = 0; k < 5; k++) for (let i = 1; i < n; i++) { const p = T.p[i], q2 = T.p[i - 1], d = p.clone().sub(q2), l = d.length() || 1; d.multiplyScalar((l - L) / l); i === 1 ? p.sub(d) : (p.addScaledVector(d, -.5), q2.addScaledVector(d, .5)); const e = p.clone().sub(c), el = e.length(); if (el < .29) p.addScaledVector(e, (.29 - el) / (el || 1)); T.p[0].copy(a); }
      const P = T.mesh.geometry.attributes.position as THREE.BufferAttribute; for (let i = 0; i < n; i++) {   // five points across: soft folds that travel down the cloth, and an end cut at a slant
        const f = i / (n - 1), w = .030 + .036 * Math.sin(Math.min(1, f * 1.25) * 1.57), tw = Math.sin(t * 3 + i * .7) * .25, r = right.clone().addScaledVector(back, tw).normalize(), d = T.p[Math.min(n - 1, i + 1)].clone().sub(T.p[Math.max(0, i - 1)]).normalize(), nn = V().crossVectors(d, r).normalize();
        for (let k = 0; k < 5; k++) { const u = k / 2 - 1, fold = Math.cos(u * 4.2 + i * .55 + t * 2.1) * .013 * (.5 + f), slant = f === 1 ? (T.side ? u : -u) * .045 - Math.abs(Math.sin(k * 2.2)) * .012 : 0; P.setXYZ(i * 5 + k, T.p[i].x + r.x * w * u + nn.x * fold + d.x * slant, T.p[i].y + r.y * w * u + nn.y * fold + d.y * slant, T.p[i].z + r.z * w * u + nn.z * fold + d.z * slant); }
      } P.needsUpdate = true; T.mesh.geometry.computeVertexNormals();
    }
  }
}
void MOVE;
