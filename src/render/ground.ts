import * as THREE from 'three/webgpu';
import { dFdx, dFdy, log2, time, property, positionGeometry, ivec2, int, sqrt, Fn, vec2, vec3, vec4, float, attribute, positionWorld, normalWorldGeometry, cameraViewMatrix, cameraPosition, texture, mix, smoothstep, abs, pow, max, clamp, fract, floor, sin, step, positionLocal, uniform, length, normalize, varying, min, dot, atan } from './tsl';
import { height, tile, TILE, TC, X0, Z0, WORLD, SEA, waterAt, landAt, grassAt, snowAt, noise, smooth, scar } from '../sim/terrain';
import { ARENA, YARD } from '../sim/terrain';
import { swell, waterMaterial } from './water';
import * as TSL from 'three/tsl'; const TS = TSL as any;
import { blocks, TEMPLE } from '../sim/level';
import { RANGE, Trample, tracks } from './trample'; import { net, wet as under, shine } from './deep';
import { CAST } from './shadows'; import { pieces } from './pieces'; import { sunDir, shine as sunlight } from './sun';

export type Tex = Record<string, THREE.Texture>;
import type { Relief } from './relief';
const toView = (n: any) => cameraViewMatrix.mul(vec4(n, 0)).xyz.normalize();

/** rock projected from three sides, so steep cliffs are never stretched. Returns colour and a bent world normal. */
function rock(t: Tex, detail: number, scale: number, n: any) {
  const p = positionWorld.mul(scale), w0 = pow(abs(n), vec3(5)), w = w0.div(w0.x.add(w0.y).add(w0.z)).toVar();
  const cx = texture(t.rock_c, p.zy), cy = texture(t.rock_c, p.xz), cz = texture(t.rock_c, p.xy);
  const c = cx.rgb.mul(w.x).add(cy.rgb.mul(w.y)).add(cz.rgb.mul(w.z)).toVar();
  const nx = texture(t.rock_n, p.zy).xyz.mul(2).sub(1), ny = texture(t.rock_n, p.xz).xyz.mul(2).sub(1), nz = texture(t.rock_n, p.xy).xyz.mul(2).sub(1);
  const b = vec3(0, nx.y, nx.x).mul(w.x).add(vec3(ny.x, 0, ny.y.negate()).mul(w.y)).add(vec3(nz.x, nz.y, 0).mul(w.z)).toVar();
  if (detail) { const q = positionWorld.mul(scale * .21), big = texture(t.rock_c, q.zy).g.mul(w.x).add(texture(t.rock_c, q.xz).g.mul(w.y)).add(texture(t.rock_c, q.xy).g.mul(w.z)); c.mulAssign(big.mul(1.7).add(.42)); }
  return { c, b };
}

/** Cliffs for every distance. The photo is laid on in a size that fits the distance (every step four times larger) and two sizes melt into each other:
 *  nowhere does a tile repeat so often that it looks like a wall of bricks, and far mountains still have grain. */
function cliff(t: Tex, n: any, away: any) {
  const l = max(log2(away.div(13)).mul(.5), 0).toVar(), f = smoothstep(.25, .95, fract(l)), s0 = pow(float(4), floor(l).negate()).mul(.17).toVar(), w0 = pow(abs(n), vec3(5)), w = w0.div(w0.x.add(w0.y).add(w0.z)).toVar(), P = positionWorld, X = dFdx(P).toVar(), Y = dFdy(P).toVar();
  const size = (s: any) => { const p = P.mul(s), a = X.mul(s), b = Y.mul(s), see = (x: THREE.Texture) => [texture(x, p.zy).grad(a.zy, b.zy), texture(x, p.xz).grad(a.xz, b.xz), texture(x, p.xy).grad(a.xy, b.xy)], [cx, cy, cz] = see(t.rock_c), [nx, ny, nz] = see(t.rock_n).map(q => q.xyz.mul(2).sub(1));
    return { c: cx.rgb.mul(w.x).add(cy.rgb.mul(w.y)).add(cz.rgb.mul(w.z)), b: vec3(0, nx.y, nx.x).mul(w.x).add(vec3(ny.x, 0, ny.y.negate()).mul(w.y)).add(vec3(nz.x, nz.y, 0).mul(w.z)) }; }, A = size(s0), B = size(s0.mul(.25));
  return { c: mix(A.c, B.c, f).toVar(), b: mix(A.b, B.b, f).toVar() };
}
/** only how bright the rock is, for large patches */
function stone(t: Tex, scale: number, n: any) { const p = positionWorld.mul(scale), w0 = pow(abs(n), vec3(5)), w = w0.div(w0.x.add(w0.y).add(w0.z)); return texture(t.rock_c, p.zy).g.mul(w.x).add(texture(t.rock_c, p.xz).g.mul(w.y)).add(texture(t.rock_c, p.xy).g.mul(w.z)); }

