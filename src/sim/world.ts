import RAPIER from '@dimforge/rapier3d-compat';
import { tile, key, TILE, TC, X0, Z0, WORLD, surface } from './terrain';
import { housesNear, type House } from './city';
import { blocks, SHELL, BUDDY, barrelSpots, drones, patch, patchKey, PATCH } from './level';

import type { Colossus, PartName } from './boss';
import type { Foe } from './foes';
export type V3 = { x: number; y: number; z: number };
export const v3 = (x = 0, y = 0, z = 0): V3 => ({ x, y, z });
export const DT = 1 / 60;
export type KickKind = '' | 'snap' | 'axe' | 'round' | 'spin' | 'fly' | 'stomp';
/** something worth a kick: its middle, how far away it is and how thick */ export interface Aim { p: V3; d: number; r: number }

export interface Barrel { body: RAPIER.RigidBody; col: RAPIER.Collider; hp: number; alive: boolean; home: V3; back: number; last: V3 }
export interface Piece { body: RAPIER.RigidBody; kind: 0 | 1; life: number; live: boolean }
export interface Drone { body: RAPIER.RigidBody; col: RAPIER.Collider; hp: number; alive: boolean; back: number; hit: number; i: number }
export type Ev =
  | { t: 'water'; p: V3; r: number; big: boolean } | { t: 'gate'; n: number } | { t: 'under'; on: boolean } | { t: 'breath' } | { t: 'airlow' }
  | { t: 'shot'; p: V3; d: V3; hand: number; kind: string; /** how strong the great shot is */ k?: number } | { t: 'hit'; p: V3; n: V3; kind: string; dmg: number; target: boolean; k?: number } | { /** the great star begins to grow; it is full */ t: 'charging' | 'charged' }
  | { t: 'break'; p: V3 } | { t: 'kick'; p: V3; hit: boolean; /** the leg starts to move */ go: boolean; kind: KickKind } | { /** both feet on the ground out of the air */ t: 'stomp'; p: V3; v: number; suit: boolean } | { t: 'dronedown'; p: V3 } | { t: 'jump'; n: number } | { t: 'land'; v: number }
  | { t: 'move'; name: string } | { t: 'blast'; p: V3; d: V3; power: number } | { t: 'step'; side: number } | { t: 'overheat' } | { t: 'splash'; p: V3; v: number } | { t: 'switch'; fp: boolean } | { t: 'dry' } | { t: 'respawn' } | { t: 'bosswake' } | { t: 'bosshush' } | { t: 'bossphase'; n: number } | { t: 'bossbreak'; p: V3 } | { t: 'bossdead'; rank: number } | { t: 'bossgone' } | { t: 'bossreset' } | { t: 'bossatk'; id: string } | { t: 'bosscue'; id: string; s: number; p: V3 } | { t: 'roar'; big: boolean; p: V3 } | { t: 'thud'; p: V3; v: number } | { t: 'boom'; p: V3; r: number; big: boolean } | { t: 'crush'; p: V3; r: number } | { t: 'scorch'; p: V3 } | { t: 'hurt'; d: number; why: string } | { t: 'die' } | { t: 'dash' } | { t: 'armor'; p: V3; level: number }
  | { t: 'pop'; p: V3; big: boolean } | { t: 'sunout'; p: V3; left: number } | { t: 'shake'; n: number } | { t: 'sawhit'; p: V3 } | { t: 'guard'; on: boolean } | { t: 'block'; p: V3; d: number } | { t: 'parry'; p: V3; n: number } | { t: 'guardbreak' } | { t: 'throw'; n: number } | { t: 'bossfall'; /** hot: after a chain of moves; wall: he ran into a pillar; parry: his blow met the shield in time; kick: his own magnet pulled the kick into his heart; nothing: his white bar is empty */ why?: 'hot' | 'wall' | 'parry' | 'kick' } | { t: 'final'; step: 'start' | 'fire' | 'safe' | 'fail'; way: string }
  | { t: 'checkpoint'; k: number } | { t: 'foe'; who: string; id: string; s: number; p: V3 };

