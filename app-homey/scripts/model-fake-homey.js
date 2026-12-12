// Falsk Homey Pro for den interaktive modellen (runtime.html?homeydemo): svarer på Homey Web API med testdataene i
// test/mock-homey.mjs og husker endringer (capabilities, appinnstillinger, variabler), så dashbordet oppfører seg som
// mot en ekte Homey. met.no får også testdata (modellen kan ikke hente noe utenfra).
import { API, DEVICES, APP_SETTINGS, VARIABLES, MET, USERS, insightValues } from '../../test/mock-homey.mjs';

// Modellen: husets strømmåler (HAN) og strømpris (som KI Energi / Tibber-appen), så prosa, Strøm og Fliser har tall
const mcap = (value, extra) => ({ value, lastUpdated: new Date().toISOString(), setable: false, getable: true, type: 'number', ...(extra || {}) });
const mdev = (id, name, caps) => ({ id, name, zone: 'z0', class: 'sensor', driverId: 'homey:app:no.test:sensor', available: true, ready: true, capabilities: Object.keys(caps), capabilitiesObj: caps });
if (!DEVICES.dm1) DEVICES.dm1 = mdev('dm1', 'Strømmåler (HAN)', { measure_power: mcap(2470, { units: 'W', title: 'Effekt' }) });
if (!DEVICES.dm2) DEVICES.dm2 = mdev('dm2', 'Strømpris', { measure_strompris: mcap(1.16, { units: 'kr/kWh', title: 'Strømpris', decimals: 2 }) });
// Modellen: KI Energi-appen (no.kristo.kienergi 0.8.0) – Energimotoren med app-ID-en bare i driverUri (som noen svar
// fra Homey), varmtvannsberederen og appens eget API (/hus, /husinnstillinger, /bereder), så Klima og VVB-delen vises
const scap = (value, title, extra) => ({ value, lastUpdated: new Date().toISOString(), setable: false, getable: true, type: typeof value === 'number' ? 'number' : typeof value === 'boolean' ? 'boolean' : 'string', title, ...(extra || {}) });
if (!DEVICES.dki) DEVICES.dki = { id: 'dki', name: 'Energimotor', zone: 'z0', class: 'other', driverId: 'homey:app:no.kristo.kienergi:energimotor', available: true, ready: true,
  capabilitiesObj: { onoff: scap(true, 'Motor', { setable: true }), ki_motor_status: scap('God margin', 'Status'), ki_motor_forklaring: scap('Godt innenfor timens grense.', 'Forklaring'),
    ki_time_grense: scap(4.8, 'Timens grense', { units: 'kWh' }), ki_time_brukt: scap(1.9, 'Brukt denne timen', { units: 'kWh' }), ki_time_forventet: scap(3.6, 'Timen ligger an til', { units: 'kWh' }),
    ki_ledig_effekt: scap(2.3, 'Ledig effekt', { units: 'kW' }), ki_modus: scap('Hjemme', 'Modus'), ki_bereder_status: scap('Varm', 'Bereder'), ki_legionella_ok: scap(true, 'Legionellasikret'),
    ki_bereder_dager: scap(1.4, 'Dager siden berederen var varm', { units: 'd' }), ki_bereder_overstyr: scap('av', 'Overstyr bereder', { setable: true }) } };
DEVICES.dki.capabilities = Object.keys(DEVICES.dki.capabilitiesObj);
if (globalThis.KI_NODEV) { delete DEVICES.dki; delete DEVICES.d18; } // test: KI Energi uten Energimotor-enheten (bare app-API-et)
{ const a0 = API['manager/apps/app/']; API['manager/apps/app/'] = () => ({ ...a0(), 'no.kristo.kienergi': { id: 'no.kristo.kienergi', name: { no: 'KI Energi', en: 'KI Energi' }, version: '0.8.1', state: 'running', enabled: true, settings: true, origin: 'devkit_install', author: { name: 'Sebastian Kristoffersen' } } }); }
if (!DEVICES.dvvb) DEVICES.dvvb = { id: 'dvvb', name: 'Varmtvannsbereder', zone: 'z0', class: 'socket', driverId: 'homey:app:no.test:plug', available: true, ready: true,
  capabilitiesObj: { onoff: scap(false, 'På', { setable: true }), measure_power: scap(0, 'Effekt', { units: 'W' }) } };
