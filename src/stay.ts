import { every } from './files';
/** Keeps the game on the device (see public/sw.js): the second start needs almost no network. It begins when everything is there, so it never slows the first start down. */
export async function stay() {
  if (!import.meta.env.PROD || !('serviceWorker' in navigator) || location.protocol === 'dreadnova:' /* the program has every file already */) return; const abs = (u: string) => new URL(u, document.baseURI).href;
  try {
    await navigator.serviceWorker.register('sw.js'); const w = (await navigator.serviceWorker.ready).active, had = performance.getEntriesByType('resource').map(e => e.name).filter(n => n.startsWith(location.origin)), own = had.filter(n => n.includes('/assets/'));
    /* mine = every file of this version, had = those that this device has loaded */ w?.postMessage({ mine: [...every().map(abs), ...own], had, page: location.origin + location.pathname }); (window as any).STAY = 1; /* for the test */
  } catch (e) { console.warn('stay', e); /* private windows and old browsers: it loads as usual */ }
}
/** after trouble the next start asks the network again, in case a stored copy is broken (?reset does the same and more, see index.html) */
export const drop = async () => { try { await Promise.race([caches.delete('dreadnova'), new Promise(r => setTimeout(r, 800))]); } catch { /* there was nothing */ } };
