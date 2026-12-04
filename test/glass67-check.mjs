// Fiks 67: Liquid Glass med Apple-fjær, bare kompositor-animasjon (ingen hakking).
//  · MSH.spring = SwiftUI Spring(duration:bounce:) (formelen, sprett, varighet, CSS linear())
//  · glassMorph: linsen endrer IKKE left/top/width/height under animasjonen (bare transform), ingen backdrop-filter på linsen
//  · trykk på glass: glassflatens egen bakgrunn skrives ikke om (lyset er et eget lag som bare tones)
// Kjør: node test/glass67-check.mjs
import { createRequire } from 'node:module';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { readdirSync, mkdirSync, existsSync } from 'node:fs';
const require = createRequire(import.meta.url);
let pw; try { pw = require('playwright'); } catch (e) { pw = require('/opt/node22/lib/node_modules/playwright'); }
const R = resolve('.') + '/';
mkdirSync('test/.build', { recursive: true });
const BC = resolve('test/.vendor/bubble-card.js');
if (!existsSync(BC)) execFileSync('curl', ['-sSL', '-o', BC, 'https://raw.githubusercontent.com/Clooos/Bubble-Card/main/dist/bubble-card.js']);
const bundle = resolve(`test/.build/glass67-${process.pid}.js`);
execFileSync('node', ['build.mjs', bundle], { cwd: R, stdio: 'inherit' });
const mocks = readdirSync(R + 'test/mock').filter((f) => f.endsWith('.js')).sort().map((f) => R + 'test/mock/' + f);
const browser = await pw.chromium.launch();
let fail = 0;
const ok = (name, cond, info) => { if (!cond) fail++; console.log(`${cond ? '✔' : '✘'} ${name}${info != null ? ' · ' + JSON.stringify(info) : ''}`); };
const page = await browser.newPage({ viewport: { width: 390, height: 700 }, hasTouch: true, isMobile: true });
const errs = []; page.on('pageerror', (e) => errs.push(e.message));
await page.goto('file://' + R + 'test/harness-bubble.html');
for (const m of mocks) await page.addScriptTag({ path: m });
await page.addScriptTag({ path: bundle });
await page.addScriptTag({ path: BC, type: 'module' });
await page.waitForFunction(() => customElements.get('bubble-card'), null, { timeout: 10000 });

// 1 · fjæra
const sp = await page.evaluate(() => {
  const M = window.MSH, sm = M.spring({ duration: 0.5, bounce: 0 }), bo = M.spring({ duration: 0.5, bounce: 0.3 });
  // referanse: kritisk dempet p(t) = 1 − e^(−ω0 t)(1 + ω0 t), ω0 = 2π/0.5
  const w0 = 4 * Math.PI, t = 0.1, ref = 1 - Math.exp(-w0 * t) * (1 + w0 * t);
  let peak = 0; for (let i = 0; i <= 200; i++) peak = Math.max(peak, bo.p(i / 200));
  const root = getComputedStyle(document.documentElement);
  return { smAt: sm.p(t * 1000 / sm.ms), ref, smMs: sm.ms, boMs: bo.ms, peak, end: [sm.p(1), bo.p(1)], lin: sm.easing.startsWith('linear('), var: root.getPropertyValue('--ki-spring-bouncy').trim().slice(0, 12), varD: root.getPropertyValue('--ki-spring-snappy-d').trim() };
});
ok('Spring(.5, bounce 0) = kritisk dempet fjær (SwiftUI-formelen)', Math.abs(sp.smAt - sp.ref) < 2e-3, { p: sp.smAt, ref: sp.ref });
ok('ingen sprett ved bounce 0, sprett forbi målet ved bounce .3', sp.peak > 1.02 && sp.peak < 1.2, { peak: sp.peak });
ok('fjæra ender på 1 og står stille innen rimelig tid', sp.end[0] === 1 && sp.end[1] === 1 && sp.smMs > 400 && sp.smMs < 900 && sp.boMs < 900, sp);
ok('CSS linear()-easing + :root --ki-spring-* variabler', sp.lin && sp.var.startsWith('linear(') && /ms$/.test(sp.varD), sp);

