import * as THREE from 'three/webgpu';
import { Fn, vec2, vec3, float, texture, smoothstep, uniform, positionWorld, cameraPosition, sqrt, max, mix, length } from './tsl';
import { OX, OZ, mapData } from '../sim/terrain';
import { SUN } from './sun';
/** The mountains as they look from far away. Near the player the land has its true shape, far away its squares are coarse. So the slopes of the whole map lie in one picture (a),
 *  and in a second one (b) what can be known in advance (tools/relief.py): when the sun reaches a place, how much sky it sees, how much water runs down there. */
const SIZE = 12000, D = 127;
/** where the sun stands on its way over the sky: 0 rises in the east (+x), 1 highest, 2 sets in the west */
export const sunWay = uniform(Math.atan2(Math.hypot(SUN.y, SUN.z), SUN.x) / (Math.PI / 2));
const pic = (d: Uint8Array, n: number) => { const x = new THREE.DataTexture(d, n, n, THREE.RGBAFormat, THREE.UnsignedByteType); x.generateMipmaps = true; x.minFilter = THREE.LinearMipmapLinearFilter; x.magFilter = THREE.LinearFilter; x.anisotropy = 8; x.needsUpdate = true; return x; };

export class Relief {
  a: THREE.DataTexture; b: THREE.DataTexture;
  /** plan = the picture of tools/relief.py: four grey pictures next to each other */
  constructor(plan: ImageData) {
    const { n, h, t } = mapData(), px = SIZE / n, A = new Uint8Array(n * n * 4), at = (i: number, j: number) => h[(j < 0 ? 0 : j >= n ? n - 1 : j) * n + (i < 0 ? 0 : i >= n ? n - 1 : i)], fire = new Float32Array(n * n); // the banks of the lava are washed soft, else they look like stairs
    for (let j = 1; j < n - 1; j++) for (let i = 1; i < n - 1; i++) if (t[j * n + i] === 11) for (let v = -1; v < 2; v++) for (let u = -1; u < 2; u++) fire[(j + v) * n + i + u] += (2 - Math.abs(u)) * (2 - Math.abs(v)) / 16;
    for (let j = 0, o = 0; j < n; j++) for (let i = 0; i < n; i++, o += 4) { const x = (at(i - 1, j) - at(i + 1, j)) * 1.15, z = (at(i, j - 1) - at(i, j + 1)) * 1.15, r = D / Math.hypot(x, 2 * px, z); A[o] = 128 + x * r; A[o + 1] = 128 + z * r; A[o + 2] = fire[j * n + i] * 255; A[o + 3] = 255; }
    this.a = pic(A, n); const w = plan.width / 2, P = plan.data, B = new Uint8Array(w * w * 4);
    for (let j = 0, o = 0; j < w; j++) for (let i = 0; i < w; i++, o += 4) { const q = (j * 2 * w + i) * 4, r = q + 2 * w * w * 4; B[o] = P[q]; B[o + 1] = P[q + w * 4]; B[o + 2] = P[r]; B[o + 3] = P[r + w * 4]; } this.b = pic(B, w);
  }
  uv(xz: any) { return xz.add(vec2(OX, OZ)).div(SIZE); }
  /** slope of the land out of the first picture */
  normal(q: any) { const x = q.x.mul(255 / D).sub(128 / D), z = q.y.mul(255 / D).sub(128 / D); return vec3(x, sqrt(max(float(1).sub(x.mul(x)).sub(z.mul(z)), .02)), z); }
  /** 0 = a mountain stands between this place and the sun; begins where the sharp shadows end */
  sunlit(range: number) { return Fn(() => { const q = texture(this.b, this.uv(positionWorld.xz)), e = .04, open = smoothstep(q.x.sub(e), q.x.add(e), sunWay).mul(smoothstep(q.y.sub(e), q.y.add(e), float(2).sub(sunWay))); return mix(float(1), open, smoothstep(range * .65, range, length(positionWorld.sub(cameraPosition)))); })(); }
}
/** the pixels of a picture file */
export async function pixels(b: ArrayBuffer): Promise<ImageData> { const im = await createImageBitmap(new Blob([b], { type: 'image/webp' })), c = document.createElement('canvas'), x = c.getContext('2d', { willReadFrequently: true })!; c.width = im.width; c.height = im.height; x.drawImage(im, 0, 0); im.close(); return x.getImageData(0, 0, c.width, c.height); }
