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
const slide = (o: Omit<Slide, 'kind'>): Slide => ({ kind: 'slide', ...o }), check = (o: Omit<Check, 'kind'>): Check => ({ kind: 'check', ...o }), pick = <const T extends string>(o: Omit<Pick<T>, 'kind' | 'std'> & { std: NoInfer<T> }): Pick<T> => ({ kind: 'pick', ...o } as Pick<T>);
const mode = (page: Page, std: 'hold' | 'tap', name: Two, say: Two) => pick({ page, std, of: { hold: ['Hold', 'Halten'], tap: ['Tap', 'Tippen'] }, name, say, also: 'toggle hold tap umschalten' });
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
  music: slide({ page: 'sound', std: 1, min: 0, max: 1.5, step: .05, show: none(percent), name: ['Music', 'Musik'], say: ['The music of the fights.', 'Die Musik der Kämpfe.'], also: 'music volume' }),
  effects: slide({ page: 'sound', std: 1, min: 0, max: 1.5, step: .05, show: none(percent), name: ['Effects', 'Effekte'], say: ['Shots, steps, blows and explosions.', 'Schüsse, Schritte, Schläge und Explosionen.'], also: 'sfx sounds geräusche' }),
  nature: slide({ page: 'sound', std: 1, min: 0, max: 1.5, step: .05, show: none(percent), name: ['Nature', 'Natur'], say: ['Wind, water, birds and forests.', 'Wind, Wasser, Vögel und Wälder.'], also: 'ambient umgebung' }),
  nuvok: slide({ page: 'sound', std: 1, min: 0, max: 1.5, step: .05, show: none(percent), name: ['Nuvok', 'Nuvok'], say: ['His sounds and his melody.', 'Seine Geräusche und seine Melodie.'] }),
  clicks: slide({ page: 'sound', std: 1, min: 0, max: 1.5, step: .05, show: none(percent), name: ['Menu', 'Menü'], say: ['Clicks and signals.', 'Klicks und Signale.'], also: 'interface ui' }),
  voices: slide({ page: 'sound', std: 1, min: 0, max: 1, step: .05, show: none(percent), name: ['Voices', 'Stimmen'], say: ['The guardians, the ghosts and you.', 'Die Wächter, die Geister und du.'], also: 'dialogue sprache speech' }),
  range: pick({ page: 'sound', std: 'cinema', of: { cinema: ['Cinema', 'Kino'], phones: ['Headphones', 'Kopfhörer'], small: ['Phone speaker', 'Handy-Lautsprecher'], night: ['Night', 'Nacht'] }, name: ['Made for', 'Gemacht für'], say: ['Night makes loud things softer and soft things louder.', 'Bei Nacht wird Lautes leiser und Leises lauter.'], also: 'dynamic range dynamik lautsprecher' }),
  space: check({ page: 'sound', std: false, cost: [0, 2, 0], name: ['3D sound for headphones', '3D-Ton für Kopfhörer'], say: ['You hear whether something is behind or above you.', 'Du hörst, ob etwas hinter oder über dir ist.'], also: 'hrtf surround raumklang' }),
  mono: check({ page: 'sound', std: false, name: ['Mono', 'Mono'], say: ['The same in both ears.', 'Auf beiden Ohren dasselbe.'], also: 'hearing hören' }),
  balance: slide({ page: 'sound', std: 0, min: -1, max: 1, step: .1, show: (v, l) => Math.abs(v) < .01 ? ['Middle', 'Mitte'][+(l === 'de')] : (v < 0 ? ['Left', 'Links'] : ['Right', 'Rechts'])[+(l === 'de')] + ' ' + percent(Math.abs(v)), name: ['Left and right', 'Links und rechts'], say: ['Makes one ear louder.', 'Macht ein Ohr lauter.'], also: 'balance' }),
  hidden: check({ page: 'sound', std: false, name: ['Sound in the background', 'Ton im Hintergrund'], say: ['Goes on when you look at another window.', 'Läuft weiter, wenn du ein anderes Fenster ansiehst.'], also: 'background tab' }),
  arrows: check({ page: 'sound', std: false, name: ['Arrows for sounds', 'Pfeile für Geräusche'], say: ['Signs around the middle show where a sound comes from.', 'Zeichen um die Mitte zeigen, woher ein Geräusch kommt.'], also: 'visualize deaf gehörlos direction richtung' }),
  subs: check({ page: 'sound', first: true, std: true, name: ['Subtitles', 'Untertitel'], say: ['Shows what is said, and what Nuvok means.', 'Zeigt, was gesagt wird und was Nuvok meint.'] }),
  subSize: slide({ page: 'sound', std: 1, min: .8, max: 2, step: .1, show: percent, name: ['Subtitle size', 'Größe der Untertitel'], say: ['Also for what Nuvok means.', 'Auch für das, was Nuvok meint.'] }),
  subBack: slide({ page: 'sound', std: .75, min: 0, max: 1, step: .05, show: none(percent), name: ['Behind the subtitles', 'Hinter den Untertiteln'], say: ['How dark the box behind the text is.', 'Wie dunkel der Kasten hinter dem Text ist.'], also: 'background hintergrund opacity' }),
  subNames: check({ page: 'sound', std: true, name: ['Names in the subtitles', 'Namen in den Untertiteln'], say: ['Shows who is speaking.', 'Zeigt, wer spricht.'] }),
  sens: slide({ page: 'controls', first: true, std: 1, min: .3, max: 2.5, step: .05, show: percent, name: ['Look speed', 'Blickgeschwindigkeit'], say: ['How fast you turn around when you see the hero.', 'Wie schnell du dich umsiehst, wenn du den Helden siehst.'], also: 'sensitivity maus mouse empfindlichkeit' }),
  sensUp: slide({ page: 'controls', std: 1, min: .3, max: 2.5, step: .05, show: percent, name: ['Look speed up and down', 'Blick hoch und runter'], say: ['The same, only for up and down.', 'Dasselbe, nur für hoch und runter.'], also: 'sensitivity vertical empfindlichkeit' }),
  fpSens: slide({ page: 'controls', std: 1, min: .3, max: 2.5, step: .05, show: percent, name: ['First person', 'Erste Person'], say: ['Look speed through his own eyes.', 'Blickgeschwindigkeit durch seine Augen.'], also: 'sensitivity empfindlichkeit' }),
  fpUp: slide({ page: 'controls', std: 1, min: .3, max: 2.5, step: .05, show: percent, name: ['First person up and down', 'Erste Person hoch und runter'], say: ['The same, only for up and down.', 'Dasselbe, nur für hoch und runter.'], also: 'sensitivity empfindlichkeit' }),
  zoomSens: slide({ page: 'controls', std: 1, min: .3, max: 2.5, step: .05, show: percent, name: ['While aiming', 'Beim Zielen'], say: ['Look speed while you aim closely.', 'Blickgeschwindigkeit, während du genau zielst.'], also: 'sensitivity zoom ads empfindlichkeit' }),
  zoomUp: slide({ page: 'controls', std: 1, min: .3, max: 2.5, step: .05, show: percent, name: ['While aiming up and down', 'Beim Zielen hoch und runter'], say: ['The same, only for up and down.', 'Dasselbe, nur für hoch und runter.'], also: 'sensitivity zoom empfindlichkeit' }),
  invert: check({ page: 'controls', std: false, name: ['Invert up and down', 'Hoch und runter tauschen'], say: ['Pull down to look up, like in a plane.', 'Nach unten ziehen, um nach oben zu sehen, wie im Flugzeug.'], also: 'invertieren y' }),
  follow: check({ page: 'controls', std: true, name: ['Camera follows by itself', 'Kamera folgt von selbst'], say: ['It swings behind you while you run (touch and controller).', 'Sie schwenkt beim Laufen hinter dich (Touch und Controller).'] }),
  assist: slide({ page: 'controls', std: 1, min: 0, max: 1.5, step: .1, show: none(percent), name: ['Aim help', 'Zielhilfe'], say: ['Shots bend a little towards enemies (touch and controller).', 'Schüsse biegen etwas zu Gegnern hin (Touch und Controller).'], also: 'assist' }),
  holdZoom: mode('controls', 'hold', ['Aiming', 'Zielen'], ['Hold the button, or tap it once.', 'Knopf halten oder einmal tippen.']),
  holdGuard: mode('controls', 'hold', ['Shield', 'Schild'], ['Hold Nuvok up, or tap once and tap again.', 'Nuvok hochhalten oder einmal tippen und noch einmal.']),
  holdSprint: mode('controls', 'hold', ['Sprint', 'Sprinten'], ['For the keyboard. The stick sprints when you push it all the way.', 'Für die Tastatur. Der Stick sprintet, wenn du ihn ganz drückst.']),
  holdCrouch: mode('controls', 'tap', ['Crouch', 'Ducken'], ['With hold he stands up when you let go.', 'Bei Halten steht er auf, wenn du loslässt.']),
  rumble: slide({ page: 'controls', std: 1, min: 0, max: 1.5, step: .1, show: none(percent), name: ['Vibration', 'Vibration'], say: ['Controllers and Android phones shake with heavy blows.', 'Controller und Android-Handys beben bei schweren Schlägen.'], also: 'rumble haptic' }),
  curve: slide({ page: 'controls', std: 2, min: 1, max: 3, step: .25, show: v => v.toFixed(2), name: ['Stick: curve', 'Stick: Kurve'], say: ['1 follows your thumb exactly, 3 is calmer in the middle.', 'Bei 1 folgt er genau dem Daumen, bei 3 ist er in der Mitte ruhiger.'], also: 'controller response kurve' }),
  deadIn: slide({ page: 'controls', std: .16, min: 0, max: .4, step: .02, show: none(percent), name: ['Stick: quiet middle', 'Stick: ruhige Mitte'], say: ['Raise it when the view drifts by itself.', 'Höher stellen, wenn der Blick von selbst wandert.'], also: 'controller dead zone tote zone drift' }),
  deadOut: slide({ page: 'controls', std: .04, min: 0, max: .3, step: .02, show: none(percent), name: ['Stick: edge', 'Stick: Rand'], say: ['From here on it counts as pushed all the way.', 'Ab hier zählt er als ganz gedrückt.'], also: 'controller dead zone' }),
  tilt: pick({ page: 'controls', std: 'off', of: { off: ['Off', 'Aus'], zoom: ['Shooting', 'Schießen'], always: ['Always', 'Immer'] }, name: ['Aim by tilting the phone', 'Zielen durch Kippen'], say: ['Turn the phone a little to aim exactly.', 'Dreh das Handy ein wenig, um genau zu zielen.'], also: 'gyro motion neigen' }),
  tiltSpeed: slide({ page: 'controls', std: 1, min: .3, max: 3, step: .1, show: percent, name: ['Tilting speed', 'Tempo beim Kippen'], say: ['How far the view turns with the phone.', 'Wie weit sich der Blick mit dem Handy dreht.'], also: 'gyro' }),
  mirror: check({ page: 'controls', std: false, name: ['Buttons for left hands', 'Knöpfe für Linkshänder'], say: ['Swaps the two sides of the touch screen.', 'Tauscht die beiden Seiten des Touchscreens.'], also: 'mirror links spiegeln touch' }),
  btnSize: slide({ page: 'controls', std: 1, min: .7, max: 1.5, step: .05, show: percent, name: ['Size of the touch buttons', 'Größe der Touch-Knöpfe'], say: ['All of them together.', 'Alle zusammen.'], also: 'touch buttons' }),
  btnSee: slide({ page: 'controls', std: 1, min: .2, max: 1, step: .05, show: percent, name: ['Strength of the touch buttons', 'Stärke der Touch-Knöpfe'], say: ['Lower values let you see more of the game.', 'Weniger zeigt mehr vom Spiel.'], also: 'opacity transparent touch' }),
  hudSize: slide({ page: 'display', std: 1, min: .7, max: 1.5, step: .05, show: percent, name: ['Size of the display', 'Größe der Anzeige'], say: ['Bars, signs and texts over the game.', 'Balken, Zeichen und Texte über dem Spiel.'], also: 'hud scale ui' }),
  hudSee: slide({ page: 'display', std: 1, min: .2, max: 1, step: .05, show: percent, name: ['Strength of the display', 'Stärke der Anzeige'], say: ['Lower values make it see-through.', 'Weniger macht sie durchsichtig.'], also: 'hud opacity' }),
  pGoal: check({ page: 'display', std: true, name: ['Mark of the goal', 'Zeichen am Ziel'], say: ['Shows the way and how far it is.', 'Zeigt den Weg und wie weit es ist.'], also: 'hud waypoint' }),
  pLife: check({ page: 'display', std: true, name: ['Your life, shield and air', 'Dein Leben, Schild und Luft'], say: ['They only show up when they matter.', 'Sie zeigen sich nur, wenn sie wichtig sind.'], also: 'hud health' }),
  pBoss: check({ page: 'display', std: true, name: ['Life of the guardians', 'Leben der Wächter'], say: ['The bar at the top.', 'Der Balken ganz oben.'], also: 'hud boss' }),
  pCross: check({ page: 'display', std: true, name: ['Crosshair and heat', 'Fadenkreuz und Hitze'], say: ['The middle of the picture.', 'Die Mitte des Bildes.'], also: 'hud reticle' }),
  pTips: check({ page: 'display', std: true, name: ['Tips and names of moves', 'Tipps und Namen der Moves'], say: ['The lessons at the beginning stay.', 'Die Lektionen am Anfang bleiben.'], also: 'hud hints' }),
  fps: check({ page: 'display', std: false, name: ['Pictures per second', 'Bilder pro Sekunde'], say: ['A small number in the corner.', 'Eine kleine Zahl in der Ecke.'], also: 'fps performance leistung' }),
  graph: check({ page: 'display', std: false, name: ['Graph', 'Kurve'], say: ['How long each of the last pictures took.', 'Wie lange jedes der letzten Bilder gebraucht hat.'], also: 'fps performance leistung' }),
  times: check({ page: 'display', std: false, name: ['Times', 'Zeiten'], say: ['What the processor is busy with.', 'Womit der Prozessor beschäftigt ist.'], also: 'fps performance leistung cpu' }),
  work: check({ page: 'display', std: false, name: ['Triangles and drawing steps', 'Dreiecke und Zeichenschritte'], say: ['How much the graphics chip draws, and how large.', 'Wie viel der Grafikchip zeichnet und wie groß.'], also: 'draw calls gpu performance' }),
  mem: check({ page: 'display', std: false, name: ['Memory', 'Speicher'], say: ['Pictures, models and sounds that are held ready.', 'Bilder, Modelle und Töne, die bereitliegen.'], also: 'ram vram performance' }),
  text: slide({ page: 'access', std: 1, min: 1, max: 1.6, step: .1, show: percent, name: ['Big text', 'Große Schrift'], say: ['In the menu, for tips, lessons and subtitles.', 'Im Menü, bei Tipps, Lektionen und Untertiteln.'], also: 'font size schriftgröße' }),
  contrast: check({ page: 'access', std: false, name: ['High contrast', 'Hoher Kontrast'], say: ['White on black, with clear edges.', 'Weiß auf Schwarz, mit klaren Rändern.'], also: 'kontrast' }),
  blind: pick({ page: 'access', std: 'off', of: { off: ['Off', 'Aus'], prot: ['Red', 'Rot'], deut: ['Green', 'Grün'], trit: ['Blue', 'Blau'] }, name: ['Colour filter', 'Farbfilter'], say: ['For eyes that see red, green or blue less well.', 'Für Augen, die Rot, Grün oder Blau schlechter sehen.'], also: 'colourblind colorblind farbenblind protanopia deuteranopia tritanopia' }),
  blindK: slide({ page: 'access', std: 1, min: .1, max: 1, step: .1, show: percent, name: ['Strength of the filter', 'Stärke des Filters'], say: ['Only as much as you need.', 'Nur so viel, wie du brauchst.'], also: 'colourblind farbenblind' }),
  shapes: check({ page: 'access', std: false, name: ['Shapes as well as colours', 'Formen und nicht nur Farben'], say: ['Warnings also get a sign of their own.', 'Warnungen bekommen auch ein eigenes Zeichen.'], also: 'colourblind farbenblind symbols' }),
  reader: check({ page: 'access', std: false, name: ['For screen readers', 'Für Vorleseprogramme'], say: ['Tips, lessons and subtitles are passed on to be read out.', 'Tipps, Lektionen und Untertitel werden zum Vorlesen weitergegeben.'], also: 'voiceover talkback narrator blind' }),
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
  if (typeof v === 'boolean') /* it was a switch once */ v = v ? o.std : o.min; if (typeof v !== 'number' || !isFinite(v)) return undefined; if (o.stops) return o.stops.reduce((a, b) => Math.abs(b - v) < Math.abs(a - v) ? b : a) as any; return +Math.min(o.max, Math.max(o.min, Math.round(v / o.step) * o.step)).toFixed(4) as any;
}
/** belongs to the graphics levels */ export const leveled = (id: Id) => { const o = option(id); return o.kind === 'slide' ? !!o.level : o.kind === 'check' && !!o.from; };
/** what a level makes of an option; for the others: what it is when nobody touched it */
export function std<K extends Id>(id: K, l: QualityName): Values[K] {
  const o = option(id), i = LEVELS.indexOf(l); if (o.kind === 'check') return (o.from ? i >= LEVELS.indexOf(o.from) : o.std) as any; if (o.kind === 'pick') return o.std as any;
  const v = o.level ? o.level[i] : o.std; return (phone && heavy(l) && o.phone ? Math.min(v, o.phone) : v) as any;
}
/** what the player changed, only that is saved. `quality` = the level below his own graphics */
export interface Settings extends Values { quality: QualityName; keys: Record<Action, string>; /** a second key for the same thing */ keys2: Partial<Record<Action, string>>; /** touch buttons that he moved: how many pixels to the right and down */ places: Record<string, [number, number]> }
const own: Partial<Values> = {}, KEY = 'mt-settings', heard: [Id | '*', () => void][] = [];
export const settings = { quality: usual, keys: { ...DEFAULT_KEYS }, keys2: {}, places: {} } as Settings;
const fill = () => { for (const id of IDS) (settings as any)[id] = own[id] ?? std(id, settings.quality); };
/** calls f when this option changes, however that happens ('*' = any of them) */ export const on = (id: Id | '*', f: () => void) => { heard.push([id, f]); };
const tell = (l: Iterable<Id>) => { const s = new Set(l); for (const [i, f] of heard) if (i === '*' ? s.size : s.has(i)) f(); };
export function save() { try { localStorage.setItem(KEY, JSON.stringify(pack())); } catch { /* storage can be blocked */ } }
const changedKeys = () => Object.fromEntries(ACTIONS.filter(a => settings.keys[a] !== DEFAULT_KEYS[a]).map(a => [a, settings.keys[a]])), pack = () => { const k = changedKeys(); return { quality: settings.quality, ...own, ...(Object.keys(k).length ? { keys: k } : {}), ...(Object.keys(settings.keys2).length ? { keys2: settings.keys2 } : {}), ...(Object.keys(settings.places).length ? { places: settings.places } : {}) }; };
/** takes over what was saved or pasted; returns how many things were understood */
function take(s: any): number {
  let n = 0; if (!s || typeof s !== 'object') return 0; if (isLevel(s.quality)) { settings.quality = s.quality; n++; }
  for (const id of IDS) if (Object.hasOwn(s, id)) { const v = clean(id, s[id]); if (v === undefined) continue; n++; if (v === std(id, settings.quality)) delete own[id]; else (own as any)[id] = v; }
  if (s.keys && typeof s.keys === 'object') { /* Q was the ricochet shot once, now it is the shield */ if (!s.keys.guard && s.keys.bounce === 'KeyQ') delete s.keys.bounce; for (const a of ACTIONS) if (typeof s.keys[a] === 'string' && /^\w{1,24}$/.test(s.keys[a])) { settings.keys[a] = s.keys[a]; n++; } }
  if (s.keys2 && typeof s.keys2 === 'object') { settings.keys2 = {}; for (const a of ACTIONS) if (typeof s.keys2[a] === 'string' && /^\w{1,24}$/.test(s.keys2[a])) { settings.keys2[a] = s.keys2[a]; n++; } }
  if (s.places && typeof s.places === 'object') { settings.places = {}; for (const [b, p] of Object.entries(s.places)) if (/^t[A-Z]\w{1,12}$/.test(b) && Array.isArray(p) && p.length === 2 && p.every(x => typeof x === 'number' && Math.abs(x) < 4000)) { settings.places[b] = [Math.round(p[0]), Math.round(p[1])]; n++; } }
  return n;
}
try { take(JSON.parse(localStorage.getItem(KEY) ?? '{}')); } catch { /* storage can be blocked */ } fill();

