import { Sound } from '../src/audio';
/** only for making films: renders logged sound calls to a wav file with the game's engine */
(window as any).mix = async (L: [number, string, unknown[], boolean, boolean][], sec: number) => {
  const c = new OfflineAudioContext(2, Math.ceil(sec * 48000), 48000), s = new Sound(); s.at = 0; s.build(c); s.out.gain.value = 1; await s.load(); for (const w of ['undertow', 'colossus']) { await s.bossReady(w); await s.music!.load(w); } await s.speak(new URLSearchParams(location.search).get('lang') ?? 'en'); for (const e of L) if (e[1] === 'voice') await s.learn(e[2][0] as string);
  for (const [t, n, a, suit, hall] of L) { if (t > sec) break; s.at = t; s.suited = suit; s.inHall = hall; if (n === 'music') { s.music!.load((a[1] as string) ?? 'colossus'); s.music!.set(a[0] as any); } else (s as any)[n](...a); }
  const b = await c.startRendering(), n = b.length, d = new DataView(new ArrayBuffer(44 + n * 4)), w = (o: number, t: string) => [...t].forEach((x, i) => d.setUint8(o + i, x.charCodeAt(0))); w(0, 'RIFF'); d.setUint32(4, 36 + n * 4, true); w(8, 'WAVEfmt '); d.setUint32(16, 16, true); d.setUint16(20, 1, true); d.setUint16(22, 2, true); d.setUint32(24, 48000, true); d.setUint32(28, 192000, true); d.setUint16(32, 4, true); d.setUint16(34, 16, true); w(36, 'data'); d.setUint32(40, n * 4, true);
  const x = b.getChannelData(0), y = b.getChannelData(1); for (let i = 0; i < n; i++) { d.setInt16(44 + i * 4, Math.max(-1, Math.min(1, x[i])) * 32767, true); d.setInt16(46 + i * 4, Math.max(-1, Math.min(1, y[i])) * 32767, true); }
  const u = new Uint8Array(d.buffer); let r = ''; for (let i = 0; i < u.length; i += 32768) r += String.fromCharCode(...u.subarray(i, i + 32768)); return btoa(r);
};
