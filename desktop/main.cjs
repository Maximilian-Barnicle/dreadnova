/** Dreadnova as a program of its own. It is a window and nothing else: it shows the built game (folder `game`, see package.json) from its own files.
 *  The page inside knows nothing of Node, reaches no website, and may ask the system for nothing but the mouse. Settings and progress stay in %APPDATA%\Dreadnova. */
const { app, BrowserWindow, Menu, protocol, powerSaveBlocker, screen, session } = require('electron'), fs = require('node:fs'), path = require('node:path');
const GAME = path.join(__dirname, 'game'), HOME = 'dreadnova://game/', arg = n => app.commandLine.getSwitchValue(n), /** for the test: a picture and a report, then it closes by itself */ shot = arg('shot');
const TYPES = { html: 'text/html; charset=utf-8', js: 'text/javascript; charset=utf-8', css: 'text/css; charset=utf-8', json: 'application/json', webmanifest: 'application/manifest+json', wasm: 'application/wasm', webp: 'image/webp', png: 'image/png', jpg: 'image/jpeg', svg: 'image/svg+xml', woff2: 'font/woff2', mp3: 'audio/mpeg', glb: 'model/gltf-binary' };
/** the page runs its own scripts and loads its own files, whatever somebody might smuggle into it */
const RULES = "default-src 'self'; script-src 'self' 'unsafe-inline' 'wasm-unsafe-eval' blob:; worker-src 'self' blob:; style-src 'self' 'unsafe-inline'; img-src 'self' data: blob:; media-src 'self' data: blob:; font-src 'self' data:; connect-src 'self' data: blob:; object-src 'none'; frame-src 'none'; form-action 'none'; base-uri 'none'";

app.setName('Dreadnova'); if (process.platform === 'win32') app.setAppUserModelId('game.dreadnova');
/* laptops have two graphics cards: take the strong one */ app.commandLine.appendSwitch('force_high_performance_gpu');
/* music from the first second, without a click before it */ app.commandLine.appendSwitch('autoplay-policy', 'no-user-gesture-required');
app.commandLine.appendSwitch('disable-background-networking'); app.commandLine.appendSwitch('disable-component-update');
protocol.registerSchemesAsPrivileged([{ scheme: 'dreadnova', privileges: { standard: true, secure: true, supportFetchAPI: true, stream: true, codeCache: true } }]);

// ---- how the window was left
const FILE = () => path.join(app.getPath('userData'), 'window.json');
let state = { full: true, max: false, box: null }, win = null, refused = [];
const recall = () => { try { state = { ...state, ...JSON.parse(fs.readFileSync(FILE(), 'utf8')) }; } catch { /* the first start */ } const b = state.box; /* the screen on which it stood may be gone */ if (b && !screen.getAllDisplays().some(({ workArea: w }) => b.x + 80 < w.x + w.width && b.x + b.width - 80 > w.x && b.y >= w.y - 8 && b.y + 80 < w.y + w.height)) state.box = null; };
const remember = () => { if (shot || !win || win.isDestroyed()) return; state.full = win.isFullScreen(); if (!state.full) { state.max = win.isMaximized(); state.box = win.getNormalBounds(); } try { fs.mkdirSync(path.dirname(FILE()), { recursive: true }); fs.writeFileSync(FILE(), JSON.stringify(state)); } catch { /* a full disk must not keep anybody from playing */ } };

// ---- the files of the game
async function serve(q) {
  const u = new URL(q.url), file = path.normalize(path.join(GAME, decodeURIComponent(u.pathname === '/' ? '/index.html' : u.pathname)));
  if (u.host !== 'game' || !file.startsWith(GAME + path.sep)) return new Response('', { status: 403 });
  try { const b = await fs.promises.readFile(file), h = { 'content-type': TYPES[path.extname(file).slice(1)] ?? 'application/octet-stream', 'content-length': String(b.length), 'cache-control': 'no-cache', 'x-content-type-options': 'nosniff' }; if (file.endsWith('.html')) h['content-security-policy'] = RULES; return new Response(q.method === 'HEAD' ? null : b, { headers: h }); }
  catch { return new Response('', { status: 404 }); }
}

