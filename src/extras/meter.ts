import { settings } from '../options';
import type { Pace } from '../pace';
/** The numbers in the corner: each part can be switched on alone. */
export interface Work { way: string; level: string; w: number; h: number; share: number; calls: number; triangles: number; /** pictures and shapes on the graphics chip */ textures: number; shapes: number; /** bytes of decoded sound */ sound: number }
export class Meter {
  private line = document.createElement('div'); private c = document.createElement('canvas'); private t = 0; private shown = false;
  constructor(private e: HTMLElement, private pace: Pace, private work: () => Work) { this.c.width = 180; this.c.height = 44; }
  frame(dt: number) {
    const S = settings, any = S.fps || S.graph || S.times || S.work || S.mem; if (!any) { if (this.shown) { this.e.replaceChildren(); this.shown = false; } return; } if (!this.shown) { this.e.replaceChildren(this.c, this.line); this.shown = true; } this.c.style.display = S.graph ? 'block' : 'none'; if (S.graph) this.draw();
    if ((this.t -= dt) > 0) return; this.t = .5; const p = this.pace.numbers(), w = S.work || S.mem ? this.work() : null, L: string[] = [], mb = (n: number) => Math.round(n / 1e6) + ' MB'; if (S.fps) L.push(`${p.fps} fps  (${p.hz} Hz)  late ${p.late}  worst ${p.worst} ms`); if (S.times) L.push('ms: ' + p.parts, 'late by: ' + p.by);
    if (S.work && w) L.push(`${w.way} ${w.level} ${w.w}x${w.h} (${Math.round(w.share * 100)} %)`, `${w.calls} calls  ${(w.triangles / 1e6).toFixed(2)} M triangles`); if (S.mem && w) { const m = (performance as any).memory?.usedJSHeapSize; L.push(`${w.textures} pictures  ${w.shapes} shapes  sound ${mb(w.sound)}${m ? '  program ' + mb(m) : ''}`); } this.line.textContent = L.join('\n');
  }
  /** one stroke for each picture; the line is where the screen would have liked to have it */
  private draw() {
    const g = this.c.getContext('2d')!, W = this.c.width, H = this.c.height, R = this.pace.last180(), beat = this.pace.beat, y = (s: number) => H - Math.min(H, s / beat * H / 3); g.clearRect(0, 0, W, H); g.fillStyle = '#0b181dB0'; g.fillRect(0, 0, W, H); R.forEach((s, i) => { g.fillStyle = s > beat * 1.5 ? '#ff5a24' : '#8feaff'; g.fillRect(W - R.length + i, y(s), 1, H); }); g.fillStyle = '#f3ead8'; g.fillRect(0, y(beat) - 1, W, 1);
  }
}
