import { execSync } from 'node:child_process';
// Bygger www/ for KI MSH Homey: appens egne sider (web/) + det samme innebygde dashbordet som HA-appen
// (app/prototype/ki/runtime.html med hele src/ uendret). runtime.html?homey kobler til Homey via live-homey.js;
// uten ?homey kjører demoen med testdataene, som i HA-appen.
import { cpSync, mkdirSync, rmSync, existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildSync } from 'esbuild';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const repo = join(app, '..');
const ha = join(repo, 'app');
const www = join(app, 'www');
const demo = join(www, 'demo');

rmSync(www, { recursive: true, force: true });
mkdirSync(demo, { recursive: true });

cpSync(join(app, 'web'), www, { recursive: true, filter: (f) => !f.endsWith('live-homey.js') });
cpSync(join(ha, 'web', 'native.js'), join(www, 'native.js'));
cpSync(join(ha, 'prototype', 'icon.svg'), join(www, 'icon.svg'));
cpSync(join(repo, 'src'), join(demo, 'src'), { recursive: true });
cpSync(join(ha, 'prototype', 'src-extra'), join(demo, 'src'), { recursive: true });
cpSync(join(repo, 'test', 'mock-hass.js'), join(demo, 'test', 'mock-hass.js'));
cpSync(join(repo, 'test', 'mock'), join(demo, 'test', 'mock'), { recursive: true });
cpSync(join(ha, 'prototype', 'ki'), join(demo, 'ki'), { recursive: true });
cpSync(join(ha, 'web', 'native.js'), join(demo, 'ki', 'native.js'));
cpSync(join(ha, 'prototype', 'vendor'), join(demo, 'vendor'), { recursive: true });

// SRC-lista i runtime.html fra filene i demo/src (vendor/*-no.js først, så navnerekkefølge) – som HA-appen
const srcDir = join(demo, 'src');
const vendor = (existsSync(join(srcDir, 'vendor')) ? readdirSync(join(srcDir, 'vendor')) : []).filter((f) => f.endsWith('-no.js')).sort().map((f) => 'vendor/' + f);
const SRC = [...vendor, ...readdirSync(srcDir).filter((f) => f.endsWith('.js')).sort()];
const rt = join(demo, 'ki', 'runtime.html');
const html = readFileSync(rt, 'utf8');
if (!/const SRC = \[[^\]]*\];/.test(html)) { console.error('fant ikke SRC-lista i runtime.html'); process.exit(1); }
if (!/HOMEY/.test(html)) { console.error('runtime.html mangler Homey-modus (?homey)'); process.exit(1); }
writeFileSync(rt, html.replace(/const SRC = \[[^\]]*\];/, () => `const SRC = ${JSON.stringify(SRC)};`));

const nm = join(app, 'node_modules');
cpSync(join(nm, '@mdi', 'font', 'css'), join(www, 'vendor', 'mdi', 'css'), { recursive: true });
cpSync(join(nm, '@mdi', 'font', 'fonts'), join(www, 'vendor', 'mdi', 'fonts'), { recursive: true });
cpSync(join(nm, '@mdi', 'js', 'mdi.js'), join(demo, 'vendor', 'mdi.js'));
cpSync(join(nm, 'leaflet', 'dist'), join(demo, 'vendor', 'leaflet'), { recursive: true });

// Homey-konto (OAuth): klienten bygges inn fra miljøet (KI_HOMEY_CLIENT_ID/_SECRET/_REDIRECT), ellers legges den inn i appen
const client = process.env.KI_HOMEY_CLIENT_ID ? { id: process.env.KI_HOMEY_CLIENT_ID, secret: process.env.KI_HOMEY_CLIENT_SECRET || '', redirect: process.env.KI_HOMEY_CLIENT_REDIRECT || '' } : null;
writeFileSync(join(www, 'homey-client.js'), '// laget av scripts/build-www.mjs\nwindow.KI_HOMEY_CLIENT = ' + JSON.stringify(client) + ';\n');

// Fiks 70.34: hvilket bygg som kjører (vises i Feilsøking) – versjon, commit og tidspunkt
const BUILD = (() => {
  let commit = process.env.KI_COMMIT || process.env.GITHUB_SHA || '';
  if (!commit) { try { commit = execSync('git rev-parse HEAD', { cwd: repo, stdio: ['ignore', 'pipe', 'ignore'] }).toString().trim(); } catch (e) { /* */ } }
  return { versjon: JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).version, commit: commit.slice(0, 7), bygget: new Date().toISOString() };
})();

// Homey-tilkoblingen (REST + socket.io) som ett skript: brukes av onboarding og dashbordet
for (const out of [join(www, 'live-homey.js'), join(demo, 'ki', 'live-homey.js')]) {
  buildSync({ entryPoints: [join(app, 'web', 'live-homey.js')], define: { __KI_BUILD__: JSON.stringify(BUILD) }, bundle: true, format: 'iife', globalName: 'kiLiveHomey', target: 'es2020', minify: true, outfile: out, logLevel: 'warning', nodePaths: [nm] });
}

for (const f of ['index.html', 'live-homey.js', 'demo/ki/runtime.html', 'demo/ki/live-homey.js', 'demo/src/04-strategy.js']) {
  if (!existsSync(join(www, f))) { console.error('mangler', f); process.exit(1); }
}
console.log('www/ bygget (Homey)');
