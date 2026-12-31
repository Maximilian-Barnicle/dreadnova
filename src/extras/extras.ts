import './extras.css';
import { settings, on } from '../options';
import { Arrows } from './arrows'; import { Meter, type Work } from './meter'; import { Tilt } from './tilt'; import { Layout } from './layout'; import { rumble } from './rumble';
import type { Sound } from '../audio'; import type { Input } from '../input'; import type { Pace } from '../pace';
/** Everything around the game that the settings can change without the game knowing about it: the size and the parts of the display, arrows for sounds, numbers, vibration, tilting, the places of the touch buttons, reading out. */
export class Extras {
  readonly layout: Layout; private arrows: Arrows; private meter: Meter; private tilt = new Tilt(); private voice = document.createElement('div');
  constructor(hud: HTMLElement, private inp: Input, snd: Sound, pace: Pace, work: () => Work) {
    this.arrows = new Arrows(hud); this.meter = new Meter(document.getElementById('fps')!, pace, work); this.layout = new Layout(document.getElementById('touch')!); snd.heard = (p, bus, loud) => this.arrows.hear(p, bus, loud); this.voice.id = 'aloud'; this.voice.setAttribute('role', 'status'); document.body.append(this.voice);
    for (const n of ['hudSize', 'hudSee', 'pGoal', 'pLife', 'pBoss', 'pCross', 'pTips', 'text', 'contrast', 'shapes', 'subSize', 'subBack', 'subNames'] as const) on(n, () => this.look()); this.look(); this.read(hud);
  }
  /** sizes and parts are only style, see extras.css */
  private look() {
    const r = document.documentElement.style, S = settings, c = document.body.classList; r.setProperty('--hud', String(S.hudSize)); r.setProperty('--see', String(S.hudSee)); r.setProperty('--text', String(S.text)); r.setProperty('--sub', String(S.subSize)); r.setProperty('--box', String(S.subBack));
    c.toggle('contrast', S.contrast); c.toggle('shapes', S.shapes); c.toggle('nameless', !S.subNames); for (const p of ['pGoal', 'pLife', 'pBoss', 'pCross', 'pTips'] as const) c.toggle('no-' + p, !S[p]);
  }
  /** passes tips, lessons and subtitles on to a screen reader, each text once */
  private read(hud: HTMLElement) {
    let last = ''; const say = (e: Element) => { if (!settings.reader) return; const s = [...e.querySelectorAll('p,b,span')].filter(x => !x.closest('.keys,.way') && !x.querySelector('p,b,span')).map(x => x.textContent!.trim()).filter(Boolean).join(': ') || e.textContent!.trim(); if (!s || s === last) return; last = s; this.voice.textContent = s; };
    for (const id of ['guide', 'hint', 'say', 'name']) { const e = hud.querySelector('#' + id); if (e) new MutationObserver(() => say(e)).observe(e, { childList: true, characterData: true, subtree: true }); }
  }
  /** he wants to aim by tilting, but this device does not allow it */ get tiltless() { return this.tilt.denied; }
  /** something hit hard: k from 0 to 1 */ felt = (k: number) => rumble(k, this.inp.device);
  /** before he looks around: what the phone was tilted */ aim(shooting: boolean) { this.tilt.take(this.inp, shooting); }
  frame(dt: number, ear: { x: number; y: number; z: number }, yaw: number) { this.arrows.frame(dt, ear, yaw); this.meter.frame(dt); }
}
