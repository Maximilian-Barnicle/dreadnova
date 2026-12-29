import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, positionWorld, cameraPosition, texture, mix, smoothstep, clamp, asin, atan, pow, exp, max, dot, fog, uniform } from './tsl';
import info from '../../public/tex/sky.json';

const TURN = 2.05;                      // turns the photographed sky so the sun lights the mountain from the side
const a = (info.sunU - .5) * Math.PI * 2 + TURN, e = (info.sunV - .5) * Math.PI;
export const SUN = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
export const HAZE = new THREE.Color(.50, .63, .80);

let tex: THREE.Texture;
export async function loadSky(load: (u: string) => Promise<THREE.Texture>) { tex = await load('tex/sky.webp'); tex.colorSpace = THREE.NoColorSpace; tex.generateMipmaps = false; tex.minFilter = THREE.LinearFilter; tex.wrapS = THREE.RepeatWrapping; }

/** colour of the sky in a direction, decoded from the packed photograph */
export const skyColor = Fn(([d]: any[]) => {
  const el = asin(clamp(d.y, -1, 1)), u = atan(d.z, d.x).sub(TURN).div(Math.PI * 2).add(.5), row = float(.5).sub(max(el, .012).div(Math.PI)).mul(info.h / info.rows);
  const c = pow(texture(tex, vec2(u, float(1).sub(row))).level(0).rgb, vec3(info.gamma)).mul(info.max);
  const h = vec3(HAZE.r, HAZE.g, HAZE.b), glow = pow(max(dot(d, vec3(SUN.x, SUN.y, SUN.z)), 0), 6).mul(.35);
  return mix(c.mul(vec3(.92, 1.0, 1.12)), h.add(vec3(1, .82, .55).mul(glow)), exp(max(el, 0).mul(-9)).mul(.85));
});

export function buildSky(scene: THREE.Scene, renderer: THREE.WebGPURenderer) {
  const m = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide, depthWrite: false, fog: false });
  m.colorNode = Fn(() => { const d = positionWorld.sub(cameraPosition).normalize(); return mix(vec3(.20, .24, .25), skyColor(d), smoothstep(-.12, .0, d.y)); })();
  const s = new THREE.Mesh(new THREE.SphereGeometry(20000, 32, 24), m); s.frustumCulled = false; s.renderOrder = -10; scene.add(s);
  // surroundings for reflections and soft light come from the same sky
  const env = new THREE.Scene(), me = new THREE.MeshBasicNodeMaterial({ side: THREE.BackSide }); me.colorNode = Fn(() => { const d = positionWorld.normalize(); return mix(vec3(.16, .19, .13), skyColor(d), smoothstep(-.12, .02, d.y)); })();
  env.add(new THREE.Mesh(new THREE.SphereGeometry(50, 32, 24), me)); const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(env, 0, .1, 100).texture; scene.environmentIntensity = 1.0;
  // haze: denser in the valley, lighter up high, warmer towards the sun
  const amount = uniform(1);
  scene.fogNode = fog(Fn(() => { const d = positionWorld.sub(cameraPosition).normalize(); return vec3(HAZE.r, HAZE.g, HAZE.b).add(vec3(1, .82, .55).mul(pow(max(dot(d, vec3(SUN.x, SUN.y, SUN.z)), 0), 6).mul(.35))); })(),
    Fn(() => { const v = positionWorld.sub(cameraPosition), l = v.length(), thin = exp(max(positionWorld.y.add(cameraPosition.y).mul(.5).add(120), 0).mul(-.0022)); return float(1).sub(exp(l.mul(-.00023).mul(thin.mul(.8).add(.2)).mul(amount))); })());
  const sun = new THREE.DirectionalLight(new THREE.Color(1, .90, .74), 4.6); scene.add(sun, sun.target);
  return { sun, sky: s, fogAmount: amount };
}
