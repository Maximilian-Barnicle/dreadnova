import LINES from './lines.json';
import { settings } from './settings';
import { t, langNow, Key } from './i18n';
import type { Sound } from './audio';
import type { Colossus } from './sim/boss';
import type { Undertow } from './sim/undertow';
import type { Player } from './sim/player';
import type { Ev } from './sim/world';

/** Who says what, and when. The lines stand in lines.json, tools/voice/build_voices.py speaks them. Nobody talks over somebody more important,
 *  and nothing in here moves anything: the voices only listen to what the game does. */
type P3 = { x: number; y: number; z: number }; type Line = { who: string; en?: string; de?: string; key?: string }; export type LineId = keyof typeof LINES;
type Opt = { /** 1 fight talk, 2 something happened, 3 story, 4 the scene hangs on it */ prio?: number; p?: () => P3 | null | undefined; after?: number; /** seconds until the same line may come again */ cool?: number; /** the text already stands somewhere else */ mute?: boolean };
const NAMES: Record<string, Key> = { nine: 'who_nine', tow: 'who_tow', four: 'who_four', human: 'who_human' }, NINE_ATK: Record<string, LineId> = { storm: 'n_storm', scrap: 'n_scrap', saws: 'n_saws', bloom: 'n_bloom', loom: 'n_loom', rush: 'n_rush', slam: 'n_slam', stomp: 'n_stomp', nova: 'n_nova' }, TOW_ATK: Record<string, LineId> = { rain: 'u_rain', shoal: 'u_shoal', blades: 'u_blades', bite: 'u_bite', second: 'u_second', walls: 'u_walls' };
/** Nuvok never says a word. His subtitles show his sounds: every syllable stands as high as it is sung, and a small line below tells what he feels. */
const NUVOK: Record<string, { s: [string, number][]; en: string; de: string }> = {
  far: { s: [['wuuu', .3], ['wiii', .8], ['ooo', .1]], en: 'calls from far away', de: 'ruft von weit weg' }, call: { s: [['bwip?', .7], ['blup', .3], ['bwiiip?', 1]], en: 'here! over here!', de: 'hier! hier bin ich!' },
  curious: { s: [['mmbli?', .2], ['bup?', .3], ['bwiii?', 1]], en: 'who are you?', de: 'wer bist du?' }, happy: { s: [['bli', .1], ['bli', .4], ['bliip!', .6], ['bliBWIII!', 1]], en: 'likes you', de: 'mag dich' },
  think: { s: [['mmmm', .4], ['hmmm', .1]], en: 'thinks', de: 'denkt nach' }, yes: { s: [['bli', .3], ['BWIIIP!', 1]], en: 'yes! together!', de: 'ja! zusammen!' }, dive: { s: [['fwuuu', .1], ['wiiii', .6], ['SPLUB!', 1]], en: 'jumps in', de: 'springt hinein' },
  scared: { s: [['brrr', .6], ['b-blup', .4], ['bwuuu', 0]], en: 'is afraid', de: 'hat Angst' }, warn: { s: [['BLIP!', .7], ['BLIP!', .8], ['BLIIIP!', 1]], en: 'watch out!', de: 'pass auf!' }, cheer: { s: [['bli', .2], ['bli', .5], ['BWIIII!', 1]], en: 'laughs', de: 'lacht' },
  ouch: { s: [['BWAU', 1], ['uuuh', .1]], en: 'that hurt', de: 'das tat weh' }, sad: { s: [['bwooo', .6], ['uuuu', .1]], en: 'no! come back!', de: 'nein! komm zurück!' }, wow: { s: [['wuuu', .1], ['wiiii', .6], ['IIIII!', 1]], en: 'faster!', de: 'schneller!' }, bored: { s: [['blub.', .2], ['blub.', .1], ['bwiip?', .8]], en: 'shall we go on?', de: 'gehen wir weiter?' },
};
/** the same sound means something else when his body shows something else: sound + feeling, or the scene */
const ALSO: Record<string, { en: string; de: string }> = { curious_bow: { en: 'does it hurt?', de: 'tut es weh?' }, think_bow: { en: 'a new note!', de: 'ein neuer Ton!' }, curious_look: { en: 'this way!', de: 'da lang!' }, curious_wow: { en: 'look at that!', de: 'schau mal!' }, happy_joy: { en: 'hooray!', de: 'juhu!' }, think_no: { en: 'boring here', de: 'langweilig hier' }, think_wow: { en: 'an idea?', de: 'eine Idee?' }, yes_yes: { en: 'yes! on we go!', de: 'ja! weiter!' } };
/** what the voices need to know about the game in every picture */
export interface Scene { boss: Colossus; nine: Colossus; tow: Undertow; me: Player; meeting: number; suit: boolean; first: boolean; /** what Nuvok's body shows right now */ feels: string; /** where Nuvok is on the screen, 0..1, or null when he is not to be seen */ nuvok: { x: number; y: number } | null; /** the mark of the goal in pixels, while he calls from there */ goal: { x: number; y: number } | null }

