/** One place for names, numbers that shape the feel, and quality levels. */
/** working title only: the real name is not chosen yet */
export const TITLE = 'Mountain Test';

export const MOVE = {
  gravity: 26, fallMul: 1.35, cutMul: 2.3, maxFall: 42,
  walk: 3.2, run: 7.6, sprint: 10.8, crouch: 3.0, prone: 1.5, swim: 5,
  fpWalk: 3.4, fpRun: 6.4, fpCrouch: 2.8, fpJump: 8.2,
  accel: 62, decel: 48, airAccel: 24, turn: 14,
  jumps: [9.6, 11.2, 13.4],           // first, second and third jump of a chain
  chainWindow: 0.3, coyote: 0.13, buffer: 0.15,
  flipUp: 13.8, flipRunUp: 11.2, longUp: 8.2, longSpeed: 14.5,
  diveSpeed: 13, diveUp: 4.6, rollSpeed: 10.5, rollTime: 0.55,
  slideBoost: 3, slideFriction: 5.2, slideMax: 25, slideMin: 2.8,
  wallFall: 2.8, wallOut: 8.8, wallUp: 11, hardLand: 21,
};

export const GUN = {
  third: { dmg: 7, rate: 6.5, speed: 95, spread: 0.028, heat: 0.026 },
  first: { dmg: 24, rate: 8, speed: 190, spread: 0.0022, heat: 0.036 },
  charge: { dmg: 130, speed: 220, heat: 0.3, time: 0.75 },
  bounce: { dmg: 45, speed: 85, bounces: 5, heat: 0.16 },
  fan: { dmg: 20, shots: 7, arc: 0.3, heat: 0.24 },
  blast: { dmg: 40, perHeat: 160, radius: 10, minHeat: 0.2, push: 17 },
  coolDelay: 0.45, cool: 0.42, overheat: 1.3,
};

export const SWITCH_TIME = 0.22;

export type QualityName = 'phone' | 'low' | 'medium' | 'high' | 'ultra' | 'melt';
export interface Quality { scale: number; shadow: number; shadowRange: number; grass: number; grassRange: number; trees: number; bloom: boolean; ao: boolean; detail: number; drops: number }
export const QUALITY: Record<QualityName, Quality> = {
  phone:  { scale: 1.0,  shadow: 1024, shadowRange: 34, grass: 7000,   grassRange: 26, trees: 0.6, bloom: false, ao: false, detail: 0, drops: 90 },
  low:    { scale: 1.0,  shadow: 1024, shadowRange: 38, grass: 12000,  grassRange: 32, trees: 0.8, bloom: false, ao: false, detail: 0, drops: 120 },
  medium: { scale: 1.25, shadow: 2048, shadowRange: 46, grass: 30000,  grassRange: 44, trees: 1,   bloom: true,  ao: false, detail: 1, drops: 200 },
  high:   { scale: 1.5,  shadow: 2048, shadowRange: 60, grass: 70000,  grassRange: 60, trees: 1,   bloom: true,  ao: true,  detail: 1, drops: 320 },
  ultra:  { scale: 2.0,  shadow: 4096, shadowRange: 80, grass: 160000, grassRange: 80, trees: 1,   bloom: true,  ao: true,  detail: 1, drops: 500 },
  melt:   { scale: 3.0,  shadow: 8192, shadowRange: 110, grass: 600000, grassRange: 120, trees: 1, bloom: true,  ao: true,  detail: 1, drops: 900 },
};
