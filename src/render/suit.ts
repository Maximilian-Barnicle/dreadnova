import * as THREE from 'three/webgpu';
import * as T from 'three/tsl';
const { texture, normalMap, positionView, normalGeometry, attribute, varying, Fn, vec3, float, positionGeometry, Discard, normalView, mx_noise_float, mx_noise_vec3, smoothstep, time, fract, floor, sin, length, mix, uniform, dot, positionViewDirection, pow, max, atan } = T as any;
/** 0 calm … 1 stirred up: rises when the hero does something wild, so the metal ripples */
export const stir = uniform(0);
/** 0 plain clothes … 1 the whole suit: the metal spreads from the chest over the body */
export const worn = uniform(1);
/** water in his clothes and hair: 0 dry … 1 he just came out of the lake. It dries from the top down */
export const soak = uniform(0);
/** sand on everything that lay on the beach: his left cheek, his chest, knees and hands */
export const sandy = uniform(0);
/** how wet a place is */ const damp = (T as any).Fn(() => { const p = positionGeometry; return smoothstep(.0, .30, soak.mul(1.55).sub(p.y.mul(.42)).add(mx_noise_float(p.mul(8)).mul(.16)).sub(.12)).mul(smoothstep(0, .04, soak)); });
/** how close the camera is: 1 = a hand's breadth */ const closeUp = (T as any).Fn(() => smoothstep(1.6, .5, positionView.z.negate()));
/** sand that still sticks to him, in patches: single grains from close up, a pale dust from further away */
const grit = (T as any).Fn(() => { const p = positionGeometry, n = normalGeometry, face = smoothstep(1.52, 1.56, p.y).mul(smoothstep(-.1, .55, n.x)).mul(smoothstep(.012, .04, p.x)).mul(smoothstep(1.79, 1.74, p.y)), arms = smoothstep(.50, .62, p.x.abs()), hands = arms.mul(smoothstep(.35, -.45, n.y).mul(.7).add(smoothstep(.84, .92, p.x.abs()).mul(.38))), front = smoothstep(.1, .8, n.z).mul(arms.oneMinus()).mul(smoothstep(1.50, 1.42, p.y)).mul(.62), where = max(max(face, hands), front).mul(sandy), patch = mx_noise_float(p.mul(23)).mul(.5).add(mx_noise_float(p.mul(71)).mul(.35)).add(.42), k = where.mul(patch).sub(.30); return mix(smoothstep(-.10, .34, k).mul(.42), smoothstep(.02, .10, k.add(mx_noise_float(p.mul(620)).mul(.42))), closeUp()); });
/** creases and pores of skin, as a bend of its surface */ const pores = () => mx_noise_vec3(positionGeometry.mul(vec3(210, 340, 340))).mul(.20).add(mx_noise_vec3(positionGeometry.mul(900)).mul(.12)).mul(closeUp());
/** His hands are part of the suit's shape: arms straight out, palms down. x: finger nails, y: the creases over the joints */
const fingers = (T as any).Fn(() => {
  const p = positionGeometry, x = p.x.abs(), i = (T as any).clamp((T as any).round(p.z.div(-.0256).sub(1)), 0, 3).toVar(), of = (a: number, b: number, c: number, d: number) => i.lessThan(.5).select(a, i.lessThan(1.5).select(b, i.lessThan(2.5).select(c, d))), top = smoothstep(.1, .5, normalGeometry.y), z = p.z.add(i.add(1).mul(.0256)), nail = smoothstep(1.12, .92, length((T as any).vec2(x.sub(of(.9045, .9160, .9052, .8815)).div(.0066), z.div(of(.0050, .0052, .0050, .0042)))));
  const fold = (at: any) => { const d = x.sub(at); return d.mul(d).mul(-52000).exp().mul(sin(d.mul(2100)).mul(.5).add(.5)); }; return (T as any).vec2(nail.mul(top), fold(of(.8565, .8594, .8519, .8366)).add(fold(of(.8844, .8895, .8801, .8640))).mul(top));
});
const SAND = vec3(.36, .30, .225);
/** Skin: its own pictures, and close to the camera fine creases. Water makes it shine, sand sticks to it. */
export function skinMaterial(o: THREE.MeshStandardMaterial) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), p = positionGeometry, near = closeUp().toVar(); m.name = o.name; m.vertexColors = o.vertexColors; m.side = o.side;
  const n = pores().mul(.20), sand = grit().toVar(), wet = damp().toVar();
  m.colorNode = Fn(() => { const c = texture(o.map!).rgb.mul(vec3(o.color.r, o.color.g, o.color.b)), crease = mx_noise_float(p.mul(700)).mul(.05).mul(near).add(1), blood = mix(vec3(1), vec3(1.05, .975, .96), smoothstep(-.4, .6, mx_noise_float(p.mul(26))).mul(near)); return mix(c.mul(crease).mul(blood).mul(wet.mul(-.16).add(1)), SAND.mul(mx_noise_float(p.mul(1500)).mul(.5).add(1)), sand.mul(.88)); })();
  m.normalNode = (normalMap as any)(texture(o.normalMap!), T.vec2(o.normalScale.x, o.normalScale.y)).add(n.mul(sand.mul(2).add(1))).normalize(); m.roughnessNode = mix(mix(o.roughnessMap ? texture(o.roughnessMap).g.mul(o.roughness) : float(o.roughness), float(.40), wet.mul(.55)), float(.96), sand); return m;
}
/** 0 eyes open … 1 closed */
export const blink = uniform(0);
/** Eyes with lids: the skin comes down over the ball from above, a little up from below, with a dark line of lashes at its edge */
export function eyeMaterial(o: THREE.MeshStandardMaterial) {
  const m = new THREE.MeshStandardNodeMaterial({ metalness: 0 }), p = positionGeometry, x = p.x.abs().sub(.0338), y = p.y.sub(1.6985), bow = x.mul(x).mul(-16), up = mix(float(.0040), float(-.0062), blink).add(bow.mul(blink.mul(-1.6).add(1))), low = mix(float(-.0092), float(-.0058), blink), lid = smoothstep(up.sub(.0004), up.add(.0004), y).add(smoothstep(low.add(.0004), low.sub(.0004), y)).min(1), lash = smoothstep(.0013, .0002, y.sub(up).abs());
  m.name = o.name; m.vertexColors = o.vertexColors; m.side = o.side; m.colorNode = mix(mix(texture(o.map!).rgb, vec3(.300, .160, .095), lid), vec3(.018, .010, .008), lash.mul(.85)); m.roughnessNode = mix(float(.16), float(.62), lid); return m;
}
const spread = (T as any).Fn(() => length(positionGeometry.sub(vec3(0, 1.30, .02))).add(mx_noise_float(positionGeometry.mul(9)).mul(.07)).sub(worn.mul(1.75)));      // below 0: metal is here
/** The liquid metal lies on him like muscles: long strands along arms, legs and back, thick in the middle of a limb and thin at the joints. So every movement can be read from far away, where a wild pattern only looks like camouflage.
 *  x: 0 dark skin … 1 metal, y: how near the middle of a strand, z: place along the limb in metres, for lights that run along it */