/** shape and colours of the land, read from the pictures of its squares */ interface Skin { position: any; normal: any; mask: any; land: any; /** x: 1 = the slope comes from the picture of the whole map, y: 1 = grass and snow still have to look at the slope */ far: any }
/** yard: also paints the concrete floor of the factory; only squares that touch it use this version */
/** Loose stones that really stand out: every pixel follows its line of sight a little way into the ground until it meets a stone. Only close to the camera, farther away nobody could see it */
const dig = (t: Tex, flat: any, away: any) => { const v = cameraPosition.sub(positionWorld).normalize(), N = 12, deep = float(.075).mul(smoothstep(15, 6, away)), go = v.xz.div(max(v.y, .22)).mul(deep).div(N).toVar(), lod = log2(away.mul(.46).add(1)), h = (p: any) => texture(t.pebble_c, p.mul(.36)).level(lod).g.mul(1.9).min(1), p = vec2(flat).toVar(), k = float(1).toVar(), was = float(1).toVar(), now = float(h(p)).toVar(); TS.If(away.lessThan(15), () => { TS.Loop(N, () => { TS.If(now.greaterThanEqual(k), () => { TS.Break(); }); p.subAssign(go); k.subAssign(1 / N); was.assign(now); now.assign(h(p)); }); /* between the last two steps */ const a = now.sub(k), b = k.add(1 / N).sub(was), f = clamp(a.div(max(a.add(b), .001)), 0, 1); p.addAssign(go.mul(f)); }); return p; };
function groundMaterial(t: Tex, detail: number, depth: boolean, trample: Trample | null, skin: Skin, relief: Relief, yard = false) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 });
  const land = skin.land;        // x sand, y rust or ash, z forest floor, w under water
  const n0 = normalize(skin.normal); m.positionNode = skin.position;
  const bentN = property('vec3', 'groundN'), rough = property('float', 'groundR'), hot = property('vec3', 'groundH');     // filled by the colour pass below
  const parts = Fn(() => {
    const away = length(positionWorld.sub(cameraPosition)), xz = depth ? dig(t, positionWorld.xz, away) : positionWorld.xz, spot = relief.uv(xz), map = texture(relief.a, spot).toVar(), plan = texture(relief.b, spot).toVar(), n = normalize(mix(n0, relief.normal(map), skin.far.x)).toVar(), wide = smoothstep(120, 700, away).toVar();
    const r = cliff(t, n, away), huge = stone(t, .0031, n); if (detail) r.c.mulAssign(mix(stone(t, .0357, n).mul(1.7).add(.42), float(1), smoothstep(35, 300, away))); r.c.mulAssign(mix(float(1), huge.mul(2.6).add(.12), smoothstep(60, 600, away))); r.b.mulAssign(wide.mul(.5).add(1));
    const wob = mix(texture(t.rock_c, xz.mul(.043)).g.sub(.35), texture(t.rock_c, xz.mul(.0031)).g.add(texture(t.rock_c, positionWorld.zy.mul(.006)).g).mul(1.15).sub(.80), wide).toVar(), wob2 = texture(t.grass_c, xz.mul(.011)).g;
    // far squares know what could grow there, the picture of the map says how steep it really is
    const steepY = n.y.add(wob.mul(.10)).toVar(); const mask = skin.mask.mul(vec4(mix(float(1), smoothstep(.72, .90, steepY), skin.far.y), mix(float(1), smoothstep(.36, .60, steepY.add(plan.w.mul(.30))), skin.far.y), 1, 1)).toVar();      // x grass, y snow, z near water, w shade in hollows
    const tuft = texture(t.grass_c, xz.mul(.083)).g.sub(.30).mul(.95).add(texture(t.pebble_c, xz.mul(.029)).g.sub(.42).mul(.75)).toVar(), turf = mask.x.add(wob.mul(mix(.7, .26, smoothstep(40, 220, away)))).add(tuft.mul(smoothstep(1.02, .55, mask.x)));
    const g = clamp(smoothstep(.22, .66, turf), 0, 1), dry = clamp(smoothstep(1.05, .45, turf), 0, 1).mul(g), s = clamp(smoothstep(.35, .62, mask.y.add(wob.mul(.55))), 0, 1), wet = clamp(mask.z, 0, 1);
    const gc = texture(t.grass_c, xz.mul(.31)).rgb.mul(texture(t.grass_c, xz.mul(.047)).g.mul(2.2).add(.45)).mul(mix(vec3(1.02, 1.16, .62), vec3(1.42, 1.22, .55), smoothstep(.2, .5, wob2))).mul(1.15).toVar();
    gc.mulAssign(mix(vec3(1), vec3(1.42, 1.06, .78), dry.mul(.8))); gc.mulAssign(mix(vec3(.74, .84, .82), vec3(1.14, 1.06, 1), smoothstep(.22, .48, texture(t.grass_c, xz.mul(.0217).add(.37)).g)));
    /* close by, between the blades, it is dull and dark like moss in the shade */ gc.mulAssign(mix(vec3(.74, .66, .86), vec3(1), smoothstep(8, 34, away)));
    /* the meadow beyond the real grass: lush and dry places lie where the grass has them too, seen flat it shows its pale tips, seen from above its dark roots, and flowers stand in wide carpets */
    { const lush = TS.mx_noise_float(xz.mul(.019).add(7)).toVar(), flat = smoothstep(.02, .55, cameraPosition.y.sub(positionWorld.y).div(away.add(1))), past = smoothstep(18, 46, away); gc.mulAssign(mix(vec3(1), mix(mix(vec3(1.62, 1.30, 1.28), vec3(1.02, 1.14, 1.20), smoothstep(-.18, .34, lush)), vec3(1.18, 1.10, 1.16), flat.mul(.55)), past.mul(.9)));
      if (detail) TS.If(away.greaterThan(20).and(away.lessThan(520)), () => { const carpet = smoothstep(.10, .42, TS.mx_noise_float(xz.mul(.0135).add(43)).add(wob.mul(.25))), dots = smoothstep(.24, .36, texture(t.pebble_c, xz.mul(.61)).level(log2(away.mul(.016).add(1))).g.add(texture(t.grass_c, xz.mul(.19)).g.mul(.35))), hue = TS.mx_noise_float(xz.mul(.0082).add(11)); /* tufts and gaps, so that the land does not look mown where the blades end */ const tufts = texture(t.grass_c, xz.mul(.083)).level(log2(away.mul(.03).add(1))).g.add(texture(t.rock_c, xz.mul(.29)).level(log2(away.mul(.05).add(1))).g.mul(.5)); gc.mulAssign(mix(float(1), smoothstep(.14, .36, tufts).mul(.80).add(.62), past.mul(smoothstep(420, 120, away)))); gc.assign(mix(gc, mix(mix(vec3(.62, .60, .54), vec3(.30, .17, .50), smoothstep(-.02, .10, hue)), vec3(.62, .40, .07), smoothstep(-.05, -.20, hue)), carpet.mul(.8).add(.2).mul(dots).mul(past).mul(smoothstep(520, 260, away)).mul(.62).mul(land.z.oneMinus()))); }); }
    gc.assign(mix(gc, mix(gc.mul(vec3(.62, .60, .55)), vec3(.050, .085, .040).mul(wob.add(1)), wide), land.z.mul(.85)));
    const pc = texture(t.pebble_c, xz.mul(.34)).rgb.mul(mix(vec3(1.15), vec3(.52, .58, .6), land.w));
    // steep stone lies in layers of different hardness and colour, water washes dust and gravel into the channels
    const wall = smoothstep(.93, .60, n.y).toVar(), bed1 = texture(t.rock_c, vec2(positionWorld.y.mul(.0088).add(wob.mul(.22)).add(xz.x.mul(.0011)), xz.x.sub(xz.y).mul(.0010))).g, bed2 = texture(t.rock_c, vec2(positionWorld.y.mul(.0290).add(.37), xz.x.add(xz.y).mul(.0011))).g;
    r.c.mulAssign(mix(vec3(1), mix(vec3(1.22, 1.02, .82), vec3(.84, .95, 1.10), smoothstep(.22, .46, bed2)).mul(bed1.mul(1.9).add(.36)), wall.mul(mix(float(.40), float(.72), wide))));
    const wash = smoothstep(.08, .30, plan.w).mul(smoothstep(.50, .78, n.y)).mul(wide).toVar(); r.c.assign(mix(r.c, vec3(.30, .275, .24).mul(wob.mul(.7).add(1)), wash.mul(.75)));
    const c = r.c.mul(1.28).toVar(), earth = smoothstep(.80, .93, n.y.add(wob.mul(.12))), dirt = mix(texture(t.pebble_c, xz.mul(.36)).rgb, texture(t.pebble_c, vec2(xz.y, xz.x.negate()).mul(.127).add(.3)).rgb, smoothstep(30, 110, away).mul(.65).add(.15)).mul(vec3(.92, .84, .72)).mul(texture(t.grass_c, xz.mul(.09)).g.mul(1.4).add(.55)).mul(vec3(1.08, .96, .76)).toVar(); 
    // rust plains, black ash with its glow, and the dark floor of the forest
    const rs = clamp(land.y, 0, 1), as = clamp(land.y.negate(), 0, 1); c.assign(mix(c, c.mul(vec3(1.55, .74, .42)), rs)); c.assign(mix(c, c.mul(mix(vec3(.24, .22, .235), vec3(.50, .20, .13), smoothstep(.30, .52, bed2.add(smoothstep(180, 620, positionWorld.y).mul(.16))).mul(wide))), as)); dirt.assign(mix(dirt, dirt.mul(vec3(1.5, .70, .40)), rs)); dirt.assign(mix(dirt, dirt.mul(vec3(.26, .24, .26)), as));
    c.assign(mix(c, dirt, earth)); const sand = smoothstep(.25, .7, land.x.add(wob.mul(.4))).mul(smoothstep(.70, .88, n.y)); c.assign(mix(c, texture(t.pebble_c, xz.mul(.9)).rgb.mul(.35).add(vec3(.42, .36, .25)).mul(land.w.mul(-.45).add(1)), sand)); c.assign(mix(c, pc, wet.mul(smoothstep(.72, .86, n.y)))); c.assign(mix(c, gc, g));
    // the bed of lakes and sea: pale sand in ripples, dark mud and green growth in large patches
    const bed = land.w.mul(smoothstep(.55, .80, n.y)).toVar(), bw = texture(t.grass_c, xz.mul(.0077)).g.add(texture(t.rock_c, xz.mul(.029)).g.mul(.7)), /* bends the ripples softly: a blurred copy of the picture, its fine grain would draw lines like on a map */ warp = texture(t.grass_c, xz.mul(.013).add(.3)).level(5.5).rg.sub(.3).mul(26), rp = xz.x.mul(.8).add(xz.y.mul(.6)).add(warp.x).add(sin(xz.y.mul(.33).add(warp.y)).mul(.55)).mul(5.2), rk = smoothstep(.55, .30, bw).mul(bed).mul(smoothstep(46, 14, away));
    { const grain = texture(t.pebble_c, xz.mul(.57)).g.mul(texture(t.pebble_c, xz.mul(.13).add(.4)).g).mul(3.2).add(.55), pale = vec3(.60, .54, .38).mul(grain).mul(sin(rp).mul(rk).mul(.16).add(1)), mud = vec3(.13, .135, .10).mul(grain), alga = texture(t.grass_c, xz.mul(.21)).rgb.mul(vec3(.9, 1.35, .45)), gr = smoothstep(.38, .52, texture(t.grass_c, xz.mul(.019).add(.7)).g.add(wob.mul(.25))); c.assign(mix(c, mix(mix(pale, mud, smoothstep(.42, .70, bw)), alga, gr.mul(.8)), bed)); }
    /* the net of light that the waves draw, seen from above; under water ./deep.ts does it */ if (detail) TS.If(bed.greaterThan(.02).and(under.lessThan(.5)).and(away.lessThan(90)), () => { c.mulAssign(net(xz).mul(bed).mul(smoothstep(90, 40, away)).mul(shine).mul(1.5).add(1)); });
    const bend = r.b.mul(float(.95).sub(max(g, earth).mul(.8))).toVar();
    if (detail) { const gn = texture(yard ? t.pebble_n : t.grass_n, xz.mul(.31)).xyz.mul(2).sub(1), pn = texture(t.pebble_n, xz.mul(.34)).xyz.mul(2).sub(1); bend.addAssign(vec3(gn.x, 0, gn.y.negate()).mul(g.mul(.6)).add(vec3(pn.x, 0, pn.y.negate())  .mul(max(wet, earth).mul(.8)))); }
    bend.assign(mix(bend, bend.mul(.45).add(vec3(.8, 0, .6).mul(TS.cos(rp).mul(-.34).mul(rk))), bed));
    const snow = vec3(.80, .86, .95).mul(wob.mul(.16).add(1)).toVar(), sb = bend.mul(.16).toVar();
    /* the wind has drawn long low ridges into the snow, blue in their lee, and single crystals flash in the sun */ const sparkle = float(0).toVar(); TS.If(s.greaterThan(.02).and(away.lessThan(260)), () => { const near = smoothstep(260, 40, away), bow = texture(t.grass_c, xz.mul(.0041)).level(4).rg.sub(.3).mul(34), a = xz.x.mul(.86).add(xz.y.mul(.51)).add(bow.x), b = xz.y.mul(.86).sub(xz.x.mul(.51)).add(bow.y), ridge = (o: any, u: any) => texture(t.rock_c, vec2(b.add(u).mul(.031), a.add(o).mul(.066))).level(away.mul(.02).min(3).add(2.2)).g.add(texture(t.grass_c, vec2(b.add(u).mul(.085), a.add(o).mul(.17))).level(away.mul(.04).min(4).add(2)).g.mul(.35)), h0 = ridge(0, 0), dx = ridge(.45, 0).sub(h0), dz = ridge(0, .9).sub(h0).mul(.5); sb.addAssign(vec3(dx.mul(.86).sub(dz.mul(.51)), 0, dx.mul(.51).add(dz.mul(.86))).mul(-2.3).mul(near)); snow.mulAssign(mix(vec3(1), mix(vec3(.88, .94, 1.0), vec3(1.04, 1.03, 1.0), smoothstep(.16, .40, h0)), near)); if (detail) { const q = floor(xz.mul(46)), r = fract(sin(dot(q, vec2(12.9898, 78.233))).mul(43758.5453)), v = cameraPosition.sub(positionWorld).normalize(), w = fract(r.mul(7.31).add(v.x.mul(5.3)).add(v.y.mul(3.1)).add(v.z.mul(4.7))); sparkle.assign(smoothstep(.975, 1, w).mul(smoothstep(.55, .9, r)).mul(smoothstep(15, 3, away))); } });
    /* WebGPU allows 16 pictures in one surface. The yard needs three of its own, so it goes without footprints in snow and without the fine shape of grass: neither is found there */ if (trample && !yard) {
      const uv = xz.div(RANGE), e = 1.3 / 384, near = smoothstep(RANGE * .48, RANGE * .40, length(xz.sub(cameraPosition.xz)));
      const h = texture(trample.tex, uv), hx = texture(trample.tex, uv.add(vec2(e, 0))), hz = texture(trample.tex, uv.add(vec2(0, e))), H = (q: any) => q.g.mul(.7).sub(q.r);
      sb.addAssign(vec3(H(h).sub(H(hx)), 0, H(h).sub(H(hz))).mul(1.9).mul(near).mul(tracks)); snow.assign(mix(snow, vec3(.42, .55, .76), h.r.mul(.75).mul(near).mul(tracks.min(1.25))));
      c.assign(mix(c, c.mul(.68), h.r.mul(near).mul(g).mul(.55).mul(tracks)));
    }
    // the yard of the old factory: stained concrete slabs with joints, cracks, puddles of oil and water, broken brick towards the walls
    const yp = xz.sub(vec2(ARENA.x, ARENA.z)), yd = max(abs(yp.x), abs(yp.y)), ye = texture(t.grass_c, xz.mul(.021)).g.sub(.3).mul(14), wetY = float(0).toVar(), inY = float(0).toVar(); if (yard) {
      inY.assign(smoothstep(YARD + 1.5, YARD - 1, yd.add(ye)));
      const stain = texture(t.floor_c, xz.mul(.062)).rgb, near2 = texture(t.floor_c, xz.mul(.21).add(.37)).rgb, cr = texture(t.floor_n, xz.mul(.16)).z, big = texture(t.floor_c, xz.mul(.0171).add(.6)).g;
      const slab = xz.div(5.5), j = min(abs(fract(slab.x).sub(.5)).sub(.5).abs(), abs(fract(slab.y).sub(.5)).sub(.5).abs()), joint = smoothstep(.012, .004, j), id = fract(sin(dot(floor(slab), vec2(12.99, 78.2))).mul(4375.5));
      const f = mix(vec3(dot(mix(stain, near2, .55), vec3(.33))), mix(stain, near2, .55), .45).mul(vec3(2.05, 2.05, 2.08)).mul(smoothstep(.24, .36, cr).mul(.6).add(.45)).mul(id.mul(.30).add(.80)).mul(joint.mul(-.72).add(1)).toVar();
      const heap = smoothstep(.10, .42, positionWorld.y.sub(ARENA.y).add(texture(t.floor_c, xz.mul(.11)).g.mul(.5)).add(smoothstep(34, 50, yd).mul(.22))), db = texture(t.debris_c, xz.mul(.30)).rgb.mul(vec3(.80, .76, .72)); f.assign(mix(f, db, heap));
      wetY.assign(smoothstep(.0535, .046, big.add(near2.g.mul(.10))).mul(float(1).sub(heap))); f.mulAssign(wetY.mul(-.62).add(1)); f.mulAssign(smoothstep(49, 41, yd).mul(.38).add(.62));
      const fnv = texture(t.floor_n, xz.mul(.21).add(.37)).xyz.mul(2).sub(1), dn = texture(t.pebble_n, xz.mul(.36)).xyz.mul(2).sub(1), q = mix(fnv.xy.mul(.8), dn.xy.mul(1.1), heap).mul(float(1).sub(wetY.mul(.96)));
      c.assign(mix(c, f, inY)); bend.assign(mix(bend, vec3(q.x, 0, q.y.negate()), inY));
    }
    c.assign(mix(c, snow, s)); bend.assign(mix(bend, sb, s));
    bentN.assign(normalize(n.add(bend))); rough.assign(mix(mix(float(.86), float(.95), g), float(.62), s).sub(land.w.mul(.45)).sub(inY.mul(.06)).sub(wetY.mul(inY).mul(.62)));
    // lava: a skin of dark crust that breaks open where it flows
    const run = time.mul(.012), plates = texture(t.rock_c, xz.mul(.021).add(vec2(run, run.mul(-.7)))).g.add(texture(t.rock_c, xz.mul(.0063).sub(run.mul(.4))).g).sub(.35), veins = texture(t.rock_c, xz.mul(.083).add(vec2(run.mul(2.2), run.mul(-1.5)))).g.sub(.165), melt = smoothstep(.16, .74, map.z.mul(.56).add(plates.mul(2.9)).add(veins.mul(1.3))).toVar(); /* dark plates swim on it, red at their edges; only the open veins are bright, and never so bright that they turn white */ hot.assign(mix(mix(vec3(.38, .010, .001), vec3(.95, .085, .004), smoothstep(.15, .60, melt)), vec3(1.55, .36, .020), smoothstep(.70, 1, melt)).mul(melt).mul(smoothstep(.0, .55, map.z).mul(.8).add(.2)).mul(smoothstep(.02, .22, map.z)).add((sunlight as any).mul(sparkle).mul(s).mul(smoothstep(0, .25, (sunDir as any).y)).mul(.85)));
    // valleys see less of the sky than ridges
    return c.mul(mask.w).mul(mix(float(1), smoothstep(.20, .95, plan.z).mul(.62).add(.50), wide));
  });
  m.colorNode = parts(); m.normalNode = toView(bentN); m.roughnessNode = rough; m.emissiveNode = hot;
  return m;
}

