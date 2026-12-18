// Testdata for KI MSH Homey (app-homey/): svar fra Homey Pro sitt lokale Web API, nøklet på stien under /api/.
// Brukes av test/homey-check.mjs, både for husmodellen (buildModel) og for appen ende til ende (page.route).
const ago = (min) => new Date(Date.now() - min * 60000).toISOString();
const cap = (value, extra) => ({ value, lastUpdated: ago(5), setable: true, getable: true, ...(extra || {}) });

export const ZONES = {
  z0: { id: 'z0', name: 'Hjem', parent: null, icon: 'home' },
  f1: { id: 'f1', name: '1. etasje', parent: 'z0', icon: 'firstFloor' },
  f2: { id: 'f2', name: '2. etasje', parent: 'z0', icon: 'secondFloor' },
  stue: { id: 'stue', name: 'Stue', parent: 'f1', icon: 'livingRoom' },
  kjokken: { id: 'kjokken', name: 'Kjøkken', parent: 'f1', icon: 'kitchen' },
  gang: { id: 'gang', name: 'Gang', parent: 'f1', icon: 'hallway' },
  sov: { id: 'sov', name: 'Soverom', parent: 'f2', icon: 'bedroomDouble' },
  bad: { id: 'bad', name: 'Bad', parent: 'f2', icon: 'bathroom' },
  hage: { id: 'hage', name: 'Hage', parent: 'z0', icon: 'garden' },
};

const dev = (id, name, zone, cls, caps, extra) => ({ id, name, zone, class: cls, driverId: 'homey:app:no.test:' + cls, available: true, ready: true, capabilities: Object.keys(caps), capabilitiesObj: caps, ...(extra || {}) });