const G = { world: 1, player: 2, props: 4, debris: 8, boss: 16 };
const groups = (m: number, f: number) => (m << 16) | f;
export const G_PLAYER = groups(G.player, G.world | G.props), G_SHOT = groups(G.player, G.world | G.props | G.boss), G_BOSS = groups(G.boss, G.player), G_WORLD = groups(G.player, G.world);

type Owner = { barrel?: Barrel; drone?: Drone; boss?: Colossus; part?: PartName; foe?: Foe };
const NP = 11;             // pieces per barrel
export class World {
  w: RAPIER.World; events: Ev[] = []; time = 0;
  barrels: Barrel[] = []; pieces: Piece[] = []; drones: Drone[] = []; private next = 0;
  boss: Colossus | null = null; private byCol = new Map<number, Owner>(); own(c: RAPIER.Collider, o: Owner) { this.byCol.set(c.handle, o); }
  /** wild enemies near the player */ foes: Foe[] = []; unfoe(f: Foe) { this.w.removeRigidBody(f.body); }
  static async create() { await RAPIER.init(); return new World(); }
  private constructor() {
    const w = this.w = new RAPIER.World({ x: 0, y: -22, z: 0 }); w.timestep = DT;
    const st = groups(G.world, 0xffff);
    for (const b of blocks) w.createCollider(RAPIER.ColliderDesc.cuboid(b.w / 2, b.h / 2, b.d / 2).setTranslation(b.x, b.y, b.z).setRotation(yq(b.r)).setFriction(.8).setCollisionGroups(st));
    { const y = surface(BUDDY.x, BUDDY.z) - .06; for (const [a, r, y0, bw, bh, bd] of SHELL) w.createCollider(RAPIER.ColliderDesc.cuboid(bw / 2, bh / 2, bd / 2).setTranslation(BUDDY.x + Math.sin(a) * r, y + y0 + bh / 2, BUDDY.z + Math.cos(a) * r).setRotation(yq(a)).setFriction(.8).setCollisionGroups(st)); }
    const H = WORLD / 2 - 160, cx = X0 + WORLD / 2, cz = Z0 + WORLD / 2;
    for (const [x, z, a, b] of [[H, 0, 1, H], [-H, 0, 1, H], [0, H, H, 1], [0, -H, H, 1]]) w.createCollider(RAPIER.ColliderDesc.cuboid(a, 3000, b).setTranslation(cx + x, 0, cz + z).setCollisionGroups(st));
    const barrels = barrelSpots(); for (const [x, , z] of barrels) this.ground(Math.floor((x - X0) / TILE), Math.floor((z - Z0) / TILE), true);
    for (const [x, y, z] of barrels) {
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(x, y, z).setAngularDamping(.35).setLinearDamping(.08));
      const col = w.createCollider(RAPIER.ColliderDesc.roundCylinder(.43, .27, .05).setDensity(62).setFriction(.65).setRestitution(.18).setCollisionGroups(groups(G.props, 0xffff)), body);
      const b: Barrel = { body, col, hp: 40, alive: true, home: v3(x, y, z), back: 0, last: v3() }; this.barrels.push(b); this.byCol.set(col.handle, { barrel: b }); body.sleep();
    }
    for (let i = 0; i < NP * 7; i++) {
      const kind = i % NP < 9 ? 0 : 1, body = w.createRigidBody(RAPIER.RigidBodyDesc.dynamic().setTranslation(0, -200 - i, 0).setEnabled(false));
      w.createCollider((kind === 0 ? RAPIER.ColliderDesc.cuboid(.085, .46, .018) : RAPIER.ColliderDesc.cylinder(.03, .3)).setDensity(kind ? 90 : 160).setFriction(.8).setRestitution(.25).setCollisionGroups(groups(G.debris, G.world | G.debris)), body);
      this.pieces.push({ body, kind: kind as 0 | 1, life: 0, live: false });
    }
    drones.forEach((d, i) => {
      const body = w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(d.x, d.y, d.z));
      const col = w.createCollider(RAPIER.ColliderDesc.ball(.55).setCollisionGroups(groups(G.props, 0xffff)), body);
      const o: Drone = { body, col, hp: 100, alive: true, back: 0, hit: 0, i }; this.drones.push(o); this.byCol.set(col.handle, { drone: o });
    });
    w.step();
  }
  private lands = new Map<number, { c: RAPIER.Collider; keep: boolean }>(); private things = new Map<number, RAPIER.Collider[]>(); private at = v3(1e9); private built = new Map<House, RAPIER.Collider[]>(); private around: House[] = [];
  private ground(i: number, j: number, keep = false) {
    const k = key(i, j); if (this.lands.has(k)) return; const g = tile(i, j), n = TC + 1, t = new Float32Array(n * n); for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) t[b + a * n] = g[b * n + a];
    this.lands.set(k, { keep, c: this.w.createCollider(RAPIER.ColliderDesc.heightfield(TC, TC, t, { x: TILE, y: 1, z: TILE }).setTranslation(X0 + (i + .5) * TILE, 0, Z0 + (j + .5) * TILE).setFriction(.9).setCollisionGroups(groups(G.world, 0xffff))) });
  }
  /** keeps the ground, trees and rocks around a place solid; `all` makes everything at once, otherwise one piece per call */
  stream(p: V3, all = false) {
    if (!all && Math.hypot(p.x - this.at.x, p.z - this.at.z) < 1.5) return; let more = false; const R = 62;
    const i0 = Math.floor((p.x - X0 - R) / TILE), i1 = Math.floor((p.x - X0 + R) / TILE), j0 = Math.floor((p.z - Z0 - R) / TILE), j1 = Math.floor((p.z - Z0 + R) / TILE), ci = Math.floor((p.x - X0) / TILE), cj = Math.floor((p.z - Z0) / TILE); this.ground(ci, cj);
    for (let i = i0; i <= i1; i++) for (let j = j0; j <= j1; j++) if (!this.lands.has(key(i, j))) { if (more && !all) continue; this.ground(i, j); more = true; }
    const S = 52, a0 = Math.floor((p.x - X0 - S) / PATCH), a1 = Math.floor((p.x - X0 + S) / PATCH), b0 = Math.floor((p.z - Z0 - S) / PATCH), b1 = Math.floor((p.z - Z0 + S) / PATCH), st = groups(G.world, 0xffff);
    for (let a = a0; a <= a1; a++) for (let b = b0; b <= b1; b++) { const k = patchKey(a, b); if (this.things.has(k)) continue; const q = patch(a, b), l: RAPIER.Collider[] = [];
      for (const r of q.rocks) { const s = r.s; l.push(this.w.createCollider((r.type === 1 ? RAPIER.ColliderDesc.cylinder(.5 * s, 1.55 * s).setTranslation(r.x, r.y + .45 * s, r.z) : RAPIER.ColliderDesc.ball(.62 * s).setTranslation(r.x, r.y + .35 * s, r.z)).setCollisionGroups(st))); }
      for (const t of q.trees) l.push(this.w.createCollider(RAPIER.ColliderDesc.cylinder(3, [.2, .42, .34, .19][t.k] * t.s).setTranslation(t.x, t.y + 3, t.z).setCollisionGroups(st)));
      for (const t of q.wood) { const s = t.s; if (t.k === 'log' || t.k === 'hollowlog') { const [a, h] = t.k === 'log' ? [1.3, .17] : [.9, .20], c = Math.cos(t.r), n = Math.sin(t.r), /* lies on the slope */ up = -Math.atan(-(t.nx * c - t.nz * n)), cy = Math.cos(t.r / 2), sy = Math.sin(t.r / 2), cz = Math.cos(up / 2), sz = Math.sin(up / 2); l.push(this.w.createCollider(RAPIER.ColliderDesc.cuboid(a * s, h * s, h * s).setTranslation(t.x, t.y + h * s * .8, t.z).setRotation({ w: cy * cz, x: sy * sz, y: sy * cz, z: cy * sz }).setCollisionGroups(st))); } else l.push(this.w.createCollider(RAPIER.ColliderDesc.cylinder(t.k === 'stump' ? .25 * s : 1.6 * s, (t.k === 'stump' ? .27 : .15) * s).setTranslation(t.x, t.y + (t.k === 'stump' ? .22 : 1.5) * s, t.z).setCollisionGroups(st))); } this.things.set(k, l); }
    for (const h of housesNear(p.x, p.z, 70, this.around)) if (!this.built.has(h)) { this.built.set(h, h.slabs.map(s => { const e = s.kind ? 0 : .42; return this.w.createCollider(RAPIER.ColliderDesc.cuboid(s.w / 2 + e, s.h / 2, s.d / 2 + e).setTranslation(s.x, s.y, s.z).setRotation(s.q).setFriction(.8).setCollisionGroups(st)); })); if (!all) break; }
    for (const [h, l] of this.built) if (Math.hypot(h.x - p.x, h.z - p.z) > 190 + h.r) { for (const c of l) this.w.removeCollider(c, false); this.built.delete(h); }
    if (more && !all) return; this.at = { ...p };
    const far = (k: number, n: number, s: number) => Math.hypot(X0 + (Math.floor(k / n) + .5) * s - p.x, Z0 + (k % n + .5) * s - p.z);
    for (const [k, l] of this.lands) if (!l.keep && far(k, 256, TILE) > 260) { this.w.removeCollider(l.c, false); this.lands.delete(k); }
    for (const [k, l] of this.things) if (far(k, 512, PATCH) > 160) { for (const c of l) this.w.removeCollider(c, false); this.things.delete(k); }
  }
  emit(e: Ev) { this.events.push(e); }
  ray(o: V3, d: V3, max: number, g = G_PLAYER, skip?: RAPIER.RigidBody) {
    const h = this.w.castRayAndGetNormal(new RAPIER.Ray(o, d), max, true, undefined, g, undefined, skip); return h && { t: h.timeOfImpact, n: h.normal as V3, col: h.collider };
  }
  /** a ball that flies from o along d: how far it gets, for the camera */
  ball(o: V3, d: V3, max: number, r: number, g = G_WORLD, skip?: RAPIER.RigidBody) { const h = this.w.castShape(o, { x: 0, y: 0, z: 0, w: 1 }, d, new RAPIER.Ball(r), 0, max, true, undefined, g, undefined, skip); return h ? h.time_of_impact : max; }
  owner(c: RAPIER.Collider) { return this.byCol.get(c.handle); }
  /** hurts whatever owns the collider; true when it was a target */
  damage(c: RAPIER.Collider, dmg: number, dir: V3, at: V3) {
    const o = this.byCol.get(c.handle); if (!o) return false;
    if (o.barrel?.alive) { const b = o.barrel; b.body.applyImpulseAtPoint({ x: dir.x * dmg * .9, y: dir.y * dmg * .9 + dmg * .22, z: dir.z * dmg * .9 }, at, true); b.hp -= dmg; if (b.hp <= 0) this.break(b, dir, Math.min(9, 2 + dmg * .06)); return true; }
    if (o.boss) { const l = o.boss.hit(o.part!, dmg, at); this.emit({ t: 'armor', p: { ...at }, level: l }); return l > 0; }
    if (o.foe) { const l = o.foe.hit(dmg, at); if (l === 2) this.emit({ t: 'armor', p: { ...at }, level: 2 }); return l > 0; }
    if (o.drone?.alive) { const d = o.drone; d.hp -= dmg; d.hit = 1; if (d.hp <= 0) { d.alive = false; d.back = 4; d.col.setEnabled(false); const p = d.body.translation(); this.emit({ t: 'dronedown', p: { ...p } }); } return true; }
    return false;
  }
  break(b: Barrel, dir: V3, force: number) {
    if (!b.alive) return; b.alive = false; b.back = 14;
    const p = b.body.translation(), r = b.body.rotation(), v = b.body.linvel(); this.emit({ t: 'break', p: { ...p } });
    for (let i = 0; i < NP; i++) {
      const s = this.pieces[this.next++ % this.pieces.length], a = i / 9 * Math.PI * 2, stave = s.kind === 0;
      const o = stave ? rot(r, v3(Math.sin(a) * .29, 0, Math.cos(a) * .29)) : rot(r, v3(0, i % 2 ? .3 : -.3, 0));
      s.body.setEnabled(true); s.live = true; s.life = 9 + i * .2;
      s.body.setTranslation({ x: p.x + o.x, y: p.y + o.y, z: p.z + o.z }, true); s.body.setRotation(stave ? qmul(r, yq(a)) : r, true);
      s.body.setLinvel({ x: v.x + o.x * force * 2.2 + dir.x * force * .8, y: v.y + 2 + o.y * force + force * .25, z: v.z + o.z * force * 2.2 + dir.z * force * .8 }, true);
      s.body.setAngvel({ x: Math.sin(i * 5.1) * force, y: Math.sin(i * 3.7) * force, z: Math.cos(i * 4.3) * force }, true);
    }
    b.body.setEnabled(false);
  }
  /** what is worth a kick and lies best in the direction d: its middle, how far away, how thick */
  near(o: V3, d: V3, range: number, wide: number): Aim | null {
    let best: Aim | null = null, score = 1e9; const see = (p: V3, r: number) => { const x = p.x - o.x, z = p.z - o.z, l = Math.hypot(x, z), c = (x * d.x + z * d.z) / (l || 1); if (l - r > range || Math.abs(p.y - o.y) > 2.2 + r || c < wide && l > r + .5) return; const s = l - r + (1 - c) * 2.5; if (s < score) { score = s; best = { p: { ...p }, d: l, r }; } };
    for (const b of this.barrels) if (b.alive) see(b.body.translation(), .42); for (const b of this.drones) if (b.alive) see(b.body.translation(), .5); for (const f of this.foes) if (!f.dead) see(f.heart(), .8);
    if (this.boss) for (const s of this.boss.swarm.saws) if (s.live && !s.home) see({ x: s.x, y: s.y + 1, z: s.z }, .9);
    if (this.boss?.active && this.boss.state !== 'dead') for (const n in this.boss.bodies) see(this.boss.parts[n as PartName].p, 1.5); return best;
  }
  /** pushes every loose thing in a cone, or all around (cone below -1); range in metres. `giant`: it hurts a guardian too */
  push(o: V3, d: V3, range: number, cone: number, power: number, dmg: number, lift = -1, giant = true) {
    let hits = 0;
    const each = (c: RAPIER.Collider, p: V3) => {
      const q = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }, l = Math.hypot(q.x, q.y, q.z) || 1; if (l > range || (q.x * d.x + q.y * d.y + q.z * d.z) / l < cone && l > 1.1) return;
      const k = 1 - .6 * l / range, all = cone < -1, a = all ? 1 : .6, b = all ? 0 : .5, dir = { x: q.x / l * a + d.x * b, y: Math.max(q.y / l * .5 + .32, lift), z: q.z / l * a + d.z * b }, own = this.byCol.get(c.handle);
      if (own?.barrel?.alive) { const m = own.barrel.body.mass(); own.barrel.body.applyImpulse({ x: dir.x * power * k * m, y: dir.y * power * k * m, z: dir.z * power * k * m }, true); own.barrel.body.applyTorqueImpulse({ x: dir.z * m * .5, y: 0, z: -dir.x * m * .5 }, true); own.barrel.last = { ...own.barrel.body.linvel() }; }
      if (dmg) this.damage(c, dmg * k, dir, p); hits++;
    };
    for (const b of this.barrels) if (b.alive) each(b.col, b.body.translation());
    for (const b of this.drones) if (b.alive) each(b.col, b.body.translation()); for (const f of this.foes) if (!f.dead) each(f.body.collider(0), f.heart());
    if (this.boss) hits += this.boss.swarm.boot(o, d, range, cone);
    // the blast hits a boss once, at the part closest to its centre line
    // in his opening every kick from close by goes into the open core and counts more than double: it pays to run up to him
    if (dmg && range < 3 && this.boss?.active && this.boss.kicked(o)) hits++;
    else if (dmg && giant && range < 3 && this.boss?.free && this.boss.pose.open > .5 && this.boss.reach(o)) { this.damage(this.boss.bodies.core.c, dmg * 2.5, d, this.boss.parts.core.p); hits++; }
    else if (dmg && giant && this.boss?.active) { let best = 2.6, part = ''; for (const n in this.boss.bodies) { const p = this.boss.parts[n as PartName].p, q = { x: p.x - o.x, y: p.y - o.y, z: p.z - o.z }, a = q.x * d.x + q.y * d.y + q.z * d.z, off = Math.hypot(q.x - d.x * a, q.y - d.y * a, q.z - d.z * a); if (a > 0 && a < range + 2 && off < best) { best = off; part = n; } } if (part) { this.damage(this.boss.bodies[part].c, dmg, d, this.boss.parts[part as PartName].p); hits++; } }
    return hits;
  }
  /** shakes loose things around a point */
  quake(o: V3, r: number, power: number) { for (const b of this.barrels) if (b.alive) { const p = b.body.translation(), l = Math.hypot(p.x - o.x, p.y - o.y, p.z - o.z); if (l < r) { const k = power * (1 - l / r) * b.body.mass(); b.body.applyImpulse({ x: (p.x - o.x) / (l || 1) * k * .5, y: k * .8, z: (p.z - o.z) / (l || 1) * k * .5 }, true); if (power > 6) b.last = { ...b.body.linvel() }; } } }
  step() {
    this.time += DT;
    for (const d of this.drones) {
      const q = drones[d.i], t = this.time * q.sp + d.i * 1.7; d.hit = Math.max(0, d.hit - DT * 5);
      d.body.setNextKinematicTranslation({ x: q.x + Math.sin(t) * q.ax, y: q.y + Math.sin(t * 2.1) * q.ay, z: q.z + Math.cos(t * .8) * q.ax * .5 });
      if (!d.alive && (d.back -= DT) <= 0) { d.alive = true; d.hp = 100; d.col.setEnabled(true); }
    }
    for (const b of this.barrels) if (b.alive) b.last = { ...b.body.linvel() };
    this.w.step();
    for (const b of this.barrels) {
      if (!b.alive) { if ((b.back -= DT) <= 0) { b.alive = true; b.hp = 40; b.body.setEnabled(true); b.body.setTranslation({ ...b.home, y: b.home.y + .3 }, true); b.body.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true); b.body.setLinvel(v3(), true); b.body.setAngvel(v3(), true); } continue; }
      const v = b.body.linvel(), dv = Math.hypot(v.x - b.last.x, v.y - b.last.y, v.z - b.last.z), p = b.body.translation();
      if (dv > 8.5) this.break(b, { x: v.x * .1, y: 0, z: v.z * .1 }, 4); else if (dv > 4.5) b.hp -= dv * 1.6;
      if (p.y < surface(p.x, p.z) - 3) { b.alive = false; b.back = 1; b.body.setEnabled(false); }
    }
    for (const s of this.pieces) if (s.live && (s.life -= DT) <= 0) { s.live = false; s.body.setEnabled(false); }
  }
}
/** a body for a wild enemy: shots hit it, nobody stumbles over it */
export function foeCollider(w: World, f: Foe, r: number, half: number) { const b = w.w.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(f.p.x, f.p.y + 1, f.p.z)), c = w.w.createCollider(RAPIER.ColliderDesc.capsule(half, r).setRotation({ x: Math.SQRT1_2, y: 0, z: 0, w: Math.SQRT1_2 }).setCollisionGroups(groups(G.boss, G.player)), b); w.own(c, { foe: f }); return b; }
export const yq = (a: number) => ({ x: 0, y: Math.sin(a / 2), z: 0, w: Math.cos(a / 2) });
type Q = { x: number; y: number; z: number; w: number };
export function qmul(a: Q, b: Q): Q { return { x: a.w * b.x + a.x * b.w + a.y * b.z - a.z * b.y, y: a.w * b.y - a.x * b.z + a.y * b.w + a.z * b.x, z: a.w * b.z + a.x * b.y - a.y * b.x + a.z * b.w, w: a.w * b.w - a.x * b.x - a.y * b.y - a.z * b.z }; }
export function rot(q: Q, v: V3): V3 { const tx = 2 * (q.y * v.z - q.z * v.y), ty = 2 * (q.z * v.x - q.x * v.z), tz = 2 * (q.x * v.y - q.y * v.x); return { x: v.x + q.w * tx + q.y * tz - q.z * ty, y: v.y + q.w * ty + q.z * tx - q.x * tz, z: v.z + q.w * tz + q.x * ty - q.y * tx }; }
