import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
import { bloom } from 'three/examples/jsm/tsl/display/BloomNode.js'; import { ao } from 'three/examples/jsm/tsl/display/GTAONode.js'; import { sss } from 'three/examples/jsm/tsl/display/SSSNode.js';
import { fxaa } from 'three/examples/jsm/tsl/display/FXAANode.js'; import { smaa } from 'three/examples/jsm/tsl/display/SMAANode.js'; import { traa } from 'three/examples/jsm/tsl/display/TRAANode.js'; import { sharpen } from 'three/examples/jsm/tsl/display/SharpenNode.js'; import { dof } from 'three/examples/jsm/tsl/display/DepthOfFieldNode.js';
import { settings, std, on, type Id, type QualityName, type Values } from '../../options';
import { rays, flare, smear, fringe } from './lens'; import { SUN } from '../sun'; import { drama } from '../sky'; import { wet } from '../deep';
const { pass, vec4, float, uniform, mix, smoothstep, length, screenUV, screenCoordinate, mrt, output, velocity, renderOutput, convertToTexture, fract, sin, dot, vec2, time } = T as any;

/** From the drawn world to the finished picture. Every effect is only there when it is switched on: with none of them the world goes straight to the screen, as on phones.
 *  Whatever changes the way the picture is built (which effects, which kind of smooth edges) puts it together anew, strengths are only numbers. */
