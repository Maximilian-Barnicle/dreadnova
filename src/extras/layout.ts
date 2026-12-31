import { settings, on, place } from '../options';
import { word } from '../menu/words';
/** Where the touch buttons are: larger or smaller, mirrored for left hands, and moved one by one with a finger. The places in ../style.css stay the starting point. */
export class Layout {
  private all: HTMLElement[]; private bar: HTMLElement | null = null;
  constructor(private box: HTMLElement) { this.all = [...box.querySelectorAll<HTMLElement>('button')]; for (const n of ['mirror', 'btnSize', 'btnSee'] as const) on(n, () => this.apply()); addEventListener('resize', () => this.apply()); /* also when they show up for the first time */ const seen = new ResizeObserver(() => this.apply()); for (const b of this.all) seen.observe(b); this.apply(); }
  apply() {
    document.body.classList.toggle('mirror', settings.mirror); this.box.style.opacity = this.bar ? '1' : String(settings.btnSee); const W = innerWidth, H = innerHeight, k = settings.btnSize;
    for (const b of this.all) {
      const w = b.offsetWidth, h = b.offsetHeight; if (!w) continue; const cs = getComputedStyle(b), r = parseFloat(cs.right) || 0, d = parseFloat(cs.bottom) || 0, x0 = W - r - w, y0 = H - d - h, [mx, my] = settings.places[b.id] ?? [0, 0];
      /* larger buttons also stand farther apart: everything grows out of the lower corner */ let x = W - (W - x0 - w / 2) * k - w / 2 + mx, y = H - (H - y0 - h / 2) * k - h / 2 + my; if (settings.mirror) x = W - x - w; const half = w * (k - 1) / 2; x = Math.max(half + 2, Math.min(W - w - half - 2, x)); y = Math.max(half + 2, Math.min(H - h - half - 2, y));
      b.style.translate = `${Math.round(x - x0)}px ${Math.round(y - y0)}px`; b.style.scale = k === 1 ? '' : String(k);
    }
  }
  /** he moves the buttons himself; done() is called when he is ready */
  edit(done: () => void) {
    const l = settings.lang, bar = this.bar = document.createElement('div'); bar.id = 'mover'; const p = document.createElement('p'), ok = document.createElement('button'), no = document.createElement('button'); p.textContent = word(l, 'moveHow'); ok.textContent = word(l, 'moveDone'); ok.className = 'main'; no.textContent = word(l, 'moveReset'); bar.append(p, ok, no); this.box.parentElement!.append(bar); document.body.classList.add('moving');
    let held: { b: HTMLElement; id: number; x: number; y: number; at: [number, number] } | null = null; const down = (e: PointerEvent) => { const b = (e.target as HTMLElement).closest<HTMLElement>('#touch button'); if (!b) return; e.preventDefault(); e.stopPropagation(); held = { b, id: e.pointerId, x: e.clientX, y: e.clientY, at: settings.places[b.id] ?? [0, 0] }; }, move = (e: PointerEvent) => { if (!held || e.pointerId !== held.id) return; e.stopPropagation(); place(held.b.id, [held.at[0] + (e.clientX - held.x) * (settings.mirror ? -1 : 1), held.at[1] + e.clientY - held.y]); this.apply(); }, up = (e: PointerEvent) => { if (!held || e.pointerId !== held.id) return; e.stopPropagation(); /* what the edge of the screen held back is forgotten */ held = null; };
    const L: [string, (e: PointerEvent) => void][] = [['pointerdown', down], ['pointermove', move], ['pointerup', up], ['pointercancel', up]]; for (const [n, f] of L) addEventListener(n, f as EventListener, true);
    const end = () => { for (const [n, f] of L) removeEventListener(n, f as EventListener, true); bar.remove(); this.bar = null; document.body.classList.remove('moving'); this.apply(); done(); }; ok.onclick = end; no.onclick = () => { for (const b of this.all) place(b.id, null); this.apply(); }; this.apply(); ok.focus();
  }
}
