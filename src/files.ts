import * as THREE from 'three/webgpu';
import { GLTFLoader, type GLTF } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { quality } from './start'; import { settings } from './options';
/** Every file of the built game: its name, what it holds in eight signs, how many bytes. Written by vite.config.ts */
declare const __FILES__: Record<string, [string, number]>;
const F: Record<string, [string, number]> = typeof __FILES__ === 'undefined' ? {} : __FILES__;
/** An address that never shows anything else later, so that the device may keep the file for good (see public/sw.js) */
export const at = (u: string) => F[u] ? `${u}?${F[u][0]}` : u;
export const every = () => Object.keys(F).map(at);
/** how far the loading is, in bytes; `size` is what the start will need */
export const load = { got: 0, size: 0, show: () => {} }; export const need = (l: string[]) => { for (const u of l) load.size += F[u]?.[1] ?? 0; };
const sleep = (s: number) => new Promise(r => setTimeout(r, s * 1000));
/** Fetches a file. A bad connection gets three more tries. `.dn` files are gzipped by the tools, so that the host does not matter. */
export async function open(u: string): Promise<Response> {
  for (let n = 0; ; n++) try {
    const r = await fetch(at(u)); if (!r.ok) throw new Error(`${u}: ${r.status}`); if (!r.body) return r; let mine = 0;
    const count = new TransformStream<Uint8Array, Uint8Array>({ transform(b, c) { mine += b.length; load.got += b.length; load.show(); c.enqueue(b); } }), s = r.body.pipeThrough(count);
    return new Response(u.endsWith('.dn') ? s.pipeThrough(new DecompressionStream('gzip') as any) : s, { headers: { 'Content-Type': u.includes('rapier') ? 'application/wasm' : r.headers.get('Content-Type') ?? '' } });
  } catch (e) { if (n > 2) throw e; await sleep(.7 * 2 ** n); }
}
/** the whole file; a connection that breaks in the middle starts again */
export async function bytes(u: string): Promise<ArrayBuffer> { for (let n = 0; ; n++) { const was = load.got; try { return await (await open(u)).arrayBuffer(); } catch (e) { load.got = was; if (n > 1) throw e; await sleep(1); } } }

// ---- pictures and models; weak devices get smaller ones
const TL = new THREE.TextureLoader(), GL = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder), kept = new Map<string, Promise<THREE.Texture>>(), small = !quality.detail;
/** pictures that also exist in half the size */ const HALF = ['boss_d', 'boss_n', 'facade', 'facade_n', 'nine_d', 'nine_n', 'fire', 'puff', 'splash', 'relief', 'armor_n'];
export const pic = (n: string) => `tex/${n}${small && HALF.includes(n) ? '_s' : ''}.webp`, shape = (n: string) => `models/${n}${small ? '_s' : ''}.dn`;
/** half or a quarter of the size, if he wants that */ const shrink = (x: THREE.Texture) => { const i = x.image as HTMLImageElement, k = settings.tex; if (k >= 1 || i.width < 256) return x; const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(i.width * k)); c.height = Math.max(1, Math.round(i.height * k)); const g = c.getContext('2d')!; g.imageSmoothingQuality = 'high'; g.globalCompositeOperation = 'copy'; g.drawImage(i, 0, 0, c.width, c.height); x.image = c as any; return x; };
export function texture(n: string, srgb = false, repeat = true): Promise<THREE.Texture> {
  let p = kept.get(n); if (p) return p; p = (async () => {
    const u = pic(n), b = await bytes(u), url = URL.createObjectURL(new Blob([b], { type: 'image/webp' })), x = await TL.loadAsync(url); URL.revokeObjectURL(url);
    if (srgb) x.colorSpace = THREE.SRGBColorSpace; if (repeat) x.wrapS = x.wrapT = THREE.RepeatWrapping; x.anisotropy = settings.aniso; return shrink(x);
  })(); kept.set(n, p); p.catch(() => kept.delete(n)); return p;
}
export const model = async (n: string): Promise<GLTF> => GL.parseAsync(await bytes(shape(n)), '');

// ---- packs: a list of names in front, then the bytes of all of them
export type Pack = { list: any; of: (from: number, long: number) => ArrayBuffer };
export async function pack(u: string): Promise<Pack> { const b = await bytes(u), n = new DataView(b).getUint32(0, true), list = JSON.parse(new TextDecoder().decode(new Uint8Array(b, 4, n))); return { list, of: (a, l) => b.slice(4 + n + a, 4 + n + a + l) }; }
