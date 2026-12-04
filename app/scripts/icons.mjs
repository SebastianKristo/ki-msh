// App-ikon og splash for KI MSH (og KI MSH Homey, som kopierer app/android og app/ios via native.mjs).
// Merket er i samme formspråk som Skjold Lab: fem avrundede staver i #F2F2EE med gull (#D9A441) i midten. Skjold-merket
// henger ned som et skjold; KI MSH står opp som en husgavl, og gull-staven er delt i en dør nede og et lys i mønet.
// Kjør:  node app/scripts/icons.mjs   (bruker Playwright/Chromium og ImageMagick «convert»)
import { writeFileSync, readdirSync, existsSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');

const BG = '#151516', LIGHT = '#F2F2EE', GOLD = '#D9A441', SPLASH_BG = '#232323'; // ki-hex-ok (merkefarger)
const W = 3.68, R = 1.84, X = [17.36, 23.76, 30.16, 36.56, 42.96], BASE = 48.8;
const bar = (x, y1, y2, c) => `<rect x="${x}" y="${y1.toFixed(2)}" width="${W}" height="${(y2 - y1).toFixed(2)}" rx="${R}" fill="${c}"/>`;
// Merket i et 64-rutenett (x 17.36–46.64, y 15.2–48.8), samme mål som Skjold-ikonet
export const MARK = [
  bar(X[0], BASE - 17.6, BASE, LIGHT), bar(X[1], BASE - 26.4, BASE, LIGHT),
  bar(X[2], BASE - 33.6, BASE - 25.6, GOLD), bar(X[2], BASE - 14, BASE, GOLD),
  bar(X[3], BASE - 26.4, BASE, LIGHT), bar(X[4], BASE - 17.6, BASE, LIGHT),
].join('');
const svg = (vb, body, size = 1024) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${size}" height="${size}">${body}</svg>\n`;
const ICON = svg('0 0 64 64', `<rect width="64" height="64" fill="${BG}"/>${MARK}`);                       // full flate (iOS/kilde)
const ICON_ROUND = svg('0 0 64 64', `<rect width="64" height="64" rx="14" fill="${BG}"/>${MARK}`);        // web/onboarding
const FG = svg('4 4 56 56', MARK);                                                                          // Android adaptiv forgrunn

writeFileSync(join(app, 'assets', 'icon.svg'), ICON);
writeFileSync(join(app, 'prototype', 'icon.svg'), ICON_ROUND);
// README/HACS (docs/images/icon.svg + icon.png) og rot-ikonet bruker samme avrundede merke
const repo = join(app, '..');
writeFileSync(join(repo, 'docs', 'images', 'icon.svg'), ICON_ROUND.replace(/width="1024" height="1024"/, 'width="256" height="256"'));
writeFileSync(join(repo, 'icon.svg'), ICON_ROUND);

const browser = await chromium.launch();
const page = await browser.newPage({ deviceScaleFactor: 1 });
const tmp = mkdtempSync(join(tmpdir(), 'ki-ikon-'));
// Tegner en SVG-/HTML-scene til PNG i eksakt størrelse
async function render(out, w, h, html, { alpha = false } = {}) {
  await page.setViewportSize({ width: w, height: h });
  await page.setContent(`<!doctype html><style>html,body{margin:0;width:${w}px;height:${h}px;overflow:hidden;background:transparent}svg{display:block}</style>${html}`);
  const raw = join(tmp, 'r.png');
  await page.screenshot({ path: raw, omitBackground: alpha, clip: { x: 0, y: 0, width: w, height: h } });
  // iOS-appikonet skal ikke ha alfakanal; resten beholder RGBA som før
  execFileSync('convert', [raw, ...(alpha ? [] : ['-background', BG, '-alpha', 'remove', '-alpha', 'off']), (alpha ? 'PNG32:' : 'PNG24:') + out]);
}
const sized = (s, n) => s.replace(/width="1024" height="1024"/, `width="${n}" height="${n}"`);
const splash = (w, h, bg) => {
  const m = Math.round(Math.min(w, h) * 0.3); // merket ~30 % av korteste side
  return `<div style="width:${w}px;height:${h}px;background:${bg};display:grid;place-items:center">${sized(svg('15.2 15.2 33.6 33.6', MARK), m)}</div>`;
};

// app/assets (kilder, som @capacitor/assets bruker)
await render(join(app, 'assets', 'icon-only.png'), 1024, 1024, ICON);
await render(join(app, 'assets', 'icon-foreground.png'), 1024, 1024, FG, { alpha: true });
await render(join(app, 'assets', 'icon-background.png'), 1024, 1024, `<div style="width:1024px;height:1024px;background:${BG}"></div>`);
await render(join(app, 'assets', 'splash.png'), 2732, 2732, splash(2732, 2732, SPLASH_BG));
await render(join(app, 'assets', 'splash-dark.png'), 2732, 2732, splash(2732, 2732, SPLASH_BG));

await render(join(repo, 'docs', 'images', 'icon.png'), 256, 256, sized(ICON_ROUND, 256), { alpha: true });

// iOS
const ios = join(app, 'ios', 'App', 'App', 'Assets.xcassets');
await render(join(ios, 'AppIcon.appiconset', 'AppIcon-512@2x.png'), 1024, 1024, ICON);
for (const f of readdirSync(join(ios, 'Splash.imageset')).filter((x) => x.endsWith('.png'))) {
  await render(join(ios, 'Splash.imageset', f), 2732, 2732, splash(2732, 2732, SPLASH_BG));
}

// Android
const res = join(app, 'android', 'app', 'src', 'main', 'res');
const DPI = { ldpi: 36, mdpi: 48, hdpi: 72, xhdpi: 96, xxhdpi: 144, xxxhdpi: 192 };
for (const [d, n] of Object.entries(DPI)) {
  const dir = join(res, 'mipmap-' + d);
  if (!existsSync(dir)) continue;
  await render(join(dir, 'ic_launcher.png'), n, n, sized(svg('0 0 64 64', `<rect width="64" height="64" rx="12" fill="${BG}"/>${MARK}`), n), { alpha: true });
  await render(join(dir, 'ic_launcher_round.png'), n, n, sized(svg('0 0 64 64', `<circle cx="32" cy="32" r="32" fill="${BG}"/>${MARK}`), n), { alpha: true });
  await render(join(dir, 'ic_launcher_foreground.png'), n, n, sized(FG, n), { alpha: true });
  await render(join(dir, 'ic_launcher_background.png'), n, n, `<div style="width:${n}px;height:${n}px;background:${BG}"></div>`, { alpha: true });
}
writeFileSync(join(res, 'values', 'ic_launcher_background.xml'), `<?xml version="1.0" encoding="utf-8"?>\n<resources>\n    <color name="ic_launcher_background">${BG}</color>\n</resources>\n`);
for (const d of readdirSync(res).filter((x) => x.startsWith('drawable'))) {
  const f = join(res, d, 'splash.png');
  if (!existsSync(f)) continue;
  const [w, h] = execFileSync('identify', ['-format', '%w %h', f]).toString().split(' ').map(Number);
  await render(f, w, h, splash(w, h, SPLASH_BG));
}

// Forhåndsvisning (app/assets/ikon-forhandsvisning.png)
await render(join(app, 'assets', 'ikon-forhandsvisning.png'), 740, 560, `<div style="width:740px;height:560px;background:${SPLASH_BG};display:flex;align-items:center;justify-content:center;gap:44px;font:600 15px system-ui;color:#afafaf">
  ${[[220, 50], [120, 27], [60, 14]].map(([n, r]) => `<div style="text-align:center"><div style="width:${n}px;height:${n}px;border-radius:${r}px;overflow:hidden;box-shadow:0 10px 30px rgb(0 0 0 / .4)">${sized(ICON, n)}</div></div>`).join('')}
  <div style="width:120px;height:120px;border-radius:60px;overflow:hidden">${sized(ICON, 120)}</div></div>`);

await browser.close();
console.log('ikoner og splash laget');
