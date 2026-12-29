import * as THREE from 'three/webgpu';
import { pass, uniform, vec4, mix, float, mrt, output, normalView, screenUV, smoothstep, length, time } from './render/tsl';
import { CSMShadowNode } from 'three/examples/jsm/csm/CSMShadowNode.js';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js';
import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { QUALITY, QualityName, SWITCH_TIME, TITLE, MOVE } from './config';
import { settings, save, isTouch, ACTIONS, DEFAULT_KEYS, Action } from './settings';
import { t, setLang, has, Key } from './i18n';
import { World, DT, v3, G_WORLD } from './sim/world';
import { Player, idle, wrap } from './sim/player';
import { Guns, noTrigger } from './sim/guns';
import { snowAt, grassAt, riverAt, SEA, surface, waterAt, readMap } from './sim/terrain';
import { START, checkpoints } from './sim/level';
import { Input, touchControls } from './input';
import { Sound } from './audio';
import { loadSky, buildSky, SUN } from './render/sky';
import { Ground, buildBlocks } from './render/ground';
import { grade } from './render/grade';
import { slim } from './render/slim';
import { casts, maskMap } from './render/shadows';
import { buildYard, Embers } from './render/yard';
import { buildGrass, buildTrees, buildRocks, Field, center, pushers } from './render/plants';
import { buildFalls, ring } from './render/water';
import { Trample } from './render/trample';
import { Props } from './render/props';
import { Fx } from './render/fx';
import { Hero } from './render/hero';
import { Buddy } from './render/buddy';
import { Colossus } from './sim/boss';
import { BossView } from './render/boss';
import { ARENA } from './sim/terrain'; import type { Mood } from './music';
import { Opening } from './render/story';
import { BUDDY } from './sim/level';

const $ = (id: string) => document.getElementById(id)!, canvas = $('c') as HTMLCanvasElement, q = QUALITY[settings.quality] ?? QUALITY.phone;
setLang(settings.lang); $('title').textContent = TITLE; document.body.classList.toggle('touch', isTouch); document.body.classList.add('third');
const body = $('body'); body.innerHTML = `<p class="note"></p><div id="bar"><i></i></div>`; body.querySelector('.note')!.textContent = t('loading');
let done = 0; const total = 24, tick = <T,>(p: Promise<T>) => p.then(v => { done++; const b = document.querySelector('#bar i') as HTMLElement; if (b) b.style.width = done / total * 100 + '%'; return v; });
const wait = () => new Promise(r => setTimeout(r));

