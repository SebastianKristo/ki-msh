// Bygger den interaktive modellen av appen (app-homey/model/): den ekte runtime-en fra www/ (samme kode som i iOS- og
// Android-appen) i en telefonramme med et kontrollpanel – Home Assistant-demo eller Homey-demo (falsk Homey Pro),
// iPhone/Android, norsk/engelsk, mørk/lys, alle popups, Innstillinger og Tilpass. Alt er lokalt (ingen nett).
// Kjør etter «npm run build»:  node scripts/build-model.mjs   → model/index.html (+ filene ved siden av)
import { cpSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildSync } from 'esbuild';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(app, '..');
const www = join(app, 'www');
const out = join(app, 'model');
if (!existsSync(join(www, 'demo', 'ki', 'runtime.html'))) { console.error('bygg www/ først: npm run build'); process.exit(1); }

rmSync(out, { recursive: true, force: true });
mkdirSync(out, { recursive: true });
cpSync(join(www, 'demo'), join(out, 'demo'), { recursive: true });
cpSync(join(www, 'homey-apps'), join(out, 'homey-apps'), { recursive: true });

// Bubble Card lokalt (modellen kan ikke hente fra jsdelivr/gh)
const BC = join(repo, 'test', '.vendor', 'bubble-card.js');
if (!existsSync(BC)) { mkdirSync(dirname(BC), { recursive: true }); execFileSync('curl', ['-sSL', '-o', BC, 'https://raw.githubusercontent.com/Clooos/Bubble-Card/main/dist/bubble-card.js']); }
// ESC-tegnet i en strengliteral skrives som \u001b (rent tekstinnhold)
writeFileSync(join(out, 'demo', 'vendor', 'bubble-card.js'), readFileSync(BC, 'utf8').split('\x1b').join('\\u001b'));

// Falsk Homey Pro (?homeydemo)
buildSync({ entryPoints: [join(app, 'scripts', 'model-fake-homey.js')], bundle: true, format: 'iife', target: 'es2020', minify: true, outfile: join(out, 'demo', 'ki', 'fake-homey.js'), logLevel: 'warning' });

// runtime.html: lokal Bubble Card, Homey-demo, og kommandoer fra rammen (tema, språk, Tilpass)
const rt = join(out, 'demo', 'ki', 'runtime.html');
let h = readFileSync(rt, 'utf8');
const rep = (a, b) => { if (!h.includes(a)) { console.error('fant ikke i runtime.html:', a.slice(0, 80)); process.exit(1); } h = h.split(a).join(b); };
rep("'https://cdn.jsdelivr.net/gh/Clooos/Bubble-Card@main/dist/bubble-card.js'", "'../vendor/bubble-card.js'");
rep('const HOMEY = /[?&]homey\\b/.test(location.search);', 'const HOMEYDEMO = /[?&]homeydemo\\b/.test(location.search); const HOMEY = HOMEYDEMO || /[?&]homey\\b/.test(location.search);');
rep('  const dash = await S0.generate(scfg, hass);', "  if (/[?&]fliser\\b/.test(location.search)) scfg = { ...scfg, home: { ...(scfg.home || {}), view: 'fliser' } }; // modellen: «Hjem-visning» i panelet\n  const dash = await S0.generate(scfg, hass);");
rep("    await load(HOMEY ? 'live-homey.js' : 'live-hass.js');", "    if (HOMEYDEMO) await load('fake-homey.js');\n    await load(HOMEY ? 'live-homey.js' : 'live-hass.js');");
rep('LIB.connect(() => window.__kiPush && window.__kiPush())', 'LIB.connect(() => window.__kiPush && window.__kiPush(), HOMEYDEMO ? { noSocket: true } : undefined)');
rep('const mk = () => (LIVE ? window.__live.current() : { ...H, states: { ...S }, callService, callWS, callApi });',
  'const mk0 = () => (LIVE ? window.__live.current() : { ...H, states: { ...S }, callService, callWS, callApi });\n  const mk = () => { const x = mk0(); if (window.__kiDark != null) x.themes = { ...(x.themes || {}), darkMode: window.__kiDark }; return x; };');
rep("  window.addEventListener('message', (e) => { if (e.data && typeof e.data.kiHash === 'string') location.hash = e.data.kiHash; });",
  `  window.addEventListener('message', (e) => {
    const d = e.data || {};
    if (typeof d.kiHash === 'string') location.hash = d.kiHash;
    if (d.kiDark != null) { window.__kiDark = !!d.kiDark; push(); }
    if (d.kiLang && window.kiSetLang) window.kiSetLang(d.kiLang);
    if (d.kiTilpass && window.MSH && MSH.tps) { location.hash = ''; setTimeout(() => MSH.tps.open(), 250); }
  });
  const at = () => parent.postMessage({ kiAt: location.hash }, '*');
  window.addEventListener('hashchange', at); at();`);
rep("pops: stack.cards.filter((c) => c.card_type === 'pop-up').map((c) => ({ hash: c.hash, name: c.name }))", "pops: stack.cards.filter((c) => c.card_type === 'pop-up').map((c) => ({ hash: c.hash, name: c.name, icon: c.icon, kind: ((c.cards && c.cards[0] && c.cards[0].type) || '').replace('custom:', '') }))");
writeFileSync(rt, h);

cpSync(join(app, 'scripts', 'model.html'), join(out, 'index.html'));
console.log('model/ bygget');
