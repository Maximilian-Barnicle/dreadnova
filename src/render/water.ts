import * as THREE from 'three/webgpu';
import { normalize, Fn, vec2, vec3, vec4, float, positionWorld, cameraPosition, texture, mix, smoothstep, max, pow, dot, time, reflect, uv, sin, fract, attribute, varying, abs, clamp, exp, uniformArray, Loop, length } from './tsl';
import { surface, FALL, MIRROR, RIVER, SEA } from '../sim/terrain';
import { skyColor } from './sky'; import { sunDir, shine, bright } from './sun';
import { murk, wet, level } from './deep';
import * as TS from 'three/tsl'; const { If, Discard, Break, cameraViewMatrix, cameraProjectionMatrix, cameraNear, cameraFar, viewportDepthTexture, viewportSharedTexture, perspectiveDepthToViewZ, interleavedGradientNoise, screenCoordinate, screenUV, select } = TS as any;
import type { Tex } from './ground'; import { settings, on } from '../options';
/** how rough it looks and how much foam there is, 1 = as always */ const rough = TS.uniform(settings.waves) as any, white = TS.uniform(settings.foam) as any; on('waves', () => { rough.value = settings.waves; }); on('foam', () => { white.value = settings.foam; });

/** rings on the water: x, z, start time, strength */
export const rings = uniformArray(Array.from({ length: 6 }, () => new THREE.Vector4(0, 0, -99, 0)));
let ri = 0; export function ring(x: number, z: number, now: number, s: number) { rings.array[ri++ % 6].set(x, z, now, s); }
export const now = { value: 0 };
/** the middle of the hero: the water between him and the camera is clear, so that he can be read just below the surface */ export const swimmer = TS.uniform(new THREE.Vector3(0, -999, 0)) as any;

/** how much higher the water stands for a moment: the first scene sends bigger waves */ export const lap = TS.uniform(0) as any;
/** Small waves: every surface rises and sinks by a few centimetres, so that its edge runs up the beach and back. Close to the camera's own height it lies still, so nobody looks through it from the side. p = place, t = time, y = height of the calm water. The option for the waves counts here, too */
export const swell = (p: any, t: any, y: any) => sin(t.mul(1.25).add(p.x.mul(.021)).add(p.y.mul(.013))).mul(.030).add(sin(t.mul(.71).sub(p.x.mul(.012)).add(p.y.mul(.025))).mul(.018)).mul(rough).add(lap).mul(smoothstep(.05, .22, abs(cameraPosition.y.sub(y))));

