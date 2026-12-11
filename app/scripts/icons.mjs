// App-ikon og splash for KI MSH (og KI MSH Homey, som kopierer app/android og app/ios via native.mjs).
// Merket (Fiks 70): et hus der taket er rosa (appens aksent) og veggene er fire dashbord-fliser i appens farger
// (blå, gul, grønn, rød) – «hjemmet som et dashbord». Mørk flate som dashbordet.
// Kjør:  node app/scripts/icons.mjs   (bruker Playwright/Chromium og ImageMagick «convert»)
import { writeFileSync, readdirSync, existsSync, mkdtempSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { createRequire } from 'node:module';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const { chromium } = createRequire(import.meta.url)('playwright');

const BG = '#1f1f22', SPLASH_BG = '#232323'; // ki-hex-ok (merkefarger)
const PINK = '#f285c9', TILE = ['#73b9f2', '#f5c76a', '#7ed6a6', '#f28073'], INK = 'rgb(28 28 30 / .55)'; // ki-hex-ok (merkefarger)
const t = (x, y, c) => `<rect x="${x}" y="${y}" width="140" height="80" rx="22" fill="${c}"/>`;
// Merket i et 512-rutenett (x 82–430, y 78–416, flyttet 9 ned så det står midt), skalert til 64-rutenettet (÷ 8)
export const MARK = `<g transform="translate(0 1.1) scale(.125)"><path d="M256 92 L416 222 L96 222 Z" fill="${PINK}" stroke="${PINK}" stroke-width="28" stroke-linejoin="round"/>`
  + t(108, 244, TILE[0]) + t(264, 244, TILE[1]) + t(108, 336, TILE[2]) + t(264, 336, TILE[3])
  + `<circle cx="148" cy="284" r="14" fill="${INK}"/><rect x="300" y="276" width="70" height="16" rx="8" fill="${INK}"/></g>`;
const svg = (vb, body, size = 1024) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${vb}" width="${size}" height="${size}">${body}</svg>\n`;
const ICON = svg('0 0 64 64', `<rect width="64" height="64" fill="${BG}"/>${MARK}`);                       // full flate (iOS/kilde)
const ICON_ROUND = svg('0 0 64 64', `<rect width="64" height="64" rx="14" fill="${BG}"/>${MARK}`);        // web/onboarding
const FG = svg('-4 -3 72 72', MARK);                                                                          // Android adaptiv forgrunn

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
// Skjold Lab-merket (Fiks 70.6): fem avrundede staver som henger ned som et skjold – lys (#F2F2EE) med gull (#D9A441) i midten
const SK_LIGHT = '#F2F2EE', SK_GOLD = '#D9A441'; // ki-hex-ok (Skjold Lab-merkefarger)
const skBar = (x, h, c) => `<rect x="${x}" y="0" width="3.68" height="${h}" rx="1.84" fill="${c}"/>`;
export const SKJOLD = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-0.5 -0.5 30.97 34.6">${skBar(0, 17.6, SK_LIGHT)}${skBar(6.4, 26.4, SK_LIGHT)}${skBar(12.8, 33.6, SK_GOLD)}${skBar(19.2, 26.4, SK_LIGHT)}${skBar(25.6, 17.6, SK_LIGHT)}</svg>`;
// Splash som Home Assistant/Homey: appens merke midt på, og nederst «ET PROSJEKT FRA» + Skjold Lab-merket og «SKJOLD LAB».
// iOS fyller skjermen med det kvadratiske bildet (aspectFill) – teksten holdes smal (< 40 % av bredden) så den aldri kuttes.
const splash = (w, h, bg) => {
  const s = Math.min(w, h), m = Math.round(s * (w === h ? 0.115 : 0.26)); // merket ~26 % av telefonbredden (kvadratet beskjæres til skjermen)
  const u = h / 844; // 1 pt på en iPhone (bildet fyller skjermhøyden)
  const foot = `<div style="position:absolute;left:0;right:0;bottom:${Math.round(h * 0.075)}px;display:flex;flex-direction:column;align-items:center;gap:${Math.round(6 * u)}px;font-family:'Space Grotesk','Helvetica Neue',Arial,sans-serif">
    <div style="font-size:${Math.round(13 * u)}px;font-weight:700;letter-spacing:.06em;color:#8e8e93">ET PROSJEKT FRA</div>
    <div style="display:flex;align-items:center;gap:${Math.round(8 * u)}px;font-size:${Math.round(22 * u)}px;letter-spacing:.02em;color:${SK_LIGHT};line-height:1">
      <span style="display:block;width:${Math.round(20 * u)}px;height:${Math.round(22 * u)}px">${SKJOLD.replace('<svg ', '<svg width="100%" height="100%" ')}</span>
      <span><b style="font-weight:700">SKJOLD</b> <span style="font-weight:400">LAB</span></span></div></div>`; // ki-hex-ok
  return `<div style="position:relative;width:${w}px;height:${h}px;background:${bg};display:grid;place-items:center">${sized(svg('9 8.5 46 46', MARK), m)}${foot}</div>`;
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
