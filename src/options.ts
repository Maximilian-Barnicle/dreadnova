/** Every option of the game stands in one table, OPTIONS below: where it is shown, what it is called, what it may be, what each graphics level makes of it and what it costs.
 *  The menu, saving, the levels, the search, copying and pasting are all made from it, so a new option is one entry here and one place in the game that reads `settings.name`.
 *  live options change the game at once (see `on`), the others need a restart; the menu says so by itself. */
export type Lang = 'en' | 'de'; type Two = readonly [en: string, de: string];

// ---- the graphics levels
/** lite is the emergency level: taken by itself after the picture was lost */
export const LEVELS = ['lite', 'phone', 'low', 'medium', 'high', 'ultra', 'melt'] as const; export type QualityName = typeof LEVELS[number];
export const isLevel = (s: unknown): s is QualityName => LEVELS.includes(s as QualityName), /** made for strong computers */ heavy = (n: string) => LEVELS.indexOf(n as QualityName) > 2;
export const isTouch = matchMedia('(pointer: coarse)').matches, iOS = /iP(hone|ad|od)/.test(navigator.userAgent) || /Mac/.test(navigator.platform) && navigator.maxTouchPoints > 1, phone = isTouch || iOS;
export const usual: QualityName = phone ? 'phone' : 'medium';

// ---- the pages
export const PAGES = { speed: ['Speed', 'Tempo'], world: ['World', 'Welt'], light: ['Light', 'Licht'], picture: ['Picture', 'Bild'], sound: ['Sound', 'Ton'], controls: ['Controls', 'Steuerung'], display: ['Display', 'Anzeige'], access: ['Access', 'Zugang'] } as const satisfies Record<string, Two>;
export type Page = keyof typeof PAGES;
/** a longer remark at the top or the bottom of a page */
export const REMARKS: Partial<Record<Page, Two>> = { sound: ['The voices are made with AI (Supertonic 3 by Supertone).', 'Die Stimmen sind mit KI gemacht (Supertonic 3 von Supertone).'] };

// ---- what an option can be
/** graphics chip, processor, memory: 0 nothing, 1 a little, 2 something, 3 a lot */ type Cost = readonly [gpu: number, cpu: number, mem: number];
type Seven = readonly [lite: number, phone: number, low: number, medium: number, high: number, ultra: number, melt: number];
interface Base { page: Page; name: Two; /** one short sentence: what it does */ say: Two; cost?: Cost; /** only seen after a restart */ reload?: boolean; /** also on the first page */ first?: boolean; /** more words for the search */ also?: string }
export interface Slide extends Base { kind: 'slide'; std: number; min: number; max: number; step: number; /** only these values: the slider jumps from one to the next */ stops?: readonly number[]; /** what stands beside the slider */ show: (v: number, l: Lang) => string; /** the value of every level */ level?: Seven; /** the most that a phone gets from a level by itself; whoever wants more can still choose it */ phone?: number }
export interface Pick<T extends string = string> extends Base { kind: 'pick'; std: T; of: Readonly<Record<T, Two>> }
export interface Check extends Base { kind: 'check'; std: boolean; /** from this level on it is switched on */ from?: QualityName }
export type Option = Slide | Pick | Check;
const slide = (o: Omit<Slide, 'kind'>): Slide => ({ kind: 'slide', ...o }), check = (o: Omit<Check, 'kind'>): Check => ({ kind: 'check', ...o }), pick = <const T extends string>(o: Omit<Pick<T>, 'kind'>): Pick<T> => ({ kind: 'pick', ...o } as Pick<T>);
const percent = (v: number) => Math.round(v * 100) + ' %', metres = (v: number) => v >= 1000 ? (v / 1000).toFixed(1) + ' km' : v + ' m', many = (v: number, l: Lang) => v.toLocaleString(l === 'de' ? 'de-DE' : 'en-US'), none = (f: (v: number, l: Lang) => string) => (v: number, l: Lang) => v ? f(v, l) : ['Off', 'Aus'][+(l === 'de')];
/** at most so many pixels for every point of the screen */ const SHARP: Seven = [1.1, 2, 1, 1.25, 1.5, 2, 3];

/** how the land is cut up: squares in one tile, and how far the fine tiles reach */ export const LAND = [[20, .8], [24, 1], [32, 1.1], [48, 1.25], [48, 1.6], [64, 2], [64, 3]] as const;