function open() {
  const S = session.defaultSession; protocol.handle('dreadnova', serve);
  /* no website, no download, no camera, no place, no notes: only holding the mouse, the whole screen, and copying the line with the settings */
  S.webRequest.onBeforeRequest((d, answer) => { const ok = /^(dreadnova:\/\/game\/|blob:dreadnova:|data:|devtools:)/.test(d.url); if (!ok) refused.push(d.url.slice(0, 120)); answer({ cancel: !ok }); });
  const MAY = ['pointerLock', 'fullscreen', 'keyboardLock', 'clipboard-read', 'clipboard-sanitized-write', 'screen-wake-lock']; S.setPermissionRequestHandler((_, what, answer) => answer(MAY.includes(what))); S.setPermissionCheckHandler((_, what) => MAY.includes(what)); S.on('will-download', e => e.preventDefault());
  /* the browser inside would fetch word lists for a spelling check */ S.setSpellCheckerEnabled(false); S.setSpellCheckerDictionaryDownloadURL(HOME + 'none/');
  recall(); const b = state.box; Menu.setApplicationMenu(null);
  win = new BrowserWindow({ title: 'Dreadnova', icon: path.join(GAME, 'icons', '512.png'), backgroundColor: '#14252b', show: false, fullscreen: !shot && state.full, width: b?.width ?? 1280, height: b?.height ?? 720, ...(b ? { x: b.x, y: b.y } : {}), useContentSize: !b, minWidth: 640, minHeight: 360, webPreferences: { nodeIntegration: false, contextIsolation: true, sandbox: true, webviewTag: false, spellcheck: false, devTools: !app.isPackaged } });
  const w = win.webContents; if (!state.full && state.max && !shot) win.maximize(); win.once('ready-to-show', () => win.show());
  w.setWindowOpenHandler(() => ({ action: 'deny' })); for (const n of ['will-navigate', 'will-redirect']) w.on(n, (e, u) => { if (!(u ?? e.url).startsWith(HOME)) e.preventDefault(); }); w.on('will-attach-webview', e => e.preventDefault());
  /* Alt+Enter as in every game, and F11 as in every browser */ w.on('before-input-event', (e, k) => { if (k.type !== 'keyDown' || k.isAutoRepeat || !(k.key === 'Enter' && k.alt && !k.control || k.key === 'F11')) return; e.preventDefault(); win.setFullScreen(!win.isFullScreen()); });
  /* whoever plays with a controller touches neither mouse nor keys: the screen must stay on */ let awake = -1; const stay = on => { if (on && awake < 0) awake = powerSaveBlocker.start('prevent-display-sleep'); else if (!on && awake >= 0) { powerSaveBlocker.stop(awake); awake = -1; } }; win.on('focus', () => stay(true)); win.on('blur', () => stay(false)); win.on('minimize', () => stay(false));
  let late = 0; for (const n of ['enter-full-screen', 'leave-full-screen', 'resize', 'move', 'maximize', 'unmaximize']) win.on(n, () => { clearTimeout(late); late = setTimeout(remember, 400); }); win.on('close', () => { tell('close'); clearTimeout(late); remember(); S.flushStorageData(); /* gone at once, whatever the graphics card still has to do */ win.hide(); });
  /* and if something hangs while everything is put away, the program ends all the same: one that nobody sees would keep the next start from working */ win.on('closed', () => { win = null; tell('closed'); S.flushStorageData(); setTimeout(() => app.exit(0), 3000); });
  /* the page died, for example because the graphics driver was updated: start it again, the game itself then takes a lighter level */ let fell = 0; w.on('render-process-gone', (_, d) => { if (d.reason === 'clean-exit') return; if (fell++ < 3) setTimeout(() => win && !win.isDestroyed() && w.reload(), 500); else app.exit(1); });
  w.setVisualZoomLevelLimits(1, 1).catch(() => {}); const begin = async () => { /* the test begins with a saved game, because the first scene is dark for a while */ if (shot && arg('save')) { await win.loadURL(HOME + 'icons/32.png'); await w.executeJavaScript(`localStorage.getItem('dn-save') ?? localStorage.setItem('dn-save', JSON.stringify({ v: 2, suit: true, rank: 1, tow: 0, reached: [4, 5, 6, 7, 8, 9, 10], at: ${+arg('save')}, seen: { nine: 1, tow: 1 }, school: -1, tips: [] }))`); } await win.loadURL(HOME + 'index.html' + (arg('ask') ? '?' + arg('ask') : '')); }; void begin(); if (shot) void look(w).catch(e => { fs.writeFileSync(shot + '.json', JSON.stringify({ error: String(e?.stack ?? e) })); app.exit(1); });
}

