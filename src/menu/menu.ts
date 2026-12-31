import './menu.css';
import { IDS, PAGES, REMARKS, LEVELS, ACTIONS, option, settings, put, undo, changed, mine, setLevel, setKey, resetKeys, isTouch, keysChanged, waiting, heavy, phone, line, paste, on, type Id, type Page, type QualityName, type Slide, type Action } from '../options';
import { shown } from '../render/grade'; import { t, type Key } from '../i18n';
import { word, type Word } from './words';
import { Nav } from './nav'; import { last } from '../speedtest'; import { remember } from '../melt';

/** What the menu needs from the game. */
export interface Host {
  panel: HTMLElement; body: HTMLElement; /** the small click */ click(): void; /** waits for the next key or mouse button */ listen(f: (code: string) => void): void;
  /** builds the first page of the menu */ home(): void; /** goes on playing, if there is a game */ resume(): void; restart(): void; /** he wants a level that is too heavy for a phone */ dare(l: QualityName): void;
  /** starts the speed test */ test(): void; /** finds out how strong this computer is */ measure(): Promise<{ level: QualityName; ms: number } | null>; /** something changed its size */ laid(): void; /** he moves the touch buttons, then the menu comes back */ move(): void; /** tilting was chosen, but the device does not allow it */ tiltless(): boolean;
}
type Where = Page | 'overview'; type Kid = Node | string | null | false | undefined;
const el = <K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', ...kids: Kid[]) => { const e = document.createElement(tag); if (cls) e.className = cls; e.append(...kids.filter((k): k is Node | string => !!k)); return e; };
const code = (c: string) => c.replace(/^Key|^Digit/, '').replace(/^Mouse(\d)/, (_, n) => 'Mouse ' + (+n + 1)).replace(/^Arrow/, ''), PICTURE: Page[] = ['speed', 'world', 'light', 'water', 'camera', 'picture'];

/** The settings: a first page with the quick choice, a page for every group, search, copy and paste. All of it is made from the table in ../options.ts. */
export class Menu {
  readonly nav: Nav; private at: Where | null = null; private asked = ''; private list!: HTMLElement; private bar!: HTMLElement; private peek = 0; private listening = false; /** what the last measuring or pasting said */ private news = '';
  constructor(private h: Host) {
    for (const n of ['bright', 'punch'] as const) on(n, () => this.live?.()); this.nav = new Nav(h.panel, { back: () => this.back(), page: n => this.turn(n), start: () => h.resume() }, () => !this.listening);
    on('lang', () => this.at && this.open(this.at)); on('*', () => { if (!this.at) return; this.wait(); this.touched(); this.list.querySelector('.which')?.replaceWith(this.which()); });
  }
  private w(k: Word, x?: string | number, y?: string) { return word(settings.lang, k).replace('%', String(x ?? '%')).replace('$', y ?? '$'); }
  private two(p: readonly [string, string]) { return p[+(settings.lang === 'de')]; }
  private level(l: QualityName) { return t(('q_' + l) as Key); }
  private button(text: string, f: () => void, cls = '') { const b = el('button', cls, text); b.type = 'button'; b.onclick = () => { this.h.click(); f(); }; return b; }

  /** back to the first page, from there to the game; false = nothing was open */
  back() { if (this.at === null) return false; if (this.listening) return true; if (this.at !== 'overview' || this.asked) this.open('overview'); else this.home(); return true; }
  home() { this.at = null; this.asked = this.news = ''; this.h.panel.classList.remove('set', 'peek'); this.h.home(); this.nav.focus(this.h.body.querySelector<HTMLElement>('.main')); }
  /** the panel is gone */ shut() { this.at = null; this.asked = this.news = ''; this.h.panel.classList.remove('set', 'peek'); this.nav.shut(); }
  private pages(): Where[] { return ['overview', ...(Object.keys(PAGES) as Page[]).filter(p => IDS.some(i => option(i).page === p))]; }
  private turn(n: number) { if (this.at === null) return; const P = this.pages(); this.h.click(); this.open(P[(P.indexOf(this.at) + n + P.length) % P.length]); }
  private title(p: Where) { return p === 'overview' ? this.w('overview') : this.two(PAGES[p]); }

