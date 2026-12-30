import { defineConfig } from 'vite';
import { execSync } from 'node:child_process';
// the page that shows what went wrong names the exact version
let version = (process.env.GITHUB_SHA ?? 'dev').slice(0, 7); try { version = execSync('git rev-parse --short=7 HEAD', { stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch { /* built without git */ }
export default defineConfig({ base: './', define: { __VERSION__: JSON.stringify(version) }, build: { target: 'es2022', chunkSizeWarningLimit: 6000, assetsInlineLimit: 0 }, server: { host: true } });