/** changes one option */
export function put<K extends Id>(id: K, v: Values[K]) { const c = clean(id, v); if (c === undefined || c === settings[id]) return; if (c === std(id, settings.quality)) delete own[id]; else own[id] = c; (settings as any)[id] = c; save(); tell([id]); }
/** back to what the level says */ export const undo = (...l: Id[]) => { const had = l.filter(i => i in own); for (const i of had) delete own[i]; fill(); save(); tell(had); };
/** he changed it himself */ export const changed = (id: Id) => id in own; /** his own graphics instead of a level */ export const mine = () => IDS.some(i => leveled(i) && i in own);
/** a level sets all of its options and forgets what was changed there */
export function setLevel(q: QualityName) { const was = { ...settings }; settings.quality = q; for (const id of IDS) if (leveled(id)) delete own[id]; fill(); save(); tell(IDS.filter(i => was[i] !== settings[i])); }
/** another key; whoever had it before gets the old one. second = beside the first one, '' = none */
export function setKey(a: Action, code: string, second = false) { const had = second ? settings.keys2[a] : settings.keys[a]; for (const o of ACTIONS) { if (code && settings.keys[o] === code) { if (o === a && second) return; settings.keys[o] = had || DEFAULT_KEYS[o]; } if (code && settings.keys2[o] === code) { if (had && o !== a) settings.keys2[o] = had; else delete settings.keys2[o]; } } if (!second) settings.keys[a] = code; else if (code) settings.keys2[a] = code; else delete settings.keys2[a]; save(); }
export const resetKeys = () => { settings.keys = { ...DEFAULT_KEYS }; settings.keys2 = {}; save(); }, keysChanged = () => Object.keys(changedKeys()).length + Object.keys(settings.keys2).length > 0; /** where he put a touch button */ export const place = (b: string, p: [number, number] | null) => { if (p && (p[0] || p[1])) settings.places[b] = [Math.round(p[0]), Math.round(p[1])]; else delete settings.places[b]; save(); };
/** the keys that belong to an action */ export const keysOf = (a: Action) => settings.keys2[a] ? [settings.keys[a], settings.keys2[a]!] : [settings.keys[a]];