export class Talk {
  private cur: { id: LineId; left: number; prio: number } | null = null; private queue: { id: LineId; o: Opt; wait: number }[] = []; private cools = new Map<string, number>(); private clock = 0; private quiet = 0; private subT = 0; private nuT = 0; private old = { wake: 99, dead: -1, final: -1, meet: -1 }; private idle = 0; private count = ''; private fresh = new Set<string>(); /** half the width of what Nuvok says */ private half = 60; /** beside the goal: on its left or right side */ private flank = 0; private heads: Record<string, () => P3 | null>;
  private say$ = document.getElementById('say')!; private nu$ = document.getElementById('nuvok')!; private name$ = document.getElementById('name')!;
  constructor(private snd: Sound, /** Nuvok makes a sound that takes so many seconds */ private beep: (mood: string, s: number) => void, private s: () => Scene) { const at = (b: () => Colossus) => () => b().parts.head.p; this.heads = { nine: at(() => this.s().nine), tow: at(() => this.s().tow) }; }
  static text(id: LineId) { const l = LINES[id] as Line; return l.key ? t(l.key as Key) : l[langNow()]!; }
  /** how long a line takes; without its sound the subtitle still stays long enough to read */
  private lasts(id: LineId) { return this.snd.lasts(id) || .9 + Talk.text(id).length * .055; }
  private ready(k: string, s: number) { if ((this.cools.get(k) ?? -1) > this.clock) return false; this.cools.set(k, this.clock + s); return true; }
  say(id: LineId, o: Opt = {}): boolean {
    if (o.cool && !this.ready(id, o.cool)) return false; if (o.after) { this.queue.push({ id, o: { ...o, after: 0, cool: 0 }, wait: o.after }); return true; }
    const prio = o.prio ?? 1; if (this.cur) { if (prio <= this.cur.prio && prio < 3) return false; if (prio <= this.cur.prio) { this.queue.push({ id, o: { ...o, cool: 0 }, wait: this.cur.left + .12 }); return true; } this.snd.hush(); }
    const who = (LINES[id] as Line).who, p = o.p ?? this.heads[who], s = this.lasts(id); this.cur = { id, left: s, prio }; this.quiet = 0; this.snd.voice(id, { p: p?.() ?? null, who }); if (!o.mute) this.show(who, Talk.text(id), s + .5); return true;
  }
  /** a long line is shown sentence by sentence, each while it is being said */ private rest: { p: string; at: number }[] = [];
  private show(who: string, text: string, s: number) { const e = this.say$, P = text.length > 90 ? text.match(/[^.!?]+[.!?]+\s*/g) ?? [text] : [text]; let n = 0; this.subT = s; this.rest = P.map(p => { const at = s - (s - .5) * n / text.length; n += p.length; return { p: p.trim(), at }; }); text = this.rest.shift()!.p; if (!settings.subs) return; e.className = 'on ' + who; e.firstElementChild!.textContent = who === 'eight' ? t('who_eight') : t(NAMES[who]); e.lastElementChild!.textContent = text; }
  /** drops everything that is waiting or being said */
  stop(/** Nuvok's sounds too */ all = false) { if (all) this.nuT = 0; this.queue = []; this.cur = null; this.subT = 0; this.rest = []; this.count = ''; this.snd.hush(); }

  /** the feelings of Nuvok: plays nothing itself, only writes what is heard. `d` = which note of his melody, `feels` = what his body shows */
  nuvok(mood: string, d = 0, feels = '') {
    this.cools.set('nu', Math.max(this.cools.get('nu') ?? -1, this.clock + 3)); this.idle = Math.min(this.idle, 0); if (!settings.subs) return; const e = this.nu$, p = e.firstElementChild!, L: [string, number][] = mood === 'note' ? [['♪', [0, .9, .4, .7, .3, 1, .8, 1][d % 8]]] : NUVOK[mood]?.s; if (!L) return; const song = mood === 'note' && this.nuT > .4 && e.classList.contains('song');
    if (!song) p.replaceChildren(); L.forEach(([x, h], i) => { const b = document.createElement('i'); b.textContent = x; b.style.setProperty('--h', String(h)); b.style.setProperty('--d', i * .16 + 's'); p.append(b); });
    e.lastElementChild!.textContent = mood === 'note' ? '' : (ALSO[mood + '_' + feels] ?? NUVOK[mood])[langNow()]; e.className = mood === 'note' ? 'on song' : 'on'; this.nuT = mood === 'note' ? 2 : 2.6; this.half = Math.max((p as HTMLElement).offsetWidth, (e.lastElementChild as HTMLElement).offsetWidth) / 2 + 6; this.flank = 0;
  }
  /** a feeling out of the game itself, with its sound; `now` = also right after another sound */
  feel(mood: string, cool: number, now = false) { if (!this.s().suit || (!now && !this.ready('nu', 3)) || !this.ready('nu_' + mood, cool)) return; this.beep(mood, .4 + NUVOK[mood].s.length * .35); this.nuvok(mood); }

