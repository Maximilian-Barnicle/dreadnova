import fs from 'node:fs'; import { readMap } from '../src/sim/terrain';
/** must be imported first: the ground needs the map */
await readMap(fs.readFileSync('public/world/map.json', 'utf8'));
