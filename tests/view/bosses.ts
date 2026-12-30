/** Shows a guardian alone, driven by the real fight code, as a sheet of pictures: PAGE=bosses node tests/anim.mjs outdir scene, for Undertow PAGE=bosses WHO=tow. Not part of the game. */
import * as THREE from 'three/webgpu';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { World, DT, v3, V3 } from '../../src/sim/world';
import { Player } from '../../src/sim/player';
import { readMap, surface, ARENA } from '../../src/sim/terrain';
import { Colossus } from '../../src/sim/boss';
import { BossView } from '../../src/render/boss';
import { Fx } from '../../src/render/fx';
import { grade } from '../../src/render/grade';
import { scenes as nineScenes, type BossScene } from './bossscenes';
import { towScenes } from './towscenes';
import { Undertow } from '../../src/sim/undertow';
import { UndertowView } from '../../src/render/undertow';
import { blocks, TEMPLE } from '../../src/sim/level';
import { MIRROR } from '../../src/sim/terrain';
const isTow = new URLSearchParams(location.search).get('who') === 'tow', scenes: Record<string, BossScene> = isTow ? towScenes as any : nineScenes;

let W = 300, H = 300; const canvas = document.getElementById('c') as HTMLCanvasElement;
const r = new THREE.WebGPURenderer({ canvas, antialias: true, forceWebGL: true }); await r.init(); r.setPixelRatio(1); r.setSize(W, H, false); r.shadowMap.enabled = true; grade(r);
const GL = new GLTFLoader(), TL = new THREE.TextureLoader(), tex = async (u: string, srgb = false, rep = true) => { const x = await TL.loadAsync(u); if (srgb) x.colorSpace = THREE.SRGBColorSpace; if (rep) x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = 4; return x; };
const T: Record<string, THREE.Texture> = {}; const [cg] = await Promise.all([GL.loadAsync(isTow ? '/models/undertow.glb' : '/models/colossus.glb'), tex('/tex/rock_c.webp', true).then(x => { T.rock_c = x; }), tex('/tex/pebble_n.webp').then(x => { T.pebble_n = x; }), ...(isTow ? [] : ['nine_d', 'nine_n']).map(async n => { T[n] = await tex(`/tex/${n}_s.webp`); T[n].flipY = false; }), ...['puff', 'fire', 'splash'].map(async n => { T[n] = await tex(`/tex/${n}.webp`, false, false); })]);
await readMap(await (await fetch('/world/map.json')).text());
const world = await World.create(), scene = new THREE.Scene(); scene.background = new THREE.Color(.42, .50, .60);
const sun = new THREE.DirectionalLight(0xfff0d8, 4.4), rim = new THREE.DirectionalLight(0x88bbff, 1.8); scene.add(sun, sun.target, rim, rim.target, new THREE.HemisphereLight(0xcfe4ff, 0x6a5c4c, 2.6)); sun.castShadow = true; sun.shadow.mapSize.set(1536, 1536); { const c = sun.shadow.camera; c.left = c.bottom = -22; c.right = c.top = 22; c.near = 1; c.far = 120; sun.shadow.bias = -.001; sun.shadow.normalBias = .06; }
{ const e = new THREE.Scene(); e.background = new THREE.Color(.55, .65, .8); const pm = new THREE.PMREMGenerator(r); scene.environment = (await (pm as any).fromSceneAsync?.(e) ?? pm.fromScene(e)).texture; scene.environmentIntensity = .8; }
const gridTex = (() => { const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d')!; g.fillStyle = '#8f8a80'; g.fillRect(0, 0, 128, 128); g.strokeStyle = '#5a554c'; g.lineWidth = 4; g.strokeRect(0, 0, 128, 128); g.lineWidth = 1; g.strokeStyle = '#7a756a'; g.beginPath(); g.moveTo(64, 0); g.lineTo(64, 128); g.moveTo(0, 64); g.lineTo(128, 64); g.stroke(); const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; })();
if (isTow) { // the lake as a sheet of glass with lines every two metres, and the stones of the temple
  const g = new THREE.PlaneGeometry(120, 120).rotateX(-Math.PI / 2), m = new THREE.Mesh(g, new THREE.MeshStandardNodeMaterial({ map: gridTex, color: 0x5fa8b8, roughness: .3, transparent: true, opacity: .62 })); gridTex.repeat.set(60, 60); m.position.set(TEMPLE.x, MIRROR, TEMPLE.z); m.receiveShadow = true; m.renderOrder = 1; scene.add(m);
  const st = new THREE.MeshStandardNodeMaterial({ color: 0x8d8674, roughness: .9 }); for (const b of blocks) if (b.kind === 'temple' && b.y + b.h / 2 > MIRROR - 8 && Math.hypot(b.x - TEMPLE.x, b.z - TEMPLE.z) < 34) { const o = new THREE.Mesh(new THREE.BoxGeometry(b.w, b.h, b.d), st); o.position.set(b.x, b.y, b.z); o.rotation.y = b.r ?? 0; o.castShadow = o.receiveShadow = true; scene.add(o); }
} else { const n = 60, s = 1.6, P: number[] = [], U: number[] = [], I: number[] = []; for (let j = 0; j <= n; j++) for (let i = 0; i <= n; i++) { const x = ARENA.x + (i - n / 2) * s, z = ARENA.z + (j - n / 2) * s; P.push(x, surface(x, z), z); U.push(x / 2, z / 2); if (i < n && j < n) { const a = j * (n + 1) + i; I.push(a, a + n + 1, a + 1, a + 1, a + n + 1, a + n + 2); } } const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); const m = new THREE.Mesh(g, new THREE.MeshStandardNodeMaterial({ map: gridTex, roughness: .95 })); m.receiveShadow = true; scene.add(m); }
const me = new Player(world), nine: Colossus = isTow ? new Undertow(world, me) : new Colossus(world, me), tow = nine as unknown as Undertow, view: any = isTow ? new UndertowView(scene, cg.scene, T as any, false, new THREE.Object3D()) : new BossView(scene, cg.scene, T as any), fx = new Fx(scene, 260, T.rock_c, T.puff, T.fire, T.splash), cam = new THREE.PerspectiveCamera(30, 1, .1, 400);
/** the hero, two metres of red so that sizes can be judged */ const man = new THREE.Mesh(new THREE.CapsuleGeometry(.32, 1.2, 4, 10).translate(0, .92, 0), new THREE.MeshStandardNodeMaterial({ color: 0xd83a22, roughness: .6 })); man.castShadow = true; scene.add(man);
const events: string[] = []; let clock = 0; const orb = new THREE.Vector3();
function step(sc: BossScene, t: number) {
  me.hp = 100; me.dead = 0; me.safe = 1; sc.drive?.(t, nine, me); clock += DT; (world as any).time += 0; nine.step(); (world as any).w.step(); (world as any).time += DT;
  for (const e of world.events) { const p = (e as any).p as V3 | undefined; if (e.t === 'thud') { events.push('thud' + (e as any).v.toFixed(1)); if (p) fx.stomp(p, (e as any).v); } else if (e.t === 'boom') { if (p) fx.fire(p, (e as any).r); } else if (e.t === 'water') { if (isTow) view.splash(fx, p, (e as any).r, (e as any).big, clock); events.push((e as any).big ? 'SPLASH' : 'splash'); } else if (e.t === 'crush') { if (p) fx.crush(p, (e as any).r); events.push('crush'); } else if (e.t === 'bosscue') events.push((e as any).id); else if (e.t === 'bossatk') events.push('>' + (e as any).id); else if (['roar', 'bossfall', 'bossbreak', 'bossphase', 'bosswake'].includes(e.t)) events.push(e.t); } world.events.length = 0;
}
const V = new THREE.Vector3(), far = new THREE.Vector3(0, -9999, 0);
function draw(shot: boolean, sc: BossScene, o: any) {
  if (isTow) { view.update(DT, tow, fx, cam, clock, 0); if (!(o.glass ?? sc.glass)) view.solid.value = 1; view.mirror.visible = !!(o.glass ?? sc.glass); } else view.update(DT, nine, fx, cam.position); fx.update(DT, { bolts: [] } as any, { foot: far, lip: far }, cam, null, 0); man.position.set(me.p.x, me.p.y, me.p.z); if (!shot) return;
  const a = (o.fixed ?? sc.fixed ?? true ? Math.PI : nine.yaw) + (o.view ?? sc.view ?? .7), d = o.dist ?? sc.dist ?? 30, up = o.up ?? sc.up ?? .12, f = o.follow ?? sc.follow ?? true; if (f || !orb.lengthSq()) { orb.set(nine.p.x, nine.gy, nine.p.z); if (isTow) orb.lerp(new THREE.Vector3(TEMPLE.x, nine.gy, TEMPLE.z), .22); } const at = V.copy(orb); at.y += o.mid ?? sc.mid ?? 6.2; cam.fov = o.fov ?? 30; cam.aspect = W / H; cam.updateProjectionMatrix(); cam.position.set(at.x - Math.sin(a) * d * Math.cos(up), at.y + d * Math.sin(up), at.z - Math.cos(a) * d * Math.cos(up)); cam.lookAt(at); sun.position.copy(orb).add(new THREE.Vector3(24, 52, 30)); sun.target.position.copy(orb); rim.position.copy(orb).add(new THREE.Vector3(-20, 16, -30)); rim.target.position.copy(orb); r.render(scene, cam);
}
r.setAnimationLoop(() => {}); const nextFrame = () => new Promise(done => requestAnimationFrame(() => setTimeout(done)));
const out = document.createElement('canvas'), ctx = out.getContext('2d')!;
function fresh(sc: BossScene) {
  if (isTow) { me.state = 'ground'; me.suit = true; me.teleport(TEMPLE.x, MIRROR + 1.4, TEMPLE.z + 4); tow.reset(sc.rank ?? 1); tow.state = 'fight'; tow.th = Math.PI / 2; tow.ready?.(); world.events.length = 0; orb.set(0, 0, 0); return; }
  nine.reset(sc.rank ?? 1); nine.state = 'fight'; nine.p = v3(ARENA.x, 0, ARENA.z); nine.yaw = Math.PI;  me.state = 'ground'; me.suit = true; me.teleport(ARENA.x, surface(ARENA.x, ARENA.z + 16) + .05, ARENA.z + 16); world.events.length = 0; nine.body.reset(); nine.solve(); orb.set(0, 0, 0); }
async function sheet(name: string, o: any = {}) {
  const sc = scenes[name]; if (!sc) throw Error('no scene ' + name + '; have ' + Object.keys(scenes)); if (o.size) { W = o.size[0]; H = o.size[1]; r.setSize(W, H, false); }
  const from = o.from ?? sc.from ?? 0, to = o.to ?? sc.to ?? 3, every = o.every ?? sc.every ?? (to - from) / 23, n = Math.round((to - from) / every) + 1, cols = o.cols ?? 8, rows = Math.ceil(n / cols); out.width = cols * W; out.height = rows * H;
  fresh(sc); (nine as any).wait = 1e9; for (let k = 0; k < (sc.warm ?? 60); k++) { step({} as any, -1); draw(false, sc, o); } events.length = 0; sc.setup?.(nine, me, world); let k = 0, last = 0; const TT = Math.round(to * 60);
  for (let f = 0; f <= TT && k < n; f++) { const t = f * DT; if (!sc.free) (nine as any).wait = 1e9; step(sc, t); const shot = t >= from + k * every - 1e-6; draw(shot, sc, o); if (shot) { await nextFrame(); r.render(scene, cam); const x = (k % cols) * W, y = Math.floor(k / cols) * H; ctx.drawImage(canvas, x, y); ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(x, y, W, 18); ctx.fillStyle = '#fff'; ctx.font = '12px sans-serif'; ctx.fillText(`${t.toFixed(2)}s ${nine.state} ${nine.atk?.id ?? ''} ${events.slice(last).join(' ')}`, x + 5, y + 13); last = events.length; k++; } }
  return out.toDataURL('image/jpeg', .88);
}
/** numbers instead of pictures: how far a part jumps against the way it was going, how far standing feet slide, how deep fists and feet go into the ground, how far a foot is drawn from where it stands */
function measure(names: string[]) {
  if (isTow) return names.map(measureTow);
  const rows: any[] = []; for (const name of names) {
    const sc = scenes[name]; fresh(sc); (nine as any).wait = 1e9; for (let k = 0; k < (sc.warm ?? 60); k++) step({} as any, -1); sc.setup?.(nine, me, world); let a: any = null, b: any = null; const J = { cm: 0 } as any, S = { cm: 0 } as any, D = { cm: 0 } as any, L = { cm: 0 } as any, T = Math.round((sc.to ?? 3) * 60); let was: any = {};
    for (let f = 0; f <= T; f++) {
      const t = f * DT; if (!sc.free) (nine as any).wait = 1e9; step(sc, t); const c: any = {}; for (const n in nine.parts) c[n] = { ...nine.parts[n].p };
      if (a && b) for (const n in c) { const d = Math.hypot(c[n].x - 2 * a[n].x + b[n].x, c[n].y - 2 * a[n].y + b[n].y, c[n].z - 2 * a[n].z + b[n].z) * 100; if (d > J.cm) Object.assign(J, { cm: d, n, t }); } b = a; a = c;
      for (const s of ['R', 'L'] as const) { const F = nine.body.foot[s], q = c['foot' + s], far = Math.hypot(q.x - F.p.x, q.y - F.p.y, q.z - F.p.z) * 100; if (far > L.cm) Object.assign(L, { cm: far, n: s, t }); if (F.t >= 1 && was[s] && !nine.skid) { const d = Math.hypot(q.x - was[s].x, q.z - was[s].z) * 100; if (d > S.cm) Object.assign(S, { cm: d, n: s, t }); } was[s] = F.t >= 1 ? q : null;
        const Q = nine.parts['fist' + s], e = new THREE.Vector3(0, -2.2, 0).applyQuaternion(new THREE.Quaternion(Q.q.x, Q.q.y, Q.q.z, Q.q.w)).add(new THREE.Vector3(Q.p.x, Q.p.y, Q.p.z)), h = (surface(e.x, e.z) - e.y) * 100; if (h > D.cm) Object.assign(D, { cm: h, n: s, t }); }
    } const o = (x: any) => `${x.cm.toFixed(0).padStart(4)} ${(x.n ?? '').padEnd(6)}@${(x.t ?? 0).toFixed(2)}`; rows.push(`${name.padEnd(8)} jump ${o(J)} | foot slides ${o(S)} | foot off its place ${o(L)} | fist in the ground ${o(D)}`);
  } return rows;
}
/** the same for Undertow: jumps of joints, head and hands, stretched pieces of her neck, the sharpest bend, hands that slide although they hold on */
function measureTow(name: string) {
  const sc = scenes[name], N = { cm: 0 } as any, H = { cm: 0 } as any, A = { cm: 0 } as any, E = { cm: 0 } as any, B = { cm: 0 } as any, S = { cm: 0 } as any, T = Math.round((sc.to ?? 3) * 60); fresh(sc); (nine as any).wait = 1e9; for (let k = 0; k < (sc.warm ?? 60); k++) step({} as any, -1); sc.setup?.(nine, me, world); let a: any = null, b: any = null, was: any = {}; const top = (o: any, cm: number, n: any, t: number) => { if (cm > o.cm) Object.assign(o, { cm, n, t }); };
  for (let f = 0; f <= T; f++) {
    const t = f * DT; if (!sc.free) (nine as any).wait = 1e9; step(sc, t); const c: any = { head: { ...tow.parts.head.p }, handR: { ...tow.parts.handR.p }, handL: { ...tow.parts.handL.p } }; tow.spine.forEach((p, i) => { c['j' + i] = { ...p }; });
    if (a && b) for (const n in c) top(n[0] === 'j' ? N : n === 'head' ? H : A, Math.hypot(c[n].x - 2 * a[n].x + b[n].x, c[n].y - 2 * a[n].y + b[n].y, c[n].z - 2 * a[n].z + b[n].z) * 100, n, t); b = a; a = c;
    for (let i = 1; i < tow.spine.length; i++) { const p = tow.spine[i], q = tow.spine[i - 1], l = Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z); top(E, Math.abs(l - 22.4 / 13) * 100, 'j' + i, t); if (i > 1) { const o = tow.spine[i - 2], u = new THREE.Vector3(p.x - q.x, p.y - q.y, p.z - q.z), v = new THREE.Vector3(q.x - o.x, q.y - o.y, q.z - o.z); top(B, u.angleTo(v) * 57.3, 'j' + i, t); } }
    for (const s of ['R', 'L'] as const) { const h = (tow as any).long?.hold?.[s], q = tow.parts['hand' + s].p, on = h?.on && h.t >= 1 && (tow as any).long.held[s] >= 1; if (on && was[s]) top(S, Math.hypot(q.x - was[s].x, q.z - was[s].z) * 100, s, t); was[s] = on ? { ...q } : null; }
  } const o = (x: any) => `${x.cm.toFixed(0).padStart(4)} ${String(x.n ?? '').padEnd(5)}@${(x.t ?? 0).toFixed(2)}`; return `${name.padEnd(8)} neck jumps ${o(N)} | head ${o(H)} | hands ${o(A)} | stretched ${o(E)} | bend deg ${o(B)} | held hand slides ${o(S)}`;
}
/** prints an expression for every step between two times */
function trace(name: string, from: number, to: number, ex: string) { const sc = scenes[name], f = new Function('b', 'B', 't', 'me', 'return ' + ex), out: string[] = [], r2 = (k: string, v: any) => typeof v === 'number' ? +v.toFixed(3) : v; fresh(sc); (nine as any).wait = 1e9; for (let k = 0; k < (sc.warm ?? 60); k++) step({} as any, -1); sc.setup?.(nine, me, world); for (let q = 0; q <= to * 60; q++) { const t = q * DT; if (!sc.free) (nine as any).wait = 1e9; step(sc, t); if (t >= from) out.push(t.toFixed(3) + ' ' + JSON.stringify(f(nine, isTow ? (tow as any).long : nine.body, t, me), r2)); } return out; }
Object.assign(window, { trace, measure, sheet, scenes, nine, me, world, view, fx, step, THREE, surface, ARENA, r, scene, cam, ready: 1 });
