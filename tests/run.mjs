import { build } from 'esbuild'; import { spawnSync } from 'node:child_process';
await build({ entryPoints: ['tests/moves.ts'], bundle: true, platform: 'node', format: 'esm', outfile: 'node_modules/.tmp/moves.mjs', logLevel: 'error' });
process.exit(spawnSync('node', ['node_modules/.tmp/moves.mjs'], { stdio: 'inherit' }).status ?? 1);
