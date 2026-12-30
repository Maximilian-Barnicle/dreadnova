import * as THREE from 'three/webgpu';
import { before, molten } from './melt'; import { settings, setLevel, isLevel, heavy, usual, mine, graphics, began, sharp, phone, iOS, type QualityName } from './options';
/** Opens the picture, whatever the device says, and makes sure that no choice in the settings can ever lock anybody out.
 *  Some systems hand out a graphics context that is already dead, others crash in one of the two ways to draw, and phones simply close a page that is too heavy.
 *  So every way to draw gets a canvas of its own, a start that never got steady makes the next one lighter, and everything is written down for the page that shows what went wrong. */
declare const __VERSION__: string;
export type Way = 'webgl' | 'webgpu'; type Why = '' | 'heavy' | 'crash' | 'reset' | 'light' | 'melted';
export const report = { step: 'start', ways: [] as string[], way: '' as Way | '' }, step = (s: string) => { report.step = s; performance.mark(s); };
const sleep = (s: number) => new Promise<void>(r => setTimeout(r, s * 1000)), limit = <T,>(p: Promise<T>, s: number) => Promise.race([p, sleep(s).then(() => { throw new Error('no answer'); })]) as Promise<T>;
export { heavy, phone };
const drawer = (s: () => Storage) => ({ get(k: string) { try { return s().getItem(k) ?? ''; } catch { return ''; } }, set(k: string, v: string) { try { v ? s().setItem(k, v) : s().removeItem(k); } catch { /* can be blocked */ } } }), visit = drawer(() => sessionStorage), keep = drawer(() => localStorage), u = new URLSearchParams(location.search);

// ---- the graphics level
const LIGHTER: Record<QualityName, QualityName> = { melt: 'high', ultra: 'high', high: 'medium', medium: 'low', low: 'lite', phone: 'lite', lite: 'lite' };
function pick(): { name: QualityName; why: Why } {
  if (u.has('reset')) { keep.set('dn-open', ''); keep.set('dn-ok', ''); keep.set('dn-try', ''); keep.set('dn-way', ''); visit.set('dn-not', ''); setLevel(usual); u.delete('reset'); history.replaceState(null, '', location.pathname + (u.size ? '?' + u : '')); return { name: usual, why: 'reset' }; }
  if (u.has('light')) return { name: 'lite', why: 'light' }; const want = settings.quality, fell = keep.get('dn-open');
  const to = (name: QualityName, why: Why) => { setLevel(name); keep.set('dn-try', ''); return { name, why }; };
  if (isLevel(fell)) { /* what he changed himself was too much: the same level without it */ if (mine() && !(phone && heavy(fell))) return to(fell, 'crash'); /* even the lightest level fell: the other way to draw may hold */ if (fell === 'lite') keep.set('dn-way', keep.get('dn-way') ? '' : 'webgl'); return to(fell === 'melt' ? before() : phone && heavy(fell) ? 'phone' : LIGHTER[fell], fell === 'melt' ? 'melted' : 'crash'); }
  /* everything at its highest never came to rest */ if (want === 'melt' && molten()) return to(before(), 'melted');
  if (phone && heavy(want) && keep.get('dn-try') !== want && !keep.get('dn-ok').includes(want)) return to('phone', 'heavy');
  return { name: want, why: '' };
}
export const level = pick();
/** what this start is built from; ?light forgets for once what the player changed himself */ export const quality = graphics(level.name, level.why === 'light'), /** pixels for every point of the screen; no picture can be wider or higher than 8192 */ finest = () => Math.min(sharp(level.name, level.why === 'light'), 8192 / Math.max(innerWidth, innerHeight, 1)); began(level.name);
/** picks a heavy level on a phone, after the warning: one try, and if it does not get steady the next start is light again */ export const dare = (n: QualityName) => keep.set('dn-try', n);
/** From here on a page that disappears without a word counts as a crash, until it ran for a while. Leaving, closing and switching to another app do not count. */
let shaky = 0; const mark = () => keep.set('dn-open', shaky ? level.name : '');
export function guard(seconds: number) { clearTimeout(shaky); shaky = window.setTimeout(() => { shaky = 0; mark(); if (!keep.get('dn-ok').includes(level.name)) keep.set('dn-ok', keep.get('dn-ok') + ' ' + level.name); }, seconds * 1000); mark(); }
addEventListener('pagehide', () => keep.set('dn-open', '')); document.addEventListener('visibilitychange', () => { if (document.hidden) keep.set('dn-open', ''); else mark(); });
/** the picture died: true if the next start should be lighter */ export function fell() { const n = (+visit.get('dn-lost') || 0) + 1; visit.set('dn-lost', String(n)); if (shaky || n > 1) { clearTimeout(shaky); shaky = 1; mark(); removeEventListener('pagehide', mark); return true; } return false; }
/** starts again; `lighter` one level down */ export function again(lighter: boolean) { clearTimeout(shaky); if (lighter) setLevel(level.name === 'melt' ? before() : phone && heavy(level.name) ? 'phone' : mine() ? level.name : LIGHTER[level.name]); keep.set('dn-open', ''); shaky = 0; location.reload(); }

