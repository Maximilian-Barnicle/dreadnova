// npm start: the program on this computer without packing it. The built game is linked in as the folder `game`
import fs from 'node:fs'; import path from 'node:path'; import { spawn } from 'node:child_process'; import electron from 'electron';
const here = import.meta.dirname, dist = path.join(here, '..', 'dist'), link = path.join(here, 'game'); if (!fs.existsSync(path.join(dist, 'index.html'))) { console.error('Build the game first: npm run game'); process.exit(1); }
fs.rmSync(link, { force: true, recursive: true }); fs.symlinkSync(dist, link, 'junction'); spawn(electron, [here, ...process.argv.slice(2)], { stdio: 'inherit' }).on('exit', c => process.exit(c ?? 0));