/** The land and its water as a tree of squares: small and fine near the player, large and coarse far away.
 *  Every square lies in a few big pictures (height, slope, what grows there, depth of the water). So one flat grid, drawn once for all squares together, takes its shape from them:
 *  two or three drawing steps for the whole land instead of one for each square. */
interface Node { l: number; i: number; j: number; at: Slot | null; pools: { at: Slot; level: number }[]; low: number; high: number; /** highest ground, without water */ top: number; yard: boolean; used: number; busy: boolean; far: number }
/** where a square lies in the pictures */ interface Slot { layer: number; x: number; y: number; kind: number }
const dull = new THREE.MeshBasicNodeMaterial();
const TOP = 6, ORIGIN = [X0, Z0];
/** a list of squares that are drawn together */
interface Batch { mesh: THREE.Mesh; tile: THREE.InstancedBufferAttribute; spot: THREE.InstancedBufferAttribute; n: number }

export class Ground {
  group = new THREE.Group(); private nodes = new Map<number, Node>(); private queue: Node[] = []; private job: Generator | null = null; private frame = 0; private shown: Node[] = []; pending = 0; private fine: boolean;
  /** the pictures: height, slope and lowest ground around; grass, snow, wet, shade; sand, rust or ash, forest, under water; depth of the water */
  private high: THREE.DataArrayTexture; private mask: THREE.DataArrayTexture; private land: THREE.DataArrayTexture; private depth: THREE.DataArrayTexture; private side: number; private free: Slot[][] = [[], []];
  private flat: Batch[] = []; private water: Batch; private shade: Batch[] = []; private box = new THREE.Box3(); private view = new THREE.Frustum(); private pv = new THREE.Matrix4();
  constructor(scene: THREE.Scene, t: Tex, detail: number, trample: Trample, clock: any, relief: Relief, private cells: number, private near: number, private cast: number, more = { relief: false, reflect: false, refract: false }) {
    this.fine = detail > 0; scene.add(this.group); const e = [TC + 1, cells + 1], S = this.side = this.fine ? 2 * Math.max(e[0], e[1]) : Math.max(e[0], 2 * e[1]), many = [Math.ceil(40 * near ** 1.5 + 24), Math.ceil(170 * near ** 1.15 + 60)]; let layers = 0;
    many.forEach((n, kind) => { const w = Math.floor(S / e[kind]); for (let left = n; left > 0; layers++) for (let y = 0; y < w; y++) for (let x = 0; x < w; x++, left--) this.free[kind].push({ layer: layers, x: x * e[kind], y: y * e[kind], kind }); this.free[kind].reverse(); });
    const pic = (d: any, f: THREE.PixelFormat, k: THREE.TextureDataType, soft = false) => { const x = new THREE.DataArrayTexture(d, S, S, layers); x.format = f; x.type = k; x.minFilter = x.magFilter = soft ? THREE.LinearFilter : THREE.NearestFilter; x.generateMipmaps = false; x.needsUpdate = true; return x; }, N = S * S * layers;
    this.high = pic(new Float32Array(N * 4), THREE.RGBAFormat, THREE.FloatType); this.mask = pic(new Uint8Array(N * 4), THREE.RGBAFormat, THREE.UnsignedByteType); this.land = pic(new Uint8Array(N * 4), THREE.RGBAFormat, THREE.UnsignedByteType); this.depth = pic(new Uint16Array(N), THREE.RedFormat, THREE.HalfFloatType, true);
    // what every point reads: tile = corner x and z, size of a cell, layer; spot = place in the layer
    const tile = attribute('tile', 'vec4') as any, spot = attribute('spot', 'vec4') as any, grid = positionGeometry, at = ivec2(spot.xy.add(grid.xy)), layer = int(tile.w), read = (x: THREE.Texture) => TS.textureLoad(x, at).depth(layer), H = read(this.high).toVar();
    const place = (y: any) => vec3(tile.x.add(grid.x.mul(tile.z)), y, tile.y.add(grid.y.mul(tile.z))), skin: Skin = { position: place(H.x.sub(grid.z.mul(tile.z).mul(2.2))), normal: varying(vec3(H.y, sqrt(max(float(1).sub(H.y.mul(H.y)).sub(H.z.mul(H.z)), 0)), H.z), 'vLandN'), mask: varying(read(this.mask).mul(vec4(1, 1, 1, 1.25)), 'vLandM'), land: varying(read(this.land).mul(vec4(1, 2, 1, 1)).sub(vec4(0, 1, 0, 0)), 'vLandL'), far: varying(vec2(smoothstep(5, 18, tile.z), step(1.5, spot.w)), 'vLandF') };
    const mat = groundMaterial(t, detail, more.relief, trample, skin, relief), yard = groundMaterial(t, detail, more.relief, trample, skin, relief, true), grids = [this.grid(TC, 1, true), this.grid(cells, 1, true)]; if (!this.fine) grids.push(this.grid(TC, 2, true));
    // 0 near squares, 1 far ones, 2 near ones with half the points; the same again for squares with the yard of the factory on them
    for (const m of [mat, yard]) for (const g of grids) this.flat.push(this.batch(g, m, 700));
    for (const b of this.flat) { b.mesh.receiveShadow = true; b.mesh.renderOrder = 1; }
    // shadows come from a coarser grid that only the shadow maps see; every corner takes the lowest ground around it, so it never shades itself
    dull.positionNode = place(H.w); this.shade = (this.fine ? [this.grid(TC, 2, false), this.grid(cells, 2, false)] : [this.grid(TC, 4, false)]).map(g => this.batch(g, dull, 260)); for (const b of this.shade) { b.mesh.castShadow = true; b.mesh.layers.set(CAST); }
    // water: tile = corner and size, spot = place in the layer, layer, height; one flat square is enough, its depth stands in the picture. The open sea around the map belongs to it
    { const g = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2).translate(.5, 0, .5), cell = attribute('cell', 'float') as any, u = positionGeometry.xz, q = varying(spot.xy.add(.5).add(u.mul(cell)).div(S), 'vPoolQ'), lay = varying(spot.z, 'vPoolL'), X = tile.x.add(u.x.mul(tile.z)), Z = tile.y.add(u.y.mul(tile.w)), rise = swell(TS.vec2(X, Z), clock, spot.w), m = waterMaterial(t, clock, mix(float(80), TS.texture(this.depth, q).depth(int(max(lay, 0).add(.5))).r, step(-.5, lay)).add(varying(rise, 'vPoolH')), more); m.positionNode = vec3(X, spot.w.add(rise), Z);
      this.water = this.batch(g, m, 700, true); this.water.mesh.renderOrder = 2; }
  }
  /** a flat square of points (place in the picture, 1 = lowered edge that hides the seam to the next square) */
  private grid(c: number, step: number, skirt: boolean) {
    const n = c / step + 1, P: number[] = [], I: number[] = [], id = (a: number, b: number) => b * n + a; for (let b = 0; b < n; b++) for (let a = 0; a < n; a++) P.push(a * step, b * step, 0); for (let b = 0; b < n - 1; b++) for (let a = 0; a < n - 1; a++) I.push(id(a, b), id(a, b + 1), id(a + 1, b), id(a + 1, b), id(a, b + 1), id(a + 1, b + 1));
    if (skirt) for (let q = 0; q < 4; q++) { const edge = (k: number) => q === 0 ? id(k, 0) : q === 1 ? id(k, n - 1) : q === 2 ? id(0, k) : id(n - 1, k), v = P.length / 3; for (let k = 0; k < n; k++) { const o = edge(k) * 3; P.push(P[o], P[o + 1], 1); } for (let k = 0; k < n - 1; k++) { const o = edge(k), o2 = edge(k + 1); q === 0 || q === 3 ? I.push(o, o2, v + k, o2, v + k + 1, v + k) : I.push(o, v + k, o2, o2, v + k, v + k + 1); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(P.map((_, k) => k % 3 === 1 ? 1 : 0), 3)); g.setIndex(I); return g;
  }
  private batch(from: THREE.BufferGeometry, m: THREE.Material, most: number, pool = false): Batch {
    const g = new THREE.InstancedBufferGeometry(), tile = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute, spot = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4).setUsage(THREE.DynamicDrawUsage) as THREE.InstancedBufferAttribute;
    for (const k in from.attributes) g.setAttribute(k, from.attributes[k]); g.setIndex(from.index); g.setAttribute('tile', tile); g.setAttribute('spot', spot); if (pool) g.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(most), 1).setUsage(THREE.DynamicDrawUsage)); g.instanceCount = 0;
    const mesh = new THREE.Mesh(g, m); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.visible = false; this.group.add(mesh); return { mesh, tile, spot, n: 0 };
  }
  private node(l: number, i: number, j: number) { const k = l * 65536 + i * 256 + j; let n = this.nodes.get(k); if (!n) { const size = TILE * 2 ** l, Y = YARD + 14, x0 = ORIGIN[0] + i * size, z0 = ORIGIN[1] + j * size; this.nodes.set(k, n = { l, i, j, at: null, pools: [], low: 0, high: 0, top: 0, yard: x0 < ARENA.x + Y && x0 + size > ARENA.x - Y && z0 < ARENA.z + Y && z0 + size > ARENA.z - Y, used: 0, busy: false, far: 0 }); } return n; }
  /** a free place in the pictures; if there is none, the square that nobody needed for the longest time has to go */
  private room(kind: number): Slot | null {
    const f = this.free[kind]; if (!f.length) { let old: Node | null = null, key = 0; for (const [k, n] of this.nodes) if (n.at && n.at.kind === kind && n.used < this.frame - 1 && (!old || n.used < old.used)) { old = n; key = k; } if (old) this.drop(key, old); } return f.pop() ?? null;
  }
  private drop(key: number, n: Node) { if (n.at) this.free[n.at.kind].push(n.at); for (const p of n.pools) if (p.at.kind < 2) this.free[p.at.kind].push(p.at); this.nodes.delete(key); }
  private *make(n: Node): Generator {
    const size = TILE * 2 ** n.l, kind = n.l ? 1 : 0, c = n.l ? this.cells : TC, s = size / c, x0 = ORIGIN[0] + n.i * size, z0 = ORIGIN[1] + n.j * size, k = c + 3, h = new Float32Array(k * k), T = n.l ? null : tile(n.i, n.j); if (T) yield;
    for (let b = 0; b < k; b++) { for (let a = 0; a < k; a++) { const p = a - 1, q = b - 1; h[b * k + a] = T && p >= 0 && q >= 0 && p <= c && q <= c ? T[q * (TC + 1) + p] : height(x0 + p * s, z0 + q * s); } if ((b & 3) === 3) yield; }
    const e = c + 1, geo = new Float32Array(e * e * 4), msk = new Uint8Array(e * e * 4), lnd = new Uint8Array(e * e * 4), H = (a: number, b: number) => h[(b + 1) * k + a + 1], lev = new Float64Array(e * e), levels: number[] = [], u8 = (v: number) => Math.max(0, Math.min(255, Math.round(v * 255))); let low = 1e9, high = -1e9;
    for (let b = 0; b < e; b++) { for (let a = 0; a < e; a++) {
      const o = b * e + a, y = H(a, b), x = x0 + a * s, z = z0 + b * s, nx = H(a - 1, b) - H(a + 1, b), nz = H(a, b - 1) - H(a, b + 1), r = 1 / Math.hypot(nx, 2 * s, nz), ny = 2 * s * r, W = waterAt(x, z), L = landAt(x, z); low = Math.min(low, y); high = Math.max(high, y); geo[o * 4] = y; geo[o * 4 + 1] = nx * r; geo[o * 4 + 2] = nz * r;
      const flat = n.l > 1 ? 1 : ny + n.l * .035, round = (H(a - 1, b) + H(a + 1, b) + H(a, b - 1) + H(a, b + 1)) / 4 - y, shade = Math.min(1.18, Math.max(.6, 1 - round * .55 / s)), under = smooth(W + .7, W - .1, y);
      msk[o * 4] = u8(Math.max(grassAt(x, z, y, flat, L), n.l > 1 ? L.forest * .9 * smooth(.6, .8, flat) * (y > W + 1 ? 1 : 0) : 0)); msk[o * 4 + 1] = u8(snowAt(x, z, y, flat, L)); msk[o * 4 + 2] = u8(smooth(W + 2.2, W + .9, y)); msk[o * 4 + 3] = u8(shade / 1.25);
      lnd[o * 4] = u8(Math.max(L.sand * smooth(W + 5, W + 2.2, y), W === SEA ? smooth(W + 5, W + 2, y) : 0)); lnd[o * 4 + 1] = u8((L.rust - Math.min(1, L.ash + L.lava + scar(x, z) * .8)) * .5 + .5); lnd[o * 4 + 2] = u8(L.forest); lnd[o * 4 + 3] = u8(under); lev[o] = W; if (y < W + .5 && !levels.includes(W)) levels.push(W);
    } if ((b & 3) === 3) yield; }
    if (n.l < (this.fine ? 2 : 1)) { const st = n.l || this.fine ? 2 : 4; for (let b = 0; b < e; b += st) for (let a = 0; a < e; a += st) { let y = 1e9; for (let v = -st + 1; v < st; v++) for (let u = -st + 1; u < st; u++) { const i = a + u, j = b + v; if (i >= 0 && j >= 0 && i <= c && j <= c) y = Math.min(y, H(i, j)); } geo[(b * e + a) * 4 + 3] = y - .04; } }
    // into the pictures. Water of a second height in the same square (a lake over the sea) gets a place of its own
    const at = this.room(kind); if (!at) { n.busy = false; return; } const S = this.side, put = (to: Slot, x: THREE.DataArrayTexture, from: ArrayLike<number>, k: number) => { const D = x.image.data as any; for (let b = 0; b < e; b++) D.set((from as any).subarray(b * e * k, (b + 1) * e * k), ((to.layer * S + to.y + b) * S + to.x) * k); x.addLayerUpdate(to.layer); x.needsUpdate = true; };
    put(at, this.high, geo, 4); put(at, this.mask, msk, 4); put(at, this.land, lnd, 4);
    levels.sort((a, b) => a - b).forEach((L, i) => { const to = i ? this.room(kind) : at; if (!to) return; const d = new Uint16Array(e * e); for (let o = 0; o < e * e; o++) d[o] = THREE.DataUtils.toHalfFloat(Math.max(-60, Math.min(200, lev[o] === L ? L - geo[o * 4] : Math.min(-1, L - geo[o * 4])))); put(to, this.depth, d, 1); if (i) n.pools.push({ at: to, level: L }); else n.pools.push({ at: { ...to, kind: 2 }, level: L }); });
    n.low = low - s * 2.2; n.top = high; n.high = Math.max(high, ...levels); n.at = at;
  }
  private want(n: Node) { n.used = this.frame; if (!n.at && !n.busy) { n.busy = true; this.queue.push(n); } return !!n.at; }
  private pick(n: Node, x: number, z: number, y: number) {
    const size = TILE * 2 ** n.l, x0 = ORIGIN[0] + n.i * size, z0 = ORIGIN[1] + n.j * size, d = Math.hypot(Math.max(x0 - x, 0, x - x0 - size), Math.max(z0 - z, 0, z - z0 - size), Math.max(0, y) * .6); this.want(n);
    // mountains keep small squares for longer, the sea and plains need them less
    const rough = n.l < 2 || !n.at ? 1 : Math.min(n.l < 3 ? 1.5 : 2.1, Math.max(n.l < 3 ? 1 : .8, (n.top - Math.max(n.low, SEA)) / size * 2.6));
    if (n.l && d < size * this.near * rough) { const kids = [0, 1, 2, 3].map(q => this.node(n.l - 1, n.i * 2 + (q & 1), n.j * 2 + (q >> 1))); let all = true; for (const q of kids) if (!this.want(q)) all = false; if (all || !n.at) { for (const q of kids) this.pick(q, x, z, y); return; } }
    if (n.at) { n.far = d; this.shown.push(n); }
  }
  /** picks what to show around a place and works a few milliseconds on missing squares */
  update(p: { x: number; y: number; z: number }, over: number, ms: number, cam: THREE.PerspectiveCamera) {
    this.frame++; this.shown.length = 0; for (let i = 0; i < 2; i++) for (let j = 0; j < 2; j++) this.pick(this.node(TOP, i, j), p.x, p.z, over); this.lay(cam);
    const end = performance.now() + ms; this.pending = this.queue.length + (this.job ? 1 : 0);
    if (this.queue.length > 1) this.queue.sort((a, b) => this.rank(a, p) - this.rank(b, p));
    while (performance.now() < end) { if (!this.job) { let n = this.queue.shift(); while (n && n.used < this.frame - 30) { n.busy = false; n = this.queue.shift(); } if (!n) break; this.job = this.make(n); } if (this.job.next().done) this.job = null; }
    if (this.frame % 240 === 0) for (const [k, n] of this.nodes) if (!n.busy && !n.at && n.used < this.frame - 900) this.nodes.delete(k);
  }
  /** writes the lists of what is drawn: only what the camera can see, near things first */
  private lay(cam: THREE.PerspectiveCamera) {
    this.view.setFromProjectionMatrix(this.pv.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse), cam.coordinateSystem); this.shown.sort((a, b) => a.far - b.far); const F = this.flat, half = this.fine ? 0 : 2, k = F.length / 2, W = this.water, cell = W.mesh.geometry.attributes.cell as THREE.InstancedBufferAttribute; for (const b of F) b.n = 0; for (const b of this.shade) b.n = 0; W.n = 0;
    const put = (b: Batch, a0: number, a1: number, a2: number, a3: number, s0: number, s1: number, s2: number, s3: number) => { const A = b.tile.array as Float32Array, B = b.spot.array as Float32Array, o = b.n * 4; if (o >= A.length) return -1; A[o] = a0; A[o + 1] = a1; A[o + 2] = a2; A[o + 3] = a3; B[o] = s0; B[o + 1] = s1; B[o + 2] = s2; B[o + 3] = s3; return b.n++; };
    for (const n of this.shown) {
      const size = TILE * 2 ** n.l, x0 = ORIGIN[0] + n.i * size, z0 = ORIGIN[1] + n.j * size, c = n.l ? this.cells : TC, q = n.at!; if (n.l < this.shade.length && n.far < this.cast) put(this.shade[n.l], x0, z0, size / c, q.layer, q.x, q.y, 0, 0);
      this.box.min.set(x0, n.low, z0); this.box.max.set(x0 + size, n.high + 2, z0 + size); if (!this.view.intersectsBox(this.box)) continue;
      put(F[(n.yard ? k : 0) + (n.l ? 1 : n.far < 34 ? 0 : half)], x0, z0, size / c, q.layer, q.x, q.y, 0, n.l); for (const w of n.pools) { const i = put(W, x0, z0, size, size, w.at.x, w.at.y, w.at.layer, w.level); if (i >= 0) cell.array[i] = c; }
    }
    const M = WORLD / 2 - 1, cx = X0 + WORLD / 2, cz = Z0 + WORLD / 2, f = 9 * M; for (const [x, z, w, d] of [[-f, -f, 2 * f, f - M], [-f, M, 2 * f, f - M], [-f, -M, f - M, 2 * M], [M, -M, f - M, 2 * M]]) put(W, cx + x, cz + z, w, d, 0, 0, -1, SEA);
    cell.needsUpdate = true; for (const b of [...F, ...this.shade, W]) { b.mesh.visible = b.n > 0; (b.mesh.geometry as THREE.InstancedBufferGeometry).instanceCount = b.n; if (b.n) b.tile.needsUpdate = b.spot.needsUpdate = true; }
  }
  private rank(n: Node, p: { x: number; z: number }) { const s = TILE * 2 ** n.l; return Math.hypot(ORIGIN[0] + (n.i + .5) * s - p.x, ORIGIN[1] + (n.j + .5) * s - p.z) / s - n.l * .8; }
}