DEVICES.dvvb.capabilities = Object.keys(DEVICES.dvvb.capabilitiesObj);
// Modellen: Hjemmealarm-appen (no.kristo.alarm, Ring Keypad) – alarmpanelet (d13) + appens API (/status, /mode)
const ALARM = { mode: 'disarmed', phase: 'idle', phaseEndsAt: null, changedAt: Date.now() - 3 * 3600e3, changedBy: 'Sebastian' };
if (DEVICES.d13 && !globalThis.KI_NOALARMDEV) { DEVICES.d13.driverId = 'homey:app:no.kristo.alarm:panel'; DEVICES.d13.name = 'Alarmpanel'; }
if (globalThis.KI_NOALARMDEV) delete DEVICES.d13; // test: Hjemmealarm uten Alarmpanel-enheten (bare app-API-et)
{ const a0 = API['manager/apps/app/']; API['manager/apps/app/'] = () => ({ ...a0(), 'no.kristo.alarm': { id: 'no.kristo.alarm', name: { no: 'Hjemmealarm', en: 'Home Alarm' }, version: '1.0.5', state: 'running', enabled: true, settings: true, origin: 'devkit_install', author: { name: 'Sebastian Kristoffersen' } } }); }
const alarmStatus = () => {
  if (ALARM.phase === 'exit_delay' && ALARM.phaseEndsAt < Date.now()) Object.assign(ALARM, { phase: 'idle', phaseEndsAt: null });
  if (DEVICES.d13 && DEVICES.d13.capabilitiesObj.homealarm_state) DEVICES.d13.capabilitiesObj.homealarm_state.value = ALARM.mode;
  return { ...ALARM, modeName: { disarmed: 'Av', partially_armed: 'Hjemme', armed: 'Borte' }[ALARM.mode], bypassed: [], bypassedNames: '', pending: [], lockedUntil: null,
    sensors: [{ id: 'd5', name: 'Ytterdør', zone: 'Gang', available: true, active: false }, { id: 'd6', name: 'Bevegelse gang', zone: 'Gang', available: true, active: false }, { id: 'd7', name: 'Terrassedør', zone: 'Stue', available: true, active: true }],
    keypads: [{ name: 'Ring Keypad gang', available: true }], log: [], privacy: {}, now: Date.now() };
};
const KIB = { boost: null };
const KIM = { aktiv: true, skygge: false }, KIO = {};
const kiHus = () => ({ modus: 'hjemme', bereder: { status: KIB.boost ? 'Boost' : 'Varm', forklaring: KIB.boost ? 'Boost — varmer nå.' : 'Termostaten har koblet ut — vannet er på settpunkt.', bryter: DEVICES.dvvb.capabilitiesObj.onoff.value, effekt_w: KIB.boost ? 2000 : 0,
  varmer: !!KIB.boost, mettet: !KIB.boost, dager_siden_varm: 1.4, legionella_ok: true, forfalt: false, tvungen: false, legionella: 'sikret', legionella_tekst: 'Sikret: varm for 1.4 dager siden (målet er hver 7. dag).',
  sist_varm: new Date(Date.now() - 1.4 * 864e5).toISOString(), frist: '06:30', klar_til_frist: true, frist_tekst: 'Varmt til kl. 06:30.', maa_rekke: false, behov_min: 90, boost_til: KIB.boost, billige_timer: [1, 2, 3, 4], logg: [] } });