  open(p: Where = 'overview') {
    const keep = this.at === p && !this.asked ? this.list?.scrollTop : 0, find = this.asked && this.at !== null && p === this.at ? this.asked : ''; if (p !== this.at) this.news = ''; this.at = p; this.asked = find; this.h.panel.classList.add('set'); this.h.panel.classList.remove('peek');
    const back = this.button('', () => this.back(), 'back'); back.setAttribute('aria-label', this.w('back'));
    const ask = el('input', 'ask'); ask.type = 'search'; ask.placeholder = this.w('search'); ask.setAttribute('aria-label', this.w('search')); ask.value = find; ask.autocomplete = 'off'; ask.oninput = () => { this.asked = ask.value.trim(); this.fill(); }; ask.onkeydown = e => { if (e.key === 'Escape') { e.stopPropagation(); ask.value = this.asked = ''; this.fill(); ask.blur(); } };
    const tabs = el('nav', 'tabs', ...this.pages().map(q => { const b = this.button(this.title(q), () => this.open(q)); if (q === p) b.setAttribute('aria-current', 'page'); return b; }));
    this.list = el('div', 'list'); this.bar = el('div', 'restart'); this.h.body.replaceChildren(el('div', 'head', back, el('h2', '', this.w('settings')), ask), tabs, this.list, this.bar);
    this.fill(); this.wait(); this.list.scrollTop = keep || 0; tabs.querySelector('[aria-current]')?.scrollIntoView({ block: 'nearest', inline: 'center' }); if (document.activeElement === document.body) this.nav.focus(tabs.querySelector<HTMLElement>('[aria-current]')); this.h.laid();
  }
  /** the middle of the page */
  private fill() {
    const L = this.list, p = this.at!; this.reset = null; L.replaceChildren(); L.scrollTop = 0; if (this.asked) return this.found(this.asked);
    if (p === 'overview') { this.quick(); L.append(el('h3', '', this.w('often')), ...IDS.filter(i => option(i).first).map(i => this.row(i)), this.share()); return; }
    if (PICTURE.includes(p) && p !== 'picture') L.append(this.which()); if (p === 'speed') L.append(this.speed()); L.append(...IDS.filter(i => option(i).page === p).map(i => this.row(i))); if (REMARKS[p]) L.append(el('p', 'say', this.two(REMARKS[p]!))); if (p === 'controls') { if (isTouch) this.list.append(this.button(this.w('move'), () => { this.shut(); this.h.move(); }, 'plain')); this.keys(); }
    this.reset = this.button(this.w('resetPage'), () => { undo(...IDS.filter(i => option(i).page === p)); if (p === 'controls') resetKeys(); this.again(); }, 'plain'); L.append(this.reset); this.touched();
  }
  private reset: HTMLElement | null = null; /** the button that puts the page back is only there when there is something to put back */ private touched() { if (this.reset) this.reset.hidden = !(IDS.some(i => option(i).page === this.at && changed(i)) || this.at === 'controls' && keysChanged()); }
  /** draws the page again and stays where he is, also with the focus */
  private again() { const y = this.list.scrollTop, a = document.activeElement?.closest<HTMLElement>('[data-id]')?.dataset.id, q = [...this.h.body.querySelectorAll('button,input')].indexOf(document.activeElement as HTMLElement); this.fill(); this.list.scrollTop = y; this.nav.focus((a && this.list.querySelector<HTMLElement>(`[data-id="${a}"] :is(input,[aria-checked=true],button:not(.undo))`)) || this.h.body.querySelectorAll<HTMLElement>('button,input')[Math.max(0, q)]); }

  // ---- the quick choice
  /** level or own mix */ private which() { const l = settings.quality, p = el('p', 'which', mine() ? this.w('own', this.level(l)) : this.w('graphics') + ': ' + this.level(l)); if (mine()) p.append(' ', this.button(this.w('ownBack', this.level(l)), () => { setLevel(l); this.again(); }, 'link')); return p; }
  private quick() {
    const now = settings.quality, own = mine(), tile = (id: string, name: string, say: Word, f: () => void) => { const b = this.button('', f, 'level'); b.append(el('b', '', name), el('small', '', this.w(say))); b.dataset.level = id; if (id === now) { b.setAttribute('aria-current', 'true'); if (own) b.classList.add('mixed'); } return b; };
    const choose = (l: QualityName) => { if ((phone && heavy(l) || l === 'melt') && l !== now) return this.warn(l); this.news = ''; setLevel(l); this.again(); };
    this.list.append(el('h3', '', this.w('graphics')), el('div', 'levels', tile('auto', this.w('auto'), 'is_auto', () => void this.measure()), ...LEVELS.filter(l => l !== 'lite' || now === l).map(l => tile(l, this.level(l), l === 'lite' ? 'is_low' : `is_${l}`, () => choose(l)))));
    if (this.news) { const n = el('p', 'say news', this.news); n.setAttribute('role', 'status'); this.list.append(n); } if (own) this.list.append(this.which()); this.list.append(this.speed());
  }
  /** the camera flight of one minute */ private speed() { const l = last(), r = el('div', 'opt', el('div', 'text', el('b', '', this.w('tTest')), el('small', 'say', this.w('tSay') + (l ? ' ' + this.w('tLast', l.avg, String(l.low)) : ''))), this.button(this.w('tGo'), () => this.h.test(), 'key')); r.dataset.id = 'speedtest'; return r; }
  /** these levels can bring a phone to its knees: ask first */
  private warn(l: QualityName) { this.list.replaceChildren(el('h3', '', this.level(l)), ...(l !== 'melt' ? ['heavy'] : phone ? ['heavy', 'melt'] : ['melt']).map(k => el('p', 'say note', this.w(k as 'heavy'))), this.button(this.w('back'), () => { this.fill(); }, 'plain main'), this.button(this.w(l === 'melt' ? 'meltGo' : 'heavyGo'), () => { if (l === 'melt') remember(settings.quality); if (phone) this.h.dare(l); setLevel(l); this.h.restart(); }, 'plain')); this.nav.focus(this.list.querySelector<HTMLElement>('.main')); }
  private async measure() {
    this.news = this.w('measuring'); this.again(); await new Promise(r => setTimeout(r, 60)); const m = await this.h.measure().catch(() => null); if (this.at === null) return;
    if (m) setLevel(m.level); this.news = m ? this.w('measured', m.ms < 10 ? m.ms.toFixed(1) : Math.round(m.ms), this.level(m.level)) : this.w('measureBad'); if (this.at === 'overview') this.again();
  }