const strands = (T as any).Fn(() => {
  const p = positionGeometry, ax = p.x.abs(), n = mx_noise_float(p.mul(5.5).add(vec3(0, time.mul(.06), time.mul(.04)))), arm = smoothstep(.185, .235, ax).mul(smoothstep(1.15, 1.25, p.y)).toVar(), leg = smoothstep(1.0, .93, p.y).toVar(), swell = (x: any, a: number, b: number) => smoothstep(a, a + (b - a) * .32, x).mul(smoothstep(b, b - (b - a) * .32, x));
  const round = mix(mix(atan(ax, p.z.add(.015)).mul(6).add(p.y.sub(1.25).mul(9)), atan(p.z.add(.036), ax.sub(.112)).mul(3).add(p.y.mul(5.5)), leg), atan(p.z.add(.068), p.y.sub(1.455)).mul(3).add(ax.mul(7)), arm);
  const thick = mix(mix(swell(p.y, .93, 1.52), max(swell(p.y, .50, 1.02), swell(p.y, .05, .56)), leg), max(swell(ax, .17, .49), swell(ax, .44, .73)), arm), edge = mix(float(.90), float(.30), thick), s = sin(round.add(n.mul(1.15))).toVar();
  return vec3(smoothstep(edge, edge.add(.24), s), smoothstep(edge.add(.10), 1, s), mix(p.y, ax, arm));
});
/** The buddy as a suit: blue liquid metal with tiny pieces of technology drifting inside it. */
export function suitMaterial() {
  const m = new THREE.MeshStandardNodeMaterial({ side: THREE.FrontSide }), p = positionGeometry, flow = vec3(0, time.mul(.10), time.mul(.05)), S = strands().toVar(), vein = S.x, deep = S.y;
  const n = mx_noise_vec3(p.mul(7).add(flow)).mul(.10).add(mx_noise_vec3(p.mul(21).sub(flow.mul(3))).mul(stir.mul(.22).add(.035)));
  // dark woven armour skin between the strands
  const hx = (q: any) => { const r = vec3(q.x.add(q.z), q.y, 0), a = fract(r.x).sub(.5).abs(), b = fract(r.y.add(floor(r.x).mul(.5))).sub(.5).abs(); return max(a, b); }, near = smoothstep(3.2, 1.3, positionView.z.negate()).toVar(), weave0 = hx(p.mul(150)), rib = mix(float(.35), smoothstep(.36, .5, weave0), near);
  m.normalNode = normalView.add(n.mul(vein)).normalize(); m.metalness = 1; m.roughnessNode = mix(rib.mul(.22).add(.50), mx_noise_float(p.mul(9).add(flow)).mul(.08).add(.24), vein);
  const fres = pow(float(1).sub(max(dot(normalView, positionViewDirection), 0)), 3);
  m.colorNode = Fn(() => { const liquid = mix(mix(vec3(.016, .075, .28), vec3(.055, .27, .74), deep), vec3(.30, .68, 1), fres.mul(.55)), skin = mix(vec3(.044, .058, .084), vec3(.016, .021, .032), rib).add(vec3(.03, .07, .13).mul(fres)); return mix(skin, liquid, vein); })();
  // drifting bits: small cubes on a jittered grid, seen through the surface when the camera is near; from far away only the light that runs along the strands
  const bits = Fn(() => { const sum = float(0).toVar(); for (const [s, sp] of [[34, .5], [57, .8]]) { const q = p.mul(s).add(vec3(0, time.mul(-sp), 0)), c = floor(q), h = fract(sin(dot(c, vec3(12.99, 78.23, 37.72))).mul(43758.55)), f = fract(q).sub(.5), d = max(f.x.abs(), max(f.y.abs(), f.z.abs())); sum.addAssign(smoothstep(.17, .11, d).mul(smoothstep(.80, .86, h)).mul(sin(time.mul(2.2).add(h.mul(40))).mul(.4).add(.6))); } return vec3(.25, 1.25, 2.2).mul(sum.min(1)).mul(near).mul(stir.mul(1.6).add(1)); })();
  const pulse = sin(S.z.mul(9).sub(time.mul(2.6))).mul(.5).add(.5).pow(3).mul(.8).add(.2); m.emissiveNode = (bits as any).mul(vein).add(vec3(.010, .055, .15).mul(vein)).add(vec3(.02, .22, .62).mul(deep.pow(3)).mul(pulse).mul(stir.mul(1.8).add(.55))); void length;
  // under it: the walking clothes of somebody who only wanted to go hiking
  const edge = spread().toVar(), metal = smoothstep(.01, -.02, edge), rim = smoothstep(.10, .0, edge).mul(smoothstep(-.10, .0, edge)).mul(smoothstep(.001, .03, worn));
  const x = positionGeometry.x.abs(), y = positionGeometry.y, weave = sin(p.x.add(p.z).mul(900)).mul(sin(p.y.mul(900))).mul(.10).add(mx_noise_float(p.mul(30)).mul(.18)).add(1);
  const jacket = vec3(.17, .20, .15), trousers = vec3(.115, .10, .085), boots = vec3(.055, .032, .020), face = vec3(.35, .19, .125), cloth = mix(mix(mix(boots, trousers, smoothstep(.25, .27, y)), vec3(.03, .02, .015), smoothstep(.955, .965, y).mul(smoothstep(1.005, .995, y))), jacket, smoothstep(1.0, 1.005, y)).mul(weave), clothes = mix(cloth, face, smoothstep(.70, .71, x));
  {
    const wet = damp().toVar(), sand = grit().toVar(), hand = smoothstep(.70, .71, x).toVar(), F = fingers().mul(hand).toVar(), folds = mx_noise_vec3(p.mul(vec3(24, 15, 24))).mul(.34).add(mx_noise_vec3(p.mul(vec3(66, 44, 66))).mul(.20)).mul(wet.mul(.6).add(1));
    const skin = mix(clothes.mul(mx_noise_float(p.mul(vec3(260, 90, 420))).mul(.11).mul(closeUp()).add(1)).mul(F.y.mul(-.34).add(1)), vec3(.52, .33, .26), F.x.mul(.75)), human = mix(mix(clothes, skin, hand).mul(wet.mul(mix(float(-.50), float(-.10), hand)).add(1)), SAND, sand);
    m.colorNode = mix(human, m.colorNode as any, metal); m.metalnessNode = metal; m.roughnessNode = mix(mix(mix(mix(float(.92), float(.66), wet), mix(mix(float(.62), float(.46), wet), float(.28), F.x), hand), float(.95), sand), m.roughnessNode as any, metal);
    m.emissiveNode = mix(vec3(0), m.emissiveNode as any, metal).add(vec3(.2, 1.3, 2.6).mul(rim));
    m.normalNode = mix(normalView.add(mix(folds, pores().mul(F.x.mul(-.8).add(1)).add(vec3(F.y.mul(.35))), hand)), m.normalNode as any, metal).normalize();
  }
  return m;
}

