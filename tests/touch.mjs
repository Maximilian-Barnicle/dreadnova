// real touch events on the built game: stick, jump, swipe up on jump (flip), view switch, fire, plus a fake controller
import { chromium } from 'playwright-core';
const base = process.env.BASE ?? 'http://localhost:5199/index.html';
const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
let bad = 0; const ok = (n, v, x = '') => { console.log(v ? 'ok  ' : 'FAIL', n, x); if (!v) bad++; };
const open = async (o, q) => { const c = await b.newContext(o), p = await c.newPage(); p.on('pageerror', e => { ok('no page error', false, e.message); }); p.on('console', m => { if (m.type() === 'error' && !/404/.test(m.text())) console.log('console', m.text().slice(0, 200)); }); await p.addInitScript(q => { localStorage.setItem('mt-settings', JSON.stringify({ quality: q })); }, q); await p.goto(base + '?webgl'); await p.waitForFunction('window.ready', null, { timeout: 60000 }); await p.evaluate('G.clothe()'); return p; };
await Promise.all([(async () => {
  const p = await open({ viewport: { width: 320, height: 200 }, hasTouch: true, isMobile: true }, 'phone'), cdp = await p.context().newCDPSession(p), T = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts });
  const mid = async id => { const r = await p.locator('#' + id).boundingBox(); return { x: r.x + r.width / 2, y: r.y + r.height / 2 }; };
  await p.evaluate(`G.play();G.me.teleport(-14,4,30);G.log=[];const o=G.me.w.emit.bind(G.me.w);G.me.w.emit=e=>{G.log.push(e.t+(e.name?':'+e.name:'')+(e.fp!==undefined?':'+e.fp:''));o(e)}`); await p.waitForTimeout(1500);
  await T('touchStart', [{ x: 60, y: 140, id: 1 }]); await T('touchMove', [{ x: 60, y: 90, id: 1 }]); await p.waitForTimeout(1500); ok('stick moves the hero', await p.evaluate('G.me.speed') > 2, (await p.evaluate('G.me.speed')).toFixed(1));
  const j = await mid('tJump'); await T('touchStart', [{ x: 60, y: 90, id: 1 }, { ...j, id: 2 }]); await p.waitForTimeout(150); await T('touchEnd', [{ x: 60, y: 90, id: 1 }]); await p.waitForTimeout(2500); ok('jump button', (await p.evaluate('G.log')).includes('jump')); await T('touchEnd', []);
  const v = await mid('tView'); await p.evaluate('G.log.length=0'); await T('touchStart', [{ ...v, id: 3 }]); await p.waitForTimeout(60); await T('touchEnd', []); await p.waitForTimeout(1200); ok('view switch button', (await p.evaluate('G.me.fp')) === true);
  const f = await mid('tFire'); await p.evaluate('G.log.length=0'); await T('touchStart', [{ ...f, id: 4 }]); await p.waitForTimeout(1200); await T('touchEnd', []); ok('fire button', (await p.evaluate('G.log')).includes('shot'));
  const w = await mid('tPower'); await p.evaluate('G.log.length=0;G.guns.heat=.8;G.guns.locked=0'); await p.evaluate(`(()=>{const e=document.elementFromPoint(${w.x},${w.y});for(const n of ['pointerdown','pointerup'])e.dispatchEvent(new PointerEvent(n,{bubbles:true,cancelable:true,pointerId:55,pointerType:'touch',clientX:${w.x},clientY:${w.y}}))})()`); await p.waitForTimeout(1500); ok('power button: heat blast', (await p.evaluate('G.log')).includes('blast'), JSON.stringify(await p.evaluate('G.log.slice(0,6)')));
})(), (async () => {
  const p = await open({ viewport: { width: 320, height: 200 } }, 'phone');
  await p.evaluate(`window.pad={connected:true,mapping:'standard',index:0,axes:[0,0,0,0],buttons:Array.from({length:17},()=>({pressed:false,value:0}))};navigator.getGamepads=()=>[pad];window.dispatchEvent(new Event('gamepadconnected'));G.play();G.me.teleport(-14,4,30)`); await p.evaluate('G.run(.5)');
  const r = await p.evaluate(`(()=>{const L=[],o=G.me.w.emit.bind(G.me.w);G.me.w.emit=e=>{L.push(e.t+(e.name?':'+e.name:''));o(e)};const press=(b,s=.1)=>{pad.buttons[b]={pressed:true,value:1};G.run(s);pad.buttons[b]={pressed:false,value:0};G.run(.1)};pad.axes[1]=-1;G.run(1);const sp=G.me.speed;press(0);const jump=L.includes('jump');G.run(1.2);pad.axes[1]=0;G.run(.8);const all={};for(let i=0;i<16;i++){if(i===9)continue;const fp=G.me.fp,st=G.me.stance;L.length=0;press(i);all[i]=[...new Set(L)].join(' ')+(G.me.fp!==fp?' VIEW':'')+(G.me.stance!==st?' '+G.me.stance:'');G.run(.9)}return{sp,jump,all}})()`);
  ok('controller stick', r.sp > 4, r.sp.toFixed(1)); ok('controller jump', r.jump); console.log(JSON.stringify(r.all));
  // keyboard
  await p.evaluate('pad.connected=false;navigator.getGamepads=()=>[];G.me.setFp(false);G.me.teleport(-14,4,30);G.run(.5)'); await p.keyboard.down('KeyW'); const k = await p.evaluate('G.run(1);G.me.speed'); await p.keyboard.up('KeyW'); ok('keyboard W', k > 3, k.toFixed(1));
})()]);
await b.close(); console.log(bad ? bad + ' failed' : 'all passed'); process.exit(bad ? 1 : 0);
