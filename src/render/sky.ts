import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, positionWorld, cameraPosition, texture, mix, smoothstep, clamp, asin, atan, pow, exp, max, dot, fog, uniform, time } from './tsl';
import { SUN, TURN } from './sun';
import { drown, murk, wet, level } from './deep'; import { settings, on } from '../options';
import info from '../../public/tex/sky.json';

export { SUN };
export const HAZE = new THREE.Color(.50, .63, .80);

/** 0 = clear day, 1 = the smoky, copper light around a fight */
export const drama = uniform(0);
/** the Dreadnova: a star that should not be there by day. It grows with every guardian you beat. 0..1 */
export const nova = uniform(.12); export const NOVA = new THREE.Vector3(.52, .36, -.69).normalize(); const nr = new THREE.Vector3(0, 1, 0).cross(NOVA).normalize(), nu = NOVA.clone().cross(nr);
const star = (d: any) => { const x = dot(d, vec3(nr.x, nr.y, nr.z)), y = dot(d, vec3(nu.x, nu.y, nu.z)), f = smoothstep(.5, .8, dot(d, vec3(NOVA.x, NOVA.y, NOVA.z))), r = vec2(x, y).length().div(nova.mul(.055).add(.0065)).toVar(), beat = time.mul(.7).sin().mul(.06).add(1); const core = smoothstep(1, .45, r), halo = exp(r.mul(-.55)).mul(.55), ray = (p: any, q: any) => exp(p.abs().mul(-190)).mul(exp(q.abs().mul(float(-26).div(nova.mul(3).add(1))))).mul(.8); return mix(vec3(.55, .35, 1.25), vec3(.75, 1.05, 1.9), halo).mul(halo.mul(beat)).add(vec3(2.6, 2.5, 3.1).mul(core)).add(vec3(.8, .75, 1.5).mul(ray(x, y).add(ray(y, x)))).mul(f); };
let tex: THREE.Texture;
export async function loadSky(load: () => Promise<THREE.Texture>) { tex = await load(); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.wrapS = THREE.RepeatWrapping; }

/** colour of the sky in a direction, decoded from the packed photograph */
export const skyColor = Fn(([d]: any[]) => {
  const el = asin(clamp(d.y, -1, 1)), u = atan(d.z, d.x).sub(TURN).div(Math.PI * 2).add(.5), row = float(.5).sub(max(el, .012).div(Math.PI)).mul(info.h / info.rows);
  const c = pow(texture(tex, vec2(u, float(1).sub(row))).level(0).rgb, vec3(info.gamma)).mul(info.max);
  const h = vec3(HAZE.r, HAZE.g, HAZE.b), glow = pow(max(dot(d, vec3(SUN.x, SUN.y, SUN.z)), 0), 6).mul(.35);
  return mix(c.mul(vec3(.92, 1.0, 1.12)), h.add(vec3(1, .82, .55).mul(glow)), exp(max(el, 0).mul(-9)).mul(.85));
});

/** 0: smoke and rust of the iron yard, 1: the cold storm Undertow brings */ export const cold = uniform(0);
const SM = () => mix(vec3(.225, .165, .125), vec3(.050, .125, .145), cold), GL = () => mix(vec3(1.0, .52, .20), vec3(.30, .72, .70), cold);
/** the photographed sky, or the same sky behind the smoke of a battle */
const moody = (d: any) => { const c = skyColor(d).toVar(), l = dot(c, vec3(.25, .6, .15)), sunK = pow(max(dot(d, vec3(SUN.x, SUN.y, SUN.z)), 0), 5), smog = exp(max(d.y, 0).mul(-4.2)).mul(.92); const dark = mix(mix(vec3(l), c, .45).mul(mix(vec3(.40, .37, .37), vec3(.22, .36, .40), cold)), SM().add(GL().mul(sunK.mul(.75))), smog); return mix(c, dark, drama); };