/** strength of every light on the suit: grows with levels, and is the only light in the deep sea */
export const suitGlow = uniform(1);
/** 0 face free … 1 helmet closed. The metal flows up from the collar and hardens into plates. */
export const helmet = uniform(0);
const LO = 1.50, HI = 1.90;
/** every piece of armour: colour, roughness, metal, how much it glows, 1 = part of the helmet */
export const PLATES: Record<string, number[]> = { armor: [.040, .048, .064, .44, .82, 0, 0], armor2: [.40, .425, .46, .36, .45, 0, 0], armor3: [.46, .120, .020, .42, .40, 0, 0], glow: [.1, .5, .7, .4, 0, 2.0, 0], helm: [.040, .048, .064, .40, .82, 0, 1], helm2: [.40, .425, .46, .34, .45, 0, 1], helm3: [.46, .120, .020, .42, .40, 0, 1], helmglow: [.1, .5, .7, .4, 0, 2.2, 1], visor: [.006, .02, .05, .08, .55, 0, 1] };
/** seams, hatches, slats and scratches of the plates (tools/build_panels.py): red and green = leaning, blue = how open */ const none = new THREE.DataTexture(new Uint8Array([128, 128, 255, 255]), 1, 1); none.needsUpdate = true; export const panels = texture(none);
/** armour of our own design in dark plasma steel. Of the helmet only as much exists as the liquid metal has already formed */
function plates() {
  const P = varying(attribute('plate', 'vec4'), 'vPlate') as any, K = varying(attribute('kind', 'vec3'), 'vKind') as any, cap = K.z, glow = K.y;
  const m = new THREE.MeshStandardNodeMaterial(), p = positionGeometry, wear = mx_noise_float(p.mul(vec3(26, 26, 9))).mul(.5).add(mx_noise_float(p.mul(90)).mul(.25));
  const uv = attribute('uv', 'vec2'), line = panels.sample(uv).toVar(), plain = glow.greaterThan(.01).or(P.w.lessThan(.1)).select(0, 1), open = mix(float(1), line.b, plain), /* paint that came off at the rims of the panels shows bare metal */ chip = smoothstep(.50, .60, mx_noise_float(p.mul(58)).mul(.5).add(mx_noise_float(p.mul(210)).mul(.3)).add(smoothstep(.97, .90, line.b).mul(smoothstep(.45, .70, line.b)).mul(.16))).mul(plain).mul(smoothstep(.12, .3, P.x)).toVar();
  m.normalNode = (normalMap as any)(vec3(line.r, line.g, 1), T.vec2(plain)); m.metalnessNode = mix(K.x, float(.9), chip); m.roughnessNode = P.w.add(wear.mul(.16)).add(float(1).sub(open).mul(.35)); const edge = p.y.sub(mix(float(LO), float(HI), helmet)).add(mx_noise_float(p.mul(16).add(time.mul(.8))).mul(.05)), liquid = smoothstep(-.07, -.005, edge).mul(cap);
  m.colorNode = Fn(() => { Discard(spread().greaterThan(-.06)); Discard(edge.greaterThan(0).and(cap.greaterThan(.5))); return mix(mix(P.xyz.mul(wear.mul(.26).add(1)), vec3(.20, .205, .215), chip).mul(open.mul(open)), vec3(.05, .25, .75), liquid); })();
  const pulse = sin(time.mul(1.6).sub(p.y.mul(5))).mul(.12).add(.88); m.emissiveNode = mix(vec3(.10, .75, 1.6).mul(liquid).mul(1.2), vec3(.22, .95, 1.6).mul(glow).mul(suitGlow).mul(pulse).mul(stir.mul(.8).add(1)), glow.greaterThan(.01).select(1, 0)); return m;
}
/** the buddy's own heart, seen through the ring in the chest */
function core() { const m = new THREE.MeshStandardNodeMaterial({ roughness: .1, metalness: .2 }), n = mx_noise_float(positionGeometry.mul(34).add(vec3(0, time.mul(.5), time.mul(.3)))); m.colorNode = Fn(() => { Discard(spread().greaterThan(-.06)); return vec3(.02, .10, .35); })(); m.emissiveNode = mix(vec3(.03, .22, .9), vec3(.55, 1.7, 2.4), smoothstep(-.25, .45, n)).mul(suitGlow).mul(stir.mul(1.2).add(1)); return m; }
export function suitParts(): Record<string, THREE.Material> { return { suit: suitMaterial(), plates: plates(), core: core() }; }
