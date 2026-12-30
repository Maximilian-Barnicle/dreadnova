import type { QualityName } from './config';
import type { Lang } from './i18n';
export const ACTIONS = ['forward', 'backward', 'left', 'right', 'jump', 'crouch', 'prone', 'dive', 'flip', 'roll', 'kick', 'sprint', 'view', 'fire', 'zoom', 'charge', 'bounce', 'fan', 'blast', 'guard'] as const; export type Action = typeof ACTIONS[number];
export const DEFAULT_KEYS: Record<Action, string> = { forward: 'KeyW', backward: 'KeyS', left: 'KeyA', right: 'KeyD', jump: 'Space', crouch: 'KeyC', prone: 'KeyZ', dive: 'KeyX', flip: 'KeyG', roll: 'KeyB', kick: 'KeyF', sprint: 'ShiftLeft', view: 'KeyV', fire: 'Mouse0', zoom: 'Mouse2', charge: 'KeyE', bounce: 'KeyX', guard: 'KeyQ', fan: 'KeyT', blast: 'KeyR' };
export interface Settings { lang: Lang; quality: QualityName; sens: number; invert: boolean; assist: boolean; volume: number; /** loudness of the spoken lines, 0..1 */ voices: number; subs: boolean; shake: number; calm: boolean; fps: boolean; keys: Record<Action, string> }
const touch = matchMedia('(pointer: coarse)').matches;
export const settings: Settings = { lang: navigator.language?.startsWith('de') ? 'de' : 'en', quality: touch ? 'phone' : 'medium', sens: 1, invert: false, assist: true, volume: .7, voices: 1, subs: true, shake: 1, calm: matchMedia('(prefers-reduced-motion: reduce)').matches, fps: false, keys: { ...DEFAULT_KEYS } };
try { const s = JSON.parse(localStorage.getItem('mt-settings') ?? '{}'); if (s.keys && !s.keys.guard && s.keys.bounce === 'KeyQ') delete s.keys.bounce; Object.assign(settings, s, { keys: { ...DEFAULT_KEYS, ...s.keys } }); } catch { /* storage can be blocked */ }
export const save = () => { try { localStorage.setItem('mt-settings', JSON.stringify(settings)); } catch { /* fine */ } }; export const isTouch = touch;
