import { settings, isLevel, type QualityName } from './options'; import { word } from './menu/words'; import { t, type Key } from './i18n';
/** "Melt my PC" is more than any computer can do today. So there is always a way back:
 *  if the picture hardly moves, a sign asks and goes back by itself; and if the page was closed or loaded again before it ever ran properly, the next start is the old level. */
const get = (k: string) => { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set = (k: string, v: string) => { try { v ? localStorage.setItem(k, v) : localStorage.removeItem(k); } catch { /* can be blocked */ } };
/** the level he had before */ export const before = (): QualityName => { const l = get('dn-was'); return isLevel(l) && l !== 'melt' ? l : 'high'; }, remember = (l: QualityName) => { set('dn-was', l); set('dn-melt', ''); };
/** the last start was at the highest and never got steady */ export const molten = () => get('dn-melt') === 'open';
/** goes back to the old level with the next start */ export const spare = () => set('dn-melt', 'open');
const SLOW = 8, ASK = 20;
export class Melting {
  private n = 0; private box: HTMLElement | null = null; private left = 0; private asked = false; private ok = 0; private timer = 0;
  constructor(private home: () => void) {}
  /** one more picture */ beat() { this.n++; }
  /** the menu is there: from now on it counts */
  begin() { spare(); let was = performance.now(); this.n = 0; this.timer = window.setInterval(() => { if (this.box) this.pad(); const now = performance.now(), s = (now - was) / 1000; if (s < 2) return; const fps = this.n / s; was = now; this.n = 0; if (!document.hidden) this.judge(fps, s); }, 500); }
  /** ten good seconds in a row, and this start counts as one that works */
  private judge(fps: number, s: number) {
    if (fps >= SLOW) { this.ok += s; if (this.ok > 10) set('dn-melt', ''); if (this.box && this.ok > 4) this.shut(); return; } this.ok = 0;
    if (this.box) { this.say(fps); if ((this.left -= s) <= 0) this.back(); } else if (!this.asked) { this.left = ASK; this.open(fps); }
  }
  private w(k: 'melts' | 'meltsSay' | 'meltsBack' | 'meltsOn', x = '', y = '') { return word(settings.lang, k).replace('%', x).replace('$', y); } private name() { return t(('q_' + before()) as Key); }
  private open(fps: number) {
    const e = this.box = document.createElement('div'), b = (main: boolean, f: () => void) => { const x = document.createElement('button'); x.type = 'button'; if (main) x.className = 'main'; x.onclick = f; return x; }; e.className = 'melting'; e.setAttribute('role', 'alertdialog'); e.setAttribute('aria-label', this.w('melts'));
    const go = b(true, () => this.back()), on = b(false, () => this.stay()); on.textContent = this.w('meltsOn'); const h = document.createElement('b'), p = document.createElement('p'); h.textContent = this.w('melts'); e.append(h, p, go, on); document.body.append(e); if (document.pointerLockElement) document.exitPointerLock(); this.say(fps); go.focus();
  }
  private say(fps: number) { const e = this.box!; e.children[1].textContent = this.w('meltsSay', fps < 1 ? fps.toFixed(1).replace('.', settings.lang === 'de' ? ',' : '.') : String(Math.round(fps)), this.name()); e.children[2].textContent = this.w('meltsBack', this.name(), String(Math.max(1, Math.ceil(this.left)))); }
  private stay() { this.asked = true; set('dn-melt', ''); this.shut(); }
  /** with a controller: the lower button goes back, the right one stays */ private pad() { const g = [...navigator.getGamepads?.() ?? []].find(p => p?.connected); if (g?.buttons[0]?.pressed) this.back(); else if (g?.buttons[1]?.pressed) this.stay(); }
  private shut() { this.box?.remove(); this.box = null; }
  private back() { clearInterval(this.timer); this.shut(); this.home(); }
}
