/** Shows the hero alone, driven by the real player code, as a sheet of pictures: node tests/anim.mjs <scene>. Not part of the game. */
import * as THREE from 'three/webgpu'; import RAPIER from '@dimforge/rapier3d-compat';
import { World, DT, v3, G_WORLD } from '../../src/sim/world';
import { Player, idle, Intent } from '../../src/sim/player';
import { Guns, noTrigger } from '../../src/sim/guns';
import { readMap, surface, waterAt, normalAt } from '../../src/sim/terrain';
import { blocks } from '../../src/sim/level';
import { Hero } from '../../src/render/hero';
import { scenes, Scene as Sc } from './scenes';
import { grade } from '../../src/render/grade';
import { bytes, model, texture } from '../../src/files'; import { Plasma } from '../../src/render/plasma';

const W = 300, H = 380, canvas = document.getElementById('c') as HTMLCanvasElement;
const r = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: true }); await r.init(); r.setPixelRatio(1); r.setSize(W, H, false); r.shadowMap.enabled = true; grade(r);
const [hg, pg, plasmaT] = await Promise.all([model('hero'), model('nova'), texture('plasma')]); readMap(await bytes('world/map.dn'));
const world = await World.create(), scene = new THREE.Scene(); scene.background = new THREE.Color(.36, .46, .58);
const sun = new THREE.DirectionalLight(0xfff2dd, 4.2), rim = new THREE.DirectionalLight(0x88bbff, 1.6); scene.add(sun, sun.target, rim, rim.target, new THREE.HemisphereLight(0xcfe4ff, 0x5a5044, 2.4)); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = sc.bottom = -4; sc.right = sc.top = 4; sc.near = 1; sc.far = 30; sun.shadow.bias = -.0008; sun.shadow.normalBias = .02;
{ const e = new THREE.Scene(); e.background = new THREE.Color(.6, .7, .85); const pm = new THREE.PMREMGenerator(r); scene.environment = (await (pm as any).fromSceneAsync?.(e) ?? pm.fromScene(e)).texture; scene.environmentIntensity = .7; }
const me = new Player(world), guns = new Guns(world, me), moves = /* all of them, not only those of the game */ await fetch('/assets/anim/moves.json').then(r => r.ok ? r.json() : null).catch(() => null), plasma = new Plasma(scene, plasmaT, true), hero = new Hero(scene, hg as any, pg.scene, plasma, moves), cam = new THREE.PerspectiveCamera(30, W / H, .05, 300), game = new THREE.PerspectiveCamera(64, 1, .06, 500);
// the ground around the place where the scene plays, with a grid of one metre
const gridTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#8d9187'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#5d6258'; g.lineWidth = 5; g.strokeRect(0, 0, 128, 128); g.lineWidth = 1; g.strokeStyle = '#7b8076'; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
const floorM = new THREE.MeshStandardNodeMaterial({ map: gridTex, roughness: .95 }), boxM = new THREE.MeshStandardNodeMaterial({ color: 0xb59a76, roughness: .9 }), waterM = new THREE.MeshStandardNodeMaterial({ color: 0x2a6d8c, roughness: .2, transparent: true, opacity: .45 }); let stage = new THREE.Group(); scene.add(stage);
let extra: { c: RAPIER.Collider; b: number[] }[] = [];
function boxes(l: Sc['boxes']) { for (const e of extra) world.w.removeCollider(e.c, false); const y = surface(-14, 14); extra = (l ?? []).map(([x, z, b, h, w, d]) => ({ c: world.w.createCollider(RAPIER.ColliderDesc.cuboid(w / 2, h / 2, d / 2).setTranslation(x, y + b + h / 2, z).setCollisionGroups(world.w.getCollider(0)?.collisionGroups() ?? 0xffffffff)), b: [x, y + b + h / 2, z, w, h, d] })); }
function build(x0: number, z0: number) {
  scene.remove(stage); stage = new THREE.Group(); scene.add(stage); const n = 96, s = .75, P: number[] = [], U: number[] = [], I: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + (i - n / 2) * s, z = z0 + (j - n / 2) * s; P.push(x, surface(x, z), z); U.push(x, z); if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, floorM); m.receiveShadow = true; stage.add(m);
  for (const b of blocks) if (Math.hypot(b.x - x0, b.z - z0) < 40) { const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), boxM); m.position.set(b.x, b.y, b.z); m.rotation.y = b.r; m.receiveShadow = m.castShadow = true; stage.add(m); }
  for (const { b } of extra) { const m = new THREE.Mesh(new THREE.BoxGeometry(b[3], b[4], b[5]), boxM); m.position.set(b[0], b[1], b[2]); m.receiveShadow = m.castShadow = true; stage.add(m); }
  const wl = waterAt(x0, z0); if (wl > surface(x0, z0)) { const m = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), waterM); m.position.set(x0, wl, z0); stage.add(m); }
}
const events: string[] = []; let clock = 0;
function step(sc: Sc, t: number, i: Intent) {
  Object.assign(i, idle()); i.yaw = me.yaw; const tr = noTrigger(); sc.drive?.(t, i, me, tr, guns); (globalThis as any).AT = t; const a0 = sc.aim?.(t, me); if (a0) i.yaw = a0[0]; me.aiming = guns.aimT > 0; me.step(i); world.step(); const m = hero.muzzles, f = aim(sc, t, i); guns.step(tr, game.position, f, m.map(p => v3(p.x, p.y, p.z)), me.fp, 0);
  for (const e of world.events) { if (e.t === 'move') events.push(e.name); hero.on(e, me); if (e.t === 'step') events.push('.'); } world.events.length = 0;
}
const fwd = new THREE.Vector3(); let viewYaw = 0, viewPitch = 0; const aim = (sc: Sc, t: number, i: Intent) => { const a = sc.aim?.(t, me); viewYaw = a ? a[0] : me.yaw; viewPitch = a ? a[1] : -.06; i.yaw = viewYaw; return fwd.set(-Math.sin(viewYaw) * Math.cos(viewPitch), Math.sin(viewPitch), -Math.cos(viewYaw) * Math.cos(viewPitch)); };
r.setAnimationLoop(() => {}); /* skinning is refreshed once per drawn frame */ const nextFrame = () => new Promise(done => requestAnimationFrame(() => setTimeout(done)));
const out = document.createElement('canvas'), ctx = out.getContext('2d')!;
/** nothing is left over from the scene before */
function fresh() { const a = me as any; delete a.another; me.setFp(false); me.hp = 100; me.dead = me.safe = me.dashT = me.kickT = me.kicks = me.stun = me.spin = me.spinRate = me.airTime = 0; me.stance = 'stand'; me.h = 0; a.resize(1.8); me.guard = false; me.shield = 1; me.broken = 0; me.prep = me.brake = me.turnT = 0; a.buffer = a.coyote = a.chain = a.lockAir = a.noGrab = a.slideCool = a.jet = 0; a.dashUsed = a.diveUsed = me.under = me.aloft = false; me.trick = a.trickR = me.carve = me.load = 0; me.jumpKind = ''; me.kick = ''; me.kickAt = me.stomped = 9; a.after = ''; a.wantKick = 0; me.gait = .62; me.state = 'ground'; world.events.length = 0; }
/** plays a scene and draws a picture every `every` seconds between from and to */
async function sheet(name: string, o: { from?: number; to?: number; every?: number; cols?: number; view?: number; dist?: number; up?: number; fov?: number; fixed?: boolean; only?: number } = {}) {
  const sc = scenes[name]; if (!sc) throw Error('no scene ' + name + '; have ' + Object.keys(scenes)); const from = o.from ?? sc.from ?? 0, to = o.to ?? sc.to ?? 1, every = o.every ?? sc.every ?? (to - from) / 23, n = Math.round((to - from) / every) + 1, cols = o.cols ?? 8, rows = Math.ceil(n / cols);
  out.width = cols * W; out.height = rows * H; const i = idle(); me.suit = sc.suit ?? true; me.canDash = true; fresh(); boxes(sc.boxes); sc.setup(me, world); build(me.p.x, me.p.z); events.length = 0; for (let k = 0; k < 30; k++) { step({ setup() {} } as any, -1, i); draw(false, sc, 0, o); } hero.body.reset(me);
  sc.ready?.(me, world); events.length = 0; let k = 0, last = events.length; const T = Math.round(to * 60);
  for (let f = 0; f <= T && k < n; f++) { const t = f * DT; step(sc, t, i); const shot = t >= from + k * every - 1e-6; await draw(shot, sc, t, o); if (shot) { const x = (k % cols) * W, y = Math.floor(k / cols) * H; ctx.drawImage(canvas, x, y); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, W, 34); ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.fillText(`${t.toFixed(2)}s ${me.state}${me.grounded ? '' : ' (air)'} v${me.speed.toFixed(1)} y${me.v.y.toFixed(1)}`, x + 5, y + 14); ctx.fillText(hero.says() + ' ' + events.slice(last).join(' '), x + 5, y + 29); last = events.length; k++; } }
  return out.toDataURL('image/jpeg', .88);
}
const pos = new THREE.Vector3();
async function draw(shot: boolean, sc: Sc, t: number, o: any) {
  pos.set(me.p.x, me.p.y, me.p.z); aim(sc, t, idle()); game.position.copy(pos).add(new THREE.Vector3(0, 1.6, 0)).addScaledVector(fwd, me.fp ? .05 : -4.5); game.rotation.set(viewPitch, viewYaw, 0, 'YXZ'); game.updateMatrixWorld(true); hero.update(DT, me, guns, pos, game, fwd, me.fp ? 1 : 0, guns.charge); plasma.update(DT); clock += DT; if (!shot) return;
  const base = o.fixed || sc.fixed ? (sc.heading ?? 0) : me.yaw, a = base + (o.view ?? sc.view ?? Math.PI / 2), d = o.dist ?? sc.dist ?? 4.6, up = o.up ?? sc.up ?? .35; cam.fov = o.fov ?? 30; cam.updateProjectionMatrix(); cam.position.set(pos.x - Math.sin(a) * d * Math.cos(up * .5), pos.y + .95 + up * d * .45, pos.z - Math.cos(a) * d * Math.cos(up * .5)); if (o.fp) { cam.fov = 78; cam.updateProjectionMatrix(); cam.position.copy(game.position); cam.quaternion.copy(game.quaternion); } else cam.lookAt(pos.x, pos.y + .92, pos.z); sun.position.copy(pos).add(new THREE.Vector3(5, 11, 4)); sun.target.position.copy(pos); rim.position.copy(pos).add(new THREE.Vector3(-5, 4, -7)); rim.target.position.copy(pos); await nextFrame(); r.render(scene, cam);
}
/** clips as they are, one row each: names of clips in the model file or in the recordings */
async function raw(names: string[], cols = 10, view = Math.PI / 2, rec: any = null) {
  const M = await import('../../src/render/motion'), rig = new M.Rig(hero.model), bones = M.NAMES.map(n => hero.model.getObjectByName(n) as THREE.Bone), all: any = rec === 'made' ? (await import('../../src/render/moves')).build(new (await import('../../src/render/keys')).Builder(rig)) : rec ? M.readClips(rig, rec) : null, o = M.pose(); if (names[0] === 'all' && all) names = Object.keys(all); out.width = cols * W; out.height = names.length * H; stage.visible = false; const info: string[] = [];
  for (let j = 0; j < names.length; j++) { const [nm, a = 0, b = 1e9] = names[j].split(':') as any, c = all?.[nm] ?? hero.body.C[nm] ?? M.fromGltf(rig, (hg as any).animations, nm, nm, /Loop/.test(nm), +a, +b); info.push(`${nm} ${c.dur.toFixed(2)}s speed ${c.speed.toFixed(2)} ${JSON.stringify(c.marks)}`);
    for (let k = 0; k < cols; k++) { const t = c.dur * k / (c.loop ? cols : cols - 1); M.sample(c, t, o); hero.root.position.set(0, 0, 0); hero.root.rotation.set(0, 0, 0); (hero as any).pivot.position.set(0, 0, 0); (hero as any).pivot.rotation.set(0, 0, 0); hero.model.position.set(0, 0, 0); hero.model.rotation.set(0, Math.PI, 0); M.wear(o, bones); hero.root.updateMatrixWorld(true);
      cam.fov = 30; cam.updateProjectionMatrix(); cam.position.set(-Math.sin(view) * 4.8, 1.5, -Math.cos(view) * 4.8); cam.lookAt(0, .92, 0); sun.position.set(5, 11, 4); sun.target.position.set(0, 0, 0); rim.position.set(-5, 4, -7); rim.target.position.set(0, 0, 0); await nextFrame(); r.render(scene, cam); ctx.drawImage(canvas, k * W, j * H); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(k * W, j * H, W, 18); ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.fillText(`${nm} ${t.toFixed(2)}`, k * W + 5, j * H + 14); } }
  stage.visible = true; return { url: out.toDataURL('image/jpeg', .85), info };
}
/** Numbers instead of pictures: how far a joint jumps from one picture to the next (seen from the body, and against the way it was going), how far standing feet slide, and what the body costs */
async function measure(names: string[], o: { more?: number } = {}) {
  const { NAMES } = await import('../../src/render/motion'), bones = NAMES.map(n => hero.model.getObjectByName(n) as THREE.Bone), v = new THREE.Vector3(), rows: any[] = [], tops: any[] = []; let cost = 0, frames = 0; stage.visible = false;
  for (const name of names) {
    const sc = scenes[name], i = idle(), T = Math.round((sc.to ?? 1) * 60); me.suit = sc.suit ?? true; me.canDash = true; fresh(); boxes(sc.boxes); sc.setup(me, world); for (let k = 0; k < 30; k++) { step({ setup() {} } as any, -1, i); draw(false, sc, 0, o); } hero.body.reset(me); sc.ready?.(me, world);
    let a: number[][] = [], b: number[][] = [], jump = { cm: 0 } as any, move = { cm: 0 } as any, slide = 0, slid = 0, stood = 0, worst = { v: 0 } as any, was: any[] = [];
    for (let f = 0; f <= T; f++) {
      const t = f * DT, before = { ...me.p }; step(sc, t, i); await draw(false, sc, t, o); hero.root.updateMatrixWorld(true); const c = bones.map(x => { x.getWorldPosition(v); return [v.x - me.p.x, v.y - me.p.y, v.z - me.p.z]; }), far = Math.hypot(me.p.x - before.x, me.p.y - before.y, me.p.z - before.z) > 2;
      if (far) a = b = []; if (a.length) c.forEach((x, k) => { const d = Math.hypot(...x.map((q, j) => q - 2 * a[k][j] + (b[k] ?? a[k])[j])) * 100, m = Math.hypot(...x.map((q, j) => q - a[k][j])) * 100; if (b.length && d > jump.cm) jump = { cm: d, joint: NAMES[k], t, on: hero.says() }; if (m > move.cm) move = { cm: m, joint: NAMES[k], t, on: hero.says() }; if (b.length && d > 9) tops.push({ cm: +d.toFixed(1), scene: name, joint: NAMES[k], t: +t.toFixed(3), on: hero.says() }); }); b = a; a = c;
      // feet: the lower one of heel and ball, while it is on the floor
      [[16, 17], [20, 21]].forEach(([q, w], s) => { bones[w].getWorldPosition(v); const p = v.clone(), h = world.ray(v3(p.x, p.y + .5, p.z), v3(0, -1, 0), 1.2, G_WORLD, me.body), y = h ? p.y - (p.y + .5 - h.t) : 9; bones[q].getWorldPosition(v); const on = me.grounded && me.state === 'ground' && me.stance !== 'prone' && y < .081 && !['skid', 'roll'].some(n => hero.says().startsWith(n)), old = was[s]; if (on && old) { const d = Math.hypot(p.x - old.x, p.z - old.z) / DT; slid += d; stood++; if (d > worst.v) worst = { v: d, t, on: hero.says() }; } was[s] = on ? p : null; });
      frames++; cost += (hero.body as any).ms ?? 0;
    }
    rows.push({ scene: name, jump: +jump.cm.toFixed(1), joint: jump.joint, at: +(jump.t ?? 0).toFixed(2), on: jump.on, move: +move.cm.toFixed(1), slide: +(stood ? slid / stood : 0).toFixed(2), most: +worst.v.toFixed(2), when: +(worst.t ?? 0).toFixed(2), in: worst.on }); void slide;
  }
  stage.visible = true; return { rows, tops: tops.sort((x, y) => y.cm - x.cm).slice(0, 60) };
}
/** time for one update of the body, in milliseconds */
function cost(name = 'run', n = 3000) { const sc = scenes[name], i = idle(); fresh(); sc.setup(me, world); for (let k = 0; k < 40; k++) step(sc, k * DT + .5, i); const V = (hero as any).view, t = performance.now(); for (let k = 0; k < n; k++) { me.gait = (k * .023) % 1; hero.body.update(DT, me, me.p, V); } return (performance.now() - t) / n; }
Object.assign(window, { raw, sheet, measure, cost, step, draw, fresh, idle, DT, surface, waterAt, normalAt, boxes, me, hero, world, scenes, THREE, guns, ready: 1 });