// ---- everything as one line of text
const HEAD = 'DREADNOVA';
export const line = () => [HEAD, ...Object.entries(pack()).flatMap(([k, v]) => typeof v === 'object' ? Object.entries(v).map(([a, c]) => `${k === 'keys' ? 'key' : k === 'keys2' ? 'key2' : 'at'}.${a}=${c}`) : [`${k}=${v}`])].join(' ');
/** understands such a line, also in the middle of a message; false = there was nothing in it */
export function paste(text: string) {
  const at = text.indexOf(HEAD); if (at < 0) return false; const s: any = { keys: {}, keys2: {}, places: {} }; for (const w of text.slice(at + HEAD.length).trim().split(/\s+/).slice(0, 200)) { const m = /^(key\.|key2\.|at\.)?(\w+)=([\w.,-]+)$/.exec(w); if (!m) break; if (m[1]) s[{ 'key.': 'keys', 'key2.': 'keys2', 'at.': 'places' }[m[1]]!][m[2]] = m[1] === 'at.' ? m[3].split(',').map(Number) : m[3]; else s[m[2]] = m[3] === 'true' ? true : m[3] === 'false' ? false : m[3] !== '' && !isNaN(+m[3]) ? +m[3] : m[3]; }
  const was = { ...settings }, old = { ...own }; for (const id of IDS) delete own[id]; Object.assign(settings, { keys: { ...DEFAULT_KEYS }, keys2: {}, places: {} }); if (!take(s)) { Object.assign(own, old); const { keys, keys2, places, quality } = was; Object.assign(settings, { keys, keys2, places, quality }); fill(); return false; }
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
