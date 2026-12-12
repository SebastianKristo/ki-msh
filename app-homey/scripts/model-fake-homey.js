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
// Modellen (70.22): Tesla-appen (com.tesla.car: car + battery + climate), Apple TV (com.basmilius.apple) og en vannkoker
// som IKKE skal bli vanningssone
const sw = (v, t) => scap(v, t, { setable: true });
const tdev = (id, name, drv, caps, cls) => { DEVICES[id] = { id, name, zone: 'z0', class: cls || 'sensor', driverId: drv, available: true, ready: true, capabilitiesObj: caps }; DEVICES[id].capabilities = Object.keys(caps); };
if (!globalThis.KI_NOTESLA) {
  tdev('dtc', 'Model Y', 'homey:app:com.tesla.car:car', { car_doors_locked: sw(true, 'Doors'), car_sentry_mode: sw(false, 'Sentry mode'), car_trunk_front: sw(false, 'Front trunk'), car_trunk_rear: sw(false, 'Trunk'), car_shift_state: scap('P', 'Shift state'), meter_car_odo: scap(41230, 'Odometer', { units: 'km' }), measure_car_drive_speed: scap(0, 'Speed', { units: 'km/h' }), car_state: scap('online', 'State') }, 'car');
  tdev('dtb', 'Model Y Batteri', 'homey:app:com.tesla.car:battery', { measure_soc_level: scap(64, 'Battery level', { units: '%' }), measure_soc_range_estimated: scap(287, 'Range', { units: 'km' }), measure_charge_power: scap(7.2, 'Charge power', { units: 'kW' }), charging_state: scap('Charging', 'Charging state'), charging_port: sw(true, 'Charge port'), charging_port_cable: scap('IEC', 'Cable'), charging_on: sw(true, 'Charging'), measure_charge_limit_soc: scap(80, 'Charge limit', { units: '%' }), measure_charge_minutes_to_full_charge: scap(95, 'Minutes', { units: 'min' }) });
  tdev('dtk', 'Model Y Klima', 'homey:app:com.tesla.car:climate', { target_temperature: sw(21, 'Target'), measure_climate_temperature_in: scap(17.5, 'Inside', { units: '°C' }), measure_climate_temperature_out: scap(4, 'Outside', { units: '°C' }), climate_ac: scap(false, 'A/C'), climate_preconditioning: sw(false, 'Preconditioning'), climate_defrost: sw(false, 'Defrost'), climate_window_vent: sw(false, 'Window vent') });
}
tdev('datv', 'Apple TV Stue', 'homey:app:com.basmilius.apple:apple-tv', { onoff: sw(true, 'On'), speaker_playing: sw(true, 'Playing'), speaker_track: scap('Severance', 'Track'), speaker_artist: scap('Apple TV+', 'Artist'), now_playing_app: scap('Apple TV', 'App'), volume_up: sw(false, 'Vol+'), volume_down: sw(false, 'Vol-'), speaker_next: sw(false, 'Next'), speaker_prev: sw(false, 'Prev'),
  remote_up: sw(false, 'Up'), remote_down: sw(false, 'Down'), remote_left: sw(false, 'Left'), remote_right: sw(false, 'Right'), remote_select: sw(false, 'Select'), remote_home: sw(false, 'Home'), remote_back: sw(false, 'Back'), remote_playpause: sw(false, 'Play/pause') }, 'settopbox');
