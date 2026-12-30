import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
import { settings, on } from '../options';
const { uniform, Fn, vec3, float, dot, mix, pow, clamp, smoothstep, agxToneMapping } = T as any;
/** How eyes without red, green or blue cones see a colour (Machado, Oliveira and Fernandes 2009), and where the difference goes that they would miss: to blue and green or to red and green */
const EYES = { prot: [.152286, 1.052583, -.204868, .114503, .786281, .099216, -.003882, -.048116, 1.051998], deut: [.367322, .860646, -.227968, .280085, .672501, .047413, -.011820, .042940, .968881], trit: [1.255528, -.076749, -.178779, -.078411, .930809, .147602, .004733, .691367, .303900] }, MOVE = { prot: [0, 0, 0, .7, 1, 0, .7, 0, 1], deut: [1, .7, 0, 0, 0, 0, 0, .7, 1], trit: [1, 0, .7, 0, 1, .7, 0, 0, 0] };
/** the three rows of the matrix for the colour filter; without a filter every colour stays */ const row = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map(v => uniform(v));
function filter() { const b = settings.blind, k = settings.blindK; for (let i = 0; i < 3; i++) { const v = [0, 1, 2].map(j => { const one = i === j ? 1 : 0; if (b === 'off') return one; let s = 0; for (let m = 0; m < 3; m++) s += MOVE[b][i * 3 + m] * ((m === j ? 1 : 0) - EYES[b][m * 3 + j]); return one + s * k; }); (row[i] as any).value.set(v[0], v[1], v[2]); } }
/** The look of the whole picture, on every device: highlights roll off softly like film (AgX), then contrast, rich colours, cool shadows and warm light. */
export function grade(renderer: THREE.WebGPURenderer) {
  filter(); on('blind', filter); on('blindK', filter);
  (renderer as any).library.addToneMapping(Fn(([c, e]: any[]) => {
    const x = (agxToneMapping as any)(c, e).toVar(), W = vec3(.2126, .7152, .0722);
    x.assign(pow(x, vec3(1.50)).mul(1.24)); const l = dot(x, W).toVar();                                                      // contrast
    const sat = mix(float(1.30), float(1.10), smoothstep(.25, .85, l)); x.assign(mix(vec3(l), x, sat));                         // rich, but calm in the brightest parts
    x.mulAssign(mix(vec3(.90, .99, 1.12), vec3(1.02, 1.0, .975), smoothstep(.015, .30, l))); return clamp(vec3(dot(x, row[0]), dot(x, row[1]), dot(x, row[2])), 0, 1);
  }), THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.12;
}
