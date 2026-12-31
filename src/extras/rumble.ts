import { settings } from '../options';
/** Lets controllers and phones shake with the camera: k = how hard it was, 0..1. iPhones do not allow it to web pages. */
let last = 0, was = 0;
export function rumble(k: number, by: string) {
  k = Math.min(1, k * settings.rumble); const t = performance.now(); if (k < .12 || document.hidden || t - last < 90 && k < was * 1.2) return; last = t; was = k; const ms = Math.round(60 + k * 260);
  if (by === 'pad') { const g = navigator.getGamepads ? [...navigator.getGamepads()].find(p => p?.connected) : null; (g as any)?.vibrationActuator?.playEffect?.('dual-rumble', { duration: ms, strongMagnitude: k * k, weakMagnitude: k * .8 })?.catch?.(() => {}); }
  else if (by === 'touch') try { navigator.vibrate?.(Math.round(12 + k * k * 70)); } catch { /* not allowed */ }
}
