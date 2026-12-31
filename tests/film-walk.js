// two minutes with the music of the islands: a walk from the start to the lake. First only nature, then the piece for lakes and meadows begins
// SCRIPT=./film-walk.js node tests/film.mjs outdir lite 640 360 12 ; then tests/mix.mjs outdir/log.json 120 walk.wav
(() => {
  let seed = 5; Math.random = () => { seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const g = G, me = g.me; g.clothe(); window.LOG = g.film(); g.nine.state = g.tow.state = 'gone'; g.nine.t = g.tow.t = -1e6; g.intro.on = false; const WAY = [[-215, -120], [-160, -78], [-110, -66], [-60, -74], [-16, -70], [24, -66], [62, -55], [98, -47]]; let at = 0, yaw = 0, half = -1, still = 0, lx = 0, lz = 0;
  me.teleport(-263, g.surface(-263, -175) + .1, -175); yaw = -2.4; g.cam(yaw, .02); g.run(.5); window.LEN = 120;
  window.F = t => {
    const p = me.p, w = WAY[at], dx = w[0] - p.x, dz = w[1] - p.z; if (Math.hypot(dx, dz) < 9 && at < WAY.length - 1) at++; const end = at === WAY.length - 1 && Math.hypot(dx, dz) < 9; const want = Math.atan2(-dx, -dz) + (end ? 1.3 : Math.sin(t * .11) * .10); yaw += Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw)) * .012; g.cam(yaw + Math.sin(t * .13) * .12, -.01 + Math.sin(t * .09) * .05);
    g.inp.stick.y = end ? 0 : .47 + .06 * Math.sin(t * .2); g.inp.stick.x = 0; if (!end && t - still > 1) { if (Math.hypot(p.x - lx, p.z - lz) < 1.2) g.inp.once.add('jump'); still = t; lx = p.x; lz = p.z; }
    const h = Math.floor(t * 2); if (h > half) { half = h; LOG.push([t, 'score', [.5, { x: p.x, y: p.y, z: p.z, under: false, night: 0, foe: 1e9 }, false], true, false]); }
  };
})();