  // ---- what happens in the game
  on(e: Ev) {
    const { boss, tow, me } = this.s(), w = boss === tow;
    switch (e.t) {
      case 'bosshush': case 'bosswake': this.stop(); this.fresh.clear(); break;
      case 'bossatk': { const id = (w ? TOW_ATK : NINE_ATK)[e.id]; if (!id) break; const first = !this.fresh.has(id); if (this.quiet > (first ? 2.5 : 13) && this.say(id, { prio: 1, after: .15 })) this.fresh.add(id); break; }
      case 'bossphase': if (e.n === 1) this.say(w ? 'u_phase' : 'n_phase', { prio: 2, after: 2 }); break;
      case 'bossbreak': if (w) { const left = tow.pearl.filter(q => q > 0).length; if (left) this.say(left === 2 ? 'u_pearl1' : 'u_pearl2', { prio: 2, after: .9 }); } else if (boss.knee.R > 0 || boss.knee.L > 0) this.say('n_knee', { prio: 2, after: 1.1 }); break;
      case 'bossfall': if (e.why === 'hot') { this.feel('cheer', 20); break; } this.say(w ? 'u_fall' : 'n_fall', { prio: 2, after: .5, cool: 25 }); this.feel('cheer', 14); break;
      case 'final': if (e.step === 'start') { this.queue = []; this.say(w ? 'u_sky' : 'n_doom', { prio: 4, after: .12 }); } else if (e.step === 'fire') { this.queue = []; this.count = ''; } else if (e.step === 'safe') { this.queue = []; this.count = ''; const id = ({ four: 'f_saved', break: 'n_break', parry: w ? 'u_parry' : 'n_parry', shield: w ? 'u_shield' : 'n_shield', heart: 'u_heart', clash: 'u_clash' } as Record<string, LineId>)[e.way]; if (id) this.say(id, { prio: 4, after: e.way === 'break' ? .5 : 1.3, p: id === 'f_saved' ? () => this.lastFour : undefined }); } break;
      case 'bossdead': this.stop(); break;
      case 'die': this.queue = []; this.feel('sad', 5, true); if (boss.active) { const p = { ...boss.parts.head.p }; this.say(w ? 'u_kill' : 'n_kill', { prio: 4, after: .8, p: () => p }); } break;
      case 'airlow': this.say('h_air', { prio: 2, cool: 60 }); break;
      case 'shake': if (e.n > 2) this.feel('cheer', 14); break; case 'parry': this.feel('cheer', 14); break; case 'guardbreak': this.feel('ouch', 6); break;
      case 'hurt': if (me.hp < 35 && !me.dead && boss.active) this.feel('warn', 22); break;
      case 'move': if (e.name === 'bigwave' || e.name === 'boardspin') this.feel('wow', 35); break;
    }
  }
  /** decodes the lines that may come next, one at a time, so that they start without a pause */ private warm(near: (b: Colossus) => number) { if ((this.warmT += 1) % 6) return; const { nine, tow } = this.s(), a = near(nine) < 260, b = near(tow) < 260; if (near(nine) > 330) this.snd.forget(/^[nfg]_/); if (near(tow) > 330) this.snd.forget(/^u_/); const id = (Object.keys(LINES) as LineId[]).find(i => (i[0] === 'h' || i[0] === 'u' && b || 'ngf'.includes(i[0]) && a) && this.snd.lasts(i) && !this.snd.knows(i)); if (id) this.snd.learn(id).catch(() => {}); } private warmT = 0;
  private lastFour: P3 = { x: 0, y: 0, z: 0 };
  /** the scenes: lines that belong to a moment of a scene, not to an event */
  update(dt: number) {
    const S = this.s(), { boss, nine, tow, me } = S, near = (b: Colossus) => Math.hypot(me.p.x - b.arena.x, me.p.z - b.arena.z); this.clock += dt; this.warm(near); if (!this.cur) this.quiet += dt; if (this.cur && (this.cur.left -= dt) <= 0) this.cur = null;
    if (this.queue.length) { const due = this.queue.filter(q => (q.wait -= dt) <= 0); if (due.length) { this.queue = this.queue.filter(q => q.wait > 0); for (const q of due) this.say(q.id, q.o); } }
    // silence, then the waking, then the roar. The first words of a guardian come after it, when he stands there
    { const a = this.old.wake, b = this.old.wake = boss.state === 'wake' ? boss.t : 99, w = boss === tow, at = w ? 5.2 : 4.1; if (a < at && b >= at && b < 99) this.say(boss.rank > 1 ? (w ? 'u_wake2' : 'n_wake2') : w ? 'u_wake' : 'n_wake', { prio: 3 }); }
    // the end of a fight: the last words of a guardian, in the pauses between the notes
    { const a = this.old.dead, b = this.old.dead = boss.state === 'dead' ? boss.t : -1, w = boss === tow; if (b >= 0) for (const [at, id] of w ? [[1.9, 'u_bow1'], [4.95, 'u_bow2'], [8.3, 'u_bow3']] as const : [[2.5, 'n_bow1'], [4.95, 'n_bow2'], [8.3, 'n_bow3']] as const) if (a < at && b >= at) this.say(id, { prio: 4 }); }
    // the final blow of the nine: Four calls you into the light, then the Eight count until he shoots
    { const F = boss.final, a = this.old.final, b = this.old.final = F && boss === nine && !F.fire && !F.gap ? F.t : -1; if (b >= 0) { const G = nine.ghosts, high = (i: number) => ({ x: G[i].x, y: nine.gy + 7, z: G[i].z }), hit = (at: number) => a < at && b >= at; this.lastFour = high(3); if (hit(3.3)) this.say('f_come', { prio: 4, p: () => this.lastFour }); if (hit(11.75)) this.say('n_nine', { prio: 4 });
      for (let i = 0; i < 8; i++) if (hit(6 + i * .72)) { const id = 'g_' + (i + 1) as LineId; this.snd.voice(id, { p: high(i), who: 'ghost' }); this.count += (this.count ? ' ' : '') + Talk.text(id); if (!this.cur) this.show('eight', this.count, 1.6); } } else if (a >= 0) this.count = ''; }
    // the meeting with Nuvok
    { const a = this.old.meet, b = this.old.meet = S.meeting; if (a < 2.4 && b >= 2.4) this.say('h_meet', { prio: 3 }); if (a < 5.45 && b >= 5.45) this.say('h_wait', { prio: 3 }); }
    // a guardian who is still asleep talks to himself
    if (!boss.active && !this.cur && S.suit) { const d = near(nine), e = near(tow); if (nine.state === 'sleep' && d < 82 && d > nine.arena.r) { if (this.ready('n_sleep', 50)) this.say('n_sleep', { prio: 1 }); else if (S.first && d < 64 && this.ready('h_huge', 1e9)) this.say('h_huge', { prio: 1 }); } if (tow.state === 'sleep' && e < 66 && e > 20 && !me.under) this.say('u_watch', { prio: 1, cool: 60 }); }
    // he hides because a guardian sleeps close by
    if (S.feels === 'fear' && !boss.active && !this.cur) this.feel('scared', 45);
    this.idle = me.speed < .3 && me.grounded && !boss.active && S.suit ? this.idle + dt : 0; if (this.idle > 16) { this.idle = -30; this.feel('bored', 60); }
    this.subT -= dt; while (this.rest.length && this.subT <= this.rest[0].at) this.say$.lastElementChild!.textContent = this.rest.shift()!.p; if (this.subT < 0 || !settings.subs) this.say$.classList.remove('on'); if ((this.nuT -= dt) < 0 || !settings.subs) this.nu$.classList.remove('on');
    { const q = S.nuvok, e = this.nu$.style; if (this.nuT > -1 && S.goal) { /* he calls from the goal: his words stand beside its mark and never over the hero */ const g = S.goal, w = this.half * 2 + 34; if (!this.flank) this.flank = g.x - w > 6 ? -1 : 1; e.transform = `translate(${(g.x + this.flank * (this.half + 34)).toFixed(1)}px,${(g.y + 22).toFixed(1)}px)`; } else if (this.nuT > -1) { const x = Math.max(this.half, Math.min(innerWidth - this.half, (q ? Math.min(.7, q.x) : .22) * innerWidth)), y = Math.max(/* never over a big title */ this.name$.classList.contains('on') ? (innerWidth < innerHeight ? .54 : .68) : .26, Math.min(.72, q ? q.y : .62)); e.transform = `translate(${x.toFixed(1)}px,${(y * innerHeight).toFixed(1)}px)`; } }
  }
}
