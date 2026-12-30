// the first minute as somebody plays it on a phone: fingers on the real stick and buttons, the player's own camera, meadow, hill, rocks, beach, lake
// TOUCH=1 ALL=1 SUIT=0|1 SCRIPT=./film-route.js node tests/film.mjs outdir phone 844 390 30
(() => {
  let seed = 11; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const g = G, me = g.me, suit = !!window.SUIT, el = id => document.getElementById(id), W = innerWidth, H = innerHeight; window.LOG = g.film(); g.prog.doom = 1; g.nine.state = g.tow.state = 'gone'; g.nine.t = g.tow.t = -1e6; g.intro.on = false;
  if (suit) g.clothe(); else { localStorage.removeItem('dn-save'); g.prog.suit = me.suit = false; g.story.begin(); document.body.classList.add('human'); }
  const PE = (e, type, x, y, id) => e.dispatchEvent(new PointerEvent(type, { bubbles: true, cancelable: true, pointerId: id, pointerType: 'touch', clientX: x, clientY: y })), mid = id => { const r = el(id).getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; };
  // left thumb: the stick. right thumb: a button or looking around
  const Z = el('zone'), sx = W * .16, sy = H * .66; let on = false, kx = 0, ky = 0; const stick = (x, y) => { if (!x && !y) { if (on) PE(Z, 'pointerup', sx + kx * 52, sy - ky * 52, 1); on = false; kx = ky = 0; return; } if (!on) { PE(Z, 'pointerdown', sx, sy, 1); on = true; } kx += (x - kx) * .35; ky += (y - ky) * .35; PE(Z, 'pointermove', sx + kx * 52, sy - ky * 52, 1); };
  const down = id => { const [x, y] = mid(id); own = true; PE(el(id), 'pointerdown', x, y, 9); own = false; }, up = (id, dx = 0, dy = 0) => { const [x, y] = mid(id); PE(el(id), 'pointerup', x + dx, y + dy, 9); }, move = (id, dx, dy) => { const [x, y] = mid(id); PE(el(id), 'pointermove', x + dx, y + dy, 9); };
  // drawing a film takes much longer than playing: clocks and timers of the buttons run in film time
  let NOW = 0; const real = performance.now.bind(performance), t0 = real(), later = []; performance.now = () => t0 + NOW * 1000; let tid = 1e6; const sT = window.setTimeout.bind(window), cT = window.clearTimeout.bind(window); let own = false; window.setTimeout = (f, ms, ...a) => { if (!own) return sT(f, ms, ...a); later.push({ id: ++tid, t: NOW + ms / 1000, f }); return tid; }; window.clearTimeout = id => { const i = later.findIndex(q => q.id === id); if (i >= 0) later.splice(i, 1); else cT(id); };
  const Q = []; /* what still has to happen: [time, function] */ const at = (t, f) => Q.push([t, f]);
  const tap = (t, id, hold = .11) => { at(t, () => down(id)); at(t + hold, () => up(id)); }, swipe = (t, id, dx, dy) => { at(t, () => down(id)); for (let k = 1; k <= 3; k++) at(t + .04 + k * .02, () => move(id, dx * k / 3, dy * k / 3)); at(t + .16, () => up(id, dx, dy)); };
  /** the right thumb turns the view: a radians to the right, b down, over n seconds */
  let drag = null; const look = (t, a, b = 0, n = .5) => at(t, () => { drag = { t: 0, n, a: a / .0052, b: b / .0052, x: W * .62, y: H * .45, u: 0 }; PE(Z, 'pointerdown', drag.x, drag.y, 5); });
  const J = 'tJump', C = 'tCrouch', K = 'tKick', jump = (t, hold) => tap(t, J, hold);
  // where he runs to, how hard the thumb pushes, and until when
  let way = [], run = []; const P = (x, z) => way.push([x, z]), pace = (t, v) => run.push([t, v]);
  P(-240, -166); P(-226, -146); P(-208, -126); P(-188, -110); P(-164, -99); P(-150, -107); P(-164, -119); P(-188, -122); P(-206, -116); P(-188, -104); P(-164, -99); P(-150, -107); P(-164, -119); P(-190, -119); const sea = [[-158, -128], [-146, -142], [-128, -160], [-100, -178], [-70, -190]]; let wet = false;
  pace(0, 0); pace(.8, 1); pace(13.2, 0); pace(15.6, 1); pace(17.0, .5); pace(20.4, .3); pace(22.2, 1); pace(1e9, 1);
  jump(2.4, .09); jump(4.0, .5); jump(5.6, .3); jump(6.6, .3); tap(8.0, C); tap(9.6, K, .1); jump(11.0, .35); tap(11.45, K, .1); tap(14.0, K, .1); tap(14.42, K, .1); tap(14.86, K, .1); tap(17.0, C); tap(20.3, C); swipe(23.4, C, 0, -44); jump(24.9, .3); swipe(26.3, J, 0, -44); swipe(28.2, J, 0, -44);
  look(7.2, .35, .02); look(12.6, -.5, .05, .6); look(16.2, .6, -.03, .7); look(25.6, .3, 0, .5);
  Q.sort((a, b) => a[0] - b[0]);
  let i = 0, wp = 0; window.LEN = 40;
  const S = { x: -263, z: -175 }; me.dead = 0; me.hp = 100; me.stand('stand'); me.teleport(S.x, g.surface(S.x, S.z) + .1, S.z); me.yaw = -1.87; g.cam(-1.87, -.06); g.hero.body.reset(me); g.settle();
  const wrap = a => Math.atan2(Math.sin(a), Math.cos(a)); window.TRACE = [];
  window.F = t => {
    NOW = t; for (let k = later.length; k--;) if (later[k].t <= t) later.splice(k, 1)[0].f();
    me.hp = 100; me.shield = 1; if (t > 28 && way !== sea) { way = sea; wp = 0; } if (way === sea && !wet && me.grounded && me.p.y < .35) { /* with a jump and a dive into the lake, then down */ wet = true; Q.length = i; jump(t, .3); swipe(t + .34, J, 44, 0); at(t + 1.9, () => down(C)); at(t + 3.2, () => up(C)); tap(t + 4.2, J, .4); Q.sort((a, b) => a[0] - b[0]); }
    while (i < Q.length && t >= Q[i][0] - 1e-6) Q[i++][1]();
    if (drag) { const d = drag, u = Math.min(1, (d.t += 1 / 60) / d.n), s = u * u * (3 - 2 * u); PE(Z, 'pointermove', d.x + d.a * s, d.y + d.b * s, 5); if (u >= 1) { PE(Z, 'pointerup', d.x + d.a, d.y + d.b, 5); drag = null; } }
    let v = 0; for (const [a, b] of run) if (t >= a) v = b; const p = way[Math.min(wp, way.length - 1)], dx = p[0] - me.p.x, dz = p[1] - me.p.z; if (Math.hypot(dx, dz) < 4 && wp < way.length - 1) wp++;
    // a half turn at full speed: the thumb flips the stick for a second
    const e = g.camera.matrixWorld.elements, cy = Math.atan2(e[8], e[10]); let a = wrap(Math.atan2(-dx, -dz) - cy); if (t > 12.1 && t < 13.2) a = wrap(a + Math.PI); a = Math.abs(a) > 2.4 ? a : Math.max(-1.2, Math.min(1.2, a)); stick(v * Math.sin(-a), v * Math.cos(a));
    if (Math.round(t * 60) % 6 === 0) TRACE.push([+t.toFixed(2), +me.p.x.toFixed(1), +me.p.y.toFixed(1), +me.p.z.toFixed(1), +me.speed.toFixed(1), me.state, wp, g.hero.says?.() ?? '']);
  };
})();