const KI_INNST = { vvb: { bryter: { enhet: 'dvvb', kap: 'onoff' }, effekt: { enhet: 'dvvb', kap: 'measure_power' }, intervallDager: 7, maksDager: 10, vinduStart: '00:00', klarInnen: '06:30' } };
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
  if (/^app\/no\.kristo\.kienergi\//.test(p) && globalThis.KI_NOHUS) return json({ error: 'forbidden' }, 403);
  if (p === 'app/no.kristo.kienergi/motor') { const d = new Date(), mi = 59 - d.getMinutes(); return json({ tid: d.toISOString(), aktiv: KIM.aktiv, skygge: KIM.skygge, status: KIM.aktiv ? 'gul' : 'av', forklaring: 'Følger med: timen ligger an til 4,1 kWh av 5.', budsjett: { grense: 5, forbrukt: 1.9, igjen: 3.1, minutter_igjen: mi, tillatt_kw: 3.4 }, forventet_time_kwh: 4.1, forventet_kw: 3.2, ledig_kw: 0.4, soner: [{ key: 'stue', navn: 'Stue', type: 'panel', prio: 1, levende: true, styrt: true, temp: 21.2, settpunkt_naa: 22, settpunkt: 22, mal: KIO.stue || 22, krav: 21, effekt: 1.2, effekt_w: 1150, handling: 'normal', forklaring: KIO.stue ? 'Overstyrt fra dashbordet' : 'Holder målet.' }, { key: 'bad', navn: 'Bad', type: 'gulv', prio: 2, levende: true, styrt: true, temp: 24.1, settpunkt_naa: 24, settpunkt: 24, mal: 24, krav: 23, effekt: 0.8, effekt_w: 0, handling: 'normal', forklaring: 'Holder målet.' }, { key: 'soverom', navn: 'Soverom', type: 'panel', prio: 3, levende: true, styrt: true, temp: 18.4, settpunkt_naa: 17, settpunkt: 17, mal: 18, krav: 16, effekt: 0.6, effekt_w: 0, handling: 'senket', senket: 1, forklaring: 'Senket i dyre timer.' }] }); }
  if (p === 'app/no.kristo.kienergi/status') return json({ tid: new Date().toISOString(), effekt_w: 3180, pris: { spot: 0.92, total: 1.58, strompris: 1.41, norgespris_aktiv: false }, maaned: { kwh: 612.4, kostnad_kr: 954.2, estimert_kr: 1720 }, idag: { kwh: 38.2, kostnad_kr: 61.4 }, time: { kwh: 1.9 } });
  if (p === 'app/no.kristo.kienergi/priser') { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(0); return json({ prisomraade: 'NO1', mva: 0.25, timer: Array.from({ length: 48 }, (_, i) => ({ start: new Date(d.valueOf() + i * 3600e3).toISOString(), spot_eks_mva: Math.round((0.55 + 0.35 * Math.sin((i % 24 - 6) / 24 * 2 * Math.PI)) * 1000) / 1000 })) }); }
  if (p === 'app/no.kristo.alarm/status') return json(alarmStatus());
  if (p === 'app/no.kristo.alarm/mode' && m === 'POST') { const md = body && body.mode; if (!['armed', 'partially_armed', 'disarmed'].includes(md)) return json({ error: 'Ukjent modus' }, 400); Object.assign(ALARM, { mode: md, phase: md === 'disarmed' ? 'idle' : 'exit_delay', phaseEndsAt: md === 'disarmed' ? null : Date.now() + 30000, changedAt: Date.now(), changedBy: 'KI MSH' }); return json({ ok: true }); }
  if (p === 'app/no.kristo.kienergi/motorinnstillinger') { if (m === 'PUT' && body) for (const k of ['aktiv', 'skygge']) if (typeof body[k] === 'boolean') KIM[k] = body[k]; return json({ ...KIM }); }
  if (p === 'app/no.kristo.kienergi/overstyr' && m === 'POST') { if (!['stue', 'bad', 'soverom'].includes(body && body.rom)) return json({ error: 'Ukjent rom: ' + (body && body.rom) }, 400); KIO[body.rom] = Number(body.temp); return json({ ok: true }); }
  if (p === 'app/no.kristo.kienergi/fjernoverstyring' && m === 'POST') { if (body && body.rom) delete KIO[body.rom]; else for (const k in KIO) delete KIO[k]; return json({ ok: true }); }
  if (p === 'app/no.kristo.kienergi/hus') return json(kiHus());
  if (p === 'app/no.kristo.kienergi/husinnstillinger') return json(KI_INNST);
  if (p === 'app/no.kristo.kienergi/bereder' && m === 'POST') { KIB.boost = body && body.handling === 'boost' ? new Date(Date.now() + (Number(body.minutter) || 60) * 60000).toISOString() : null; return json({ ok: true }); }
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