export const DEVICES = {
  d1: dev('d1', 'Taklampe', 'stue', 'light', { onoff: cap(true), dim: cap(0.6), light_hue: cap(0.1), light_saturation: cap(0.5), light_temperature: cap(0.75), light_mode: cap('temperature') }),
  d2: dev('d2', 'Leselampe', 'stue', 'light', { onoff: cap(false), dim: cap(0.3) }),
  d3: dev('d3', 'Termostat', 'stue', 'thermostat', {
    target_temperature: cap(21, { min: 5, max: 30, step: 0.5, units: '°C' }), measure_temperature: cap(20.6, { units: '°C', title: 'Temperatur' }),
    measure_humidity: cap(41, { units: '%', title: 'Luftfuktighet' }), thermostat_mode: cap('heat', { values: [{ id: 'heat' }, { id: 'auto' }, { id: 'off' }] }),
  }),
  d4: dev('d4', 'Gardin', 'stue', 'curtain', { windowcoverings_set: cap(0.8), windowcoverings_state: cap('idle') }),
  d5: dev('d5', 'Sonos', 'stue', 'speaker', { speaker_playing: cap(true), volume_set: cap(0.25), volume_mute: cap(false), speaker_track: cap('So What'), speaker_artist: cap('Miles Davis'), speaker_next: cap(null), speaker_prev: cap(null), speaker_duration: cap(300, { setable: false }), speaker_position: cap(84) }),
  // Fiks 70.57: Apple TV fra Apple-appen (com.basmilius.apple, driver apple-tv, klasse settopbox – capabilities fra appens app.json)
  atv: dev('atv', 'Stue Apple TV', 'stue', 'settopbox', { speaker_album: cap(null), speaker_artist: cap(null), speaker_duration: cap(0), speaker_next: cap(null), speaker_playing: cap(false), speaker_position: cap(0), speaker_prev: cap(null), speaker_track: cap(null),
    artwork_url: cap(null), artwork_animated_url: cap(null), onoff: cap(false), power: cap('off'), volume_down: cap(null), volume_mute: cap(false), volume_up: cap(null), remote_up: cap(null), remote_down: cap(null), remote_left: cap(null), remote_right: cap(null),
    remote_select: cap(null), remote_home: cap(null), remote_back: cap(null), remote_playpause: cap(null), now_playing_app: cap('Netflix'), 'button.restart': cap(null), 'button.repair': cap(null) }, { driverId: 'homey:app:com.basmilius.apple:apple-tv' }),
  d6: dev('d6', 'Kaffetrakter', 'kjokken', 'socket', { onoff: cap(false), measure_power: cap(0, { units: 'W', title: 'Effekt' }), meter_power: cap(12.4, { units: 'kWh', title: 'Energi' }) }),
  // Fiks 70.46: hovedmåleren (Homeys kumulative måler, f.eks. Tibber Pulse)
  han: dev('han', 'Strømmåler', 'gang', 'sensor', { measure_power: cap(3500, { units: 'W', title: 'Effekt' }), 'meter_power.imported': cap(45210.5, { units: 'kWh', title: 'Importert' }) }, { energyObj: { cumulative: true } }),
  d7: dev('d7', 'Bevegelse', 'gang', 'sensor', { alarm_motion: cap(false, { title: 'Bevegelse' }), measure_luminance: cap(120, { units: 'lx', title: 'Lys' }), measure_battery: cap(88, { units: '%', title: 'Batteri' }), measure_temperature: cap(19.8, { units: '°C', title: 'Temperatur' }) }),
  d8: dev('d8', 'Ytterdør', 'gang', 'lock', { locked: cap(true), alarm_contact: cap(false, { title: 'Kontakt' }) }),
  d9: dev('d9', 'Sensor', 'sov', 'sensor', { measure_temperature: cap(18.2, { units: '°C', title: 'Temperatur' }), measure_humidity: cap(48, { units: '%', title: 'Luftfuktighet' }), measure_co2: cap(720, { units: 'ppm', title: 'CO2' }) }),
  d10: dev('d10', 'Varmekabel', 'bad', 'heater', { onoff: cap(true), target_temperature: cap(24, { min: 5, max: 35 }), measure_temperature: cap(23.5, { units: '°C', title: 'Temperatur' }), measure_power: cap(450, { units: 'W', title: 'Effekt' }) }),
  // Fiks 70.61: Quandify Water Grip (vannmåler)
  wg: dev('wg', 'Water Grip', 'bad', 'sensor', { meter_water: cap(412.385, { units: 'm³' }), measure_temperature: cap(8.5, { units: '°C' }), alarm_water: cap(false) }, { driverId: 'homey:app:io.olae.quandify:watergrip' }),
  d11: dev('d11', 'Vanning', 'hage', 'socket', { onoff: cap(false), 'onoff.sone2': cap(false, { title: 'Sone 2' }) }),
  d12: dev('d12', 'Støvsuger', 'gang', 'vacuumcleaner', { vacuumcleaner_state: cap('docked'), measure_battery: cap(100, { units: '%', title: 'Batteri' }) }),
  d13: dev('d13', 'Alarm', 'z0', 'homealarm', { homealarm_state: cap('disarmed') }),
  d14: dev('d14', 'Utetemperatur', 'hage', 'sensor', { measure_temperature: cap(4.1, { units: '°C', title: 'Temperatur' }) }),
  d15: dev('d15', 'Gammel bryter', 'stue', 'socket', { onoff: cap(true) }, { available: false }),
  // Egne capabilities fra Homey-apper (generisk oversettelse): to 3D-printere og KI Energi
  d16: dev('d16', 'Bambu Lab P1S', 'kjokken', 'other', {
    print_status: cap('printing', { setable: false, type: 'enum', title: 'Status', values: [{ id: 'idle', title: 'Klar' }, { id: 'printing', title: 'Printing' }, { id: 'pause', title: 'Pause' }, { id: 'finish', title: 'Finish' }] }),
    print_progress: cap(42, { setable: false, type: 'number', units: '%', title: 'Fremdrift' }), print_file: cap('benchy.3mf', { setable: false, type: 'string', title: 'Fil' }),
    remaining_time: cap(38, { setable: false, type: 'number', units: 'min', title: 'Tid igjen' }), current_layer: cap(120, { setable: false, type: 'number', title: 'Lag' }), total_layers: cap(240, { setable: false, type: 'number', title: 'Lag totalt' }),
    nozzle_temperature: cap(219.6, { setable: false, type: 'number', units: '°C', title: 'Dyse' }), nozzle_target_temperature: cap(220, { setable: false, type: 'number', units: '°C', title: 'Dyse mål' }),
    bed_temperature: cap(55.1, { setable: false, type: 'number', units: '°C', title: 'Plate' }), bed_target_temperature: cap(55, { setable: false, type: 'number', units: '°C', title: 'Plate mål' }),
    chamber_light: cap(true, { type: 'boolean', title: 'Lys' }), print_speed: cap('standard', { type: 'enum', title: 'Hastighet', values: [{ id: 'silent', title: 'Stille' }, { id: 'standard', title: 'Standard' }, { id: 'sport', title: 'Sport' }] }),
    'button.pause': cap(null, { type: 'boolean', title: 'Pause' }), 'button.stop': cap(null, { type: 'boolean', title: 'Stopp' }),
  }, { driverId: 'homey:app:com.bambulab:printer' }),
  d17: dev('d17', 'Creality K2', 'kjokken', 'other', {
    print_status: cap('idle', { setable: false, type: 'string', title: 'Status' }), nozzle_temperature: cap(24, { setable: false, type: 'number', units: '°C', title: 'Dyse' }),
    bed_temperature: cap(23, { setable: false, type: 'number', units: '°C', title: 'Plate' }), chamber_temperature: cap(25, { setable: false, type: 'number', units: '°C', title: 'Kammer' }),
    fan_speed: cap(30, { type: 'number', min: 0, max: 100, units: '%', title: 'Vifte' }),
  }, { driverId: 'homey:app:com.creality.k2:printer' }),
  // KI Energi-appen (SebastianKristo/ki-strom, homey/): Energimotor-enheten med appens egne capabilities (lib/sensorer.js)
  d18: dev('d18', 'Energimotor', 'z0', 'other', {
    onoff: cap(true), ki_skyggemodus: cap(false, { type: 'boolean', title: 'Skyggemodus' }),
    ki_motor_status: cap('God margin', { setable: false, type: 'string', title: 'Status' }), ki_motor_forklaring: cap('Alle rom følger planen.', { setable: false, type: 'string', title: 'Forklaring' }),
    ki_time_grense: cap(5, { setable: false, type: 'number', units: 'kWh', title: 'Timens grense' }), ki_time_brukt: cap(1.2, { setable: false, type: 'number', units: 'kWh', title: 'Brukt denne timen' }),
    ki_time_forventet: cap(3.1, { setable: false, type: 'number', units: 'kWh', title: 'Timen ligger an til' }), ki_ledig_effekt: cap(2.4, { setable: false, type: 'number', units: 'kW', title: 'Ledig effekt' }),
    ki_modus: cap('Hjemme', { setable: false, type: 'string', title: 'Modus' }),
  }, { driverId: 'homey:app:no.kristo.kienergi:energimotor' }),
  // Fiks 70.38 · Zaptec-laderen (com.zaptec)
  dz1: dev('dz1', 'Zaptec Go', 'hage', 'evcharger', {
    evcharger_charging: cap(true), evcharger_charging_state: cap('plugged_in_charging', { setable: false }), measure_power: cap(7400, { setable: false, units: 'W' }),
    'alarm_generic.car_connected': cap(true, { setable: false }), 'meter_power.current_session': cap(12.4, { setable: false, units: 'kWh' }), 'meter_power.last_session': cap(31.2, { setable: false }),
    available_installation_current: cap(16, { units: 'A', min: 0, max: 40 }), charging_mode: cap('4', { type: 'enum' }), cable_permanent_lock: cap(false),
  }, { driverId: 'homey:app:com.zaptec:go' }),
  // KI Utelys-appen (SebastianKristo/homey-utelys): status-enheten
  d19: dev('d19', 'Utelys', 'hage', 'other', {
    onoff: cap(false), automation_enabled: cap(true, { type: 'boolean', title: 'Automatikk' }), is_dark: cap(false, { setable: false, type: 'boolean', title: 'Mørkt ute' }),
    measure_luminance: cap(820, { setable: false, units: 'lx', title: 'Lysstyrke' }), sun_altitude: cap(12, { setable: false, type: 'number', title: 'Solhøyde' }),
    next_on: cap('I dag 16:23', { setable: false, type: 'string', title: 'Neste gang på' }), next_off: cap('I morgen 07:10', { setable: false, type: 'string', title: 'Neste gang av' }),
  }, { driverId: 'homey:app:no.kristo.utelys:status' }),
  // OpenSprinkler-appen (SebastianKristo/homey-opensprinkler): kontroller + to soner
  d20: dev('d20', 'S02 OpenSprinkler (10.0.0.5)', 'hage', 'sprinkler', {
    onoff: cap(true), os_running: cap(1, { setable: false, type: 'number', title: 'Aktive soner' }), os_water_level: cap(100, { type: 'number', min: 0, max: 250, units: '%', title: 'Vannivå' }),
    os_rain_delay: cap(false, { setable: false, type: 'boolean', title: 'Regnforsinkelse' }), alarm_water: cap(false),
  }, { driverId: 'homey:app:no.kristo.opensprinkler:controller' }),
  d21: dev('d21', 'Plen', 'hage', 'sprinkler', {
    onoff: cap(true), os_status: cap('Vanner, 6 min igjen', { setable: false, type: 'string', title: 'Status' }), os_remaining: cap(6, { setable: false, type: 'number', units: 'min', title: 'Gjenstår' }),
    'button.run_5': cap(null), 'button.run_10': cap(null), 'button.run_15': cap(null), 'button.run_30': cap(null),
  }, { driverId: 'homey:app:no.kristo.opensprinkler:station' }),
  d22: dev('d22', 'Bed', 'hage', 'sprinkler', {
    onoff: cap(false), os_status: cap('Klar', { setable: false, type: 'string', title: 'Status' }), os_remaining: cap(0, { setable: false, type: 'number', units: 'min', title: 'Gjenstår' }),
    'button.run_5': cap(null), 'button.run_10': cap(null), 'button.run_15': cap(null), 'button.run_30': cap(null),
  }, { driverId: 'homey:app:no.kristo.opensprinkler:station' }),
  // UniFi Protect (com.ubnt.unifiprotect) som hos brukeren: to kameraer, ringeklokke og NVR-alarmen (homealarm)
  d23: dev('d23', 'Veranda G6 Bullet', 'hage', 'camera', { alarm_motion: cap(false), camera_connection_status: cap(true, { setable: false }), camera_recording_status: cap(true, { setable: false }) },
    { driverId: 'homey:app:com.ubnt.unifiprotect:protectcamera', images: { snapshot: { id: 'snapshot', type: 'camera', imageObj: { url: '/api/image/img-veranda' } } } }),
  d24: dev('d24', 'Ringeklokke G6 Entry', 'gang', 'doorbell', { alarm_motion: cap(false), camera_connection_status: cap(true, { setable: false }) },
    { driverId: 'homey:app:com.ubnt.unifiprotect:protectdoorbell', images: { snapshot: { id: 'snapshot', type: 'camera', imageObj: { url: '/api/image/img-dorklokke' } } } }),
  d25: dev('d25', 'NVR Alarm Manager 10.69.1.169', 'z0', 'homealarm', { homealarm_state: cap('disarmed') }, { driverId: 'homey:app:com.ubnt.unifiprotect:protect-nvr-alarm' }),
};