// ---- the picture
/** a way that opened but showed nothing is not taken again in this visit */ export const avoid = (w: string) => visit.set('dn-not', visit.get('dn-not') + ' ' + w), avoided = () => visit.get('dn-not').trim().split(' ').filter(Boolean);
/** he wants more than white, and the screen can show it */ const bright = () => settings.hdr && matchMedia('(dynamic-range: high)').matches && !u.has('light');
async function open(old: HTMLCanvasElement, way: Way, smooth: boolean, plain: boolean) {
  const c = document.createElement('canvas'); c.id = 'c'; c.width = old.width; c.height = old.height; let renderer: THREE.WebGPURenderer, hdr = false;
  if (way === 'webgpu') {
    if (!(navigator as any).gpu) throw new Error('not there'); const a = await limit<any>((navigator as any).gpu.requestAdapter({ powerPreference: 'high-performance' }), 6); if (!a) throw new Error('no adapter');
    hdr = bright(); renderer = new THREE.WebGPURenderer({ canvas: c, antialias: smooth, powerPreference: 'high-performance', ...(hdr ? { outputType: THREE.HalfFloatType } : {}) } as any); (renderer as any)._getFallback = null;
  } else {
    const gl = c.getContext('webgl2', { antialias: smooth && !plain, alpha: true, depth: true, stencil: false, ...(iOS || plain ? {} : { powerPreference: 'high-performance' }) }) as WebGL2RenderingContext | null; if (!gl) throw new Error('no context');
    if (gl.isContextLost()) { // dead from the start: the system may still bring it back
      await new Promise<void>((yes, no) => { c.addEventListener('webglcontextlost', e => e.preventDefault()); c.addEventListener('webglcontextrestored', () => yes(), { once: true }); setTimeout(() => no(new Error('context lost at once')), 2500); }); await sleep(.05); if (gl.isContextLost()) throw new Error('context lost again');
    }
    renderer = new THREE.WebGPURenderer({ canvas: c, context: gl as any, antialias: smooth && !plain, forceWebGL: true });
  }
  await limit(renderer.init(), 12); old.replaceWith(c); return { renderer, canvas: c, hdr };
}
/** tries one way after the other; the page must be visible, because hidden pages get no graphics on some phones */
export async function openPicture(old: HTMLCanvasElement, smooth: boolean) {
  const gpu = !!(navigator as any).gpu, no = avoided(); let ways: [Way, boolean, number][] = [['webgpu', false, 0], ['webgl', false, .1], ['webgl', true, .8], ['webgl', true, 2.5]]; if (u.has('webgl')) ways = ways.slice(1); else if (!gpu || keep.get('dn-way') && !u.has('webgpu')) ways = [...ways.slice(1, 3), ...(gpu ? [ways[0]] : []), ways[3]];
  const left = ways.filter(w => !no.includes(w[0])); if (left.length) ways = left;
  if (document.hidden) await new Promise<void>(r => { const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); r(); } }; document.addEventListener('visibilitychange', f); });
  for (const [way, plain, rest] of ways) { if (rest) await sleep(rest); const n = way + (plain ? ' plain' : ''); try { const o = await open(old, way, smooth, plain); report.way = way; report.ways.push(n + ' ok'); return o; } catch (e: any) { console.warn('picture', n, e?.message ?? e); report.ways.push(n + ': ' + String(e?.message ?? e).slice(0, 90)); } }
  throw new Error('no way to draw');
}
/** true if the canvas shows one single colour: call it right after drawing */
export function blank(c: HTMLCanvasElement) { if (avoided().length > 1) return false; try { const s = document.createElement('canvas'); s.width = 16; s.height = 8; const x = s.getContext('2d', { willReadFrequently: true })!; x.drawImage(c, 0, 0, 16, 8); const d = x.getImageData(0, 0, 16, 8).data; let a = 999, b = 0; for (let i = 0; i < d.length; i += 4) { const l = d[i] + d[i + 1] + d[i + 2]; a = Math.min(a, l); b = Math.max(b, l); } return b - a < 9; } catch { return false; } }
/** everything somebody needs to find the mistake from a picture of the screen */
export function details(e: any) {
  const ua = navigator.userAgent, os = ua.match(/(iPhone|iPad|CPU) OS [\d_]+|Android [\d.]+|Windows NT [\d.]+|Mac OS X [\d_]+/)?.[0]?.replace(/_/g, '.') ?? '', br = ua.match(/(Version|CriOS|FxiOS|EdgiOS|Chrome|Firefox)\/[\d.]+/g)?.join(' ') ?? '', where = String(e?.stack ?? '').split('\n').map(l => l.match(/([\w-]+)\.js:(\d+):(\d+)/)).filter(Boolean).slice(0, 4).map(m => `${m![2]}:${m![3]}`).join(' < ');
  return [`${report.step} | ${String(e?.message ?? e).slice(0, 220)}`, where && `at ${where}`, report.ways.join(' | '), `${os} ${br}${(navigator as any).standalone ? ' home screen' : ''}`, `${innerWidth}x${innerHeight} @${devicePixelRatio} | ${level.name} ${level.why} | ${(navigator as any).gpu ? 'gpu' : 'no gpu'} | version ${__VERSION__}`].filter(Boolean).join('\n');
}
