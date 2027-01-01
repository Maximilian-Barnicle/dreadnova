/** The size of the window, remembered. Many parts ask for it in every picture, and each time the browser would first have to lay out the whole page again. Import it before everything else. */
for (const k of ['innerWidth', 'innerHeight'] as const) {
  const d = Object.getOwnPropertyDescriptor(window, k); if (!d?.get || !d.configurable) continue; let v = 0, at = -1e9;
  /* some phones tell the new size a little late after they were turned: so it is never older than half a second */ Object.defineProperty(window, k, { configurable: true, enumerable: true, set: d.set, get: () => { const t = performance.now(); if (!v || t - at > 500) { at = t; v = d.get!.call(window); } return v; } });
  addEventListener('resize', () => { v = 0; }, true);
}
export {};
