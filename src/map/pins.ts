/** The marks that he puts on the map himself, and the place he follows. Both stay on the device. Icons are drawn from the same lines on the large map (SVG) and on the small one (canvas), in a square from -12 to 12. */
export const ICONS: readonly { d: string; c: string; name: readonly [string, string] }[] = [
  { d: 'M-6 11V-10H-3.500V-9C1 -12 3 -6 9 -9V2C3 5 1 -1 -3.500 2V11Z', c: '#ff8d4f', name: ['Flag', 'Flagge'] }, { d: 'M0 -11L3 -3.700L11 -3.200L4.800 1.900L6.900 9.500L0 5.200L-6.900 9.500L-4.800 1.900L-11 -3.200L-3 -3.700Z', c: '#ffd45e', name: ['Star', 'Stern'] },
  { d: 'M0 -11L11 9H-11ZM-1.500 -4V3H1.500V-4ZM-1.500 5V7.500H1.500V5Z', c: '#ff5e4a', name: ['Danger', 'Gefahr'] }, { d: 'M0 -10L11 9H3L0 3L-3 9H-11Z', c: '#9be28a', name: ['Camp', 'Lager'] },
  { d: 'M-6 -9H6L11 -2L0 11L-11 -2ZM-6 -2L0 6L6 -2Z', c: '#7fe3ff', name: ['Treasure', 'Schatz'] }, { d: 'M0 -11C5 -4 8 0 8 4A8 7 0 0 1 -8 4C-8 0 -5 -4 0 -11Z', c: '#6fa8ff', name: ['Water', 'Wasser'] },
  { d: 'M-8 -5A2.500 3 0 1 1 -3 -5A2.500 3 0 1 1 -8 -5ZM3 -5A2.500 3 0 1 1 8 -5A2.500 3 0 1 1 3 -5ZM-11 1A2.200 2.700 0 1 1 -6.600 1A2.200 2.700 0 1 1 -11 1ZM6.600 1A2.200 2.700 0 1 1 11 1A2.200 2.700 0 1 1 6.600 1ZM0 0C4 0 7 5 6 8C5 11 2 9 0 9C-2 9 -5 11 -6 8C-7 5 -4 0 0 0Z', c: '#e3b98a', name: ['Animal', 'Tier'] }, { d: 'M-6 -5C-6 -9 -3 -11 0 -11C4 -11 6.500 -9 6.500 -5.500C6.500 -1 1.700 -1 1.700 4H-1.700C-1.700 -2 2.800 -2 2.800 -5.500C2.800 -7 1.800 -8 0 -8C-1.800 -8 -2.700 -7 -2.700 -5ZM-1.900 6.500H1.900V10.500H-1.900Z', c: '#c9a6ff', name: ['Question', 'Frage'] },
];
export interface Pin { id: number; x: number; z: number; /** which icon */ k: number; name: string }
/** what he follows: `ref` = which checkpoint, pin or guardian it is */ export interface Way { x: number; z: number; kind: 'check' | 'pin' | 'foe' | 'place'; ref: number; name: string }
const KEY = 'dn-pins', num = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 12000; export const MOST = 60, LONG = 24;
export class Pins {
  readonly list: Pin[] = []; way: Way | null = null; /** goes up with every change */ version = 0; private last = 0;
  constructor() { try { const o = JSON.parse(localStorage.getItem(KEY) ?? '{}'); for (const p of Array.isArray(o.l) ? o.l.slice(0, MOST) : []) if (Array.isArray(p) && num(p[0]) && num(p[1])) this.list.push({ id: ++this.last, x: p[0], z: p[1], k: ICONS[p[2]] ? p[2] : 0, name: String(p[3] ?? '').slice(0, LONG) }); const w = o.w; if (Array.isArray(w) && num(w[0]) && num(w[1])) this.way = w[2] === 'pin' ? this.list[w[3]] ? this.to(this.list[w[3]]) : null : { x: w[0], z: w[1], kind: ['check', 'foe', 'place'].includes(w[2]) ? w[2] : 'place', ref: num(w[3]) ? w[3] : 0, name: String(w[4] ?? '').slice(0, 60) }; } catch { /* storage can be blocked */ } }
  private to(p: Pin): Way { return { x: p.x, z: p.z, kind: 'pin', ref: p.id, name: p.name }; }
  save() { this.version++; const w = this.way; try { localStorage.setItem(KEY, JSON.stringify({ l: this.list.map(p => [Math.round(p.x * 10) / 10, Math.round(p.z * 10) / 10, p.k, p.name]), ...(w ? { w: [w.x, w.z, w.kind, w.kind === 'pin' ? this.list.findIndex(p => p.id === w.ref) : w.ref, w.name] } : {}) })); } catch { /* full or blocked */ } }
  add(x: number, z: number, k = 0): Pin | null { if (this.list.length >= MOST) return null; const p = { id: ++this.last, x, z, k, name: '' }; this.list.push(p); this.save(); return p; }
  change(p: Pin, o: Partial<Pick<Pin, 'k' | 'name'>>) { Object.assign(p, o); if (this.way?.kind === 'pin' && this.way.ref === p.id) this.way.name = p.name; this.save(); }
  remove(p: Pin) { const i = this.list.indexOf(p); if (i < 0) return; this.list.splice(i, 1); if (this.way?.kind === 'pin' && this.way.ref === p.id) this.way = null; this.save(); }
  follow(w: Way | null) { this.way = w; this.save(); }
  follows(kind: Way['kind'], ref: number) { return this.way?.kind === kind && this.way.ref === ref; }
}