export const FOLDERS = { fo1: { id: 'fo1', name: 'Scener' } };
export const FLOWS = {
  fl1: { id: 'fl1', name: 'God natt', enabled: true, triggerable: true, folder: 'fo1' },
  fl2: { id: 'fl2', name: 'Ikke manuell', enabled: true, triggerable: false, folder: null },
  fl3: { id: 'fl3', name: 'Kinokveld', enabled: true, triggerable: true, folder: 'fo1' },
};
export const ADVFLOWS = { af1: { id: 'af1', name: 'Morgenrutine', enabled: true, triggerable: true, folder: null } };
export const USERS = {
  u1: { id: 'u1', name: 'Sebastian', present: true, asleep: false, role: 'owner', enabled: true },
  u2: { id: 'u2', name: 'Kari', present: false, asleep: false, role: 'user', enabled: true },
};
export const VARIABLES = {
  v1: { id: 'v1', name: 'Gjestemodus', type: 'boolean', value: false },
  v2: { id: 'v2', name: 'Måltemperatur', type: 'number', value: 21.5 },
  v3: { id: 'v3', name: 'Hilsen', type: 'string', value: 'Hei' },
};
export const GEO = { latitude: 59.9139, longitude: 10.7522 };

// Insights: temperaturen i stua siste døgn (hver halvtime)
export const insightValues = () => Array.from({ length: 48 }, (_, i) => ({ t: new Date(Date.now() - (47 - i) * 1800000).toISOString(), v: Math.round((20 + Math.sin(i / 6)) * 10) / 10 }));