export const OPTIONS = {
  lang: pick({ page: 'display', first: true, std: navigator.language?.startsWith('de') ? 'de' : 'en', of: { en: ['English', 'English'], de: ['Deutsch', 'Deutsch'] }, name: ['Language', 'Sprache'], say: ['Texts and voices.', 'Texte und Stimmen.'], also: 'sprache language' }),

  // ---- graphics: speed
  res: slide({ page: 'speed', std: 1, min: .5, max: 2, step: .05, show: percent, level: [1, 1, 1, 1, 1, 1, 1], cost: [3, 0, 2], name: ['Resolution', 'Auflösung'], say: ['How many pixels are drawn. Helps the most when the game is slow.', 'Wie viele Pixel gezeichnet werden. Hilft am meisten, wenn das Spiel ruckelt.'], also: 'scale pixel fps scharf sharp' }),
  // ---- graphics: world
  reach: slide({ page: 'world', std: 850, min: 200, max: 3000, step: 10, show: metres, level: [280, 420, 520, 850, 1150, 1500, 2200], phone: 1000, reload: true, cost: [2, 2, 1], name: ['View distance', 'Sichtweite'], say: ['How far away trees still stand.', 'Bis wohin noch Bäume stehen.'], also: 'distance weit wald' }),
  land: slide({ page: 'world', std: 4, min: 1, max: 7, step: 1, show: v => v + ' / 7', level: [1, 2, 3, 4, 5, 6, 7], phone: 4, reload: true, cost: [2, 1, 2], name: ['Detail of the land', 'Feinheit des Bodens'], say: ['How finely hills and rocks are shaped.', 'Wie fein Hügel und Felsen geformt sind.'], also: 'terrain mesh gelände' }),
  detail: check({ page: 'world', std: true, from: 'medium', reload: true, cost: [2, 1, 3], name: ['Fine textures and models', 'Feine Oberflächen und Modelle'], say: ['Large pictures on everything, more lamps, fish and small parts.', 'Große Bilder auf allem, mehr Lampen, Fische und kleine Teile.'], also: 'texture quality texturen' }),
  grass: slide({ page: 'world', std: 42000, min: 0, max: 600000, step: 1, stops: [0, 5000, 9000, 13000, 20000, 30000, 42000, 60000, 90000, 140000, 200000, 350000, 600000], show: none(many), level: [5000, 13000, 20000, 42000, 90000, 200000, 600000], phone: 60000, reload: true, cost: [3, 1, 2], name: ['Grass', 'Gras'], say: ['How many tufts and flowers grow around you.', 'Wie viele Büschel und Blumen um dich herum wachsen.'], also: 'foliage plants pflanzen wiese' }),
  grassRange: slide({ page: 'world', std: 34, min: 10, max: 120, step: 1, show: metres, level: [15, 21, 26, 34, 48, 70, 120], phone: 42, reload: true, cost: [1, 0, 0], name: ['Grass distance', 'Gras-Entfernung'], say: ['The same grass, spread over a bigger circle.', 'Dasselbe Gras, verteilt auf einen größeren Kreis.'], also: 'foliage wiese' }),
  trees: slide({ page: 'world', std: 1, min: .2, max: 1, step: .05, show: percent, level: [.4, .6, .8, 1, 1, 1, 1], reload: true, cost: [2, 1, 1], name: ['Far forests', 'Ferne Wälder'], say: ['How dense the forests in the distance are.', 'Wie dicht die Wälder in der Ferne sind.'], also: 'trees bäume density' }),
  most: slide({ page: 'world', std: 12000, min: 1000, max: 70000, step: 1, stops: [1000, 2000, 3600, 5000, 8000, 12000, 14000, 20000, 34000, 50000, 70000], show: many, level: [2000, 3600, 5000, 12000, 20000, 34000, 70000], phone: 14000, reload: true, cost: [2, 1, 1], name: ['Most trees at once', 'Höchstens so viele Bäume'], say: ['Where a forest has more, the farthest are left out.', 'Hat ein Wald mehr, fallen die fernsten weg.'], also: 'trees bäume limit' }),
  drops: slide({ page: 'world', std: 200, min: 20, max: 900, step: 10, show: many, level: [50, 90, 120, 200, 320, 500, 900], phone: 320, reload: true, cost: [1, 1, 0], name: ['Sparks and splashes', 'Funken und Spritzer'], say: ['How many can fly around at the same time.', 'Wie viele gleichzeitig fliegen können.'], also: 'particles partikel effects effekte' }),
  // ---- graphics: light
  shadow: slide({ page: 'light', std: 1536, min: 256, max: 4096, step: 1, stops: [256, 512, 1024, 1536, 2048, 3072, 4096], show: v => v + ' px', level: [512, 1024, 1024, 1536, 2048, 3072, 4096], phone: 2048, reload: true, cost: [2, 0, 3], name: ['Shadow sharpness', 'Schärfe der Schatten'], say: ['The size of the pictures that shadows are drawn into.', 'Die Größe der Bilder, in die Schatten gezeichnet werden.'], also: 'shadow resolution auflösung' }),
  shadowRange: slide({ page: 'light', std: 160, min: 40, max: 400, step: 10, show: metres, level: [70, 110, 130, 160, 200, 260, 340], phone: 200, reload: true, cost: [2, 2, 0], name: ['Shadow distance', 'Weite der Schatten'], say: ['Farther away only the hills throw shadows.', 'Dahinter werfen nur noch die Hügel Schatten.'], also: 'shadow range' }),
  cascades: slide({ page: 'light', std: 3, min: 2, max: 3, step: 1, show: v => String(v), level: [2, 2, 2, 3, 3, 3, 3], reload: true, cost: [2, 2, 2], name: ['Shadow steps', 'Stufen der Schatten'], say: ['Three steps are sharper close to you than two.', 'Mit drei Stufen sind sie nah bei dir schärfer als mit zwei.'], also: 'cascades kaskaden' }),
  ao: check({ page: 'light', std: false, from: 'high', reload: true, cost: [3, 0, 1], name: ['Soft shade in corners', 'Weicher Schatten in Ecken'], say: ['Corners and gaps get darker, as in real life.', 'Ecken und Ritzen werden dunkler, wie in echt.'], also: 'ambient occlusion ao umgebungsverdeckung' }),
  bloom: check({ page: 'light', std: true, from: 'medium', reload: true, cost: [2, 0, 1], name: ['Glow', 'Leuchten'], say: ['Very bright things shine a little beyond their edges.', 'Sehr helle Dinge strahlen etwas über ihren Rand hinaus.'], also: 'bloom' }),

  // ---- everything else
  away: slide({ page: 'picture', std: 1, min: .75, max: 1.5, step: .05, show: percent, name: ['Camera distance', 'Abstand der Kamera'], say: ['How far the camera stays behind you.', 'Wie weit die Kamera hinter dir bleibt.'], also: 'third person zoom' }),
  volume: slide({ page: 'sound', first: true, std: .7, min: 0, max: 1, step: .05, show: none(percent), name: ['Total volume', 'Gesamtlautstärke'], say: ['Everything together.', 'Alles zusammen.'], also: 'master sound laut' }),
  voices: slide({ page: 'sound', std: 1, min: 0, max: 1, step: .05, show: none(percent), name: ['Voices', 'Stimmen'], say: ['The guardians, the ghosts and you.', 'Die Wächter, die Geister und du.'], also: 'dialogue sprache speech' }),
  subs: check({ page: 'sound', first: true, std: true, name: ['Subtitles', 'Untertitel'], say: ['Shows what is said, and what Nuvok means.', 'Zeigt, was gesagt wird und was Nuvok meint.'] }),
  sens: slide({ page: 'controls', first: true, std: 1, min: .3, max: 2.5, step: .05, show: percent, name: ['Look speed', 'Blickgeschwindigkeit'], say: ['How fast you turn around.', 'Wie schnell du dich umsiehst.'], also: 'sensitivity maus mouse empfindlichkeit' }),
  invert: check({ page: 'controls', std: false, name: ['Invert up and down', 'Hoch und runter tauschen'], say: ['Pull down to look up, like in a plane.', 'Nach unten ziehen, um nach oben zu sehen, wie im Flugzeug.'], also: 'invertieren y' }),
  follow: check({ page: 'controls', std: true, name: ['Camera follows by itself', 'Kamera folgt von selbst'], say: ['It swings behind you while you run (touch and controller).', 'Sie schwenkt beim Laufen hinter dich (Touch und Controller).'] }),
  assist: check({ page: 'controls', std: true, name: ['Aim help', 'Zielhilfe'], say: ['Shots bend a little towards enemies (touch and controller).', 'Schüsse biegen etwas zu Gegnern hin (Touch und Controller).'], also: 'assist' }),
  fps: check({ page: 'display', std: false, name: ['Show the numbers', 'Zahlen anzeigen'], say: ['Pictures per second and how much work each one is.', 'Bilder pro Sekunde und wie viel Arbeit jedes macht.'], also: 'fps performance leistung' }),
  shake: slide({ page: 'access', std: 1, min: 0, max: 1.5, step: .05, show: none(percent), name: ['Shaking', 'Wackeln'], say: ['How much the picture shakes when something big hits.', 'Wie stark das Bild wackelt, wenn etwas Großes einschlägt.'], also: 'camera shake kamera motion' }),
  calm: check({ page: 'access', std: matchMedia('(prefers-reduced-motion: reduce)').matches, name: ['Fewer flashes', 'Weniger Blitze'], say: ['Bright flashes get weak and short.', 'Helle Blitze werden schwach und kurz.'], also: 'flash epilepsy photosensitive licht' }),
} as const satisfies Record<string, Option | Pick<any>>;

