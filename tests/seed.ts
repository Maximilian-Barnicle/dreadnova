/** Chance that repeats: the parts of the game keep their own Math.random as soon as they load, so this has to be the first import of a test.   SEED=8 node tests/run.mjs … */
let s = Number(process.env.SEED ?? 7); Math.random = () => { s = s + 0x6D2B79F5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
export {};