  // ---- one option
  /** the test picture: a sign that is almost black, one in the middle, one that is almost white */
  private signs() { const box = el('div', 'signs'), draw = () => { box.style.background = grey(.02); box.replaceChildren(...[.055, .42, .90].map((x, i) => { const e = el('i'); e.style.background = i === 2 ? '#fff' : ''; const s = el('b'); s.style.background = grey(x); e.append(s); return e; })); }, grey = (x: number) => { const v = Math.round(shown(x) * 255); return `rgb(${v},${v},${v})`; }; draw(); this.live = draw; return box; }
  /** draws the test picture again */ private live: (() => void) | null = null;
  private row(id: Id): HTMLElement {
    const o = option(id), name = this.two(o.name), what = el('small', 'say', this.two(o.say)), text = el('div', 'text', el('b', '', name), o.reload && el('span', 'later', this.w('restart')), what), r = el('div', 'opt', text); r.dataset.id = id;
    const mark = () => { text.querySelector('.undo')?.remove(); if (id === 'lang' || !changed(id)) return; const u = this.button('', () => { undo(id); this.again(); }, 'undo'); u.setAttribute('aria-label', this.w('undo', name)); u.title = this.w('undo', name); what.before(u); };
    if (o.cost) { const c = el('small', 'cost'); (['chip', 'processor', 'memory'] as const).forEach((k, i) => { const n = o.cost?.[i] ?? 0; if (!n) return; const s = el('span', '', this.w(k)), e = el('i', 'n' + n); s.append(e); s.title = `${this.w('cost')}: ${this.w(k)} ${n}/3`; c.append(s); }); text.append(c); }
    if (o.kind === 'check') {
      const b = this.button('', () => { put(id, !settings[id] as never); b.setAttribute('aria-checked', String(settings[id])); say(); mark(); }, 'switch'), say = () => { b.textContent = t(settings[id] ? 'on' : 'off'); }; b.setAttribute('role', 'switch'); b.setAttribute('aria-checked', String(settings[id])); b.setAttribute('aria-label', name); say(); r.append(b);
    } else if (o.kind === 'pick') {
      const g = el('div', 'pick'), n = Object.keys(o.of).length; r.classList.toggle('three', n === 3); r.classList.toggle('many', n > 3); g.setAttribute('role', 'radiogroup'); g.setAttribute('aria-label', name); for (const [v, n] of Object.entries(o.of) as [string, readonly [string, string]][]) { const b = this.button(this.two(n), () => { put(id, v as never); if (this.at) this.again(); }); b.setAttribute('role', 'radio'); b.setAttribute('aria-checked', String(settings[id] === v)); g.append(b); } r.append(g);
    } else r.append(this.slider(id, o, name, r, mark)); if (id === 'bright') r.append(this.signs());
    mark(); return r;
  }
  private slider(id: Id, o: Slide, name: string, r: HTMLElement, mark: () => void) {
    const e = el('input'), v = el('output'), S = o.stops; e.type = 'range'; e.min = String(S ? 0 : o.min); e.max = String(S ? S.length - 1 : o.max); e.step = String(S ? 1 : o.step); e.setAttribute('aria-label', name);
    const show = () => { const x = settings[id] as number; v.textContent = o.show(x, settings.lang); e.setAttribute('aria-valuetext', v.textContent); e.style.setProperty('--v', String((+e.value - +e.min) / (+e.max - +e.min))); }; e.value = String(S ? S.reduce((a, b, i) => Math.abs(b - (settings[id] as number)) < Math.abs(S[a] - (settings[id] as number)) ? i : a, 0) : settings[id]); show();
    e.oninput = () => { put(id, (S ? S[+e.value] : +e.value) as never); show(); mark(); if (!o.reload && PICTURE.includes(o.page)) this.through(r); }; return el('div', 'slide', e, v);
  }
  /** the panel becomes see-through while he moves something that changes the picture */
  private through(r: HTMLElement) { const P = this.h.panel; for (const x of P.querySelectorAll('.now')) if (x !== r) x.classList.remove('now'); r.classList.add('now'); P.classList.add('peek'); clearTimeout(this.peek); this.peek = window.setTimeout(() => P.classList.remove('peek'), 1100); }

