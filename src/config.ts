/** One place for names, numbers that shape the feel, and quality levels. */
export const TITLE = 'DREADNOVA';

export const MOVE = {
  gravity: 22, fallMul: 1.18, cutMul: 2.3, maxFall: 42, float: .55,
  walk: 3.2, run: 7.6, sprint: 10.8, crouch: 3.0, prone: 1.5, swim: 5,
  fpWalk: 3.4, fpRun: 6.4, fpCrouch: 2.8, fpJump: 8.8,
  accel: 42, steer: 60, decel: 34, skid: 30, stopTurn: 56, airAccel: 24, turn: 14,   // speeding up, changing direction, braking from a run and from a sprint, the first half of a half turn
  jumps: [12.3, 14, 16.5],           // first, second and third jump of a chain
  human: { jumps: [10.2, 11.4], run: 6.2, sprint: 8.6, dive: 9.5, diveUp: 3.6, slideFlat: 10, slideRun: 3.8 },   // before he has the suit: two jumps in a row, and a dive that ends in a roll
  /** the arc of a jump: strong up, a clear hang at the top while the button is held, quick down again */ rise: 31, hang: 10.5, soft: 18, drop: 36, cut: 66, hangFrom: 2, hangTo: 5.5,
  squat: 3,                          // steps he gathers strength before a jump on the spot
  chainWindow: 0.3, coyote: 0.14, buffer: 0.16,
  flipUp: 14.6, flipRunUp: 12, longUp: 8.6, longSpeed: 14.5,
  diveSpeed: 13, diveUp: 4.6, rollSpeed: 10.5, rollTime: 0.55, rollUp: .70,
  slideBoost: 3, slideFlat: 14, slideFriction: 5.2, slideMax: 25, slideMin: 2.8, slideRun: 5.2,   // on flat ground it is short, downhill it goes on and on; with the stick pushed he comes up running
  wallFall: 2.8, wallOut: 8.8, wallUp: 11, hardLand: 21,
};

/** Kicks. Seconds: `len` the whole move, `hit` the foot arrives, `till` it has passed, `free` he may run on, `next` the button counts again. Then how hard, how much it hurts, how far it reaches and how wide (1 = straight ahead, -2 = all around) */
export const KICK = {
  snap: { len: .46, hit: .085, till: .18, free: 0, next: .34, power: 17, dmg: 10, reach: 2.4, wide: .35, lift: .36 },       // first person: straight ahead, right and left in turn
  axe: { len: .62, hit: .19, till: .30, free: 0, next: .48, power: 21, dmg: 22, reach: 2.6, wide: .20, lift: .55 },         // first person, the third in a row: the heel comes down from above
  round: { len: .46, hit: .09, till: .17, free: .27, next: .24, power: 17, dmg: 8, reach: 2.2, wide: .10, lift: .38 },      // on the spot; a short step towards the target comes with it
  spin: { len: .62, hit: .15, till: .30, free: .42, next: .46, power: 22, dmg: 14, reach: 2.4, wide: -2, lift: .42 },       // the second one: a whole turn, everything around him flies
  fly: { len: .60, hit: .07, till: .60, free: 0, next: .40, power: 20, dmg: 12, reach: 2.1, wide: .25, lift: .46 },         // out of the run, or while he still rises
  stomp: { len: .44, hit: .11, till: 9, free: .20, next: 9, power: 18, dmg: 16, reach: 1.5, wide: .30, lift: -1 },         // straight down; `len` and `free` count from the ground
  step: .10, chain: .80, hop: 5.2, speed: 9.5, down: 22, bounce: 12.3, ring: 2.7, human: { power: .5, down: 15, bounce: 9 },
};

export const GUN = {
  third: { dmg: 7, rate: 6.5, speed: 95, spread: 0.028, heat: 0.026 },
  first: { dmg: 24, rate: 8, speed: 160, spread: 0.0022, heat: 0.036 },
  /** the great star: seconds until it is full, the least that flies at all, its damage in third person, how much of it reaches everything within `radius`, its first and its top speed, how hard it throws him back */
  charge: { dmg: 210, heat: 0.3, time: 0.95, least: 0.25, third: 0.5, around: 0.45, radius: 5.5, slow: 62, speed: 150, faster: 190, back: 3.2 },
  bounce: { dmg: 45, speed: 85, bounces: 5, heat: 0.16 },
  fan: { dmg: 20, shots: 7, arc: 0.3, heat: 0.24 },
  blast: { dmg: 40, perHeat: 160, radius: 10, minHeat: 0.2, push: 17 },
  coolDelay: 0.45, cool: 0.42, overheat: 1.3,
};

export const SWITCH_TIME = 0.22;

export type QualityName = 'lite' | 'phone' | 'low' | 'medium' | 'high' | 'ultra' | 'melt';
export interface Quality { scale: number; shadow: number; shadowRange: number; cascades: number; grass: number; grassRange: number; trees: number; bloom: boolean; ao: boolean; detail: number; drops: number; reach: number; most: number; cells: number; near: number }
export const QUALITY: Record<QualityName, Quality> = {
  /** the emergency level: taken by itself after the picture was lost */
  lite:   { scale: 1.1,  shadow: 512,  shadowRange: 70,  cascades: 2, grass: 5000,   grassRange: 15, trees: 0.4, bloom: false, ao: false, detail: 0, drops: 50, reach: 280, most: 2000, cells: 20, near: 0.8 },
  phone:  { scale: 2.0,  shadow: 1024, shadowRange: 110, cascades: 2, grass: 13000,  grassRange: 21, trees: 0.6, bloom: false, ao: false, detail: 0, drops: 90, reach: 420, most: 3600, cells: 24, near: 1.0 },
  low:    { scale: 1.0,  shadow: 1024, shadowRange: 130, cascades: 2, grass: 20000,  grassRange: 26, trees: 0.8, bloom: false, ao: false, detail: 0, drops: 120, reach: 520, most: 5000, cells: 32, near: 1.1 },
  medium: { scale: 1.25, shadow: 1536, shadowRange: 160, cascades: 3, grass: 42000,  grassRange: 34, trees: 1,   bloom: true,  ao: false, detail: 1, drops: 200, reach: 850, most: 12000, cells: 48, near: 1.25 },
  high:   { scale: 1.5,  shadow: 2048, shadowRange: 200, cascades: 3, grass: 90000,  grassRange: 48, trees: 1,   bloom: true,  ao: true,  detail: 1, drops: 320, reach: 1150, most: 20000, cells: 48, near: 1.6 },
  ultra:  { scale: 2.0,  shadow: 3072, shadowRange: 260, cascades: 3, grass: 200000, grassRange: 70, trees: 1,   bloom: true,  ao: true,  detail: 1, drops: 500, reach: 1500, most: 34000, cells: 64, near: 2.0 },
  melt:   { scale: 3.0,  shadow: 4096, shadowRange: 340, cascades: 3, grass: 600000, grassRange: 120, trees: 1, bloom: true,  ao: true,  detail: 1, drops: 900, reach: 2200, most: 70000, cells: 64, near: 3.0 },
};
