import { settings, keysOf, ACTIONS, type Action } from './options';
export type Device = 'keys' | 'pad' | 'touch';
/** Collects keyboard, mouse, controller and touch into one set of actions. `once` holds presses until the simulation has used them. */
export class Input {
  once = new Set<Action>(); held = new Set<Action>(); mx = 0; my = 0; lookX = 0; lookY = 0; device: Device; private down = new Set<string>(); private pad: boolean[] = []; private bHold = 0; private bLong = false; touchHeld = new Set<Action>(); stick = { x: 0, y: 0 }; onMenu = () => {}; capture: ((code: string) => void) | null = null; active = false; padHeld = new Set<Action>();
  /** pressed once and still on, for everything that is set to tap */ private latch = new Set<Action>(); /** seconds in which he still has to stand up, because the button was let go during a slide */ private owes = 0; private was = new Set<Action>(); /** he crouches on the ground right now */ low = () => false;
  constructor(public canvas: HTMLElement, touch: boolean) {
    this.device = touch ? 'touch' : 'keys';
    const press = (code: string) => { this.down.add(code); for (const a of ACTIONS) if (keysOf(a).includes(code)) this.once.add(a); };
    addEventListener('keydown', e => { if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c(e.code); return; } if (e.code === 'Escape') { if (!document.pointerLockElement) this.onMenu(); return; } if (!this.active) return; if (!e.repeat) press(e.code); this.device = 'keys'; if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault(); });
    addEventListener('keyup', e => this.down.delete(e.code)); addEventListener('blur', () => { this.down.clear(); });
    canvas.addEventListener('mousedown', e => { if (!this.active || this.device === 'touch') return; this.device = 'keys'; if (!document.pointerLockElement) { try { (canvas.requestPointerLock() as any)?.catch?.(() => {}); } catch { /* drag still works */ } } press('Mouse' + e.button); });
    addEventListener('mousedown', e => { if (this.capture) { e.preventDefault(); const c = this.capture; this.capture = null; c('Mouse' + e.button); } }, true);
    addEventListener('mouseup', e => this.down.delete('Mouse' + e.button)); canvas.addEventListener('contextmenu', e => e.preventDefault());
    addEventListener('mousemove', e => { if (this.active && (document.pointerLockElement || e.buttons) && this.device !== 'touch') { this.lookX += e.movementX * .0023; this.lookY += e.movementY * .0023; } });
    document.addEventListener('pointerlockchange', () => { if (!document.pointerLockElement && this.active && this.device === 'keys') this.onMenu(); });
  }
  poll(dt: number, fp: boolean, air: boolean) {
    this.held.clear(); for (const a of ACTIONS) if (keysOf(a).some(k => this.down.has(k))) this.held.add(a); for (const a of this.touchHeld) this.held.add(a);
    let full = false, x = (this.held.has('right') ? 1 : 0) - (this.held.has('left') ? 1 : 0), y = (this.held.has('forward') ? 1 : 0) - (this.held.has('backward') ? 1 : 0); const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    if (this.stick.x || this.stick.y) { x = this.stick.x; y = this.stick.y; if (Math.hypot(x, y) > .93) full = true; }
    const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p && p.connected) : null;
    if (g) {
      const dz = (v: number, w: number) => { const m = Math.hypot(v, w); return m <= settings.deadIn ? 0 : v / m * Math.min(1, (m - settings.deadIn) / Math.max(.05, 1 - settings.deadIn - settings.deadOut)); }, sx = dz(g.axes[0], g.axes[1]), sy = dz(g.axes[1], g.axes[0]), rx = dz(g.axes[2], g.axes[3]), ry = dz(g.axes[3], g.axes[2]); if (sx || sy) { x = sx; y = -sy; this.device = 'pad'; }
      const c = (v: number) => Math.sign(v) * Math.abs(v) ** settings.curve; this.lookX += c(rx) * dt * 3.6; this.lookY += c(ry) * dt * 2.3;
      const b = g.buttons.map(q => q.pressed || q.value > .4), edge = (i: number) => b[i] && !this.pad[i], lb = b[4]; if (b.some(q => q)) this.device = 'pad'; const o = (a: Action) => this.once.add(a), h = (a: Action) => this.held.add(a);
      if (b[7]) { h('fire'); } if (b[6]) h(fp && lb ? 'guard' : 'zoom'); if (edge(11)) o('view'); if (edge(10)) this.padHeld.has('sprint') ? this.padHeld.delete('sprint') : this.padHeld.add('sprint'); if (Math.hypot(sx, sy) < .3) this.padHeld.delete('sprint'); if (this.padHeld.has('sprint')) full = true; if (edge(9)) this.onMenu();
      if (lb) { if (fp) { if (edge(0)) o('blast'); if (edge(1)) o('bounce'); if (b[2]) h('charge'); if (edge(3)) o('fan'); } else { if (edge(0)) o('flip'); if (edge(1)) o('prone'); if (edge(2)) o('dive'); if (edge(3)) o('roll'); } }
      else { if (edge(0)) o('jump'); if (b[0]) h('jump'); if (edge(2)) o('kick'); if (edge(3)) o(fp ? 'fan' : air ? 'dive' : 'flip'); if (edge(5)) o(fp ? 'blast' : 'roll'); if (edge(1)) { o('crouch'); this.bHold = 0; this.bLong = false; } if (b[1]) { h('crouch'); this.bHold += dt; if (this.bHold > .42 && !this.bLong && !air) { this.bLong = true; o('prone'); } } }
      this.pad = b;
    }
    this.modes(dt); if (full) this.held.add('sprint'); this.mx = x; this.my = y;
  }
  /** hold or tap: a tap switches on until the next tap; crouching is the other way round, there "hold" lets him stand up again */
  private modes(dt: number) {
    for (const [a, m] of [['zoom', settings.holdZoom], ['guard', settings.holdGuard], ['sprint', settings.holdSprint]] as const) { const now = this.held.has(a), old = this.was.has(a); now ? this.was.add(a) : this.was.delete(a); if (m === 'hold') { this.latch.delete(a); continue; } if (now && !old) this.latch.has(a) ? this.latch.delete(a) : this.latch.add(a); this.latch.has(a) ? this.held.add(a) : this.held.delete(a); }
    { const now = this.held.has('crouch'), old = this.was.has('crouch'); now ? this.was.add('crouch') : this.was.delete('crouch'); if (settings.holdCrouch === 'hold') { if (now) this.owes = 0; else if (old) this.owes = 1.2; if (this.owes > 0) { this.owes -= dt; if (this.low()) { this.owes = 0; this.once.add('crouch'); } } } }
  }
  /** how fast he looks around, across and up, for each way of seeing */
  speed(fp: boolean, zoom: number) { const S = settings, k = (a: number, b: number) => a + (b - a) * zoom; this.lookX *= fp ? k(S.fpSens, S.zoomSens) : S.sens; this.lookY *= fp ? k(S.fpUp, S.zoomUp) : S.sensUp; }
  /** what is pressed on the controller at this moment was meant for the menu */ sync() { const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p?.connected) : null; if (g) this.pad = g.buttons.map(q => q.pressed || q.value > .4); this.latch.clear(); this.was.clear(); }
  take(a: Action) { const h = this.once.has(a); this.once.delete(a); return h; }
}
/** On-screen buttons. A button can react to a tap, a hold and swipes in different ways. */
export interface Btn { el: HTMLElement; down?: Action; /** an action that starts with the touch and lasts as long as the finger stays, if there is one at this moment; otherwise tap and long press count */ now?: () => Action | undefined; hold?: Action; tap?: Action; long?: Action; up?: Action; dn?: Action; left?: Action; right?: Action; look?: boolean }
export function touchControls(inp: Input, zone: HTMLElement, knob: HTMLElement, base: HTMLElement, get: () => Btn[], look = .0052) {
  let mid = -1, lid = -1, ox = 0, oy = 0, lx = 0, ly = 0; const R = 52;
  zone.addEventListener('pointerdown', e => { if (e.pointerType === 'mouse') return; inp.device = 'touch'; e.preventDefault(); if ((settings.mirror ? innerWidth - e.clientX : e.clientX) < innerWidth * .42 && mid < 0) { mid = e.pointerId; ox = e.clientX; oy = e.clientY; base.style.transform = `translate(${ox}px,${oy}px)`; base.classList.add('on'); knob.style.transform = ''; } else if (lid < 0) { lid = e.pointerId; lx = e.clientX; ly = e.clientY; } try { zone.setPointerCapture(e.pointerId); } catch { /* synthetic */ } });
  zone.addEventListener('pointermove', e => { if (e.pointerId === mid) { let x = e.clientX - ox, y = e.clientY - oy; const l = Math.hypot(x, y); if (l > R) { x *= R / l; y *= R / l; } knob.style.transform = `translate(${x}px,${y}px)`; const k = l < 7 ? 0 : 1; inp.stick.x = x / R * k; inp.stick.y = -y / R * k; } else if (e.pointerId === lid) { inp.lookX += (e.clientX - lx) * look; inp.lookY += (e.clientY - ly) * look; lx = e.clientX; ly = e.clientY; } });
  const end = (e: PointerEvent) => { if (e.pointerId === mid) { mid = -1; inp.stick.x = inp.stick.y = 0; base.classList.remove('on'); } else if (e.pointerId === lid) lid = -1; }; zone.addEventListener('pointerup', end); zone.addEventListener('pointercancel', end);
  for (const b of get()) {
    let id = -1, x0 = 0, y0 = 0, px = 0, py = 0, t0 = 0, ts = 0, used = false, late = false, timer = 0, quick: Action | undefined;
    b.el.addEventListener('pointerdown', e => { if (id >= 0) return; e.preventDefault(); e.stopPropagation(); inp.device = 'touch'; id = e.pointerId; px = x0 = e.clientX; py = y0 = e.clientY; t0 = performance.now(); ts = e.timeStamp; late = used = false; b.el.classList.add('on'); try { b.el.setPointerCapture(id); } catch { /* synthetic */ } if (b.down) { inp.once.add(b.down); inp.touchHeld.add(b.down); } const n = b.now?.(); if (n) { quick = n; inp.once.add(n); inp.touchHeld.add(n); } else if (b.hold || b.long) timer = window.setTimeout(() => { if (used) return; late = used = true; if (b.hold) inp.touchHeld.add(b.hold); if (b.long) inp.once.add(b.long); b.el.classList.add('held'); }, b.hold ? 170 : 330); });
    b.el.addEventListener('pointermove', e => { if (e.pointerId !== id) return; if (b.look) { inp.lookX += (e.clientX - px) * look; inp.lookY += (e.clientY - py) * look; } px = e.clientX; py = e.clientY; if (used) return; const dx = px - x0, dy = py - y0, a = Math.abs(dx) > Math.abs(dy) ? dx > 0 ? b.right : b.left : dy < 0 ? b.up : b.dn; if (Math.hypot(dx, dy) > 26 && a && performance.now() - t0 < 600) { used = true; clearTimeout(timer); if (quick) { inp.touchHeld.delete(quick); inp.once.delete(quick); } inp.once.add(a); if (b.down) inp.once.delete(b.down); } });
    // a slow frame can fire the timer late, so a short press still counts as a tap
    const up = (e: PointerEvent) => { if (e.pointerId !== id) return; id = -1; clearTimeout(timer); if (quick) { inp.touchHeld.delete(quick); quick = undefined; } else if ((!used || late && e.timeStamp - ts < (b.hold ? 170 : 330)) && b.tap) inp.once.add(b.tap); if (b.down) inp.touchHeld.delete(b.down); if (b.hold) inp.touchHeld.delete(b.hold); b.el.classList.remove('on', 'held'); }; b.el.addEventListener('pointerup', up); b.el.addEventListener('pointercancel', up);
  }
}
