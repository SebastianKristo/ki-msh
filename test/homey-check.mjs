// KI MSH Homey (app-homey/): husmodellen fra Homey → HA-form, tjenestekall → capabilities/flows/variabler, historikk,
// og (når app-homey/www er bygget) hele dashbordet ende til ende mot en falsk Homey.
// Kjør: node test/homey-check.mjs   (ende til ende: cd app-homey && npm ci && npm run build først)
import { existsSync, mkdirSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { join, dirname, extname } from 'node:path';
import { fileURLToPath } from 'node:url';
import * as H from '../app-homey/web/live-homey.js';
import { createRequire } from 'node:module';
import { RAW, API, DEVICES, MET, insightValues, APP_SETTINGS } from './mock-homey.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
let fails = 0, n = 0;
const ok = (c, msg, extra) => { n++; if (c) console.log('  ✓', msg); else { fails++; console.log('  ✗', msg, extra !== undefined ? JSON.stringify(extra) : ''); } };

console.log('Husmodellen (buildModel)');
const ids = {};
const isTeslaRaw = (d) => /tesla/i.test(String((d && d.driverId) || ''));
const m = H.buildModel(RAW(), ids, new Date('2026-06-21T12:00:00Z'));
const S = m.states;
ok(Object.keys(m.floors).sort().join() === '1_etasje,2_etasje', 'etasjer fra sonene under Hjem som har undersoner', Object.keys(m.floors));
ok(m.areas.stue && m.areas.stue.floor_id === '1_etasje' && m.areas.kjokken && m.areas.bad.floor_id === '2_etasje', 'rom → områder med riktig etasje (æøå i ID-en)', Object.keys(m.areas));
ok(m.areas.hage && m.areas.hage.floor_id === null && m.areas.hjem, 'sone rett under Hjem og Hjem med enheter → områder uten etasje');
ok(!m.areas['1_etasje'], 'ren etasje (uten egne enheter) er ikke et område');
ok(m.areas.stue.icon === 'mdi:sofa' && m.areas.bad.icon === 'mdi:shower', 'soneikoner → mdi-ikoner');
const L = S['light.taklampe'];
ok(L && L.state === 'on' && L.attributes.brightness === 153 && L.attributes.color_mode === 'color_temp' && L.attributes.color_temp_kelvin === 3275, 'lys: på, lysstyrke 0–255, fargetemperatur i kelvin', L && L.attributes);
ok(L.attributes.supported_color_modes.join() === 'hs,color_temp', 'lys: støttede fargemoduser');
ok(S['light.leselampe'].state === 'off' && S['light.leselampe'].attributes.brightness === null, 'lys av: brightness null (som HA)');
const C = S['climate.termostat'];
ok(C && C.state === 'heat' && C.attributes.temperature === 21 && C.attributes.current_temperature === 20.6 && C.attributes.hvac_modes.join() === 'heat,auto,off', 'termostat → climate', C && C.attributes);
ok(S['climate.varmekabel'] && S['climate.varmekabel'].attributes.hvac_modes.includes('off'), 'varmekabel med onoff → climate med «off»');
ok(S['cover.gardin'].state === 'open' && S['cover.gardin'].attributes.current_position === 80 && S['cover.gardin'].attributes.device_class === 'curtain', 'gardin → cover med posisjon');
ok(S['media_player.sonos'].state === 'playing' && S['media_player.sonos'].attributes.media_title === 'So What' && S['media_player.sonos'].attributes.volume_level === 0.25, 'høyttaler → media_player');
ok(S['switch.kaffetrakter'].attributes.device_class === 'outlet' && S['sensor.kaffetrakter_power'].attributes.unit_of_measurement === 'W' && S['sensor.kaffetrakter_energy'].attributes.state_class === 'total_increasing', 'stikkontakt → switch + effekt/energi-sensorer');
ok(S['binary_sensor.bevegelse_motion'].attributes.device_class === 'motion' && S['sensor.bevegelse_illuminance'] && m.entities['sensor.bevegelse_battery'].entity_category === 'diagnostic', 'sensor: bevegelse, lys, batteri (diagnostikk)');
ok(S['sensor.sensor_temperature'].state === '18.2' && S['sensor.sensor_temperature'].attributes.device_class === 'temperature' && m.entities['sensor.sensor_temperature'].area_id === 'soverom', 'temperatursensor i rom (sensor.*_temperature med område)');
ok(S['lock.ytterdor'].state === 'locked' && S['binary_sensor.ytterdor_contact'].attributes.device_class === 'door', 'lås + dørkontakt');
ok(S['switch.vanning_sone2'] && S['switch.vanning'], 'ekstra bryter (onoff.sone2) → egen switch');
ok(S['vacuum.stovsuger'].state === 'docked' && S['alarm_control_panel.alarm'].state === 'disarmed', 'støvsuger og alarm');
ok(S['switch.gammel_bryter'].state === 'unavailable', 'utilgjengelig enhet → unavailable');
ok(S['scene.god_natt'] && S['scene.kinokveld'] && S['script.morgenrutine'] && !S['script.ikke_manuell'], 'flows som kan startes → scene (mappe Scener) / script; andre utelates');
ok(S['person.sebastian'].state === 'home' && S['person.kari'].state === 'not_home', 'brukere → personer (hjemme/borte)');
{ // Fiks 70.23: Home Assistant bare for posisjon – Homey avgjør hjemme/borte, HA gir sonen
  const rp = RAW(); const per = (id, name, st) => ({ entity_id: id, state: st, attributes: { friendly_name: name, latitude: 60.1, longitude: 10.2 } });
  rp.haPos = { url: 'http://ha', map: {}, persons: [per('person.sebastian_k', 'Sebastian Kristo', 'Jobb'), per('person.kari', 'Kari', 'home')], zones: [{ entity_id: 'zone.jobb', state: '1', attributes: { friendly_name: 'Jobb', latitude: 60.1, longitude: 10.2, radius: 100 } }] };
  const usr = Object.values(rp.users); const seb = usr.find((u) => /sebastian/i.test(u.name)); if (seb) seb.present = false;
  const P = H.buildModel(rp, {}, new Date('2026-06-21T12:00:00Z')).states;
  ok(P['person.sebastian'].state === 'Jobb' && P['person.sebastian'].attributes.latitude === 60.1 && P['person.kari'].state === 'not_home' && P['zone.jobb'] && P['zone.jobb'].attributes.radius === 100,
    'posisjon fra HA: borte i Homey → HA-sonen (fornavn-treff); HA «home» men Homey borte → not_home; zone.* fra HA', [P['person.sebastian'].state, P['person.kari'].state]);
  rp.haPos.map = { [seb.id]: '-' }; ok(H.buildModel(rp, {}, new Date()).states['person.sebastian'].state === 'not_home', 'posisjon fra HA: «Ingen» i koblingen → bare Homey');
}
ok(S['input_boolean.gjestemodus'].state === 'off' && S['input_number.maltemperatur'].state === '21.5' && S['input_text.hilsen'], 'logikk-variabler → hjelpere');
ok(S['sun.sun'] && S['sun.sun'].state === 'above_horizon' && S['sun.sun'].attributes.next_setting, 'sun.sun regnes ut fra Homeys posisjon (Oslo midt på dagen = oppe)');
ok(m.entities['light.taklampe'].device_id === 'd1' && m.devices.d1.area_id === 'stue', 'entitets- og enhetsregister kobler til rom');
// Fiks 69: egne capabilities fra Homey-apper (3D-printere, KI Energi)
ok(S['sensor.bambu_lab_p1s_print_status'] && S['sensor.bambu_lab_p1s_print_status'].state === 'Printing' && S['sensor.bambu_lab_p1s_print_progress'].state === '42' && S['sensor.bambu_lab_p1s_nozzle_temperature'].attributes.device_class === 'temperature', 'egne capabilities → sensorer (enum-tittel, tall, temperatur)', Object.keys(S).filter((k) => /bambu/.test(k)));
ok(S['switch.bambu_lab_p1s_chamber_light'] && S['select.bambu_lab_p1s_print_speed'] && S['select.bambu_lab_p1s_print_speed'].attributes.options.join() === 'Stille,Standard,Sport' && S['number.creality_k2_fan_speed'] && S['button.bambu_lab_p1s_pause'], 'egne capabilities → switch / select / number / button');
ok(S['sensor.ki_energi_status'] && S['sensor.ki_energi_status'].state === 'gronn' && m.entities['sensor.ki_energi_status'].platform === 'ki_energi' && m.entities['sensor.ki_energi_status'].unique_id === 'ki_energi_status', 'KI Energi-appen → sensor.ki_energi_* (platform ki_energi, samme unique_id som integrasjonen)');
{ const a = S['sensor.ki_energi_status'].attributes; ok(a.grense_kwh === 5 && a.forbrukt_kwh === 1.2 && a.tillatt_effekt_kw > 0 && a.forklaring && a.modus === 'Hjemme' && S['sensor.ki_energi_ki_time_grense'], 'Energimotor (no.kristo.kienergi) → sensor.ki_energi_status: «God margin» = gronn, grense/forbrukt/tillatt/forklaring', a); }
{ const on = S['sensor.ki_utelys_neste_paa'], off = S['sensor.ki_utelys_neste_av'], d1 = new Date(on && on.state), d2 = new Date(off && off.state);
  ok(S['switch.ki_utelys_auto'] && S['switch.ki_utelys_auto'].state === 'on' && d1.getHours() === 16 && d1.getMinutes() === 23 && d2.getHours() === 7 && d2.getDate() !== d1.getDate() && on.attributes.device_class === 'timestamp' && S['sensor.ki_utelys_status'].state === 'av',
    'KI Utelys (no.kristo.utelys) → switch.ki_utelys_auto + sensor.ki_utelys_neste_paa/_av som tidsstempel («I dag 16:23», «I morgen 07:10»)', [on && on.state, off && off.state]); }
ok(S['sensor.plen_station_status'] && S['sensor.plen_station_status'].state === 'running' && S['sensor.plen_station_status'].attributes.seconds_remaining === 360 && S['sensor.bed_station_status'].state === 'idle'
  && m.entities['sensor.plen_station_status'].platform === 'opensprinkler' && Object.keys(S).some((k) => /_controller_enabled$/.test(k)) && !S['switch.plen'] && !Object.keys(S).some((k) => /^switch\.s02_opensprinkler[a-z0-9_]*$/.test(k) && !/_controller_enabled$/.test(k)),
  'OpenSprinkler (no.kristo.opensprinkler) → sensor.<sone>_station_status (platform opensprinkler), kontrolleren er ikke en sone', Object.keys(S).filter((k) => /plen|bed|opensprinkler/.test(k)));
ok(/bambu/i.test(m.devices.d16.manufacturer) && /creality/i.test(m.devices.d17.manufacturer), 'printerne gjenkjennes på app-ID-en (produsent)');

// Stabile ID-er: nytt navn på enheten gir samme entity_id; ny enhet med samme navn får _2
const raw2 = RAW(); raw2.devices.d1 = { ...raw2.devices.d1, name: 'Ny lampe' };
raw2.devices.d99 = { ...raw2.devices.d2, id: 'd99' };
const m2 = H.buildModel(raw2, ids);
ok(m2.states['light.taklampe'] && m2.states['light.taklampe'].attributes.friendly_name === 'Ny lampe', 'entity_id beholdes når enheten får nytt navn');
ok(m2.states['light.leselampe_2'], 'nytt navnesammenfall → _2');

// Fiks 70.25 · Nattmodus-appen (no.kristo.nattmodus): Nattmodus → switch.nattmodus + neste vekking, Homey-system → sensor.homey_*
{
  const R = RAW(), cap = (value) => ({ value, lastUpdated: '2026-06-21T11:00:00Z', setable: typeof value === 'boolean' });
  R.devices.nm = { id: 'nm', name: 'Nattmodus (stue)', zone: R.devices.d1.zone, class: 'other', driverId: 'homey:app:no.kristo.nattmodus:nattmodus', available: true, ready: true,
    capabilitiesObj: { onoff: cap(true), nattmodus_status: cap('På siden 23:14'), nattmodus_vekking: cap('6:30 (i morgen)') } };
  R.devices.ns = { id: 'ns', name: 'Homey-system', zone: R.devices.d1.zone, class: 'sensor', driverId: 'homey:app:no.kristo.nattmodus:system', available: true, ready: true,
    capabilitiesObj: { system_cpu: cap(14), system_memory: cap(61), system_storage: cap(40), system_uptime: cap(300), system_offline: cap(2), system_devices: cap(80), system_version: cap('12.4.1') } };
  Object.values(R.devices).forEach((d) => { if (!d.capabilities) d.capabilities = Object.keys(d.capabilitiesObj || {}); });
  const mn = H.buildModel(R, {}, new Date('2026-06-21T12:00:00Z')), SN = mn.states;
  ok(SN['switch.nattmodus'] && SN['switch.nattmodus'].state === 'on' && mn.index['switch.nattmodus'].kind === 'device' && mn.index['switch.nattmodus'].cap === 'onoff', 'Nattmodus-appen → switch.nattmodus (av/på = onoff)', SN['switch.nattmodus']);
  ok(SN['sensor.nattmodus_vekking_neste'] && SN['sensor.nattmodus_vekking_neste'].state === '06:30', 'neste vekking → sensor.nattmodus_vekking_neste «06:30» (toppkortets «Vekking kl.»)', SN['sensor.nattmodus_vekking_neste']);
  ok(SN['sensor.homey_cpu'].state === '14' && SN['sensor.homey_minne'].state === '61' && SN['sensor.homey_enheter_offline'].state === '2' && SN['sensor.homey_versjon'].state === '12.4.1', 'Homey-system → sensor.homey_* (CPU, minne, offline, versjon)');
  ok(!Object.keys(SN).some((e) => mn.entities[e] && ['nm', 'ns'].includes(mn.entities[e].device_id) && !/^(switch\.nattmodus|sensor\.(nattmodus_|homey_))/.test(e)), 'ingen generiske dubletter for app-enhetene', Object.keys(SN).filter((e) => mn.entities[e] && ['nm', 'ns'].includes(mn.entities[e].device_id)));
}

// Fiks 70.56 · Roborock-appen: info/vedlikehold → HA-Roborock-navn som støvsugerkortet finner selv
{
  const R = RAW(), cap = (value, units, title) => ({ value, units, title, lastUpdated: '2026-06-21T11:00:00Z' });
  R.devices.rr = { id: 'rr', name: 'Sir Sweeps A Lot', zone: R.devices.d1.zone, class: 'vacuumcleaner', driverId: 'homey:app:be.functor.roborock:s7', available: true, ready: true,
    capabilitiesObj: { onoff: { value: false, setable: true }, vacuumcleaner_state: cap('docked'), measure_battery: cap(100, '%'),
      main_brush_life: cap(70, '%', 'Main brush'), side_brush_work_time: cap(180000, 's', 'Side brush work time'), filter_left: cap(42, 'h', 'Filter'), sensor_dirty_left: cap(12, 'h', 'Sensor dirty'),
      total_clean_area: cap(2531400000, null, 'Total clean area'), total_clean_time: cap(675000, 's', 'Total clean time'), total_clean_count: cap(212, null, 'Total clean count') } };
  Object.values(R.devices).forEach((d) => { if (!d.capabilities) d.capabilities = Object.keys(d.capabilitiesObj || {}); });
  const SV = H.buildModel(R, {}, new Date('2026-06-21T12:00:00Z')).states, g = (k) => SV['sensor.sir_sweeps_a_lot_' + k] || {};
  ok(SV['vacuum.sir_sweeps_a_lot'], 'Roborock → vacuum.sir_sweeps_a_lot', Object.keys(SV).filter((e) => /sweeps/.test(e)));
  ok(g('total_cleaning_area').state === '2531.4' && g('total_cleaning_area').attributes.unit_of_measurement === 'm²', 'areal (mm²) → total_cleaning_area m²', g('total_cleaning_area'));
  ok(g('total_cleaning_time').state === '11250' && g('total_cleaning_time').attributes.unit_of_measurement === 'min', 'tid (s) → total_cleaning_time min', g('total_cleaning_time'));
  ok(g('total_cleaning_count').state === '212', 'antall → total_cleaning_count', g('total_cleaning_count'));
  ok(g('main_brush_time_left').state === '70' && g('main_brush_time_left').attributes.unit_of_measurement === '%', 'hovedbørste % beholdes (kortet regner om)', g('main_brush_time_left'));
  ok(g('side_brush_time_left').state === '150' && g('side_brush_time_left').attributes.unit_of_measurement === 'h', 'sidebørste brukt 50 t → 150 t igjen', g('side_brush_time_left'));
  ok(g('filter_time_left').state === '42' && g('sensor_time_left').state === '12', 'filter/sensor timer igjen', [g('filter_time_left'), g('sensor_time_left')]);
  ok(!Object.keys(SV).some((e) => /sweeps_a_lot_(main_brush_life|total_clean_area)$/.test(e)), 'ingen generiske dubletter', Object.keys(SV).filter((e) => /sweeps/.test(e)));
}

// Fiks 70.57 · Apple TV (com.basmilius.apple) blir alltid media_player – også uten speaker_playing/onoff, og med bare capabilitiesObj
{
  const base = { id: 'a1', name: 'Apple TV', class: 'settopbox', driverId: 'apple-tv', driverUri: 'homey:app:com.basmilius.apple', capabilitiesObj: { remote_select: {}, volume_up: {}, now_playing_app: {} } };
  ok(H.primaryDomain(base) === 'media_player', 'Apple TV uten speaker_playing/onoff → media_player', H.primaryDomain(base));
  ok(H.primaryDomain({ id: 'x', class: 'settopbox', capabilities: ['volume_up', 'remote_up'] }) === 'media_player', 'settopbox med volum/fjernkontroll → media_player');
}

// Fiks 70.58 · albumbilde fra Homey-bildet (bare imageId, Squeezebox/LMS) → entity_picture med låt som versjon
{
  const R = RAW(); R.devices.d5 = { ...R.devices.d5, images: [{ id: 'albumart', type: 'media', imageId: 'img42' }] };
  const SP = H.buildModel(R, {}, new Date()).states, mp = Object.keys(SP).find((e) => e.startsWith('media_player.') && /sonos/.test(e));
  const pic = mp && SP[mp].attributes.entity_picture;
  ok(/\/api\/image\/img42\?v=.*So%20What/.test(pic || ''), 'albumbilde via imageId → entity_picture (versjon = låt)', pic);
}

// Fiks 70.26 · KI Energi-appens varslingsvalg (husinnstillinger.varsler) → input_boolean.ki_varsel_* (Innstillinger → Strøm)
{
  const R = RAW(); R.kiHusInnst = { varsler: { helg: false } };
  const mv = H.buildModel(R, {}), SV = mv.states;
  ok(SV['input_boolean.ki_varsel_helgesporsmal'] && SV['input_boolean.ki_varsel_helgesporsmal'].state === 'off' && SV['input_boolean.ki_varsel_hjemkomst'].state === 'on' && SV['input_boolean.ki_varsel_ferie'].state === 'on'
    && mv.entities['input_boolean.ki_varsel_ferie'].platform === 'ki_energi' && mv.index['input_boolean.ki_varsel_hjemkomst'].kind === 'kisett' && mv.index['input_boolean.ki_varsel_hjemkomst'].cap === 'varsler.hjemkomst',
    'KI Energi-varsler → input_boolean.ki_varsel_hjemkomst/_helgesporsmal/_ferie (mangler = på, som appen)', ['hjemkomst', 'helgesporsmal', 'ferie'].map((k) => SV['input_boolean.ki_varsel_' + k] && SV['input_boolean.ki_varsel_' + k].state));
}

// Fiks 70.29 · Tesla via Homey Link (prefiksede capabilities, annen app-ID) og fra en annen Homey (raw.teslaRemote)
{
  const cap = (value) => ({ value, lastUpdated: '2026-06-21T11:00:00Z', setable: true });
  const R = RAW();
  Object.keys(R.devices).forEach((k) => { if (isTeslaRaw(R.devices[k])) delete R.devices[k]; });
  R.devices.tl = { id: 'tl', name: 'Model Y', zone: R.devices.d1.zone, class: 'other', driverId: 'homey:app:com.athom.homeylink:device', available: true, ready: true,
    capabilitiesObj: { 'homey:app:com.tesla.car:car_doors_locked': cap(true), 'homey:app:com.tesla.car:measure_soc_level': cap(64), measure_soc_level: undefined } };
  delete R.devices.tl.capabilitiesObj.measure_soc_level;
  Object.values(R.devices).forEach((d) => { d.capabilities = Object.keys(d.capabilitiesObj || {}); });
  const ml = H.buildModel(R, {}), SL = ml.states;
  ok(SL['switch.tesla_doors_lock'] && SL['switch.tesla_doors_lock'].state === 'on' && SL['sensor.tesla_battery_level'].state === '64' && ml.index['switch.tesla_doors_lock'].cap === 'homey:app:com.tesla.car:car_doors_locked',
    'Tesla via Homey Link (prefiksede capabilities) → tesla_*-entitetene, skriving til ekte nøkkel', [SL['switch.tesla_doors_lock'], ml.index['switch.tesla_doors_lock']]);
  const R2 = RAW(); Object.keys(R2.devices).forEach((k) => { if (isTeslaRaw(R2.devices[k])) delete R2.devices[k]; });
  R2.teslaRemote = { homeyId: 'oslo', devices: { tc: { id: 'tc', name: 'Model Y', zone: 'x', driverId: 'homey:app:com.tesla.car:car', available: true, capabilitiesObj: { car_doors_locked: cap(false), measure_soc_level: cap(80) } } } };
  const mr = H.buildModel(R2, {}), SR = mr.states;
  ok(SR['switch.tesla_doors_lock'] && SR['switch.tesla_doors_lock'].state === 'off' && SR['sensor.tesla_battery_level'].state === '80' && mr.index['sensor.tesla_battery_level'].remote === 'oslo',
    'ingen Tesla på denne Homeyen → bilen fra Oslo-Homeyen (raw.teslaRemote), handlinger merket remote', mr.index['sensor.tesla_battery_level']);
  // Fiks 70.47: Tesla-appen setter car_doors_locked = !locked (true = ULÅST) – bryteren (på = ulåst) følger det, uten invertering ved skriving
  ok(!ml.index['switch.tesla_doors_lock'].inv && SL['switch.tesla_doors_lock'].attributes.icon === 'mdi:lock-open-variant' && SR['switch.tesla_doors_lock'].attributes.icon === 'mdi:car-key',
    'Tesla-lås: car_doors_locked true = ulåst (som Tesla-appen), false = låst; ingen invertering ved skriving', [SL['switch.tesla_doors_lock'].state, SR['switch.tesla_doors_lock'].state]);
}

// Fiks 70.49 · Min Renovasjon (no.norkart.renovasjon): Tømmekalender → sensor.avfall_* (days_to_pickup) + sensor.neste_tomming
{
  const nb = (n) => new Date(Date.now() + n * 864e5).toLocaleDateString('no-NO', { weekday: 'short', day: 'numeric', month: 'short' });
  const c = (value) => ({ value, lastUpdated: new Date().toISOString(), setable: true });
  const R = RAW();
  R.devices.reno = { id: 'reno', name: 'Tømmekalender', zone: R.devices.d1.zone, class: 'other', driverId: 'homey:app:no.norkart.renovasjon:renovasjon', available: true, ready: true,
    capabilitiesObj: { waste_plastic: c(nb(1)), waste_general: c(nb(1)), waste_paper: c(nb(8)), next_pickup_days: c('1 dag til Plast og Restavfall') } };
  R.devices.reno.capabilities = Object.keys(R.devices.reno.capabilitiesObj);
  R.tilleggStatus = { soppel: { typer: [{ navn: 'Mat', dato: '2026-01-01' }], neste: ['Mat'], neste_dager: 5 } };
  const S2 = H.buildModel(R, {}).states;
  const pl = S2['sensor.avfall_plast'], pa = S2['sensor.avfall_papp_og_papir'], nt = S2['sensor.neste_tomming'];
  ok(pl && pl.attributes.days_to_pickup === 1 && pa && pa.attributes.days_to_pickup === 8 && /^\d{4}-\d{2}-\d{2}$/.test(pa.attributes.raw_date) && !S2['sensor.tommekalender_next_pickup_days'],
    'Min Renovasjon: «tor. 18. des.» per avfallstype → sensor.avfall_* med days_to_pickup/raw_date (som HA)', [pl && pl.attributes, nb(1)]);
  ok(nt && nt.state === '1,Plast,Restavfall' && nt.attributes.kilde === 'min_renovasjon', 'Min Renovasjon går foran Homey-tilleggets intervaller i sensor.neste_tomming', nt && nt.state);
  const d = H.renoDato('ons. 3. jan.', new Date(2026, 11, 28));
  ok(d && d.getFullYear() === 2027 && d.getMonth() === 0 && d.getDate() === 3 && H.renoDato('Thu 18 Dec', new Date(2026, 11, 13)).getDate() === 18, 'Min Renovasjon: datoen over nyttår og på engelsk', d);
}

// Fiks 70.35 · Homey-tillegg: opphold fra flere Homeyer → sensor.<sted>_oversikt (ki_hyttebesok), Sonarr/Radarr → *_upcoming_media
{
  const R = RAW();
  R.tillegg = {
    opphold: [
      { homeyId: 'h1', navn: 'Oslo', egen: true, data: { integrasjon: 'ki_hyttebesok', ki_type: 'oversikt', sted: 'Hjemme', rolle: 'hjem', opphold: [{ person: 'Kari', start: '2026-06-01', slutt: '2026-06-03', netter: 2 }], kommende: [], her_naa: [{ navn: 'Kari', siden: '2026-06-20T15:00:00Z' }], netter_i_aar: 2, besok_i_aar: 1, personer: [{ navn: 'Kari', her: true }], oppdatert: '2026-06-21T10:00:00Z' } },
      { homeyId: 'h2', navn: 'Hytta-Homey', data: { integrasjon: 'ki_hyttebesok', ki_type: 'oversikt', sted: 'Hytta', rolle: 'hytte', opphold: [], kommende: [{ id: 'a', person: 'Ola', start: '2026-07-01', slutt: '2026-07-05', netter: 4 }], her_naa: [], netter_i_aar: 0, besok_i_aar: 0, personer: [] } },
    ],
    kalender: { at: Date.parse('2026-06-21T10:00:00Z'), sonarr: [{ title: 'Serie', number: 'S01E02', episode: 'Pilot', airdate: '2026-06-22T02:00:00Z', poster: 'https://img/p.jpg' }], radarr: [{ title: 'Film', release_date: '2026-06-30', release: 'Digital' }] },
  };
  const m = H.buildModel(R, {}), S = m.states;
  const hj = S['sensor.hjemme_oversikt'], hy = S['sensor.hytta_oversikt'];
  ok(hj && hj.attributes.integrasjon === 'ki_hyttebesok' && hj.attributes.ki_type === 'oversikt' && hj.attributes.opphold.length === 1 && hj.state === '1' && hy && hy.attributes.kommende.length === 1 && m.entities['sensor.hytta_oversikt'].platform === 'ki_hyttebesok',
    'Homey-tillegg: opphold fra to Homeyer → sensor.hjemme_oversikt + sensor.hytta_oversikt (Kalender → Hytta)', [hj, hy]);
  ok(S['sensor.sonarr_upcoming_media'] && S['sensor.sonarr_upcoming_media'].attributes.data[0].number === 'S01E02' && S['sensor.radarr_upcoming_media'].attributes.data[0].release_date === '2026-06-30',
    'Homey-tillegg: Sonarr/Radarr → sensor.*_upcoming_media med data (Kalender → Framover)', S['sensor.sonarr_upcoming_media']);
}
// Fiks 70.41 · iCal-kalendere fra Homey-tillegg → calendar.<navn>
{
  const R = RAW(), n = Date.now(), t = (h) => new Date(n + h * 36e5).toISOString();
  R.tillegg = { opphold: [], kalender: { at: n, sonarr: null, radarr: null, ical: [{ id: 'k1', navn: 'Familie', farge: '#b5e28a', events: [{ uid: 'a', summary: 'Middag', start: t(-1), end: t(1), allDay: false }, { uid: 'b', summary: 'Ferie', start: '2026-07-01', end: '2026-07-08', allDay: true }] }] } };
  const S = H.buildModel(R, {}).states, c = S['calendar.familie'];
  ok(c && c.state === 'on' && c.attributes.message === 'Middag' && c.attributes.color === '#b5e28a' && c.attributes.homey_cal_id === 'k1', 'Homey-tillegg: iCal-kalender → calendar.familie (pågår nå = on)', c);
}

// Fiks 70.70 · Norgespris i månedsregningen: KI Energi sin strom_kr er allerede med Norgespris og kompensasjonen er negativ
// når Norgespris er billigst → Strøm = spotkostnaden, kompensasjon positiv (= spart), summen uendret
{
  const R = RAW(); const t0 = new Date('2026-12-18T12:00:00Z');
  R.kiStatus = { pris: { total: 1.2, spot: 1.5, har_norgespris: true, norgespris_aktiv: true }, idag: {}, nettleie: {}, maaned: { strom_kr: 800, nettleie_kr: 620, avgifter_kr: 136, norgespris_kompensasjon_kr: -2952, kostnad_kr: 1556 } };
  const a = H.buildModel(R, {}, t0).states, v = (k) => a['sensor.manedlig_forbruk_' + k] && Number(a['sensor.manedlig_forbruk_' + k].state);
  ok(v('akkumulert_stromkostnad') === 3752 && v('norgespris_kompensasjon') === 2952, 'Norgespris: månedens kompensasjon er positiv (spart) og Strøm er spotkostnaden – ikke «kostet deg mer»', [v('akkumulert_stromkostnad'), v('norgespris_kompensasjon')]);
  R.kiStatus.pris = { total: 1.9, spot: 1.5, har_norgespris: false, norgespris_aktiv: false };
  const b = H.buildModel(R, {}, t0).states;
  ok(Number(b['sensor.manedlig_forbruk_akkumulert_stromkostnad'].state) === 800 && !b['sensor.manedlig_forbruk_norgespris_kompensasjon'], 'Norgespris: uten avtale vises ingen Norgespris-rad i regningen', b['sensor.manedlig_forbruk_norgespris_kompensasjon']);
}

// Fiks 70.33 · UniFi Protect-ringeklokka: last_ring_at → binary_sensor.<kamera>_doorbell «on» i 30 s (ringebanneret)
{
  const cap = (value) => ({ value, lastUpdated: '2026-06-21T11:59:55Z' });
  const R = RAW(); const t0 = new Date('2026-06-21T12:00:00Z');
  R.devices.db = { id: 'db', name: 'Inngang', zone: R.devices.d1.zone, class: 'camera', driverId: 'homey:app:com.ubnt.unifiprotect:protectcamera', available: true, ready: true, images: [],
    capabilitiesObj: { alarm_motion: cap(false), last_ring_at: cap(t0.valueOf() - 5000), camera_connection_status: cap(true) } };
  R.devices.db.capabilities = Object.keys(R.devices.db.capabilitiesObj);
  const a = H.buildModel(R, {}, t0).states, b = H.buildModel(R, {}, new Date(t0.valueOf() + 60000)).states;
  ok(a['binary_sensor.inngang_doorbell'] && a['binary_sensor.inngang_doorbell'].state === 'on' && b['binary_sensor.inngang_doorbell'].state === 'off',
    'UniFi Protect-ringeklokke: last_ring_at → binary_sensor.inngang_doorbell på i 30 s, så av', [a['binary_sensor.inngang_doorbell'], b['binary_sensor.inngang_doorbell']]);
}

console.log('Vær og sol');
const w = H.metWeather(MET(), new Date());
ok(w && w.state.state === 'cloudy' && w.state.attributes.temperature === 4 && w.forecast.hourly.length === 30 && w.forecast.daily.length >= 1, 'met.no → weather.home + prognoser', w && w.state.attributes);
ok(H.metCondition('heavyrain') === 'pouring' && H.metCondition('clearsky_night') === 'clear-night' && H.metCondition('lightsnowshowers_day') === 'snowy', 'met.no-symboler → HA-tilstander');
const polar = H.sunState(new Date('2026-06-21T23:00:00Z'), 78.2, 15.6);
ok(polar && polar.state === 'above_horizon', 'midnattssol (Svalbard) håndteres');
ok(H.resolutionFor(Date.now() - 20 * 36e5) === 'last24Hours' && H.resolutionFor(Date.now() - 3 * 864e5) === 'last7Days', 'Insights-oppløsning etter periode');

console.log('Tilkobling og tjenestekall (falsk Homey)');
const store = new Map();
globalThis.localStorage = { getItem: (k) => (store.has(k) ? store.get(k) : null), setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
globalThis.document = { hidden: false, addEventListener() {} };
const calls = [];
const presenceUsers = structuredClone(API['manager/users/user/']());
let presenceMode = 'ok';
const resp = (status, body, headers) => ({ ok: status < 300, status, headers: new Map(Object.entries(headers || {})), text: async () => (body == null ? '' : JSON.stringify(body)), json: async () => body });
globalThis.fetch = async (url, init) => {
  init = init || {};
  const u = new URL(url);
  if (u.hostname === 'api.met.no') return resp(200, MET());
  const p = u.pathname.replace(/^\/api\//, '') + (u.search || '');
  calls.push({ m: init.method || 'GET', p: decodeURIComponent(p), body: init.body ? JSON.parse(init.body) : undefined, auth: init.headers && init.headers.Authorization });
  if (p === 'manager/system/ping') return resp(200, null, { 'X-Homey-ID': 'abc123', 'X-Homey-Version': '12.4.0' });
  if (init.headers && init.headers.Authorization !== 'Bearer key-123') return resp(401, { error: 'unauthorized' });
  if (p === 'manager/users/user/') return resp(200, presenceUsers);
  if (p.startsWith('manager/presence/')) {
    const m = /^manager\/presence\/(me|u2)\/(present|asleep)$/.exec(p);
    if (!m || init.method !== 'PUT') return resp(404, {});
    if (presenceMode === 'denied') return resp(403, {});
    if (presenceMode === 'ok') presenceUsers[m[1] === 'me' ? 'u1' : m[1]][m[2]] = JSON.parse(init.body).value;
    return resp(204, null);
  }
  if ((init.method || 'GET') !== 'GET') return resp(200, {});
  { const I = globalThis.__ins && globalThis.__ins(decodeURIComponent(p)); if (I) return resp(I.s, I.b); } // Fiks 70.53
  // Fiks 70.55: som ekte Homey (homey-api v3): /log/:uri/:id/entry med uri = «homey:device:<id>» og id = hele logg-ID-en
  if (/^manager\/insights\/log\/?$/.test(p)) return resp(200, {});
  if (/^manager\/insights\/log\//.test(p)) { const m = /^manager\/insights\/log\/([^/]+)\/([^/]+)\/entry/.exec(p); const u = m && decodeURIComponent(m[1]), i = m && decodeURIComponent(m[2]); return u && /^homey:device:[^:]+$/.test(u) && i.startsWith(u + ':') ? resp(200, { values: insightValues() }) : resp(404, { error: 'not found' }); }
  const f = API[u.pathname.replace(/^\/api\//, '')];
  return f ? resp(200, f()) : resp(404, { error: 'not found' });
};
let bad = null;
try { await H.login('homey.test', 'feil'); } catch (e) { bad = e; }
ok(bad instanceof H.InvalidAuth, 'feil API-nøkkel → InvalidAuth');
const a = await H.login('homey.test', 'key-123');
ok(a.url === 'http://homey.test' && a.homeyId === 'abc123' && a.name === 'Homey Pro' && H.hasAuth(), 'innlogging: adresse normaliseres, Homey-ID og navn lagres');
let changes = 0;
const live = await H.connect(() => changes++, { noSocket: true });
const hass = live.current();
ok(hass.states['light.taklampe'] && hass.areas.stue && hass.user.name === 'Sebastian' && hass.user.is_owner && hass.config.location_name === 'Homey Pro', 'hass-objektet har states, områder, bruker og config');
ok(typeof hass.callService === 'function' && typeof hass.callWS === 'function' && hass.connection && typeof hass.connection.subscribeMessage === 'function', 'callService/callWS/connection finnes');
const last = () => calls.filter((c) => c.m === 'PUT' || c.m === 'POST');
const reset = () => { calls.length = 0; };
const capPut = (dev, c) => last().find((x) => x.p === 'manager/devices/device/' + dev + '/capability/' + c);

{
  const set = (id, on) => hass.callService('input_boolean', on ? 'turn_on' : 'turn_off', { entity_id: 'input_boolean.' + id });
  const state = (id) => live.current().states[id].state;
  reset();
  await set('sebastian_hjemme', false);
  ok(last()[0].p === 'manager/presence/me/present' && last()[0].body.value === false && state('person.sebastian') === 'not_home', 'Egen status → Borte i Homey og på personbildet');
  await set('sebastian_hjemme', true);
  await set('kari_hjemme', true);
  ok(state('person.kari') === 'home' && state('person.sebastian') === 'home' && last().at(-1).p === 'manager/presence/u2/present', 'Annen bruker → Hjemme med riktig bruker-ID');
  await set('kari_sover', true);
  ok(state('input_boolean.kari_sover') === 'on' && last().at(-1).p === 'manager/presence/u2/asleep', 'Søvn bruker Homeys asleep-endepunkt');
  await set('kari_sover', false);
  for (const mode of ['denied', 'ignored']) {
    presenceMode = mode;
    let failed = false;
    try { await set('kari_hjemme', false); } catch (e) { failed = mode !== 'denied' || e.code === 403; }
    ok(failed && state('person.kari') === 'home' && state('input_boolean.kari_hjemme') === 'on', 'Beholder bekreftet status ved ' + mode);
  }
  presenceMode = 'ok';
  await set('kari_hjemme', false);
}

reset(); await hass.callService('light', 'turn_on', { entity_id: 'light.leselampe', brightness_pct: 40 });
ok(capPut('d2', 'dim') && capPut('d2', 'dim').body.value === 0.4 && capPut('d2', 'onoff') && capPut('d2', 'onoff').body.value === true, 'light.turn_on brightness_pct → dim 0.4 + onoff', last());
await new Promise((r) => setTimeout(r, 60));
ok(live.current().states['light.leselampe'].state === 'on' && live.current().states['light.leselampe'].attributes.brightness === 102, 'optimistisk oppdatering: ny tilstand vises med en gang', live.current().states['light.leselampe'].attributes);
reset(); await hass.callService('light', 'turn_on', { entity_id: 'light.taklampe', color_temp_kelvin: 2700 });
ok(capPut('d1', 'light_temperature') && Math.abs(capPut('d1', 'light_temperature').body.value - 0.8837) < 0.01 && capPut('d1', 'light_mode').body.value === 'temperature', 'fargetemperatur → light_temperature + light_mode', last());
reset(); await hass.callService('light', 'turn_on', { entity_id: 'light.taklampe', hs_color: [240, 100] });
ok(capPut('d1', 'light_hue').body.value === 240 / 360 && capPut('d1', 'light_saturation').body.value === 1, 'hs_color → light_hue/light_saturation');
reset(); await hass.callService('homeassistant', 'toggle', { entity_id: 'switch.kaffetrakter' });
ok(capPut('d6', 'onoff') && capPut('d6', 'onoff').body.value === true, 'homeassistant.toggle → onoff');
reset(); await hass.callService('climate', 'set_temperature', { entity_id: 'climate.termostat', temperature: 22.5 });
ok(capPut('d3', 'target_temperature').body.value === 22.5, 'climate.set_temperature → target_temperature');
reset(); await hass.callService('climate', 'set_hvac_mode', { entity_id: 'climate.varmekabel', hvac_mode: 'off' });
ok(capPut('d10', 'onoff').body.value === false, 'set_hvac_mode off → onoff false');
reset(); await hass.callService('cover', 'set_cover_position', { entity_id: 'cover.gardin', position: 30 });
ok(capPut('d4', 'windowcoverings_set').body.value === 0.3, 'cover.set_cover_position → windowcoverings_set');
reset(); await hass.callService('cover', 'stop_cover', {}, { entity_id: 'cover.gardin' });
ok(capPut('d4', 'windowcoverings_state').body.value === 'idle', 'stop_cover (target) → windowcoverings_state idle');
reset(); await hass.callService('lock', 'unlock', { entity_id: 'lock.ytterdor' });
ok(capPut('d8', 'locked').body.value === false, 'lock.unlock → locked false');
reset(); await hass.callService('opensprinkler', 'run', { entity_id: 'sensor.bed_station_status', run_seconds: 900 });
ok(capPut('d22', 'button.run_15') && capPut('d22', 'button.run_15').body.value === true, 'opensprinkler.run (15 min) → button.run_15 på sonen', last());
reset(); await hass.callService('opensprinkler', 'stop', { entity_id: 'switch.s02_opensprinkler_10_0_0_5_controller_enabled' });
ok(capPut('d21', 'onoff') && capPut('d21', 'onoff').body.value === false && !capPut('d22', 'onoff'), 'opensprinkler.stop på kontrolleren → stopper sonene som går', last());
reset(); await hass.callService('media_player', 'media_play_pause', { entity_id: 'media_player.sonos' });
ok(capPut('d5', 'speaker_playing').body.value === false, 'media_play_pause → speaker_playing');
reset(); await hass.callService('media_player', 'volume_set', { entity_id: 'media_player.sonos', volume_level: 0.5 });
ok(capPut('d5', 'volume_set').body.value === 0.5, 'volume_set');
ok((S['media_player.sonos'].attributes.supported_features & 2) === 2 && S['media_player.sonos'].attributes.media_position === 84, 'høyttaler med speaker_position → SEEK (spoling med pilene)');
reset(); await hass.callService('media_player', 'media_seek', { entity_id: 'media_player.sonos', seek_position: 144 });
ok(capPut('d5', 'speaker_position').body.value === 144, 'media_seek → speaker_position');
reset(); await hass.callService('alarm_control_panel', 'alarm_arm_away', { entity_id: 'alarm_control_panel.alarm' });
ok(capPut('d13', 'homealarm_state').body.value === 'armed', 'alarm_arm_away → homealarm_state armed');
reset(); await hass.callService('vacuum', 'start', { entity_id: 'vacuum.stovsuger' });
ok(capPut('d12', 'vacuumcleaner_state').body.value === 'cleaning', 'vacuum.start → cleaning');
reset(); await hass.callService('scene', 'turn_on', { entity_id: 'scene.god_natt' });
ok(last().some((c) => c.m === 'POST' && c.p === 'manager/flow/flow/fl1/trigger'), 'scene.turn_on → start flow');
reset(); await hass.callService('script', 'turn_on', { entity_id: 'script.morgenrutine' });
ok(last().some((c) => c.m === 'POST' && c.p === 'manager/flow/advancedflow/af1/trigger'), 'script.turn_on → start avansert flow');
reset(); await hass.callService('input_boolean', 'toggle', { entity_id: 'input_boolean.gjestemodus' });
ok(last().some((c) => c.m === 'PUT' && c.p === 'manager/logic/variable/v1' && c.body.variable.value === true), 'input_boolean.toggle → logikk-variabel');
reset(); await hass.callService('light', 'turn_off', {}, { area_id: 'stue' });
ok(capPut('d1', 'onoff') && capPut('d2', 'onoff') && !capPut('d6', 'onoff'), 'mål på område (area_id) → alle lys i rommet, ikke andre rom');
// Homey-apper (Fiks 67 B)
const apps = await hass.callWS({ type: 'homey/apps' });
ok(apps.length === 5 && apps[0].mine && apps[1].mine && apps[2].mine && !apps[3].mine && !apps[4].mine && /^(Smart utelys|Smart Outdoor Lights)$/.test(apps.find((x) => x.id === 'no.kristo.utelys').name), 'homey/apps: liste, mine apper (no.kristo.*) først, navn på brukerens språk', apps.map((x) => [x.id, x.name, x.mine]));
const av = await hass.callWS({ type: 'homey/app/settings', id: 'no.kristo.esphomefan' });
ok(av.host === '192.168.1.40' && av.port === 6053, 'homey/app/settings → appens lagrede verdier');
reset(); await hass.callWS({ type: 'homey/app/setting/set', id: 'no.kristo.esphomefan', name: 'port', value: 6054 });
ok(last().some((c) => c.m === 'PUT' && c.p === 'manager/apps/app/no.kristo.esphomefan/setting/port' && c.body.value === 6054), 'homey/app/setting/set → PUT …/setting/<navn> { value }', last());
reset(); await hass.callWS({ type: 'homey/app/api', id: 'no.kristo.utelys', method: 'POST', path: '/test', body: { on: true } });
ok(last().some((c) => c.m === 'POST' && c.p === 'app/no.kristo.utelys/test' && c.body.on === true), 'homey/app/api → appens eget Web API (/api/app/<id>/…)', last());
reset(); await hass.callWS({ type: 'homey/app/enable', id: 'com.philips.hue.zigbee', enabled: false }); await hass.callWS({ type: 'homey/app/restart', id: 'no.kristo.esphomefan' });
ok(last().some((c) => c.m === 'PUT' && c.p === 'manager/apps/app/com.philips.hue.zigbee/disable') && last().some((c) => c.m === 'POST' && c.p === 'manager/apps/app/no.kristo.esphomefan/restart'), 'slå av app / start app på nytt', last());
ok(calls.every((c) => c.p === 'manager/system/ping' || c.auth === 'Bearer key-123'), 'alle kall sender API-nøkkelen');
await new Promise((r) => setTimeout(r, 80));
const h2 = live.current();
ok(h2.states['sensor.bevegelse_temperature'] === hass.states['sensor.bevegelse_temperature'], 'uendrede states gjenbrukes (samme objekt → ingen unødig tegning)');
ok(changes > 0, 'onChange kalles ved endringer');

const hist = await hass.callWS({ type: 'history/history_during_period', start_time: new Date(Date.now() - 24 * 36e5).toISOString(), entity_ids: ['sensor.termostat_temperature'], minimal_response: true, no_attributes: true });
const hh = hist['sensor.termostat_temperature'] || [];
ok(hh.length >= 48 && hh[0].s && hh[0].lu > 1e9 && calls.some((c) => c.p.startsWith('manager/insights/log/homey:device:d3/homey:device:d3:measure_temperature/entry?resolution=last24Hours')), 'historikk fra Insights (komprimert HA-format)', { n: hh.length, ins: calls.filter((c) => /insights/.test(c.p)).map((c) => c.p) });
const stat = await hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(Date.now() - 24 * 36e5).toISOString(), statistic_ids: ['sensor.termostat_temperature'], period: 'hour' });
ok((stat['sensor.termostat_temperature'] || []).length >= 20 && stat['sensor.termostat_temperature'][0].mean != null, 'statistikk per time fra Insights');
{ // Fiks 70.53: strømmålerens energilogg finnes under en annen ID (Homeys loggliste), eller mangler → kWh fra effektloggen
  const mEid = Object.keys(hass.entities).find((e) => hass.entities[e].device_id === 'han' && /imported/.test(e)) || Object.keys(hass.states).find((e) => /stromm.ler.*import/.test(e));
  const steg = (n, f) => ({ values: Array.from({ length: n }, (_, i) => ({ t: new Date(Date.now() - (n - 1 - i) * 1800000).toISOString(), v: f(i) })) });
  globalThis.__ins = (q) => {
    if (q === 'manager/insights/log/') return { s: 200, b: { a: { id: 'homey:device:han:meter_power.imported:v2', ownerUri: 'homey:device:han', ownerId: 'meter_power.imported' } } };
    if (q.startsWith('manager/insights/log/homey:device:han/homey:device:han:meter_power.imported:v2/')) return { s: 200, b: steg(48, (i) => 45000 + i * 0.75) };
    if (q.includes('homey:device:han:meter_power.imported/')) return { s: 404, b: { error: 'not found' } };
    return null;
  };
  const s1 = await hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(Date.now() - 24 * 36e5).toISOString(), statistic_ids: [mEid], period: 'hour', types: ['change'] });
  const r1 = (s1[mEid] || []).filter((r) => r.change > 0);
  ok(mEid && r1.length >= 20 && Math.abs(r1[5].change - 1.5) < 0.01, 'strømmåler: energiloggen slås opp i Homeys loggliste når «homey:device:<id>:<cap>» mangler (1,5 kWh/t)', { mEid, n: r1.length, r: r1[5] });
  globalThis.__ins = (q) => {
    if (q === 'manager/insights/log/') return { s: 200, b: {} };
    if (q.includes(':meter_power')) return { s: 404, b: { error: 'not found' } };
    if (q.startsWith('manager/insights/log/homey:device:han/homey:device:han:measure_power/')) return { s: 200, b: steg(14, () => 2000) };
    return null;
  };
  const s2 = await hass.callWS({ type: 'recorder/statistics_during_period', start_time: new Date(Date.now() - 6 * 36e5).toISOString(), statistic_ids: [mEid], period: 'hour', types: ['change'] });
  const r2 = (s2[mEid] || []).filter((r) => r.change > 0);
  ok(r2.length >= 4 && r2.slice(1, -1).every((r) => Math.abs(r.change - 2) < 0.05), 'strømmåler uten energilogg: kWh per time regnes fra effektloggen (2000 W → 2 kWh/t)', r2);
  globalThis.__ins = null;
}
await hass.callWS({ type: 'frontend/set_user_data', key: 'ki_dashboard', value: { a: 1 } });
const ud = await hass.callWS({ type: 'frontend/get_user_data', key: 'ki_dashboard' });
let pushed = null; await hass.connection.subscribeMessage((x) => { pushed = x; }, { type: 'frontend/subscribe_user_data', key: 'ki_dashboard' });
await new Promise((r) => setTimeout(r, 10));
ok(ud.value.a === 1 && pushed && pushed.value.a === 1, 'ki-store (frontend/*_user_data) lagres lokalt i appen');
let rej = null; try { await hass.callWS({ type: 'ki_msh/hus' }); } catch (e) { rej = e; }
ok(rej && rej.code === 'not_supported', 'ukjente WS-kall avvises (som HA) – kortene faller tilbake');
let fc = null; await hass.connection.subscribeMessage((x) => { fc = x; }, { type: 'weather/subscribe_forecast', entity_id: 'weather.home', forecast_type: 'hourly' });
await new Promise((r) => setTimeout(r, 50));
ok(live.current().states['weather.home'] && fc && fc.forecast.length === 30, 'weather.home fra met.no + timesprognose via subscribe_forecast');

// Fiks 70.46 · Enhetsforbruk fra Homey-tillegg 1.5.0 → sensorer, Kurser-treet, måned/år og Energi-oppsettet (grafen)
{
  for (let i = 0; i < 40 && !live.current().states['sensor.ki_enhetsforbruk_kurser']; i++) await new Promise((r) => setTimeout(r, 100));
  const S = live.current().states, K = S['sensor.ki_enhetsforbruk_kurser'];
  ok(S['sensor.stue_panelovn_energy_daily'] && S['sensor.stue_panelovn_energy_daily'].state === '6.2' && S['sensor.um_monthly_cost_stue_panelovn'].state === '270.1' && S['sensor.um_daily_cost_stue_panelovn_norgespris'].state === '6.8'
    && live.current().entities['sensor.stue_panelovn_energy_daily'].platform === 'ki_enhetsforbruk', 'enhetsforbruk → sensor.<enhet>_energy_daily/_monthly + um_*_cost_* (+ _norgespris)', S['sensor.stue_panelovn_energy_daily']);
  const g = K && K.attributes.kurs.groups;
  ok(g && g[0].title === 'Kategorier' && g[0].items.some((x) => x.name === 'Oppvarming' && x.children.some((c) => c.name === 'Panelovner')) && g[1].title === 'Kurser' && g[1].items.map((x) => x.fuse).join(',') === 'K3,K4,K5', 'Kurser-treet: Kategorier (Oppvarming → Panelovner …) + Kurser K3/K4/K5', g);
  const KB = S['sensor.ki_energi_forbruk_i_dag'] ? 'sensor.ki_energi_forbruk' : 'sensor.ki_forbruk_hus';
  ok(S[KB + '_i_dag'] && S[KB + '_maned'] && S[KB + '_maned'].state === '612.4' && S[KB + '_aar'].state === '9120', 'Forbruk måned/år fra hovedmåleren (søsken til Forbruk i dag)', [KB, S[KB + '_maned'], S[KB + '_aar']]);
  ok(S['input_boolean.ki_hjemkomst_aktiv'] && S['input_boolean.ki_hjemkomst_aktiv'].state === 'off' && S['input_boolean.ki_ferie'] && S['input_boolean.ki_ferie'].state === 'off' && S['binary_sensor.ki_alle_borte'] && S['binary_sensor.ki_alle_borte'].state === 'off', 'Klima-modusene fra KI Energi (/hus): Hjemkomst, Ferie og Alle borte', [S['input_boolean.ki_hjemkomst_aktiv'], S['input_boolean.ki_ferie']]);
  // Fiks 70.64: Norgespris-sensorene og regningsboka (døgn, uke, måned, år)
  const RB = S['sensor.ki_stromregning'], ra = (RB && RB.attributes) || {};
  ok(S['sensor.norgespris_besparelse_dag'] && S['sensor.norgespris_besparelse_dag'].state === '31.1' && S['sensor.norgespris_besparelse_maned'].state === '539' && S['sensor.norgespris_besparelse_ar'].state === '8000'
    && S['sensor.strommaler_strommaler_powercalc_monthly_energy_cost_2'].state === '1163.6' && S['sensor.strommaler_strommaler_powercalc_monthly_energy_cost_3'].state === '624.6', 'Norgespris: spart i dag/måned/år + kostnad med spot og Norgespris', S['sensor.norgespris_besparelse_dag']);
  ok(Number(S['sensor.norgespris_besparelse_uke'].state) >= 31.1, 'Norgespris: spart denne uken = døgnene fra mandag + i dag', S['sensor.norgespris_besparelse_uke'].state);
  ok(ra.integrasjon === 'ki_enhetsforbruk' && ra.type === 'regning' && ra.dager.length === 4 && ra.i_dag === 67.1 && Math.abs(ra.poster_i_dag.kostnad + ra.poster_i_dag.nettleie + ra.poster_i_dag.avgifter - 67.1) < 0.05
    && ra.maneder.length === 12 && ra.maneder[10].sum === 1860 && ra.i_ar === 17300, 'Regningsboka: døgn med poster (sum = ført), måneder og år', ra.poster_i_dag);
  const pr = await hass.callWS({ type: 'energy/get_prefs' });
  const gi = pr.energy_sources[0] && pr.energy_sources[0].flow_from[0].stat_energy_from;
  ok(pr.energy_sources[0].type === 'grid' && gi && /^sensor\.strommaler_energy/.test(gi) && pr.device_consumption.some((x) => /^sensor\.kaffetrakter_energy/.test(x.stat_consumption)), 'energy/get_prefs: strømnett = hovedmåleren, enhetsforbruk = enhetene med måler', pr);
}

// Fiks 70.61 · Vannmåler (Quandify) + vannforbruket fra Homey-tillegg 1.6.0 → KI Vann-sensorene og kalenderen
{
  for (let i = 0; i < 60 && !live.current().states['sensor.hjemme_vann_i_dag']; i++) await new Promise((r) => setTimeout(r, 100));
  const S = live.current().states, V = S['sensor.hjemme_vann_i_dag'];
  const wm = Object.keys(S).find((e) => S[e].attributes.device_class === 'water' && S[e].attributes.state_class === 'total_increasing' && /water_grip/.test(e));
  ok(wm && S[wm].state === '412.385' && S[wm].attributes.unit_of_measurement === 'm³', 'Quandify Water Grip → vannmåler-sensor (m³, total_increasing)', wm);
  ok(V && V.state === '307' && V.attributes.integrasjon === 'ki_vann' && V.attributes.hendelser.length === 4 && V.attributes.mal === 350 && V.attributes.per_person === 153.5, 'vann fra Homey-tillegg → sensor.hjemme_vann_i_dag med hendelser, mål og per person', V && V.state);
  ok(S['sensor.hjemme_dusj_i_dag'].state === '142' && S['sensor.hjemme_basis_og_udefinert_i_dag'].state === '9' && S['sensor.hjemme_vannkostnad_i_dag'].state === '12.89' && S['sensor.hjemme_forklart_av_sensorene'].state === '97'
    && S['sensor.hjemme_modell'].state === 'lærer' && S['sensor.hjemme_modell'].attributes.timer_i_vindu === 22 && S['sensor.hjemme_storste_forbruker_i_dag'].state === 'Dusj', 'kategoriene, kostnad, forklart, modell og største forbruker');
  ok(S['sensor.hjemme_vannmaler'] && S['sensor.hjemme_vannmaler'].state === '412.385' && S['sensor.hjemme_vannmaler'].attributes.device_class === 'water' && S['sensor.hjemme_vannmaler'].attributes.state_class === 'total_increasing', 'vannmåleren fra Homey-tillegg → sensor.hjemme_vannmaler (m³ i toppkortet, uansett kapabilitetsnavn)');
  const t0 = new Date(); t0.setDate(t0.getDate() - 5); t0.setHours(0, 0, 0, 0);
  const st = await hass.callWS({ type: 'recorder/statistics_during_period', start_time: t0.toISOString(), end_time: new Date().toISOString(), statistic_ids: ['sensor.hjemme_vann_i_dag', 'sensor.hjemme_dusj_i_dag'], period: 'day', types: ['change', 'max'] });
  ok((st['sensor.hjemme_vann_i_dag'] || []).length === 4 && st['sensor.hjemme_vann_i_dag'][3].max === 307 && st['sensor.hjemme_vann_i_dag'][0].change === 310 && st['sensor.hjemme_dusj_i_dag'][2].max === 121, 'vannkalenderen: døgnstatistikk fra arkivet + i dag', st['sensor.hjemme_vann_i_dag']);
}

// Fiks 69.3 · uten tilgang til apper (403 på manager/apps): lista bygges fra enhetenes apper, merket noAccess
{
  const f0 = globalThis.fetch;
  globalThis.fetch = async (url, init) => (/manager\/apps\/app\/$/.test(String(url)) ? resp(403, { error: 'Missing Scopes' }) : f0(url, init));
  const L = await hass.callWS({ type: 'homey/apps' });
  globalThis.fetch = f0;
  ok(Array.isArray(L) && L.length && L.every((a) => a.noAccess) && L.some((a) => a.id === 'com.bambulab') && L.some((a) => a.id === 'no.kristo.kienergi'), '403 på apper → lista fra enhetenes apper (noAccess)', L && L.map((a) => a.id));
}

// Fiks 69.2 · Homey-konto + API-nøkkel: nøkkelen brukes som økt (ingen delegering), utløpt/feil nøkkel gir ikke ny konto-økt
{
  const prev = localStorage.getItem('ki-homey-auth');
  localStorage.setItem('ki-homey-auth', JSON.stringify({ kind: 'cloud', homeyId: 'abc123', name: 'Homey Pro', url: 'http://homey.test', local: 'http://homey.test', remote: 'https://abc123.connect.athom.com', token: '', key: 'key-123' }));
  reset();
  const lk = await H.connect(() => {}, { noSocket: true });
  const au = JSON.parse(localStorage.getItem('ki-homey-auth'));
  ok(lk.current().states['light.taklampe'] && au.token === 'key-123' && au.key === 'key-123' && !calls.some((c) => /delegation|users\/login/.test(c.p)) && calls.filter((c) => c.p !== 'manager/system/ping').every((c) => c.auth === 'Bearer key-123'), 'konto-Homey med API-nøkkel: nøkkelen er økta (apper kan endres), ingen konto-delegering', au);
  lk.close && lk.close();
  localStorage.setItem('ki-homey-auth', prev);
}

// Fiks 70.60 · fjerntilgang hvor som helst: går du hjemmefra med appen åpen, byttes det til skyen ved første nettverksfeil
// (handlingen gjentas der), og oppstart borte velger skyen med en gang
{
  const prev = localStorage.getItem('ki-homey-auth'), f0 = globalThis.fetch, R = 'https://abc123.connect.athom.com';
  let away = false; const hosts = [];
  globalThis.fetch = async (url, init) => { const h = new URL(url).hostname; if (h !== 'api.met.no') hosts.push(h + ' ' + (init && init.method || 'GET')); if (away && h === 'homey.test') throw new TypeError('Load failed'); return f0(url, init); };
  try {
    localStorage.setItem('ki-homey-auth', JSON.stringify({ kind: 'key', homeyId: 'abc123', name: 'Homey Pro', url: 'http://homey.test', local: 'http://homey.test', remote: R, token: 'key-123' }));
    const lr = await H.connect(() => {}, { noSocket: true }), rh = lr.current();
    ok(JSON.parse(localStorage.getItem('ki-homey-auth')).url === 'http://homey.test', 'hjemme: lokal adresse');
    away = true; hosts.length = 0; reset();
    await rh.callService('light', 'turn_on', { entity_id: 'light.leselampe' });
    const au = JSON.parse(localStorage.getItem('ki-homey-auth'));
    ok(au.url === R && hosts.some((x) => x === 'abc123.connect.athom.com PUT') && capPut('d2', 'onoff'), 'borte: nettverksfeil → skyen, og handlingen gjentas der', { url: au.url, hosts });
    await new Promise((r) => setTimeout(r, 60));
    ok(String(lr.current().hassUrl('/api/image/x')).startsWith(R), 'borte: bilder og lenker bruker skyadressen', lr.current().hassUrl('/api/image/x'));
    lr.close && lr.close();
    localStorage.setItem('ki-homey-auth', JSON.stringify({ kind: 'key', homeyId: 'abc123', name: 'Homey Pro', url: 'http://homey.test', local: 'http://homey.test', remote: R, token: 'key-123' }));
    hosts.length = 0;
    const lb = await H.connect(() => {}, { noSocket: true });
    ok(JSON.parse(localStorage.getItem('ki-homey-auth')).url === R && lb.current().states['light.taklampe'], 'oppstart borte → skyen', hosts.slice(0, 4));
    lb.close && lb.close();
  } finally { globalThis.fetch = f0; localStorage.setItem('ki-homey-auth', prev); }
}

// Fiks 70.54 · Homey-tillegg mellomlagres: kalenderen (Sonarr/Radarr, iCal) er der med en gang appen starter
{
  const tc = { opphold: [], kalender: { at: Date.now(), homeyId: 'abc123', sonarr: [{ title: 'Mellomlagret serie', number: 'S01E01', airdate: new Date().toISOString() }], radarr: [], ical: [] } };
  localStorage.setItem('ki-tillegg-cache:abc123', JSON.stringify({ t: Date.now(), v: tc }));
  const lc = await H.connect(() => {}, { noSocket: true }), sc = lc.current().states['sensor.sonarr_upcoming_media'];
  ok(sc && JSON.stringify(sc.attributes.data || []).includes('Mellomlagret serie'), 'Homey-tillegg fra forrige gang er med fra første bygging (Kalender-pillen kommer straks)', sc && sc.attributes);
  localStorage.setItem('ki-tillegg-cache:abc123', JSON.stringify({ t: Date.now() - 2 * 864e5, v: tc }));
  const lo = await H.connect(() => {}, { noSocket: true });
  ok(!lo.current().states['sensor.sonarr_upcoming_media'] || !JSON.stringify(lo.current().states['sensor.sonarr_upcoming_media'].attributes.data || []).includes('Mellomlagret'), 'mellomlager eldre enn ett døgn brukes ikke');
  localStorage.removeItem('ki-tillegg-cache:abc123');
}

// Fiks 70.59 · Ajax Security (com.ajax.security): huben → alarm_control_panel, styres med hubens flowkort
{
  const tc = (v) => ({ value: v, lastUpdated: new Date().toISOString() });
  DEVICES.ajax = { id: 'ajax', name: 'Ajax Hub 2', zone: 'gang', class: 'homealarm', driverId: 'homey:app:com.ajax.security:hub', available: true, ready: true,
    capabilitiesObj: { security_mode: tc('Disarmed'), alarm_generic: tc(false) } };
  DEVICES.ajax.capabilities = Object.keys(DEVICES.ajax.capabilitiesObj);
  DEVICES.ajaxm = { id: 'ajaxm', name: 'Ajax MotionProtect', zone: 'gang', class: 'sensor', driverId: 'homey:app:com.ajax.security:motion', available: true, ready: true, capabilitiesObj: { alarm_motion: tc(false) } };
  DEVICES.ajaxm.capabilities = ['alarm_motion'];
  const old = API['manager/flow/flowcardaction/'];
  const dev = [{ name: 'device', type: 'device' }], U = 'homey:app:com.ajax.security';
  API['manager/flow/flowcardaction/'] = () => ({
    a1: { id: 'arm_away', uri: U, title: { en: 'Arm in away mode' }, args: dev }, a2: { id: 'force_arm_away', uri: U, title: { en: 'Force arm in away mode' }, args: dev },
    a3: { id: 'arm_night', uri: U, title: { en: 'Arm in night mode' }, args: dev }, a4: { id: 'disarm', uri: U, title: { en: 'Disarm the alarm' }, args: dev },
    a5: { id: 'disarm_night', uri: U, title: { en: 'Disarm night mode' }, args: dev }, a6: { id: 'arm_group', uri: U, title: { en: 'Arm group' }, args: [...dev, { name: 'group', type: 'autocomplete' }] } });
  try {
    const la = await H.connect(() => {}, { noSocket: true }), ah = la.current();
    const pid = Object.keys(ah.states).find((e) => e.startsWith('alarm_control_panel.') && (ah.states[e].attributes || {}).kilde === 'ajax');
    const ps = pid && ah.states[pid];
    ok(ps && ps.state === 'disarmed' && ps.attributes.supported_features === 6, 'Ajax: huben → alarm_control_panel (kilde ajax, Av, borte + natt)', ps);
    ok(!Object.keys(ah.states).some((e) => e.startsWith('alarm_control_panel.') && ah.entities[e] && ah.entities[e].device_id === 'ajaxm'), 'Ajax: bevegelsessensoren blir ikke et alarmpanel');
    reset(); await ah.callService('alarm_control_panel', 'alarm_arm_away', { entity_id: pid });
    const r1 = last().find((x) => /flowcardaction\/homey(:|%3A)app(:|%3A)com\.ajax\.security\/arm_away\/run/.test(x.p));
    ok(r1 && r1.body.args.device.id === 'ajax', 'Ajax: Borte → «Arm in away mode» (ikke force)', last());
    reset(); await ah.callService('alarm_control_panel', 'alarm_arm_night', { entity_id: pid });
    ok(last().some((x) => /\/arm_night\/run/.test(x.p)), 'Ajax: Natt → «Arm in night mode»', last());
    reset(); await ah.callService('alarm_control_panel', 'alarm_disarm', { entity_id: pid });
    ok(last().some((x) => /\/disarm\/run/.test(x.p)), 'Ajax: Av → «Disarm the alarm»', last());
    ok(H.ajaxState('Night mode') === 'armed_night' && H.ajaxState('ARMED') === 'armed_away' && H.ajaxState('disarmed') === 'disarmed', 'Ajax: modus-tekst → HA-tilstand');
    la.close && la.close();
  } finally { delete DEVICES.ajax; delete DEVICES.ajaxm; API['manager/flow/flowcardaction/'] = old; }
}

// Fiks 70.52 · Tesla: ladegrense og ladestrøm settes med Tesla-appens handlingskort (charge_limit / charge_current)
{
  const tc = (v) => ({ value: v, lastUpdated: new Date().toISOString() });
  DEVICES.tbat = { id: 'tbat', name: 'Model Y Battery', zone: 'stue', class: 'other', driverId: 'homey:app:com.tesla.car:battery', available: true, ready: true,
    capabilitiesObj: { measure_soc_level: tc(36), measure_charge_limit_soc: tc(80), measure_charge_current: tc(0), measure_charge_current_max: tc(16), charging_on: tc(false) } };
  DEVICES.tbat.capabilities = Object.keys(DEVICES.tbat.capabilitiesObj);
  try {
    const lt = await H.connect(() => {}, { noSocket: true }), th = lt.current();
    const cc = th.states['number.tesla_charge_current'];
    ok(th.states['number.tesla_charge_limit'] && th.states['number.tesla_charge_limit'].state === '80' && cc && cc.attributes.max === 16 && cc.state === 'unknown', 'Tesla: number.tesla_charge_limit + number.tesla_charge_current (maks fra measure_charge_current_max)', cc);
    reset(); await th.callService('number', 'set_value', { entity_id: 'number.tesla_charge_limit', value: 90 });
    const fl = last().find((x) => /flowcardaction\/homey:app:com\.tesla\.car\/charge_limit\/run/.test(x.p));
    ok(fl && fl.body.args.limit === 90 && fl.body.args.device.id === 'tbat', 'Tesla: ladegrense → handlingskortet charge_limit (limit 90, batteri-enheten)', last());
    reset(); await th.callService('number', 'set_value', { entity_id: 'number.tesla_charge_current', value: 10 });
    const fc = last().find((x) => /charge_current\/run/.test(x.p));
    ok(fc && fc.body.args.current === 10 && lt.current().states['number.tesla_charge_current'].state === '10', 'Tesla: ladestrøm → handlingskortet charge_current (10 A), og verdien huskes', [last(), lt.current().states['number.tesla_charge_current']]);
    lt.close && lt.close();
  } finally { delete DEVICES.tbat; }
}

// Ende til ende: hele dashbordet (app-homey/www) mot den falske Homey-en
const www = join(root, 'app-homey', 'www');
if (!existsSync(join(www, 'demo', 'ki', 'runtime.html'))) {
  console.log('\nHopper over ende til ende: app-homey/www mangler (cd app-homey && npm ci && npm run build)');
} else {
  console.log('Dashbordet ende til ende (app-homey/www)');
  const req = createRequire(import.meta.url);
  let pw; try { pw = req('playwright'); } catch (e) { pw = req('/opt/node22/lib/node_modules/playwright'); }
  const { chromium } = pw;
  const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.png': 'image/png' };
  const srv = createServer(async (q, r) => {
    try { const f = join(www, decodeURIComponent(new URL(q.url, 'http://x').pathname)); const b = await readFile(f); r.writeHead(200, { 'Content-Type': TYPES[extname(f)] || 'application/octet-stream' }); r.end(b); }
    catch (e) { r.writeHead(404); r.end(); }
  });
  await new Promise((r) => srv.listen(0, r));
  const port = srv.address().port;
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'nb-NO' });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e.message || e)));
  const puts = [];
  const users = structuredClone(API['manager/users/user/']());
  await page.route('http://homey.test/**', async (route) => {
    const req = route.request(), u = new URL(req.url()), p = u.pathname.replace(/^\/api\//, '');
    if (req.headers().authorization !== 'Bearer key-123' && p !== 'manager/system/ping') return route.fulfill({ status: 401, body: '{}' });
    if (p === 'manager/users/user/') return route.fulfill({ json: users });
    if (p === 'manager/presence/u2/present' && req.method() === 'PUT') {
      users.u2.present = req.postDataJSON().value;
      return route.fulfill({ status: 204 });
    }
    if (req.method() !== 'GET') { puts.push({ m: req.method(), p, body: req.postData() }); return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }); }
    if (p === 'manager/system/ping') return route.fulfill({ status: 200, headers: { 'X-Homey-ID': 'abc123' }, body: '' });
    if (/^manager\/insights\/log\/?$/.test(p)) return route.fulfill({ status: 200, contentType: 'application/json', body: '{}' });
    if (/^manager\/insights\//.test(p)) { const m = /^manager\/insights\/log\/([^/]+)\/([^/]+)\/entry/.exec(p); const u = m && decodeURIComponent(m[1]), i = m && decodeURIComponent(m[2]); const ok3 = u && /^homey:device:[^:]+$/.test(u) && i.startsWith(u + ':'); return route.fulfill({ status: ok3 ? 200 : 404, contentType: 'application/json', body: JSON.stringify(ok3 ? { values: insightValues() } : { error: 'not found' }) }); } // Fiks 70.55: bare v3-formen
    const f = API[p];
    return f ? route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(f()) }) : route.fulfill({ status: 404, body: '{}' });
  });
  await page.route('https://api.met.no/**', (r) => r.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(MET()) }));
  await page.route('**/socket.io/**', (r) => r.abort());
  // Bubble Card som i test/checklist.mjs (lokal kopi), så popupene virker uten jsdelivr
  const BC = join(root, 'test', '.vendor', 'bubble-card.js');
  if (!existsSync(BC)) { mkdirSync(dirname(BC), { recursive: true }); try { execFileSync('curl', ['-sSL', '-o', BC, 'https://raw.githubusercontent.com/Clooos/Bubble-Card/main/dist/bubble-card.js']); } catch (e) { /* uten nett: popupene testes ikke */ } }
  if (existsSync(BC)) await page.context().route('https://cdn.jsdelivr.net/gh/Clooos/**', async (r) => r.fulfill({ status: 200, contentType: 'text/javascript', body: await readFile(BC) }));
  await page.addInitScript(() => window.addEventListener('message', (e) => { if (e.data && e.data.kiReady) window.__kiPops = e.data.pops.map((x) => x.hash); }));
  await page.goto(`http://localhost:${port}/index.html`);
  await page.waitForSelector('[data-a="next"]');
  ok(await page.locator('text=Velkommen hjem').count() === 1 && await page.locator('text=Prøv demo').count() === 1 && await page.locator('[data-a="lang"]').count() === 0, 'onboarding: velkomst (språket følger telefonen, ingen egen velger – Fiks 70.28)');
  await page.evaluate(() => { localStorage.setItem('ki-lang', 'en'); }); await page.reload(); await page.waitForSelector('[data-a="next"]');
  ok(await page.locator('text=Welcome home').count() === 1, 'onboarding: engelsk når språket er engelsk');
  await page.evaluate(() => { localStorage.setItem('ki-lang', 'no'); }); await page.reload(); await page.waitForSelector('[data-a="next"]');
  await page.click('[data-a="next"]');
  await page.fill('#url', 'homey.test');
  await page.click('[data-a="address"]');
  await page.waitForSelector('#token');
  await page.fill('#token', 'feil');
  await page.click('[data-a="connect"]');
  await page.waitForSelector('.err');
  ok(/ikke godtatt/.test(await page.textContent('.err')), 'feil nøkkel → tydelig feilmelding');
  await page.fill('#token', 'key-123');
  await page.click('[data-a="connect"]');
  await page.waitForURL(/runtime\.html\?homey/, { timeout: 15000 }).catch(async (e) => { console.log('URL', page.url(), await page.textContent('body')); throw e; });
  await page.waitForFunction(() => window.__H && window.__H.homey && document.querySelector('msh-hjem-card'), null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  {
    const panel = page.locator('ki-orbit').first();
    ok(!await panel.count(), 'Klassisk er standard');
    await page.locator('[data-a="design"][data-v="orbit"]').click();
    await page.locator('[data-a="ob-skip"]').click();
    await page.waitForTimeout(600);
    await page.reload();
    await panel.locator('select').waitFor({ timeout: 8000 });
    ok(await page.evaluate(() => document.documentElement.dataset.kiDesign === 'orbit'), 'Orbit huskes etter omstart');
    await panel.locator('select').selectOption('stue');
    const target = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/d3/capability/target_temperature'));
    await panel.locator('main [data-act="up"]').click();
    ok((await target).postDataJSON().value > 21, 'Orbit øker måltemperaturen i valgt rom');
    const dim = page.waitForRequest(r => r.method() === 'PUT' && r.url().endsWith('/d1/capability/dim'));
    await panel.locator('main input[data-id="light.taklampe"]').fill('40');
    ok((await dim).postDataJSON().value === 0.4, 'Orbit dimmer taklampen i Homey');
    const tab = key => page.locator(`nav [data-id="__orbit_${key}"]:visible`).first().click();
    ok(!await page.locator('msh-hjem-card [data-slot="faner"]').count(), 'Orbit har eget dashbord uten Klassisk under');
    await tab('devices');
    await panel.locator('[data-act="filter"][data-id="light"]').click();
    await panel.locator('[data-act="filter"][data-id="light"][aria-pressed="true"]').waitFor();
    ok(!await panel.locator('main .dial').count() && await panel.locator('main .tile').count() > 0, 'Enheter filtrerer på lys');
    await tab('overview');
    await page.locator('msh-hjem-card [data-slot="faner"]').first().waitFor({state:'attached'});
    await tab('rooms');
    await page.setViewportSize({ width: 1024, height: 768 });
    await panel.locator('aside').waitFor();
    await panel.locator('main .device[data-id="light.taklampe"]').click();
    await panel.locator('aside .dimmer').waitFor();
    ok(await panel.locator('aside h2').innerText() === 'Taklampe', 'iPad viser valgt enhet i eget panel');
    await page.setViewportSize({ width: 390, height: 844 });
    await panel.locator('aside').waitFor({state:'hidden'});
    await panel.locator('main .device[data-id="light.taklampe"]').click();
    await page.locator('.sh ki-orbit .dimmer').waitFor();
    ok(await page.locator('.sh ki-orbit [data-input="hue"]').isVisible(), 'iPhone har eget lysark med fargevelger');
    await page.reload();
    await panel.locator('main select').waitFor();
    await page.evaluate(() => window.MSH.tps.open('tema'));
    await page.locator('[data-a="design"][data-v="classic"]:visible').last().click();
    await panel.waitFor({ state: 'detached' });
    await page.waitForTimeout(600);
    await page.reload();
    await page.waitForFunction(() => window.__H?.homey && document.querySelector('msh-hjem-card'));
    await page.waitForTimeout(1500);
    ok(!await panel.count(), 'Klassisk gjenopprettes');
  }
  const info = await page.evaluate(() => ({ areas: Object.keys(window.__H.areas), light: window.__H.states['light.taklampe'] && window.__H.states['light.taklampe'].state, pops: window.__kiPops || [] }));
  ok(info.areas.includes('stue') && info.light === 'on', 'dashbordet kjører på Homey-data', info);
  console.log('    popups:', info.pops.join(' '));
  ok(['#stue', '#kjokken', '#soverom'].every((h) => info.pops.includes(h)), 'rom-popups genereres fra Homey-sonene', info.pops);
  // Fiks 70.44: været (yr.no) og Homey-tillegg (hytta) kommer etter første bygging → popupene legges til etterpå
  await page.waitForFunction(() => (window.__kiPops || []).includes('#vaer') && (window.__kiPops || []).includes('#kalender'), null, { timeout: 15000 }).catch(() => {});
  const sene = await page.evaluate(() => ({ pops: window.__kiPops || [], vaerEl: !![...document.querySelectorAll('#dash > *')].find((el) => el.config && el.config.hash === '#vaer') }));
  ok(sene.pops.includes('#vaer') && sene.pops.includes('#kalender') && sene.vaerEl, 'Vær- og Kalender-popupen legges til når yr.no og Homey-tillegg svarer etter oppstart', sene.pops);
  { const mer = await page.evaluate(() => { const N = window.MSH.navNorm({}); return [...N.bar, ...N.more]; });
    ok(!['vaer', 'kalender', 'ruter', 'kart', 'gjoremal'].some((x) => mer.includes(x)) && mer.includes('strom'), 'Homey: Vær, Kalender, Ruter, Kart og Gjøremål står ikke i navbaren/«Mer» (Fiks 70.65)', mer); }
  { // Fiks 70.48: oppsummeringen teller Sonarr-episoden som kommer i dag, og henter iCal straks kalenderne dukker opp
    const chips = () => page.evaluate(() => { const o = []; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.matches && e.matches('[data-act="chip"]')) o.push(e.textContent.trim()); if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); return o.join(' | '); });
    let tx = ''; for (let i = 0; i < 20 && !/1 hendelse\b/.test(tx); i++) { await page.waitForTimeout(500); tx = await chips(); }
    ok(/1 hendelse\b/.test(tx), 'oppsummeringen: «1 hendelse» i dag (Sonarr fra Homey-tillegg + iCal), ikke «– hendelser»', tx);
  }
  { // Fiks 70.47: trykk på værpillen i oppsummeringen åpner Vær-popupen med innhold
    const tapped = await page.evaluate(() => { let hit = null; const walk = (r) => { if (hit) return; r.querySelectorAll('*').forEach((e) => { if (hit) return; if (e.matches && e.matches('[data-act="chip"]') && /°|regn|snø/.test(e.textContent) && !/kr/.test(e.textContent)) hit = e; else if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); if (hit) hit.click(); return hit ? hit.outerHTML.slice(0, 120) : null; });
    await page.waitForTimeout(1800);
    const vs = await page.evaluate(() => { let card = null; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.localName === 'msh-vaer-card') card = e; if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); const b = card && card.getBoundingClientRect(); return { hash: location.hash, card: !!card, w: b ? Math.round(b.width) : 0, h: b ? Math.round(b.height) : 0, top: b ? Math.round(b.top) : 0, txt: card && card.shadowRoot ? card.shadowRoot.textContent.replace(/\s+/g, ' ').slice(0, 160) : '' }; });
    await page.screenshot({ path: join(root, 'docs', 'homey-vaer-pille.png') });
    console.log('    vær:', tapped, JSON.stringify(vs), await page.evaluate(() => { const o = []; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.matches && e.matches('[data-act="chip"]')) o.push(e.textContent.trim()); if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); return o.join(' | '); }));
    ok(tapped && vs.hash === '#vaer' && vs.card && vs.w > 300 && vs.h > 200 && vs.top < 844, 'værpillen i oppsummeringen åpner Vær-popupen med innhold', vs);
    await page.evaluate(() => { history.replaceState(null, '', location.pathname + location.search); window.dispatchEvent(new HashChangeEvent('hashchange')); }); await page.waitForTimeout(800);
  }
  { // Fiks 70.50: prispillen åpner Strøm → Priser, wattpillen Strøm → Forbruk
    const tapChip = (re) => page.evaluate((src) => { const R = new RegExp(src); let hit = null; const walk = (r) => { if (hit) return; r.querySelectorAll('*').forEach((e) => { if (hit) return; if (e.matches && e.matches('[data-act="chip"]') && R.test(e.textContent)) hit = e; else if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); if (hit) hit.click(); return hit ? hit.textContent.trim() : null; }, re);
    const stromTab = () => page.evaluate(() => { let c = null; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.localName === 'msh-strom-card') c = e; if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); return { hash: location.hash, tab: c && c._ui ? c._ui.tab : null, page: c && c._ui ? c._ui.page : null }; });
    const close = () => page.evaluate(() => { history.replaceState(null, '', location.pathname + location.search); window.dispatchEvent(new HashChangeEvent('hashchange')); });
    const pk = await tapChip('\\d\\s?kr\\b'); await page.waitForTimeout(1500); const ps = await stromTab();
    ok(pk && ps.hash === '#strom' && ps.tab === 'Priser', 'prispillen i oppsummeringen åpner Strøm → Priser', { pk, ps });
    await close(); await page.waitForTimeout(800);
    const wk = await tapChip('\\d\\s?k?W\\b'); await page.waitForTimeout(1500); const ws = await stromTab();
    ok(wk && ws.hash === '#strom' && ws.tab === 'Forbruk', 'wattpillen i oppsummeringen åpner Strøm → Forbruk', { wk, ws });
    await close(); await page.waitForTimeout(800);
    const pk2 = await tapChip('\\d\\s?kr\\b'); await page.waitForTimeout(1500); const ps2 = await stromTab();
    ok(ps2.tab === 'Priser', 'prispillen etter wattpillen går tilbake til Priser', ps2);
    await close(); await page.waitForTimeout(800);
  }
  await page.evaluate(() => window.__H.callService('light', 'toggle', { entity_id: 'light.leselampe' }));
  await page.waitForTimeout(300);
  ok(puts.some((x) => x.p === 'manager/devices/device/d2/capability/onoff'), 'trykk i dashbordet → PUT capability mot Homey', puts);
  ok(!errors.length, 'ingen JS-feil i dashbordet', errors.slice(0, 5));
  // Fiks 70.35 · Homey-tillegg → Kalender (Hytta + Framover)
  await page.waitForFunction(() => window.__H.states['sensor.hytta_oversikt'] && window.__H.states['sensor.sonarr_upcoming_media'], null, { timeout: 12000 }).catch(() => {});
  ok(await page.evaluate(() => !!(window.__H.states['sensor.hytta_oversikt'] && window.__H.states['sensor.radarr_upcoming_media'])), 'Homey-tillegg hentes: sensor.hytta_oversikt + sonarr/radarr_upcoming_media');
  {
    const deep = () => page.evaluate(() => { let t = ''; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); t += ' ' + (r.textContent || ''); }; walk(document); return t; });
    const tab = (v) => page.evaluate((v) => { let hit = null; const walk = (r) => { if (hit) return; const x = r.querySelector(`msh-kalender-card`); if (x && x.shadowRoot) { hit = x.shadowRoot.querySelector(`[data-act="tab"][data-v="${v}"]`); } r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot && !hit) walk(e.shadowRoot); }); }; walk(document); if (hit) hit.click(); return !!hit; }, v);
    // Fiks 70.46: Strøm → Forbruk (måned/år) og Kurser (treet fra Homey-tillegg) med ekte tall
    {
      const stab = (v) => page.evaluate((v) => { let hit = null; const walk = (r) => { if (hit) return; const x = r.querySelector('msh-strom-card'); if (x && x.shadowRoot) hit = x.shadowRoot.querySelector(`[data-act="tab"][data-v="${v}"]`); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); if (hit) hit.click(); return !!hit; }, v);
      await page.evaluate(() => { location.hash = '#strom'; }); await page.waitForTimeout(1500);
      ok(await stab('Forbruk'), 'Strøm → Forbruk-fanen finnes'); await page.waitForTimeout(1500);
      const ftx = await deep();
      ok(/612/.test(ftx) && /9\s?120/.test(ftx) && !/mangler strømnett/.test(ftx), 'Strøm → Forbruk: måned og år fra Homey-tillegg, og grafen har strømnett', ftx.match(/.{0,40}Måned.{0,60}/));
      await page.screenshot({ path: join(root, 'docs', 'homey-strom-forbruk.png') });
      // Fiks 70.55: dag-grafen får timeforbruk fra Insights (/log/:uri/:id/entry), ikke bare forklaringen
      const dg = await page.evaluate(() => { let c = null; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.localName === 'msh-strom-card') c = e; if (e.shadowRoot) w(e.shadowRoot); }); w(document); const D = c && c._st && c._st.day && c._st.day.get(0); return D ? D.imp.filter((v) => v > 0).length : -1; });
      ok(dg >= 3, 'Strøm → Forbruk: dag-grafen har kWh per time fra strømmålerens Insights', dg);
      ok(await stab('Kurser'), 'Strøm → Kurser-fanen finnes'); await page.waitForTimeout(1200);
      const ktx = await deep();
      ok(/Oppvarming/.test(ktx) && /Hvitvarer/.test(ktx) && /K3/.test(ktx) && !/Venter på sensordata/.test(ktx), 'Strøm → Kurser: kategorier og kurser fra Homey-tillegg (ikke HA-oppsettet)', ktx.match(/.{0,60}Oppvarming.{0,80}/));
      await page.screenshot({ path: join(root, 'docs', 'homey-strom-kurser.png') });
      // Fiks 70.64: Hjem-fanene starter på Hjem når appen åpnes på nytt (borte ≥ 30 s), ikke på sist valgte etasje
      {
        const ft = await page.evaluate(async () => {
          let c = null; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.localName === 'msh-hjem-faner-card') c = e; if (e.shadowRoot) w(e.shadowRoot); }); w(document);
          if (!c || !c._TV || c._TV.length < 2) return null;
          const hjem = c._curTab(c._TV).id; c._pickTab(c._TV.findIndex((t) => t.id !== hjem)); const valgt = c._curTab(c._TV).id;
          c._hidAt = Date.now() - 5000; c._onVis({ type: 'visibilitychange' }); const kort = c._curTab(c._TV).id;
          c._hidAt = Date.now() - 60000; c._onVis({ type: 'visibilitychange' }); return { hjem, valgt, kort, lang: c._curTab(c._TV).id, ls: Object.keys(localStorage).filter((k) => /^msh-hjem-tab-/.test(k)).length };
        });
        ok(ft && ft.valgt !== ft.hjem && ft.kort === ft.valgt && ft.lang === ft.hjem && ft.ls === 0, 'Hjem-fanene: kort tur ut beholder fanen, appen åpnet på nytt → Hjem (ikke lagret mellom oppstarter)', ft);
      }
      // Fiks 70.65: nettleietrinnet i toppkortet fra KI Energi (trinn + margin), ikke statistikk-anslaget
      {
        const tr = await page.evaluate(() => { let c = null; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.localName === 'msh-strom-card') c = e; if (e.shadowRoot) w(e.shadowRoot); }); w(document); const t = c && c.shadowRoot.querySelector('.ht.trinn'); return t ? t.textContent.replace(/\s+/g, ' ').trim() : null; });
        ok(tr && /Trinn 5–10 kW/.test(tr) && /2,6 kW til neste/.test(tr), 'Strøm: nettleietrinnet og margin til neste fra KI Energi', tr);
      }
      // Fiks 70.64: Norgespris og Strømregning får tallene fra Homey-tillegg (døgn/måned med spot og Norgespris) + KI Energi
      const segK = (key, v) => page.evaluate(([key, v]) => { let hit = null; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (!hit && e.getAttribute && e.getAttribute('data-seg-key') === key && e.getAttribute('data-v') === v) hit = e; if (e.shadowRoot) w(e.shadowRoot); }); w(document); if (hit) hit.click(); return !!hit; }, [key, v]);
      await page.evaluate(() => { location.hash = '#norgespris'; }); await page.waitForTimeout(1500);
      const nt = await deep();
      ok(/Spart med Norgespris · denne måneden/.test(nt) && /539/.test(nt) && !/Mangler forbruk eller spotpris/.test(nt), 'Strøm → Norgespris: spart denne måneden fra Homey-tillegg (spot − Norgespris)', nt.match(/.{0,30}Norgespris · .{0,120}/));
      if (process.env.STROM_SHOTS) await page.screenshot({ path: join(root, 'docs', 'homey-strom-norgespris.png') });
      await page.evaluate(() => { location.hash = '#stromregning'; }); await page.waitForTimeout(1500);
      const seg = await page.evaluate(() => { const o = []; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.getAttribute && e.getAttribute('data-seg-key')) o.push(e.getAttribute('data-seg-key') + '=' + e.getAttribute('data-v')); if (e.shadowRoot) w(e.shadowRoot); }); w(document); return o; });
      const bk = seg.find((x) => /=Dag$/.test(x));
      ok(bk && await segK(bk.split('=')[0], 'Dag'), 'Strømregning → Dag kan velges', seg); await page.waitForTimeout(900);
      const rt = await deep();
      ok(/Strømregning · i dag/.test(rt) && /67/.test(rt) && /Så langt i dag/.test(rt) && !/estimat/.test(rt.match(/Strømregning · i dag.{0,40}/)[0]), 'Strømregning → Dag: dagens regning fra Homey-tillegg, fordelt på strøm/nettleie/avgifter', rt.match(/Strømregning · i dag.{0,200}/));
      if (process.env.STROM_SHOTS) await page.screenshot({ path: join(root, 'docs', 'homey-strom-regning.png') });
      await page.evaluate(() => { location.hash = '#klima'; }); await page.waitForTimeout(1500);
      const md = await page.evaluate(() => { const o = []; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.classList && e.classList.contains('mode')) o.push(e.textContent.trim()); if (e.shadowRoot) w(e.shadowRoot); }); w(document); return o; });
      ok(['Borte', 'Alle borte', 'Hjemkomst', 'Ferie'].every((x) => md.includes(x)), 'Klima: modusknappene Borte, Alle borte, Hjemkomst og Ferie fra KI Energi', md);
      if (process.env.STROM_SHOTS) await page.screenshot({ path: join(root, 'docs', 'homey-klima-modus.png') });
      await page.evaluate(() => { history.replaceState(null, '', location.pathname); window.dispatchEvent(new HashChangeEvent('hashchange')); }); await page.waitForTimeout(600);
    }
    await page.evaluate(() => { location.hash = '#kalender'; }); await page.waitForTimeout(1500);
    ok(await tab('hytta'), 'Kalender → Hytta-fanen finnes'); await page.waitForTimeout(900);
    const ht = await deep();
    ok(/Hytta/.test(ht) && /Kari/.test(ht) && !/Ingen hyttebesøk-kilde/.test(ht), 'Kalender → Hytta viser opphold fra Homey-tillegg', ht.match(/.{0,60}Kari.{0,60}/));
    await page.screenshot({ path: join(root, 'docs', 'homey-kalender-hytta.png') });
    ok(await tab('framover'), 'Kalender → Framover-fanen finnes'); await page.waitForTimeout(900);
    const ft = await deep();
    ok(/The Last of Us/.test(ft) && /Dune/.test(ft), 'Kalender → Framover viser Sonarr/Radarr fra Homey-tillegg', ft.match(/.{0,80}Last of Us.{0,40}/));
    const ev = await page.evaluate(() => window.__H.callApi('GET', 'calendars/calendar.familie?start=' + new Date(Date.now() - 864e5).toISOString() + '&end=' + new Date(Date.now() + 10 * 864e5).toISOString()).catch((e) => String(e)));
    ok(Array.isArray(ev) && ev.length === 2 && ev[0].start.dateTime && ev[1].start.date, 'iCal: callApi calendars/calendar.familie gir hendelsene i HA-form', ev);
    // Fiks 70.54: i Homey-appen viser Kalender bare Hytta og Framover (Sonarr/Radarr) til andre faner slås på
    const ktabs = await page.evaluate(() => { let o = null; const walk = (r) => { if (o) return; const x = r.querySelector('msh-kalender-card'); if (x && x.shadowRoot) o = [...x.shadowRoot.querySelectorAll('[data-act="tab"]')].map((b) => b.dataset.v); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot && !o) walk(e.shadowRoot); }); }; walk(document); return o; });
    ok(ktabs && ktabs.length === 2 && ktabs.includes('hytta') && ktabs.includes('framover'), 'Kalender på Homey: bare Hytta og Framover (Kalender, Bursdager og Posten skjult)', ktabs);
    await page.screenshot({ path: join(root, 'docs', 'homey-kalender-framover.png') });
    await page.evaluate(() => { history.replaceState(null, '', location.pathname + location.search); window.dispatchEvent(new Event('location-changed')); }); await page.waitForTimeout(600);
  }
  { const v = await page.evaluate(() => { const a = window.MSH.vanAuto(window.__H, {}); return { zones: a.zones, ctrl: a.os_controller }; });
    ok(v.zones.filter((z) => /_station_status$/.test(z)).length === 2 && !v.zones.some((z) => /opensprinkler/.test(z)) && /_controller_enabled$/.test(v.ctrl || ''), 'Vanning: sonene fra OpenSprinkler-appen, kontrolleren som kontroller', v); }
  // Fiks 70.62: Klima på Homey – innstillingene, sonenes W/temperatur, siste 12 timer, forventet effekt, sparing, tilstedeværelse
  {
    const kcard = (fn, arg) => page.evaluate(([src, arg]) => { let c = null; const w = (r) => r.querySelectorAll('*').forEach((e) => { if (e.localName === 'msh-klima-card') c = e; if (e.shadowRoot) w(e.shadowRoot); }); w(document); return c ? (new Function('c', 'arg', src))(c, arg) : null; }, [fn, arg]);
    const ktxt = () => kcard('return c.shadowRoot.textContent.replace(/\\s+/g, " ")');
    await page.evaluate(() => { location.hash = '#klima'; }); await page.waitForTimeout(1500);
    const S = await page.evaluate(() => window.__H.states);
    const la = S['sensor.ki_laster'].attributes.laster;
    ok(la[0].entiteter.includes('climate.varmekabel') && la[0].entiteter.includes('sensor.kaffetrakter_power') && la[1].entiteter.some((e) => e.startsWith('climate.')), 'sonene har entitetene sine (termostat, effektmåler)', la.map((l) => l.entiteter));
    ok(S['sensor.ki_uregulert_effekt'].state === '1200' && S['sensor.ki_styrt_effekt'].state === '640' && S['sensor.ki_prognose'].attributes.om_15_min_kw === 2.54 && S['sensor.ki_prognose'].attributes.om_60_min_kw === 2.8, 'uregulert/styrt effekt (W) og forventet effekt', S['sensor.ki_prognose'] && S['sensor.ki_prognose'].attributes);
    ok(S['sensor.ki_sparing'].attributes.total_kr_maned === 84.5 && S['sensor.ki_besparelse'].attributes.trinn_diff_kr === 165 && S['sensor.ki_prognoselaering'].state === 'aktiv', 'sparing, neste trinn og prognoselæring');
    ok(S['sensor.ki_tilstedevaerelse'].state === 'hjemme' && S['sensor.ki_energi_status'].attributes.gardiner === false, 'tilstedeværelse fra husmotoren, gardiner av');
    const hk = S['sensor.ki_hanklevarmer'].attributes;
    ok(hk.effekt_nominell_w === 100 && hk.spart_kr_ar === Math.round(0.1 * 19 * 365 * 1.9) && hk.spart_kr_maned > 0, 'håndklevarmer: spart mot hele døgnet, priset med totalprisen', hk);
    for (let i = 0; i < 40 && !(await page.evaluate(() => window.__H.states['sensor.ki_nettleie'])); i++) await page.waitForTimeout(250);
    const t12 = await page.evaluate(() => (window.__H.states['sensor.ki_nettleie'] || { attributes: {} }).attributes.timer_siste_12);
    ok(Array.isArray(t12) && t12.length >= 6 && t12.every((x) => x.kvalitet === 'malt' && x.kwh >= 0), 'siste 12 timer: kWh per time fra strømmålerens Insights', t12 && t12.length);
    const OUT = {};
    for (const tab of ['oversikt', 'soner', 'energi', 'vann', 'avansert']) { await kcard('c._selectTab ? c._selectTab(arg) : c.selectTab(arg)', tab); await page.waitForTimeout(900); OUT[tab] = await ktxt(); if (process.env.KLIMA_SHOTS) await page.screenshot({ path: join(root, 'docs', 'homey-klima-' + tab + '.png'), fullPage: false }); }
    ok(!/finnes ikke/.test(Object.values(OUT).join(' ')), 'Klima: ingen «finnes ikke»-rader', (Object.values(OUT).join(' ').match(/.{0,60}finnes ikke.{0,40}/) || [])[0]);
    ok(/Absolutt timegrense|timegrense/i.test(OUT.avansert + OUT.oversikt + OUT.energi), 'Klima: grensene (innstillingene) vises', OUT.avansert.slice(0, 300));
    ok(/84|85/.test(OUT.energi) && /165/.test(OUT.energi) && !/unngåtte topper/.test(OUT.energi), 'Energi: sparing og neste trinn, ingen tomme tellere', (OUT.energi.match(/.{0,80}Månedens.{0,200}/) || [])[0]);
    ok(/2,5/.test(OUT.oversikt) && /2,8/.test(OUT.oversikt), 'Oversikt: forventet effekt', (OUT.oversikt.match(/.{0,40}Forventet effekt.{0,160}/) || [])[0]);
    await kcard('c._selectTab ? c._selectTab(arg) : c.selectTab(arg)', 'soner'); await page.waitForTimeout(500);
    await kcard('const b = c.shadowRoot.querySelector(\'[data-act="k-zone"][data-key="bad"]\'); if (b) b.click(); return !!b'); await page.waitForTimeout(900);
    const zt = await ktxt();
    ok(/\d,\d°\s*rom/.test(zt) && /24,0°\s*settpunkt/.test(zt) && /\d\s*W nå/.test(zt), 'Soner → Bad: W nå, rom og settpunkt', (zt.match(/.{0,30}W nå.{0,80}/) || [])[0]);
    if (process.env.KLIMA_SHOTS) { await page.screenshot({ path: join(root, 'docs', 'homey-klima-sone.png') }); console.log(JSON.stringify(OUT, null, 1).slice(0, 6000)); }
    await page.evaluate(() => { history.replaceState(null, '', location.pathname + location.search); window.dispatchEvent(new Event('location-changed')); }); await page.waitForTimeout(600);
  }
  // Fiks 70.61: «Vann og sprinkler» – Forbruk-fanen viser hvor vannet gikk (fra Homey-tillegg)
  {
    const deep = () => page.evaluate(() => { let t = ''; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); t += ' ' + (r.textContent || ''); }; walk(document); return t; });
    const vtab = (v) => page.evaluate((v) => { let hit = null; const walk = (r) => { if (hit) return; const x = r.querySelector('msh-vanning-card'); if (x && x.shadowRoot) hit = x.shadowRoot.querySelector(`[data-act="tab"][data-t="${v}"]`); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); if (hit) { hit.click(); return true; } return false; }, v);
    await page.evaluate(() => { location.hash = '#vanning'; }); await page.waitForTimeout(1500);
    const t1 = await deep();
    ok(/Vann og sprinkler/.test(t1), 'popupen heter «Vann og sprinkler»');
    ok(await vtab('forbruk'), 'Vann og sprinkler → Forbruk-fanen finnes'); await page.waitForTimeout(1200);
    const t2 = await deep();
    ok(/307/.test(t2) && /350/.test(t2) && /Dusj/.test(t2) && /142/.test(t2) && /Vaskemaskin/.test(t2) && /412[,.]4 m³/.test(t2), 'Forbruk: dagens liter mot målet, fordelingen og vannmåleren', [/307/, /350/, /Dusj/, /142/, /Vaskemaskin/, /412[,.]4 m³/].map((r) => r.test(t2)).join());
    await page.screenshot({ path: join(root, 'docs', 'homey-vann.png') });
    await page.evaluate(() => { history.replaceState(null, '', location.pathname + location.search); window.dispatchEvent(new Event('location-changed')); }); await page.waitForTimeout(600);
  }
  // Demo uten Homey (samme runtime, testdataene) virker fortsatt
  const p2 = await browser.newPage({ viewport: { width: 390, height: 844 }, locale: 'nb-NO' });
  const e2 = []; p2.on('pageerror', (e) => e2.push(String(e.message || e)));
  await p2.goto(`http://localhost:${port}/demo/ki/runtime.html`);
  await p2.waitForFunction(() => window.__H && !window.__H.homey && document.querySelector('msh-hjem-card'), null, { timeout: 30000 });
  ok(!e2.length, '«Prøv demo» (uten Homey) starter uten feil', e2.slice(0, 3));
  await p2.close();
  await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(600);
  // Personarket skriver til Homey. Ved retur til appen hentes også eksterne endringer.
  {
    const header = page.locator('msh-hjem-header-card').first();
    await header.evaluate((el) => { el._quick('person.kari'); });
    await page.locator('[data-a="seg"][data-seg="zone"][data-i="0"]').click({ timeout: 5000 });
    const check = (home) => page.waitForFunction((want) => window.MSH.hjemPersonInfo(window.__H, 'person.kari', {}).home === want, home, { timeout: 5000 }).then(() => true, () => false);
    ok(await check(true) && users.u2.present === true, 'Personarket endrer Kari til Hjemme i Homey og i headeren');
    await page.keyboard.press('Escape');
    users.u2.present = false;
    await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
    ok(await check(false), 'Endring til Borte i Homey vises når appen blir aktiv igjen');
    await page.waitForTimeout(500);
  }
  await page.screenshot({ path: join(root, 'docs', 'homey-app.png') });
  await page.evaluate(() => { location.hash = '#stue'; });
  await page.waitForTimeout(1800);
  const rom = await page.evaluate(() => { const deep = (n) => { let t = ''; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); t += ' ' + (r.textContent || ''); }; walk(n); return t; }; const c = deep(document); return { taklampe: /Taklampe/.test(c), leselampe: /Leselampe/.test(c), gardin: /Gardin/.test(c) }; });
  ok(rom.taklampe && rom.leselampe, 'rom-popupen (#stue) viser lysene fra Homey', rom);
  ok(!errors.length, 'ingen JS-feil etter at rom-popupen er åpnet', errors.slice(0, 5));
  await page.screenshot({ path: join(root, 'docs', 'homey-stue.png') });
  // Fiks 69: 3D-printer-popupen med to printere fra Homey (Bambu Lab + Creality K2)
  {
    const dt = () => page.evaluate(() => { let t = ''; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); t += ' ' + (r.textContent || ''); }; walk(document); return t; });
    await page.evaluate(() => { location.hash = '#3d-printer'; });
    await page.waitForTimeout(1500);
    const t1 = await dt();
    ok(/Bambu Lab P1S/.test(t1) && /Creality K2/.test(t1) && /benchy\.3mf/.test(t1) && /Lag 120 av 240/.test(t1), '3D-printer: begge printerne i linja øverst, Bambu skriver ut (fil, lag)');
    await page.screenshot({ path: join(root, 'docs', 'homey-3d-printer.png') });
    const hit = await page.evaluate(() => { let b = null; const walk = (r) => { r.querySelectorAll('[data-act="prn"]').forEach((x) => { if (/Creality/.test(x.textContent)) b = x; }); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); if (b) b.click(); return !!b; });
    await page.waitForTimeout(800);
    const t2 = await dt();
    ok(hit && /Klar til utskrift/.test(t2), '3D-printer: bytt til Creality K2 (klar)');
    await page.evaluate(() => { location.hash = ''; });
    await page.waitForTimeout(500);
  }
  // Fiks 70.36 · Alarm og Kamera som hos brukeren (UniFi Protect-kameraer + NVR-alarm + Hjemmealarm-appen)
  {
    const dt = () => page.evaluate(() => { let t = ''; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); t += ' ' + (r.innerText || r.textContent || ''); }; walk(document.body); return t; });
    ok(info.pops.includes('#kamera') && info.pops.includes('#sikkerhet'), 'Kamera- og Sikkerhet-popupene genereres fra UniFi Protect og alarmene', info.pops);
    const r = await page.evaluate(() => {
      const H = window.__H, M = window.MSH;
      const prev = H.states['alarm_control_panel.hjemmealarm']; delete H.states['alarm_control_panel.hjemmealarm'];
      const H2 = { ...H, states: { ...H.states, 'alarm_control_panel.alarm': { ...H.states['alarm_control_panel.alarm'], state: 'unavailable' } } };
      const upp = M.autoAlarm(H2); H.states['alarm_control_panel.hjemmealarm'] = prev;
      return { auto: M.autoAlarm(H), upp, more: M.navNorm({}).more, moreSaved: M.navNorm({ bar: ['media'], more: ['gjoremal'] }).more, stale: M.cameras(H, { cameras: [{ plain: 'camera.gammel_ha_high_resolution_channel' }] }), cams: M.cameras(H, {}) };
    });
    ok(r.auto === 'alarm_control_panel.hjemmealarm', 'alarm: Hjemmealarm-appen velges før NVR-alarmen og «Alarm»', r.auto);
    ok(r.upp === 'alarm_control_panel.nvr_alarm_manager_10_69_1_169', 'alarm: uten Hjemmealarm velges et panel som svarer, ikke et utilgjengelig', r.upp);
    ok(r.more.includes('sikkerhet') && r.more.includes('kamera') && r.moreSaved.includes('sikkerhet') && r.moreSaved.includes('kamera'), '«Mer» har Sikkerhet og Kamera når popupene finnes (også med lagret navbar)', r);
    ok(r.cams.length === 2 && r.stale.length === 2, 'kamera: lagret liste med kameraer som ikke finnes her → autokonfig (ikke «Fant ingen kameraer»)', r);
    await page.evaluate(() => { location.hash = '#kamera'; }); await page.waitForTimeout(1500);
    const fullCamera = page.locator('.fx.one');
    ok(await fullCamera.count() === 1 && await fullCamera.locator('.fxe').isVisible(), 'Kamera åpnes direkte i fullskjerm med hendelser');
    if (await fullCamera.count() === 1) {
      await fullCamera.locator('[data-x="compact"]').click();
      await page.waitForTimeout(500);
      ok(!await fullCamera.count() && await page.evaluate(() => location.hash === '#kamera'), 'Avslutt fullskjerm beholder kamera-popupen og innstillingene');
    }
    const kt = await dt();
    ok(/Veranda G6 Bullet/.test(kt) && /Ringeklokke G6 Entry/.test(kt) && !/Fant ingen kameraer/.test(kt), 'Kamera-popupen viser UniFi-kameraene', kt.slice(0, 200));
    // Fiks 70.57: Apple TV fra Apple-appen dukker opp i Media (TV-fanen) uten oppsett
    const atv = await page.evaluate(() => { const P = window.MSH.mediaPlayers(window.__H, {}); return { tv: P.tv.map((p) => p.id), mus: P.musikk.map((p) => p.id) }; });
    ok(atv.tv[0] === 'media_player.stue_apple_tv', 'Media: Apple TV (com.basmilius.apple) er første TV', atv);
    await page.evaluate(() => { location.hash = '#media'; }); await page.waitForTimeout(1500);
    const mt = await dt();
    ok(/Stue Apple TV/.test(mt), 'Media-popupen viser Apple TV-en', mt.slice(0, 300));
    await page.evaluate(() => { location.hash = '#sikkerhet'; }); await page.waitForTimeout(1500);
    ok(/Alt er lukket og låst|Av/.test(await dt()), 'Sikkerhet-popupen viser alarmen');
    await page.evaluate(() => { location.hash = ''; }); await page.waitForTimeout(500);
  }
  // Fiks 70.37 · Nattmodus/Privatmodus fra Homey-tillegg, Kamera-flisa → #kamera, prosa-været, ark låser siden bak
  {
    await page.waitForFunction(() => window.__H.states['switch.privatmodus'] && window.__H.states['switch.nattmodus'], null, { timeout: 8000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const H = window.__H, M = window.MSH;
      const E = M.innstEntities(H, { natt: 'input_boolean.nattmodus_fra_ha', privat: 'input_boolean.privat_fra_ha' });
      const P = M.hjemProseEnts(H, { overrides: { weather: 'weather.forecast_hjem' } });
      M.sheetCount(1); const lock = document.documentElement.style.overflow; M.sheetCount(-1);
      return { natt: H.states['switch.nattmodus'] && H.states['switch.nattmodus'].state, vek: H.states['sensor.nattmodus_vekking_neste'] && H.states['sensor.nattmodus_vekking_neste'].state, priv: H.states['switch.privatmodus'] && H.states['switch.privatmodus'].state, ib: !!H.states['input_boolean.privatmodus'], E, w: P.weather, lock, after: document.documentElement.style.overflow };
    });
    ok(r.natt === 'off' && r.vek === '06:30' && r.priv === 'off' && !r.ib, 'Homey-tillegg /status → switch.nattmodus, neste vekking og switch.privatmodus (ikke lokal input_boolean)', r);
    ok(r.E.natt === 'switch.nattmodus' && r.E.privat === 'switch.privatmodus', 'Innstillinger-toppkortet: lagrede HA-entiteter som ikke finnes → Homey-tillegg', r.E);
    ok(r.w === 'weather.home', 'prosa: lagret HA-værentitet som ikke finnes → weather.home (yr.no)', r.w);
    ok(r.lock === 'hidden' && r.after === '', 'åpent ark låser scrollen på siden bak, lukket gir den tilbake', r);
    puts.length = 0;
    await page.evaluate(() => window.__H.callService('switch', 'turn_on', { entity_id: 'switch.privatmodus' }));
    await page.evaluate(() => window.__H.callService('switch', 'toggle', { entity_id: 'switch.nattmodus' }));
    await page.waitForTimeout(300);
    ok(puts.some((x) => x.p === 'app/no.kristo.nattmodus/privat' && /"on":true/.test(x.body)) && puts.some((x) => x.p === 'app/no.kristo.nattmodus/night' && /"on":true/.test(x.body)), 'Privatmodus/Nattmodus → Homey-tillegg POST /privat og /night', puts);
    await page.evaluate(() => { location.hash = ''; window.MSH.navigate('/dashboard-kamera'); }); await page.waitForTimeout(400);
    const camera = page.locator('.fx.one');
    ok(await page.evaluate(() => location.hash) === '#kamera' && await camera.count() === 1, 'Kamera-flisa åpner fullskjerm på nytt');
    if (await camera.count() === 1) {
      await camera.locator('[data-x="close"]').click();
      await page.waitForTimeout(500);
      ok(await page.evaluate(() => !location.hash) && !await camera.count(), 'Ett trykk på lukk tar brukeren tilbake til dashbordet');
    }
    await page.evaluate(() => { location.hash = ''; }); await page.waitForTimeout(500);
  }
  // Fiks 70.37 · romscener (Moods), støvsuger-rom, Utelys-prognose, Detaljer uten HA-felt, høyttaler uten naboens sensorer
  {
    await page.waitForFunction(() => { const v = Object.values(window.__H.states).find((s) => s.entity_id.startsWith('vacuum.')); return v && v.attributes.rooms; }, null, { timeout: 8000 }).catch(() => {});
    const r = await page.evaluate(() => {
      const H = window.__H, S = H.states, sc = Object.keys(S).filter((id) => id.startsWith('scene.') && S[id].attributes.homey_mood);
      const v = Object.values(S).find((s) => s.entity_id.startsWith('vacuum.'));
      const on = S['sensor.ki_utelys_neste_paa'], off = S['sensor.ki_utelys_neste_av'];
      return { sc: sc.map((id) => [id, (H.entities[id] || {}).area_id, S[id].attributes.icon]), vac: v && v.entity_id, rooms: v && v.attributes.rooms, on: on && on.state, off: off && off.state };
    });
    ok(r.sc.length === 2 && r.sc.every(([, a]) => a === 'stue') && r.sc.some(([, , i]) => i === 'mdi:television'), 'Homey Moods → scene.* i rommet (romscener med ikon etter navn)', r.sc);
    ok(Array.isArray(r.rooms) && r.rooms.length === 3 && r.rooms[0].name === 'Trappegang' && r.rooms[1].name === 'Cybele soverom', 'støvsugeren får rommene fra appens rengjør rom-kort (stor forbokstav)', r.rooms);
    ok(r.on && !isNaN(Date.parse(r.on)) && r.off && !isNaN(Date.parse(r.off)), 'Utelys: neste tenning/slukking fra appens prognose (GET /status)', r);
    // Fiks 70.66: tømmedager legges inn i appen og lagres i Homey-tillegg
    puts.length = 0;
    const sd = await page.evaluate(async () => {
      const K = window.kiHomeySoppel; if (!K) return null;
      const ov = window.MSH.soppelDager(); const txt = ov && ov.root ? ov.root.textContent : '';
      await K.lagre([{ navn: 'Restavfall', dato: '2026-12-21', hver: 7 }]);
      if (ov) ov.close();
      return { har: K.har(), liste: K.liste(), tittel: /Tilpass søppeltømming|Customize bin collection/.test(txt), felt: !!(ov && ov.root.querySelector('#sdt')) };
    });
    await page.waitForTimeout(200);
    ok(sd && sd.har && Array.isArray(sd.liste) && sd.tittel && sd.felt, 'Søppel: arket for tømmedager åpnes (navn, hentedag, intervall)', sd);
    ok(puts.some((x) => /no\.kristo\.nattmodus\/config/.test(x.p) && JSON.stringify(x.b || x.body || '').includes('Restavfall')), 'Søppel: tømmedagene lagres i Homey-tillegg (POST /config { soppel })', puts.map((x) => x.p));
    // Fiks 70.68: status-LED på UniFi-kameraene + fullskjermvisningen
    puts.length = 0;
    const fs = await page.evaluate(async () => {
      const H = window.__H, led = Object.keys(H.states).filter((e) => /^switch\..*_status_light$/.test(e));
      if (led[0]) await H.callService('switch', 'turn_off', { entity_id: led[0] });
      await new Promise((r) => setTimeout(r, 300));
      const el = document.createElement('msh-kamera-card'); el.setConfig({ card_id: 'fs-test' }); el.hass = window.__H; document.body.appendChild(el);
      await new Promise((r) => setTimeout(r, 400));
      const cam = Object.keys(window.__H.states).find((e) => e.startsWith('camera.'));
      const ov = el._full(cam); await new Promise((r) => setTimeout(r, 300));
      const q = (x) => ov.root.querySelector(x), qa = (x) => [...ov.root.querySelectorAll(x)];
      const r1 = { big: !!q('.fxv.big'), acts: qa('.fxk button').map((b) => b.dataset.k), grid: qa('.fxg button').length, ev: !!q('.fxe'), chips: qa('.fxc button').length, w: Math.round(q('.fx').getBoundingClientRect().width), vw: innerWidth };
      q('.fxg button[data-v="g2"]').click(); await new Promise((r) => setTimeout(r, 200));
      const r2 = { tiles: qa('.fxv').length, cls: q('.fxs').className };
      q('.fxv').click(); await new Promise((r) => setTimeout(r, 200));
      const r3 = !!q('.fxv.big');
      await new Promise((r) => setTimeout(r, 900));
      const pe = qa('.fxer.pe'), r4 = { n: pe.length, t: pe.map((b) => b.querySelector('.fxel').textContent.trim()), th: qa('.fxth img').length, pid: window.__H.states[cam].attributes.protect_id || null };
      if (pe[0]) pe[0].click(); await new Promise((r) => setTimeout(r, 600));
      const r5 = { vid: !!q('video.fxvid') || !!q('.fxv.big .fxp'), live: !!q('[data-x="live"]') };
      if (q('[data-x="live"]')) q('[data-x="live"]').click(); await new Promise((r) => setTimeout(r, 200));
      const r6 = !q('[data-x="live"]') && !!q('.fxv.big');
      q('[data-x="close"]').click(); el.remove();
      return { led, ledState: led[0] && window.__H.states[led[0]].state, r1, r2, r3, r4, r5, r6 };
    });
    ok(fs.led.length >= 2 && fs.ledState === 'off' && puts.some((x) => /ufv_set_device_(camera|doorbell)_status_led/.test(x.p)), 'Kamera: status-LED som bryter (handlingskortet «Set camera status LED»)', { led: fs.led, st: fs.ledState, p: puts.map((x) => x.p) });
    ok(fs.r1.big && fs.r1.grid === 4 && fs.r1.ev && fs.r1.acts.includes('snap') && fs.r1.acts.includes('privacy') && fs.r1.acts.includes('led') && fs.r1.chips >= 2 && fs.r1.w >= fs.r1.vw - 2, 'Kamera fullskjerm: bilde, handlinger (bilde, privat, LED), kameravelger, hendelser – hele flaten', fs.r1);
    ok(fs.r2.tiles >= 2 && /g2/.test(fs.r2.cls) && fs.r3, 'Kamera fullskjerm: rutenett med alle kameraene, trykk åpner kameraet', fs);
    ok(fs.r4.n === 4 && fs.r4.t[0].includes('Ada & Bo, <Kim>') && fs.r4.t[1].includes('Ukjent ansikt') && /Person/.test(fs.r4.t[2]) && fs.r4.th === 4, 'UniFi Protect: hendelser med type og miniatyrbilde fra Homey-tillegg', fs.r4);
    ok(fs.r5.vid && fs.r5.live && fs.r6, 'UniFi Protect: trykk på en hendelse spiller klippet, «Direkte» går tilbake', { r5: fs.r5, r6: fs.r6 });
    puts.length = 0;
    await page.evaluate((vac) => window.__H.callService('vacuum', 'send_command', { entity_id: vac, command: 'app_segment_clean', params: ['17', '18'] }), r.vac);
    await page.evaluate((id) => window.__H.callService('scene', 'turn_on', { entity_id: id }), r.sc[0][0]);
    await page.waitForTimeout(300);
    const runs = puts.filter((x) => /clean_room\/run/.test(x.p));
    ok(runs.length === 2 && /cybele soverom/.test(runs[0].body) && /"device":\{"id"/.test(runs[0].body), 'rom-rengjøring kjører appens kort én gang per rom', runs);
    ok(puts.some((x) => /^manager\/moods\/mood\/m[12]\/set$/.test(x.p)), 'romscene → POST manager/moods/mood/<id>/set', puts.map((x) => x.p));
    await page.waitForFunction(() => window.__H.states['sensor.ki_hanklevarmer'] && window.__H.states['sensor.ki_vvb_billige_timer'], null, { timeout: 8000 }).catch(() => {});
    const kb = await page.evaluate(() => {
      const S = window.__H.states, g = (id) => S[id] || {};
      return { hk: g('sensor.ki_hanklevarmer').state, hkb: (g('sensor.ki_hanklevarmer').attributes || {}).bryter, vs: g('input_datetime.ki_vvb_vindu_start').state, mt: g('input_datetime.ki_hanklevarmer_morgen_start').state,
        styr: g('input_boolean.ki_styr_hanklevarmer').state, bt: (g('sensor.ki_vvb_billige_timer').attributes || {}).doegn, frist: (g('sensor.ki_bereder').attributes || {}).neste_frist,
        res: (g('sensor.ki_energi_status').attributes || {}).vvb_reservert_kw, ig: (g('sensor.ki_energi_status').attributes || {}).igjen_kwh, pr: (g('sensor.ki_energi_strompris').attributes || {}).today, sop: g('sensor.neste_tomming').state };
    });
    ok(kb.hk === 'pa' && /^switch\./.test(kb.hkb || '') && kb.mt === '06:00:00' && kb.styr === 'on', 'Håndklevarmer fra KI Energi: sensor.ki_hanklevarmer + tider + KI styrer', kb);
    ok(kb.vs === '22:00:00' && Array.isArray(kb.bt) && kb.bt.length === 24 && kb.bt[2].valgt && kb.frist, 'Bereder: vindu, billige timer (døgn) og neste frist', { vs: kb.vs, frist: kb.frist });
    ok(kb.res === 0.8 && kb.ig === 2.345, 'Klima: reservert_kw og budsjett.igjen fra /motor', kb);
    ok(Array.isArray(kb.pr) && kb.pr.length === 24 && kb.pr[new Date().getHours()] != null, 'Strømpris: 24 timer på plass (time = indeks)', kb.pr);
    ok(kb.sop === '2,Mat-, plast- og restavfall', 'Søppeltømming fra Homey-tillegg → sensor.neste_tomming', kb.sop);
    // Fiks 70.56: prosa – søppeltømming er fjernet fra standardsetningene
    const pr = await page.evaluate(() => (window.MSH.prosaDefault(window.__H, {}) || []).map((r) => r.id + ':' + r.src + ':' + r.pre + (r.post || '')));
    ok(!pr.some((x) => /^p7:|:trash:/.test(x)), 'Prosa: søppeltømmingen er ikke med i standardsetningene (Fiks 70.56)', pr);
    // Fiks 70.40: to setninger blir aldri én tekstnode («på. Det blir»), så engelsk oversettes
    const ph = await page.evaluate(() => window.MSH.prosaHTML([{ pre: 'med', post: 'på.', hasChip: true }, { pre: 'Det blir', post: '.', hasChip: true }], () => '<b>x</b>'));
    ok(!/på\.\s*Det blir/.test(ph) && /<span>Det blir<\/span>/.test(ph) && /<span>på\.?<\/span>|<span>på<\/span>/.test(ph), 'Prosa: hver setnings tekst i egen <span> (oversettes hver for seg)', ph);
    // Fiks 70.38: Zaptec-laderen og ladekostnad fra Homey-tillegg → Tesla-popupens felt
    const zl = await page.evaluate(() => {
      const S = window.__H.states, g = (id) => (S[id] || {}).state;
      const a = window.MSH && window.MSH.teslaAuto ? window.MSH.teslaAuto(window.__H, {}) : {};
      return { sw: g('switch.zaptec_go_charging'), kw: g('sensor.zaptec_go_charge_power'), st: g('sensor.zaptec_go_charger_state'), lim: g('number.zaptec_go_current_limit'), mo: g('select.zaptec_go_charging_mode'),
        est: g('sensor.ki_tesla_ladepris_estimat'), sist: g('sensor.ki_tesla_forrige_lading_kostnad'), spart: g('sensor.ki_drivstoff_spart_denne_maneden'), ev: g('sensor.ki_drivstoff_kostnad_per_mil_elbil'),
        a: { cost: a.charge_cost, last: a.last_charge, sm: a.saved_month, cev: a.cost_ev, cd: a.cost_diesel, cp: a.charge_price, pow: a.charge_power, chg: a.charger } };
    });
    ok(zl.sw === 'on' && zl.kw === '7.4' && zl.st === 'charging' && zl.lim === '16' && zl.mo && zl.mo !== 'unknown', 'Zaptec → switch/sensor/number/select zaptec_go_*', zl);
    ok(zl.est === '30' && zl.sist === '36.5' && zl.spart === '1050' && zl.ev === '2.1', 'Lading fra Homey-tillegg → ladepris_estimat, forrige_lading_kostnad, sparing', zl);
    ok(zl.a.cost === 'sensor.ki_tesla_ladepris_estimat' && zl.a.last === 'sensor.ki_tesla_forrige_lading_kostnad' && zl.a.sm === 'sensor.ki_drivstoff_spart_denne_maneden' && zl.a.cev === 'sensor.ki_drivstoff_kostnad_per_mil_elbil' && zl.a.cd === 'sensor.ki_drivstoff_kostnad_per_mil_diesel' && zl.a.cp === 'sensor.ki_drivstoff_ladepris', 'Tesla-popupen finner ladepris og sparing', zl.a);
    const zsw = await page.evaluate(async () => { const r = []; const of = window.fetch; window.__puts = window.__puts || []; await window.__H.callService('switch', 'turn_off', { entity_id: 'switch.zaptec_go_charging' }).catch((e) => r.push(String(e))); return r; });
    ok(!zsw.length, 'Zaptec: stopp lading via evcharger_charging', zsw);
    // Fiks 70.42 · Elbil mot dieselbil
    const cmpS = await page.evaluate(() => { const s = window.__H.states['sensor.ki_drivstoff_sammenligning']; const a = window.MSH.teslaAuto ? window.MSH.teslaAuto(window.__H, {}) : {}; return s ? { st: s.state, bil: s.attributes.bil, r: s.attributes.rekkevidde, f: a.compare, dn: (window.__H.states['sensor.ki_drivstoff_kostnad_per_mil_diesel'] || { attributes: {} }).attributes.friendly_name } : null; });
    ok(cmpS && cmpS.st === '15.51' && cmpS.bil === 'Audi A6 2.0 TDI (2011)' && cmpS.r.diesel_mil === 102 && cmpS.f === 'sensor.ki_drivstoff_sammenligning' && cmpS.dn === 'Audi A6 2.0 TDI (2011)', 'Elbil mot dieselbil: sensor.ki_drivstoff_sammenligning + Tesla-feltet compare', cmpS);
    {
      const tt = await page.evaluate(async () => {
        const el = document.createElement('msh-tesla-card'); el.setConfig({ type: 'custom:msh-tesla-card' }); el.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#282828;overflow:auto';
        document.body.appendChild(el); el.hass = window.__H; await new Promise((r) => setTimeout(r, 600));
        const b = el.shadowRoot && el.shadowRoot.querySelector('[data-act="tab"][data-v="sparing"]'); if (b) b.click(); await new Promise((r) => setTimeout(r, 900));
        const c = el.shadowRoot && el.shadowRoot.querySelector('.cmp'); if (c) c.scrollIntoView(); window.__teslaEl = el;
        return { hit: !!b, t: c ? c.textContent.replace(/\s+/g, ' ') : '' };
      });
      ok(tt.hit && /Elbil mot Audi A6/.test(tt.t) && /Rekkevidde/.test(tt.t) && /102 mil/.test(tt.t) && /Per mil hurtiglader/.test(tt.t) && /SSB/.test(tt.t), 'Tesla → Sparing viser «Elbil mot Audi A6» (rekkevidde, full, per mil, SSB)', tt);
      await page.waitForTimeout(800);
      await page.screenshot({ path: join(root, 'docs', 'homey-tesla-diesel.png') });
      await page.evaluate(() => { window.__teslaEl && window.__teslaEl.remove(); });
    }
    const det = await page.evaluate(async () => {
      const lock = Object.keys(window.__H.states).find((id) => id.startsWith('light.'));
      const mi = window.__kiMore; if (!mi) return '';
      const d = document.createElement('div'); d.innerHTML = mi.detTab(window.__H.states[lock]); return d.textContent;
    });
    ok(!/Kopier entitets-ID|Integrasjon|light\./.test(det) && /App/.test(det), 'Detaljer på Homey: app og type, ingen entitets-ID/integrasjon', det.slice(0, 200));
  }
  // Homey-apper: Innstillinger → lista → Smart utelys → appens egen innstillingsside (sandkasse + Homey-bro)
  await page.evaluate(() => { location.hash = ''; });
  await page.waitForTimeout(500);
  const deepTxt = () => page.evaluate(() => { let t = ''; const walk = (r) => { r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); t += ' ' + (r.textContent || ''); }; walk(document); return t; });
  const deepClick = (sel) => page.evaluate((sel) => { let hit = null; const walk = (r) => { if (hit) return; const x = r.querySelector(sel); if (x) { hit = x; return; } r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); if (hit) hit.click(); return !!hit; }, sel);
  await page.evaluate(() => window.MSH.ha.open());
  await page.waitForTimeout(1000);
  const ht = await deepTxt();
  ok(/Tilpass dashbordet/.test(ht) && /Homeyer/.test(ht) && /Legg til Homey/.test(ht) && /Homey-apper/.test(ht), 'Innstillinger i Homey-appen: Tilpass, Homeyer og Homey-apper');
  ok(/Logg inn med Homey-kontoen/.test(ht) && await page.evaluate(() => { let n = 0; const walk = (r) => { n += r.querySelectorAll('[data-a="homey-cloud"]').length; r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); return n; }) === 1, 'Innstillinger → Homeyer: «Logg inn med Homey-kontoen» (henter alle Homeyene)');
  ok(await page.evaluate(() => typeof window.kiHomeySteder.fraKonto === 'function' && !window.kiHomeySteder.konto()), 'kiHomeySteder.fraKonto finnes (Bytt sted → «Hent fra Homey-kontoen»)');
  ok(await deepClick('[data-a="go"][data-v="homey-apps"]'), 'Innstillinger → Homey-apper');
  await page.waitForTimeout(1200);
  const lt = await deepTxt();
  ok(/Homey-apper/.test(lt) && /Mine apper/.test(lt) && /Smart utelys/.test(lt) && /ESPHome Relévifte/.test(lt) && /Philips Hue/.test(lt) && /Krasjet/.test(lt), 'Innstillinger i Homey-appen → Homey-apper (mine apper øverst, status)');
  await page.screenshot({ path: join(root, 'docs', 'homey-apper.png') });
  ok(!/Legg til API-nøkkel/.test(lt), 'innlogget med API-nøkkel: ingen nøkkel-rad');
  // Homey-konto uten nøkkel (bare homey.app.readonly): rad «Legg til API-nøkkel» → ark → kiHomeySteder.nokkel(verdi)
  await page.evaluate(() => { const S = window.kiHomeySteder; window.__kk = null; S.__h = S.harNokkel; S.__n = S.nokkel; S.harNokkel = () => false; S.nokkel = async (k) => { window.__kk = k; }; });
  await deepClick('[data-a="refresh"]'); await page.waitForTimeout(900);
  ok(/Legg til API-nøkkel/.test(await deepTxt()), 'Homey-konto: Homey-apper viser «Legg til API-nøkkel»');
  ok(await deepClick('[data-a="hkey"]'), 'trykk på nøkkel-raden');
  await page.waitForTimeout(500);
  await page.evaluate(() => { let el = null; const walk = (r) => { if (el) return; el = r.querySelector('input[data-f="hk"]'); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot && !el) walk(e.shadowRoot); }); }; walk(document); el.value = ' ny-nokkel '; });
  await deepClick('[data-a="hksave"]'); await page.waitForTimeout(300);
  ok(await page.evaluate(() => window.__kk) === ' ny-nokkel ', 'arket sender nøkkelen til kiHomeySteder.nokkel');
  await page.evaluate(() => { const S = window.kiHomeySteder; S.harNokkel = S.__h; S.nokkel = S.__n; });
  await deepClick('[data-a="__psx"]'); await deepClick('[data-a="refresh"]'); await page.waitForTimeout(900);
  ok(await deepClick('[data-a="app"][data-v="no.kristo.esphomefan"]'), 'åpne en app uten egen side');
  await page.waitForTimeout(900);
  const et = await deepTxt();
  ok(/Lagrede verdier/.test(et) && /192\.168\.1\.40/.test(await page.evaluate(() => { let v = ''; const walk = (r) => { r.querySelectorAll('input,textarea').forEach((i) => { v += ' ' + i.value; }); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot) walk(e.shadowRoot); }); }; walk(document); return v; })), 'generell editor viser appens verdier (tekst/tall/av-på)');
  puts.length = 0;
  await page.evaluate(() => { let el = null; const walk = (r) => { if (el) return; el = r.querySelector('input[data-f="set:port"]'); r.querySelectorAll('*').forEach((e) => { if (e.shadowRoot && !el) walk(e.shadowRoot); }); }; walk(document); el.value = '6055'; el.dispatchEvent(new Event('change', { bubbles: true, composed: true })); });
  await page.waitForTimeout(500);
  ok(puts.some((x) => x.m === 'PUT' && x.p === 'manager/apps/app/no.kristo.esphomefan/setting/port' && JSON.parse(x.body).value === 6055), 'endret verdi lagres i Homey (PUT setting)', puts);
  await deepClick('[data-a="back"]'); await page.waitForTimeout(600);
  ok(await deepClick('[data-a="app"][data-v="no.kristo.utelys"]'), 'åpne Smart utelys');
  await page.waitForTimeout(900);
  ok(await deepClick('[data-a="page"]'), '«Åpne innstillinger» finnes for appen med egen side');
  let fr = null;
  for (let i = 0; i < 40 && !fr; i++) { await page.waitForTimeout(150); fr = page.frames().find((f) => f !== page.mainFrame() && f.url() === 'about:srcdoc'); }
  ok(!!fr, 'appens egen innstillingsside lastes i en iframe');
  if (fr) {
    await fr.waitForFunction(() => window.Homey && document.body && document.body.textContent.length > 50, null, { timeout: 8000 }).catch(() => {});
    const fi = await fr.evaluate(() => ({ homey: typeof window.Homey.api, dark: document.documentElement.classList.contains('homey-dark-mode'), origin: (() => { try { return String(parent.document.title).length >= 0 && 'same'; } catch (e) { return 'sandboxed'; } })() }));
    ok(fi.homey === 'function' && fi.origin === 'sandboxed', 'siden kjører i sandkasse (når ikke dashbordet/API-nøkkelen) med Homey-broen', fi);
    const cfg = await fr.evaluate(() => new Promise((res) => window.Homey.get('config', (e, v) => res(e ? 'ERR ' + e.message : v))));
    ok(cfg && cfg.nightBreak && cfg.nightBreak.off === '23:30', 'Homey.get(«config») → appens innstilling fra Homey', cfg);
    const st = await fr.evaluate(() => new Promise((res) => window.Homey.api('GET', '/status', {}, (e, v) => res(e ? 'ERR ' + e.message : v))));
    ok(st && st.dark === true && Array.isArray(st.curve), 'Homey.api → appens eget Web API', st);
    puts.length = 0;
    await fr.evaluate(() => new Promise((res) => window.Homey.set('config', { enabled: false }, res)));
    await page.waitForTimeout(300);
    ok(puts.some((x) => x.m === 'PUT' && x.p === 'manager/apps/app/no.kristo.utelys/setting/config' && JSON.parse(x.body).value.enabled === false), 'Homey.set lagrer i Homey (PUT setting/config)', puts);
    await page.waitForTimeout(600);
    await page.screenshot({ path: join(root, 'docs', 'homey-app-innstillinger.png') });
  }
  // Fiks 70.34 · Feilsøking: rapport (bygg, alarm, kamera, apper, feil) og siden i Innstillinger
  const R = await page.evaluate(() => window.kiHomeyRapport && window.kiHomeyRapport());
  ok(R && R.bygg && R.bygg.versjon && R.alarm && R.kamera && Array.isArray(R.feil) && R.apper, 'feilsøkingsrapport: bygg, alarm, kamera, apper og feil', R && Object.keys(R));
  ok(R && Array.isArray(R.media) && R.media.some((x) => x.app === 'com.basmilius.apple' && x.entitet === 'media_player.stue_apple_tv') && Array.isArray(R['støvsuger']), 'rapporten viser mediaenhetene (Apple TV → media_player) og støvsugeren', R && R.media);
  ok(R && !JSON.stringify(R).includes('Bearer') && !/"token"/.test(JSON.stringify(R)), 'rapporten har ingen nøkler');
  await page.evaluate(() => window.MSH.ha.open()); await page.waitForTimeout(900);
  ok(await deepClick('[data-a="go"][data-v="homey-debug"]'), '«Feilsøking» i Innstillinger → Homey');
  await page.waitForTimeout(800);
  const dt = await deepTxt();
  ok(/Kopier rapport/.test(dt) && /Hjemmealarm/.test(dt) && /UniFi Protect installert/.test(dt) && /Versjon/.test(dt), 'Feilsøking-siden viser bygg, alarm og kamera', dt.slice(0, 200));
  await page.screenshot({ path: join(root, 'docs', 'homey-feilsoking.png') });
  ok(!errors.length, 'ingen JS-feil i Homey-apper', errors.slice(0, 5));
  await browser.close(); srv.close();
}

