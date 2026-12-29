import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { Fn, vec3, float, dot, mix, pow, clamp, smoothstep, agxToneMapping } = T as any;
/** The look of the whole picture, on every device: highlights roll off softly like film (AgX), then contrast, rich colours, cool shadows and warm light. */
export function grade(renderer: THREE.WebGPURenderer) {
  (renderer as any).library.addToneMapping(Fn(([c, e]: any[]) => {
    const x = (agxToneMapping as any)(c, e).toVar(), W = vec3(.2126, .7152, .0722);
    x.assign(pow(x, vec3(1.50)).mul(1.24)); const l = dot(x, W).toVar();                                                      // contrast
    const sat = mix(float(1.30), float(1.10), smoothstep(.25, .85, l)); x.assign(mix(vec3(l), x, sat));                         // rich, but calm in the brightest parts
    x.mulAssign(mix(vec3(.90, .99, 1.12), vec3(1.02, 1.0, .975), smoothstep(.015, .30, l))); return clamp(x, 0, 1);
  }), THREE.CustomToneMapping);
  renderer.toneMapping = THREE.CustomToneMapping; renderer.toneMappingExposure = 1.12;
}