/** every lake and the sea */
/** deep: how deep the water is at this point, in metres */
/** What stands around the water, seen in it: follows the mirrored line of sight through the picture that is already drawn. rgb and how sure it is */
const around = (from: any, ray: any) => Fn(() => {
  const P = cameraViewMatrix.mul(vec4(from, 1)).xyz, R = cameraViewMatrix.mul(vec4(ray, 0)).xyz.normalize(), at = (l: any) => { const q = cameraProjectionMatrix.mul(vec4(P.add(R.mul(l)), 1)); return q.xy.div(q.w).mul(vec2(.5, -.5)).add(.5); }, zAt = (uv: any) => perspectiveDepthToViewZ(viewportDepthTexture(uv).r, cameraNear, cameraFar);
  const l = float(.35).toVar(), was = float(0).toVar(), found = float(0).toVar(), l0 = l.mul(interleavedGradientNoise(screenCoordinate.xy).mul(.22).add(.9)); l.assign(l0);
  Loop(34, () => { const uv = at(l), gap = zAt(uv).sub(P.z.add(R.z.mul(l))); If(uv.x.lessThan(0).or(uv.x.greaterThan(1)).or(uv.y.lessThan(0)).or(uv.y.greaterThan(1)), () => { Break(); }); If(gap.greaterThan(0).and(gap.lessThan(l.mul(.55).add(.5))), () => { found.assign(1); Break(); }); was.assign(l); l.mulAssign(1.3); });
  If(found.greaterThan(.5), () => { const a = was.toVar(), b = l.toVar(); Loop(6, () => { const m = a.add(b).mul(.5).toVar(), gap = zAt(at(m)).sub(P.z.add(R.z.mul(m))); If(gap.greaterThan(0), () => { b.assign(m); }).Else(() => { a.assign(m); }); }); l.assign(b); });
  const uv = at(l).toVar(), side = smoothstep(0, .07, uv.x).mul(smoothstep(1, .93, uv.x)).mul(smoothstep(0, .07, uv.y)).mul(smoothstep(1, .93, uv.y)); return vec4(viewportSharedTexture(uv).rgb, found.mul(side));
})();
export function waterMaterial(t: Tex, clock: any, bed: any, more = { reflect: false, refract: false }) {
  const m = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false, forceSinglePass: true } as any);
  m.colorNode = Fn(() => {
    const under = bed.toVar(); Discard(under.lessThanEqual(0)); const p = positionWorld.xz, W = (s: number, vx: number, vz: number) => texture(t.pebble_n, p.mul(s).add(vec2(time.mul(vx), time.mul(vz)))).xy.sub(.5);
    const away = length(positionWorld.sub(cameraPosition)), calm = smoothstep(900, 60, away).mul(.85).add(.15); const w = W(.031, .009, .006).add(W(.083, -.012, .011)).add(W(.21, .018, -.02).mul(.7)).mul(calm).mul(rough).toVar();
    const falls = smoothstep(34, 4, length(p.sub(vec2(FALL.x, FALL.z + 22))));
    /* the open sea moves in long waves, which are still seen where the small ones are finer than the picture */ const open = smoothstep(SEA + 1.2, SEA + .5, positionWorld.y).toVar(); w.addAssign(W(.0062, .0035, .0042).mul(1.5).add(W(.0135, -.0048, .0031)).mul(open).mul(rough).mul(smoothstep(8, 60, away).mul(.75).add(.25)));
    Loop(6, ({ i }: any) => { const r = rings.element(i), age = clock.sub(r.z), q = p.sub(r.xy), l = max(length(q), .01), k = l.sub(age.mul(2.6)), a = exp(k.mul(k).mul(-5)).mul(exp(age.mul(-1.1))).mul(r.w).mul(smoothstep(0, .05, age)); w.addAssign(q.div(l).mul(sin(k.mul(9))).mul(a)); });
    const v = cameraPosition.sub(positionWorld).normalize(), depth = max(under, 0).toVar();
    const nn = vec3(w.x.mul(.19), 1, w.y.mul(.19)).normalize(), r = reflect(v.negate(), nn), f = pow(float(1).sub(max(dot(v, nn), 0)), 4).mul(.9).add(.04);
    /* over sand it is turquoise, then blue-green, then deep blue; dark patches are weed on the ground */ const weed = smoothstep(.172, .205, texture(t.rock_c, p.mul(.0071)).level(3).g.add(w.x.mul(.006))).mul(smoothstep(.9, 2.4, depth)).mul(smoothstep(11, 5, depth)).mul(.55), tone = mix(mix(vec3(.20, .60, .55), vec3(.035, .30, .36), smoothstep(.15, 2.6, depth)), vec3(.010, .095, .185), smoothstep(2.2, 9, depth)), deep = mix(tone, tone.mul(vec3(.30, .42, .40)), weed).mul(bright).toVar(), up = vec3(r.x, max(r.y, .02), r.z).normalize(), sky = skyColor(up).toVar(); if (more.reflect) { /* far away the waves are finer than the picture, so they are calmed there */ const m = around(positionWorld, normalize(mix(up, reflect(v.negate(), vec3(0, 1, 0)), .55))); If(wet.lessThan(.5), () => { sky.assign(mix(sky, m.rgb, m.a)); }); }
    const spark = pow(max(dot(r, sunDir), 0), 420).mul(14); /* thousands of little mirrors: each one flashes when it happens to stand right, and together they make the glittering road to the sun */ const gp = p.mul(select(away.greaterThan(70), .17, .62)), gn = texture(t.pebble_n, gp.add(vec2(time.mul(.041), time.mul(-.033)))).level(0).xy.add(texture(t.pebble_n, gp.mul(1.37).sub(vec2(time.mul(.037), time.mul(.029)))).level(0).xy).sub(1), gr = reflect(v.negate(), vec3(gn.x.mul(.42).add(w.x.mul(.1)), 1, gn.y.mul(.42).add(w.y.mul(.1))).normalize()), glitter = pow(max(dot(gr, sunDir), 0), 700).mul(26).mul(smoothstep(5, 26, away)).mul(smoothstep(1400, 300, away)).mul(rough.min(1.2));
    const foamN = texture(t.rock_c, p.mul(.16).add(w.mul(.12)).add(time.mul(.006))).g, edge = smoothstep(.42, .62, foamN.add(smoothstep(.55, .0, depth).mul(.42)).add(falls.mul(.36)).sub(.04)).mul(max(smoothstep(.75, .1, depth), falls)).mul(white).min(1);
    /* waves run up the beach: a thin white front, behind it lace that tears and fades, and in front of it the light shines through the water */ const run = depth.mul(.62).add(clock.mul(.15)).add(texture(t.rock_c, p.mul(.011)).level(2).r.mul(1.5)), f1 = fract(run), strong = open.mul(smoothstep(2.9, 1.1, depth)).mul(smoothstep(.02, .16, depth)).mul(smoothstep(260, 120, away)).toVar(), front = smoothstep(.0, .035, f1).mul(smoothstep(.15, .05, f1)), lace = smoothstep(.06, .12, f1).mul(smoothstep(.75, .1, f1)).mul(smoothstep(.15, .24, foamN.add(smoothstep(.55, .1, f1).mul(.05)))), foam = max(edge, front.mul(smoothstep(.06, .15, foamN)).add(lace.mul(.62)).mul(strong).mul(white)).min(1); deep.addAssign(vec3(.10, .30, .25).mul(bright).mul(smoothstep(.72, 1, f1)).mul(strong).mul(.55));
    const c = mix(deep, sky, f).add(vec3(1, .9, .7).mul(shine).mul(spark.add(glitter))).toVar(); c.assign(mix(c, vec3(.88, .94, .96).mul(bright), foam.mul(.85)));
    const H = swimmer.sub(positionWorld), way = max(dot(H, v.negate()), 0), near = smoothstep(1.7, .55, length(H.add(v.mul(way)))), veil = smoothstep(.0, .9, depth).mul(.55).add(smoothstep(1, 5, depth).mul(.42));
    const o = vec4(c, max(max(mix(veil, veil.min(way.mul(.16).add(.10)), near), f.mul(near.mul(.55).oneMinus())), foam.mul(.9)).mul(smoothstep(0, .06, depth))).toVar();
    if (more.refract) If(wet.lessThan(.5), () => { /* the bed wobbles with the waves; what stands out of the water stays where it is */ const S = (s: number, vx: number, vz: number) => texture(t.pebble_n, p.mul(s).add(vec2(time.mul(vx), time.mul(vz)))).level(3.2).xy.sub(.5), soft = S(.017, .007, .005).add(S(.043, -.010, .009)).mul(rough), bent = screenUV.add(soft.mul(vec2(1, .6)).mul(.13).mul(smoothstep(0, 1.6, depth)).mul(smoothstep(.2, 3, away)).div(max(away.mul(.12), 1))), behind = perspectiveDepthToViewZ(viewportDepthTexture(bent).r, cameraNear, cameraFar).negate().greaterThan(dot(positionWorld.sub(cameraPosition), vec3(cameraViewMatrix.element(0).z, cameraViewMatrix.element(1).z, cameraViewMatrix.element(2).z).negate()).sub(.05)), uv2 = select(behind, bent, screenUV); o.assign(vec4(mix(viewportSharedTexture(uv2).rgb, o.rgb, o.a), smoothstep(0, .06, depth))); });
    // seen from below: a round window to the sky, around it the water mirrors its own depth
    If(wet.greaterThan(.5), () => { const d = v.negate(), n2 = vec3(w.x.mul(.34), 1, w.y.mul(.34)).normalize(), ci = max(dot(d, n2), .001), s2 = float(1).sub(ci.mul(ci)).mul(1.769), win = smoothstep(1.0, .90, s2), t2 = d.mul(1.33).sub(n2.mul(ci.mul(1.33).sub(pow(max(float(1).sub(s2), .0001), .5)))).normalize(), sun2 = pow(max(dot(t2, sunDir), 0), 90).mul(5), cd = max(level.sub(cameraPosition.y), 0), back = murk(vec3(d.x, d.y.mul(-.6), d.z).normalize(), cd).mul(1.5).add(vec3(.02, .10, .11).mul(w.x.add(w.y).add(.5)));
      o.assign(vec4(mix(back, skyColor(vec3(t2.x, max(t2.y, .03), t2.z)).mul(vec3(.80, 1.02, 1.0)).mul(1.15).add(vec3(1, .95, .8).mul(shine).mul(sun2)), win), 1)); });
    return o;
  })();
  return m;
}

