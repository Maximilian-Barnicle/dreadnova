import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
import { settings, on } from '../options';
const { uniform, Fn, vec3, dot, mix, pow, clamp, smoothstep, agxToneMapping } = T as any;
/** How eyes without red, green or blue cones see a colour (Machado, Oliveira and Fernandes 2009), and where the difference goes that they would miss: to blue and green or to red and green */
const EYES = { prot: [.152286, 1.052583, -.204868, .114503, .786281, .099216, -.003882, -.048116, 1.051998], deut: [.367322, .860646, -.227968, .280085, .672501, .047413, -.011820, .042940, .968881], trit: [1.255528, -.076749, -.178779, -.078411, .930809, .147602, .004733, .691367, .303900] }, MOVE = { prot: [0, 0, 0, .7, 1, 0, .7, 0, 1], deut: [1, .7, 0, 0, 0, 0, 0, .7, 1], trit: [1, 0, .7, 0, 1, .7, 0, 0, 0] };
/** the three rows of the matrix for the colour filter; without a filter every colour stays */ const row = [new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)].map(v => uniform(v));
function filter() { const b = settings.blind, k = settings.blindK; for (let i = 0; i < 3; i++) { const v = [0, 1, 2].map(j => { const one = i === j ? 1 : 0; if (b === 'off') return one; let s = 0; for (let m = 0; m < 3; m++) s += MOVE[b][i * 3 + m] * ((m === j ? 1 : 0) - EYES[b][m * 3 + j]); return one + s * k; }); (row[i] as any).value.set(v[0], v[1], v[2]); } }
/** The styles: how hard light and dark are apart, how light everything is, how rich the colours are in dark and in bright parts, the tint of the shadows and of the light */
type Look = [hard: number, light: number, dark: number, bright: number, low: [number, number, number], high: [number, number, number]];
const LOOKS: Record<typeof settings.style, Look> = { film: [1.50, 1.24, 1.30, 1.10, [.90, .99, 1.12], [1.02, 1, .975]], plain: [1.28, 1.14, 1.14, 1.02, [.97, 1, 1.03], [1, 1, 1]], bold: [1.62, 1.33, 1.62, 1.34, [.90, .97, 1.14], [1.05, 1, .94]], cold: [1.50, 1.22, 1.06, .92, [.80, .98, 1.24], [.93, 1, 1.09]], bw: [1.72, 1.36, 0, 0, [1, 1, 1], [1, 1, 1]] };
const hard = uniform(1.5), gain = uniform(1.24), rich = uniform(new THREE.Vector2(1.30, 1.10)), low = uniform(new THREE.Vector3()), high = uniform(new THREE.Vector3());
function look(r: THREE.WebGPURenderer) { const S = settings, [h, g, a, b, l, u] = LOOKS[S.style], /* a middle grey stays where it is when the contrast changes */ mid = .45, H = h * S.punch; hard.value = H; gain.value = g * mid ** (h - H); (rich.value as any).set(a * S.colour, b * S.colour); const w = S.warm * .16; (low.value as any).set(l[0] * (1 + w), l[1], l[2] * (1 - w)); (high.value as any).set(u[0] * (1 + w), u[1], u[2] * (1 - w)); r.toneMappingExposure = 1.12 * S.bright; }
/** the same for the test picture in the menu: what a grey of the world becomes on the screen, about */ export const shown = (x: number) => { const v = Math.min(1, x * settings.bright); return Math.min(1, v ** (settings.punch) * .45 ** (1 - settings.punch)); };
/** The look of the whole picture, on every device: highlights roll off softly like film (AgX), then contrast, rich colours, cool shadows and warm light. hdr: the brightest parts go beyond white */
export function grade(renderer: THREE.WebGPURenderer, hdr = false) {
  filter(); on('blind', filter); on('blindK', filter); look(renderer); for (const n of ['style', 'punch', 'colour', 'warm', 'bright'] as const) on(n, () => look(renderer));
  (renderer as any).library.addToneMapping(Fn(([c, e]: any[]) => {
    const x = (agxToneMapping as any)(c, e).toVar(), W = vec3(.2126, .7152, .0722);
    x.assign(pow(x, vec3(hard)).mul(gain)); const l = dot(x, W).toVar();                                                      // contrast
    const sat = mix(rich.x, rich.y, smoothstep(.25, .85, l)); x.assign(mix(vec3(l), x, sat));                                  // rich, but calm in the brightest parts
    x.mulAssign(mix(low, high, smoothstep(.015, .30, l))); x.assign(clamp(vec3(dot(x, row[0]), dot(x, row[1]), dot(x, row[2])), 0, 1)); return hdr ? x.mul(smoothstep(.72, 1, l).mul(1.6).add(1)) : x;
  }), THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping;
}
