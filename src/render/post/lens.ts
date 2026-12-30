import * as T from 'three/tsl';
const { Fn, vec2, vec3, vec4, float, mix, smoothstep, length, screenUV, screenCoordinate, screenSize, Loop, step, exp, max, min, interleavedGradientNoise, getViewPosition, getScreenPosition } = T as any;
/** 1 where nothing stands before the sky */ const open = (depth: any, uv: any) => step(1, depth.sample(uv).r).mul(step(0, uv.x)).mul(step(uv.x, 1)).mul(step(0, uv.y)).mul(step(uv.y, 1));
const wide = () => screenSize.x.div(screenSize.y);

/** Light shafts: every pixel looks along its way to the sun, how much open sky is there */
export const rays = (depth: any, sun: any) => Fn(() => {
  const N = 22, way = sun.sub(screenUV).toVar(), far = length(way.mul(vec2(wide(), 1))).toVar(), go = way.mul(min(float(1), float(.62).div(max(far, .001)))).div(N).toVar(), uv = screenUV.add(go.mul(interleavedGradientNoise(screenCoordinate.xy))).toVar(), sum = float(0).toVar(), w = float(1).toVar(), all = float(0).toVar();
  Loop(N, () => { sum.addAssign(open(depth, uv).mul(w)); all.addAssign(w); w.mulAssign(.955); uv.addAssign(go); }); const s = sum.div(all);
  /* open sky all the way is no shaft, it only gets a little brighter near the sun */ const here = open(depth, screenUV); /* only what differs from an even veil makes a shaft */ return vec3(1, .80, .50).mul(smoothstep(.12, .95, s).mul(mix(float(1), float(.16), here))).mul(exp(far.mul(-2.5))).mul(.78);
})();

/** Spots of light on the way from the sun through the middle of the picture; nothing of it when something stands before the sun */
export const flare = (depth: any, sun: any) => Fn(() => {
  const e = .008, seen = open(depth, sun).add(open(depth, sun.add(vec2(e, 0)))).add(open(depth, sun.sub(vec2(e, 0)))).add(open(depth, sun.add(vec2(0, e)))).add(open(depth, sun.sub(vec2(0, e)))).div(5), a = vec2(wide(), 1), p = screenUV.sub(.5).mul(a), s = sun.sub(.5).mul(a), c = vec3(0).toVar();
  const spot = (at: number, r: number, k: number, r1: number, g1: number, b1: number, ring = 0) => { const d = length(p.sub(s.mul(at))).div(r), f = smoothstep(1, .82, d).mul(ring ? smoothstep(.55, .98, d).mul(.9).add(.1) : d.mul(.55).add(.45)); c.addAssign(vec3(r1, g1, b1).mul(f.mul(k))); };
  spot(.55, .030, .10, 1, .75, .35); spot(.28, .016, .16, .5, .9, 1); spot(-.18, .045, .07, .45, 1, .6); spot(-.42, .020, .16, 1, .6, .3); spot(-.70, .085, .05, .5, .7, 1, 1); spot(-1.05, .130, .045, 1, .55, .35, 1); spot(-1.35, .050, .06, .6, .8, 1);
  /* a thin line of light through the sun */ const q = p.sub(s); c.addAssign(vec3(.55, .75, 1).mul(exp(q.y.abs().mul(-240)).mul(exp(q.x.abs().mul(-3.4))).mul(.22))); return c.mul(seen).mul(2.2);
})();

/** What the camera did since the last picture, smeared over half of the way. `near`: nothing closer than that is smeared, so the hero stays sharp */
export const smear = (c: any, depth: any, z: any, m: { inv: any; world: any; view: any; proj: any; near: any; k: any }) => Fn(() => {
  const v = getViewPosition(screenUV, depth.sample(screenUV).r, m.inv), was = getScreenPosition(m.view.mul(m.world.mul(vec4(v, 1))).xyz, m.proj), d = screenUV.sub(was).mul(m.k).mul(.8).toVar(), l = length(d); d.mulAssign(min(float(1), float(.05).div(max(l, .0001))).mul(smoothstep(m.near, m.near.add(2.5), z.negate())));
  const N = 9, uv = screenUV.sub(d.mul(.5)).add(d.div(N).mul(interleavedGradientNoise(screenCoordinate.xy))).toVar(), sum = vec3(0).toVar(), all = float(0).toVar(); Loop(N, () => { /* a sharp hero must not leak into what is smeared behind him */ const w = smoothstep(m.near.sub(.2), m.near.add(.6), getViewPosition(uv, depth.sample(uv).r, m.inv).z.negate()).add(.01); sum.addAssign(c.sample(uv).rgb.mul(w)); all.addAssign(w); uv.addAssign(d.div(N)); }); return sum.div(all);
})();

/** red and blue drift apart far from the middle */
export const fringe = (c: any, k: any) => Fn(() => { const q = screenUV.sub(.5), o = q.mul(length(q)).mul(length(q)).mul(k).mul(.055); return vec3(c.sample(screenUV.add(o)).r, c.sample(screenUV).g, c.sample(screenUV.sub(o)).b); })();
