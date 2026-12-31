import * as THREE from 'three/webgpu';
import { Fn, If, vec2, vec4, sin, cos, cross, length, vec3, float, positionWorld, cameraPosition, texture, mix, smoothstep, clamp, asin, atan, pow, exp, max, dot, fog, uniform, time } from './tsl';
import { mx_noise_float as noise3 } from 'three/tsl'; import { settings } from '../settings'; import { on } from '../options'; import { SUN, SUN0, TURN, sunDir, bright } from './sun'; const mx_noise_float = noise3 as any;
import { drown, murk, wet, level } from './deep';
import info from '../../public/tex/sky.json';

export { SUN };
/** room for the pictures of Milky Way and nebula, painted when the first evening comes (./night.ts) */
const W = ['low', 'phone', 'lite'].includes(settings.quality) ? 1024 : 2048, canvas = () => { const t = new THREE.RenderTarget(W, W / 2, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: false }); t.texture.wrapS = THREE.RepeatWrapping; t.texture.minFilter = t.texture.magFilter = THREE.LinearFilter; return t; }; export const milky = canvas(), gassy = canvas();
/** what ./night.ts changes: shares of day, golden light and night (together 1), stars, colour of the haze and of the light in it, the turned photo with its sun, moon, turned stars, nebula */
export const sky = {
  day: uniform(1), gold: uniform(0), night: uniform(0), stars: uniform(0), haze: uniform(new THREE.Color(.50, .63, .80)), glow: uniform(new THREE.Color(.35, .287, .1925)), turn: uniform(0), ghost: uniform(SUN0.clone()), away: uniform(0), moon: uniform(0), spin: uniform(0), nebula: uniform(0), milk: texture(milky.texture), gas: texture(gassy.texture),
  /** the sky of stars turns around the north pole once a day */ turned(d: any, s: number) { const p = vec3(0, .62, -.7846), a = sky.spin.mul(s), c = cos(a); return d.mul(c).add(cross(p, d).mul(sin(a))).add(p.mul(dot(p, d).mul(float(1).sub(c)))); },
  /** a place in the pictures of Milky Way and nebula */ at(d: any) { const q = sky.turned(d, 1); return vec2(atan(q.z, q.x).div(Math.PI * 2).add(1).fract(), asin(clamp(q.y, -1, 1)).div(Math.PI).add(.5)); },
  /** 1 = no cloud there */ clear(d: any) { const c = photo(d); return float(1).sub(cloudy(c)); }
};

/** 0 = clear day, 1 = the smoky, copper light around a fight */
export const drama = uniform(0);
/** the Dreadnova: a star that should not be there by day. It grows with every guardian you beat. 0..1 */
export const nova = uniform(.12); export const NOVA = new THREE.Vector3(.52, .36, -.69).normalize(); const nr = new THREE.Vector3(0, 1, 0).cross(NOVA).normalize(), nu = NOVA.clone().cross(nr);
const star = (d: any) => { const x = dot(d, vec3(nr.x, nr.y, nr.z)), y = dot(d, vec3(nu.x, nu.y, nu.z)), f = smoothstep(.5, .8, dot(d, vec3(NOVA.x, NOVA.y, NOVA.z))), r = vec2(x, y).length().div(nova.mul(.055).add(.0065)).toVar(), beat = time.mul(.7).sin().mul(.06).add(1); const core = smoothstep(1, .45, r), halo = exp(r.mul(-.55)).mul(.55), ray = (p: any, q: any) => exp(p.abs().mul(-190)).mul(exp(q.abs().mul(float(-26).div(nova.mul(3).add(1))))).mul(.8); return mix(vec3(.55, .35, 1.25), vec3(.75, 1.05, 1.9), halo).mul(halo.mul(beat)).add(vec3(2.6, 2.5, 3.1).mul(core)).add(vec3(.8, .75, 1.5).mul(ray(x, y).add(ray(y, x)))).mul(f); };
let tex: THREE.Texture;
export async function loadSky(load: () => Promise<THREE.Texture>) { tex = await load(); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.wrapS = THREE.RepeatWrapping; }

