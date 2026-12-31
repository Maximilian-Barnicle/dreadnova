import * as THREE from 'three/webgpu'; import { uniform } from './tsl';
import info from '../../public/tex/sky.json';
export const TURN = 2.05;                      // turns the photographed sky so the sun lights the mountain from the side
const a = (info.sunU - .5) * Math.PI * 2 + TURN, e = (info.sunV - .5) * Math.PI;
/** where the light comes from: the sun by day, the moon by night. ./night.ts moves it; everybody else only looks at it */
export const SUN = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
/** where the sun stands in the photographed sky */ export const SUN0 = SUN.clone();
/** the same for shaders */ export const sunDir = uniform(SUN);
/** colour and strength of the light compared with a clear afternoon, for everything that glitters */ export const shine = uniform(new THREE.Color(1, 1, 1));
/** how bright the world is compared with a clear afternoon, for everything that is painted with a fixed colour */ export const bright = uniform(new THREE.Color(1, 1, 1));
/** the same for smoke, spray and drops, which shine a little by themselves */ export const pale = (bright as any).mul(1.6).min(1);