/** Clouds that drift: thin ones high up in the sky, and the shadows of all of them on the land. `noise` = any picture with soft patches in its small copies */
const drift = uniform(0), patches = (n: THREE.Texture, p: any) => { const w = time.mul(.0011), a = texture(n, p.add(vec2(w, w.mul(.35)))).level(4.2).g, b = texture(n, p.mul(2.3).add(vec2(w.mul(1.7), w.mul(-.4)))).level(3.4).g; return a.mul(.66).add(b.mul(.34)); };
/** 1 in the sun, less in the shadow of a cloud */ export const shadeOfClouds = (n: THREE.Texture) => Fn(() => { const p = positionWorld.xz.sub(vec2(SUN.x, SUN.z).mul(positionWorld.y.sub(900).div(SUN.y))); return mix(float(1), smoothstep(.335, .275, patches(n, p.mul(.00021))).mul(.62).add(.38), drift.min(1)); })();
const veil = (n: THREE.Texture, d: any) => { const p = d.xz.div(max(d.y, .02).add(.10)), k = patches(n, p.mul(.055)); return smoothstep(.29, .37, k).mul(smoothstep(.03, .22, d.y)).mul(.42).mul(drift); };
export function buildSky(scene: THREE.Scene, renderer: THREE.WebGPURenderer, /** for the drifting clouds, if there are any */ noise: THREE.Texture | null = null) {
  drift.value = settings.clouds;
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  m.colorNode = Fn(() => { const d = positionWorld.sub(cameraPosition).normalize(); const open = moody(d).add(star(d)), sky = noise ? mix(open, mix(vec3(.80, .86, .95), vec3(1.25, 1.10, .90), pow(max(dot(d, vec3(SUN.x, SUN.y, SUN.z)), 0), 4)).mul(drama.mul(-.7).add(1)), veil(noise, d)) : open; return mix(mix(vec3(.20, .24, .25), sky, smoothstep(-.12, .0, d.y)), murk(d, max(level.sub(cameraPosition.y), 0)), wet); })();
  const s = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 24), m); s.frustumCulled = false; s.renderOrder = -10; scene.add(s);
  // surroundings for reflections and soft light come from the same sky
  const env = new THREE.Scene(), me = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }); me.colorNode = Fn(() => { const d = positionWorld.normalize(); return mix(mix(vec3(.16, .19, .13), vec3(.12, .10, .085), drama), moody(d), smoothstep(-.12, .02, d.y)); })();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), me)); const pm = new THREE.PMREMGenerator(renderer); const day = pm.fromScene(env, 0, .1, 100).texture; drama.value = 1; const dusk = pm.fromScene(env, 0, .1, 100).texture; cold.value = 1; const storm = pm.fromScene(env, 0, .1, 100).texture; cold.value = 0; drama.value = 0; scene.environment = day; scene.environmentIntensity = 1.0;
  // haze: denser in the valley, lighter up high, warmer towards the sun
  const amount = uniform(settings.haze); on('haze', () => { amount.value = settings.haze; });
  scene.fogNode = drown(fog(Fn(() => { const d = positionWorld.sub(cameraPosition).normalize(); const k = max(dot(d, vec3(SUN.x, SUN.y, SUN.z)), 0); return mix(vec3(HAZE.r, HAZE.g, HAZE.b).add(vec3(1, .82, .55).mul(pow(k, 6).mul(.35))), SM().add(GL().mul(pow(k, 5).mul(.75))), drama); })(),
    Fn(() => { const v = positionWorld.sub(cameraPosition), l = v.length(), thin = exp(max(positionWorld.y.add(cameraPosition.y).mul(.5).add(120), 0).mul(-.0022)); return float(1).sub(exp(l.mul(-.00018).mul(thin.mul(.8).add(.2)).mul(amount)).mul(float(1).sub(float(1).sub(exp(l.mul(-.0062))).mul(drama).mul(exp(max(positionWorld.y.sub(cameraPosition.y), 0).mul(-.007)).mul(.58).add(.22))))); /* the smoke of a battle lies on the ground: mountains stand out of it */ })()));
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .90, .74), 4.6); scene.add(sun, sun.target);
  const A = new THREE.Color(1, .90, .74), B = new THREE.Color(1, .66, .36), C = new THREE.Color(.62, .92, 1);
  return { sun, sky: s, fogAmount: amount, light(k: number, wet = false) { drama.value = k; cold.value = wet ? 1 : 0; sun.color.lerpColors(A, wet ? C : B, k); sun.intensity = 4.6 + k * .9; scene.environment = k > .5 ? wet ? storm : dusk : day; scene.environmentIntensity = k > .5 ? 1.75 - k * .35 : 1 - k * .30; } };
}
