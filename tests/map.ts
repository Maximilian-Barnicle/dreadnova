import fs from 'node:fs'; import zlib from 'node:zlib'; import { readMap } from '../src/sim/terrain';
/** must be imported first: the ground needs the map */
{ const b = zlib.gunzipSync(fs.readFileSync('public/world/map.dn')); readMap(b.buffer.slice(b.byteOffset, b.byteOffset + b.length) as ArrayBuffer); }
