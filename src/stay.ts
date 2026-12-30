import { every } from './files';
/** Keeps the game on the device (see public/sw.js): the second start needs almost no network. It begins when everything is there, so it never slows the first start down. */
export async function stay() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return; const abs = (u: string) => new URL(u, document.baseURI).href;
  try {
    await navigator.serviceWorker.register('sw.js'); const w = (await navigator.serviceWorker.ready).active, had = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.startsWith(location.origin)), own = had.filter(n => n.includes('/assets/'));
    /* mine = every file of this version, had = those that this device has loaded */ w?.postMessage({ mine: [...every().map(abs), ...own], had, page: location.origin + location.pathname }); (window as any).STAY = 1; /* for the test */
  } catch (e) { console.warn('stay', e); /* private windows and old browsers: it loads as usual */ }
}
/** ?reset in the address: takes everything off the device again, in case a copy is broken */
export async function leave() { try { for (const r of await navigator.serviceWorker?.getRegistrations() ?? []) await r.unregister(); for (const k of await caches.keys()) await caches.delete(k); } catch { /* there was nothing */ } }