const photo = (d: any) => { const el = asin(clamp(d.y, -1, 1)), u = atan(d.z, d.x).sub(TURN).sub(sky.turn).div(Math.PI * 2).add(.5), row = float(.5).sub(max(el, .012).div(Math.PI)).mul(info.h / info.rows); return pow(texture(tex, vec2(u, float(1).sub(row))).level(0).rgb, vec3(info.gamma)).mul(info.max); };
/** clouds are grey, the sky between them is blue */ const cloudy = (c: any) => smoothstep(.58, .86, c.r.div(max(c.b, .001)));
/** colour of the sky in a direction: the photograph, decoded; in the evening and by night its clouds stand in another sky */
export const skyColor = Fn(([d]: any[]) => {
  const c = photo(d).toVar(), up = max(asin(clamp(d.y, -1, 1)), 0).toVar(), near = max(dot(d, sunDir), 0).toVar(), o = vec3(0).toVar(), K = cloudy(c).toVar(), L = dot(c, vec3(.25, .6, .15)).toVar();
  /* the sun of the photo is covered when the real one stands elsewhere */ const g = clamp(pow(max(dot(d, sky.ghost), 0), 90).mul(sky.away).mul(1.6), 0, 1); c.assign(mix(c, vec3(.42, .50, .62), g)); L.assign(mix(L, .48, g));
  o.addAssign(c.mul(vec3(.92, 1.0, 1.12)).mul(sky.day));
  If(sky.gold.greaterThan(.002), () => { const side = near.mul(near), low = exp(up.mul(-2.6)), air = mix(mix(vec3(.075, .135, .31), vec3(.44, .30, .40), low), mix(vec3(.16, .18, .36), vec3(1.30, .58, .20), low), side), cl = mix(vec3(.50, .36, .46), vec3(1.75, .82, .40), side.mul(.75).add(low.mul(.25))).mul(L.mul(1.05).add(.10)); o.addAssign(mix(air, cl, K.mul(.9)).mul(sky.gold)); });
  If(sky.night.greaterThan(.002), () => { const air = mix(vec3(.0075, .0155, .042), vec3(.026, .052, .105), exp(up.mul(-3.6))).toVar(), q = sky.at(d); air.addAssign(sky.milk.sample(q).level(0).rgb.mul(sky.stars).mul(smoothstep(.0, .35, up)));
    air.addAssign(sky.gas.sample(q).level(0).rgb.mul(sky.nebula).mul(smoothstep(-.05, .30, up))); const moonlit = pow(near, 10).mul(sky.moon), cl = vec3(.030, .046, .086).add(vec3(.24, .29, .38).mul(moonlit)).add(sky.gas.sample(q).level(0).rgb.mul(sky.nebula).mul(.45)).mul(L.mul(1.5).add(.12)); air.addAssign(vec3(.075, .095, .14).mul(pow(near, 40)).mul(sky.moon)); o.addAssign(mix(air, cl, K.mul(.86)).mul(sky.night)); });
  return mix(o, sky.haze.add(sky.glow.mul(pow(near, 6))), exp(up.mul(-9)).mul(.85));
});
/** the disc of the sun, and of the moon with its seas; behind clouds they only shine through */
const discs = (d: any) => { const c = dot(d, sunDir), out = vec3(0).toVar(), k = sky.clear(d); If(sky.away.greaterThan(.01).and(sky.moon.lessThan(.001)), () => { const r = float(1).sub(c); out.addAssign(mix(vec3(9, 7.4, 5.2), vec3(9, 3.6, .9), sky.gold).mul(smoothstep(.00022, .00014, r).mul(k.mul(.8).add(.2)).add(exp(r.mul(-420)).mul(.16)).add(exp(r.mul(-60)).mul(.035))).mul(sky.away)); });
  If(sky.moon.greaterThan(.001).and(c.greaterThan(.996)), () => { const e = d.sub(sunDir).div(.034), r = length(e), sea = mx_noise_float(e.mul(1.7).add(3)).mul(.5).add(mx_noise_float(e.mul(4.6)).mul(.22)), face = float(.80).add(sea.mul(.55)).mul(max(float(1).sub(r.mul(r)), 0).sqrt().mul(.45).add(.62)); out.addAssign(vec3(1.25, 1.32, 1.45).mul(face).mul(smoothstep(1.0, .95, r)).mul(k.mul(.86).add(.14)).mul(sky.moon)); }); return out; };

/** 0: smoke and rust of the iron yard, 1: the cold storm Undertow brings */ export const cold = uniform(0);
const SM = () => mix(vec3(.225, .165, .125), vec3(.050, .125, .145), cold), GL = () => mix(vec3(1.0, .52, .20), vec3(.30, .72, .70), cold);
/** the photographed sky, or the same sky behind the smoke of a battle */
const moody = (d: any) => { const c = skyColor(d).toVar(), l = dot(c, vec3(.25, .6, .15)), sunK = pow(max(dot(d, sunDir), 0), 5), smog = exp(max(d.y, 0).mul(-4.2)).mul(.92), lit = sky.day.add(sky.gold.mul(.62)).add(sky.night.mul(.16)); const dark = mix(mix(vec3(l), c, .45).mul(mix(vec3(.40, .37, .37), vec3(.22, .36, .40), cold)), SM().add(GL().mul(sunK.mul(.75))).mul(lit), smog); return mix(c, dark, drama); };