/** the test wants to know how long closing takes */ const tell = what => { if (shot) try { fs.appendFileSync(shot + '-end.txt', `${what} ${Date.now()}\n`); } catch { /* no matter */ } };
/** Dreadnova.exe --shot=C:\somewhere\picture : waits until the game is ready, keeps pictures of the menu and of the game and a report, and closes. See .github/workflows/windows.yml */
async function look(w) {
  const t0 = Date.now(), log = [], began = process.getCreationTime?.() ?? t0, ask = s => w.executeJavaScript(s, true), rest = s => new Promise(r => setTimeout(r, s * 1000)), keep = async n => fs.writeFileSync(`${shot}-${n}.png`, (await w.capturePage()).toPNG()); w.on('console-message', e => { if (e.level === 'error' || e.level === 'warning') log.push(e.message.slice(0, 300)); });
  while (!await ask('!!window.ready').catch(() => false)) { if (Date.now() - t0 > 6e5) { await keep('stuck'); throw new Error('not ready after ten minutes: ' + log.join(' | ')); } await rest(1); } const ready = Date.now() - t0;
  await rest(12); await keep('menu'); const r = await ask(`(async () => { const n = +(localStorage.getItem('dn-shot') ?? 0) + 1; localStorage.setItem('dn-shot', n); let web = 'refused'; try { await fetch('https://example.com/'); web = 'REACHED'; } catch {} return { starts: n, settings: localStorage.getItem('mt-settings'), gpu: !!navigator.gpu, backend: window.G?.renderer?.backend?.isWebGPUBackend ? 'webgpu' : 'webgl', level: window.G?.info?.().level ?? '', size: [innerWidth, innerHeight], node: [typeof require, typeof process, typeof module].join(), web, pads: typeof navigator.getGamepads, secure: isSecureContext, buttons: [...document.querySelectorAll('#body button')].map(b => b.textContent) }; })()`);
  await ask(`[...document.querySelectorAll('#body button')][0].click()`); for (let i = 0; i < 120 && !await ask(`document.getElementById('screen').hidden`); i++) await rest(1); const playing = await ask(`document.getElementById('screen').hidden`); await rest(+arg('play') || 15); await keep('game');
  const was = win.isFullScreen(), press = async () => { for (const type of ['keyDown', 'keyUp']) w.sendInputEvent({ type, keyCode: 'Enter', modifiers: ['alt'] }); await rest(2.5); return win.isFullScreen(); }, full = [was, await press(), await press()];
  fs.writeFileSync(shot + '.json', JSON.stringify({ version: app.getVersion(), electron: process.versions.electron, chrome: process.versions.chrome, system: `${process.platform} ${process.getSystemVersion()}`, began, ready, ...r, playing, full, refused, card: app.getGPUFeatureStatus(), log: log.slice(0, 30) }, null, 2)); session.defaultSession.flushStorageData(); await rest(.5); /* the same way out as the button in the menu */ tell('asked'); void ask('window.close()').catch(() => {}); /* without a graphics card one picture takes many seconds, and the page answers only between two of them */ setTimeout(() => { tell('gave up'); app.exit(3); }, 240e3);
}

if (!app.requestSingleInstanceLock()) app.quit(); else { app.on('second-instance', () => { if (win) { if (win.isMinimized()) win.restore(); win.focus(); } }); app.on('window-all-closed', () => app.quit()); void app.whenReady().then(open); }