// 2 · glassMorph i Media-segmentet
await page.evaluate(async () => {
  window.deepAll = (sel) => { const out = []; const walk = (root) => root.querySelectorAll('*').forEach((e) => { if (e.matches(sel)) out.push(e); if (e.shadowRoot) walk(e.shadowRoot); }); walk(document); return out; };
  window.H = window.mockHass();
  const bc = document.createElement('bubble-card');
  bc.setConfig({ type: 'custom:bubble-card', card_type: 'pop-up', hash: '#media', name: 'Media', icon: 'mdi:cast', margin_top_mobile: '50px', cards: [{ type: 'custom:msh-media-card', card_id: 'g67' }] });
  bc.hass = H; document.getElementById('dash').appendChild(bc);
  await new Promise((r) => setTimeout(r, 400));
  location.hash = '#media';
  await new Promise((r) => setTimeout(r, 900));
});
const S = await page.evaluate(async () => {
  const card = deepAll('msh-media-card')[0], seg = card.shadowRoot.querySelector('.seg');
  const from = seg.querySelector('.tab.on'), to = [...seg.querySelectorAll('.tab')].find((b) => b !== from);
  const out = [];
  let stop = false;
  const f = () => { const l = deepAll('.gd-lens')[0]; if (l) { const cs = getComputedStyle(l); out.push({ box: [l.style.left, l.style.top, l.style.width, l.style.height].join('|'), tf: cs.transform, bf: cs.backdropFilter, o: +cs.opacity }); } if (!stop) requestAnimationFrame(f); };
  requestAnimationFrame(f);
  MSH.glassMorph(seg, from, to, { active: () => to }); // samme kall som den globale klikk-lytteren gjør
  await new Promise((r) => setTimeout(r, 800));
  stop = true;
  return { out, on: true };
});
const vis = S.out.filter((s) => s.o > 0.5), boxes = new Set(vis.slice(1, -1).map((s) => s.box.split('|').map((v) => (parseFloat(v) || 0).toFixed(1)).join('|'))), tfs = new Set(vis.map((s) => s.tf));
ok('glassMorph: linsen ble vist', S.on && vis.length > 5, { frames: S.out.length, vis: vis.length });
ok('linsen animeres bare med transform (left/top/width/height står stille)', boxes.size <= 1 && tfs.size > 4, { boxes: [...boxes], transforms: tfs.size });
ok('ingen backdrop-filter på linsen som beveger seg', vis.every((s) => s.bf === 'none' || s.bf === ''), vis[0] && vis[0].bf);

// 3 · trykk på glass: glassflatens bakgrunn skrives ikke om
const pr = await page.evaluate(async () => {
  const g = document.createElement('div');
  g.style.cssText = 'position:fixed;left:20px;top:300px;width:200px;height:60px;border-radius:30px;backdrop-filter:blur(10px);background:rgba(40,40,44,.4);z-index:5';
  g.innerHTML = '<button style="width:100%;height:100%">x</button>';
  document.body.appendChild(g);
  const b = g.querySelector('button'), bg0 = g.style.backgroundImage;
  b.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, composed: true, clientX: 60, clientY: 320 }));
  await new Promise((r) => setTimeout(r, 150));
  const during = { bg: g.style.backgroundImage, hl: g.querySelectorAll('span[aria-hidden]').length, anim: b.getAnimations().length };
  window.dispatchEvent(new PointerEvent('pointerup', { bubbles: true }));
  await new Promise((r) => setTimeout(r, 700));
  return { bg0, during, after: g.querySelectorAll('span[aria-hidden]').length };
});
ok('trykk: lyslag tennes som eget lag, bakgrunnen urørt, knappen fjærer', pr.during.bg === pr.bg0 && pr.during.hl === 1 && pr.during.anim >= 1, pr);
ok('slipp: lyslaget tones ut og fjernes', pr.after === 0, pr);
ok('ingen sidefeil', errs.length === 0, errs);
await browser.close();
console.log(fail ? `\n${fail} feil` : '\nAlle OK');
process.exit(fail ? 1 : 0);
