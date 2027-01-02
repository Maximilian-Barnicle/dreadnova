/** Walks through a menu with the arrow keys or a controller: every button, slider and field can be reached without a mouse.
 *  Arrows and stick go to the nearest thing in that direction, on a slider left and right change it. A presses, B goes back, LB and RB turn the page. */
type Way = 'left' | 'right' | 'up' | 'down'; const STEP: Record<Way, [number, number]> = { left: [-1, 0], right: [1, 0], up: [0, -1], down: [0, 1] };
const isRange = (e: Element | null): e is HTMLInputElement => e instanceof HTMLInputElement && e.type === 'range', isText = (e: Element | null) => e instanceof HTMLTextAreaElement || e instanceof HTMLInputElement && (e.type === 'text' || e.type === 'search');
export interface Turns { /** goes one step back; false = there was none */ back(): boolean; /** the next or the last page */ page(by: number): void; /** the start button */ start(): void }
export class Nav {
  private held: boolean[] = []; private way: Way | null = null; private next = 0; private time = 0; private last = 0; private run = 0; private steer = () => {};
  constructor(private box: HTMLElement, private to: Turns, /** false while something waits for a key */ private free: () => boolean) {
    /* a frame around the chosen thing is only for people without a mouse or a finger on it */ const steer = (on: boolean) => box.classList.toggle('steer', on); this.steer = () => steer(true); addEventListener('pointerdown', () => steer(false), true);
    addEventListener('keydown', e => { /* this key was just learned for the game */ if (e.defaultPrevented) return;
      if (this.run && (e.code === 'Tab' || e.code.startsWith('Arrow'))) steer(true);
      if (!this.run || !this.free() || e.ctrlKey || e.metaKey || e.altKey) return; const a = document.activeElement, w = ({ ArrowLeft: 'left', ArrowRight: 'right', ArrowUp: 'up', ArrowDown: 'down' } as Record<string, Way>)[e.code];
      if (w) { const side = w === 'left' || w === 'right'; if (side && (isRange(a) || isText(a))) return; e.preventDefault(); this.go(w); } else if (e.code === 'PageUp' || e.code === 'PageDown') { e.preventDefault(); this.to.page(e.code === 'PageUp' ? -1 : 1); }
    });
  }
  /** begins to listen to the controller; whatever is pressed at this moment does not count */
  open() { if (this.run) return; this.held = this.pad()?.buttons.map(b => b.pressed) ?? []; const f = () => { this.look(); this.run = requestAnimationFrame(f); }; this.run = requestAnimationFrame(f); }
  shut() { cancelAnimationFrame(this.run); this.run = 0; }
  private pad() { return navigator.getGamepads ? [...navigator.getGamepads()].find(p => p?.connected) : null; }
  private things() { return [...this.box.querySelectorAll<HTMLElement>('button,input,textarea,[tabindex="0"]')].filter(e => !(e as HTMLButtonElement).disabled && e.offsetParent && getComputedStyle(e).visibility !== 'hidden'); }
  /** the nearest thing in this direction gets the focus */
  go(w: Way) {
    const all = this.things(), a = document.activeElement as HTMLElement | null; if (!a || !all.includes(a)) { this.focus(this.box.querySelector<HTMLElement>('.main,[aria-current]') ?? all[0]); return; }
    const [dx, dy] = STEP[w], r = a.getBoundingClientRect(); let best: HTMLElement | null = null, near = 1e9;
    for (const e of all) { if (e === a) continue; const q = e.getBoundingClientRect(), /* the gap between the two boxes along the way, and how far beside it the other one stands */ gap = dx ? dx > 0 ? q.left - r.right : r.left - q.right : dy > 0 ? q.top - r.bottom : r.top - q.bottom, off = dx ? Math.max(0, q.top - r.bottom, r.top - q.bottom) : Math.max(0, q.left - r.right, r.left - q.right), mid = dx ? Math.abs(q.top + q.height / 2 - r.top - r.height / 2) : Math.abs(q.left + q.width / 2 - r.left - r.width / 2); if (gap < -4 || dx && off > 0) continue; const d = Math.max(0, gap) + /* up and down go row by row, however far to the side the next thing stands */ off * (dx ? 2 : .1) + mid * (dx ? .15 : .1); if (d < near) { near = d; best = e; } }
    if (best) this.focus(best);
  }
  focus(e?: HTMLElement | null) { if (!e) return; e.focus({ preventScroll: true }); (e.closest('.opt') ?? e).scrollIntoView({ block: 'nearest', inline: 'nearest' }); }
  private look() {
    const g = this.pad(); if (!g) return; const now = g.buttons.map(b => b.pressed || b.value > .5), hit = (i: number) => now[i] && !this.held[i], x = g.axes[0] ?? 0, y = g.axes[1] ?? 0, now_ = performance.now(), /* time that stands still while a picture hangs: a short press in a slow moment must not count as a held one and jump over an option */ t = this.time += Math.min(50, now_ - this.last); this.last = now_;
    const w: Way | null = now[14] || x < -.6 ? 'left' : now[15] || x > .6 ? 'right' : now[12] || y < -.6 ? 'up' : now[13] || y > .6 ? 'down' : null;
    if (this.free()) {
      if (w || now[0] && !this.held[0]) this.steer();
      if (w !== this.way) { this.next = t + 380; if (w) this.move(w); } else if (w && t > this.next) { this.next = t + 95; this.move(w); }
      if (hit(0)) (document.activeElement as HTMLElement | null)?.click(); if (hit(1)) this.to.back(); if (hit(4)) this.to.page(-1); if (hit(5)) this.to.page(1); if (hit(9)) this.to.start();
    }
    this.way = w; this.held = now;
  }
  private move(w: Way) { const a = document.activeElement; if (isRange(a) && (w === 'left' || w === 'right')) { w === 'left' ? a.stepDown() : a.stepUp(); a.dispatchEvent(new Event('input', { bubbles: true })); a.dispatchEvent(new Event('change', { bubbles: true })); } else this.go(w); }
}
