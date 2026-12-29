/** Shows the hero alone, driven by the real player code, as a sheet of pictures: node tests/anim.mjs <scene>. Not part of the game. */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { World, DT, v3 } from '../../src/sim/world';
import { Player, idle, Intent } from '../../src/sim/player';
import { Guns, noTrigger } from '../../src/sim/guns';
import { readMap, surface, waterAt } from '../../src/sim/terrain';
import { blocks } from '../../src/sim/level';
import { Hero } from '../../src/render/hero';
import { scenes, Scene as Sc } from './scenes';
import { grade } from '../../src/render/grade';

const W = 300, H = 380, canvas = document.getElementById('c') as HTMLCanvasElement;
const r = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: true }); await r.init(); r.setPixelRatio(1); r.setSize(W, H, false); r.shadowMap.enabled = true; grade(r);
const GL = new GLTFLoader(), [hg, pg] = await Promise.all([GL.loadAsync('/models/hero.glb'), GL.loadAsync('/models/pistol.glb')]); await readMap(await (await fetch('/world/map.json')).text());
const world = await World.create(), scene = new THREE.Scene(); scene.background = new THREE.Color(.36, .46, .58);
const sun = new THREE.DirectionalLight(0xfff2dd, 4.2), rim = new THREE.DirectionalLight(0x88bbff, 1.6); scene.add(sun, sun.target, rim, rim.target, new THREE.HemisphereLight(0xcfe4ff, 0x5a5044, 2.4)); sun.castShadow = true; sun.shadow.mapSize.set(1024, 1024); const sc = sun.shadow.camera; sc.left = sc.bottom = -4; sc.right = sc.top = 4; sc.near = 1; sc.far = 30; sun.shadow.bias = -.0008; sun.shadow.normalBias = .02;
{ const e = new THREE.Scene(); e.background = new THREE.Color(.6, .7, .85); const pm = new THREE.PMREMGenerator(r); scene.environment = (await (pm as any).fromSceneAsync?.(e) ?? pm.fromScene(e)).texture; scene.environmentIntensity = .7; }
const me = new Player(world), guns = new Guns(world, me), hero = new Hero(scene, hg as any, pg.scene), cam = new THREE.PerspectiveCamera(30, W / H, .05, 300), game = new THREE.PerspectiveCamera(64, 1, .06, 500);
// the ground around the place where the scene plays, with a grid of one metre
const gridTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#8d9187'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#5d6258'; g.lineWidth = 5; g.strokeRect(0, 0, 128, 128); g.lineWidth = 1; g.strokeStyle = '#7b8076'; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
const floorM = new THREE.MeshStandardNodeMaterial({ map: gridTex, roughness: .95 }), boxM = new THREE.MeshStandardNodeMaterial({ color: 0xb59a76, roughness: .9 }), waterM = new THREE.MeshStandardNodeMaterial({ color: 0x2a6d8c, roughness: .2, transparent: true, opacity: .45 }); let stage = new THREE.Group(); scene.add(stage);
function build(x0: number, z0: number) {
  scene.remove(stage); stage = new THREE.Group(); scene.add(stage); const n = 96, s = .75, P: number[] = [], U: number[] = [], I: number[] = [];
  for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = x0 + (i - n / 2) * s, z = z0 + (j - n / 2) * s; P.push(x, surface(x, z), z); U.push(x, z); if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, floorM); m.receiveShadow = true; stage.add(m);
  for (const b of blocks) if (Math.hypot(b.x - x0, b.z - z0) < 40) { const m = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), boxM); m.position.set(b.x, b.y, b.z); m.rotation.y = b.r; m.receiveShadow = m.castShadow = true; stage.add(m); }
  const wl = waterAt(x0, z0); if (wl > surface(x0, z0)) { const m = new THREE.Mesh(new THREE.PlaneGeometry(80, 80).rotateX(-Math.PI / 2), waterM); m.position.set(x0, wl, z0); stage.add(m); }
}
const events: string[] = []; let clock = 0;
function step(sc: Sc, t: number, i: Intent) {
  Object.assign(i, idle()); i.yaw = me.yaw; const tr = noTrigger(); sc.drive?.(t, i, me, tr, guns); (globalThis as any).AT = t; me.step(i); world.step(); const m = hero.muzzles, f = aim(sc, t, i); guns.step(tr, game.position, f, [v3(m[0].x, m[0].y, m[0].z), v3(m[1].x, m[1].y, m[1].z)], me.fp, 0);
  for (const e of world.events) { if (e.t === 'land') hero.onLand(e.v); if (e.t === 'move') events.push(e.name); (hero as any).on?.(e); if (e.t === 'step') events.push('.'); } world.events.length = 0;
}
const fwd = new THREE.Vector3(); let viewYaw = 0, viewPitch = 0; const aim = (sc: Sc, t: number, i: Intent) => { const a = sc.aim?.(t, me); viewYaw = a ? a[0] : me.yaw; viewPitch = a ? a[1] : -.06; i.yaw = viewYaw; return fwd.set(-Math.sin(viewYaw) * Math.cos(viewPitch), Math.sin(viewPitch), -Math.cos(viewYaw) * Math.cos(viewPitch)); };
r.setAnimationLoop(() => {}); /* skinning is refreshed once per drawn frame */ const nextFrame = () => new Promise(done => requestAnimationFrame(() => setTimeout(done)));
const out = document.createElement('canvas'), ctx = out.getContext('2d')!;
/** plays a scene and draws a picture every `every` seconds between from and to */
async function sheet(name: string, o: { from?: number; to?: number; every?: number; cols?: number; view?: number; dist?: number; up?: number; fov?: number; fixed?: boolean; only?: number } = {}) {
  const sc = scenes[name]; if (!sc) throw Error('no scene ' + name + '; have ' + Object.keys(scenes)); const from = o.from ?? sc.from ?? 0, to = o.to ?? sc.to ?? 1, every = o.every ?? sc.every ?? (to - from) / 23, n = Math.round((to - from) / every) + 1, cols = o.cols ?? 8, rows = Math.ceil(n / cols);
  out.width = cols * W; out.height = rows * H; const i = idle(); me.suit = sc.suit ?? true; me.canDash = true; sc.setup(me, world); build(me.p.x, me.p.z); events.length = 0; for (let k = 0; k < 30; k++) { step({ setup() {} } as any, -1, i); draw(false, sc, 0, o); } (hero as any).settle?.();
  sc.ready?.(me, world); events.length = 0; let k = 0, last = events.length; const T = Math.round(to * 60);
  for (let f = 0; f <= T && k < n; f++) { const t = f * DT; step(sc, t, i); const shot = t >= from + k * every - 1e-6; await draw(shot, sc, t, o); if (shot) { const x = (k % cols) * W, y = Math.floor(k / cols) * H; ctx.drawImage(canvas, x, y); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, W, 34); ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.fillText(`${t.toFixed(2)}s ${me.state}${me.grounded ? '' : ' (air)'} v${me.speed.toFixed(1)} y${me.v.y.toFixed(1)}`, x + 5, y + 14); ctx.fillText(((hero as any).says?.() ?? '') + ' ' + events.slice(last).join(' '), x + 5, y + 29); last = events.length; k++; } }
  return out.toDataURL('image/jpeg', .88);
}
const pos = new THREE.Vector3();
async function draw(shot: boolean, sc: Sc, t: number, o: any) {
  pos.set(me.p.x, me.p.y, me.p.z); aim(sc, t, idle()); game.position.copy(pos).add(new THREE.Vector3(0, 1.6, 0)).addScaledVector(fwd, me.fp ? .05 : -4.5); game.rotation.set(viewPitch, viewYaw, 0, 'YXZ'); game.updateMatrixWorld(true); hero.update(DT, me, guns, pos, game, fwd, me.fp ? 1 : 0, guns.charge); clock += DT; if (!shot) return;
  const base = o.fixed || sc.fixed ? (sc.heading ?? 0) : me.yaw, a = base + (o.view ?? sc.view ?? Math.PI / 2), d = o.dist ?? sc.dist ?? 4.6, up = o.up ?? sc.up ?? .35; cam.fov = o.fov ?? 30; cam.updateProjectionMatrix(); cam.position.set(pos.x - Math.sin(a) * d * Math.cos(up * .5), pos.y + .95 + up * d * .45, pos.z - Math.cos(a) * d * Math.cos(up * .5)); if (o.fp) { cam.fov = 78; cam.updateProjectionMatrix(); cam.position.copy(game.position); cam.quaternion.copy(game.quaternion); } else cam.lookAt(pos.x, pos.y + .92, pos.z); sun.position.copy(pos).add(new THREE.Vector3(5, 11, 4)); sun.target.position.copy(pos); rim.position.copy(pos).add(new THREE.Vector3(-5, 4, -7)); rim.target.position.copy(pos); await nextFrame(); r.render(scene, cam);
}
Object.assign(window, { sheet, me, hero, world, scenes, THREE, guns, ready: 1 });
