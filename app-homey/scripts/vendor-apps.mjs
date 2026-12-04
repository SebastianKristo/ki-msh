// Kopierer innstillingssidene til våre egne Homey-apper (settings/index.html + locales/*.json) inn i appen, så
// «Innstillinger» i KI MSH Homey viser appens EGEN side (samme som i Homey-appen) – også når Homey ikke serverer den.
// Kjør på nytt når en av appene får ny innstillingsside:
//   node app-homey/scripts/vendor-apps.mjs <mappe med klonene>   (f.eks. ~/src → ~/src/homey-utelys, ~/src/homey-apps/…)
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const out = join(dirname(fileURLToPath(import.meta.url)), '..', 'web', 'homey-apps');
const src = process.argv[2];
if (!src || !existsSync(src)) { console.error('bruk: node app-homey/scripts/vendor-apps.mjs <mappe med klonene>'); process.exit(1); }
const found = [];
const walk = (d, depth) => {
  if (depth > 2) return;
  if (existsSync(join(d, 'app.json')) && existsSync(join(d, 'settings', 'index.html'))) found.push(d);
  for (const f of readdirSync(d, { withFileTypes: true })) if (f.isDirectory() && !/^(\.|node_modules)/.test(f.name)) walk(join(d, f.name), depth + 1);
};
walk(src, 0);
const index = {};
rmSync(out, { recursive: true, force: true });
for (const d of found) {
  const app = JSON.parse(readFileSync(join(d, 'app.json'), 'utf8'));
  if (!/^no\.kristo\./.test(app.id)) continue; // bare våre egne apper
  const to = join(out, app.id);
  mkdirSync(to, { recursive: true });
  cpSync(join(d, 'settings'), join(to, 'settings'), { recursive: true });
  const loc = {};
  if (existsSync(join(d, 'locales'))) for (const f of readdirSync(join(d, 'locales')).filter((x) => x.endsWith('.json'))) loc[f.replace(/\.json$/, '')] = JSON.parse(readFileSync(join(d, 'locales', f), 'utf8'));
  writeFileSync(join(to, 'locales.json'), JSON.stringify(loc));
  index[app.id] = { name: app.name, version: app.version };
  console.log('✔', app.id, app.version);
}
writeFileSync(join(out, 'index.json'), JSON.stringify(index, null, 2) + '\n');