tdev('dkok', 'S02 Vannkoker', 'homey:app:no.test:plug', { onoff: sw(true, 'På'), measure_power: scap(1800, 'Effekt', { units: 'W' }) }, 'socket');
{ const a0 = API['manager/apps/app/']; API['manager/apps/app/'] = () => ({ ...a0(), 'com.tesla.car': { id: 'com.tesla.car', name: { en: 'Tesla' }, version: '3.0.0', state: 'running', enabled: true }, 'com.basmilius.apple': { id: 'com.basmilius.apple', name: { en: 'Apple' }, version: '1.0.0', state: 'running', enabled: true } }); }
// Modellen (70.22): UniFi Protect-kameraer (com.ubnt.unifiprotect) – kamerabilde «snapshot» via /api/image/<id>
[['dcam1', 'Inngang', 'z0'], ['dcam2', 'Hage', 'z0'], ['dcam3', 'Stue kamera', 'z0']].forEach(([id, name, zone], i) => {
  tdev(id, name, 'homey:app:com.ubnt.unifiprotect:protectcamera', { alarm_motion: scap(i === 0, 'Bevegelse'), camera_recording_status: scap(true, 'Opptak'), camera_recording_mode: scap('always', 'Opptaksmodus'), camera_connection_status: scap(true, 'Tilkoblet'), last_motion_at: scap(Date.now() - 600e3, 'Siste bevegelse') }, 'camera');
  DEVICES[id].zone = zone; const hue = [205, 130, 30][i], svg = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="hsl(${hue} 35% 42%)"/><stop offset="1" stop-color="hsl(${hue} 30% 14%)"/></linearGradient></defs><rect width="640" height="360" fill="url(#g)"/><rect y="250" width="640" height="110" fill="hsl(${hue} 25% 18%)"/><text x="20" y="340" font-family="monospace" font-size="18" fill="#fff" opacity=".8">${name.toUpperCase()} · UNIFI PROTECT</text></svg>`;
  DEVICES[id].images = [{ id: 'snapshot', type: 'camera', title: 'Snapshot', imageObj: { id: 'img' + id, url: 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg), lastUpdated: new Date().toISOString() } }];
});
{ const a0 = API['manager/apps/app/']; API['manager/apps/app/'] = () => ({ ...a0(), 'com.ubnt.unifiprotect': { id: 'com.ubnt.unifiprotect', name: { en: 'UniFi Protect' }, version: '1.2.17', state: 'running', enabled: true } }); }
// Modellen: Hjemmealarm-appen (no.kristo.alarm, Ring Keypad) – alarmpanelet (d13) + appens API (/status, /mode)
const ALARM = { mode: 'disarmed', phase: 'idle', phaseEndsAt: null, changedAt: Date.now() - 3 * 3600e3, changedBy: 'Sebastian' };
if (DEVICES.d13 && !globalThis.KI_NOALARMDEV) { DEVICES.d13.driverId = 'homey:app:no.kristo.alarm:panel'; DEVICES.d13.name = 'Alarmpanel'; }
if (globalThis.KI_NOALARMDEV) delete DEVICES.d13; // test: Hjemmealarm uten Alarmpanel-enheten (bare app-API-et)
{ const a0 = API['manager/apps/app/']; API['manager/apps/app/'] = () => ({ ...a0(), 'no.kristo.alarm': { id: 'no.kristo.alarm', name: { no: 'Hjemmealarm', en: 'Home Alarm' }, version: '1.0.5', state: 'running', enabled: true, settings: true, origin: 'devkit_install', author: { name: 'Sebastian Kristoffersen' } } }); }
// Modellen: Nattmodus-appen (no.kristo.nattmodus, homey-apps/nattmodus) – Nattmodus- og Homey-system-enheten + appens API
const NATT = { on: false, since: null, source: null, config: { auto_on: { time: '23:30', sleep: true }, auto_off: { weekday: '06:30', weekend: '08:30', wake: true, earliest: '05:00', away: true }, on_actions: { lights: true, zones: [], exclude: [], media: true, alarm: 'partially_armed' }, off_actions: { alarm: 'disarmed' } }, log: [] };
if (!globalThis.KI_NONATT) {
  tdev('dnm', 'Nattmodus', 'homey:app:no.kristo.nattmodus:nattmodus', { onoff: sw(false, 'Nattmodus'), nattmodus_status: scap('Av · på kl. 23:30', 'Status'), nattmodus_vekking: scap('06:30 (i morgen)', 'Neste vekking') }, 'other');
  tdev('dsy', 'Homey-system', 'homey:app:no.kristo.nattmodus:system', { system_cpu: scap(12, 'CPU-last', { units: '%' }), system_memory: scap(63, 'Minne brukt', { units: '%' }), system_storage: scap(41, 'Lagring brukt', { units: '%' }), system_uptime: scap(312, 'Oppetid', { units: 't' }), system_offline: scap(2, 'Enheter offline'), system_devices: scap(84, 'Enheter'), system_version: scap('12.4.1', 'Homey-versjon') });
  API['manager/apps/app/no.kristo.nattmodus/setting'] = () => ({ config: NATT.config, state: { on: !!DEVICES.dnm.capabilitiesObj.onoff.value, since: NATT.since, source: NATT.source }, log: NATT.log });
  const a0 = API['manager/apps/app/']; API['manager/apps/app/'] = () => ({ ...a0(), 'no.kristo.nattmodus': { id: 'no.kristo.nattmodus', name: { no: 'Nattmodus', en: 'Night Mode' }, version: '1.0.0', state: 'running', enabled: true, settings: true, origin: 'devkit_install', author: { name: 'Sebastian Kristo Jemtland' } } });
}
const nattStatus = () => { const on = !!(DEVICES.dnm && DEVICES.dnm.capabilitiesObj.onoff.value); return { on, since: NATT.since, source: NATT.source, text: on ? 'På' : 'Av · på kl. ' + NATT.config.auto_on.time, wake: { time: NATT.config.auto_off.weekday, day: 'tomorrow' }, users: Object.values(USERS).map((u) => ({ id: u.id, name: u.name, present: !!u.present, asleep: !!u.asleep })), config: NATT.config, log: NATT.log, system: { cpu: 12, memory: 63, storage: 41, uptime: 312, devices: 84, offline: 2, version: '12.4.1' } }; };
const alarmStatus = () => {
  if (ALARM.phase === 'exit_delay' && ALARM.phaseEndsAt < Date.now()) Object.assign(ALARM, { phase: 'idle', phaseEndsAt: null });
  if (DEVICES.d13 && DEVICES.d13.capabilitiesObj.homealarm_state) DEVICES.d13.capabilitiesObj.homealarm_state.value = ALARM.mode;
  return { ...ALARM, modeName: { disarmed: 'Av', partially_armed: 'Hjemme', armed: 'Borte' }[ALARM.mode], bypassed: [], bypassedNames: '', pending: [], lockedUntil: null,
    sensors: [{ id: 'd5', name: 'Ytterdør', zone: 'Gang', available: true, active: false }, { id: 'd6', name: 'Bevegelse gang', zone: 'Gang', available: true, active: false }, { id: 'd7', name: 'Terrassedør', zone: 'Stue', available: true, active: true }],
    keypads: [{ name: 'Ring Keypad gang', available: true }], log: [], privacy: {}, now: Date.now() };
};
const KIB = { boost: null };
const KIM = { aktiv: true, skygge: false, maksTimeKwh: 6, minTimeKwh: 3, reserveToppKwh: 0.3, reserveUregulertKw: 0.35, maalTrinnKw: null, dagStart: '06:00', nattStart: '23:00', planAktiv: true, shedGulvMaks: 3, shedPanelMaks: 2 }, KIO = {};
const kiHus = () => ({ modus: 'hjemme', borte: false, bereder: { status: KIB.boost ? 'Boost' : 'Varm', forklaring: KIB.boost ? 'Boost — varmer nå.' : 'Termostaten har koblet ut — vannet er på settpunkt.', bryter: DEVICES.dvvb.capabilitiesObj.onoff.value, effekt_w: KIB.boost ? 2000 : 0,
  varmer: !!KIB.boost, mettet: !KIB.boost, dager_siden_varm: 1.4, legionella_ok: true, forfalt: false, tvungen: false, legionella: 'sikret', legionella_tekst: 'Sikret: varm for 1.4 dager siden (målet er hver 7. dag).',
  sist_varm: new Date(Date.now() - 1.4 * 864e5).toISOString(), frist: '06:30', klar_til_frist: true, frist_tekst: 'Varmt til kl. 06:30.', maa_rekke: false, behov_min: 90, boost_til: KIB.boost, billige_timer: [1, 2, 3, 4], logg: [] } });
const KI_INNST = { borteMinTemp: 12, borteTempPanel: 16, borteTempGulv: 18, borteTempBad: 22, vvb: { bryter: { enhet: 'dvvb', kap: 'onoff' }, effekt: { enhet: 'dvvb', kap: 'measure_power' }, intervallDager: 7, maksDager: 10, vinduStart: '00:00', klarInnen: '06:30' } };
// Modellen: tre personer med portretter (samme som HA-demoen i runtime.html)
const avatar = (emoji, c1, c2) => { try { const c = document.createElement('canvas'); c.width = c.height = 192; const g = c.getContext('2d'); const gr = g.createLinearGradient(0, 0, 192, 192); gr.addColorStop(0, c1); gr.addColorStop(1, c2); g.fillStyle = gr; g.fillRect(0, 0, 192, 192); g.font = '118px "Apple Color Emoji","Noto Color Emoji","Segoe UI Emoji",sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(emoji, 96, 108); return c.toDataURL('image/png'); } catch (e) { return undefined; } };
if (!USERS.u3) USERS.u3 = { id: 'u3', name: 'Ola', present: false, asleep: false, role: 'user', enabled: true };
if (USERS.u1) USERS.u1.avatar = avatar('🧑🏽', '#f2b573', '#f28073');
if (USERS.u2) { USERS.u2.avatar = avatar('👩🏼', '#f285c9', '#ad99e6'); USERS.u2.present = true; }
USERS.u3.avatar = avatar('👨🏻', '#73b9f2', '#66d19e');
const BASE = 'http://homey.demo', HA_BASE = 'http://ha.demo';
if (!/onboard/.test(location.search)) window.__kiNoOnboard = true; // Fiks 70.24: modellen åpner dashbordet direkte (…&onboard viser onboardingen)
try { if (!globalThis.KI_NOHAPOS && !localStorage.getItem('ki-ha-pos')) localStorage.setItem('ki-ha-pos', JSON.stringify({ url: HA_BASE, token: 'demo' })); } catch (e) { /* */ }
try { localStorage.setItem('ki-homey-auth', JSON.stringify({ url: BASE, token: 'demo', homeyId: 'demo', version: '12.4.0', name: 'Homey Pro' })); } catch (e) { /* */ }
const json = (v, status) => new Response(JSON.stringify(v == null ? {} : v), { status: status || 200, headers: { 'Content-Type': 'application/json' } });
const orig = window.fetch.bind(window);
window.fetch = async (input, init) => {
  init = init || {};
  const s = String((input && input.url) || input);
  if (/^https:\/\/api\.met\.no\//.test(s)) return json(MET());
  // Fiks 70.23: Home Assistant bare for posisjon – personer + soner (Ola er på jobb)
  if (s.startsWith(HA_BASE)) {
    if (!/\/api\/states$/.test(s)) return json({ message: 'not found' }, 404);
    const z = (id, name, icon, lat, lon, n) => ({ entity_id: 'zone.' + id, state: String(n || 0), attributes: { friendly_name: name, icon, latitude: lat, longitude: lon, radius: 150, passive: false }, last_changed: new Date().toISOString() });
    const per = Object.values(USERS).map((u) => ({ entity_id: 'person.' + u.name.toLowerCase().replace(/[^a-z0-9]+/g, '_'), state: u.present ? 'home' : u.id === 'u3' ? 'Jobb' : 'not_home', attributes: { friendly_name: u.name, latitude: u.id === 'u3' ? 59.9133 : 59.92, longitude: u.id === 'u3' ? 10.7389 : 10.75, gps_accuracy: 12, source: 'device_tracker.' + u.name.toLowerCase() + '_iphone' }, last_changed: new Date(Date.now() - 2 * 3600e3).toISOString() }));
    return json([...per, z('home', 'Hjem', 'mdi:home', 59.92, 10.75, Object.values(USERS).filter((u) => u.present).length), z('jobb', 'Jobb', 'mdi:briefcase', 59.9133, 10.7389, 1), z('hytta', 'Hytta', 'mdi:pine-tree', 61.1, 9.3), z('skole', 'Skole', 'mdi:school', 59.93, 10.76)]);
  }
  if (!s.startsWith(BASE)) return orig(input, init);
  const u = new URL(s), p = decodeURIComponent(u.pathname.replace(/^\/api\//, '')), m = String(init.method || 'GET').toUpperCase();
  const body = init.body ? JSON.parse(init.body) : null;
  await new Promise((r) => setTimeout(r, 40)); // litt nettverk
  if (p === 'manager/system/ping') return new Response('', { headers: { 'X-Homey-ID': 'demo', 'X-Homey-Version': '12.4.0' } });
  if (/^app\/no\.kristo\.kienergi\//.test(p) && globalThis.KI_NOHUS) return json({ error: 'forbidden' }, 403);
  if (p === 'app/no.kristo.kienergi/motor') { const d = new Date(), mi = 59 - d.getMinutes(); return json({ tid: d.toISOString(), aktiv: KIM.aktiv, skygge: KIM.skygge, status: KIM.aktiv ? 'gul' : 'av', forklaring: 'Følger med: timen ligger an til 4,1 kWh av 5.', budsjett: { grense: 5, forbrukt: 1.9, igjen: 3.1, minutter_igjen: mi, tillatt_kw: 3.4 }, forventet_time_kwh: 4.1, forventet_kw: 3.2, ledig_kw: 0.4, soner: [{ key: 'stue', navn: 'Stue', type: 'panel', prio: 1, levende: true, styrt: true, temp: 21.2, settpunkt_naa: 22, settpunkt: 22, mal: KIO.stue || 22, krav: 21, effekt: 1.2, effekt_w: 1150, handling: 'normal', forklaring: KIO.stue ? 'Overstyrt fra dashbordet' : 'Holder målet.' }, { key: 'bad', navn: 'Bad', type: 'gulv', prio: 2, levende: true, styrt: true, temp: 24.1, settpunkt_naa: 24, settpunkt: 24, mal: 24, krav: 23, effekt: 0.8, effekt_w: 0, handling: 'normal', forklaring: 'Holder målet.' }, { key: 'soverom', navn: 'Soverom', type: 'panel', prio: 3, levende: true, styrt: true, temp: 18.4, settpunkt_naa: 17, settpunkt: 17, mal: 18, krav: 16, effekt: 0.6, effekt_w: 0, handling: 'senket', senket: 1, forklaring: 'Senket i dyre timer.' }] }); }
  if (p === 'app/no.kristo.kienergi/status') return json({ tid: new Date().toISOString(), effekt_w: 3180, pris: { spot: 0.92, total: 1.58, strompris: 1.41, norgespris_aktiv: false }, maaned: { maaned: new Date().toISOString().slice(0, 7), kwh: 612.4, kwh_dag: 388.1, kwh_natt: 224.3, strom_kr: 541.3, stromstotte_kr: 0, energiledd_kr: 187.6, avgifter_kr: 98.4, fastledd_kr: 126.9, nettleie_kr: 314.5, nettleie_total_kr: 314.5, kostnad_kr: 954.2, estimert_kr: 1720, norgespris_besparelse_kr: 42.7, norgespris_kompensasjon_kr: 0 }, nettleie: { tariff: 'dag', kapasitetsledd: 415, kapasitetstrinn_nr: 2, kapasitetstrinn: '5–10 kW', snitt_topp_kw: 5.31, topper: [{ dato: '2026-12-09', time: 9, kw: 5.76 }, { dato: '2026-12-04', time: 18, kw: 5.42 }, { dato: '2026-12-02', time: 7, kw: 4.75 }], margin_kw: 4.24, neste_trinn_pris: 600, kapasitetsvarsel: false }, idag: { kwh: 38.2, kostnad_kr: 61.4 }, time: { kwh: 1.9 } });
  if (p === 'app/no.kristo.kienergi/priser') { const d = new Date(); d.setMinutes(0, 0, 0); d.setHours(0); return json({ prisomraade: 'NO1', mva: 0.25, timer: Array.from({ length: 48 }, (_, i) => ({ start: new Date(d.valueOf() + i * 3600e3).toISOString(), spot_eks_mva: Math.round((0.55 + 0.35 * Math.sin((i % 24 - 6) / 24 * 2 * Math.PI)) * 1000) / 1000 })) }); }
  { const x = /^manager\/presence\/user\/([^/]+)\/(present|asleep)$/.exec(p); if (x && m === 'PUT' && USERS[x[1]]) { USERS[x[1]][x[2]] = !!(body && body.value); return json({}); } }
  { const x = /^manager\/flow\/flowcardaction\/[^/]+\/([^/]+)\/run$/.exec(p); if (x && m === 'POST') { const a = (body && body.args) || {}; if (/ufv_set_recording_mode$/.test(x[1]) && a.device && DEVICES[a.device.id]) DEVICES[a.device.id].capabilitiesObj.camera_recording_mode.value = a.recording_mode; return json({}); } }
  if (p === 'app/no.kristo.alarm/status') return json(alarmStatus());
  if (p === 'app/no.kristo.nattmodus/status') return json(nattStatus());
  if (p === 'app/no.kristo.nattmodus/night' && m === 'POST' && DEVICES.dnm) { const on = body && body.on === 'toggle' ? !DEVICES.dnm.capabilitiesObj.onoff.value : !!(body && body.on); DEVICES.dnm.capabilitiesObj.onoff.value = on; Object.assign(NATT, { since: new Date().toISOString(), source: 'app' }); NATT.log.unshift({ t: Date.now(), msg: 'Nattmodus ' + (on ? 'på' : 'av') + ' (appen)' }); return json(nattStatus()); }
  if (p === 'app/no.kristo.nattmodus/config' && m === 'POST') { if (body && body.config) NATT.config = body.config; return json(NATT.config); }
  if (p === 'app/no.kristo.nattmodus/zones') return json({ zones: Object.values(API['manager/zones/zone/']()).map((z) => ({ id: z.id, name: z.name, parent: z.parent || null })), lights: Object.values(DEVICES).filter((d) => d.class === 'light').map((d) => ({ id: d.id, name: d.name, zone: d.zone })) });
  if (p === 'app/no.kristo.alarm/mode' && m === 'POST') { const md = body && body.mode; if (!['armed', 'partially_armed', 'disarmed'].includes(md)) return json({ error: 'Ukjent modus' }, 400); Object.assign(ALARM, { mode: md, phase: md === 'disarmed' ? 'idle' : 'exit_delay', phaseEndsAt: md === 'disarmed' ? null : Date.now() + 30000, changedAt: Date.now(), changedBy: 'KI MSH' }); return json({ ok: true }); }
  if (p === 'app/no.kristo.kienergi/motorinnstillinger') { if (m === 'PUT' && body) for (const k of Object.keys(body)) if (k !== 'soner') KIM[k] = body[k]; return json({ ...KIM }); }
  if (p === 'app/no.kristo.kienergi/overstyr' && m === 'POST') { if (!['stue', 'bad', 'soverom'].includes(body && body.rom)) return json({ error: 'Ukjent rom: ' + (body && body.rom) }, 400); KIO[body.rom] = Number(body.temp); return json({ ok: true }); }
  if (p === 'app/no.kristo.kienergi/fjernoverstyring' && m === 'POST') { if (body && body.rom) delete KIO[body.rom]; else for (const k in KIO) delete KIO[k]; return json({ ok: true }); }
  if (p === 'app/no.kristo.kienergi/hus') return json(kiHus());
  if (p === 'app/no.kristo.kienergi/husinnstillinger') { if (m === 'PUT' && body) for (const k of Object.keys(body)) KI_INNST[k] = body[k]; return json(KI_INNST); }
  if (p === 'app/no.kristo.kienergi/bereder' && m === 'POST') { KIB.boost = body && body.handling === 'boost' ? new Date(Date.now() + (Number(body.minutter) || 60) * 60000).toISOString() : null; return json({ ok: true }); }
  if (m !== 'GET') {
    let x;
    if ((x = /^manager\/devices\/device\/([^/]+)\/capability\/([^/]+)$/.exec(p)) && DEVICES[x[1]] && DEVICES[x[1]].capabilitiesObj[x[2]]) DEVICES[x[1]].capabilitiesObj[x[2]].value = body && body.value;
    else if ((x = /^manager\/apps\/app\/([^/]+)\/setting\/(.+)$/.exec(p))) { const a = (APP_SETTINGS[x[1]] = APP_SETTINGS[x[1]] || {}); if (m === 'DELETE') delete a[x[2]]; else a[x[2]] = body && body.value; }
    else if ((x = /^manager\/logic\/variable\/([^/]+)$/.exec(p)) && VARIABLES[x[1]] && body && body.variable) VARIABLES[x[1]].value = body.variable.value;
    return json({});
  }
  // Fiks 70.24: Teslaens kilometerstand – 8 dager med kjøring (daglig kjøring regnes av endringen)
  if (/^manager\/insights\/log\/.*meter_car_odo/.test(p)) { const KM = [38, 52, 12, 0, 74, 41, 27, 18], end = Number((DEVICES.dtc && DEVICES.dtc.capabilitiesObj.meter_car_odo || {}).value) || 41210, d0 = new Date(); d0.setHours(0, 0, 0, 0); let odo = end - KM.reduce((a, b) => a + b, 0); const vals0 = []; for (let i = 7; i >= 0; i--) { const t0 = d0.valueOf() - i * 864e5; vals0.push({ t: new Date(t0 + 60e3).toISOString(), v: Math.round(odo * 10) / 10 }); odo += KM[7 - i]; vals0.push({ t: new Date(Math.min(Date.now() - 60e3, t0 + 18 * 3600e3)).toISOString(), v: Math.round(odo * 10) / 10 }); } return json({ values: vals0 }); }
  if (/^manager\/insights\//.test(p)) return json({ values: insightValues() });
  const f = API[p];
  return f ? json(f()) : json({ error: 'not found' }, 404);
};
