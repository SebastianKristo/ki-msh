// Falsk Homey Pro for den interaktive modellen (runtime.html?homeydemo): svarer på Homey Web API med testdataene i
// test/mock-homey.mjs og husker endringer (capabilities, appinnstillinger, variabler), så dashbordet oppfører seg som
// mot en ekte Homey. met.no får også testdata (modellen kan ikke hente noe utenfra).
import { API, DEVICES, APP_SETTINGS, VARIABLES, MET, USERS, insightValues } from '../../test/mock-homey.mjs';

// Modellen: husets strømmåler (HAN) og strømpris (som KI Energi / Tibber-appen), så prosa, Strøm og Fliser har tall
const mcap = (value, extra) => ({ value, lastUpdated: new Date().toISOString(), setable: false, getable: true, type: 'number', ...(extra || {}) });
const mdev = (id, name, caps) => ({ id, name, zone: 'z0', class: 'sensor', driverId: 'homey:app:no.test:sensor', available: true, ready: true, capabilities: Object.keys(caps), capabilitiesObj: caps });
if (!DEVICES.dm1) DEVICES.dm1 = mdev('dm1', 'Strømmåler (HAN)', { measure_power: mcap(2470, { units: 'W', title: 'Effekt' }) });
if (!DEVICES.dm2) DEVICES.dm2 = mdev('dm2', 'Strømpris', { measure_strompris: mcap(1.16, { units: 'kr/kWh', title: 'Strømpris', decimals: 2 }) });
// Modellen: tre personer med portretter (samme som HA-demoen i runtime.html)
const avatar = (emoji, c1, c2) => { try { const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 192, 192); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, 192, 192); g.font = '118px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 96, 108); return c.toDataURL('image/png'); } catch (e) { return undefined; } };
if (!USERS.u3) USERS.u3 = { id: 'u3', name: 'Ola', present: false, asleep: false, role: 'user', enabled: true };
if (USERS.u1) USERS.u1.avatar = avatar('🧑🏽', '#f2b573', '#f28073');
if (USERS.u2) { USERS.u2.avatar = avatar('👩🏼', '#f285c9', '#ad99e6'); USERS.u2.present = true; }
USERS.u3.avatar = avatar('👨🏻', '#73b9f2', '#66d19e');
const BASE = 'http://homey.demo';
try { localStorage.setItem('ki-homey-auth', JSON.stringify({ url: BASE, token: 'demo', homeyId: 'demo', version: '12.4.0', name: 'Homey Pro' })); } catch (e) { /* */ }
const json = (v, status) => new Response(JSON.stringify(v == null ? {} : v), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
const orig = window.fetch.bind(window);
window.fetch = async (input, init) => {
  init = init || {};
  const s = String((input && input.url) || input);
  if (/^https:\/\/api\.met\.no\//.test(s)) return json(MET());
  if (!s.startsWith(BASE)) return orig(input, init);
  const u = new URL(s), p = decodeURIComponent(u.pathname.replace(/^\/api\//, '')), m = String(init.method || 'GET').toUpperCase();
  const body = init.body ? JSON.parse(init.body) : null;
  await new Promise((r) => setTimeout(r, 40)); // litt nettverk
  if (p === 'manager/system/ping') return new Response('', { headers: { 'X-Homey-ID': 'demo', 'X-Homey-Version': '12.4.0' } });
  if (m !== 'GET') {
    let x;
    if ((x = /^manager\/devices\/device\/([^/]+)\/capability\/([^/]+)$/.exec(p)) && DEVICES[x[1]] && DEVICES[x[1]].capabilitiesObj[x[2]]) DEVICES[x[1]].capabilitiesObj[x[2]].value = body && body.value;
    else if ((x = /^manager\/apps\/app\/([^/]+)\/setting\/(.+)$/.exec(p))) { const a = (APP_SETTINGS[x[1]] = APP_SETTINGS[x[1]] || {}); if (m === 'DELETE') delete a[x[2]]; else a[x[2]] = body && body.value; }
    else if ((x = /^manager\/logic\/variable\/([^/]+)$/.exec(p)) && VARIABLES[x[1]] && body && body.variable) VARIABLES[x[1]].value = body.variable.value;
    return json({});
  }
  if (/^manager\/insights\//.test(p)) return json({ values: insightValues() });
  const f = API[p];
  return f ? json(f()) : json({ error: 'not found' }, 404);
};