/** old masonry: rough boxes with worn edges and stone courses */
export function buildBlocks(scene: THREE.Scene, t: Tex) {
  const P: number[] = [], N: number[] = [], L: number[] = [], I: number[] = [], K: number[] = [];
  for (const b of blocks) if (b.kind !== 'hull') {
    const seg = (l: number) => Math.max(2, Math.min(12, Math.round(l / .7))), g = new THREE.BoxGeometry(b.w, b.h, b.d, seg(b.w), seg(b.h), seg(b.d)), p = g.attributes.position, nn = g.attributes.normal, base = P.length / 3, c = Math.cos(b.r), s = Math.sin(b.r);
    for (let i = 0; i < p.count; i++) {
      let x = p.getX(i), y = p.getY(i), z = p.getZ(i), nx = nn.getX(i), ny = nn.getY(i), nz = nn.getZ(i); const ex = b.w / 2 - Math.abs(x), ey = b.h / 2 - Math.abs(y), ez = b.d / 2 - Math.abs(z), near = [ex, ey, ez].sort((a, b) => a - b)[1];
      const lx = Math.abs(nx) > .5 ? z : x, ly = Math.abs(ny) > .5 ? z : y; L.push(lx + b.x, ly + b.y, Math.abs(ny));
      const wear = b.kind === 'temple' ? .16 * (noise((x + b.x) * .9, (y + z + b.z) * .9) - .3) : b.kind === 'stone' ? .05 * (noise((x + b.x) * 1.9, (y + z + b.z) * 1.9) - .25) : 0, edge = near < .05 ? -.055 : 0; /* points that two sides share must move alike, else light shines through the corners */ if (ex < .05) x += Math.sign(x) * (wear * 2 + edge); if (ez < .05) z += Math.sign(z) * (wear * 2 + edge); if (ey < .05) y += Math.sign(y) * edge * .5;
      if (near < .05) { const l = Math.hypot(nx + Math.sign(x) * (ex < .05 ? 1 : 0), ny + Math.sign(y) * (ey < .05 ? 1 : 0), nz + Math.sign(z) * (ez < .05 ? 1 : 0)); nx = (nx * 2 + Math.sign(x) * (ex < .05 ? 1 : 0)) / l; ny = (ny * 2 + Math.sign(y) * (ey < .05 ? 1 : 0)) / l; nz = (nz * 2 + Math.sign(z) * (ez < .05 ? 1 : 0)) / l; const q = Math.hypot(nx, ny, nz); nx /= q; ny /= q; nz /= q; }
      P.push(b.x + x * c + z * s, b.y + y, b.z - x * s + z * c); N.push(nx * c + nz * s, ny, -nx * s + nz * c); K.push(b.kind === 'wood' ? 1 : b.kind === 'temple' ? -1 : 0);
    } for (const i of Array.from(g.index!.array)) I.push(i + base);
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(N, 3)); g.setAttribute('course', new THREE.Float32BufferAttribute(L, 3)); g.setAttribute('wood', new THREE.Float32BufferAttribute(K, 1)); g.setIndex(I);
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), bentN = property('vec3', 'blockN'); m.colorNode = Fn(() => {
    const n = normalWorldGeometry.toVar(), r = rock(t, 0, .85, n), l = varying(attribute('course', 'vec3')) as any, kindV = varying(attribute('wood', 'float')) as any, wood = max(kindV, 0), old = max(kindV.negate(), 0);
    const row = l.y.div(mix(float(.62), float(2.1), old)), ro = floor(row), u = l.x.div(mix(float(1.25), float(3.4), old)).add(fract(sin(ro.mul(12.9)).mul(43.7))), fu = abs(fract(u).sub(.5)), fv = abs(fract(row).sub(.5)), id = fract(sin(floor(u).mul(7.13).add(ro.mul(31.7))).mul(917.3));
    const gap = max(smoothstep(mix(float(.462), float(.484), old), mix(float(.488), float(.494), old), fu), smoothstep(mix(float(.44), float(.476), old), mix(float(.475), float(.489), old), fv)).mul(float(1).sub(wood)).mul(step(l.z, .5));
    // tops of the temple: rings of worn slabs around the middle of the altar, square slabs elsewhere
    const flat = old.mul(step(.5, n.y)), tq = positionWorld.xz.sub(vec2(TEMPLE.x, TEMPLE.z)), tr = length(tq), rk = tr.div(1.15), rn = floor(rk), an = atan(tq.y, tq.x).div(6.2832).mul(rn.mul(5).add(3)).add(rn.mul(.37)), onAltar = step(tr, 6.6), g2 = positionWorld.xz.mul(.62), su = mix(g2.x, an, onAltar), sv = mix(g2.y, rk, onAltar), slabId = fract(sin(floor(su).mul(17.3).add(floor(sv).mul(41.9))).mul(713.7)), wu = mix(float(1.6), tr.mul(6.2832).div(rn.mul(5).add(3)), onAltar), gu = float(.5).sub(abs(fract(su).sub(.5))).mul(wu), gv = float(.5).sub(abs(fract(sv).sub(.5))).mul(mix(float(1.6), float(1.15), onAltar)), slab = smoothstep(.045, .012, gu.min(gv).add(texture(t.rock_c, positionWorld.xz.mul(.9)).g.sub(.25).mul(.04))).mul(flat);
    const base = mix(r.c, vec3(.27), .35).mul(vec3(1.95, 1.62, 1.18)).mul(mix(id, slabId, flat).mul(.42).add(.78)).mul(float(1).sub(max(gap, slab).mul(.62))).mul(mix(vec3(1), vec3(.62, .72, .74), flat));
    const moss = smoothstep(.45, .9, n.y.add(r.b.x.mul(.5)).add(texture(t.rock_c, positionWorld.xz.mul(.11)).g.sub(.5))).mul(float(1).sub(wood)), gc = texture(t.grass_c, positionWorld.xz.mul(.5)).rgb.mul(vec3(1.5, 1.55, .72));
    const wc = texture(t.wood_c, vec2(l.y.mul(.6), l.x.mul(.18))).rgb.mul(.9);
    bentN.assign(normalize(n.add(r.b.mul(float(.85).sub(wood.mul(.7)))))); return mix(mix(base, gc, moss.mul(mix(float(.62), max(slab.mul(.8), smoothstep(.52, .80, texture(t.rock_c, positionWorld.xz.mul(.11)).g.add(r.b.x.mul(.3))).mul(.5)), flat))), wc, wood);
  })(); m.normalNode = toView(bentN); m.roughness = .9;
  // the drowned temple still holds a little power: thin lines of blue light run through carved bands, like the lines on the suit
  m.emissiveNode = Fn(() => { const l = varying(attribute('course', 'vec3')) as any, old = max((varying(attribute('wood', 'float')) as any).negate(), 0), y = l.y.add(400).mod(6.3), band = smoothstep(.62, .60, abs(y.sub(3.1))), q = vec2(l.x.mul(1.35), y.sub(3.1).mul(1.35)), cx = fract(q.x).sub(.5), id = floor(q.x), h = fract(sin(id.mul(91.7).add(floor(l.y.add(400).div(6.3)).mul(17.3))).mul(4371.3)), ln = (d: any) => smoothstep(.115, .07, abs(d)), sign = max(max(ln(cx.sub(h.sub(.5).mul(.5))).mul(step(abs(q.y), .5)), ln(q.y.sub(h.mul(.7).sub(.35))).mul(step(cx, .3))), ln(length(vec2(cx, q.y.add(h.sub(.5).mul(.5)))).sub(.2)).mul(step(.45, h))), edge = ln(abs(y.sub(3.1)).sub(.58).mul(1.4)), beat = sin(TS.time.mul(.8).sub(l.y.mul(.35)).add(id.mul(.6))).mul(.35).add(.65), worn = smoothstep(.13, .24, texture(t.rock_c, vec2(l.x, l.y).mul(.043)).g); const tq = positionWorld.xz.sub(vec2(TEMPLE.x, TEMPLE.z)), tr = length(tq), ta = atan(tq.y, tq.x), arc = (R: number, k: number, o: number) => ln(tr.sub(R).mul(1.5)).mul(step(.0, sin(ta.mul(k).add(o)).add(.55))), eye = max(max(max(arc(3.42, 3, .4), arc(1.72, 5, 1)), ln(tr.sub(.62).mul(1.5))), ln(fract(ta.div(6.2832).mul(24)).sub(.5).mul(tr).mul(.4)).mul(step(2.75, tr)).mul(step(tr, 3.05))).mul(step(.5, (TS.normalWorldGeometry as any).y)).mul(step(tr, 6)).mul(old).mul(smoothstep(.10, .20, texture(t.rock_c, positionWorld.xz.mul(.13)).g));
    return vec3(.05, .62, 1.25).mul(eye.mul(sin(TS.time.mul(.8).sub(tr)).mul(.35).add(.75)).mul(1.5)).add(vec3(.05, .62, 1.25).mul(max(sign, edge.mul(.7)).mul(band).mul(old).mul(worn).mul(beat).mul(step(l.z, .5))).mul(1.7)); })();
  const me = new THREE.Mesh(g, m); me.castShadow = me.receiveShadow = true; scene.add(me); return pieces(me, 110, 620);
}
void positionLocal; void uniform; void noise;