// Fiks 69.4 · «Hent fra Homey-kontoen» i dashbordet → index.html?cloud → innlogging (uten klient: Homey-klient-steget)
if (existsSync(join(root, 'app-homey', 'www', 'index.html'))) {
  const req2 = createRequire(import.meta.url);
  let pw2; try { pw2 = req2('playwright'); } catch (e) { pw2 = req2('/opt/node22/lib/node_modules/playwright'); }
  const www2 = join(root, 'app-homey', 'www');
  const srv2 = createServer(async (q, r) => { try { const f = join(www2, decodeURIComponent(new URL(q.url, 'http://x').pathname)); r.writeHead(200, { 'Content-Type': extname(f) === '.html' ? 'text/html' : 'text/javascript' }); r.end(await readFile(f)); } catch (e) { r.writeHead(404); r.end(); } });
  await new Promise((r) => srv2.listen(0, r));
  const b2 = await pw2.chromium.launch(), p2 = await b2.newPage({ locale: 'nb-NO' });
  await p2.goto(`http://localhost:${srv2.address().port}/index.html?cloud`);
  await p2.waitForSelector('#cid', { timeout: 8000 }).catch(() => {});
  ok(await p2.locator('#cid').count() === 1 && /Homey-klient/.test(await p2.textContent('body')), 'index.html?cloud uten klient → Homey-klient-steget (så innlogging og alle Homeyene)');
  await b2.close(); srv2.close();
}
console.log(`\n${n - fails}/${n} OK`);
process.exit(fails ? 1 : 0);

