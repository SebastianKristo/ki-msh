// Lager android/ og ios/ for KI MSH Homey fra HA-appens native prosjekter (app/android, app/ios), med egen appId
// (no.kristo.kimsh.homey) og navn («Skjold Heim», «Heim» under ikonet). Da kan begge appene ligge på samme telefon, og native
// rettelser i app/ følger med automatisk. Kjøres av «npm run sync» og i CI før «npx cap sync».
import { cpSync, rmSync, existsSync, readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = join(dirname(fileURLToPath(import.meta.url)), '..');
const ha = join(app, '..', 'app');
const cfg = JSON.parse(readFileSync(join(app, 'capacitor.config.json'), 'utf8'));
const ID = cfg.appId, NAME = cfg.appName, OLD = 'no.kristo.kimsh';
// Under ikonet står bare siste ord («Skjold Heim» → «Heim»); hele navnet brukes ellers
const SHORT = NAME.split(' ').pop();
const SKIP = /[\\/](build|\.gradle|\.idea|DerivedData|Pods|public|node_modules)([\\/]|$)|local\.properties$|capacitor\.config\.json$|config\.xml$/;

const edit = (f, fn) => { if (existsSync(f)) writeFileSync(f, fn(readFileSync(f, 'utf8'))); };

// Android
const A = join(app, 'android');
rmSync(A, { recursive: true, force: true });
cpSync(join(ha, 'android'), A, { recursive: true, filter: (s) => !SKIP.test(s.slice(ha.length)) });
const javaOld = join(A, 'app/src/main/java/no/kristo/kimsh'), javaNew = join(A, 'app/src/main/java', ...ID.split('.'));
mkdirSync(javaNew, { recursive: true });
for (const f of readdirSync(javaOld).filter((x) => x.endsWith('.java'))) {
  const src = readFileSync(join(javaOld, f), 'utf8').replace(/^package no\.kristo\.kimsh;/m, 'package ' + ID + ';');
  writeFileSync(join(javaNew, f), src);
  rmSync(join(javaOld, f));
}
edit(join(A, 'app/build.gradle'), (s) => s.replace(/namespace = "no\.kristo\.kimsh"/, `namespace = "${ID}"`).replace(/applicationId "no\.kristo\.kimsh"/, `applicationId "${ID}"`));
edit(join(A, 'app/src/main/res/values/strings.xml'), (s) => s
  .replace(/(<string name="app_name">)[^<]*(<\/string>)/, `$1${SHORT}$2`)
  .replace(/(<string name="title_activity_main">)[^<]*(<\/string>)/, `$1${NAME}$2`)
  .split(`>${OLD}<`).join(`>${ID}<`));
edit(join(A, 'app/src/main/AndroidManifest.xml'), (s) => s.split(OLD + '.').join(ID + '.'));

// iOS
const I = join(app, 'ios');
rmSync(I, { recursive: true, force: true });
cpSync(join(ha, 'ios'), I, { recursive: true, filter: (s) => !SKIP.test(s.slice(ha.length)) });
edit(join(I, 'App/App.xcodeproj/project.pbxproj'), (s) => s.replace(/PRODUCT_BUNDLE_IDENTIFIER = no\.kristo\.kimsh;/g, `PRODUCT_BUNDLE_IDENTIFIER = ${ID};`));
edit(join(I, 'App/App/Info.plist'), (s) => s.replace(/(<key>CFBundleDisplayName<\/key>\s*<string>)[^<]*(<\/string>)/, `$1${SHORT}$2`)
  .replace(/(<key>NSLocalNetworkUsageDescription<\/key>\s*<string>)[^<]*(<\/string>)/, '$1' + NAME + ' kobler til Homey Pro på hjemmenettet.$2')
  // Fiks 70.28: to språk – iOS viser da «Språk» under appen i Innstillinger, og appen følger det (native.js)
  .replace(/<key>CFBundleLocalizations<\/key>\s*<array>[\s\S]*?<\/array>\s*/, '')
  .replace(/<dict>/, '<dict>\n\t<key>CFBundleLocalizations</key>\n\t<array>\n\t\t<string>nb</string>\n\t\t<string>en</string>\n\t</array>'));

for (const f of [join(javaNew, 'MainActivity.java'), join(A, 'app/build.gradle'), join(I, 'App/App.xcodeproj/project.pbxproj')]) {
  if (!existsSync(f) || !readFileSync(f, 'utf8').includes(ID)) { console.error('fikk ikke satt appId i', f); process.exit(1); }
}
console.log('android/ og ios/ laget for', ID, '(' + NAME + ')');