async function boot() {
  const force = new URLSearchParams(location.search).has('webgl');
  const renderer = new THREE.WebGPURenderer({ canvas, antialias: !q.bloom, forceWebGL: force, powerPreference: 'high-performance' }); await renderer.init();
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; grade(renderer);
  const TL = new THREE.TextureLoader(), GL = new GLTFLoader(), tex = async (u: string, srgb = false, rep = true) => { const x = await TL.loadAsync(u); if (srgb) x.colorSpace = THREE.SRGBColorSpace; if (rep) x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = q.detail ? 8 : 4; return x; };
  // the built game keeps models as text files, because some hosts refuse .glb
  const model = async (n: string) => { if (!import.meta.env.PROD) return GL.loadAsync(`models/${n}.glb`); const s = atob((await (await fetch(`models/${n}.json`)).json()).b), a = new Uint8Array(s.length); for (let i = 0; i < a.length; i++) a[i] = s.charCodeAt(i); return GL.parseAsync(a.buffer, ''); };
  const T: Record<string, THREE.Texture> = {}, models: Record<string, any> = {}, C = ['rock_c', 'grass_c', 'pebble_c', 'wood_c', 'floor_c', 'debris_c'], N = ['boss_d', 'boss_n', 'rock_n', 'grass_n', 'pebble_n', 'wood_n', 'floor_n'];
  const wP = tick(fetch('world/map.json').then(r => r.text()).then(readMap).then(() => World.create()));
  await Promise.all([...C.map(async n => { T[n] = await tick(tex(`tex/${n}.webp`, true)); }), ...N.map(async n => { T[n] = await tick(tex(`tex/${n}.webp`)); }), ...['fir', 'jaca', 'island', 'palm'].map(async n => { T[n] = await tick(tex(`tex/${n}.webp`, true, false)); T[n].flipY = n === 'fir'; }), tick(tex('tex/puff.webp', false, false)).then(x => { T.puff = x; }), tick(tex('tex/fire.webp', false, false)).then(x => { T.fire = x; }), tick(loadSky(u => TL.loadAsync(u))), ...['hero', 'pistol', 'boulder_01', 'coast_rocks_05', 'colossus', 'yard', 'pod', 'flora'].map(async n => { models[n] = await tick(model(n)); })]);
  if (!q.detail) { await slim(models.hero.scene, .42, .004); await slim(models.colossus.scene, .6, .003); await slim(models.pod.scene, .4, .004); }
  const world = await wP; await wait();

  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(68, 1, .06, 24000), clock = uniform(0), trample = new Trample();
  const { sun, light } = buildSky(scene, renderer); const land = new Ground(scene, T, q.detail, trample, clock, q.cells, q.near), field = new Field(); buildBlocks(scene, T); buildYard(scene, models.yard.scene, T); tick(wait()); await wait();
  const meadow = buildGrass(scene, T, q, trample, field), forest = buildTrees(scene, T, q.trees, q.reach, q.most, models.flora.scene), stones = buildRocks(scene, { boulder_01: models.boulder_01.scene, coast_rocks_05: models.coast_rocks_05.scene }, q.detail ? 210 : 130), falls = buildFalls(scene, T); tick(wait()); await wait();
  sun.castShadow = true; sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.camera.near = 1; sun.shadow.camera.far = 420; sun.shadow.bias = -.0004; sun.shadow.normalBias = .05; sun.shadow.radius = 2.5; maskMap(sun.shadow.camera.layers, 0);
  // two or three shadow maps, sharp near the player and wide around the yard, blended into each other
  const csm = new CSMShadowNode(sun, { cascades: q.cascades, maxFar: q.shadowRange, mode: 'custom', lightMargin: 120, customSplitsCallback: (_n: number, _a: number, _f: number, t: number[]) => { t.push(...(q.cascades === 2 ? [.2, 1] : [.09, .32, 1])); } } as any) as any; csm.fade = true; (sun.shadow as any).shadowNode = csm; let csmFov = 0;
  const me = new Player(world), guns = new Guns(world, me), props = new Props(scene, T, world), fx = new Fx(scene, q.drops, T.rock_c, T.puff, T.fire), hero = new Hero(scene, models.hero, models.pistol.scene), buddy = new Buddy(scene, q.detail ? 20 : 12), boss = new Colossus(world, me), bossV = new BossView(scene, models.colossus.scene, T), embers = new Embers(scene, T.fire, T.puff), snd = new Sound(), inp = new Input(canvas, isTouch);
  casts(hero.root, () => true); casts(scene, m => !q.detail && /Barrel|tyre|windows|pipes|compressor|barrier|rust|trim/.test(m.name));

  // ---- picture: glow, contact shadows and a light grade
  let pipe: THREE.RenderPipeline | null = null; const hurt = uniform(0);
  if (q.bloom) {
    pipe = new THREE.RenderPipeline(renderer); const p = pass(scene, camera, { samples: 4 }) as any; let col: any;
    if (q.ao) { p.setMRT(mrt({ output, normal: normalView })); const a = ao(p.getTextureNode('depth'), p.getTextureNode('normal'), camera) as any; a.resolutionScale = .5; a.radius.value = .5; col = p.getTextureNode('output'); col = vec4(col.rgb.mul(mix(float(1), a.getTextureNode().r, .75)), 1); } else col = p.getTextureNode('output');
    const b = bloom(p.getTextureNode('output'), .32, .5, 1.6) as any; col = col.add(b); const v = smoothstep(1.05, .35, length(screenUV.sub(.5)).mul(1.25)); pipe.outputNode = vec4(col.rgb.mul(v.mul(.22).add(.78)), 1); void hurt;
  }
  const size = () => { const w = innerWidth, h = innerHeight; renderer.setPixelRatio(Math.min(devicePixelRatio, q.scale) * dyn); renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }; let dyn = 1; size(); addEventListener('resize', size);

  // ---- progress that stays: beaten ranks and checkpoints
  const prog = { v: 2, suit: false, rank: 0, reached: [4] as number[], at: 4 }; try { const o = JSON.parse(localStorage.getItem('dn-save') ?? '{}'); if (o.v === 2) Object.assign(prog, o); else if (o.rank) { prog.rank = o.rank; prog.suit = true; } } catch { /* storage can be blocked */ } prog.reached.forEach(k => me.reached.add(k)); me.canDash = prog.rank > 0; boss.reset(Math.min(5, prog.rank + 1)); let later = 0;
  const keep = () => { prog.reached = [...me.reached]; try { localStorage.setItem('dn-save', JSON.stringify(prog)); } catch { /* fine */ } };
  const story = new Opening(scene, buddy, (m, d) => snd.buddy(m, d, m === 'suit' || m === 'drop' ? undefined : buddy.root.position), models.pod.scene); me.suit = prog.suit; prog.suit ? story.end() : story.begin();
  { const c = checkpoints[prog.at] ?? checkpoints[4]; if (prog.suit || prog.at !== 4) me.teleport(c[0] + 1.4, surface(c[0] + 1.4, c[1] + 1.4) + .1, c[1] + 1.4); }
  const goal = () => !prog.suit ? null : !prog.rank && !boss.active ? (Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z) > 60 ? { x: ARENA.x, y: ARENA.y + 9, z: ARENA.z } : null) : null, mark = new THREE.Vector3();
  const mood = (): Mood => { const s = boss.state, d = Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z); return s === 'gone' ? 'off' : s === 'dead' ? 'end' : s === 'sleep' ? (d < 85 ? 'sleep' : 'off') : s === 'wake' ? 'wake' : ('p' + Math.min(2, boss.phase)) as Mood; };
  { const g = $('boss').children[1]; g.innerHTML = '<i><u></u></i>'.repeat(9); }

  // ---- state of the view
  let yaw = START.yaw, pitch = -.06, fpK = 0, dist = 4.6, eyeH = 1.66, acc = 0, playing = false, freeze = false, last = performance.now(), slow = 0, zoom = 0, dark = 0, tick2 = 0, hintT = 0, trickT = 0, hitT = 0; const prev = v3(me.p.x, me.p.y, me.p.z), pos = new THREE.Vector3(), eye = new THREE.Vector3(), back = new THREE.Vector3(), look = new THREE.Vector3(), fwd = new THREE.Vector3(), camAt = new THREE.Vector3(me.p.x, me.p.y + 1.5, me.p.z), chg = [new THREE.Vector3(), new THREE.Vector3()], intent = idle();
  const dirOf = (y: number, p: number, o: THREE.Vector3) => o.set(-Math.sin(y) * Math.cos(p), Math.sin(p), -Math.cos(y) * Math.cos(p));
  const trick = (k: Key) => { const e = $('trick'); e.textContent = t(k); e.classList.add('on'); trickT = 1.1; };
  const hint = (k: Key, s = 9) => { $('hint').textContent = t(k); $('hint').style.opacity = '1'; hintT = s; };

  const W = fx.weight;
  function events() {
    for (const e of world.events) switch (e.t) {
      case 'shot': fx.shot(e.p, e.d, e.kind); snd.shot(e.kind, e.hand); break;
      case 'hit': fx.hit(e.p, e.n, e.kind, e.target); snd.hit(e.target, e.p); if (e.target) hitT = .13; if (boss.active && Math.hypot(e.p.x - boss.p.x, e.p.z - boss.p.z) < 9 && e.p.y - boss.p.y > .5) bossV.scorch(e.p, e.kind === 'charge' ? 1.3 : e.kind === 'third' ? .3 : .55); if (e.p.y < waterAt(e.p.x, e.p.z) + .2) ring(e.p.x, e.p.z, clock.value, .5); break;
      case 'break': fx.splinter(e.p); snd.break(e.p); break; case 'dronedown': fx.boom(e.p); snd.drone(e.p); break;
      case 'blast': fx.blast(e.p, e.d, e.power); snd.blast(e.power); break; case 'kick': snd.kick(e.hit); if (e.hit) { W.add(.3); W.stop(50); } break;
      case 'jump': snd.jump(e.n); if (e.n) fx.puff(me.p, 4, dustC(), .5, .5, 2, .5); break;
      case 'land': hero.onLand(e.v); snd.land(e.v); if (e.v > 7) { fx.puff(me.p, Math.min(12, e.v * .6), dustC(), .65, .7, 3, .7); trample.stamp(me.p.x, me.p.z, .42, .9); if (!me.fp) W.add(Math.min(.55, (e.v - 6) * .035)); } break;
      case 'move': snd.whoosh(true); { const k = has('m_' + e.name) ? 'm_' + e.name : e.name; if (['triple', 'frontflip', 'backflip', 'sideflip', 'long', 'walljump', 'spring', 'm_dive', 'vault', 'm_roll', 'm_slide'].includes(k)) trick(k as Key); } break;
      case 'step': { const sn = snowAt(me.p.x, me.p.z) > .4, a = me.yaw, sx = Math.cos(a) * .11 * e.side, sz = -Math.sin(a) * .11 * e.side; trample.stamp(me.p.x + sx, me.p.z + sz, sn ? .19 : .24, sn ? 1 : .6); snd.step(me.p.y < waterAt(me.p.x, me.p.z) + .1 ? 'wet' : sn ? 'snow' : grassAt(me.p.x, me.p.z) > .35 && me.p.y < surface(me.p.x, me.p.z) + .15 ? 'grass' : 'rock', me.speed); if (me.speed > 9 || sn) fx.puff(me.p, 1, dustC(), .3, .4, .8, .5); if (me.p.y < waterAt(me.p.x, me.p.z)) ring(me.p.x, me.p.z, clock.value, .5); break; }
      case 'overheat': snd.overheat(); hint('overheat', 1.4); break; case 'dry': snd.dry(); break; case 'splash': snd.splash(e.v, e.p); ring(e.p.x, e.p.z, clock.value, 1); fx.puff({ x: e.p.x, y: waterAt(e.p.x, e.p.z), z: e.p.z }, 10, [.8, .9, .95, .5], .6, 4, 2, .7); break;
      case 'switch': snd.view(e.fp); document.body.classList.toggle('third', !e.fp); if (e.fp && inp.device === 'touch') hint('tipTouchFp'); break;
      case 'checkpoint': snd.checkpoint(); trick('checkpoint'); prog.at = e.k; keep(); if (e.k === 9 && !prog.rank) hint('tipEast', 8); break;
      case 'bosswake': $('boss').firstElementChild!.textContent = boss.name + (boss.rank > 1 ? ' · ' + t('rank') + ' ' + boss.rank : ''); W.add(.5); if (!prog.rank) setTimeout(() => hint('tipBoss', 4), 1500); break;
      case 'roar': snd.roar(e.p); W.add(.85); break; case 'bosscue': snd.cue(e.id, e.s, e.p); if (e.id === 'nova') { W.add(1); W.stop(60); } if (e.id === 'beam') W.add(.55); break;
      case 'thud': { const d = far(e.p); snd.thud(e.v, e.p); W.add(Math.min(.95, .34 + e.v * .28) / (1 + d * .028), e.p, camera.position); if (e.v > 1.7 && d < 26) W.stop(55); fx.stomp({ x: e.p.x, y: surface(e.p.x, e.p.z) + .05, z: e.p.z }, e.v); break; }
      case 'boom': { const d = far(e.p); e.big ? snd.thud(2.3, e.p) : snd.boom(e.r, e.p); W.add((e.big ? .9 : .55) / (1 + d * .035), e.p, camera.position); if (e.big && d < 30) W.stop(40); fx.fire(e.p, e.r, e.p.y < surface(e.p.x, e.p.z) + 2); if (e.big) fx.stomp(e.p, 2.4); break; } case 'scorch': fx.puff(e.p, 1, [.10, .09, .08, .5], .7, 1.2, .6, .9); break;
      case 'armor': snd.clank(e.level, e.p); if (e.level === 2) { hitT = .16; W.stop(28); } break; case 'bossbreak': trick('kneebreak'); fx.fire(e.p, 2.4); snd.boom(5, e.p); W.add(.8); W.stop(110); W.slow(.35, .7); break; case 'bossphase': snd.boom(6, boss.parts.core.p); W.add(.9); W.stop(120); W.slow(.3, .9); break;
      case 'hurt': snd.hurt(); harm = 1; W.add(.85); W.stop(90); break; case 'die': snd.die(); trick('die'); trickT = 1.9; break; case 'dash': snd.dash(); fx.spark(me.p, { x: -me.v.x / 24, y: .1, z: -me.v.z / 24 }, 16, 9, [1.2, 3.6, 6], .4); fx.puff(me.p, 5, dustC(), .8, .5, 3, .6); break;
      case 'bossdead': { snd.collapse(boss.p); W.add(1); W.stop(140); W.slow(.25, 1.5); const first = !prog.rank; prog.rank = Math.max(prog.rank, e.rank); me.canDash = true; keep(); setTimeout(() => { trick('bosswin'); trickT = 3; if (first) hint('tipDash', 11); }, 5200); break; } case 'bossgone': later = 150 + Math.random() * 120; break; case 'respawn': camAt.set(me.p.x, me.p.y + 1.5, me.p.z); Object.assign(prev, me.p); break;
    } world.events.length = 0;
  }
  const far = (p: { x: number; y: number; z: number }) => Math.hypot(p.x - camera.position.x, p.y - camera.position.y, p.z - camera.position.z); let harm = 0, big = 0, scn = 0;
  const dustC = () => snowAt(me.p.x, me.p.z) > .4 ? [.92, .95, 1, .7] : [.50, .46, .37, .38];

  function simStep(first: boolean) {
    Object.assign(prev, me.p); const s = Math.sin(yaw), c = Math.cos(yaw), i = intent; i.mx = inp.mx * c - inp.my * s; i.mz = -inp.mx * s - inp.my * c; i.yaw = yaw; i.pitch = pitch; const h = inp.held; i.sprint = h.has('sprint'); i.jumpHeld = h.has('jump'); i.crouchHeld = h.has('crouch');
    const g = (a: Action) => first && inp.take(a); if (g('view')) me.setFp(!me.fp);
    i.jump = g('jump'); i.crouch = g('crouch'); i.prone = g('prone'); i.dive = g('dive'); i.flip = g('flip'); i.roll = g('roll'); i.kick = g('kick'); if (me.fp && i.flip) { i.flip = false; i.jump = true; } if (me.fp) i.dive = false; if (boss.state === 'gone' && (later -= DT) < 0 && Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z) > 90) boss.reset(Math.min(5, prog.rank + 1));
    me.hold = story.t >= 0; me.step(i); boss.step(); world.step(); const tr = noTrigger(); tr.fire = h.has('fire') || g('fire'); tr.charge = h.has('charge'); tr.bounce = g('bounce'); tr.fan = g('fan'); tr.blast = g('blast'); if (!me.suit || me.hold) Object.assign(tr, noTrigger());
    const m = hero.muzzles; guns.step(tr, camera.position, fwd, [v3(m[0].x, m[0].y, m[0].z), v3(m[1].x, m[1].y, m[1].z)], me.fp, settings.assist && inp.device !== 'keys' ? (me.fp ? .06 : .10) : me.fp ? 0 : .04); inp.once.clear(); events();
    if (!me.fp && guns.aimT > 0 && me.grounded && me.state === 'ground' && me.speed < 1.5) me.yaw += wrap(yaw - me.yaw) * Math.min(1, 14 * DT);
    if (me.grounded && (me.state === 'slide' || me.state === 'belly' || me.stance === 'prone' && me.speed > .3)) { trample.stamp(me.p.x, me.p.z, .36, .95); if (me.speed > 6 && Math.random() < .5) fx.puff(me.p, 1, dustC(), .55, 1.1, 1.6, .6); }
    if (me.state === 'swim' && Math.random() < .07 + me.speed * .01) ring(me.p.x, me.p.z, clock.value, .35); if ((tick2++ & 7) === 0) for (const b of world.barrels) if (b.alive && !b.body.isSleeping()) { const p = b.body.translation(); if (p.y < surface(p.x, p.z) + .75) trample.stamp(p.x, p.z, .36, .7); if (p.y < waterAt(p.x, p.z) + .3) ring(p.x, p.z, clock.value, .4); }
  }
  function view(dt: number) {
    const a = acc / DT; pos.set(prev.x + (me.p.x - prev.x) * a, prev.y + (me.p.y - prev.y) * a, prev.z + (me.p.z - prev.z) * a);
    fpK = Math.min(1, Math.max(0, fpK + (me.fp ? dt : -dt) / SWITCH_TIME)); const k = fpK * fpK * (3 - 2 * fpK); dirOf(yaw, pitch, fwd);
    const he = me.state === 'swim' ? 1.5 : me.stance === 'stand' ? 1.66 : me.stance === 'crouch' ? .98 : .5; eyeH += (he - eyeH) * Math.min(1, 14 * dt); eye.set(pos.x, pos.y + eyeH, pos.z);
    // third person: the camera floats behind and lags a little in height, so jumps look big
    const hy = pos.y + 1.05 + eyeH * .28, ky = me.grounded || me.state === 'swim' ? 9 : hy < camAt.y ? 7 : 3.2; camAt.x = pos.x; camAt.z = pos.z; camAt.y += (hy - camAt.y) * Math.min(1, ky * dt); camAt.y = Math.max(hy - 1.6, Math.min(hy + 1.2, camAt.y));
    const rx = Math.cos(yaw), rz = -Math.sin(yaw), sh = .52; look.set(camAt.x + rx * sh, camAt.y, camAt.z + rz * sh); big += ((boss.active && boss.state !== 'dead' ? Math.max(0, 1 - boss.dist / 60) : 0) - big) * Math.min(1, 1.5 * dt); look.y += big * .55; const D = 4.3 + big * 3.4 + Math.min(1.6, me.speed * .07) + Math.max(0, pitch) * -1.2; const h = world.ray(look, v3(-fwd.x, -fwd.y, -fwd.z), D + .3, G_WORLD, me.body), wantD = h ? Math.max(.6, h.t - .3) : D; dist += (wantD - dist) * Math.min(1, (wantD < dist ? 30 : 5) * dt);
    back.copy(look).addScaledVector(fwd, -dist); back.y = Math.max(back.y, surface(back.x, back.z) + .25, waterAt(back.x, back.z) + .22); const eF = eye.clone().addScaledVector(fwd, .05); camera.position.lerpVectors(back, eF, k);
    zoom += ((me.fp && inp.held.has('zoom') ? 1 : 0) - zoom) * Math.min(1, 14 * dt); const f = 64 + big * 9 * (1 - k) + k * 14 - zoom * 32 + Math.min(12, Math.max(0, me.speed - 8) * .8) * (1 - k * .6) + Math.sin(Math.PI * k) * 7; const tall = camera.aspect < 1 ? 14 : 0; if (Math.abs(camera.fov - f - tall) > .02) { camera.fov = f + tall; camera.updateProjectionMatrix(); }
    camera.rotation.set(pitch + guns.recoil * .006 * k, yaw, 0, 'YXZ'); W.apply(camera, dt, k);
    scn += ((story.t >= 0 && story.t < 9.1 ? 1 : 0) - scn) * Math.min(1, 2.6 * dt); if (scn > .002) { const st = Math.max(0, story.t), a = me.yaw + .75 - st * .13, r = 3.1 - Math.min(1, st / 8) * .7, c = new THREE.Vector3(pos.x - Math.sin(a) * r, Math.max(pos.y + 1.45, surface(pos.x - Math.sin(a) * r, pos.z - Math.cos(a) * r) + .4), pos.z - Math.cos(a) * r), q0 = camera.quaternion.clone(); camera.position.lerp(c, scn); const m = new THREE.Matrix4().lookAt(camera.position, new THREE.Vector3(pos.x, pos.y + 1.2, pos.z), new THREE.Vector3(0, 1, 0)); camera.quaternion.copy(q0).slerp(new THREE.Quaternion().setFromRotationMatrix(m), scn); } camera.updateMatrixWorld(true); hero.update(dt, me, guns, pos, camera, fwd, k, guns.charge);
    land.update(pos, Math.max(0, pos.y - surface(pos.x, pos.z)), 3.5); field.update(pos.x, pos.z); forest(pos.x, pos.z); stones(pos.x, pos.z); buddy.shy = big; buddy.update(dt, me, pos, me.yaw, k, clock.value);
    center.value.copy(pos); const P = (pushers as any).array as THREE.Vector4[]; P[0].set(pos.x, pos.y, pos.z, me.stance === 'prone' || me.state === 'slide' ? 1.0 : .7); let n = 1; for (const b of world.barrels) { if (n > 3) break; if (b.alive) { const p = b.body.translation(); if (Math.hypot(p.x - pos.x, p.z - pos.z) < 14) P[n++].set(p.x, p.y - .45, p.z, .62); } } for (; n < 4; n++) P[n].set(0, -99, 0, 1);
    sun.target.position.copy(pos); sun.position.copy(pos).addScaledVector(SUN, 130); if (csm.camera && Math.abs(camera.fov - csmFov) > .3) { csmFov = camera.fov; csm.updateFrustums(); csm.lights.forEach((l: any, i: number) => maskMap(l.shadow.camera.layers, i)); } meadow(camera);
    { const s = boss.state, near = Math.max(0, 1 - Math.max(0, Math.hypot(pos.x - ARENA.x, pos.z - ARENA.z) - 45) / 110), fight = boss.active && s !== 'dead' && s !== 'gone'; const to = near * (fight ? 1 : s === 'sleep' ? .55 : .25); dark += (to - dark) * Math.min(1, .5 * dt); light(dark); embers.update(dt, camera, fx, dark); }
    chg[0].copy(hero.muzzles[0]); chg[1].copy(hero.muzzles[1]); trample.update(dt, pos.x, pos.z); props.update(me.reached); bossV.update(dt, boss, fx, camera.position); if (story.update(dt, me, pos)) { me.suit = prog.suit = true; document.body.classList.remove('human'); keep(); trick('suitOn'); trickT = 2.4; hint('tipSuit', 10); snd.checkpoint(); fx.spark(me.p, { x: 0, y: 1, z: 0 }, 24, 6, [.6, 2.4, 5], .6); } if (snd.music) { const m = mood(); if (m !== 'off') snd.music.load(); snd.music.set(m); } fx.update(dt, guns, falls, camera, guns.charge > 0 ? chg : null, guns.charge);
    snd.listen(camera.position, yaw); snd.suited = me.suit; { const bd = Math.hypot(me.p.x - ARENA.x, me.p.z - ARENA.z), fight = boss.active && boss.state !== 'dead' && boss.state !== 'gone'; if (bd < 260 && boss.state !== 'gone') snd.bossReady(); snd.inHall = bd < ARENA.r + 14; const y = pos.y, gr = grassAt(pos.x, pos.z);
      snd.update({ dt, speed: me.speed, high: Math.min(1, Math.max(0, (y - 20) / 160)), fall: Math.max(0, 1 - camera.position.distanceTo(falls.foot) / 150) ** 2, sea: Math.max(0, 1 - (y - SEA) / 60), river: Math.max(0, 1 - riverAt(pos.x, pos.z) / 45) ** 2, forest: Math.max(0, gr - snowAt(pos.x, pos.z)) * Math.max(0, 1 - y / 220), slide: me.grounded && (me.state === 'slide' || me.state === 'belly') ? Math.min(1, me.speed / 14) : 0, charge: guns.charge, boss: fight ? Math.max(0, 1 - boss.dist / 90) : 0 }); }
  }
  function hud(dt: number) {
    { const e = $('goal'), g = playing ? goal() : null; e.hidden = !g; if (g) { mark.set(g.x, g.y, g.z).project(camera); const back = mark.z > 1, k = back ? -1 : 1, x = Math.max(-.92, Math.min(.92, back ? Math.sign(mark.x * k || 1) * .92 : mark.x)), y = Math.max(-.7, Math.min(.72, mark.y * k)); e.style.transform = `translate(${(x * .5 + .5) * innerWidth}px,${(-y * .5 + .5) * innerHeight}px)`; e.lastElementChild!.textContent = Math.round(Math.hypot(me.p.x - g.x, me.p.z - g.z)) + ' m'; } }
    const s = me.fp ? 7 + guns.recoil * 9 + me.speed * .7 + (me.grounded ? 0 : 7) : 12, I = $('cross').children as any; I[0].style.left = -s - 9 + 'px'; I[1].style.left = s + 'px'; I[2].style.top = -s - 9 + 'px'; I[3].style.top = s + 'px'; hitT -= dt; $('cross').className = (hitT > 0 ? 'hit ' : '') + (me.fp ? '' : 'third');
    $('heatv').style.strokeDasharray = guns.heat * 100 + ' 100'; $('heat').style.opacity = guns.heat > .02 ? '1' : '0'; $('heat').classList.toggle('over', guns.locked > 0);
    const bo = $('boss'), on = boss.active && boss.state !== 'dead'; bo.classList.toggle('on', on); if (on) { bo.classList.toggle('open', boss.pose.open > .5); const c = bo.children[1].children; for (let k = 0; k < 9; k++) (c[k].firstElementChild as HTMLElement).style.width = Math.max(0, Math.min(1, boss.hp / boss.max * 9 - k)) * 100 + '%'; }
    const hb = $('hp'); hb.classList.toggle('on', on || me.hp < 100); hb.classList.toggle('low', me.hp < 45); (hb.firstElementChild as HTMLElement).style.width = me.hp + '%'; harm = Math.max(0, harm - dt * 1.8); $('harm').style.opacity = String(me.dead > 0 ? 1 : harm);
    if ((trickT -= dt) < 0) $('trick').classList.remove('on'); if ((hintT -= dt) < 0) $('hint').style.opacity = '0'; $('fps').textContent = settings.fps ? Math.round(1 / Math.max(.001, slow)) + ' fps' : '';
  }
  const stats = [0, 0]; renderer.info.autoReset = false; const draw = () => { renderer.info.reset(); pipe ? pipe.render() : renderer.render(scene, camera); stats[0] = renderer.info.render.drawCalls; stats[1] = renderer.info.render.triangles; };
  /** makes all the land around at once, for the start and for tests */
  function settle() { for (let i = 0; i < 400; i++) { land.update(me.p, 0, 60); if (!land.pending) break; } land.update(me.p, 0, 0); field.update(me.p.x, me.p.z); forest(me.p.x, me.p.z, true); stones(me.p.x, me.p.z); }
  let good = 0; function frame() {
    const n = performance.now(), raw = Math.min(.1, (n - last) / 1000); last = n; if (freeze) return; slow += (raw - slow) * .05;
    if (playing) {
      inp.poll(raw, me.fp, !me.grounded); const z = settings.sens * (1 - zoom * .5) * (inp.device !== 'keys' && settings.assist && guns.assist(v3(camera.position.x, camera.position.y, camera.position.z), fwd, .05) ? .62 : 1); yaw = wrap(yaw - inp.lookX * z); pitch = Math.max(-1.45, Math.min(1.45, pitch - inp.lookY * z * (settings.invert ? -1 : 1))); inp.lookX = inp.lookY = 0; dirOf(yaw, pitch, fwd);
      acc += W.tick(raw); let k = 0; while (acc >= DT && k < 6) { simStep(k === 0); acc -= DT; k++; } if (k === 6) acc = 0; clock.value += raw;
      // keep it smooth: lower the resolution a little when frames take too long, raise it again when there is room
      good += raw; if (good > 2.5) { good = 0; const o = dyn; if (slow > 1 / 27) dyn = Math.max(.55, dyn - .1); else if (slow < 1 / 50) dyn = Math.min(1, dyn + .05); if (o !== dyn) size(); }
    } else { clock.value += raw; yaw = START.yaw + .55 + Math.sin(n * .00008) * .25; pitch = -.03; }
    view(raw); hud(raw); draw();
  }

  // ---- menus
  const scr = $('screen'); const btn = (k: Key, f: () => void, main = false) => { const b = document.createElement('button'); b.textContent = t(k); if (main) b.className = 'main'; b.onclick = () => { snd.ui(); f(); }; return b; };
  function play() { snd.start(); scr.hidden = true; $('hud').hidden = false; const fresh = !started; started = true; playing = true; inp.active = true; inp.once.clear(); inp.lookX = inp.lookY = 0; if (fresh) { yaw = prog.suit ? (prog.at === 4 ? START.yaw : -Math.PI / 2) : START.yaw; pitch = -.06; if (!prog.suit) hint('tipLost', 12); else hint(inp.device === 'touch' ? 'tipTouch' : inp.device === 'pad' ? 'tipPad' : 'tipKeys', 12); } if (inp.device === 'keys') { try { (canvas.requestPointerLock() as any)?.catch?.(() => {}); } catch { /* drag works too */ } } else if (isTouch) document.documentElement.requestFullscreen?.().then(() => (screen.orientation as any)?.lock?.('landscape')).catch(() => {}); }
  /** time travel: any beaten rank of the boss can be fought again */
  const rewind = (n: number) => { snd.start(); snd.rewind(); boss.reset(n); me.reached.add(14); me.teleport(ARENA.x, surface(ARENA.x, ARENA.z - 46) + .3, ARENA.z - 46); yaw = Math.PI; pitch = .06; events(); play(); };
  let started = false; function menu() { playing = false; inp.active = false; inp.once.clear(); $('hud').hidden = true; scr.hidden = false; if (document.pointerLockElement) document.exitPointerLock(); body.replaceChildren(btn(started ? 'resume' : 'play', play, true), btn('settings', opts)); if (started) body.append(btn('respawn', () => { me.respawn(); events(); play(); })); if (prog.rank) { const r = document.createElement('div'), l = document.createElement('p'); r.className = 'ranks'; l.textContent = t('again'); r.append(l); for (let n = 1; n <= prog.rank; n++) { const b = document.createElement('button'); b.textContent = String(n); b.setAttribute('aria-label', `${t('again')} ${n}`); b.onclick = () => rewind(n); r.append(b); } body.append(r); } }
  function opts() {
    const row = (k: Key, el: HTMLElement) => { const r = document.createElement('label'); r.className = 'row'; const s = document.createElement('span'); s.textContent = t(k); r.append(s, el); return r; }, sel = (v: string, o: [string, string][], f: (v: string) => void) => { const e = document.createElement('select'); for (const [a, b] of o) e.add(new Option(b, a, false, a === v)); e.onchange = () => { f(e.value); save(); }; return e; }, rng = (v: number, a: number, b: number, f: (v: number) => void) => { const e = document.createElement('input'); e.type = 'range'; e.min = a + ''; e.max = b + ''; e.step = '.05'; e.value = v + ''; e.oninput = () => { f(+e.value); save(); }; return e; }, chk = (v: boolean, f: (v: boolean) => void) => { const e = document.createElement('input'); e.type = 'checkbox'; e.checked = v; e.onchange = () => { f(e.checked); save(); }; return e; };
    const note = document.createElement('p'); note.className = 'note'; note.textContent = t('reload'); const h = document.createElement('h2'); h.textContent = t('keys');
    body.replaceChildren(btn('back', menu, true), row('language', sel(settings.lang, [['en', 'English'], ['de', 'Deutsch']], v => { settings.lang = v as any; setLang(settings.lang); labels(); opts(); })), row('quality', sel(settings.quality, (Object.keys(QUALITY) as QualityName[]).map(k => [k, t(('q_' + k) as Key)]), v => { settings.quality = v as QualityName; save(); location.reload(); })), note, row('sens', rng(settings.sens, .3, 2.5, v => settings.sens = v)), row('sound', rng(settings.volume, 0, 1, v => { settings.volume = v; snd.volume(); })), row('shake', rng(settings.shake, 0, 1.5, v => settings.shake = v)), row('assist', chk(settings.assist, v => settings.assist = v)), row('invert', chk(settings.invert, v => settings.invert = v)), row('fps', chk(settings.fps, v => settings.fps = v)), h,
      ...ACTIONS.map(a => { const b = document.createElement('button'); b.className = 'key'; const nm = () => settings.keys[a].replace(/^Key|^Digit/, '').replace('Mouse0', '🖰 1').replace('Mouse2', '🖰 2').replace('🖰', 'Mouse'); b.textContent = nm(); b.onclick = e => { e.preventDefault(); b.textContent = t('pressKey'); b.classList.add('wait'); setTimeout(() => inp.capture = c => { if (c !== 'Escape') { for (const o of ACTIONS) if (settings.keys[o] === c) settings.keys[o] = settings.keys[a]; settings.keys[a] = c; save(); } const y = $('panel').scrollTop; opts(); $('panel').scrollTop = y; }); }; return row(a as Key, b); }), btn('resetKeys', () => { settings.keys = { ...DEFAULT_KEYS }; save(); opts(); }));
  }
  function labels() { for (const [id, k] of [['tFire', 'b_fire'], ['tJump', 'b_jump'], ['tCrouch', 'b_crouch'], ['tKick', 'b_kick'], ['tView', 'b_view'], ['tPower', 'b_power']] as const) $(id).textContent = t(k); } labels();
  touchControls(inp, $('zone'), $('knob'), $('base'), () => [{ el: $('tFire'), down: 'fire', look: true }, { el: $('tJump'), down: 'jump', up: 'flip', dn: 'dive', left: 'dive', right: 'dive' }, { el: $('tCrouch'), tap: 'crouch', long: 'prone', up: 'roll', left: 'roll', right: 'roll' }, { el: $('tKick'), tap: 'kick' }, { el: $('tView'), tap: 'view' }, { el: $('tPower'), tap: 'blast', hold: 'charge', left: 'bounce', right: 'fan', look: true }]);
  $('menu').onclick = menu; inp.onMenu = () => playing ? menu() : started && play(); document.addEventListener('visibilitychange', () => { if (document.hidden && playing) menu(); });
  document.body.classList.toggle('human', !prog.suit); settle(); view(.016); await renderer.compileAsync(scene, camera); draw(); menu(); renderer.setAnimationLoop(frame);
  let lag = 0; /** test films: notes every sound call with its game time; tests/mix.mjs plays the list again through the same engine */
  const film = () => { const L: unknown[] = [], P = Object.getPrototypeOf(snd), t0 = clock.value, q = (a: unknown[]) => a.map(v => typeof v === 'object' && v ? JSON.parse(JSON.stringify(v, (k, w) => typeof w === 'number' ? Math.round(w * 1e4) / 1e4 : w)) : v); for (const n of ['shot', 'hit', 'blast', 'break', 'drone', 'jump', 'land', 'step', 'kick', 'whoosh', 'view', 'overheat', 'dry', 'splash', 'thud', 'roar', 'cue', 'boom', 'clank', 'collapse', 'hurt', 'die', 'dash', 'win', 'ui', 'rewind', 'checkpoint', 'buddy', 'listen', 'update']) (snd as any)[n] = (...a: unknown[]) => { L.push([clock.value - t0, n, q(a), snd.suited, snd.inHall]); P[n].apply(snd, a); }; snd.music = { mood: 'off', load() {}, set(m: Mood) { if (m !== this.mood) { this.mood = m; L.push([clock.value - t0, 'music', [m]]); } } } as any; return L; };
  (window as any).G = { film, world, me, guns, hero, buddy, boss, bossV, snd, renderer, scene, camera, inp, fx, trample, land, settle, story, prog, clothe: () => { me.suit = prog.suit = true; story.end(); document.body.classList.remove('human'); }, surface, play, menu, info: () => ({ calls: stats[0], tris: stats[1], gpu: (renderer.backend as any).isWebGPUBackend ? 'webgpu' : 'webgl2' }), cam: (y: number, p: number) => { yaw = y; pitch = p; },
    /** steps the game by hand, for tests: no real time involved */
    run: (sec: number, fn?: (t: number) => void) => { freeze = true; playing = true; $('hud').hidden = false; scr.hidden = true; for (let k = 0; k < Math.round(sec * 60); k++) { fn?.(k / 60); inp.poll(DT, me.fp, !me.grounded); yaw = wrap(yaw - inp.lookX); pitch -= inp.lookY; inp.lookX = inp.lookY = 0; dirOf(yaw, pitch, fwd); lag += W.tick(DT); if (lag >= DT - 1e-6) { simStep(true); lag -= DT; acc = DT; } else acc = DT; clock.value += DT; view(DT); hud(DT); } }, draw }; (window as any).ready = 1; void MOVE; void time;
}
boot().catch(e => { console.error(e); body.innerHTML = '<p class="note"></p>'; body.querySelector('p')!.textContent = t('noGpu') + ' (' + (e?.message ?? e) + ')'; });
