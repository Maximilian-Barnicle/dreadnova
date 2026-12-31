import * as THREE from 'three/webgpu';
/** A piece of the world that nobody needs in the first minute. It comes while the game already runs, the nearest first, and shows up when all of it is ready to be drawn. */
export interface Part { name: string; x: number; z: number; /** nearer than this it has to be there before the game starts */ near: number; /** builds everything in a room of its own; what it returns is done as soon as the thing can be drawn */ make: (room: THREE.Scene) => Promise<(() => void) | void> }
const frame = () => new Promise<void>(r => { const t = setTimeout(r, 120); requestAnimationFrame(() => { clearTimeout(t); setTimeout(r); }); }), size = new THREE.Vector2();
/** the programs are made for the picture that the pass draws into, not for the screen */
const aim = (r: any, p: any) => { const t = r.getRenderTarget(), m = r.getMRT(), c = r.contextNode; p._setupRenderTarget(r); r.getDrawingBufferSize(size); p.setSize(size.x, size.y); r.setRenderTarget(p.renderTarget); r.setMRT(p._mrt); if (p.contextNode !== null) r.contextNode = p._getContextNode(r); return () => { r.setRenderTarget(t); r.setMRT(m); r.contextNode = c; }; };
/** shows everything for a moment, also what is hidden or out of sight; returns the way back */
const reveal = (o: THREE.Object3D) => { const was: [THREE.Object3D, boolean, boolean][] = []; o.traverse(q => { was.push([q, q.visible, q.frustumCulled]); q.visible = true; q.frustumCulled = false; }); return () => { for (const [q, v, f] of was) { q.visible = v; q.frustumCulled = f; } }; };

export class Eyes {
  /** pass = the picture that is drawn before the glow is added, if there is one */
  constructor(private r: THREE.WebGPURenderer, private scene: THREE.Scene, private cam: THREE.Camera, private pass: () => unknown) {}
  /** Builds the programs of a thing without drawing it, a few in every picture, so the game goes on meanwhile. all = also of the parts that are hidden or behind the camera */
  ready(o: THREE.Object3D, all: boolean): Promise<void> { const hide = all ? reveal(o) : null, pass = this.pass(), back = pass ? aim(this.r, pass) : null; try { return (this.r as any).compileAsync(o, this.cam, this.scene); } finally { back?.(); hide?.(); } }
  /** adds it and draws it once, far outside of the picture or not: its numbers and pictures and its shadow go to the graphics chip now and not in the middle of a fight */
  async add(o: THREE.Object3D) { const hide = reveal(o); this.scene.add(o); await frame(); hide(); }
}
export class Later {
  private wait: Part[]; private on = false; private all: Promise<void>; private full!: () => void; readonly here = new Set<string>(); /** something is being built right now */ busy = false; private first: string[] = []; private asked: [string, () => void][] = [];
  constructor(parts: Part[], private eyes: Eyes, private scene: THREE.Scene, /** what every part needs before it is shown */ private dress: (room: THREE.Object3D) => void, /** a part is about to come */ private next: () => void) { this.wait = [...parts]; this.all = new Promise(y => { this.full = y; }); }
  private async bring(p: Part, calm: boolean) {
    const room = new THREE.Group(); room.name = p.name; const done = await p.make(room as unknown as THREE.Scene); this.dress(room); this.busy = true;
    try { if (calm) { room.updateMatrixWorld(true); await this.eyes.ready(room, true); for (const o of [...room.children]) await this.eyes.add(o); } else for (const o of [...room.children]) this.scene.add(o); done?.(); this.here.add(p.name); for (const [n, f] of this.asked) if (n === p.name) f(); } finally { this.busy = false; }
  }
  /** the player wants to go there: these come next. Done when they are there */
  async need(...names: string[]) { this.first = names; await Promise.all(names.filter(n => !this.here.has(n)).map(n => new Promise<void>(r => this.asked.push([n, r])))); }
  private sort(x: number, z: number) { const now = this.wait.find(p => this.first.includes(p.name)); if (now) return now; this.wait.sort((a, b) => Math.hypot(a.x - x, a.z - z) - a.near - Math.hypot(b.x - x, b.z - z) + b.near); return this.wait[0]; }
  /** what stands around this place, before the game starts; all = everything (tests and films) */
  async before(x: number, z: number, all = false) { for (let p; (p = this.sort(x, z)) && (all || Math.hypot(p.x - x, p.z - z) < p.near);) { await this.bring(p, false); this.wait.splice(this.wait.indexOf(p), 1); } }
  /** everything else, one after the other; `where` = the place of the player */
  async rest(where: () => { x: number; z: number }) {
    if (this.on) return this.all; this.on = true; let bad = 0;
    while (this.wait.length) { const w = where(), p = this.sort(w.x, w.z); this.next(); try { await this.bring(p, true); this.wait.splice(this.wait.indexOf(p), 1); } catch (e) { console.warn('later', p.name, e); if (++bad > 20) return; await new Promise(r => setTimeout(r, 4000)); } }
    this.full(); return this.all;
  }
}