export const RAW = () => ({ url: 'http://homey.test', devices: JSON.parse(JSON.stringify(DEVICES)), zones: ZONES, flows: FLOWS, advflows: ADVFLOWS, folders: FOLDERS, users: USERS, variables: VARIABLES, geo: GEO, weather: null });

// Homey-apper (Fiks 67 B): to av våre egne (utelys har egen innstillingsside i appen) og én fra App Store
export const APPS = {
  'no.kristo.utelys': { id: 'no.kristo.utelys', name: { en: 'Smart Outdoor Lights', no: 'Smart utelys' }, version: '1.3.0', state: 'running', enabled: true, settings: true, origin: 'devkit_install', author: { name: 'Sebastian Kristoffersen' } },
  'no.kristo.esphomefan': { id: 'no.kristo.esphomefan', name: { en: 'ESPHome Relay Fan', no: 'ESPHome Relévifte' }, version: '1.0.2', state: 'crashed', enabled: true, settings: false, origin: 'devkit_install', author: { name: 'Sebastian Kristoffersen' } },
  'com.ubnt.unifiprotect': { id: 'com.ubnt.unifiprotect', name: { en: 'UniFi Protect' }, version: '2.0.0', state: 'running', enabled: true, settings: true, origin: 'appstore', author: { name: 'Ubiquiti' } },
  'no.kristo.alarm': { id: 'no.kristo.alarm', name: { en: 'Home Alarm', no: 'Hjemmealarm' }, version: '1.4.0', state: 'running', enabled: true, settings: true, origin: 'devkit_install', author: { name: 'Sebastian Kristo' } },
  'com.philips.hue.zigbee': { id: 'com.philips.hue.zigbee', name: { en: 'Philips Hue' }, version: '7.1.0', state: 'running', enabled: true, settings: false, origin: 'appstore', author: { name: 'Athom' }, updateAvailable: true },
};
export const APP_SETTINGS = {
  'no.kristo.utelys': { config: { enabled: true, devices: ['d6'], nightBreak: { enabled: true, off: '23:30', on: '06:00' }, lux: { deviceId: null, threshold: 30 } }, lastWanted: true },
  'no.kristo.esphomefan': { host: '192.168.1.40', port: 6053, debug: false },
  'com.philips.hue.zigbee': {},
  'com.ubnt.unifiprotect': {},
  'no.kristo.alarm': {},
};

