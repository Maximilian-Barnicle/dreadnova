import './app.css'; import { iOS } from './options';
/** Dreadnova like an app: a tip how it gets onto the home screen, a note when a newer version is ready, and the picture that an iPhone shows while it starts.
 *  What keeps the game on the device is in stay.ts and public/sw.js. Everything here only ever shows up in the menu, never while somebody plays. */
export interface AppHost { lang(): 'en' | 'de'; /** the small click */ click(): void; /** starts the game anew */ reload(): void; /** the menu is open and something in it changed */ show(): void }
const W = {
  tip: ['Play it like an app', 'Spiel es wie eine App'], why: ['On your home screen Dreadnova starts without bars and runs without internet.', 'Auf dem Home-Bildschirm startet Dreadnova ohne Leisten und läuft auch ohne Internet.'],
  ios: ['Tap # Share, then "Add to Home Screen".', 'Tippe auf # Teilen und dann auf "Zum Home-Bildschirm".'], android: ['Open the menu of your browser and tap "Add to Home screen".', 'Öffne das Menü deines Browsers und tippe auf "Zum Startbildschirm hinzufügen".'], add: ['Add it now', 'Jetzt hinzufügen'],
  fresh: ['A new version is ready', 'Eine neue Version ist da'], freshWhy: ['It takes a few seconds. You go on at your last checkpoint.', 'Es dauert nur ein paar Sekunden. Du machst am letzten Speicherpunkt weiter.'], load: ['Load it', 'Laden'],
} as const;
const box = { get(k: string) { try { return localStorage.getItem(k) ?? ''; } catch { return ''; } }, set(k: string, v: string) { try { localStorage.setItem(k, v); } catch { /* can be blocked */ } } };
/** it already runs from the home screen */ const alone = () => !!(navigator as any).standalone || ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches) && !document.fullscreenElement;
/** the name of the program that a page loads: every version has another one */ const program = (html: string) => html.match(/assets\/[\w-]+-[\w-]{8}\.js/)?.[0] ?? '';
/** the browser of an Android phone hands over its own question, and only once */ let ask: any = null; if (/Android/.test(navigator.userAgent)) addEventListener('beforeinstallprompt', e => { e.preventDefault(); ask = e; });

export class App {
  private tip: HTMLElement | null = null; private newer = false; private drawn = false; private looked = -1e9; private readonly mine = program([...document.scripts].map(s => s.src).join(' '));
  constructor(private h: AppHost) {
    addEventListener('appinstalled', () => { ask = null; box.set('dn-tip-app', '1'); if (this.tip) { this.tip = null; h.show(); } });
    document.addEventListener('visibilitychange', () => { if (!document.hidden) void this.look(); });
  }
  private w(k: keyof typeof W) { return W[k][+(this.h.lang() === 'de')]; }

  /** What belongs under the buttons of the menu right now. `paused` = he has already played, `new_` = the menu has just opened */
  card(paused: boolean, new_: boolean): HTMLElement | null {
    void this.look(); if (paused && iOS && !this.drawn && !alone()) { this.drawn = true; void this.curtain().catch(() => {}); } if (new_) this.tip = null; if (this.newer) { const e = this.box(this.w('fresh'), this.w('freshWhy'), this.w('load'), () => this.h.reload()); e.classList.add('top'); return e; }
    if (!this.tip && (!paused || !new_ || box.get('dn-tip-app') || alone() || !(iOS || /Android/.test(navigator.userAgent)))) return null; box.set('dn-tip-app', '1'); return this.tip = this.how();
  }
  private how() { if (ask) return this.box(this.w('tip'), this.w('why'), this.w('add'), () => { const a = ask; ask = null; void a.prompt(); }); return this.box(this.w('tip'), this.w('why') + ' ' + this.w(iOS ? 'ios' : 'android')); }
  private box(title: string, text: string, button = '', f?: () => void) {
    const e = document.createElement('div'), b = document.createElement('b'), p = document.createElement('p'); e.className = 'app'; e.setAttribute('role', 'status'); b.textContent = title; const [a, c] = text.split('# '); p.append(a); if (c !== undefined) { const i = document.createElement('i'); i.innerHTML = '<svg viewBox="0 0 20 24" width="15" height="18" aria-hidden="true"><path d="M6 9H3v13h14V9h-3M10 15V2M6 6l4-4 4 4" fill="none" stroke="currentColor" stroke-width="2"/></svg>'; p.append(i, ' ' + c); } e.append(b, p);
    if (f) { const x = document.createElement('button'); x.type = 'button'; x.textContent = button; x.onclick = () => { this.h.click(); f(); }; e.append(x); } return e;
  }

  /** Asks the server, at most every ten minutes, whether there is a newer program than the one that runs. Whoever leaves the game open for days, or started it from the copy because the network was slow, gets to know it */
  private async look() {
    if (!import.meta.env.PROD || !this.mine || this.newer || performance.now() - this.looked < 6e5 || !navigator.onLine) return; this.looked = performance.now();
    try { const r = await fetch(location.pathname, { cache: 'no-cache' }); if (!r.ok) return; const p = program(await r.text()); if (p && !this.mine.endsWith(p)) { this.newer = true; this.h.show(); } } catch { /* no network: then there is nothing new either */ }
  }

  /** An iPhone shows a white page while a game from the home screen starts, unless it finds a picture in exactly the size of its screen. It is drawn here, so no phone has to load it, and only in the first pause, because memory is short while everything loads */
  private async curtain() {
    const d = devicePixelRatio, a = Math.min(screen.width, screen.height) * d, b = Math.max(screen.width, screen.height) * d, icon = new Image(); icon.src = 'icons/512.png'; await icon.decode(); await document.fonts.load('900 80px "Big Shoulders"');
    for (const [w, h, o] of [[a, b, 'portrait'], [b, a, 'landscape']] as const) {
      const c = document.createElement('canvas'), x = c.getContext('2d')!; c.width = w; c.height = h; x.fillStyle = '#14252b'; x.fillRect(0, 0, w, h); const s = Math.round(a * .34), y = h / 2 - s * .68; x.save(); x.beginPath(); x.roundRect((w - s) / 2, y, s, s, s * .22); x.clip(); x.drawImage(icon, (w - s) / 2, y, s, s); x.restore(); x.fillStyle = '#f3ead8'; x.textAlign = 'center'; x.font = `900 ${Math.round(a * .15)}px "Big Shoulders",Impact,sans-serif`; x.fillText('DREADNOVA', w / 2, y + s + a * .19);
      const l = document.createElement('link'); l.rel = 'apple-touch-startup-image'; l.media = `(orientation: ${o})`; l.href = c.toDataURL('image/png'); document.head.append(l); /* gives the memory back at once */ c.width = c.height = 0;
    }
  }
}
