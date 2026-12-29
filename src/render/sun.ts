import * as THREE from 'three/webgpu';
import info from '../../public/tex/sky.json';
export const TURN = 2.05;                      // turns the photographed sky so the sun lights the mountain from the side
const a = (info.sunU - .5) * Math.PI * 2 + TURN, e = (info.sunV - .5) * Math.PI;
export const SUN = new THREE.Vector3(Math.cos(a) * Math.cos(e), Math.sin(e), Math.sin(a) * Math.cos(e)).normalize();