/** the river on its way through the canyon, and the great waterfall */
export function buildFalls(scene: THREE.Scene, t: Tex) {
  const X = FALL.x, z0 = FALL.z + 3, y0 = FALL.top - .5, path: [number, number, number, number][] = [];      // y, z, falling, x
  for (let i = 0; i < RIVER.length - 1; i++) { const [ax, az, ay] = RIVER[i], [bx, bz, by] = RIVER[i + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az) / 4); for (let k = 0; k < n; k++) { const f = k / n, z = az + (bz - az) * f; if (z < z0) path.push([ay + (by - ay) * f - .15, z, 0, ax + (bx - ax) * f]); } }
  for (let k = 0; ; k++) { const T = k * .13, y = y0 - 11 * T * T; path.push([Math.max(y, MIRROR - .3), z0 + 4.4 * T, 1, X]); if (y < MIRROR) break; }
  const layers: THREE.BufferGeometry[] = []; for (const [dz, wid, seed] of [[0, 11, 0], [.8, 9, .37], [1.6, 6, .71]]) {
    const P: number[] = [], U: number[] = [], F: number[] = [], I: number[] = [], S = 8; let len = 0;
    path.forEach(([y, zz, fall, px], k) => { const q = path[Math.max(0, k - 1)], r = path[Math.min(path.length - 1, k + 1)]; if (k) len += Math.hypot(y - q[0], zz - q[1], px - q[3]); const spread = 1 + fall * .008 * Math.max(0, y0 - y); let tx = r[3] - q[3], tz = r[1] - q[1]; const tl = Math.hypot(tx, tz) || 1; tx /= tl; tz /= tl; if (fall) { tx = 0; tz = 1; } for (let s = 0; s <= S; s++) { const u = s / S - .5; P.push(px + tz * u * wid * spread + Math.sin(k * .5 + seed * 9) * .12, y - Math.abs(u) * .3 * (1 - fall), zz - tx * u * wid * spread * (1 - fall) + dz * fall * Math.min(1, (y0 - y) * .25) - u * u * 2.2 * fall); U.push(s / S + seed, len); F.push(fall * Math.min(1, (y0 - y) / 6), s / S); } });
    for (let k = 0; k < path.length - 1; k++) for (let s = 0; s < S; s++) { const o = k * (S + 1) + s; I.push(o, o + S + 1, o + 1, o + 1, o + S + 1, o + S + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setAttribute('fall', new THREE.Float32BufferAttribute(F, 2)); g.setIndex(I); layers.push(g);
  }
  const fm = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false });
  /* strands that tear into white the longer they fall; the picture of the rock lies between .07 and .31, so the edges stand there */
  fm.colorNode = Fn(() => { const f = varying(attribute('fall', 'vec2')) as any, sp = mix(.35, 1.05, f.x), U = uv().x, L = uv().y, at = (u: number, v: number, w: number) => texture(t.rock_c, vec2(U.mul(u), L.mul(v).sub(time.mul(sp).mul(w)))).g, a = at(1.4, .045, .55), b = at(3.1, .09, .95), c = at(7.3, .019, .42), n = a.mul(.9).add(b.mul(.7)).add(c.mul(.7)), s = smoothstep(.27, .50, n), torn = c.sub(.165).mul(1.5).add(b.sub(.165).mul(.9)), e = smoothstep(0, .20, f.y.add(torn)).mul(smoothstep(0, .20, float(1).sub(f.y).add(torn)));
    return vec4(mix(vec3(.13, .38, .45), vec3(.90, .96, 1.0), s.mul(.62).add(f.x.mul(smoothstep(.16, .44, n)).mul(.45))).mul(bright), e.mul(clamp(smoothstep(.20, .42, n).mul(.80).add(mix(.30, .12, f.x)), 0, 1))); })();
  for (const g of layers) { const w = new THREE.Mesh(g, fm); w.renderOrder = 3; scene.add(w); }
  const end = path[path.length - 1];
  { /* spray: it drifts beside the water and rises in a soft cloud where it hits the lake */
    const cloud = (g: THREE.BufferGeometry, k: any, lift: number) => { const m = new THREE.MeshBasicNodeMaterial({ transparent: true, side: THREE.DoubleSide, depthWrite: false }), q = vec2(uv().x.mul(2.3), uv().y.mul(.9).sub(time.mul(lift))), n = texture(t.rock_c, q).level(3).g.add(texture(t.rock_c, q.mul(2.3).add(.37)).level(2).g); m.colorNode = Fn(() => vec4(vec3(.86, .92, .96).mul(bright), smoothstep(.27, .42, n).mul(.55).add(.12).mul(k)))(); const o = new THREE.Mesh(g, m); o.renderOrder = 4; scene.add(o); return o; };
    const high = y0 - MIRROR, veil = new THREE.PlaneGeometry(25, high, 1, 12).translate(0, high / 2, 0), side = uv().x.sub(.5).mul(2), up = uv().y; const v = cloud(veil, smoothstep(1, .25, abs(side)).mul(smoothstep(1, .35, up)).mul(.34), -.10); v.position.set(X, MIRROR, end[1] + .9);
    const cone = new THREE.CylinderGeometry(7.5, 12, 11, 28, 1, true).translate(0, 5.5, 0), facing = abs(TS.normalView.dot(TS.positionView.negate().normalize())), c = cloud(cone, smoothstep(1, .1, up).mul(smoothstep(.05, .75, facing)).mul(.62), .035); c.position.set(X, MIRROR - .2, end[1] + 1.5); }
  return { foot: new THREE.Vector3(X, MIRROR, end[1]), lip: new THREE.Vector3(X, y0, z0) };
}
void fract; void abs; void surface;
