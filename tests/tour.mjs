// takes pictures of many situations. usage: node tests/tour.mjs [names,comma] [quality] [w] [h] [query]
import { chromium } from 'playwright-core';
const only = process.argv[2] && process.argv[2] !== 'all' ? process.argv[2].split(',') : null, quality = process.argv[3] ?? 'medium', w = +(process.argv[4] ?? 960), h = +(process.argv[5] ?? 540), query = process.argv[6] ?? 'webgl&all', base = process.env.BASE ?? 'http://localhost:5199/index.html';
const key = (k, on = 1) => `G.inp.stick.y=${on};`;
const go = (x, z, yaw, pitch, up = .1, s = .6) => `G.me.teleport(${x},G.surface(${x},${z})+${up},${z});G.cam(${yaw},${pitch});G.run(${s});`;
const S = {
  s0: `G.cam(-2.0,-.04);G.run(1)`, s1: `G.me.teleport(-440,G.surface(-440,-322)+.1,-322);G.cam(-2.6,-.05);G.run(1.2)`, s2: go(-133, -51, -2.3, 0, .1, .5) + `G.run(2.9)`, s3: `G.run(3.4)`, s4: `G.run(1.1)`, s5: `G.run(2.6)`,
  w1: go(-458, -352, -2.0, .02), w2: go(-458, -352, -.75, .04), w3: go(-400, -78, -1.4, -.12), w4: go(20, -60, .25, .02), w5: go(30, 62, 3.0, -.1), w6: go(-110, -560, .5, .16), w7: go(210, -900, 3.1, -.12), w8: go(-160, -640, 0, .3), w9: go(420, 30, -.4, .02), w10: go(-1200, -4300, -2.6, -.12), w11: go(1500, 1900, .2, .1), w12: go(-160, -700, 3.14, -.15),
  start: `G.run(.6)`, menu: `G.menu()`,
  run: `G.me.teleport(6,3,40);G.cam(0,-.08);G.inp.stick.y=1;G.run(1.3)`,
  slide: `G.me.teleport(-14,4,30);G.cam(0,-.12);G.inp.stick.y=1;G.run(1,t=>{if(t>.6&&t<.62)G.inp.once.add('crouch')})`,
  dive: `G.me.teleport(-14,4,30);G.cam(.5,-.1);G.inp.stick.y=1;G.run(.92,t=>{if(t>.5&&t<.52)G.inp.once.add('jump');if(t>.7&&t<.72)G.inp.once.add('dive')})`,
  prone: `G.me.teleport(-14,4,30);G.cam(.8,-.25);G.run(1.2,t=>{if(t>.4&&t<.42)G.inp.once.add('prone');G.inp.stick.y=t>.6?.7:0})`,
  flip: `G.me.teleport(-14,4,30);G.cam(.9,-.05);G.inp.stick.y=1;G.run(.86,t=>{if(t>.5&&t<.52)G.inp.once.add('flip')})`,
  ledge: `G.me.teleport(-3,2.4,-13);G.cam(.5,.05);G.run(1.1,t=>{G.inp.stick.y=1;const s=Math.sin(-.5),c=Math.cos(-.5);if(t>.3&&t<.32)G.inp.once.add('jump')})`,
  aim: `G.me.teleport(8,3,41);G.cam(-.35,-.08);G.run(.7,t=>{G.inp.touchHeld.add('fire')});G.inp.touchHeld.clear()`,
  fp: `G.me.teleport(8,3,41);G.cam(-.32,-.10);G.me.setFp(true);G.run(.8)`,
  fpfire: `G.me.teleport(8,3,41);G.cam(-.32,-.10);G.me.setFp(true);G.run(.62,t=>{if(t>.4)G.inp.touchHeld.add('fire')});G.inp.touchHeld.clear()`,
  blast: `G.me.teleport(8.5,3,38.5);G.cam(-.55,-.12);G.me.setFp(true);G.guns.heat=.9;G.run(.5,t=>{if(t>.38&&t<.4)G.inp.once.add('blast')})`,
  charge: `G.me.teleport(8,3,41);G.cam(-.2,.1);G.me.setFp(true);G.run(1.0,t=>{if(t>.3)G.inp.touchHeld.add('charge')});G.inp.touchHeld.clear()`,
  buddy: `G.me.teleport(6,3,44);G.cam(0,0);G.run(1.4);{const b=G.buddy.root.position,c=G.camera;c.position.set(b.x-.35,b.y+.12,b.z-1.5);c.lookAt(b.x+.12,b.y-.05,b.z);c.fov=48;c.updateProjectionMatrix()}`,
  armdbg: `G.me.teleport(8,3,41);G.cam(-.2,.0);G.me.setFp(true);G.run(1.0);console.warn(JSON.stringify(G.hero.arms.map(a=>[a.up,a.lo,a.hand].map(b=>{const v=b.getWorldPosition(b.position.clone());G.camera.worldToLocal(v);return v.toArray().map(x=>+x.toFixed(2))}))))`,
  post: `G.me.teleport(-9,3.2,34);G.cam(-.32,.03);G.inp.stick.y=1;G.run(1.05,t=>{if(t>.8&&t<.82)G.inp.once.add('jump')})`,
  settings: `G.menu();document.querySelectorAll('#body button')[1].click()`,
  helmet: `G.me.teleport(6,3,44);G.run(.4);G.me.setFp(true);G.run(.3);{const c=G.camera,p=G.me.p;G.hero.model.traverse(o=>{if(o.name==='neck_01')o.scale.setScalar(1)});c.position.set(p.x+.55,p.y+1.75,p.z-1.35);c.lookAt(p.x,p.y+1.5,p.z);c.fov=42;c.updateProjectionMatrix()}`,
  suitback: `G.me.teleport(6,3,44);G.run(.4);{const c=G.camera,p=G.me.p;c.position.set(p.x-.9,p.y+1.5,p.z+2.3);c.lookAt(p.x,p.y+1,p.z);c.fov=45;c.updateProjectionMatrix()}`,
  bsleep: `G.boss.reset(1);G.me.teleport(451,G.surface(451,-92)+.2,-92);G.cam(3.14,.02);G.run(.6)`,
  bwake: `G.boss.reset(1);G.me.teleport(451,5.4,-30);G.cam(0,.22);G.run(3.0)`,
  bcut: `G.fight('cut',1,0,13);G.cam(0,.12);G.run(1.95,t=>{G.me.safe=1})`, bslam: `G.fight('slam',1,0,9);G.cam(0,.14);G.run(1.0,t=>{G.me.safe=1})`, bring: `G.fight('stomp',1,0,16);G.cam(0,.12);G.run(1.75,t=>{G.me.safe=1})`, brain: `G.fight('rain',1,1,20);G.cam(0,.2);G.run(2.0,t=>{G.me.safe=1})`,
  bopen: `G.fight('slam',1,0,11);G.cam(0,.18);G.me.setFp(true);G.run(2.2,t=>{G.me.safe=1;G.inp.touchHeld[t>1.6?'add':'delete']('fire')});G.inp.touchHeld.clear()`, bwheel: `G.fight('wheel',3,0,16);G.cam(0,.1);G.run(2.6,t=>{G.me.safe=1})`, bnova: `G.fight('nova',4,1,17);G.cam(0,.15);G.run(2.75,t=>{G.me.safe=1})`, bnine: `G.fight('nine',5,0,20);G.cam(0,.12);G.run(2.6,t=>{G.me.safe=1})`, bdead: `G.fight('slam',1,0,16);G.cam(0,.12);G.boss.hp=1;G.boss.hit('head',50,G.me.p);G.run(4.62,t=>{G.me.safe=1})`,
  switch: `G.me.teleport(8,3,41);G.cam(-.32,-.10);G.run(.4);G.me.setFp(true);G.run(.12)`,
  falls: `G.me.teleport(-60,4,8);G.cam(.62,.12);G.run(1.5)`, lake: `G.me.teleport(-30,4,40);G.cam(1.3,-.1);G.run(1)`, swim: `G.me.teleport(-72,0,20);G.cam(.4,-.12);G.inp.stick.y=1;G.run(2.2)`,
  snow: `G.me.teleport(84,64,-112);G.cam(2.6,-.12);G.inp.stick.y=1;G.run(2.2,t=>{if(t>1&&t<1.02)G.inp.once.add('crouch')})`, view: `G.me.teleport(9,20,-30);G.cam(2.7,-.1);G.run(1.2)`, peak: `G.me.teleport(30,150,-160);G.cam(3.0,-.2);G.run(2.5)`, course: `G.me.teleport(20,10,4);G.cam(.1,-.12);G.run(1)`, hero: `G.me.teleport(6,3,44);G.run(.4);G.hold=1;G.camera.position.set(G.me.p.x+1.1,G.me.p.y+1.35,G.me.p.z-2.1);G.camera.lookAt(G.me.p.x,G.me.p.y+1,G.me.p.z);G.camera.fov=45;G.camera.updateProjectionMatrix()`,
};
const names = only ?? Object.keys(S), groups = [[], []]; names.forEach((n, i) => groups[process.env.STORY ? 0 : i % 2].push(n));
await Promise.all(groups.filter(g => g.length).map(async g => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', ...(query.includes('webgl') ? ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] : ['--enable-unsafe-webgpu', '--enable-features=Vulkan', '--use-webgpu-adapter=swiftshader', '--use-angle=swiftshader'])] });
  const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: quality === 'phone', isMobile: quality === 'phone', deviceScaleFactor: 1, locale: process.env.LOCALE ?? 'en-US' }), p = await ctx.newPage();
  p.on('console', m => { if (['error', 'warning'].includes(m.type()) && !/GL Driver Message|404|powerPreference/.test(m.text())) console.log(m.type(), m.text().slice(0, 500)); }); p.on('pageerror', e => console.log('PAGEERROR', e.message, (e.stack ?? '').slice(0, 500)));
  await p.addInitScript(q => localStorage.setItem('mt-settings', JSON.stringify({ quality: q })), quality); await p.goto(base + '?' + query); await p.waitForFunction('window.ready', null, { timeout: 60000 }); if (!process.env.STORY) await p.evaluate('G.clothe()'); await p.evaluate(`G.fight=(id,rank,phase,d)=>{const b=G.boss;b.reset(rank);b.state='fight';b.phase=phase;b.wait=99;G.me.teleport(451,5.4,-52+d);G.run(.7,t=>{b.wait=99;G.me.safe=1});b.begin(b.constructor.ATT.find(a=>a.id===id))}`);
  for (const n of g) { try { await p.evaluate(`G.me.setFp(false);G.guns.heat=0;G.guns.locked=0;G.inp.stick.x=G.inp.stick.y=0;G.inp.once.clear();` + S[n] + ';G.settle();G.draw()'); if (!['menu','settings'].includes(n)) await p.evaluate('G.draw()'); await p.waitForTimeout(80); await p.screenshot({ path: `shots/${process.env.TAG ?? ''}${n}.png` }); console.log(n, JSON.stringify(await p.evaluate(`({...G.info(),state:G.me.state,heat:+G.guns.heat.toFixed(2)})`))); } catch (e) { console.log(n, 'FAILED', e.message.slice(0, 300)); } }
  await b.close();
}));