// API-svar per sti (GET) for page.route
export const API = {
  'manager/devices/device/': () => DEVICES,
  'manager/zones/zone/': () => ZONES,
  'manager/flow/flow/': () => FLOWS,
  'manager/flow/advancedflow/': () => ADVFLOWS,
  'manager/flow/flowfolder/': () => FOLDERS,
  'manager/users/user/': () => USERS,
  'manager/users/user/me': () => USERS.u1,
  'manager/logic/variable/': () => VARIABLES,
  'manager/system/': () => ({ homeyName: 'Homey Pro', homeyVersion: '12.4.0' }),
  // Homey 13: manager/geolocation/ gir 404, posisjonen ligger i option/location (Fiks 70.43)
  'manager/geolocation/option/location': () => ({ value: { ...GEO, accuracy: 10, mode: 'manual' } }),
  'manager/apps/app/': () => APPS,
  ...Object.fromEntries(Object.keys(APP_SETTINGS).map((id) => ['manager/apps/app/' + id + '/setting', () => APP_SETTINGS[id]])),
  // appens eget Web API (api.js) – det utelys-siden henter ved oppstart
  // (samme form som getStatus/listLightDevices/listZones i homey-utelys/app.js)
  'app/no.kristo.utelys/status': () => {
    const now = Date.now();
    return {
      lat: 59.91, lng: 10.75, enabled: true, lightsOn: true, estimatedLux: 12, timezone: 'Europe/Oslo', altitude: -4.2, dark: true, lux: null,
      wanted: true, reason: 'Etter solnedgang', pausedUntil: null, nowMinutes: 1050,
      forecast: [{ t: now + 5 * 36e5, on: false }, { t: now + 13 * 36e5, on: true }],
      curve: Array.from({ length: 145 }, (_, i) => +(-20 + 30 * Math.sin(Math.PI * (i - 36) / 72)).toFixed(2)),
      log: [{ t: now - 36e5, msg: 'Utelys tent (skumring)' }],
    };
  },
  // Hjemmealarm-appen (no.kristo.alarm) GET /status
  'app/no.kristo.alarm/status': () => ({ mode: 'disarmed', phase: 'idle', sensors: [{ name: 'Ytterdør', active: false }], keypads: [{ name: 'Gang', available: true }] }),
  // Fiks 70.37 · Homey Moods → romscener, og støvsuger-rom fra appens «rengjør rom»-kort (autocomplete)
  'manager/moods/mood/': () => ({ m1: { id: 'm1', name: 'Maks lys', zone: 'stue', devices: {} }, m2: { id: 'm2', name: 'TV-kveld', zone: 'stue', devices: {} } }),
  'manager/flow/flowcardaction/': () => ({ c1: { id: 'clean_room', ownerUri: 'homey:app:no.test', args: [{ name: 'device', type: 'device' }, { name: 'room', type: 'autocomplete', title: 'Rom' }] } }),
  'manager/flow/flowcardaction/homey%3Aapp%3Ano.test/clean_room/autocomplete': () => [{ id: '16', name: 'trappegang' }, { id: '17', name: 'cybele soverom' }, { id: '18', name: 'sebastian soverom' }],
  // Fiks 70.37 · Homey-tillegg GET /status: nattmodus (uten Nattmodus-enheten) og privatmodus
  // Fiks 70.46: Homey-tillegg 1.5.0 – enhetsforbruk (samme form som Forbruk.status())
  // Fiks 70.61: Homey-tillegg 1.6.0 – vannforbruk (samme form som Vann.status())
  'app/no.kristo.nattmodus/vann': () => {
    const now = new Date(), p2 = (x) => String(x).padStart(2, '0'), id = (t) => `${t.getFullYear()}-${p2(t.getMonth() + 1)}-${p2(t.getDate())}`;
    const kat = { dusj: 142, toalett: 61, handvask: 14, oppvask_og_matlaging: 22, vaskemaskin: 48, oppvaskmaskin: 11, utendors: 0, basis_og_udefinert: 9 };
    const i = (h) => new Date(now.getFullYear(), now.getMonth(), now.getDate(), h).toISOString();
    return { integrasjon: 'ki_vann', oppdatert: now.toISOString(), maaler: { id: 'wg', navn: 'Water Grip', app: 'io.olae.quandify', kap: 'meter_water', verdi_m3: 412.385, temperatur: 8.5, lekkasje: false }, mal: 350, pris_m3: 42,
      i_dag: { id: id(now), total: 307, kat, kr: 12.89, forklart: 97, per_person: 153.5, storste: 'Dusj' },
      hendelser: [{ time: i(7), slutt: i(8), category: 'dusj', room: 'Bad', liters: 86, duration: 9, confidence: 80 }, { time: i(7), slutt: i(8), category: 'toalett', room: 'Bad', liters: 12, duration: null, confidence: 65 }, { time: i(9), slutt: i(10), category: 'vaskemaskin', room: 'Vaskerom', liters: 48, duration: 62, confidence: 70 }, { time: i(10), slutt: i(11), category: 'uforklart', room: '', liters: 9, duration: null, confidence: null }],
      modell: { tilstand: 'lærer', vinduer: 31, laert: 22, rater: { dusj_min: { kategori: 'dusj', verdi: 9.6, start: 9, rene: 4 } }, profil_timer: 9 },
      kilder: { bad: ['Bad bevegelse'], wc: [], kjokken: [], vaskerom: [], vaskemaskin: ['Vaskemaskin'], oppvaskmaskin: [], vanning: [], fukt: [] },
      dager: [1, 2, 3].map((n) => ({ id: id(new Date(now.getFullYear(), now.getMonth(), now.getDate() - n)), total: 280 + n * 10, kat: { dusj: 120 + n, toalett: 60 }, personer: 2 })).reverse() };
  },
  'app/no.kristo.nattmodus/forbruk': () => {
    const now = new Date(), d = now.toISOString().slice(0, 10), m = d.slice(0, 7), a = d.slice(0, 4), P = (id, kwh, spot, np) => ({ id, kwh, spot, np });
    const E = (id, navn, sone, kategori, kurs, kilde, dag, mnd, aar) => ({ id, navn, sone, klasse: 'socket', kategori, kurs, amp: null, skjul: false, kilde, effekt_w: 120, dag: P(d, ...dag), maaned: P(m, ...mnd), aar: P(a, ...aar), forrige_dag: null, forrige_maaned: null });
    const enheter = [E('x1', 'Stue panelovn', 'Stue', 'panelovn', 'K3', 'effekt', [6.2, 11.8, 6.8], [140.5, 270.1, 154.6], [1400, 2600, 1540]), E('x2', 'Bad gulvvarme', 'Bad', 'gulvvarme', 'K5', 'effekt', [4.1, 7.8, 4.5], [98.2, 188.4, 108], [900, 1700, 990]),
      E('d6', 'Kaffetrakter', 'Kjøkken', 'hvitvarer', 'K4', 'maaler', [0.4, 0.76, 0.44], [9.1, 17.3, 10], [80, 150, 88]), E('x3', 'Taklampe', 'Stue', 'belysning', null, 'effekt', [0.3, 0.57, 0.33], [7.4, 14, 8.1], [60, 110, 66])];
    return { integrasjon: 'ki_enhetsforbruk', oppdatert: now.toISOString(), kilde: 'hovedmaaler', hovedmaaler: { id: 'han', navn: 'Strømmåler' }, effekt_w: 3500, pris: { spot: 1.9, np: 1.02 }, norgespris_energi: 0.5,
      hus: { dag: P(d, 35.3, 67.1, 36), maaned: P(m, 612.4, 1163.6, 624.6), aar: P(a, 9120, 17300, 9300), forrige_dag: null, forrige_maaned: P('2026-11', 980, 1860, 999) }, enheter,
      kategorier: [{ id: 'gulvvarme', navn: 'Gulvvarme', ikon: 'mdi:heating-coil', farge: 'var(--orange)', under: 'oppvarming', enheter: ['x2'] }, { id: 'panelovn', navn: 'Panelovner', ikon: 'mdi:radiator', farge: 'var(--red)', under: 'oppvarming', enheter: ['x1'] },
        { id: 'hvitvarer', navn: 'Hvitvarer', ikon: 'mdi:fridge', farge: 'var(--blue)', under: null, enheter: ['d6'] }, { id: 'belysning', navn: 'Belysning', ikon: 'mdi:lamp', farge: 'var(--yellow)', under: null, enheter: ['x3'] },
        { id: 'oppvarming', navn: 'Oppvarming', ikon: 'mdi:heating-coil', farge: 'var(--red)', under: null, enheter: ['x1', 'x2'] }],
      kurser: [{ id: 'K3', navn: 'K3', amp: 16, enheter: ['x1'] }, { id: 'K4', navn: 'K4', amp: 16, enheter: ['d6'] }, { id: 'K5', navn: 'K5', amp: 16, enheter: ['x2'] }],
      rom: [{ navn: 'Bad', enheter: ['x2'] }, { navn: 'Kjøkken', enheter: ['d6'] }, { navn: 'Stue', enheter: ['x1', 'x3'] }], dager: [1, 2, 3].map((n) => { const x = new Date(now.getFullYear(), now.getMonth(), now.getDate() - n); return P(x.getFullYear() + '-' + String(x.getMonth() + 1).padStart(2, '0') + '-' + String(x.getDate()).padStart(2, '0'), 30 + n, 58 + n, 31 + n); }).reverse(), maneder: [P('2026-11', 980, 1860, 999)], umaalt: { dag: 24.3 } };
  },
  // Fiks 70.69 · Homey-tillegg 1.7.0: UniFi Protect-hendelser, miniatyrbilder og klipp
  'app/no.kristo.nattmodus/protect/hendelser': () => ({ kamera: { id: 'pc1', navn: 'Veranda' }, hendelser: [
    { id: 'evface001', type: 'person', ansikt: true, navn: ['Ada & Bo', '<Kim>'], start: Date.now() - 60000, miniatyr: true },
    { id: 'evface002', type: 'person', ansikt: true, navn: [], start: Date.now() - 120000, miniatyr: true },
    { id: 'evperson01', kamera: 'pc1', type: 'person', typer: ['person'], start: Date.now() - 20 * 60000, slutt: Date.now() - 20 * 60000 + 14000, score: 91, miniatyr: true },
    { id: 'evmotion02', kamera: 'pc1', type: 'motion', typer: [], start: Date.now() - 95 * 60000, slutt: Date.now() - 95 * 60000 + 8000, score: 55, miniatyr: true }] }),
  'app/no.kristo.nattmodus/protect/miniatyr': () => ({ id: 'x', bilde: 'data:image/gif;base64,R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7' }),
  'app/no.kristo.nattmodus/protect/klipp': () => ({ id: 'x', video: 'data:video/mp4;base64,AAAA', bytes: 3 }),
  'app/no.kristo.nattmodus/status': () => ({ protect: { klar: true }, on: false, since: null, text: 'Av · på kl. 23:30', wake: { time: '06:30', day: 'tomorrow' }, privat: { on: false, siden: null, kameraer: [] },
    lading: { lader: true, kw: 7.4, ladere: [{ id: 'dz1', navn: 'Zaptec Go', app: 'com.zaptec' }], bil: null, pris_na: 1.2, okt: { start: new Date().toISOString(), kwh: 12.4, kr: 14.9 }, forrige: { kwh: 31.2, kr: 36.5, snitt: 1.17 }, estimat: { kwh: 33.3, kr: 30, snitt: 0.9, timer: [] }, maaned: { id: '2026-12', kwh: 180, kr: 210, spart: 1050, liter: 60, co2: 158, diesel_kr: 1260 }, aar: { id: '2026', kwh: 2100, kr: 2500, spart: 11000, liter: 700, co2: 1848, diesel_kr: 13500 }, kost_per_mil_el: 2.1, kost_per_mil_diesel: 17.61, dieselpris: 27.52, ladepris: 1.17,
      sammenligning: { bil: 'Audi A6 2.0 TDI (2011)', bil_id: 'a6_2011_20tdi', liter_per_mil: 0.64, tank: 65, dieselpris: 27.52, dieselpris_kilde: 'ssb', dieselpris_periode: '2026M10', dieselpris_feil: '', hurtigpris: 4.5, hjemmepris: 1.2,
        rekkevidde: { elbil_mil: 42, diesel_mil: 102 }, full: { elbil_hjemme_kr: 90, elbil_hurtig_kr: 338, diesel_kr: 1789 }, per_mil: { hjemme: 2.16, hurtig: 8.1, snitt: 2.1, diesel: 17.61 }, steder: { hjemme: { kwh: 160, kr: 180, andel: 89 }, hurtig: { kwh: 20, kr: 90, andel: 11 } } } },
    soppel: { neste_dager: 2, neste: ['Mat-, plast- og restavfall'], typer: [{ navn: 'Mat-, plast- og restavfall', dager: 2, dato: new Date(Date.now() + 2 * 864e5).toISOString(), hver: 7 }, { navn: 'Papp- og papiravfall', dager: 5, dato: new Date(Date.now() + 5 * 864e5).toISOString(), hver: 7 }] } }),
  // Fiks 70.37 · KI Energi (no.kristo.kienergi): bereder og håndklevarmer (/hus, /husinnstillinger), timepriser fra NÅ (/priser)
  'app/no.kristo.kienergi/hus': () => ({ modus: 'Hjemme', borte: false, alle_borte: false, ferie: false, helg: {}, personer: [{ key: 'kari', navn: 'Kari', type: 'voksen', hjemme: true }], bereder: { status: 'Venter på vinduet', forklaring: 'Vinduet åpner kl. 22:00.', bryter: false, effekt_w: 0, varmer: false, mettet: false,
    dager_siden_varm: 0.7, legionella_ok: true, forfalt: false, legionella: 'sikret', legionella_tekst: 'Sikret', sist_varm: new Date(Date.now() - 0.7 * 864e5).toISOString(), frist: '05:00', klar_til_frist: true,
    frist_tekst: '', maa_rekke: false, behov_min: 95, boost_til: null, overstyrt_til: null, billige_timer: [1, 2, 3], logg: [] }, hanklevarmer: { paa: true, onsket: true, grunn: 'Morgenvindu til kl. 08:00' } }),
  'app/no.kristo.kienergi/husinnstillinger': () => ({ vvb: { bryter: { enhet: 'd6', kap: 'onoff' }, prisstyring: true, alltidPa: false, vinduStart: '22:00', klarInnen: '05:00', folgSpotpris: true, billigsteTimer: 3, legionellaAktiv: true, intervallDager: 3, maksDager: 7 },
    hanklevarmer: { bryter: { enhet: 'd6', kap: 'onoff' }, styr: true, morgenStart: '06:00', morgenSlutt: '08:00', kveldStart: '19:00', kveldSlutt: '22:00', nominellKw: 0.1, etterMin: 90 }, varsler: {} }),
  'app/no.kristo.kienergi/priser': () => { const t0 = new Date(); t0.setMinutes(0, 0, 0); return { mva: 0.25, timer: Array.from({ length: 6 }, (_, i) => ({ start: new Date(t0.valueOf() + i * 36e5).toISOString(), spot_eks_mva: 1 + i / 10 })) }; },
  'app/no.kristo.kienergi/status': () => ({ tid: new Date().toISOString(), effekt_w: 2645, pris: { total: 1.9, spot: 1.38, strompris: 1.38, norgespris_aktiv: false }, nettleie: { kapasitetsledd: 250, neste_trinn_pris: 415, kapasitetstrinn: '5-10 kW', kapasitetstrinn_nr: 3, margin_kw: 2.6, snitt_topp_kw: 7.4 }, maaler: { kilde: 'register', register: 'meter_power.imported' }, time: { kwh: 1.8, kvalitet: 'fra effekten' }, idag: {}, maaned: { strom_kr: 600, nettleie_kr: 400, avgifter_kr: 160, kostnad_kr: 1160 } }),
  // Fiks 70.62: motorbildet med soner, plan, sparing og prognose (lib/motor.js), og /motorinnstillinger med sonenes enheter
  'app/no.kristo.kienergi/motor': () => ({ status: 'gronn', aktiv: true, skygge: false, forklaring: 'God margin: timen ligger an til 3,1 kWh av 5.', uregulert_kw: 1.2, prognose_uregulert_kw: 1.1, styrt_w: 640, reservert_kw: 0.8, forventet_kw: 2.54, forventet_time_kwh: 3.1, reserve_kw: 0.4,
    budsjett: { igjen: 2.345 }, prognose_treff: { feil_kw: 0.21, skjevhet_kw: 0.05, n: 40 }, spart: { maaned: '2026-12', kr: 84.5, rom_kr: 61, bereder_kr: 23.5, rom_kwh_spart: 48.2, rom_kwh: 310, bereder_kwh: 96, dager: 17.5, fra: null, rom_med: 2, rom_totalt: 2, forrige: null },
    soner: [{ key: 'bad', navn: 'Bad', type: 'gulv', prio: 2, styrt: true, temp: 23.4, settpunkt_naa: 24, effekt_w: 640, mal: 24, krav: 24, handling: 'normal', grunn: 'Holdes varmt hele døgnet.', effekt: 0.64, modell: { effekt_kw: 0.8 }, plan: Array.from({ length: 24 }, (_, i) => ({ u: i === 1 ? 0.5 : 0.25, til: 24, min: 23, pris: 1.2 })) },
      { key: 'stue', navn: 'Stue', type: 'panel', prio: 3, styrt: true, temp: 21.3, settpunkt_naa: 22, effekt_w: null, mal: 22, krav: 22, handling: 'normal', grunn: 'Dagtemperatur.', effekt: 0, modell: { effekt_kw: 1 }, plan: Array.from({ length: 24 }, () => ({ u: 0.5, til: 22, min: 20, pris: 1.2 })) }] }),
  'app/no.kristo.kienergi/motorinnstillinger': () => ({ aktiv: true, skygge: false, maksTimeKwh: 6, minTimeKwh: 2, reserveToppKwh: 0.3, reserveUregulertKw: 0.5, maalTrinnKw: 5, shedGulvMaks: 2,
    soner: [{ key: 'bad', navn: 'Bad', termostater: ['d10'], temp: { enhet: 'd10', kap: 'measure_temperature' }, effekt: [], effektmaalere: [{ enhet: 'd6', kap: 'measure_power' }], type: 'gulv', prio: 2 }, { key: 'stue', navn: 'Stue', termostater: ['d3'], type: 'panel', prio: 3 }] }),
  // Fiks 70.35 · Homey-tillegg (no.kristo.nattmodus): opphold og Sonarr/Radarr-kalenderen
  'app/no.kristo.nattmodus/opphold': () => {
    const d = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
    return { integrasjon: 'ki_hyttebesok', ki_type: 'oversikt', sted: 'Hytta', rolle: 'hytte', oppdatert: new Date().toISOString(),
      opphold: [{ person: 'Kari', start: d(-12), slutt: d(-9), netter: 3 }, { person: 'Sebastian', start: d(-40), slutt: d(-38), netter: 2 }],
      kommende: [{ id: 'p1', person: 'Sebastian', start: d(8), slutt: d(11), netter: 3 }], her_naa: [{ navn: 'Kari', siden: new Date(Date.now() - 864e5).toISOString() }],
      netter_i_aar: 5, besok_i_aar: 2, personer: [{ navn: 'Kari', her: true }, { navn: 'Sebastian', her: false }] };
  },
  'app/no.kristo.nattmodus/kalender': () => {
    const t = (n) => new Date(Date.now() + n * 864e5).toISOString();
    const idag = new Date(); idag.setHours(12, 0, 0, 0);
    return { sonarr: [{ title: 'The Last of Us', number: 'S02E03', episode: 'The Path', airdate: t(2), studio: 'HBO', poster: '', fanart: '', summary: '' }, { title: 'Slow Horses', number: 'S05E02', episode: 'Idag', airdate: idag.toISOString(), studio: 'Apple TV+', poster: '', fanart: '', summary: '' }],
      radarr: [{ title: 'Dune: Part Three', release_date: t(6).slice(0, 10), release: 'Digital', studio: 'Legendary', poster: '', fanart: '' }], feil: {},
      ical: [{ id: 'kfam', navn: 'Familie', farge: '#b5e28a', events: [{ uid: 'f1', summary: 'Fotballtrening', start: t(1), end: t(1.06), allDay: false, location: 'Banen', description: '' }, { uid: 'f2', summary: 'Julebord', start: t(3).slice(0, 10), end: t(4).slice(0, 10), allDay: true, location: '', description: '' }] }] };
  },
  'app/no.kristo.utelys/devices': () => [{ id: 'd6', name: 'Kaffetrakter', zoneId: 'z3', zone: 'Kjøkken', class: 'socket', icon: null, onoff: true, lux: false, on: false }],
  'app/no.kristo.utelys/zones': () => Object.values(ZONES).map((z) => ({ id: z.id, name: z.name, parent: z.parent || null })),
};

// met.no locationforecast (kort utdrag)
export const MET = () => ({
  properties: {
    timeseries: Array.from({ length: 30 }, (_, i) => ({
      time: new Date(Math.floor(Date.now() / 36e5) * 36e5 + i * 36e5).toISOString(),
      data: {
        instant: { details: { air_temperature: 4 + i / 10, relative_humidity: 80, air_pressure_at_sea_level: 1012, wind_speed: 3, wind_from_direction: 200, cloud_area_fraction: 70 } },
        next_1_hours: { summary: { symbol_code: i < 5 ? 'cloudy' : 'lightrain' }, details: { precipitation_amount: i < 5 ? 0 : 0.4 } },
      },
    })),
  },
});