export type Id = keyof typeof OPTIONS; export const IDS = Object.keys(OPTIONS) as Id[]; export const option = (id: Id): Option => OPTIONS[id] as Option;
type Value<O> = O extends Slide ? number : O extends Check ? boolean : O extends Pick<infer T> ? T : never; export type Values = { [K in Id]: Value<(typeof OPTIONS)[K]> };

// ---- keys
export const ACTIONS = ['forward', 'backward', 'left', 'right', 'jump', 'crouch', 'prone', 'dive', 'flip', 'roll', 'kick', 'sprint', 'view', 'fire', 'zoom', 'charge', 'bounce', 'fan', 'blast', 'guard'] as const; export type Action = typeof ACTIONS[number];
export const DEFAULT_KEYS: Record<Action, string> = { forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'KeyC', prone: 'KeyZ', dive: 'KeyX', flip: 'KeyG', roll: 'KeyB', kick: 'KeyF', sprint: 'ShiftLeft', view: 'KeyV', fire: 'Mouse0', zoom: 'Mouse2', charge: 'KeyE', bounce: 'KeyX', guard: 'KeyQ', fan: 'KeyT', blast: 'KeyR' };

// ---- the values
/** what an option may be, whatever somebody typed or an old version saved; undefined = nonsense */
export function clean<K extends Id>(id: K, v: unknown): Values[K] | undefined {
  const o = option(id); if (o.kind === 'check') return (typeof v === 'boolean' ? v : undefined) as any; if (o.kind === 'pick') return (typeof v === 'string' && Object.hasOwn(o.of, v) ? v : undefined) as any;
  if (typeof v !== 'number' || !isFinite(v)) return undefined; if (o.stops) return o.stops.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) as any; return +Math.min(o.max, Math.max(o.min, Math.round(v / o.step) * o.step)).toFixed(4) as any;
}
/** belongs to the graphics levels */ export const leveled = (id: Id) => { const o = option(id); return o.kind === 'slide' ? !!o.level : o.kind === 'check' && !!o.from; };
/** what a level makes of an option; for the others: what it is when nobody touched it */
export function std<K extends Id>(id: K, l: QualityName): Values[K] {
  const o = option(id), i = LEVELS.indexOf(l); if (o.kind === 'check') return (o.from ? i >= LEVELS.indexOf(o.from) : o.std) as any; if (o.kind === 'pick') return o.std as any;
  const v = o.level ? o.level[i] : o.std; return (phone && heavy(l) && o.phone ? Math.min(v, o.phone) : v) as any;
}
/** what the player changed, only that is saved. `quality` = the level below his own graphics */
export interface Settings extends Values { quality: QualityName; keys: Record<Action, string> }
const own: Partial<Values> = {}, KEY = 'mt-settings', heard: [Id | '*', () => void][] = [];
export const settings = { quality: usual, keys: { ...DEFAULT_KEYS } } as Settings;
const fill = () => { for (const id of IDS) (settings as any)[id] = own[id] ?? std(id, settings.quality); };
/** calls f when this option changes, however that happens ('*' = any of them) */ export const on = (id: Id | '*', f: () => void) => { heard.push([id, f]); };
const tell = (l: Iterable<Id>) => { const s = new Set(l); for (const [i, f] of heard) if (i === '*' ? s.size : s.has(i)) f(); };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch { /* storage can be blocked */ } }
const changedKeys = () => Object.fromEntries(ACTIONS.filter(a => settings.keys[a] !== DEFAULT_KEYS[a]).map(a => [a, settings.keys[a]])), pack = () => { const k = changedKeys(); return { quality: settings.quality, ...own, ...(Object.keys(k).length ? { keys: k } : {}) }; };
/** takes over what was saved or pasted; returns how many things were understood */
function take(s: any): number {
  let n = 0; if (!s || typeof s !== 'object') return 0; if (isLevel(s.quality)) { settings.quality = s.quality; n++; }
  for (const id of IDS) if (Object.hasOwn(s, id)) { const v = clean(id, s[id]); if (v === undefined) continue; n++; if (v === std(id, settings.quality)) delete own[id]; else (own as any)[id] = v; }
  if (s.keys && typeof s.keys === 'object') { /* Q was the ricochet shot once, now it is the shield */ if (!s.keys.guard && s.keys.bounce === 'KeyQ') delete s.keys.bounce; for (const a of ACTIONS) if (typeof s.keys[a] === 'string' && /^\w{1,24}$/.test(s.keys[a])) { settings.keys[a] = s.keys[a]; n++; } }
  return n;
}
try { take(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* storage can be blocked */ } fill();

/** changes one option */
export function put<K extends Id>(id: K, v: Values[K]) { const c = clean(id, v); if (c === undefined || c === settings[id]) return; if (c === std(id, settings.quality)) delete own[id]; else own[id] = c; (settings as any)[id] = c; save(); tell([id]); }
/** back to what the level says */ export const undo = (...l: Id[]) => { const had = l.filter(i => i in own); for (const i of had) delete own[i]; fill(); save(); tell(had); };
/** he changed it himself */ export const changed = (id: Id) => id in own; /** his own graphics instead of a level */ export const mine = () => IDS.some(i => leveled(i) && i in own);
/** a level sets all of its options and forgets what was changed there */
export function setLevel(q: QualityName) { const was = { ...settings }; settings.quality = q; for (const id of IDS) if (leveled(id)) delete own[id]; fill(); save(); tell(IDS.filter(i => was[i] !== settings[i])); }
export function setKey(a: Action, code: string) { for (const o of ACTIONS) if (settings.keys[o] === code) settings.keys[o] = settings.keys[a]; settings.keys[a] = code; save(); } export const resetKeys = () => { settings.keys = { ...DEFAULT_KEYS }; save(); }, keysChanged = () => Object.keys(changedKeys()).length > 0;

// ---- everything as one line of text
const HEAD = 'DREADNOVA';
export const line = () => [HEAD, ...Object.entries(pack()).flatMap(([k, v]) => typeof v === 'object' ? Object.entries(v).map(([a, c]) => `key.${a}=${c}`) : [`${k}=${v}`])].join(' ');
/** understands such a line, also in the middle of a message; false = there was nothing in it */
export function paste(text: string) {
  const at = text.indexOf(HEAD); if (at < 0) return false; const s: any = { keys: {} }; for (const w of text.slice(at + HEAD.length).trim().split(/\s+/).slice(0, 200)) { const m = /^(key\.)?(\w+)=([\w.-]+)$/.exec(w); if (!m) break; if (m[1]) s.keys[m[2]] = m[3]; else s[m[2]] = m[3] === 'true' ? true : m[3] === 'false' ? false : m[3] !== '' && !isNaN(+m[3]) ? +m[3] : m[3]; }
  const was = { ...settings }, old = { ...own }, keys = settings.keys; for (const id of IDS) delete own[id]; settings.keys = { ...DEFAULT_KEYS }; if (!take(s)) { Object.assign(own, old); settings.keys = keys; settings.quality = was.quality; fill(); return false; }
  fill(); save(); tell(IDS.filter(i => was[i] !== settings[i])); return true;
}

// ---- what the graphics are built from
export interface Quality { shadow: number; shadowRange: number; cascades: number; grass: number; grassRange: number; trees: number; bloom: boolean; ao: boolean; detail: number; drops: number; reach: number; most: number; cells: number; near: number }
/** the numbers of a level, with everything the player changed himself unless `pure` */
export function graphics(l: QualityName, pure = false): Quality {
  const v = <K extends Id>(id: K) => (pure ? undefined : own[id]) as Values[K] | undefined ?? std(id, l), [cells, near] = LAND[v('land') - 1];
  return { shadow: v('shadow'), shadowRange: v('shadowRange'), cascades: v('cascades'), grass: v('grass'), grassRange: v('grassRange'), trees: v('trees'), bloom: v('bloom'), ao: v('ao'), detail: +v('detail'), drops: v('drops'), reach: v('reach'), most: v('most'), cells, near };
}
/** pixels for every point of the screen, before the automatic takes some away */
export const sharp = (l: QualityName, pure = false) => Math.min(devicePixelRatio, Math.min(SHARP[LEVELS.indexOf(l)], phone && heavy(l) ? 2 : 9)) * (pure ? 1 : settings.res);
/** what the game was started with: whatever differs now and is not live waits for a restart */
const begun = { ...settings }; export const waiting = () => IDS.filter(i => option(i).reload && begun[i] !== settings[i]);
/** the start may take another level than the saved one */ export const began = (l: QualityName) => { for (const id of IDS) if (leveled(id)) (begun as any)[id] = own[id] ?? std(id, l); };