const BUILD: Id[] = ['edges', 'sharpen', 'ao', 'aoK', 'contact', 'rays', 'bloom', 'flare', 'blur', 'dof', 'grain', 'corners', 'fringe'], NUMBERS: Id[] = ['aoR', 'bloomK', 'rays', 'flare', 'blur', 'dof', 'grain', 'corners', 'fringe', 'sharpen'];
export class Picture {
  /** the world as it is drawn before anything is added to it; null = straight to the screen */ first: any = null; private pipe: THREE.RenderPipeline | null = null; private old: { dispose?: () => void }[] = []; private made: { dispose?: () => void }[] = []; private touched = new Set<Id>(); private shape = '';
  private u = { aoR: uniform(.5), bloomK: uniform(1), rays: uniform(0), flare: uniform(0), blur: uniform(0), dof: uniform(0), grain: uniform(0), corners: uniform(0), fringe: uniform(0), sharpen: uniform(0) } as Record<string, any>;
  /** where the sun stands in the picture, how much it can be seen; the camera one picture ago; how far away he is and how far everything is sharp */
  private sunAt = uniform(new THREE.Vector2()); private sunK = uniform(0); private inv = uniform(new THREE.Matrix4()); private world = uniform(new THREE.Matrix4()); private view0 = uniform(new THREE.Matrix4()); private proj0 = uniform(new THREE.Matrix4()); private safe = uniform(0); private focus = uniform(5); private range = uniform(60); private last = new THREE.Matrix4(); private lastP = new THREE.Matrix4(); private v = new THREE.Vector3();
  /** soft: the canvas smooths edges by itself; plain = the level to take, whatever the player changed (?light) */
  constructor(private r: THREE.WebGPURenderer, private scene: THREE.Scene, private cam: THREE.PerspectiveCamera, private sun: THREE.DirectionalLight, private soft: boolean, private plain: QualityName | null) {
    for (const id of new Set([...BUILD, ...NUMBERS])) on(id, () => { this.touched.add(id); this.set(); }); this.set();
  }
  private get<K extends Id>(id: K): Values[K] { return this.plain && !this.touched.has(id) ? std(id, this.plain) : settings[id]; }
  private set() {
    for (const n of NUMBERS) this.u[n].value = this.get(n) as number; this.u.sharpen.value = 2 - (this.get('sharpen') as number) * 2; const g = (id: Id) => this.get(id), shape = BUILD.map(id => typeof g(id) === 'number' && id !== 'aoK' ? +!!g(id) : g(id)).join(); if (shape === this.shape) return; this.shape = shape; this.build();
  }
  private build() {
    const g = <K extends Id>(id: K) => this.get(id), u = this.u, edges = g('edges'), some = g('sharpen') || g('ao') || g('contact') || g('rays') || g('bloom') || g('flare') || g('blur') || g('dof') || g('grain') || g('corners') || g('fringe'); this.old.push(...this.made); this.made = [];
    if (!some && (edges === 'msaa' && this.soft || edges === 'off' && !this.soft)) { this.pipe = null; this.first = null; return; }
    const keep = <N>(n: N) => { this.made.push(n as any); return n as any; }, p = this.first = keep(pass(this.scene, this.cam, { samples: edges === 'msaa' ? 4 : 0 })), taa = edges === 'taa'; if (taa) p.setMRT(mrt({ output, velocity }));
    const raw = p.getTextureNode('output'), depth = p.getTextureNode('depth'); let c: any = g('fringe') ? fringe(raw, u.fringe) : raw.rgb;
    if (g('ao')) { /* normals come from depth, so smoke and glass leave no marks in the soft shade */ const a = keep(ao(depth, null as any, this.cam)), k = g('aoK') as number; a.resolutionScale = [.5, .5, .75, 1][k - 1]; a.samples.value = [8, 16, 20, 32][k - 1]; a.radius = u.aoR; c = c.mul(mix(float(1), a.getTextureNode().r, .75)); }
    if (g('contact')) { const s = keep(sss(depth, this.cam, this.sun)); s.maxDistance.value = .32; s.thickness.value = .05; s.resolutionScale = .75; /* fades out where grass gets smaller than a pixel */ c = c.mul(mix(float(1), s.getTextureNode().r, smoothstep(46, 12, p.getViewZNode().negate()).mul(.5))); }
    if (taa) c = keep(traa(keep(convertToTexture(vec4(c, 1))), depth, p.getTextureNode('velocity'), this.cam)).rgb;
    if (g('blur')) c = smear(keep(convertToTexture(vec4(c, 1))), depth, p.getViewZNode(), { inv: this.inv, world: this.world, view: this.view0, proj: this.proj0, near: this.safe, k: u.blur });
    if (g('dof')) c = keep(dof(keep(convertToTexture(vec4(c, 1))), p.getViewZNode(), this.focus, this.range, u.dof.mul(2.2))).rgb;
    if (g('rays')) c = c.add(rays(depth, this.sunAt).mul(this.sunK).mul(u.rays)); if (g('bloom')) c = c.add(keep(bloom(raw, .32, .5, 1.6)).rgb.mul(u.bloomK)); if (g('flare')) c = c.add(flare(depth, this.sunAt).mul(this.sunK).mul(u.flare));
    if (g('corners')) c = c.mul(smoothstep(1.05, .35, length(screenUV.sub(.5)).mul(1.25)).oneMinus().mul(u.corners).oneMinus()); if (g('grain')) { const n = fract(sin(dot(screenCoordinate.xy.div(1.5).floor().add(vec2(time.mul(24).floor().mul(17).mod(311), time.mul(24).floor().mul(29).mod(173))), vec2(12.9898, 78.233))).mul(43758.5453)).sub(.5); c = c.mul(n.mul(u.grain).mul(.55).add(1)).add(n.mul(u.grain).mul(.012)).max(0); }
    let o: any = vec4(c, 1); const after = edges === 'fxaa' || edges === 'smaa' || g('sharpen'); if (after) { /* these look at the finished colours */ o = renderOutput(o); if (edges === 'fxaa') o = keep(fxaa(o)); else if (edges === 'smaa') o = keep(smaa(o)); if (g('sharpen')) o = keep(sharpen(o, u.sharpen, true)); o = vec4(o.rgb, 1); }
    this.pipe ??= new THREE.RenderPipeline(this.r); this.pipe.outputColorTransform = !after; this.pipe.outputNode = o; this.pipe.needsUpdate = true;
  }
  /** far: from the camera to the hero; own = through his own eyes, 0..1 */
  update(far: number, own: number) {
    if (!this.pipe) return; const c = this.cam, v = this.v.copy(SUN).multiplyScalar(1000).add(c.position).project(c), ahead = c.getWorldDirection(new THREE.Vector3()).dot(SUN); this.sunAt.value.set(v.x * .5 + .5, .5 - v.y * .5); this.sunK.value = Math.min(1, Math.max(0, (ahead - .25) / .45)) * (wet.value > .5 ? 0 : 1) * (1 + (drama.value as number) * .5);
    this.view0.value.copy(this.last); this.proj0.value.copy(this.lastP); this.inv.value.copy(c.projectionMatrixInverse); this.world.value.copy(c.matrixWorld); this.last.copy(c.matrixWorldInverse); this.lastP.copy(c.projectionMatrix); this.safe.value = own > .5 ? .9 : far + .9; this.focus.value = own > .5 ? 26 : far + 6; this.range.value = own > .5 ? 60 : 46;
  }
  draw() { if (this.pipe) this.pipe.render(); else this.r.render(this.scene, this.cam); if (this.old.length) { for (const o of this.old) o.dispose?.(); this.old = []; } }
}