/** Clouds that drift: thin ones high up in the sky, and the shadows of all of them on the land. `noise` = any picture with soft patches in its small copies */
const drift = uniform(0), patches = (n: THREE.Texture, p: any) => { const w = time.mul(.0011), a = texture(n, p.add(vec2(w, w.mul(.35)))).level(4.4).g, b = texture(n, p.mul(2.3).add(vec2(w.mul(1.7), w.mul(-.4)))).level(4).g; return a.mul(.66).add(b.mul(.34)); };
/** 1 in the sun, less in the shadow of a cloud */ export const shadeOfClouds = (n: THREE.Texture) => Fn(() => { const p = positionWorld.xz.sub(vec2(SUN.x, SUN.z).mul(positionWorld.y.sub(900).div(SUN.y))); return mix(float(1), smoothstep(.216, .172, patches(n, p.mul(.00021))).mul(.54).add(.46), drift.min(1)); })();
const veil = (n: THREE.Texture, d: any) => { const p = d.xz.div(max(d.y, .02).add(.10)), k = patches(n, p.mul(.055)); return smoothstep(.165, .235, k).mul(smoothstep(.03, .22, d.y)).mul(.36).mul(drift); };
export function buildSky(scene: THREE.Scene, renderer: THREE.WebGPURenderer, /** for the drifting clouds, if there are any */ noise: THREE.Texture | null = null) {
  drift.value = settings.clouds;
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  m.colorNode = Fn(() => { const d = positionWorld.sub(cameraPosition).normalize(); const open = moody(d).add(discs(d).mul(float(1).sub(drama.mul(.85)))).add(star(d)), full = noise ? mix(open, mix(vec3(.80, .86, .95), vec3(1.25, 1.10, .90), pow(max(dot(d, sunDir), 0), 4)).mul(drama.mul(-.7).add(1)).mul(bright), veil(noise, d)) : open; return mix(mix(vec3(.20, .24, .25).mul(bright), full, smoothstep(-.12, .0, d.y)), murk(d, max(level.sub(cameraPosition.y), 0)), wet); })();
  const s = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 24), m); s.frustumCulled = false; s.renderOrder = -10; scene.add(s);
  // surroundings for reflections and soft light come from the same sky
  const env = new THREE.Scene(), me = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }); me.colorNode = Fn(() => { const d = positionWorld.normalize(); return mix(mix(vec3(.16, .19, .13), vec3(.12, .10, .085), drama).mul(bright), moody(d), smoothstep(-.12, .02, d.y)); })();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), me)); const pm = new THREE.PMREMGenerator(renderer), soft: Record<string, THREE.RenderTarget | null> = { day: null, dusk: null, storm: null }, made: Record<string, number> = {}; let turnNo = 0;
  /** soft light from the sky as it is now; made anew when the hour has gone on a little */ const softly = (k: 'day' | 'dusk' | 'storm') => { if (made[k] === turnNo && soft[k]) return soft[k]!.texture; const a = drama.value, b = cold.value; drama.value = k === 'day' ? 0 : 1; cold.value = k === 'storm' ? 1 : 0; soft[k] = pm.fromScene(env, 0, .1, 100, soft[k] ? { renderTarget: soft[k] } as any : {}); drama.value = a; cold.value = b; made[k] = turnNo; return soft[k]!.texture; };
  scene.environment = softly('day'); softly('dusk'); softly('storm'); scene.environmentIntensity = 1.0;
  // haze: denser in the valley, lighter up high, warmer towards the sun
  const amount = uniform(settings.haze); on('haze', () => { amount.value = settings.haze; });
  scene.fogNode = drown(fog(Fn(() => { const d = positionWorld.sub(cameraPosition).normalize(); const k = max(dot(d, sunDir), 0); return mix(sky.haze.add(sky.glow.mul(pow(k, 6))), SM().add(GL().mul(pow(k, 5).mul(.75))).mul(sky.day.add(sky.gold.mul(.62)).add(sky.night.mul(.16))), drama); })(),
    Fn(() => { const v = positionWorld.sub(cameraPosition), l = v.length(), thin = exp(max(positionWorld.y.add(cameraPosition.y).mul(.5).add(120), 0).mul(-.0022)); return float(1).sub(exp(l.mul(-.00018).mul(thin.mul(.8).add(.2)).mul(amount)).mul(float(1).sub(float(1).sub(exp(l.mul(-.0062))).mul(drama).mul(exp(max(positionWorld.y.sub(cameraPosition.y), 0).mul(-.007)).mul(.58).add(.22))))); /* the smoke of a battle lies on the ground: mountains stand out of it */ })()));
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .90, .74), 4.6); scene.add(sun, sun.target);
  const A = new THREE.Color(1, .90, .74), B = new THREE.Color(1, .66, .36), C = new THREE.Color(.62, .92, 1);
  return { sun, sky: s, fogAmount: amount, /** the hour, see ./night.ts */ light(k: number, wet = false, day?: { color: THREE.Color; power: number; ambient: number; stale(): boolean }) { drama.value = k; cold.value = wet ? 1 : 0; const P = day ? day.power / 4.6 : 1; sun.color.lerpColors(day?.color ?? A, wet ? C : B, k * (.4 + .6 * P)); sun.intensity = (4.6 + k * .9) * P; if (day?.stale()) turnNo++; scene.environment = softly(k > .5 ? wet ? 'storm' : 'dusk' : 'day'); scene.environmentIntensity = (k > .5 ? 1.75 - k * .35 : 1 - k * .30) * (day?.ambient ?? 1); } };
}