  // ---- keys
  private keys() { this.list.append(el('h3', '', this.w('keys')), ...ACTIONS.map(a => { const [b, c] = [false, true].map(second => { const k = second ? settings.keys2[a] : settings.keys[a], b = this.button(k ? code(k) : '+', () => this.learn(a, b, second), second ? 'key more' : 'key'); b.setAttribute('aria-label', `${t(a as Key)}${second ? ', ' + this.w('second') : ''}: ${k ? code(k) : '-'}`); return b; }), r = el('div', 'opt', el('div', 'text', el('b', '', t(a as Key))), el('div', 'pair', b, c)); r.dataset.id = 'key_' + a; return r; })); }
  /** Escape keeps the key; on the second one Delete takes it away */ private learn(a: Action, b: HTMLElement, second = false) { if (this.listening) return; b.textContent = this.w('pressKey'); b.classList.add('wait'); this.listening = true; this.h.listen(c => { this.listening = false; if (c !== 'Escape') setKey(a, second && (c === 'Delete' || c === 'Backspace') ? '' : c, second); if (this.at) this.again(); }); }

  // ---- search
  private found(q: string) {
    const flat = (s: string) => s.toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''), W = flat(q).split(/\s+/), hit = (...s: string[]) => { const all = flat(s.join(' ')); return W.every(w => all.includes(w)); };
    const ids = IDS.filter(i => { const o = option(i); return hit(...o.name, ...o.say, o.also ?? '', ...PAGES[o.page], ...(o.kind === 'pick' ? Object.values(o.of).flat() as string[] : [])); }), keys = ACTIONS.filter(a => hit(t(a as Key), code(settings.keys[a]), code(settings.keys2[a] ?? ''), this.w('keys')));
    for (const p of this.pages()) { const l = ids.filter(i => option(i).page === p); if (l.length) this.list.append(el('h3', '', this.title(p)), ...l.map(i => this.row(i))); if (p === 'controls' && keys.length) { this.keys(); for (const r of this.list.querySelectorAll<HTMLElement>('[data-id^=key_]')) if (!keys.includes(r.dataset.id!.slice(4) as Action)) r.remove(); } }
    if (!ids.length && !keys.length) this.list.append(el('p', 'say', this.w('nothing')));
  }

  // ---- all settings as one line
  private share() {
    const box = el('div', 'share'), out = el('div'), field = (text: string, value: string) => { const f = el('textarea'); f.rows = 3; f.value = value; f.spellcheck = false; f.setAttribute('aria-label', text); out.replaceChildren(el('p', 'say', text), f); return f; };
    const copy = async () => { const l = line(); let ok = false; try { await navigator.clipboard.writeText(l); ok = true; } catch { /* not allowed: he copies it by hand */ } const f = field(this.w(ok ? 'copied' : 'copyHand'), l); f.readOnly = true; f.onfocus = () => f.select(); if (!ok) f.focus(); f.scrollIntoView({ block: 'nearest' }); };
    const take = (s: string) => { if (!paste(s)) return false; this.news = this.w('pasted'); this.open('overview'); return true; };
    const get = async () => { let s = ''; try { s = await navigator.clipboard.readText(); } catch { /* not allowed or empty: he puts it in by hand */ } if (s && take(s)) return; const f = field(this.w('pasteHere'), ''); out.append(this.button(this.w('use'), () => { if (!take(f.value)) out.querySelector('.say')!.textContent = this.w('pasteBad'); }, 'plain')); f.focus(); f.scrollIntoView({ block: 'nearest' }); };
    box.append(el('h3', '', this.w('all')), el('div', 'two', this.button(this.w('copy'), () => void copy(), 'plain'), this.button(this.w('paste'), () => void get(), 'plain')), out); return box;
  }

  /** the strip at the bottom: something is only seen after a restart */
  private wait() { const n = waiting().length, had = this.bar.childElementCount; if (!n) { this.bar.replaceChildren(); return; } const s = n === 1 ? this.w('wait1') : this.w('waits', n); if (had) { this.bar.firstElementChild!.textContent = s; return; } this.bar.replaceChildren(el('p', '', s), this.button(this.w('restartNow'), () => this.h.restart(), 'main')); this.bar.firstElementChild!.setAttribute('role', 'status'); }
}
