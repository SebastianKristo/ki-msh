// KI MSH for Homey: samme hass-objekt som Home Assistant gir kortene (states, register, user, config, services,
// callService/callWS/callApi, connection), men bygget fra Homey Pro sitt lokale Web API. src/ kjører uendret.
// Bygges til www/demo/ki/live-homey.js (esbuild, IIFE, global kiLiveHomey) – runtime.html?homey bruker den.
//
// Homey → HA:
//   enheter × capabilities → light/switch/climate/cover/lock/media_player/vacuum/alarm_control_panel/fan/button
//                            + sensor.* (measure_*, meter_*) og binary_sensor.* (alarm_*)
//   soner                  → områder (areas) og etasjer (floors: soner rett under Hjem som har undersoner)
//   flows (kan startes)    → script.* (mappe «Scener»/«Scenes» → scene.*)
//   brukere                → person.* (hjemme/borte)
//   logikk-variabler       → input_boolean / input_number / input_text
//   Insights               → history/history_during_period og recorder/statistics_during_period
//   sanntid (socket.io)    → live tilstand; faller tilbake til jevnlig henting
//   met.no                 → weather.home (med prognose), sun.sun regnes ut fra Homeys posisjon
// «Tilpass»-valg (frontend/*_user_data) lagres lokalt i appen.

const AUTH_KEY = 'ki-homey-auth';
const IDS_KEY = 'ki-homey-ids';
const UD_KEY = 'ki-homey-userdata';
const lsGet = (k, d) => { try { const v = JSON.parse(localStorage.getItem(k)); return v == null ? d : v; } catch (e) { return d; } };
const lsSet = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) { /* */ } };

export class InvalidAuth extends Error {}
export const hasAuth = () => { const a = lsGet(AUTH_KEY, null); return !!(a && a.url && a.token); };
export const clearAuth = () => { try { localStorage.removeItem(AUTH_KEY); } catch (e) { /* */ } };
export const savedAuth = () => lsGet(AUTH_KEY, null);

export const normUrl = (u) => {
  u = String(u || '').trim().replace(/\/+$/, '');
  if (!u) return '';
  if (!/^https?:\/\//i.test(u)) u = (/\.homeylocal\.com$|\.homey\.app$/i.test(u) ? 'https://' : 'http://') + u;
  return u;
};
const withTimeout = (p, ms, msg) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error(msg || 'timeout')), ms))]);

// REST mot Homey (fetch går via CapacitorHttp i appen, så CORS og http-adresser er ikke et problem)
// Fiks 70.34 · Feilsøking: siste feil (API-kall som feilet, JS-feil, avviste løfter) og hvilket bygg som kjører.
// Vises og kopieres fra Innstillinger → Homey → Feilsøking (window.kiHomeyDiag().rapport).
/* global __KI_BUILD__ */
export const BUILD = typeof __KI_BUILD__ !== 'undefined' ? __KI_BUILD__ : { versjon: 'dev', commit: '', bygget: '' };
const DLOG = [];
export function dlog(kind, msg, extra) {
  try {
    DLOG.unshift({ t: new Date().toISOString(), kind, msg: String(msg == null ? '' : msg).slice(0, 400), ...(extra || {}) });
    if (DLOG.length > 80) DLOG.length = 80;
  } catch (e) { /* */ }
}
if (typeof window !== 'undefined') {
  window.kiDebugLog = DLOG;
  window.addEventListener('error', (e) => dlog('js', (e && e.message) || 'Feil', { fil: e && e.filename ? String(e.filename).split('/').slice(-2).join('/') + ':' + e.lineno : undefined }));
  window.addEventListener('unhandledrejection', (e) => { const r = e && e.reason; dlog('promise', (r && (r.message || r)) || 'Avvist', r && r.stack ? { stack: String(r.stack).split('\n').slice(0, 4).join(' | ') } : undefined); });
  const ce = console.error.bind(console);
  console.error = (...a) => { dlog('console', a.map((x) => (x && x.message) || (typeof x === 'object' ? (() => { try { return JSON.stringify(x); } catch (e) { return String(x); } })() : String(x))).join(' ')); ce(...a); };
}

export async function api(url, token, method, path, body) {
  const r = await withTimeout(fetch(url + '/api/' + path, {
    method,
    headers: { Authorization: 'Bearer ' + token, Accept: 'application/json', ...(body != null ? { 'Content-Type': 'application/json' } : {}) },
    body: body != null ? JSON.stringify(body) : undefined,
  }), 15000, 'Homey svarer ikke').catch((e) => { dlog('api', method + ' ' + String(path).split('?')[0], { feil: String((e && e.message) || e) }); throw e; });
  if (!r.ok) dlog('api', method + ' ' + path.split('?')[0], { status: r.status });
  if (r.status === 401) throw new InvalidAuth('API-nøkkelen ble ikke godtatt');
  if (r.status === 403) { const e = new Error('Mangler tilgang: ' + path); e.code = 403; throw e; }
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + path);
  const t = await r.text();
  try { return t ? JSON.parse(t) : null; } catch (e) { return t; }
}

// Er dette en Homey? /api/manager/system/ping svarer uten nøkkel med X-Homey-ID.
export async function probe(url) {
  const r = await withTimeout(fetch(url + '/api/manager/system/ping'), 5000);
  const id = r.headers && r.headers.get && r.headers.get('X-Homey-ID');
  if (!id && !r.ok) throw new Error('HTTP ' + r.status);
  return { url, homeyId: id || '', version: (r.headers && r.headers.get && r.headers.get('X-Homey-Version')) || '' };
}

// Logg inn med adresse + API-nøkkel (Homey → Innstillinger → API-nøkler). Sjekker nøkkelen mot enhetslisten.
export async function login(url, token) {
  url = normUrl(url);
  let p = { url, homeyId: '', version: '' };
  try { p = await probe(url); } catch (e) { /* noen oppsett svarer ikke på ping – nøkkelsjekken under avgjør */ }
  await api(url, token, 'GET', 'manager/devices/device/');
  let name = 'Homey', homeyId = p.homeyId;
  try { const s = await api(url, token, 'GET', 'manager/system/'); name = (s && (s.homeyName || s.name)) || name; homeyId = homeyId || (s && s.homeyId) || ''; } catch (e) { /* valgfritt */ }
  const a = { url, local: url, remote: homeyId ? remoteUrl(homeyId) : '', token, homeyId, version: p.version, name, kind: 'key' };
  lsSet(AUTH_KEY, a);
  remember(a);
  return a;
}

/* ───────────── Flere Homeyer og fjerntilgang ─────────────
 * Alle Homeyene appen kjenner ligger i HOMEYS_KEY (også de fra Homey-kontoen); AUTH_KEY er den som er valgt nå.
 * Hver Homey har en lokal adresse og en skyadresse (https://<homeyId>.connect.athom.com). connect() prøver den
 * lokale først og bruker skyen når telefonen ikke er hjemme. API-nøkler virker begge steder. */
const HOMEYS_KEY = 'ki-homey-list';
const CLOUD_KEY = 'ki-homey-cloud';
const CLIENT_KEY = 'ki-homey-client';
const ATHOM = 'https://api.athom.com';
export const remoteUrl = (id) => (id ? 'https://' + id + '.connect.athom.com' : '');
export const homeys = () => lsGet(HOMEYS_KEY, []).filter((h) => h && h.homeyId);
/* Fiks 70.10: eget navn, ikon og bakgrunnsfarge per Homey – i en egen nøkkel, så ny innlogging/henting fra kontoen
 * (som skriver lista på nytt) aldri visker dem ut. { <homeyId>: { navn, ikon, farge } } */
const STYLE_KEY = 'ki-homey-stil';
export const homeyStyle = (id) => (id && lsGet(STYLE_KEY, {})[id]) || {};
export function setHomeyStyle(id, st) {
  if (!id) return;
  const all = lsGet(STYLE_KEY, {}), cur = { ...(all[id] || {}), ...(st || {}) };
  Object.keys(cur).forEach((k) => { if (cur[k] == null || cur[k] === '') delete cur[k]; });
  if (Object.keys(cur).length) all[id] = cur; else delete all[id];
  lsSet(STYLE_KEY, all);
}
export const homeyLabel = (h) => (h && (homeyStyle(h.homeyId).navn || h.name)) || 'Homey';
const sameHomey = (a, b) => a && b && ((a.homeyId && a.homeyId === b.homeyId) || (!a.homeyId && a.url === b.url));
function remember(a) {
  if (!a) return;
  const list = lsGet(HOMEYS_KEY, []).filter((h) => h && !sameHomey(h, a));
  list.push({ ...a });
  lsSet(HOMEYS_KEY, list.filter((h) => h.homeyId || h.url));
}
export function forget(homeyId) {
  lsSet(HOMEYS_KEY, lsGet(HOMEYS_KEY, []).filter((h) => h && h.homeyId !== homeyId));
  const a = lsGet(AUTH_KEY, null);
  if (a && a.homeyId === homeyId) clearAuth();
}
// Velg en lagret Homey (dashbordet lastes på nytt etterpå). Sky-Homeyer uten økt får en ny i connect().
export function useHomey(homeyId) {
  const h = lsGet(HOMEYS_KEY, []).find((x) => x && x.homeyId === homeyId);
  if (!h) return null;
  lsSet(AUTH_KEY, h);
  return h;
}
// Den lokale adressen når den svarer raskt, ellers skyen
async function pickUrl(a) {
  const local = a.local || a.url, remote = a.remote || remoteUrl(a.homeyId);
  if (!remote || local === remote) return local;
  if (local) { try { const r = await withTimeout(fetch(local + '/api/manager/system/ping'), 2500); if (r && (r.ok || (r.headers && r.headers.get && r.headers.get('X-Homey-ID')))) return local; } catch (e) { /* ikke hjemme */ } }
  return remote;
}

/* Homey-konto (Athom OAuth2). Klient-ID/-hemmelighet fra en Homey Web API-klient (tools.developer.homey.app → API
 * Clients): bygges inn fra KI_HOMEY_CLIENT_ID/KI_HOMEY_CLIENT_SECRET (www/homey-client.js) eller legges inn i appen. */
export const cloudClient = () => {
  const own = lsGet(CLIENT_KEY, null);
  if (own && own.id) return own;
  const b = (typeof window !== 'undefined' && window.KI_HOMEY_CLIENT) || null;
  return b && b.id ? b : null;
};
export const setCloudClient = (c) => { if (c && c.id) lsSet(CLIENT_KEY, { id: String(c.id).trim(), secret: String(c.secret || '').trim(), redirect: String(c.redirect || '').trim() }); else { try { localStorage.removeItem(CLIENT_KEY); } catch (e) { /* */ } } };
export const cloudLoggedIn = () => !!(lsGet(CLOUD_KEY, null) || {}).refresh_token;
export const cloudLogout = () => {
  try { localStorage.removeItem(CLOUD_KEY); } catch (e) { /* */ }
  lsSet(HOMEYS_KEY, lsGet(HOMEYS_KEY, []).filter((h) => h && h.kind !== 'cloud'));
  const a = lsGet(AUTH_KEY, null);
  if (a && a.kind === 'cloud') clearAuth();
};
export const cloudRedirect = () => { const c = cloudClient(); return (c && c.redirect) || (location.origin + '/index.html'); };
export function cloudAuthUrl(state) {
  const c = cloudClient();
  if (!c) throw new Error('Mangler Homey-klient');
  return ATHOM + '/oauth2/authorise?client_id=' + encodeURIComponent(c.id) + '&redirect_uri=' + encodeURIComponent(cloudRedirect()) + '&response_type=code' + (state ? '&state=' + encodeURIComponent(state) : '');
}
async function tokenCall(params, store = true) {
  const c = cloudClient();
  if (!c) throw new Error('Mangler Homey-klient');
  const body = new URLSearchParams({ client_id: c.id, client_secret: c.secret || '', ...params }).toString();
  const r = await withTimeout(fetch(ATHOM + '/oauth2/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded', Accept: 'application/json' }, body }), 15000, 'Homey-kontoen svarer ikke');
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.access_token) { if (r.status === 400 || r.status === 401) throw new InvalidAuth(j.error_description || j.error || 'Innloggingen ble ikke godtatt'); throw new Error('HTTP ' + r.status); }
  const t = { access_token: j.access_token, refresh_token: j.refresh_token || params.refresh_token || '', expires: Date.now() + (Number(j.expires_in) || 3600) * 1000 };
  if (store) lsSet(CLOUD_KEY, t);
  return t;
}
/* Flere Homeyer på samme konto: Athoms innlogging gir tilgang til ÉN Homey om gangen (radioknappene i samtykket).
 * Hver konto-Homey får derfor sin egen innlogging (grant = access/refresh-token) i lista; CLOUD_KEY er den siste.
 * Før en ny innlogging overskriver CLOUD_KEY, får konto-Homeyer uten egen grant den gamle – så de virker videre. */
export async function cloudExchange(code) {
  const old = lsGet(CLOUD_KEY, null);
  if (old && old.refresh_token) {
    const list = lsGet(HOMEYS_KEY, []);
    // Bare eldre lister der INGEN konto-Homey har egen grant (før Fiks 69): ellers fikk Homeyer som aldri var logget
    // inn, den forrige Homeyens innlogging og så ut som de virket
    if (!list.some((h) => h && h.kind === 'cloud' && h.grant) && list.some((h) => h && h.kind === 'cloud' && !h.grant)) lsSet(HOMEYS_KEY, list.map((h) => (h && h.kind === 'cloud' && !h.grant ? { ...h, grant: { ...old } } : h)));
  }
  return tokenCall({ grant_type: 'authorization_code', code, redirect_uri: cloudRedirect() });
}
// Gyldig access-token for en grant (g endres på stedet ved fornying – kalleren lagrer); uten g: siste innlogging
async function grantToken(g) {
  if (!g) return cloudToken();
  if (!g.refresh_token) throw new InvalidAuth('Ikke logget inn med Homey-konto');
  if (g.access_token && g.expires > Date.now() + 60000) return g.access_token;
  Object.assign(g, await tokenCall({ grant_type: 'refresh_token', refresh_token: g.refresh_token }, false));
  return g.access_token;
}
async function cloudToken() {
  const t = lsGet(CLOUD_KEY, null);
  if (!t || !t.refresh_token) throw new InvalidAuth('Ikke logget inn med Homey-konto');
  if (t.access_token && t.expires > Date.now() + 60000) return t.access_token;
  return (await tokenCall({ grant_type: 'refresh_token', refresh_token: t.refresh_token })).access_token;
}
async function athom(method, path, body, g) {
  const go = async (tok) => withTimeout(fetch(ATHOM + path, { method, headers: { Authorization: 'Bearer ' + tok, Accept: 'application/json', ...(body != null ? { 'Content-Type': 'application/json' } : {}) }, body: body != null ? JSON.stringify(body) : undefined }), 15000, 'Homey-kontoen svarer ikke');
  let r = await go(await grantToken(g));
  if (r.status === 401) { if (g) g.expires = 0; else { const t = lsGet(CLOUD_KEY, {}); lsSet(CLOUD_KEY, { ...t, expires: 0 }); } r = await go(await grantToken(g)); }
  if (r.status === 401) throw new InvalidAuth('Homey-kontoen ble logget ut');
  if (!r.ok) throw new Error('HTTP ' + r.status + ' ' + path);
  const tx = await r.text();
  try { return tx ? JSON.parse(tx) : null; } catch (e) { return tx; }
}
// Alle Homeyene på kontoen → lagres i lista (eksisterende API-nøkkel-oppføringer for samme Homey beholdes)
export async function cloudHomeys() {
  const me = await athom('GET', '/user/me');
  const out = (me && Array.isArray(me.homeys) ? me.homeys : []).map((h) => {
    const id = h.id || h._id;
    const local = normUrl(h.localUrlSecure || h.localUrl || '');
    return { homeyId: id, name: h.name || 'Homey', local, remote: h.remoteUrlForwarded || h.remoteUrl || remoteUrl(id), url: local || h.remoteUrl || remoteUrl(id), kind: 'cloud', token: '', model: h.modelName || h.modelId || '', platform: h.platform || '', role: h.role || '' };
  }).filter((h) => h.homeyId);
  const list = lsGet(HOMEYS_KEY, []);
  const before = new Set(list.filter((x) => x && x.homeyId && (x.kind !== 'cloud' || x.grant)).map((x) => x.homeyId));
  // Siste innlogging gjelder Homeyene /user/me gir nå (Athom: den som ble valgt i samtykket). Gir den flere, prøves
  // en økt på hver – bare de som godtar den får denne grant-en; de andre beholder sin egen.
  const cur = lsGet(CLOUD_KEY, null), mine = new Set();
  if (cur && cur.refresh_token) {
    if (out.length === 1) mine.add(out[0].homeyId);
    else for (const h of out) { try { await withTimeout(homeySession({ ...h, grant: { ...cur } }), 9000, 'tidsavbrudd'); mine.add(h.homeyId); } catch (e) { /* ikke denne */ } }
  }
  out.forEach((h) => { const old = list.find((x) => x && x.homeyId === h.homeyId); h.grant = mine.has(h.homeyId) ? { ...cur } : (old && old.grant) || null; });
  // Behold en API-nøkkel brukeren har lagt til på en konto-Homey (gir tilgang til apper, se kiHomeySteder.nokkel)
  out.forEach((h) => {
    // Lagt til med API-nøkkel: behold oppføringen, men ta navnet fra kontoen (ellers står den som «Homey» i «Bytt sted»)
    const k = list.find((x) => x && x.homeyId === h.homeyId && x.kind === 'key');
    if (k) { if (h.name && k.name !== h.name) { remember({ ...k, name: h.name }); const a = lsGet(AUTH_KEY, null); if (a && a.homeyId === h.homeyId) lsSet(AUTH_KEY, { ...a, name: h.name }); } return; }
    const old = list.find((x) => x && x.homeyId === h.homeyId); remember(old && old.key ? { ...h, key: old.key } : h);
  });
  // Konto-Homeyer fra tidligere innlogginger som denne ikke ser, står fortsatt i lista (med sin egen grant)
  // Fiks 70.10: lista krymper aldri av en innlogging – alle Homeyene appen kjente fra før er med (også API-nøkkel)
  out.push(...homeys().filter((x) => !out.some((h) => h.homeyId === x.homeyId)));
  // granted = Homeyene denne innloggingen ga tilgang til; again = de var logget inn fra før (Athom valgte samme Homey)
  const granted = [...mine];
  return { granted, again: granted.filter((id) => before.has(id)), added: granted.filter((id) => !before.has(id)), user: me ? { name: me.firstname ? me.firstname + (me.lastname ? ' ' + me.lastname : '') : me.fullname || me.email || '', avatar: me.avatar && (me.avatar.small || me.avatar.medium) } : null, homeys: out };
}
// Økt på én Homey: delegerings-token fra kontoen → POST /api/manager/users/login på Homeyen → økt-token (Bearer)
async function cloudSession(a) {
  // Konto-Homey med egen API-nøkkel: nøkkelen er økta (Web API-klienter får bare homey.app.readonly – nøkkelen kan ha «Apper»)
  if (a.key) { const n = { ...a, token: a.key, url: await pickUrl(a) }; lsSet(AUTH_KEY, n); remember(n); return n; }
  const { token, url, grant } = await homeySession(a);
  const n = { ...a, token, url, ...(grant ? { grant } : {}) };
  lsSet(AUTH_KEY, n);
  remember(n);
  return n;
}
// Delegerings-token (med Homeyens egen innlogging, ellers den siste) → økt på Homeyen
async function homeySession(a) {
  const g = a.grant ? { ...a.grant } : null;
  const jwt = await athom('POST', '/delegation/token?audience=homey', {}, g);
  const url = await pickUrl(a);
  const r = await withTimeout(fetch(url + '/api/manager/users/login', { method: 'POST', headers: { 'Content-Type': 'application/json', Accept: 'application/json' }, body: JSON.stringify({ token: jwt }) }), 15000, 'Homey svarer ikke');
  if (!r.ok) { if (r.status === 401 || r.status === 403) throw new InvalidAuth('Homey godtok ikke kontoen'); throw new Error('HTTP ' + r.status); }
  const tx = await r.text();
  let token = tx; try { token = JSON.parse(tx); } catch (e) { /* ren tekst */ }
  if (!token) throw new Error('Homey ga ingen økt');
  return { token: String(token), url, grant: g };
}
// Fiks 70.29: økt på en ANNEN lagret Homey uten å bytte aktiv Homey (lagrer ingenting) – for Tesla fra «Oslo»
async function sideSession(h) {
  if (h.kind === 'cloud' && !h.key) { const s = await homeySession(h); return { url: s.url, token: s.token }; }
  return { url: await pickUrl(h), token: h.key || h.token };
}
export async function cloudUse(homeyId) {
  const h = useHomey(homeyId);
  if (!h) throw new Error('Ukjent Homey');
  return h.kind === 'cloud' ? cloudSession(h) : h;
}

/* ───────────── Oversettelse Homey → HA ───────────── */

const slug = (s) => String(s || '').toLowerCase().replace(/æ/g, 'ae').replace(/[øö]/g, 'o').replace(/[åä]/g, 'a').normalize('NFKD').replace(/[̀-ͯ]/g, '')
  .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'x';
// { latitude, longitude } fra Homeys geolocation-svar (direkte, { value } eller { location }), HA-attributter eller cache
const geoOf = (g) => {
  const x = g && typeof g === 'object' ? (g.value && typeof g.value === 'object' ? g.value : g.location && typeof g.location === 'object' ? g.location : g) : null;
  const la = x && Number(x.latitude != null ? x.latitude : x.lat), lo = x && Number(x.longitude != null ? x.longitude : x.lon != null ? x.lon : x.lng);
  return x && isFinite(la) && isFinite(lo) && !(la === 0 && lo === 0) ? { latitude: la, longitude: lo } : null;
};
const vals = (o) => (Array.isArray(o) ? o : Object.values(o || {}));
// Fiks 70.61: KI Vann fra Homey-tillegg (prefiks + kategoriene i kontrakten)
const VANN_P = 'sensor.hjemme_';
const VANN_KAT = [['dusj', 'Dusj'], ['toalett', 'Toalett'], ['handvask', 'Håndvask'], ['oppvask_og_matlaging', 'Oppvask og matlaging'], ['vaskemaskin', 'Vaskemaskin'], ['oppvaskmaskin', 'Oppvaskmaskin'], ['utendors', 'Utendørs'], ['basis_og_udefinert', 'Basis og udefinert']];
// Døgnstatistikk for en KI Vann-sensor fra arkivet (dager[]) + i dag
const vannStat = (VN, eid, start, end) => {
  const k = eid.slice(VANN_P.length).replace(/_i_dag$/, '');
  const tot = k === 'vann', kat = VANN_KAT.some(([x]) => x === k);
  if (!VN || (!tot && !kat) || !/_i_dag$/.test(eid)) return null;
  const dager = (VN.dager || []).concat(VN.i_dag && VN.i_dag.id ? [{ id: VN.i_dag.id, total: VN.i_dag.total, kat: VN.i_dag.kat }] : []);
  return dager.map((g) => { const t = new Date(g.id + 'T00:00:00').valueOf(), v = Number(tot ? g.total : (g.kat || {})[k]) || 0; return { start: t, end: t + 86400000, change: v, max: v, state: v, sum: v, mean: v, min: 0 }; }).filter((r) => r.end > start && r.start <= end);
};
const iso = (t) => { const d = t ? new Date(t) : null; return d && !isNaN(d) ? d.toISOString() : new Date(0).toISOString(); };

const ZONE_ICON = {
  home: 'mdi:home', livingRoom: 'mdi:sofa', kitchen: 'mdi:stove', diningRoom: 'mdi:silverware-fork-knife', bedroomSingle: 'mdi:bed-single',
  bedroomDouble: 'mdi:bed-king', bedroomKids: 'mdi:teddy-bear', bedroom: 'mdi:bed', bathroom: 'mdi:shower', toilet: 'mdi:toilet',
  garden: 'mdi:flower', garage: 'mdi:garage', office: 'mdi:desk', hallway: 'mdi:door-open', stairs: 'mdi:stairs', laundryRoom: 'mdi:washing-machine',
  attic: 'mdi:home-roof', basement: 'mdi:home-floor-negative-1', groundFloor: 'mdi:home-floor-g', firstFloor: 'mdi:home-floor-1',
  secondFloor: 'mdi:home-floor-2', topFloor: 'mdi:home-floor-3', gym: 'mdi:dumbbell', pool: 'mdi:pool', terrace: 'mdi:deck', shed: 'mdi:barn',
  entrance: 'mdi:door', door: 'mdi:door', closet: 'mdi:wardrobe', cinema: 'mdi:theater', gameRoom: 'mdi:controller', bar: 'mdi:glass-cocktail',
  studio: 'mdi:palette', workshop: 'mdi:tools', driveway: 'mdi:road-variant', frontyard: 'mdi:tree', backyard: 'mdi:tree',
};

// measure_*/meter_* → sensor, alarm_* → binary_sensor (device_class, enhet, kategori)
const SENSOR = {
  measure_temperature: ['temperature', '°C'], measure_humidity: ['humidity', '%'], measure_power: ['power', 'W'], measure_voltage: ['voltage', 'V'],
  measure_current: ['current', 'A'], measure_battery: ['battery', '%', 'diagnostic'], measure_luminance: ['illuminance', 'lx'], measure_co2: ['carbon_dioxide', 'ppm'],
  measure_co: ['carbon_monoxide', 'ppm'], measure_pressure: ['pressure', 'hPa'], measure_noise: ['sound_pressure', 'dB'], measure_pm25: ['pm25', 'µg/m³'],
  measure_pm10: ['pm10', 'µg/m³'], measure_pm1: ['pm1', 'µg/m³'], measure_rain: ['precipitation_intensity', 'mm/h'], measure_ultraviolet: ['', 'UV'],
  measure_wind_strength: ['wind_speed', 'km/h'], measure_gust_strength: ['wind_speed', 'km/h'], measure_wind_angle: ['', '°'], measure_gust_angle: ['', '°'],
  measure_water: ['volume_flow_rate', 'L/min'], measure_tvoc: ['volatile_organic_compounds', 'ppb'], measure_signal_strength: ['signal_strength', 'dBm', 'diagnostic'],
  meter_power: ['energy', 'kWh', null, 'total_increasing'], meter_gas: ['gas', 'm³', null, 'total_increasing'], meter_water: ['water', 'm³', null, 'total_increasing'],
  meter_rain: ['precipitation', 'mm', null, 'total_increasing'],
};
const BINARY = {
  alarm_motion: 'motion', alarm_contact: 'door', alarm_smoke: 'smoke', alarm_water: 'moisture', alarm_tamper: 'tamper', alarm_battery: 'battery',
  alarm_co: 'carbon_monoxide', alarm_co2: 'gas', alarm_heat: 'heat', alarm_fire: 'smoke', alarm_gas: 'gas', alarm_pm25: 'problem', alarm_generic: 'problem',
  alarm_vibration: 'vibration', alarm_occupancy: 'occupancy', alarm_presence: 'presence', alarm_night: 'light', alarm_connectivity: 'connectivity',
};
const DIAG = new Set(['alarm_battery', 'alarm_tamper', 'measure_battery', 'measure_signal_strength', 'alarm_connectivity']);
// HA-navn på sensorene (entity_id-endelse), så autokonfigen finner f.eks. sensor.<rom>_temperature
const SUFFIX = { measure_luminance: 'illuminance', meter_power: 'energy', measure_noise: 'noise', alarm_contact: 'contact' };

// Standard-capabilities som allerede har en egen oversettelse (resten går til den generiske i buildModel)
const STD_CAP = /^(onoff|dim|light_(hue|saturation|temperature|mode)|target_temperature|thermostat_mode|windowcoverings_\w+|garagedoor_closed|locked|homealarm_state|vacuumcleaner_state|speaker_\w+|volume_\w+|channel_\w+)$/;
const KI_ENERGI_APP = /ki.?energi|kienergi/i;
const ALARM_APP = /^no\.kristo\.alarm$/;
const RENO_APP = /^no\.norkart\.renovasjon$/; // Fiks 70.49: Min Renovasjon (Norkart) – Tømmekalender-enheten med dato per avfallstype
// «tor. 18. des.» / «Thu 18 Dec» / «18. des.» → neste slike dato (i år, ellers neste år), lokal midnatt; null hvis ukjent
const RENO_MND = { jan: 0, feb: 1, mar: 2, apr: 3, mai: 4, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, okt: 9, oct: 9, nov: 10, des: 11, dec: 11 };
export const renoDato = (v, now) => {
  const m = String(v || '').toLowerCase().match(/(\d{1,2})\.?\s*([a-zæøå]{3})/);
  if (!m || RENO_MND[m[2]] == null) return null;
  const t0 = new Date(now || Date.now()); t0.setHours(0, 0, 0, 0);
  let d = new Date(t0.getFullYear(), RENO_MND[m[2]], Number(m[1]));
  if (d.getTime() < t0.getTime() - 864e5) d = new Date(t0.getFullYear() + 1, RENO_MND[m[2]], Number(m[1]));
  return d;
};
const NATT_APP = /^no\.kristo\.nattmodus$/; // Fiks 70.25: Nattmodus-appen (homey-apps/nattmodus)
// Fiks 70.21: KI Energi-innstillinger ↔ HA-hjelperne Klima bruker: [entitet, kilde, felt, type, navn, min, maks, steg, enhet]
const KI_SETT = [
  ['input_number.ki_maks_time_kwh', 'motor', 'maksTimeKwh', 'num', 'Absolutt timegrense', 1, 25, 0.1, 'kWh'],
  ['input_number.ki_min_time_kwh', 'motor', 'minTimeKwh', 'num', 'Laveste timegrense', 1, 20, 0.1, 'kWh'],
  ['input_number.ki_reserve_topp_kwh', 'motor', 'reserveToppKwh', 'num', 'Reserve mot neste trinn', 0, 3, 0.05, 'kWh'],
  ['input_number.ki_reserve_uregulert_kwh', 'motor', 'reserveUregulertKw', 'num', 'Reserve uregulert', 0, 5, 0.05, 'kWh'],
  ['input_number.ki_mal_trinn_kw', 'motor', 'maalTrinnKw', 'num', 'Ønsket trinn: snitt under', 0, 25, 0.5, 'kW'],
  ['input_number.ki_shed_gulv_maks', 'motor', 'shedGulvMaks', 'num', 'Maks senking gulvvarme', 0, 6, 0.5, '°C'],
  ['input_number.ki_shed_panel_maks', 'motor', 'shedPanelMaks', 'num', 'Maks senking panelovn', 0, 6, 0.5, '°C'],
  ['input_datetime.ki_tid_dag_start', 'motor', 'dagStart', 'time', 'Dag starter'],
  ['input_datetime.ki_tid_natt_start', 'motor', 'nattStart', 'time', 'Natt starter'],
  ['input_boolean.ki_prediktiv_forvarming', 'motor', 'planAktiv', 'bool', 'Prediktiv forvarming'],
  ['input_number.ki_temp_helg', 'hus', 'borteTempPanel', 'num', 'Borte panelovn', 5, 25, 0.5, '°C'],
  ['input_number.ki_temp_helg_gulvvarme', 'hus', 'borteTempGulv', 'num', 'Borte gulv', 5, 28, 0.5, '°C'],
  ['input_number.ki_temp_helg_bad', 'hus', 'borteTempBad', 'num', 'Borte bad', 5, 30, 0.5, '°C'],
  ['input_number.ki_vvb_intervall_dager', 'hus', 'vvb.intervallDager', 'num', 'Ønsket legionellaintervall', 1, 14, 1, 'd'],
  ['input_number.ki_vvb_maks_dager', 'hus', 'vvb.maksDager', 'num', 'Hard legionellafrist', 1, 21, 1, 'd'],
  ['input_datetime.ki_vvb_vindu_start', 'hus', 'vvb.vinduStart', 'time', 'Vindu starter'],
  ['input_datetime.ki_vvb_klar_innen', 'hus', 'vvb.klarInnen', 'time', 'Ferdig innen'],
  // Fiks 70.37: resten av berederens og håndklevarmerens innstillinger (KI Energi /husinnstillinger → vvb / hanklevarmer)
  ['input_boolean.ki_vvb_prisstyring', 'hus', 'vvb.prisstyring', 'bool', 'Prisstyring'],
  ['input_boolean.ki_vvb_alltid_pa', 'hus', 'vvb.alltidPa', 'bool', 'Alltid på'],
  ['input_boolean.ki_vvb_folg_spotpris', 'hus', 'vvb.folgSpotpris', 'bool', 'Følg spotpris'],
  ['input_boolean.ki_vvb_legionella_aktiv', 'hus', 'vvb.legionellaAktiv', 'bool', 'Legionellasikring'],
  ['input_number.vvb_billigste_timer_dogn', 'hus', 'vvb.billigsteTimer', 'num', 'Antall billige timer', 0, 24, 1, 't'],
  ['input_number.ki_vvb_metning_minutter', 'hus', 'vvb.metningMinutter', 'num', 'Metning etter', 1, 60, 1, 'min'],
  ['input_number.ki_vvb_metning_terskel_w', 'hus', 'vvb.terskelW', 'num', 'Metningsterskel', 10, 1000, 10, 'W'],
  ['input_number.ki_vvb_maks_min_uten_effekt', 'hus', 'vvb.maksMinUtenEffekt', 'num', 'Maks minutter uten effekt', 1, 60, 1, 'min'],
  ['input_number.ki_vvb_maks_oppvarming_min', 'hus', 'vvb.maksOppvarmingMin', 'num', 'Maks oppvarmingstid', 30, 1440, 10, 'min'],
  ['input_number.ki_vvb_effekt_kw', 'hus', 'vvb.nominellKw', 'num', 'Berederens effekt', 0.5, 6, 0.1, 'kW'],
  ['input_boolean.ki_styr_hanklevarmer', 'hus', 'hanklevarmer.styr', 'bool', 'KI styrer håndklevarmeren'],
  ['input_datetime.ki_hanklevarmer_morgen_start', 'hus', 'hanklevarmer.morgenStart', 'time', 'Morgen fra'],
  ['input_datetime.ki_hanklevarmer_morgen_slutt', 'hus', 'hanklevarmer.morgenSlutt', 'time', 'Morgen til'],
  ['input_datetime.ki_hanklevarmer_kveld_start', 'hus', 'hanklevarmer.kveldStart', 'time', 'Kveld fra'],
  ['input_datetime.ki_hanklevarmer_kveld_slutt', 'hus', 'hanklevarmer.kveldSlutt', 'time', 'Kveld til'],
  ['input_number.ki_hanklevarmer_fukt_minutter', 'hus', 'hanklevarmer.etterMin', 'num', 'På etter badet', 10, 240, 5, 'min'],
  // Fiks 70.26: KI Energi-appens egne varslingsvalg (husinnstillinger.varsler) → brytere i Innstillinger → Strøm (platform ki_energi,
  // ID med «varsel»). Appen varsler alltid om legionella, bereder ikke klar, feil, borte/hjemme – de har ingen bryter.
  ['input_boolean.ki_varsel_hjemkomst', 'hus', 'varsler.hjemkomst', 'bool', 'Hjemkomst'],
  ['input_boolean.ki_varsel_helgesporsmal', 'hus', 'varsler.helg', 'bool', 'Helgespørsmål'],
  ['input_boolean.ki_varsel_ferie', 'hus', 'varsler.ferie', 'bool', 'Ferie'],
  ['input_boolean.ki_helgemodus', 'husdata', 'borte', 'bool', 'Bortemodus'],
  // Fiks 70.64: Klima-modusene KI Energi-appen har (/hus): hjemkomst satt = forvarming til et tidspunkt, ferie = borte uten fast hjemkomst
  ['input_boolean.ki_hjemkomst_aktiv', 'husdata', 'hjemkomst', 'bool', 'Hjemkomst'],
  ['input_boolean.ki_ferie', 'husdata', 'ferie', 'bool', 'Ferie'],
];
const kiT2 = (no, en) => (typeof window !== 'undefined' && window.kiT ? window.kiT(no, en) : no);
const ZAPTEC_APP = /^com\.zaptec$/; // Fiks 70.38: Zaptec-laderen (Go, Go 2, Home, Pro)
const ROBOROCK_APP = /roborock/i; // be.functor.roborock (og andre Roborock-apper)
// Fiks 70.56: Info/vedlikehold for støvsugeren – appens egne capabilities (navn varierer mellom apper/versjoner) får
// HA-Roborock-navnene som kortet finner selv: sensor.<robot>_total_cleaning_area/_time/_count og _<del>_time_left (timer).
// «Brukt»-tellere (work time/used) blir «igjen» = levetid − brukt. Prosent lar kortet regne om med levetiden.
export const VAC_LIFE = { main_brush: 300, side_brush: 200, filter: 150, sensor: 30 };
export function vacKey(c, title) {
  const t = (String(c) + ' ' + String(title || '')).toLowerCase().replace(/[^a-z0-9æøå²]+/g, ' ');
  const used = /\b(work|used|brukt|worked)\b/.test(t);
  const part = /main brush|mainbrush|hoved ?b[øo]rste|roller|rull/.test(t) ? 'main_brush' : /side brush|sidebrush|side ?b[øo]rste/.test(t) ? 'side_brush'
    : /filter/.test(t) ? 'filter' : /sensor|dirty/.test(t) && !/battery|batteri/.test(t) ? 'sensor' : null;
  if (part) return { key: part + '_time_left', part, used };
  if (/area|areal|m2|m²/.test(t) && !/zone|sone|current|last|siste|naa|nå/.test(t)) return { key: 'total_cleaning_area' };
  if (/count|antall|times|ganger|records/.test(t) && /clean|reng|vask|total/.test(t)) return { key: 'total_cleaning_count' };
  if (/time|duration|tid|varighet/.test(t) && /total|clean|reng|vask/.test(t) && !/left|remain|igjen|current|last|siste/.test(t)) return { key: 'total_cleaning_time' };
  return null;
}
// Verdi + enhet i kortets form. Uten enhet: store tall er sekunder (areal: mm²/cm²)
export function vacVal(k, v, units) {
  let u = String(units || '').trim();
  if (k.key === 'total_cleaning_area') { if (!u || /mm/.test(u)) { if (v > 1e6) v = v / 1e6; else if (v > 1e5) v = v / 1e4; } return [Math.round(v * 10) / 10, 'm²']; }
  if (k.key === 'total_cleaning_count') return [v, u || undefined];
  if (/^%$/.test(u)) return [v, '%'];
  const uu = u.toLowerCase(), toH = /^(s|sec|sek|seconds?)$/.test(uu) || (!uu && v > 2000) ? v / 3600 : /^(m|min|minutes?|minutter)$/.test(uu) ? v / 60 : /^(d|days?|dager)$/.test(uu) ? v * 24 : v;
  if (k.key === 'total_cleaning_time') return [Math.round(toH * 60), 'min'];
  const h = k.used ? Math.max(0, VAC_LIFE[k.part] - toH) : toH;
  return [Math.round(h * 10) / 10, 'h'];
}
// Fiks 70.59: Ajax Security (com.ajax.security) – huben er alarmpanelet; tilstand fra homealarm_state eller appens
// sikkerhetsmodus-capability, styring via hubens flowkort (Arm i borte-modus / nattmodus / Deaktiver)
const AJAX_APP = /^com\.ajax\.security$/i;
const AJAX_MODE = /security_?mode|arm(ed|ing)?_?(state|mode|status)|alarm_?mode|night_?mode|sikkerhetsmodus/i;
export const isAjaxHub = (d) => !!d && AJAX_APP.test(appOf(d)) && (Object.keys(d.capabilitiesObj || {}).includes('homealarm_state') || (d.capabilities || []).includes('homealarm_state')
  || /hub/i.test(String(d.driverId || '') + ' ' + String(d.driverUri || '')) || Object.keys(d.capabilitiesObj || {}).some((c) => AJAX_MODE.test(c)));
// Ajax-modus (tekst/enum fra appen) → HA-tilstand
export const ajaxState = (x) => { const t = String(x == null ? '' : x).toLowerCase(); if (!t) return null;
  if (/trigger|alarm(?![ _]?mode)|utl[øo]st/.test(t) && !/disarm|armed|night/.test(t)) return 'triggered';
  if (/disarm|deaktiv|^av$|^off$|unarm|ikke/.test(t)) return 'disarmed';
  if (/night|natt|partial|delvis|home|hjemme|perimeter|stay/.test(t)) return 'armed_night';
  if (/\barm|away|borte|aktiv|^on$|^p[åa]$/.test(t)) return 'armed_away'; return null; };
const APPLE_APP = /basmilius\.apple/i; // Apple TV & HomePod (com.basmilius.apple)
const UNIFI_APP = /unifiprotect|ubnt/i; // UniFi Protect (com.ubnt.unifiprotect)
// Kameraer i personvern-modus: { <enhets-id>: forrige opptaksmodus } (lokalt på enheten – appen har ingen slik tilstand)
const camPriv = () => { try { return JSON.parse(localStorage.getItem('ki-cam-priv') || '{}') || {}; } catch (e) { return {}; } };
// Fiks 70.68: status-LED på UniFi-kameraene – appen har bare handlingskortet (ingen lesbar tilstand), så valget huskes her
const camLed = () => { try { return JSON.parse(localStorage.getItem('ki-cam-led') || '{}') || {}; } catch (e) { return {}; } };
const camLedSet = (o) => { try { localStorage.setItem('ki-cam-led', JSON.stringify(o)); } catch (e) { /* privat nettleser */ } };
const camPrivSet = (o) => { try { localStorage.setItem('ki-cam-priv', JSON.stringify(o)); } catch (e) { /* privat nettleser */ } };
// Innendørs kamera: sonen/navnet er ikke ute (hage, inngang, carport …)
const UTE = /ute|utend|hage|garden|outdoor|inngang|entr[eé]|front|bakgård|bakside|carport|garasje|innkjørsel|innkjorsel|driveway|gate|veranda|terrasse|balkong|platting|tak\b|fasade|port\b|dørklokke|ringeklokke|doorbell/i;
const isInneOf = (raw, d) => !UTE.test(String(d.name || '') + ' ' + String((((raw && raw.zones) || {})[d.zone] || {}).name || ''));
const TESLA_APP = /^com\.tesla\.car$|tesla/i; // Tesla Car & Energy (com.tesla.car)
// Fiks 70.29: Teslaen via Homey Link (enhetene speilet fra en annen Homey) har ikke appens ID, men de samme capabilityene
// (ev. med appens prefiks «homey:app:com.tesla.car:…») – kjennes igjen på dem
const capKey = (c) => String(c).split(':').pop();
const TESLA_CAPS = new Set(['car_doors_locked', 'car_sentry_mode', 'car_shift_state', 'meter_car_odo', 'measure_soc_range_estimated', 'charging_port_cable', 'car_trunk_front', 'car_trunk_rear', 'climate_window_vent', 'climate_defrost', 'measure_charge_limit_soc', 'car_state', 'measure_location_distance_from_home', 'measure_climate_temperature_in', 'measure_car_drive_speed']);
export const isTesla = (d) => !!d && (TESLA_APP.test(appOf(d)) || Object.keys(d.capabilitiesObj || {}).some((c) => TESLA_CAPS.has(capKey(c))));
// Fiks 70.11: app-ID fra «homey:app:<appId>[:driver]». Noen API-svar har bare drivernavnet i driverId (f.eks.
// «motor») og app-ID-en i driverUri/ownerUri – da må de også leses (ellers ble KI Energi aldri funnet)
const appOf = (d) => { for (const x of [d.driverId, d.driverUri, d.ownerUri]) { const m = /^homey:app:([^:]+)/.exec(String(x || '')); if (m) return m[1]; } return ''; };
const COVER_CLASS = { curtain: 'curtain', blinds: 'blind', sunshade: 'awning', windowcoverings: 'shade', garagedoor: 'garage', door: 'door', gate: 'gate', shutterblinds: 'shutter' };

// Hoved-domenet til en enhet (én hovedentitet per enhet, resten blir sensorer/ekstra brytere)
export function primaryDomain(d) {
  const caps = d.capabilities || Object.keys(d.capabilitiesObj || {}), c = d.class, has = (x) => caps.includes(x);
  if (has('windowcoverings_set') || has('windowcoverings_state') || has('garagedoor_closed') || has('windowcoverings_closed')) return 'cover';
  if (has('locked')) return 'lock';
  if (has('homealarm_state')) return 'alarm_control_panel';
  if (isAjaxHub(d)) return 'alarm_control_panel'; // Fiks 70.59
  if (has('vacuumcleaner_state') || c === 'vacuumcleaner') return 'vacuum';
  if (ROBOROCK_APP.test(appOf(d)) && (has('onoff') || caps.some((x) => /state|status|clean|dock/i.test(x)))) return 'vacuum'; // Fiks 70.21: Roborock-appen
  // Fiks 70.57: Apple TV/HomePod fra Apple-appen er alltid mediaspillere (også uten speaker_playing), og settopbox/tv uten
  // onoff/volum (f.eks. Apple TV med volum fra TV-en) blir mediaspiller i stedet for å falle bort
  if (APPLE_APP.test(appOf(d)) && caps.some((x) => /^(speaker_|remote_|onoff$|volume_)/.test(x))) return 'media_player';
  if (has('speaker_playing') || ((c === 'speaker' || c === 'tv' || c === 'settopbox' || c === 'amplifier' || c === 'mediaplayer') && (has('onoff') || has('volume_set') || caps.some((x) => /^(speaker_|remote_|volume_)/.test(x))))) return 'media_player';
  if (has('target_temperature')) return 'climate';
  if (c === 'light' && (has('onoff') || has('dim'))) return 'light';
  if (has('light_hue') || has('light_temperature')) return 'light';
  if (c === 'fan' && has('onoff')) return 'fan';
  if (has('onoff')) return 'switch';
  if (has('button') && !caps.some((x) => /^(measure|meter|alarm)_/.test(x))) return 'button';
  return null;
}

// ID-ene skal være stabile (oppsett i ki-store peker på dem), selv om navn endres: lagres per Homey-ID
function allocator(saved) {
  const taken = new Set();
  return {
    taken,
    get(key, wanted) {
      const prev = saved[key];
      if (prev && !taken.has(prev)) { taken.add(prev); return prev; }
      let id = wanted, n = 2;
      while (taken.has(id)) id = wanted + '_' + n++;
      taken.add(id); saved[key] = id;
      return id;
    },
  };
}

const kelvinOf = (t) => Math.round(6500 - Math.max(0, Math.min(1, t)) * 4300); // Homey: 0 = kald, 1 = varm
const tempOf = (k) => Math.max(0, Math.min(1, (6500 - k) / 4300));
function hsToRgb(h, s) { s /= 100; const f = (n) => { const k = (n + h / 60) % 6; return Math.round(255 * (1 - s * Math.max(0, Math.min(k, 4 - k, 1)))); }; return [f(5), f(3), f(1)]; }
function rgbToHs(r, g, b) {
  r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn; let h = 0;
  if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [Math.round(((h * 60) + 360) % 360), Math.round(mx ? (d / mx) * 100 : 0)];
}

// met.no symbolkoder → HA-værtilstander (samme som HAs met-integrasjon)
export function metCondition(sym) {
  const s = String(sym || '').replace(/_(day|night|polartwilight)$/, '');
  const night = /_night$/.test(sym || '');
  if (s === 'clearsky') return night ? 'clear-night' : 'sunny';
  if (s === 'fair' || s === 'partlycloudy') return 'partlycloudy';
  if (s === 'cloudy') return 'cloudy';
  if (s === 'fog') return 'fog';
  if (/thunder/.test(s)) return 'lightning-rainy';
  if (/sleet/.test(s)) return 'snowy-rainy';
  if (/snow/.test(s)) return 'snowy';
  if (s === 'heavyrain' || s === 'heavyrainshowers') return 'pouring';
  if (/rain/.test(s)) return 'rainy';
  return 'cloudy';
}

// Solberegning (forenklet SunCalc): opp/ned og høyde over horisonten
const RAD = Math.PI / 180, DAY = 864e5, J1970 = 2440588, J2000 = 2451545, OBL = RAD * 23.4397, J0 = 0.0009;
const toDays = (d) => d.valueOf() / DAY - 0.5 + J1970 - J2000;
const fromJ = (j) => new Date((j + 0.5 - J1970) * DAY);
const meanAnom = (d) => RAD * (357.5291 + 0.98560028 * d);
const eclLong = (M) => M + RAD * (1.9148 * Math.sin(M) + 0.02 * Math.sin(2 * M) + 0.0003 * Math.sin(3 * M)) + RAD * 102.9372 + Math.PI;
const decl = (L) => Math.asin(Math.sin(OBL) * Math.sin(L));
function sunTimes(date, lat, lng) {
  const lw = RAD * -lng, phi = RAD * lat, n = Math.round(toDays(date) - J0 - lw / (2 * Math.PI)), ds = J0 + lw / (2 * Math.PI) + n;
  const M = meanAnom(ds), L = eclLong(M), dec = decl(L), noon = J2000 + ds + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  const cw = (Math.sin(-0.833 * RAD) - Math.sin(phi) * Math.sin(dec)) / (Math.cos(phi) * Math.cos(dec));
  if (cw < -1 || cw > 1) return null; // midnattssol / mørketid
  const set = J2000 + J0 + (Math.acos(cw) + lw) / (2 * Math.PI) + n + 0.0053 * Math.sin(M) - 0.0069 * Math.sin(2 * L);
  return { rise: fromJ(noon - (set - noon)), set: fromJ(set), noon: fromJ(noon) };
}
function sunElevation(date, lat, lng) {
  const lw = RAD * -lng, phi = RAD * lat, d = toDays(date), L = eclLong(meanAnom(d)), dec = decl(L);
  const ra = Math.atan2(Math.sin(L) * Math.cos(OBL), Math.cos(L)), H = RAD * (280.16 + 360.9856235 * d) - lw - ra;
  return Math.asin(Math.sin(phi) * Math.sin(dec) + Math.cos(phi) * Math.cos(dec) * Math.cos(H)) / RAD;
}
export function sunState(now, lat, lng) {
  if (lat == null || lng == null) return null;
  const el = sunElevation(now, lat, lng);
  const next = (k) => { for (let i = 0; i < 3; i++) { const t = sunTimes(new Date(now.valueOf() + i * DAY), lat, lng); if (t && t[k] > now) return t[k].toISOString(); } return null; };
  const later = sunElevation(new Date(now.valueOf() + 6e5), lat, lng);
  return {
    entity_id: 'sun.sun', state: el > -0.833 ? 'above_horizon' : 'below_horizon',
    attributes: { next_rising: next('rise'), next_setting: next('set'), next_noon: next('noon'), elevation: Math.round(el * 100) / 100, rising: later > el, friendly_name: 'Sol' },
    last_changed: now.toISOString(), last_updated: now.toISOString(),
  };
}

// met.no locationforecast/compact → weather.home + prognoser (timevis og daglig)
export function metWeather(j, now) {
  const ts = (j && j.properties && j.properties.timeseries) || [];
  if (!ts.length) return null;
  const at = (i) => ts[i].data || {};
  const cur = at(0).instant && at(0).instant.details || {};
  const sym = (d) => (d.next_1_hours || d.next_6_hours || d.next_12_hours || {}).summary;
  const prec = (d) => ((d.next_1_hours || d.next_6_hours || {}).details || {}).precipitation_amount;
  const kmh = (v) => (v == null ? undefined : Math.round(v * 36) / 10);
  const hourly = ts.filter((t) => t.data.next_1_hours).slice(0, 48).map((t) => {
    const d = t.data.instant.details || {};
    return { datetime: t.time, condition: metCondition(sym(t.data) && sym(t.data).symbol_code), temperature: d.air_temperature, precipitation: prec(t.data) || 0,
      wind_speed: kmh(d.wind_speed), wind_bearing: d.wind_from_direction, humidity: d.relative_humidity, cloud_coverage: d.cloud_area_fraction };
  });
  const days = new Map();
  ts.forEach((t) => {
    const dt = new Date(t.time), key = dt.toLocaleDateString('sv-SE');
    const d = t.data.instant.details || {};
    let o = days.get(key);
    if (!o) { o = { datetime: t.time, temps: [], prec: 0, sym: null, wind: 0, bearing: d.wind_from_direction }; days.set(key, o); }
    if (d.air_temperature != null) o.temps.push(d.air_temperature);
    const h = dt.getHours();
    if (t.data.next_1_hours) o.prec += prec(t.data) || 0;
    else if (t.data.next_6_hours && h % 6 === 0) o.prec += prec(t.data) || 0;
    if (!o.sym || (h >= 11 && h <= 13)) { const s = sym(t.data); if (s) o.sym = s.symbol_code; }
    o.wind = Math.max(o.wind, d.wind_speed || 0);
  });
  const daily = [...days.values()].filter((o) => o.temps.length).slice(0, 10).map((o) => ({
    datetime: o.datetime, condition: metCondition(o.sym), temperature: Math.max(...o.temps), templow: Math.min(...o.temps),
    precipitation: Math.round(o.prec * 10) / 10, wind_speed: kmh(o.wind), wind_bearing: o.bearing,
  }));
  const s = sym(at(0));
  return {
    state: {
      entity_id: 'weather.home', state: metCondition(s && s.symbol_code),
      attributes: {
        temperature: cur.air_temperature, humidity: cur.relative_humidity, pressure: cur.air_pressure_at_sea_level, wind_speed: kmh(cur.wind_speed),
        wind_bearing: cur.wind_from_direction, cloud_coverage: cur.cloud_area_fraction, dew_point: cur.dew_point_temperature, uv_index: cur.ultraviolet_index_clear_sky,
        temperature_unit: '°C', pressure_unit: 'hPa', wind_speed_unit: 'km/h', visibility_unit: 'km', precipitation_unit: 'mm',
        attribution: 'Værdata fra Meteorologisk institutt (met.no)', friendly_name: 'Hjem', supported_features: 3,
      },
      last_changed: (now || new Date()).toISOString(), last_updated: (now || new Date()).toISOString(),
    },
    forecast: { hourly, daily },
  };
}

// Hele husmodellen fra rådataene. ids = lagret ID-kart (endres på stedet når nye ting dukker opp).
/* Fiks 70.23: Home Assistant brukes bare til posisjon – hvilken sone personene er i når Homey sier «borte».
   URL + langtidstoken ligger bare på denne enheten (localStorage). Homey avgjør hjemme/borte; HA gir sonen. */
const HAPOS_KEY = 'ki-ha-pos';
export function haPosCfg() { try { const c = JSON.parse(localStorage.getItem(HAPOS_KEY) || 'null'); return c && typeof c === 'object' ? c : {}; } catch (e) { return {}; } }
export function haPosSet(c) { try { if (!c || !c.url) localStorage.removeItem(HAPOS_KEY); else localStorage.setItem(HAPOS_KEY, JSON.stringify(c)); } catch (e) { /* privat modus */ } }
const fornavn = (s) => slug(String(s || '').trim().split(/\s+/)[0]);
// Homey-bruker → HA-person: valgt i Innstillinger (map), ellers samme navn / fornavn
export function haPersonFor(hp, u) {
  if (!hp || !hp.persons || !u) return null;
  const m = hp.map && hp.map[u.id];
  if (m === '-') return null;
  if (m) return hp.persons.find((p) => p.entity_id === m) || null;
  const n = slug(u.name), f = fornavn(u.name);
  return hp.persons.find((p) => slug((p.attributes || {}).friendly_name) === n) || hp.persons.find((p) => fornavn((p.attributes || {}).friendly_name) === f) || hp.persons.find((p) => p.entity_id === 'person.' + n) || null;
}

export function buildModel(raw, ids, now) {
  now = now || new Date();
  const A = allocator(ids || {});
  const states = {}, entities = {}, devices = {}, areas = {}, floors = {}, index = {};
  const zones = raw.zones || {}, zlist = vals(zones);
  const root = zlist.find((z) => !z.parent || !zones[z.parent]) || null;
  const kids = (id) => zlist.filter((z) => z.parent === id);
  const devs = vals(raw.devices);
  const devZones = new Set(devs.map((d) => d.zone));

  // Bilder fra Homey (/api/image/<id>, kamerabilder, albumbilder) → full adresse til Homeyen
  const absImg = (u) => (!u ? u : /^(https?:|data:|blob:)/.test(u) ? u : String(raw.url || '').replace(/\/$/, '') + (u[0] === '/' ? u : '/' + u));
  // Etasjer: soner rett under Hjem som selv har undersoner
  const zArea = {}, zFloor = {};
  const lvl = (name, i) => { const m = /(-?\d+)/.exec(name || ''); return m ? Number(m[1]) : i; };
  if (root) kids(root.id).forEach((z, i) => {
    if (!kids(z.id).length) return;
    const fid = A.get('f:' + z.id, slug(z.name));
    floors[fid] = { floor_id: fid, name: z.name, level: lvl(z.name, i), icon: ZONE_ICON[z.icon] || 'mdi:home-floor-' + Math.max(0, Math.min(3, lvl(z.name, i))), aliases: [] };
    zFloor[z.id] = fid;
  });
  const floorOf = (z) => { for (let n = z, k = 0; n && k < 12; n = zones[n.parent], k++) if (zFloor[n.id]) return zFloor[n.id]; return null; };
  zlist.forEach((z) => {
    const isRoot = root && z.id === root.id;
    if (isRoot && !devZones.has(z.id)) return;
    if (zFloor[z.id] && !devZones.has(z.id)) return; // ren etasje (ingen enheter rett i den)
    const aid = A.get('z:' + z.id, slug(z.name));
    areas[aid] = { area_id: aid, name: z.name, floor_id: isRoot ? null : floorOf(z), icon: ZONE_ICON[z.icon] || null, picture: null, aliases: [], labels: [], homey_zone: z.id };
    zArea[z.id] = aid;
  });

  const put = (eid, st, reg, ix) => { states[eid] = { entity_id: eid, ...st }; entities[eid] = { entity_id: eid, name: null, icon: null, platform: 'homey', entity_category: null, hidden: false, labels: [], translation_key: null, ...reg }; index[eid] = ix; };

  devs.forEach((d) => {
    const co = d.capabilitiesObj || {}, caps = d.capabilities || Object.keys(co), v = (c) => (co[c] ? co[c].value : undefined);
    const has = (c) => caps.includes(c) && co[c] !== undefined;
    const area = zArea[d.zone] || null, dn = d.name || 'Enhet', ds = slug(d.name);
    const unavail = d.available === false || d.ready === false;
    const lc = (list) => iso(Math.max(0, ...list.map((c) => (co[c] && co[c].lastUpdated ? new Date(co[c].lastUpdated).valueOf() : 0))) || null);
    devices[d.id] = { id: d.id, name: dn, name_by_user: null, area_id: area, manufacturer: (() => { const ap = appOf(d); return ap ? ((raw.apps && raw.apps[ap] && raw.apps[ap].name) || ap) : 'Homey'; })(), model: (() => { const m = String(d.driverId || '').split(':').pop() || d.class || ''; const t = m.replace(/[_-]+/g, ' ').trim(); return t ? t[0].toUpperCase() + t.slice(1) : ''; })(), via_device_id: null, entry_type: null, labels: [], homey_class: d.class };
    const reg = { device_id: d.id, area_id: area };
    const dom = primaryDomain(d);
    const S = (state) => (unavail ? 'unavailable' : state);
    let pcaps = [], vobj = ds; // vobj: støvsugerens objekt-ID (Fiks 70.56)
    if (dom) {
      const a = { friendly_name: dn }; let st = 'unknown';
      if (dom === 'light') {
        const on = has('onoff') ? !!v('onoff') : (v('dim') || 0) > 0;
        st = on ? 'on' : 'off';
        const modes = []; if (has('light_hue') && has('light_saturation')) modes.push('hs'); if (has('light_temperature')) modes.push('color_temp');
        if (!modes.length) modes.push(has('dim') ? 'brightness' : 'onoff');
        a.supported_color_modes = modes; a.supported_features = 0;
        if (has('light_temperature')) { a.min_color_temp_kelvin = 2200; a.max_color_temp_kelvin = 6500; a.min_mireds = 153; a.max_mireds = 455; }
        if (on) {
          a.brightness = has('dim') ? Math.round((v('dim') || 0) * 255) : 255;
          const mode = v('light_mode') === 'temperature' && has('light_temperature') ? 'color_temp' : v('light_mode') === 'color' && modes.includes('hs') ? 'hs' : modes[0];
          a.color_mode = mode;
          if (mode === 'hs') { a.hs_color = [Math.round((v('light_hue') || 0) * 360), Math.round((v('light_saturation') || 0) * 100)]; a.rgb_color = hsToRgb(a.hs_color[0], a.hs_color[1]); }
          if (mode === 'color_temp') { a.color_temp_kelvin = kelvinOf(v('light_temperature') || 0); a.color_temp = Math.round(1e6 / a.color_temp_kelvin); }
        } else { a.brightness = null; a.color_mode = null; }
        pcaps = ['onoff', 'dim', 'light_hue', 'light_saturation', 'light_temperature', 'light_mode'];
      } else if (dom === 'switch' || dom === 'fan') {
        st = v('onoff') ? 'on' : 'off';
        if (d.class === 'socket') a.device_class = 'outlet';
        if (dom === 'fan' && has('dim')) { a.percentage = Math.round((v('dim') || 0) * 100); a.percentage_step = 1; a.supported_features = 1 | 16 | 32; }
        pcaps = ['onoff', 'dim'];
      } else if (dom === 'climate') {
        const tm = co.thermostat_mode, modes = tm && Array.isArray(tm.values) ? tm.values.map((x) => x.id) : ['heat'];
        if (has('onoff') && !modes.includes('off')) modes.push('off');
        st = has('onoff') && v('onoff') === false ? 'off' : (has('thermostat_mode') && v('thermostat_mode')) || 'heat';
        const tt = co.target_temperature || {};
        Object.assign(a, { hvac_modes: modes, temperature: v('target_temperature'), current_temperature: v('measure_temperature'), current_humidity: v('measure_humidity'),
          min_temp: tt.min != null ? tt.min : 5, max_temp: tt.max != null ? tt.max : 35, target_temp_step: tt.step || 0.5, supported_features: 1 | (has('onoff') ? 384 : 0) });
        pcaps = ['target_temperature', 'thermostat_mode', 'onoff'];
      } else if (dom === 'cover') {
        a.device_class = COVER_CLASS[d.class] || (has('garagedoor_closed') ? 'garage' : 'shade');
        if (has('windowcoverings_set')) { const p = Math.round((v('windowcoverings_set') || 0) * 100); a.current_position = p; st = p > 0 ? 'open' : 'closed'; }
        else if (has('garagedoor_closed')) st = v('garagedoor_closed') ? 'closed' : 'open';
        else if (has('windowcoverings_closed')) st = v('windowcoverings_closed') ? 'closed' : 'open';
        else st = v('windowcoverings_state') === 'down' ? 'closed' : 'open';
        if (v('windowcoverings_state') === 'up' && st !== 'open') st = 'opening';
        if (has('windowcoverings_tilt_set')) a.current_tilt_position = Math.round((v('windowcoverings_tilt_set') || 0) * 100);
        a.supported_features = 1 | 2 | (has('windowcoverings_set') ? 4 : 0) | (has('windowcoverings_state') ? 8 : 0) | (has('windowcoverings_tilt_set') ? 128 : 0);
        pcaps = ['windowcoverings_set', 'windowcoverings_state', 'garagedoor_closed', 'windowcoverings_closed', 'windowcoverings_tilt_set'];
      } else if (dom === 'lock') {
        st = v('locked') ? 'locked' : 'unlocked'; a.supported_features = 0; pcaps = ['locked'];
      } else if (dom === 'alarm_control_panel') {
        const ajax = AJAX_APP.test(appOf(d)), amode = ajax && !has('homealarm_state') ? Object.keys(co).filter((k) => AJAX_MODE.test(k) && v(k) != null && typeof v(k) !== 'boolean').sort((x, y) => (/security|arm/i.test(y) ? 1 : 0) - (/security|arm/i.test(x) ? 1 : 0))[0] : null;
        st = amode ? ajaxState(v(amode)) || 'unknown' : { armed: 'armed_away', partially_armed: ajax ? 'armed_night' : 'armed_home', disarmed: 'disarmed' }[v('homealarm_state')] || 'disarmed';
        if (v('alarm_generic') === true) st = 'triggered';
        Object.assign(a, { code_arm_required: false, code_format: null, supported_features: ajax ? 2 | 4 : 1 | 2 | 4 }); pcaps = ['homealarm_state'].concat(amode ? [amode] : []);
        if (ajax) Object.assign(a, { kilde: 'ajax', ...(amode ? { ajax_modus: v(amode) } : {}) });
      } else if (dom === 'vacuum') {
        // Fiks 70.21: Roborock-appen kan melde status i en egen capability (f.eks. «…_state»/«…_status») – les den når
        // vacuumcleaner_state mangler, og oversett vanlige ord (rengjør/lader/dokket/pause/feil) til HA-tilstander
        const egen = has('vacuumcleaner_state') ? null : Object.keys(co).find((k) => /(state|status)$/i.test(k) && typeof v(k) === 'string');
        const ord = egen ? String(v(egen)).toLowerCase() : '';
        const vs = v('vacuumcleaner_state') || (!ord ? undefined : /clean|vask|rengj|mop|segment|zone|room/.test(ord) ? 'cleaning' : /return|tilbake|hjem/.test(ord) ? 'returning' : /charg|lad/.test(ord) ? 'charging' : /dock|stasjon|idle|sleep|hvile|klar/.test(ord) ? 'docked' : /paus/.test(ord) ? 'stopped' : /error|feil|stuck/.test(ord) ? 'error' : undefined);
        if (egen) a.status = v(egen);
        st = { cleaning: 'cleaning', spot_cleaning: 'cleaning', docked: 'docked', charging: 'docked', stopped: 'idle', returning: 'returning', error: 'error' }[vs] || (v('onoff') ? 'cleaning' : 'docked');
        Object.assign(a, { battery_level: v('measure_battery'), status: a.status || vs, supported_features: 1 | 4 | 8 | 16 | 8192 | 4096 }); pcaps = ['vacuumcleaner_state', 'onoff'];
        // Fiks 70.37: rommene fra appens «rengjør rom»-flowkort (autocomplete) → attributtet rooms [{id, name}]
        const VR = raw.vacRooms && raw.vacRooms[d.id];
        if (VR && VR.rooms && VR.rooms.length) a.rooms = VR.rooms.map((r) => { const n = String(r.name == null ? '' : r.name); return { id: r.id, name: n.charAt(0).toLocaleUpperCase('nb-NO') + n.slice(1) }; }); // Fiks 70.65: stor forbokstav («trappegang» → «Trappegang»)
      } else if (dom === 'media_player') {
        st = has('onoff') && v('onoff') === false ? 'off' : has('speaker_playing') ? (v('speaker_playing') ? 'playing' : 'paused') : 'on';
        Object.assign(a, {
          device_class: d.class === 'tv' || d.class === 'settopbox' ? 'tv' : 'speaker', app_name: v('now_playing_app') || undefined, volume_level: v('volume_set'), is_volume_muted: v('volume_mute'),
          media_title: v('speaker_track') || undefined, media_artist: v('speaker_artist') || undefined, media_album_name: v('speaker_album') || undefined,
          media_duration: v('speaker_duration'), media_position: v('speaker_position'), media_position_updated_at: co.speaker_position ? iso(co.speaker_position.lastUpdated) : undefined,
          shuffle: v('speaker_shuffle'), repeat: { none: 'off', track: 'one', playlist: 'all' }[v('speaker_repeat')],
          supported_features: (has('speaker_playing') ? 1 | 4096 | 16384 : 0) | (has('volume_set') ? 4 : 0) | (has('volume_mute') ? 8 : 0) | (has('speaker_prev') ? 16 : 0)
            | (has('speaker_next') ? 32 : 0) | (has('onoff') ? 384 : 0) | (has('volume_up') ? 1024 : 0) | (has('speaker_position') && co.speaker_position.setable !== false ? 2 : 0) | (has('speaker_shuffle') ? 32768 : 0) | (has('speaker_repeat') ? 262144 : 0),
        });
        // Fiks 70.58: albumbilde fra Homey-bildet (Squeezebox/LMS, Sonos …) – imageObj.url eller bare imageId (som kameraene),
        // og bildet beholder samme URL når låten bytter, så den får låt/tid som versjon (ellers viser webvisningen det gamle/ingenting)
        {
          const im = vals(d.images).map((x) => (x && !x.imageObj && x.imageId ? { ...x, imageObj: { url: '/api/image/' + x.imageId } } : x))
            .filter((x) => x && x.imageObj && x.imageObj.url).sort((x, y) => (/media|album|art|cover/i.test(String(y.type || '') + String(y.id || '')) ? 1 : 0) - (/media|album|art|cover/i.test(String(x.type || '') + String(x.id || '')) ? 1 : 0))[0];
          if (im) { const u = absImg(im.imageObj.url), ver = encodeURIComponent(String(im.imageObj.lastUpdated || '') + '|' + (v('speaker_track') || '') + '|' + (v('speaker_artist') || '')); a.entity_picture = u + (u.includes('?') ? '&' : '?') + 'v=' + ver; }
        }
        if (v('artwork_url')) a.entity_picture = v('artwork_url'); // Apple-appen (com.basmilius.apple): albumbilde/plakat
        pcaps = ['onoff', 'speaker_playing', 'volume_set', 'volume_mute', 'speaker_track', 'speaker_artist', 'speaker_album', 'speaker_duration', 'speaker_position', 'speaker_shuffle', 'speaker_repeat'];
      } else if (dom === 'button') {
        st = co.button && co.button.lastUpdated ? iso(co.button.lastUpdated) : 'unknown'; pcaps = ['button'];
      }
      const eid = A.get('d:' + d.id, dom + '.' + ds);
      if (dom === 'vacuum') vobj = eid.split('.')[1];
      // 70.22: Apple TV/HomePod fra com.basmilius.apple → platform apple_tv (Media velger Apple TV som standard-TV og
      // Apple-fjernkontrollen), og Apple TV får remote.<navn> (send_command → appens remote_*-knapper)
      const apple = dom === 'media_player' && APPLE_APP.test(appOf(d));
      put(eid, { state: S(st), attributes: a, last_changed: lc(pcaps.filter(has)), last_updated: lc(pcaps.filter(has)) }, apple ? { ...reg, platform: 'apple_tv' } : reg, { kind: 'device', id: d.id, cap: pcaps.find(has) || null, dom });
      if (apple && has('remote_select')) put('remote.' + eid.split('.')[1], { state: S(st === 'off' ? 'off' : 'on'), attributes: { friendly_name: dn, supported_features: 4 }, last_changed: lc(['onoff']), last_updated: lc(['onoff']) },
        { ...reg, platform: 'apple_tv' }, { kind: 'appleremote', id: d.id, dom: 'remote' });
    }
    // Ekstra brytere/knapper (onoff.utgang2, button.x …) og alle målinger/alarmer
    caps.forEach((c) => {
      if (!co[c]) return;
      if (/^(remote_|artwork_)/.test(c) && APPLE_APP.test(appOf(d))) return; // Apple TV: fjernkontroll-knapper → remote.*, bilde → entity_picture
      const [base, sub] = c.split('.'), cap = co[c], t = cap.title || c;
      const nm = dn + ' ' + (sub ? t : (cap.title || base.replace(/^(measure|meter|alarm)_/, '').replace(/_/g, ' ')));
      const sfx = (SUFFIX[base] || base.replace(/^(measure|meter|alarm)_/, '')) + (sub ? '_' + slug(sub) : '');
      const ent = { ...reg, entity_category: DIAG.has(base) ? 'diagnostic' : null };
      const when = iso(cap.lastUpdated);
      if (SENSOR[base] && typeof cap.value !== 'boolean') {
        const [dc, unit0, cat, sc] = SENSOR[base];
        const eid = A.get('d:' + d.id + ':' + c, 'sensor.' + ds + '_' + sfx);
        const a = { friendly_name: nm, unit_of_measurement: cap.units || unit0, state_class: sc || 'measurement' };
        if (dc) a.device_class = dc;
        put(eid, { state: S(cap.value == null ? 'unknown' : String(cap.value)), attributes: a, last_changed: when, last_updated: when }, { ...ent, entity_category: cat || ent.entity_category }, { kind: 'device', id: d.id, cap: c });
      } else if (BINARY[base] || (base.startsWith('alarm_') && typeof cap.value === 'boolean')) {
        const eid = A.get('d:' + d.id + ':' + c, 'binary_sensor.' + ds + '_' + sfx);
        put(eid, { state: S(cap.value == null ? 'unknown' : cap.value ? 'on' : 'off'), attributes: { friendly_name: nm, device_class: BINARY[base] || 'problem' }, last_changed: when, last_updated: when }, ent, { kind: 'device', id: d.id, cap: c });
      } else if (sub && base === 'onoff' && cap.setable !== false) {
        const eid = A.get('d:' + d.id + ':' + c, 'switch.' + ds + '_' + slug(sub));
        put(eid, { state: S(cap.value ? 'on' : 'off'), attributes: { friendly_name: nm }, last_changed: when, last_updated: when }, ent, { kind: 'device', id: d.id, cap: c, dom: 'switch' });
      } else if (base === 'button' && (sub || dom !== 'button') && cap.setable !== false) {
        const eid = A.get('d:' + d.id + ':' + c, 'button.' + ds + (sub ? '_' + slug(sub) : ''));
        put(eid, { state: S(cap.lastUpdated ? when : 'unknown'), attributes: { friendly_name: sub ? nm : dn }, last_changed: when, last_updated: when }, ent, { kind: 'device', id: d.id, cap: c, dom: 'button' });
      } else if (!pcaps.includes(c) && !STD_CAP.test(base) && base !== 'button') {
        // Egne capabilities fra Homey-apper (3D-printere, KI Energi …): tall → sensor/number, tekst/valg → sensor/select,
        // av/på → switch/binary_sensor. KI Energi får samme navn og unique_id som HA-integrasjonen (ki_energi_<nøkkel>).
        const ki = KI_ENERGI_APP.test(appOf(d)), key = slug(c).replace(/^(ki_?energi|kienergi)_/, '');
        const t0 = cap.title || base.replace(/_/g, ' '), fname = ki ? 'KI Energi ' + t0 : dn + ' ' + t0;
        const kreg = ki ? { platform: 'ki_energi', unique_id: 'ki_energi_' + key } : {};
        const set = cap.setable === true, val = cap.value;
        let dom2, st, a = { friendly_name: fname };
        if (cap.type === 'boolean' || typeof val === 'boolean') { dom2 = set ? 'switch' : 'binary_sensor'; st = val == null ? 'unknown' : val ? 'on' : 'off'; }
        else if (cap.type === 'number' || typeof val === 'number') {
          dom2 = set && cap.min != null && cap.max != null ? 'number' : 'sensor'; st = val == null ? 'unknown' : String(val);
          if (cap.units) a.unit_of_measurement = cap.units;
          if (dom2 === 'number') Object.assign(a, { min: cap.min, max: cap.max, step: cap.step || (cap.decimals ? Math.pow(10, -cap.decimals) : 1), mode: 'slider' });
          else a.state_class = 'measurement';
          if (/temp/i.test(c) && /°|c$/i.test(cap.units || '°C')) a.device_class = 'temperature';
        } else if (cap.type === 'enum' && Array.isArray(cap.values)) {
          dom2 = set ? 'select' : 'sensor';
          const lab = (id) => { const o = cap.values.find((x) => x.id === id); const t = o && o.title; return (t && (typeof t === 'string' ? t : t.no || t.nb || t.en)) || id; };
          st = val == null ? 'unknown' : String(lab(val));
          if (dom2 === 'select') a.options = cap.values.map((x) => String(lab(x.id)));
          else { a.device_class = 'enum'; a.options = cap.values.map((x) => String(lab(x.id))); }
          a.homey_values = cap.values.map((x) => x.id);
        } else { dom2 = 'sensor'; st = val == null ? 'unknown' : typeof val === 'object' ? JSON.stringify(val) : String(val); }
        // Fiks 70.56: støvsugerens info/vedlikehold → HA-Roborock-navn (kortet finner dem uten oppsett)
        const vk = dom === 'vacuum' && dom2 === 'sensor' && typeof val === 'number' ? vacKey(c, cap.title) : null;
        if (vk && !states['sensor.' + vobj + '_' + vk.key]) {
          const [vv, vu] = vacVal(vk, val, cap.units);
          put(A.get('v:' + d.id + ':' + vk.key, 'sensor.' + vobj + '_' + vk.key), { state: S(String(vv)), attributes: { friendly_name: fname, ...(vu ? { unit_of_measurement: vu } : {}), state_class: vk.key === 'total_cleaning_area' || vk.key === 'total_cleaning_count' || vk.key === 'total_cleaning_time' ? 'total_increasing' : 'measurement', homey_cap: c, homey_units: cap.units || null, homey_value: val }, last_changed: when, last_updated: when }, { ...ent, entity_category: 'diagnostic' }, { kind: 'device', id: d.id, cap: c, dom: 'sensor', generic: true });
          return;
        }
        const eid = A.get('d:' + d.id + ':' + c, dom2 + '.' + (ki ? 'ki_energi_' + key : ds + '_' + slug(c)));
        put(eid, { state: S(st.length > 255 ? st.slice(0, 252) + '…' : st), attributes: a, last_changed: when, last_updated: when }, { ...ent, ...kreg }, { kind: 'device', id: d.id, cap: c, dom: dom2, generic: true });
      }
    });
  });

  // Fiks 70.37: uregulert effekt, VVB-reservert og målekilde fra appens /motor når den gir dem (navn som HA-integrasjonen)
  const kiMotorEkstra = (a, M0) => {
    if (!M0 || typeof M0 !== 'object') return;
    const b = M0.budsjett || {}, num = (x) => (typeof x === 'number' && isFinite(x) ? x : null), f = (k) => num(b[k]) != null ? b[k] : num(M0[k]);
    if (f('uregulert_kw') != null) a.uregulert_kw = f('uregulert_kw');
    // KI Energi 0.8.2: reservert_kw (toppnivå) og budsjett.igjen (kWh) – de eldre navnene leses fortsatt
    const res = f('vvb_reservert_kw') != null ? f('vvb_reservert_kw') : f('reservert_kw'); if (res != null) a.vvb_reservert_kw = res;
    const ig = f('igjen_kwh') != null ? f('igjen_kwh') : num(b.igjen); if (ig != null) a.igjen_kwh = Math.round(ig * 1000) / 1000;
    // Målekilde: /status maaler.kilde (register | effekt | ingen) + time.kvalitet → tekst til Timesmåler-raden
    const S0 = raw.kiStatus || {}, ma = S0.maaler || {}, kv = (S0.time || {}).kvalitet;
    const T2 = (n, e) => (typeof window !== 'undefined' && window.kiT ? window.kiT(n, e) : n);
    const mk = b.malekilde || M0.malekilde || (ma.kilde === 'register' ? T2('kWh-telleren', 'The kWh meter') + (ma.register ? ' (' + ma.register + ')' : '') : ma.kilde === 'effekt' ? T2('Effektmålingen', 'The power reading') : ma.kilde === 'ingen' ? T2('Måleren gir ingen verdier', 'The meter gives no values') : '');
    // Fiks 70.64: Diagnose-radene «Timesmåler» og «Lagring av læring» – appen måler timen selv og lagrer læringen på Homey
    if (ma.kilde && ma.kilde !== 'ingen') a.timesmaler = 'app';
    if (a.lagring_ok == null && raw.kiMotor && typeof raw.kiMotor === 'object') {
      const zs = Array.isArray(raw.kiMotor.soner) ? raw.kiMotor.soner : [], pt = raw.kiMotor.prognose_treff || {};
      a.lagring_ok = true; a.lagring = T2('lagres i KI Energi-appen på Homey', 'stored in the KI Energi app on Homey');
      a.profil_oppforinger = typeof pt.n === 'number' ? pt.n : 0; a.tau_soner = zs.filter((z) => z && z.modell).length;
    }
    if (mk) a.malekilde = String(mk) + (kv && !b.malekilde && !M0.malekilde ? T2(' · timen ', ' · hour ') + ({ malt: T2('målt', 'measured'), estimert: T2('estimert', 'estimated'), mangler: T2('mangler', 'missing'), 'fra effekten': T2('regnet fra effekten', 'from the power reading') }[kv] || kv) : '');
  };
  // KI Energi-appen (no.kristo.kienergi, «Energimotor»): Klima-kortet leser sensor.ki_energi_status som i HA-integrasjonen.
  // Bygges av motorens egne verdier – statusteksten (lib/sensorer.js STATUSTEKST) tilbake til sonen, og tillatt/forventet
  // effekt regnet som motoren selv gjør (lib/motor.js: igjen / timer igjen, kuttet ved timegrensen).
  {
    const SONE = { 'god margin': 'gronn', 'følger med': 'gul', 'nær grensen': 'oransje', 'på grensen': 'rod', 'over grensen': 'kritisk', av: 'av' };
    // Energimotoren kjennes på capabilityen ki_motor_status (også om app-ID-en ikke står på enheten)
    const m = devs.find((d) => KI_ENERGI_APP.test(appOf(d)) && d.capabilitiesObj && d.capabilitiesObj.ki_motor_status)
      || devs.find((d) => d.capabilitiesObj && d.capabilitiesObj.ki_motor_status);
    if (m && !states['sensor.ki_energi_status']) {
      const co = m.capabilitiesObj, v = (c) => (co[c] ? co[c].value : null), n = (c) => (typeof v(c) === 'number' ? v(c) : null);
      const txt = v('ki_motor_status'), on = v('onoff');
      const sone = on === false ? 'av' : txt == null ? 'unknown' : SONE[String(txt).trim().toLowerCase()] || String(txt);
      const d = new Date(), min = Math.max(0, 60 - d.getMinutes() - d.getSeconds() / 60), t = min / 60;
      const grense = n('ki_time_grense'), brukt = n('ki_time_brukt'), fv = n('ki_time_forventet'), r3 = (x) => Math.round(x * 1000) / 1000;
      const a = { friendly_name: 'KI Energi Status', icon: 'mdi:flash', minutter_igjen: Math.floor(min) };
      if (grense != null) a.grense_kwh = grense;
      if (brukt != null) a.forbrukt_kwh = brukt;
      if (grense != null && brukt != null) a.igjen_kwh = r3(Math.max(0, grense - brukt)); // Fiks 70.37
      if (grense != null && brukt != null) a.tillatt_effekt_kw = r3(Math.min(Math.max(0, grense - brukt) / Math.max(t, 0.25), grense));
      if (fv != null && brukt != null && t > 0.01) a.forventet_effekt_kw = r3(Math.max(0, fv - brukt) / t);
      if (n('ki_ledig_effekt') != null) a.ledig_kw = n('ki_ledig_effekt');
      if (v('ki_motor_forklaring')) a.forklaring = v('ki_motor_forklaring');
      if (v('ki_modus')) a.modus = v('ki_modus');
      kiMotorEkstra(a, raw.kiMotor); // Fiks 70.37
      const when = iso(Math.max(0, ...Object.values(co).map((c) => (c && c.lastUpdated ? new Date(c.lastUpdated).valueOf() : 0))) || null);
      put('sensor.ki_energi_status', { state: m.available === false ? 'unavailable' : sone, attributes: a, last_changed: when, last_updated: when },
        { device_id: m.id, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_status' }, { kind: 'device', id: m.id, cap: 'ki_motor_status' });
    }
    // Fiks 70.18: ingen Energimotor-enhet, men appens /motor svarer → samme status rett fra appen
    else if (!m && !states['sensor.ki_energi_status'] && raw.kiMotor && raw.kiMotor.budsjett) {
      const M0 = raw.kiMotor, b = M0.budsjett, num = (x) => (typeof x === 'number' && isFinite(x) ? x : null), when = M0.tid || new Date().toISOString();
      const a = { friendly_name: 'KI Energi Status', icon: 'mdi:flash', minutter_igjen: num(b.minutter_igjen), kilde: 'app' };
      if (num(b.grense) != null) a.grense_kwh = b.grense;
      if (num(b.forbrukt) != null) a.forbrukt_kwh = b.forbrukt;
      if (num(b.tillatt_kw) != null) a.tillatt_effekt_kw = b.tillatt_kw;
      if (num(b.igjen_kwh) != null) a.igjen_kwh = b.igjen_kwh; else if (num(b.grense) != null && num(b.forbrukt) != null) a.igjen_kwh = Math.round(Math.max(0, b.grense - b.forbrukt) * 1000) / 1000; // Fiks 70.37
      if (num(M0.forventet_kw) != null) a.forventet_effekt_kw = M0.forventet_kw;
      if (num(M0.forventet_time_kwh) != null) a.forventet_kwh = M0.forventet_time_kwh;
      if (num(M0.ledig_kw) != null) a.ledig_kw = M0.ledig_kw;
      if (M0.forklaring) a.forklaring = M0.forklaring;
      if (M0.skygge) a.skyggemodus = true;
      kiMotorEkstra(a, M0); // Fiks 70.37
      if (raw.kiHus && raw.kiHus.modus) a.modus = raw.kiHus.modus;
      put('sensor.ki_energi_status', { state: M0.aktiv === false ? 'av' : String(M0.status || 'unknown'), attributes: a, last_changed: when, last_updated: when },
        { device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_status' }, { kind: 'kienergi', id: 'motor', cap: '' });
    }
    // Appen er der (f.eks. bare Strømkalkulator), men ingen Energimotor: Klima sier hva som mangler i stedet for «Venter på KI Energi»
    else if (!m && !states['sensor.ki_energi_status']) {
      const k = devs.find((d) => KI_ENERGI_APP.test(appOf(d)));
      // Fiks 70.11: kjent appliste uten KI Energi → «ikke installert på denne Homeyen» (i stedet for «Venter på KI Energi»)
      const apps = raw.apps ? Object.keys(raw.apps) : null;
      if (!k && apps && apps.length && !apps.some((id) => KI_ENERGI_APP.test(id))) put('sensor.ki_energi_status', { state: 'unavailable', attributes: { friendly_name: 'KI Energi Status', icon: 'mdi:flash', mangler: 'app' }, last_changed: new Date().toISOString(), last_updated: new Date().toISOString() },
        { device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_status' }, { kind: 'none', id: '', cap: '' });
      else if (k) put('sensor.ki_energi_status', { state: 'unavailable', attributes: { friendly_name: 'KI Energi Status', icon: 'mdi:flash', mangler: 'energimotor' }, last_changed: new Date().toISOString(), last_updated: new Date().toISOString() },
        { device_id: k.id, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_status' }, { kind: 'device', id: k.id, cap: '' });
      // Fiks 70.18: appen er installert, men /motor svarer ikke (ennå) → si det, ikke «Fant ikke KI Energi»
      else if (!k && apps && apps.some((id) => KI_ENERGI_APP.test(id))) put('sensor.ki_energi_status', { state: 'unavailable', attributes: { friendly_name: 'KI Energi Status', icon: 'mdi:flash', mangler: raw.kiSvar ? 'motor' : 'svar' }, last_changed: new Date().toISOString(), last_updated: new Date().toISOString() },
        { device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_status' }, { kind: 'none', id: '', cap: '' });
    }
  }

  // Fiks 70.64: «Alle borte» (bare visning) fra /hus
  if (raw.kiHus && typeof raw.kiHus === 'object' && raw.kiHus.alle_borte != null && !states['binary_sensor.ki_alle_borte']) {
    const t9 = new Date().toISOString();
    put('binary_sensor.ki_alle_borte', { state: raw.kiHus.alle_borte ? 'on' : 'off', attributes: { friendly_name: 'Alle borte', icon: 'mdi:logout', device_class: 'occupancy' }, last_changed: t9, last_updated: t9 }, { device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_alle_borte' }, { kind: 'ro' });
  }
  // Fiks 70.20: motorens hovedbryter og skyggemodus (HA: input_boolean.ki_energi_hovedbryter / ki_skyggemodus) fra appens
  // /motor (aktiv, skygge) – Klima viste ellers «Av» og «Energimotoren er slått av» selv om motoren går. Skriving: /motorinnstillinger.
  if (raw.kiMotor && typeof raw.kiMotor === 'object') {
    const M1 = raw.kiMotor, t1 = M1.tid || new Date().toISOString();
    const sw = (eid, navn, on, key, icon) => { if (!states[eid]) put(eid, { state: on ? 'on' : 'off', attributes: { friendly_name: navn, icon }, last_changed: t1, last_updated: t1 }, { device_id: null, area_id: null, platform: 'ki_energi', unique_id: eid.split('.')[1] }, { kind: 'kimotor', id: key, cap: '' }); };
    sw('input_boolean.ki_energi_hovedbryter', 'Energimotor', M1.aktiv !== false, 'aktiv', 'mdi:engine');
    sw('input_boolean.ki_skyggemodus', 'Skyggemodus', !!M1.skygge, 'skygge', 'mdi:eye-outline');
    // Sonene (motorens plan) → sensor.ki_laster.laster, som HA-integrasjonen. Feltene som har samme navn går rett gjennom;
    // engelske/alternative navn (id, name, temp, target …) oversettes, så Soner-fanen ikke sier «ikke rapportert soner ennå»
    const Z = Array.isArray(M1.soner) ? M1.soner : M1.soner && typeof M1.soner === 'object' ? Object.entries(M1.soner).map(([k, z]) => ({ key: k, ...(z || {}) })) : [];
    if (Z.length && !states['sensor.ki_laster']) {
      const f = (z, ...k) => { for (const x of k) if (z[x] !== undefined && z[x] !== null) return z[x]; return undefined; };
      const slug = (x) => String(x || '').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
      const laster = Z.filter((z) => z && typeof z === 'object').map((z, i) => ({ ...z,
        key: String(f(z, 'key', 'id', 'sone') || slug(f(z, 'navn', 'name')) || 'sone_' + i), navn: f(z, 'navn', 'name', 'sone') || 'Sone ' + (i + 1), type: f(z, 'type', 'kind'),
        handling: f(z, 'handling', 'tilstand', 'status', 'action'), naa: f(z, 'naa', 'temp', 'temperatur', 'current'), settpunkt: f(z, 'settpunkt', 'settpunkt_naa', 'setpunkt', 'setpoint'),
        mal: f(z, 'mal', 'maal', 'target', 'onsket'), overstyrt: !!f(z, 'overstyrt', 'manuell', 'override'), venter: f(z, 'venter', 'waiting'), forklaring: f(z, 'forklaring', 'grunn', 'reason'),
        effekt: f(z, 'effekt', 'effekt_w', 'power') }));
      put('sensor.ki_laster', { state: String(laster.length), attributes: { friendly_name: 'KI Laster', icon: 'mdi:radiator', laster, kilde: 'app' }, last_changed: t1, last_updated: t1 },
        { device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_laster' }, { kind: 'kienergi', id: 'motor', cap: '' });
    }
  }

  // Fiks 70.21: KI Energi-appens innstillinger (/motorinnstillinger, /husinnstillinger) → de samme hjelperne som HA-integrasjonen
  // (input_number/input_datetime/input_boolean.ki_*), så Klima viser og endrer dem i stedet for «mangler». Skriving i act().
  for (const [eid, kilde, sti, type, navn, min, max, step, unit] of KI_SETT) {
    const src = kilde === 'motor' ? raw.kiMotorInnst : kilde === 'hus' ? raw.kiHusInnst : kilde === 'husdata' ? raw.kiHus : null;
    if (!src || typeof src !== 'object' || states[eid]) continue;
    let v = sti.split('.').reduce((o, k) => (o && typeof o === 'object' ? o[k] : undefined), src);
    if (v === undefined && /^varsler\./.test(sti) && kilde === 'hus') v = true; // appens standard: alle varsler på
    if (v === undefined && kilde === 'husdata' && src && typeof src === 'object') v = false; // Fiks 70.64: modus uten verdi = av
    if (v === undefined) continue;
    const t2 = new Date().toISOString(), reg = { device_id: null, area_id: null, platform: 'ki_energi', unique_id: eid.split('.')[1] }, ix = { kind: 'kisett', id: kilde, cap: sti };
    if (type === 'bool') put(eid, { state: v ? 'on' : 'off', attributes: { friendly_name: navn }, last_changed: t2, last_updated: t2 }, reg, ix);
    else if (type === 'time') { const hm = /^\d{1,2}:\d{2}/.test(String(v || '')) ? String(v).padStart(5, '0').slice(0, 5) : null; put(eid, { state: hm ? hm + ':00' : 'unknown', attributes: { friendly_name: navn, has_date: false, has_time: true }, last_changed: t2, last_updated: t2 }, reg, ix); }
    else put(eid, { state: v == null ? 'unknown' : String(v), attributes: { friendly_name: navn, min, max, step, mode: 'box', unit_of_measurement: unit || undefined }, last_changed: t2, last_updated: t2 }, reg, ix);
  }

  // Fiks 70.18: KI Energi-appens strømbilde (GET /status) → husets effekt, strømpris (med timepriser fra /priser) og
  // kostnad/forbruk i dag og denne måneden – med navn som Hjem-prosaen, Strøm og Energi finner først
  {
    const S0 = raw.kiStatus;
    if (S0 && typeof S0 === 'object') {
      const t0 = S0.tid || new Date().toISOString(), num = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
      const reg = (k) => ({ device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_' + k });
      const ix = { kind: 'kienergi', id: 'status', cap: '' };
      const P0 = S0.pris || {}, mnd = S0.maaned || {}, dag = S0.idag || {};
      const w = num(S0.effekt_w != null ? S0.effekt_w : S0.maaler && S0.maaler.effekt_w);
      if (w != null && !states['sensor.hele_huset_effekt']) put('sensor.hele_huset_effekt', { state: String(Math.round(w)), attributes: { friendly_name: 'Huset nå', unit_of_measurement: 'W', device_class: 'power', state_class: 'measurement', icon: 'mdi:home-lightning-bolt' }, last_changed: t0, last_updated: t0 }, reg('effekt'), ix);
      const pris = num(P0.total) != null ? P0.total : num(P0.strompris);
      if (pris != null) {
        // Timepriser: spot inkl. mva + det som kommer i tillegg nå (nettleie, fastledd, støtte) – med Norgespris er kraften fast
        const add = num(P0.spot) != null ? pris - P0.spot : 0, mva = num(raw.kiPriser && raw.kiPriser.mva) != null ? raw.kiPriser.mva : 0.25;
        // Fiks 70.37: /priser gir timene fra NÅ – ta vare på tidligere timer i dag (raw.kiPrisMem), og gi kortet 24 timer på plass
        const mem = raw.kiPrisMem = raw.kiPrisMem || {}, dg = new Date(); dg.setHours(0, 0, 0, 0);
        ((raw.kiPriser && raw.kiPriser.timer) || []).forEach((x) => { if (x && x.start && typeof x.spot_eks_mva === 'number') mem[new Date(x.start).toISOString()] = x.spot_eks_mva; });
        Object.keys(mem).forEach((k) => { if (Date.parse(k) < dg.valueOf() - 864e5) delete mem[k]; });
        const tim = Object.keys(mem).sort().map((k) => ({ start: k, spot_eks_mva: mem[k] })).map((x) => ({ start: x.start, end: new Date(new Date(x.start).valueOf() + 3600e3).toISOString(), value: P0.norgespris_aktiv ? pris : Math.round(((x.spot_eks_mva || 0) * (1 + mva) + add) * 10000) / 10000 }));
        const d0 = new Date(); d0.setHours(0, 0, 0, 0); const d1 = d0.valueOf() + 864e5, d2 = d1 + 864e5;
        const today = tim.filter((x) => { const v = new Date(x.start).valueOf(); return v >= d0.valueOf() && v < d1; }), tomorrow = tim.filter((x) => { const v = new Date(x.start).valueOf(); return v >= d1 && v < d2; });
        put('sensor.ki_energi_strompris', { state: String(pris), attributes: { friendly_name: 'Strømpris', unit_of_measurement: 'NOK/kWh', currency: 'NOK', icon: 'mdi:cash', raw_today: today, raw_tomorrow: tomorrow, today: Array.from({ length: 24 }, (_, h) => { const x = today.find((y) => new Date(y.start).getHours() === h); return x ? x.value : null; }), tomorrow: tomorrow.length ? Array.from({ length: 24 }, (_, h) => { const x = tomorrow.find((y) => new Date(y.start).getHours() === h); return x ? x.value : null; }) : [], tomorrow_valid: tomorrow.length > 0, spot: num(P0.spot), norgespris_aktiv: !!P0.norgespris_aktiv, strompris: num(P0.strompris), total: num(P0.total) }, last_changed: t0, last_updated: t0 }, reg('strompris'), ix);
      }
      const kr = (id, v, nm, k) => { if (num(v) != null) put(id, { state: String(v), attributes: { friendly_name: nm, unit_of_measurement: 'NOK', device_class: 'monetary', state_class: 'total' }, last_changed: t0, last_updated: t0 }, reg(k), ix); };
      kr('sensor.ki_energi_kostnad_i_dag', dag.kostnad_kr, 'Strøm i dag', 'kostnad_i_dag');
      kr('sensor.ki_energi_kostnad_maned', mnd.kostnad_kr, 'Strøm denne måneden', 'kostnad_maned');
      kr('sensor.ki_energi_estimert_maned', mnd.estimert_kr, 'Strøm estimert denne måneden', 'estimert_maned');
      // Fiks 70.24: Strømregning (Strøm-popupen) leser Strømkalkulator-navnene (sensor.manedlig_forbruk_* og nettleie-
      // toppene). KI Energi /status har måneden hittil: kraft, nettleie, avgifter, støtte, Norgespris, estimat og topper.
      // Overlapper avgiftene med nettleien (summen stemmer bare uten dem), trekkes de fra nettleien så de ikke telles to ganger.
      {
        const MF = 'sensor.manedlig_forbruk_', NE = 'sensor.nettleie_elvia_', NL = S0.nettleie || {};
        const strom = num(mnd.strom_kr), nett0 = num(mnd.nettleie_kr), avg = num(mnd.avgifter_kr), stot = num(mnd.stromstotte_kr) || 0, komp = num(mnd.norgespris_kompensasjon_kr) || 0, tot = num(mnd.kostnad_kr);
        let nett = nett0;
        if (strom != null && nett0 != null && avg != null && tot != null) {
          const sep = strom + nett0 + avg - stot, inn = strom + nett0 - stot;
          const near = (x) => Math.min(Math.abs(x - tot), Math.abs(x - komp - tot));
          if (near(inn) + 0.5 < near(sep)) nett = Math.max(0, nett0 - avg);
        }
        const kr2 = (k, v, nm) => { if (num(v) != null && !states[MF + k]) put(MF + k, { state: String(Math.round(v * 100) / 100), attributes: { friendly_name: nm, unit_of_measurement: 'NOK', device_class: 'monetary', state_class: 'total', kilde: 'KI Energi' }, last_changed: t0, last_updated: t0 }, reg('regning_' + k), ix); };
        // Fiks 70.70: KI Energi sin strom_kr ER allerede med Norgespris, og kompensasjonen er (Norgespris − spot) × kWh
        // (negativ når Norgespris er billigst). Strømregningen leser Strømkalkulator-formen: Strøm = spotkostnaden og
        // kompensasjon = det Norgespris trekker fra (positiv = spart). Uten Norgespris-avtale vises ingen Norgespris-rad.
        const PN = S0.pris || {}, medNp0 = PN.har_norgespris != null ? !!PN.har_norgespris : !!PN.norgespris_aktiv;
        const harKomp = medNp0 && mnd.norgespris_kompensasjon_kr != null && strom != null;
        kr2('akkumulert_stromkostnad', harKomp ? strom - komp : strom, 'Strøm hittil i måneden');
        kr2('manedlig_nettleie_total', nett, 'Nettleie hittil i måneden');
        kr2('manedlig_avgifter', avg, 'Avgifter hittil i måneden');
        if (stot) kr2('manedlig_stromstotte', stot, 'Strømstøtte hittil i måneden');
        if (harKomp) kr2('norgespris_kompensasjon', -komp, 'Norgespris-kompensasjon');
        kr2('norgespris_besparelse', num(mnd.norgespris_besparelse_kr), 'Spart med Norgespris');
        kr2('estimert_manedskostnad', num(mnd.estimert_kr), 'Estimert månedskostnad');
        kr2('dagens_kostnad', num(dag.kostnad_kr), 'Kostnad i dag');
        const kwh = (k, v, nm) => { if (num(v) != null && !states[MF + k]) put(MF + k, { state: String(Math.round(v * 10) / 10), attributes: { friendly_name: nm, unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' }, last_changed: t0, last_updated: t0 }, reg('regning_' + k), ix); };
        kwh('manedlig_forbruk_totalt', mnd.kwh, 'Forbruk hittil i måneden');
        kwh('manedlig_forbruk_dagtariff', mnd.kwh_dag, 'Forbruk dagtariff');
        kwh('manedlig_forbruk_natt_helg', mnd.kwh_natt, 'Forbruk natt/helg');
        const kw = (id, v, nm, a) => { if (num(v) != null && !states[id]) put(id, { state: String(Math.round(v * 100) / 100), attributes: { friendly_name: nm, unit_of_measurement: 'kW', device_class: 'power', ...(a || {}) }, last_changed: t0, last_updated: t0 }, reg(id.split('.')[1]), ix); };
        const TP = Array.isArray(NL.topper) ? NL.topper : [];
        kw(NE + 'snitt_toppforbruk', NL.snitt_topp_kw, 'Snitt toppforbruk');
        ['toppforbruk', 'toppforbruk_2', 'toppforbruk_3'].forEach((k, i) => { if (TP[i]) kw(NE + k, TP[i].kw, 'Toppforbruk ' + (i + 1), { dato: TP[i].dato, time: TP[i].time }); });
        kw(NE + 'margin_til_neste_trinn', NL.margin_kw, 'Margin til neste trinn');
        if (NL.kapasitetstrinn && !states[NE + 'kapasitetstrinn_intervall']) put(NE + 'kapasitetstrinn_intervall', { state: String(NL.kapasitetstrinn), attributes: { friendly_name: 'Kapasitetstrinn', trinn: NL.kapasitetstrinn_nr, pris: NL.kapasitetsledd, neste_trinn_pris: NL.neste_trinn_pris }, last_changed: t0, last_updated: t0 }, reg('kapasitetstrinn'), ix);
      }
      if (num(dag.kwh) != null) put('sensor.ki_energi_forbruk_i_dag', { state: String(dag.kwh), attributes: { friendly_name: 'Forbruk i dag', unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' }, last_changed: t0, last_updated: t0 }, reg('forbruk_i_dag'), ix);
    }
  }

  // Fiks 70.20: Hjemmealarm-appen (no.kristo.alarm, Ring Keypad) – appens eget Web API (GET /status) gir modus, fase
  // (utgangs-/inngangsforsinkelse, alarm), sensorer og tastatur. Har brukeren lagt til Alarmpanel-enheten, berikes den;
  // ellers lages alarm_control_panel.hjemmealarm fra API-et. Arm/av går til appens POST /mode (samme motor som tastaturet).
  {
    const AS = raw.alarmStatus, apps = raw.apps ? Object.keys(raw.apps) : [];
    const panel = devs.find((d) => ALARM_APP.test(appOf(d)) && d.capabilitiesObj && d.capabilitiesObj.homealarm_state);
    const pe = panel ? Object.keys(index).find((e) => e.startsWith('alarm_control_panel.') && index[e] && index[e].kind === 'device' && index[e].id === panel.id) : '';
    if (AS && typeof AS === 'object' && AS.mode) {
      const ph = AS.phase || 'idle', iso0 = (t) => (t ? new Date(t).toISOString() : null);
      const st = ph === 'alarm' ? 'triggered' : ph === 'entry_delay' ? 'pending' : ph === 'exit_delay' ? 'arming'
        : ({ armed: 'armed_away', partially_armed: 'armed_home', disarmed: 'disarmed' }[AS.mode] || 'disarmed');
      const sens = Array.isArray(AS.sensors) ? AS.sensors : [];
      const a = {
        friendly_name: panel ? panel.name : 'Hjemmealarm', icon: 'mdi:shield-home', code_arm_required: false, code_format: null, supported_features: 1 | 2 | 4,
        modus: AS.mode, modus_navn: AS.modeName || undefined, fase: ph, fase_slutt: iso0(AS.phaseEndsAt) || undefined,
        sensor: AS.phaseSensor ? AS.phaseSensor.name : undefined, forbikoblet: AS.bypassedNames || undefined,
        venter: (AS.pending || []).map((p) => p.name), endret_av: AS.changedBy || undefined, sperret_til: iso0(AS.lockedUntil) || undefined,
        apne: sens.filter((s) => s.active).map((s) => s.name), frakoblet: sens.filter((s) => s.available === false).map((s) => s.name),
        sensorer: sens.length, tastatur: (AS.keypads || []).map((k) => ({ navn: k.name, tilgjengelig: k.available !== false })), kilde: 'hjemmealarm',
      };
      const when = iso0(AS.changedAt) || new Date().toISOString();
      if (pe) { states[pe] = { ...states[pe], state: st, attributes: { ...states[pe].attributes, ...a, friendly_name: states[pe].attributes.friendly_name || a.friendly_name }, last_changed: when }; index[pe] = { ...index[pe], alarmApp: true }; }
      else put('alarm_control_panel.hjemmealarm', { state: st, attributes: a, last_changed: when, last_updated: when },
        { device_id: null, area_id: null, platform: 'hjemmealarm', unique_id: 'hjemmealarm' }, { kind: 'alarmapp', id: '', cap: '' });
    } else if (!pe && apps.some((id) => ALARM_APP.test(id))) {
      // Appen er installert, men svarer ikke (ennå): vis alarmen som utilgjengelig med grunnen, ikke en tom popup
      const t0 = new Date().toISOString();
      put('alarm_control_panel.hjemmealarm', { state: 'unavailable', attributes: { friendly_name: 'Hjemmealarm', icon: 'mdi:shield-home', kilde: 'hjemmealarm', mangler: 'svar' }, last_changed: t0, last_updated: t0 },
        { device_id: null, area_id: null, platform: 'hjemmealarm', unique_id: 'hjemmealarm' }, { kind: 'alarmapp', id: '', cap: '' });
    }
  }

  // Fiks 70.37: håndklevarmeren fra KI Energi (/husinnstillinger → hanklevarmer, /hus → hanklevarmer) → sensor.ki_hanklevarmer
  // som HA-integrasjonen: bryter (entiteten), på/av, forklaring, i_vindu og effekt. Tidene/KI styrer er hjelperne i KI_SETT.
  {
    const hi = raw.kiHusInnst && raw.kiHusInnst.hanklevarmer, hb = raw.kiHus && raw.kiHus.hanklevarmer;
    if (hi && typeof hi === 'object' && !states['sensor.ki_hanklevarmer']) {
      const en = hi.bryter && hi.bryter.enhet, kp = (hi.bryter && hi.bryter.kap) || 'onoff';
      const eid0 = en ? (Object.keys(index).find((e) => index[e] && index[e].kind === 'device' && index[e].id === en && index[e].cap === kp) || Object.keys(index).find((e) => index[e] && index[e].kind === 'device' && index[e].id === en) || '') : '';
      const dv = en && raw.devices[en], cv = dv && dv.capabilitiesObj && dv.capabilitiesObj[kp], pa = hb ? !!hb.paa : !!(cv && cv.value);
      const pw = dv && dv.capabilitiesObj && dv.capabilitiesObj.measure_power ? Number(dv.capabilitiesObj.measure_power.value) : Number(hi.nominellKw) * 1000;
      const hm = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
      const nd = new Date(), nm = nd.getHours() * 60 + nd.getMinutes(), inn = (x, y) => { const f = hm(x), t = hm(y); return f != null && t != null && (f <= t ? nm >= f && nm < t : nm >= f || nm < t); };
      const t0 = new Date().toISOString();
      put('sensor.ki_hanklevarmer', { state: pa ? 'pa' : 'av', attributes: { friendly_name: 'Håndklevarmer', icon: 'mdi:heating-coil', bryter: eid0, effekt_w: isFinite(pw) ? pw : null,
        forklaring: hb && hb.grunn ? hb.grunn : !en ? '' : hi.styr === false ? 'KI styrer ikke håndklevarmeren' : 'Venter på neste vindu', i_vindu: inn(hi.morgenStart, hi.morgenSlutt) || inn(hi.kveldStart, hi.kveldSlutt), onsket: hb ? !!hb.onsket : null },
        last_changed: t0, last_updated: t0 }, { device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_hanklevarmer' }, { kind: 'kienergi', id: 'hanklevarmer', cap: '' });
    }
  }
  // Fiks 70.13: KI Energi-appens varmtvannsbereder (GET /api/app/no.kristo.kienergi/hus → bereder) → de samme entitetene
  // som HA-integrasjonen gir Klima-kortets VVB-del: sensor.ki_bereder (status + attributter), sensor.ki_vvb_forklaring,
  // sensor.ki_vvb_dager_siden_siste_syklus og binary_sensor.ki_vvb_boost_aktiv. Bryteren = enheten i husinnstillingene
  // (vvb.bryter.enhet). Knappene (ki_energi.vvb_boost/_avbryt_boost/_tving_syklus) går til appens /bereder-API.
  {
    const B = raw.kiHus && raw.kiHus.bereder;
    if (B && typeof B === 'object') {
      const now0 = new Date().toISOString(), reg = (k) => ({ device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_' + k });
      const vi = (raw.kiHusInnst && raw.kiHusInnst.vvb) || {}, br = vi.bryter && vi.bryter.enhet, kap = (vi.bryter && vi.bryter.kap) || 'onoff';
      const bd = br && raw.devices[br], bc = bd && bd.capabilitiesObj && bd.capabilitiesObj[kap];
      const bryterEid = br ? (Object.keys(index).find((e) => index[e] && index[e].kind === 'device' && index[e].id === br && index[e].cap === kap) || '') : '';
      const legAv = /slått av/i.test(String(B.legionella_tekst || ''));
      const a = {
        friendly_name: 'KI Energi Bereder', icon: 'mdi:water-boiler', forklaring: B.forklaring || '',
        bryter: bryterEid || (br ? 'switch.varmtvannsbereder' : ''), bryter_pa: bc ? bc.value === true : !!B.bryter,
        effekt_w: B.effekt_w == null ? null : Number(B.effekt_w), varmer: !!B.varmer, mettet: !!B.mettet,
        sikret: !!B.legionella_ok, forfalt: !!B.forfalt, legionella_aktiv: !legAv, legionella: B.legionella || null, legionella_tekst: B.legionella_tekst || '',
        siste_syklus: B.sist_varm || null, neste_frist: null, frist: B.frist || null, klar_til_frist: B.klar_til_frist, frist_tekst: B.frist_tekst || '',
        maa_rekke: !!B.maa_rekke, boost_til: B.boost_til || null, overstyrt_til: B.overstyrt_til || null, billige_timer: B.billige_timer || [],
        intervall_dager: vi.intervallDager != null ? vi.intervallDager : null, hard_frist_dager: vi.maksDager != null ? vi.maksDager : null,
        vindu: vi.vinduStart ? vi.vinduStart + (vi.vinduSlutt ? '–' + vi.vinduSlutt : '') : null,
      };
      put('sensor.ki_bereder', { state: String(B.status || 'unknown'), attributes: a, last_changed: now0, last_updated: now0 }, reg('ki_bereder'), { kind: 'kienergi', id: 'bereder', cap: '' });
      put('sensor.ki_vvb_forklaring', { state: String(B.forklaring || '').slice(0, 255) || 'unknown', attributes: { friendly_name: 'KI Energi VVB forklaring' }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_forklaring'), { kind: 'kienergi', id: 'bereder', cap: '' });
      put('sensor.ki_vvb_dager_siden_siste_syklus', { state: B.dager_siden_varm == null ? 'unknown' : String(B.dager_siden_varm), attributes: { friendly_name: 'Dager siden berederen var varm', unit_of_measurement: 'd', state_class: 'measurement' }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_dager_siden_siste_syklus'), { kind: 'kienergi', id: 'bereder', cap: '' });
      const LEG = { sikret: 'Sikret', bor_varmes: 'Bør varmes', forfalt: 'Forfalt' };
      put('sensor.ki_vvb_legionella_status', { state: legAv ? 'Av' : LEG[B.legionella] || (B.legionella_ok ? 'Sikret' : 'unknown'), attributes: { friendly_name: 'Legionella', tekst: B.legionella_tekst || '' }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_legionella_status'), { kind: 'kienergi', id: 'bereder', cap: '' });
      // Fiks 70.37: vindu, metning, billige timer og neste frist (Oppvarmingsvindu-, Prisstyring- og Legionella-delene)
      {
        const hm = (t, d) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : d; };
        const fra = hm(vi.vinduStart || (/(?:vindu åpner|vinduet åpner) kl\. (\d{1,2}:\d{2})/i.exec(String(B.forklaring || '')) || [])[1], 22 * 60), til = hm(vi.klarInnen || B.frist, 5 * 60);
        const nd = new Date(), nm = nd.getHours() * 60 + nd.getMinutes(), mellom = (x) => (fra <= til ? x >= fra && x < til : x >= fra || x < til);
        const bs = (eid, on, navn, ex) => put(eid, { state: on ? 'on' : 'off', attributes: { friendly_name: navn, ...(ex || {}) }, last_changed: now0, last_updated: now0 }, reg(eid.split('.')[1]), { kind: 'kienergi', id: 'bereder', cap: '' });
        bs('binary_sensor.ki_vvb_i_vindu', mellom(nm), 'Oppvarmingsvindu');
        bs('binary_sensor.ki_vvb_ferdig_i_vinduet', /ferdig for i natt/i.test(String(B.status || '')), 'Ferdig i vinduet');
        bs('binary_sensor.ki_vvb_mettet', !!B.mettet, 'Mettet');
        bs('binary_sensor.ki_vvb_ingen_respons', /svarer ikke/i.test(String(B.status || '')), 'Bereder svarer ikke');
        const BT = (B.billige_timer || []).map(Number), h0 = nd.getHours();
        bs('binary_sensor.ki_vvb_billig_time_na', BT.includes(h0), 'Billig time nå');
        const P0 = (raw.kiStatus && raw.kiStatus.pris) || {}, mva = raw.kiPriser && typeof raw.kiPriser.mva === 'number' ? raw.kiPriser.mva : 0.25;
        const pt = {}; ((raw.kiPriser && raw.kiPriser.timer) || []).forEach((x) => { const d = new Date(x.start); if (d.toDateString() === nd.toDateString() && typeof x.spot_eks_mva === 'number') (pt[d.getHours()] = pt[d.getHours()] || []).push(x.spot_eks_mva * (1 + mva)); });
        const doegn = Array.from({ length: 24 }, (_, t) => ({ t, pris: pt[t] ? Math.round((pt[t].reduce((x, y) => x + y, 0) / pt[t].length) * 1000) / 1000 : null, valgt: BT.includes(t), vindu: mellom(t * 60), naa: t === h0 }));
        put('sensor.ki_vvb_billige_timer', { state: String(BT.length), attributes: { friendly_name: 'Billige timer', doegn, timer: BT, har_priser: Object.keys(pt).length > 0, norgespris: !!P0.norgespris_aktiv,
          metode: vi.alltidPa ? 'Alltid på.' : P0.norgespris_aktiv ? 'Norgespris: vinduet med billigst nettleie.' : vi.folgSpotpris ? 'De billigste timene fram til fristen.' : 'Hele vinduet.', antall_kandidater: Object.keys(pt).length }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_billige_timer'), { kind: 'kienergi', id: 'bereder', cap: '' });
        if (B.sist_varm && vi.maksDager != null) a.neste_frist = new Date(Date.parse(B.sist_varm) + Number(vi.maksDager) * 864e5).toISOString();
        if (B.behov_min != null) put('sensor.ki_vvb_oppvarming_minutter', { state: String(B.behov_min), attributes: { friendly_name: 'Oppvarmingstid', unit_of_measurement: 'min' }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_oppvarming_minutter'), { kind: 'kienergi', id: 'bereder', cap: '' });
        a.reservert_kw = raw.kiMotor && typeof raw.kiMotor.reservert_kw === 'number' ? raw.kiMotor.reservert_kw : null;
        states['sensor.ki_bereder'] && Object.assign(states['sensor.ki_bereder'].attributes, { neste_frist: a.neste_frist, reservert_kw: a.reservert_kw });
      }
      put('binary_sensor.ki_vvb_boost_aktiv', { state: B.boost_til ? 'on' : 'off', attributes: { friendly_name: 'Boost aktiv', ...(B.boost_til ? { til: B.boost_til } : {}) }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_boost_aktiv'), { kind: 'kienergi', id: 'bereder', cap: '' });
    } else {
      // Fiks 70.13: /hus svarer ikke (eldre app/ingen tilgang) → Energimotorens egne bereder-capabilities
      const m = devs.find((d) => d.capabilitiesObj && d.capabilitiesObj.ki_bereder_status);
      if (m) {
        const co = m.capabilitiesObj, v = (c) => (co[c] ? co[c].value : null), now0 = new Date().toISOString();
        const reg = (k) => ({ device_id: m.id, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_' + k });
        const ix = { kind: 'device', id: m.id, cap: 'ki_bereder_status' }, ok = v('ki_legionella_ok'), ov = v('ki_bereder_overstyr');
        put('sensor.ki_bereder', { state: String(v('ki_bereder_status') || 'unknown'), attributes: { friendly_name: 'KI Energi Bereder', icon: 'mdi:water-boiler', forklaring: '', bryter: 'sensor.ki_bereder', varmer: /varmer/i.test(String(v('ki_bereder_status') || '')), sikret: ok === true, forfalt: ok === false, legionella_aktiv: true, klar_til_frist: v('ki_bereder_klar'), overstyrt_til: ov && ov !== 'av' ? ov : null }, last_changed: now0, last_updated: now0 }, reg('ki_bereder'), ix);
        put('sensor.ki_vvb_dager_siden_siste_syklus', { state: v('ki_bereder_dager') == null ? 'unknown' : String(v('ki_bereder_dager')), attributes: { friendly_name: 'Dager siden berederen var varm', unit_of_measurement: 'd' }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_dager_siden_siste_syklus'), ix);
        put('sensor.ki_vvb_legionella_status', { state: ok == null ? 'unknown' : ok ? 'Sikret' : 'Bør varmes', attributes: { friendly_name: 'Legionella' }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_legionella_status'), ix);
        put('binary_sensor.ki_vvb_boost_aktiv', { state: ov && ov !== 'av' && ov !== 'annet' ? 'on' : 'off', attributes: { friendly_name: 'Boost aktiv' }, last_changed: now0, last_updated: now0 }, reg('ki_vvb_boost_aktiv'), ix);
        raw.kiMotorId = m.id;
      }
    }
  }

  // KI Utelys-appen (no.kristo.utelys, «status»-enheten): Lys-kortets Utelys-fane leser KI Utelys-entitetene som i HA
  // (switch.ki_utelys_auto, sensor.ki_utelys_neste_paa/_av/_status). Appen gir neste tid som tekst («I dag 16:23»,
  // «I morgen 07:10», «Ikke innen 36 t») → tidsstempel; automatikken skrives tilbake til automation_enabled.
  {
    const u = devs.find((d) => /(^|\.)utelys$/i.test(appOf(d)) && d.capabilitiesObj && d.capabilitiesObj.automation_enabled);
    if (u) {
      const co = u.capabilitiesObj, v = (c) => (co[c] ? co[c].value : null), un = u.available === false;
      const lu = (c) => iso(co[c] && co[c].lastUpdated);
      const tid = (t) => {
        const m = /(i\s*dag|i\s*morgen|today|tomorrow)\D*(\d{1,2})[:.](\d{2})(\s*[ap]\.?\s*m)?/i.exec(String(t || ''));
        if (!m) return 'unknown';
        let hh = Number(m[2]) % (m[4] ? 12 : 24); if (m[4] && /p/i.test(m[4])) hh += 12;
        const d = new Date(); d.setHours(hh, Number(m[3]), 0, 0);
        if (/morgen|tomorrow/i.test(m[1])) d.setDate(d.getDate() + 1);
        return d.toISOString();
      };
      const reg = (k) => ({ device_id: u.id, area_id: null, platform: 'ki_utelys', unique_id: 'ki_utelys_' + k });
      if (!states['switch.ki_utelys_auto']) put('switch.ki_utelys_auto', { state: un ? 'unavailable' : v('automation_enabled') ? 'on' : 'off', attributes: { friendly_name: 'KI Utelys Automatikk', icon: 'mdi:robot' }, last_changed: lu('automation_enabled'), last_updated: lu('automation_enabled') },
        reg('auto'), { kind: 'device', id: u.id, cap: 'automation_enabled', dom: 'switch', generic: true });
      // Fiks 70.37: appens GET /status har prognosen med eksakte tidsstempler – den går foran teksten på enheten
      const FC = raw.utelysStatus && Array.isArray(raw.utelysStatus.forecast) ? raw.utelysStatus.forecast : null;
      const fc = (on) => { if (!FC) return null; const e = FC.find((x) => x && !!x.on === on && Number(x.t) > Date.now() - 60000); return e ? new Date(Number(e.t)).toISOString() : null; };
      [['neste_paa', 'next_on', 'Neste tenning', true], ['neste_av', 'next_off', 'Neste slukking', false]].forEach(([k, c, nm, on]) => {
        if (!states['sensor.ki_utelys_' + k]) put('sensor.ki_utelys_' + k, { state: un ? 'unavailable' : fc(on) || tid(v(c)), attributes: { friendly_name: 'KI Utelys ' + nm, device_class: 'timestamp', tekst: v(c) }, last_changed: lu(c), last_updated: lu(c) }, reg(k), { kind: 'device', id: u.id, cap: c });
      });
      if (!states['sensor.ki_utelys_status']) put('sensor.ki_utelys_status', { state: un ? 'unavailable' : v('onoff') ? 'på' : 'av', attributes: { friendly_name: 'KI Utelys Status', mork: v('is_dark'), lux: v('measure_luminance'), solhoyde: v('sun_altitude') }, last_changed: lu('onoff'), last_updated: lu('onoff') }, reg('status'), { kind: 'device', id: u.id, cap: 'onoff' });
    }
  }

  // 70.22 · Tesla-appen (com.tesla.car, RonnyWinkler/homey.tesla): bilen er flere Homey-enheter (car, battery, climate,
  // location, media …). Tesla-popupen (56-tesla.js) finner entitetene via platform tesla_fleet + navnemønstre, så
  // capabilityene samles til HA-Tesla-formen tesla_<felt> (lås, sentry, frunk/bagasje, lading, ladegrense, klima …).
  // Enhetenes egne generiske entiteter fjernes (ellers dukker bilen opp som rom-/sensorliste).
  {
    // Ingen Tesla på denne Homeyen → bilen hentes fra en annen lagret Homey med Tesla-appen (raw.teslaRemote, helst «Oslo»)
    const own = devs.filter((d) => isTesla(d) && !/energy/i.test(String(d.driverId || '')));
    const RT = !own.length && raw.teslaRemote && raw.teslaRemote.devices ? raw.teslaRemote : null;
    const TS = RT ? vals(RT.devices).filter((d) => isTesla(d) && !/energy/i.test(String(d.driverId || ''))) : own;
    if (TS.length) {
      const ids = new Set(TS.map((d) => d.id));
      Object.keys(entities).forEach((eid) => { const e = entities[eid]; if (e && ids.has(e.device_id)) { delete states[eid]; delete entities[eid]; delete index[eid]; } });
      const capDev = {};
      const capReal = {}; // normalisert capability → ekte nøkkel (Homey Link kan prefikse)
      TS.forEach((d) => Object.keys(d.capabilitiesObj || {}).forEach((c) => { const k = capKey(c); if (!capDev[k]) { capDev[k] = d; capReal[k] = c; } }));
      const car = TS.find((d) => /:car$|^car$/.test(String(d.driverId || ''))) || TS[0];
      const area = RT ? null : zArea[car.zone] || null, carN = String(car.name || 'Tesla').replace(/\s+(car|bil)$/i, '');
      const V = (c) => { const d = capDev[c]; const x = d && d.capabilitiesObj[capReal[c]]; return x ? x.value : null; };
      const LU = (c) => { const d = capDev[c]; const x = d && d.capabilitiesObj[capReal[c]]; return iso(x && x.lastUpdated); };
      const un = (c) => { const d = capDev[c]; return !d || d.available === false; };
      const T = (eid, c, state, attrs, ix) => {
        if (!capDev[c]) return;
        const d = capDev[c];
        put(eid, { state: un(c) ? 'unavailable' : state, attributes: { friendly_name: carN + ' ' + attrs.n, ...attrs.a }, last_changed: LU(c), last_updated: LU(c) },
          { device_id: RT ? null : d.id, area_id: RT ? null : zArea[d.zone] || area, platform: 'tesla_fleet', unique_id: d.id + '_' + c }, { kind: 'tesla', id: d.id, cap: capReal[c] || c, ...(RT ? { remote: RT.homeyId } : {}), ...(ix || {}) });
      };
      const num = (c) => (V(c) == null ? 'unknown' : String(V(c)));
      const onf = (c) => (V(c) == null ? 'unknown' : V(c) ? 'on' : 'off');
      T('sensor.tesla_battery_level', 'measure_soc_level', num('measure_soc_level'), { n: 'batteri', a: { unit_of_measurement: '%', device_class: 'battery', state_class: 'measurement' } });
      T('sensor.tesla_battery_range', 'measure_soc_range_estimated', num('measure_soc_range_estimated'), { n: 'rekkevidde', a: { unit_of_measurement: 'km', device_class: 'distance' } });
      T('sensor.tesla_charge_power', 'measure_charge_power', num('measure_charge_power'), { n: 'ladeeffekt', a: { unit_of_measurement: 'kW', device_class: 'power', state_class: 'measurement' } });
      T('sensor.tesla_charging_state', 'charging_state', V('charging_state') == null ? 'unknown' : String(V('charging_state')).replace(/^NoPower$/, 'no_power').toLowerCase(), { n: 'ladestatus', a: { icon: 'mdi:ev-plug-type2' } });
      T('switch.tesla_charge_port', 'charging_port', onf('charging_port'), { n: 'ladeport', a: { icon: 'mdi:ev-plug-type2' } });
      T('binary_sensor.tesla_charge_cable', 'charging_port_cable', V('charging_port_cable') && !/^(<invalid>|none|null|)$/i.test(String(V('charging_port_cable'))) ? 'on' : 'off', { n: 'ladekabel', a: { device_class: 'plug', kabel: V('charging_port_cable') } });
      T('switch.tesla_charging', 'charging_on', onf('charging_on'), { n: 'lading', a: { icon: 'mdi:ev-station' } });
      T('number.tesla_charge_limit', 'measure_charge_limit_soc', num('measure_charge_limit_soc'), { n: 'ladegrense', a: { unit_of_measurement: '%', min: 50, max: 100, step: 1, mode: 'slider' } }, { flow: 'charge_limit', arg: 'limit' });
      // Fiks 70.52: ladestrøm (A) – settes med Tesla-appens handlingskort «Sett ladestrøm» (charge_current, 0–32 A). Verdien er
      // målt strøm mens den lader, ellers den du sist valgte her (appen har ingen capability for ønsket strøm).
      if (capDev.measure_charge_current) {
        const ma = Number(V('measure_charge_current')), mx = Number(V('measure_charge_current_max')), sv = (raw.teslaAmp || {})[capDev.measure_charge_current.id];
        const av = ma > 0 ? ma : sv != null ? sv : null;
        T('number.tesla_charge_current', 'measure_charge_current', av == null ? 'unknown' : String(Math.round(av)), { n: 'ladestrøm', a: { unit_of_measurement: 'A', device_class: 'current', min: 0, max: mx > 0 ? mx : 32, step: 1, mode: 'box', icon: 'mdi:current-ac' } }, { flow: 'charge_current', arg: 'current' });
      }
      T('sensor.tesla_time_to_full', 'measure_charge_minutes_to_full_charge', num('measure_charge_minutes_to_full_charge'), { n: 'tid til full', a: { unit_of_measurement: 'min', device_class: 'duration' } });
      // Lås som bryter (på = ULÅST, som HA-Tesla-brua og Tesla-popupens lock_inverted) – ikke lock.*, så husets lås-fliser/-lister ikke tar bilen
      // Fiks 70.37: Homeys standard «locked» (true = låst) går foran car_doors_locked; verdien tolkes også som tekst/tall
      // Fiks 70.47: Tesla-appen (RonnyWinkler/homey.tesla) setter car_doors_locked = !locked – true betyr ULÅST, motsatt av navnet.
      const LK = capDev.locked ? 'locked' : 'car_doors_locked', lv = V(LK), sann = lv === true || lv === 1 || /^(true|1|locked|låst)$/i.test(String(lv));
      const lk = lv == null ? null : LK === 'car_doors_locked' && typeof lv !== 'string' ? !sann : LK === 'car_doors_locked' && /^(unlocked|ulåst)$/i.test(String(lv)) ? false : sann;
      T('switch.tesla_doors_lock', LK, lk == null ? 'unknown' : lk ? 'off' : 'on', { n: 'dører ulåst', a: { icon: lk ? 'mdi:car-key' : 'mdi:lock-open-variant', kilde: LK } }, { inv: LK === 'locked' });
      T('switch.tesla_sentry_mode', 'car_sentry_mode', onf('car_sentry_mode'), { n: 'Sentry', a: { icon: 'mdi:cctv' } });
      T('switch.tesla_trunk_front', 'car_trunk_front', onf('car_trunk_front'), { n: 'frunk', a: { icon: 'mdi:car-select' } });
      T('switch.tesla_trunk_rear', 'car_trunk_rear', onf('car_trunk_rear'), { n: 'bagasjerom', a: { icon: 'mdi:bag-suitcase' } });
      T('switch.tesla_defrost', 'climate_defrost', onf('climate_defrost'), { n: 'defrost', a: { icon: 'mdi:car-defrost-front' } });
      T('switch.tesla_window_vent', 'climate_window_vent', onf('climate_window_vent'), { n: 'vinduer', a: { icon: 'mdi:car-door' } });
      T('sensor.tesla_inside_temp', 'measure_climate_temperature_in', num('measure_climate_temperature_in'), { n: 'innetemperatur', a: { unit_of_measurement: '°C', device_class: 'temperature', state_class: 'measurement' } });
      T('sensor.tesla_outside_temp', 'measure_climate_temperature_out', num('measure_climate_temperature_out'), { n: 'utetemperatur', a: { unit_of_measurement: '°C', device_class: 'temperature', state_class: 'measurement' } });
      T('sensor.tesla_shift_state', 'car_shift_state', V('car_shift_state') == null ? 'unknown' : String(V('car_shift_state')), { n: 'gir', a: {} });
      T('sensor.tesla_speed', 'measure_car_drive_speed', num('measure_car_drive_speed'), { n: 'fart', a: { unit_of_measurement: 'km/h', device_class: 'speed' } });
      T('sensor.tesla_odometer', 'meter_car_odo', num('meter_car_odo'), { n: 'kilometerstand', a: { unit_of_measurement: 'km', device_class: 'distance', state_class: 'total_increasing' } });
      // Fiks 70.24: daglig kjøring (Tesla-appen har ingen) = kilometerstand nå − kilometerstand ved midnatt (fra Insights,
      // raw.teslaDag lastes i connect). Historikk per dag: statistics() regner endringen i kilometerstanden (ix.daily).
      if (capDev.meter_car_odo && V('meter_car_odo') != null) {
        const TD = raw.teslaDag, dk0 = new Date(now || Date.now()); dk0.setHours(0, 0, 0, 0);
        const km0 = TD && TD.dato === dk0.valueOf() && TD.start > 0 ? Math.max(0, Math.round((Number(V('meter_car_odo')) - TD.start) * 10) / 10) : null, km = km0 != null && km0 < 1500 ? km0 : null;
        T('sensor.tesla_daily_distance', 'meter_car_odo', km == null ? 'unknown' : String(km), { n: 'daglig kjøring', a: { unit_of_measurement: 'km', device_class: 'distance', state_class: 'total_increasing', icon: 'mdi:chart-bar' } }, { daily: true });
      }
      T('sensor.tesla_state', 'car_state', V('car_state') == null ? 'unknown' : String(V('car_state')), { n: 'tilstand', a: { icon: 'mdi:car-connected' } });
      if (capDev.target_temperature || capDev.climate_preconditioning) {
        const c0 = capDev.climate_preconditioning ? 'climate_preconditioning' : 'target_temperature';
        const on = !!(V('climate_preconditioning') || V('climate_ac'));
        T('climate.tesla_climate', c0, on ? 'heat_cool' : 'off', { n: 'klima', a: { hvac_modes: ['off', 'heat_cool'], hvac_action: on ? 'heating' : 'off', temperature: V('target_temperature'), current_temperature: V('measure_climate_temperature_in'), min_temp: 15, max_temp: 28, target_temp_step: 0.5, supported_features: 1 | 128 | 256 } }, { dom: 'climate' });
      }
      const lat = V('measure_location_latitude'), lon = V('measure_location_longitude');
      if (lat != null && lon != null) T('device_tracker.tesla_location', 'measure_location_latitude', V('measure_location_distance_from_home') != null && Number(V('measure_location_distance_from_home')) < 0.1 ? 'home' : 'not_home', { n: 'posisjon', a: { latitude: lat, longitude: lon, source_type: 'gps', sted: V('location_name') || undefined } });
    }
  }

  // Fiks 70.38 · Elbillader (Zaptec com.zaptec, og andre med klassen evcharger): HA-formen zaptec_<navn>_* så Tesla-popupen
  // finner laderen (CHARGER_RX + charge_power / _charging) – start/stopp, ladeeffekt, status, kabel, strømgrense, ladeøkt.
  {
    const ZD = devs.filter((d) => ZAPTEC_APP.test(appOf(d)) || ((d.class === 'evcharger' || d.virtualClass === 'evcharger') && !isTesla(d)));
    for (const d of ZD) {
      const co = d.capabilitiesObj || {};
      Object.keys(entities).forEach((eid) => { const e = entities[eid]; if (e && e.device_id === d.id) { delete states[eid]; delete entities[eid]; delete index[eid]; } });
      const nm = slug(d.name) || 'lader', base = /zaptec/.test(nm) || !ZAPTEC_APP.test(appOf(d)) ? nm : 'zaptec_' + nm;
      const v = (c) => (co[c] ? co[c].value : null);
      const Z = (dom, suf, c, state, attrs, ix) => {
        if (!co[c]) return;
        const lu = iso(co[c].lastUpdated);
        put(dom + '.' + base + '_' + suf, { state: d.available === false ? 'unavailable' : state, attributes: { friendly_name: d.name + ' ' + attrs.n, ...attrs.a }, last_changed: lu, last_updated: lu },
          { device_id: d.id, area_id: zArea[d.zone] || null, platform: ZAPTEC_APP.test(appOf(d)) ? 'zaptec' : 'homey', unique_id: d.id + '_' + c }, { kind: 'device', id: d.id, cap: c, ...(ix || {}) });
      };
      const n = (c, k = 1) => (v(c) == null || !isFinite(Number(v(c))) ? 'unknown' : String(Math.round(Number(v(c)) * k * 100) / 100));
      const ST = { plugged_out: 'disconnected', plugged_in: 'connected', plugged_in_charging: 'charging', plugged_in_paused: 'complete', plugged_in_discharging: 'discharging', plugged_out_discharging: 'disconnected' };
      Z('switch', 'charging', 'evcharger_charging', v('evcharger_charging') ? 'on' : 'off', { n: kiT2('lading', 'charging'), a: { icon: 'mdi:ev-station' } }, { generic: true });
      Z('sensor', 'charge_power', 'measure_power', n('measure_power', 0.001), { n: kiT2('ladeeffekt', 'charging power'), a: { unit_of_measurement: 'kW', device_class: 'power', state_class: 'measurement' } });
      Z('sensor', 'charger_state', 'evcharger_charging_state', ST[v('evcharger_charging_state')] || 'unknown', { n: kiT2('ladestatus', 'charging status'), a: { icon: 'mdi:ev-plug-type2', device_class: 'enum', options: Object.values(ST) } });
      Z('binary_sensor', 'car_connected', 'alarm_generic.car_connected', v('alarm_generic.car_connected') ? 'on' : 'off', { n: kiT2('bil tilkoblet', 'car connected'), a: { device_class: 'plug' } });
      Z('sensor', 'session_energy', 'meter_power.current_session', n('meter_power.current_session'), { n: kiT2('energi denne økta', 'session energy'), a: { unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' } });
      Z('sensor', 'last_session_energy', 'meter_power.last_session', n('meter_power.last_session'), { n: kiT2('energi forrige økt', 'previous session energy'), a: { unit_of_measurement: 'kWh', device_class: 'energy' } });
      Z('sensor', 'energy_year', 'meter_power', n('meter_power'), { n: kiT2('energi i år', 'energy this year'), a: { unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total_increasing' } });
      Z('number', 'current_limit', 'available_installation_current', n('available_installation_current'), { n: kiT2('strømgrense', 'current limit'), a: { unit_of_measurement: 'A', min: 0, max: 40, step: 1, mode: 'slider', icon: 'mdi:current-ac' } }, { generic: true });
      const MO = [['0', kiT2('Standard', 'Default')], ['16', kiT2('Planlagt', 'Scheduled')], ['4', kiT2('Automatisk', 'Automatic')]];
      const mo = MO.find((m) => m[0] === String(v('charging_mode')));
      Z('select', 'charging_mode', 'charging_mode', mo ? mo[1] : 'unknown', { n: kiT2('lademodus', 'charging mode'), a: { options: MO.map((m) => m[1]), homey_values: MO.map((m) => m[0]), icon: 'mdi:calendar-clock' } }, { generic: true });
      Z('switch', 'cable_lock', 'cable_permanent_lock', v('cable_permanent_lock') ? 'on' : 'off', { n: kiT2('kabellås', 'cable lock'), a: { icon: v('cable_permanent_lock') ? 'mdi:lock' : 'mdi:lock-open-variant' } }, { generic: true });
      for (const t of ['measure_temperature', 'measure_temperature.sensor1', 'measure_temperature.sensor2']) Z('sensor', t.replace('measure_', '').replace('.', '_'), t, n(t), { n: kiT2('temperatur', 'temperature') + (t.includes('.') ? ' ' + t.slice(-1) : ''), a: { unit_of_measurement: '°C', device_class: 'temperature', state_class: 'measurement' } });
      Z('sensor', 'signal', 'measure_signal_strength', n('measure_signal_strength'), { n: kiT2('signal', 'signal'), a: { unit_of_measurement: '%', icon: 'mdi:signal', entity_category: 'diagnostic' } });
    }
  }

  // Fiks 70.49 · Min Renovasjon (no.norkart.renovasjon): waste_* = «tor. 18. des.» per avfallstype → sensor.avfall_<type> med
  // days_to_pickup/raw_date (som HA-søppelsensorene → Søppel-kortet), og sensor.neste_tomming «dager,Type1,Type2» (Hjem/prosa).
  // Går foran Homey-tilleggets egne intervaller (de er bare reserve).
  {
    const RD = devs.filter((d) => RENO_APP.test(appOf(d)) && d.available !== false);
    if (RD.length) {
      const ids = new Set(RD.map((d) => d.id));
      Object.keys(entities).forEach((eid) => { const e = entities[eid]; if (e && ids.has(e.device_id)) { delete states[eid]; delete entities[eid]; delete index[eid]; } });
      const NAVN = { bio: 'Matavfall', clothes: 'Klær', electrical: 'EE-avfall', garden: 'Hageavfall', general: 'Restavfall', glass: 'Glass og metall', paper: 'Papp og papir', plastic: 'Plast', special: 'Farlig avfall' };
      const IKON = { bio: 'mdi:food-apple-outline', clothes: 'mdi:tshirt-crew-outline', electrical: 'mdi:power-plug-outline', garden: 'mdi:leaf', general: 'mdi:trash-can-outline', glass: 'mdi:bottle-soda-classic-outline', paper: 'mdi:package-variant', plastic: 'mdi:recycle', special: 'mdi:biohazard' };
      const t0 = new Date(now || Date.now()); t0.setHours(0, 0, 0, 0);
      const typer = [], brukt = new Set();
      RD.forEach((d) => {
        Object.keys(d.capabilitiesObj || {}).forEach((c) => {
          const k = capKey(c), mt = /^waste_(\w+)$/.exec(k); if (!mt) return;
          const x = d.capabilitiesObj[c], dato = renoDato(x && x.value, now); if (!dato) return;
          const typ = mt[1], navn = NAVN[typ] || typ, dager = Math.round((dato.getTime() - t0.getTime()) / 864e5);
          let eid = 'sensor.avfall_' + slug(navn); if (brukt.has(eid)) eid += '_' + slug(d.name); brukt.add(eid);
          const raw = dato.getFullYear() + '-' + String(dato.getMonth() + 1).padStart(2, '0') + '-' + String(dato.getDate()).padStart(2, '0'), lu = iso(x.lastUpdated);
          put(eid, { state: raw, attributes: { friendly_name: navn, icon: IKON[typ] || 'mdi:trash-can-outline', days_to_pickup: dager, raw_date: raw, device_class: 'date', kilde: 'min_renovasjon', tekst: String(x.value) }, last_changed: lu, last_updated: lu },
            { device_id: d.id, area_id: zArea[d.zone] || null, platform: 'min_renovasjon', unique_id: d.id + '_' + k }, { kind: 'ro' });
          typer.push({ navn, dager, dato: raw });
        });
      });
      if (typer.length) {
        typer.sort((a, b) => a.dager - b.dager || a.navn.localeCompare(b.navn));
        const min = typer[0].dager, neste = typer.filter((x) => x.dager === min).map((x) => x.navn);
        put('sensor.neste_tomming', { state: [min, ...neste].join(','), attributes: { friendly_name: 'Neste tømming', icon: 'mdi:trash-can-outline', days: min, neste_typer: neste, typer, neste: typer[0].dato, kilde: 'min_renovasjon' }, last_changed: iso(), last_updated: iso() },
          { device_id: RD[0].id, area_id: null, platform: 'min_renovasjon', unique_id: 'min_renovasjon_neste' }, { kind: 'ro' });
      }
    }
  }

  // Fiks 70.25 · Nattmodus-appen (no.kristo.nattmodus, homey-apps/nattmodus): Nattmodus-enheten → switch.nattmodus (Innstillinger-
  // toppkortet «God natt»), neste vekking → sensor.nattmodus_vekking_neste («HH:MM»), status → sensor.nattmodus_status.
  // Homey-system-enheten → sensor.homey_cpu/_minne/_lagring/_oppetid/_enheter/_enheter_offline/_versjon (Innstillinger → System).
  {
    const ND = devs.filter((d) => NATT_APP.test(appOf(d)));
    if (ND.length) {
      const ids = new Set(ND.map((d) => d.id));
      Object.keys(entities).forEach((eid) => { const e = entities[eid]; if (e && ids.has(e.device_id)) { delete states[eid]; delete entities[eid]; delete index[eid]; } });
      const drvOf = (d) => String(d.driverId || d.driverUri || '').split(':').pop();
      const nd = ND.find((d) => drvOf(d) === 'nattmodus'), sd = ND.find((d) => drvOf(d) === 'system');
      const P = (d, eid, c, state, attrs) => {
        const x = (d.capabilitiesObj || {})[c], lu = iso(x && x.lastUpdated), un = d.available === false || !x;
        put(eid, { state: un ? 'unavailable' : state, attributes: attrs, last_changed: lu, last_updated: lu },
          { device_id: d.id, area_id: zArea[d.zone] || null, platform: 'ki_nattmodus', unique_id: d.id + '_' + c }, { kind: 'device', id: d.id, cap: c });
      };
      if (nd) {
        const v = (c) => { const x = (nd.capabilitiesObj || {})[c]; return x ? x.value : null; };
        const wk = /(\d{1,2}:\d{2})/.exec(String(v('nattmodus_vekking') || ''));
        P(nd, 'switch.nattmodus', 'onoff', v('onoff') ? 'on' : 'off', { friendly_name: 'Nattmodus', icon: v('onoff') ? 'mdi:weather-night' : 'mdi:white-balance-sunny', status: v('nattmodus_status') || undefined });
        P(nd, 'sensor.nattmodus_vekking_neste', 'nattmodus_vekking', wk ? wk[1].padStart(5, '0') : 'unknown', { friendly_name: 'Neste vekking', icon: 'mdi:alarm', tekst: v('nattmodus_vekking') || undefined });
        P(nd, 'sensor.nattmodus_status', 'nattmodus_status', String(v('nattmodus_status') || 'unknown'), { friendly_name: 'Nattmodus status', icon: 'mdi:weather-night' });
      }
      if (sd) {
        const v = (c) => { const x = (sd.capabilitiesObj || {})[c]; return x ? x.value : null; };
        const S = (eid, c, n, a) => P(sd, eid, c, v(c) == null ? 'unknown' : String(v(c)), { friendly_name: n, state_class: a.unit_of_measurement ? 'measurement' : undefined, ...a });
        S('sensor.homey_cpu', 'system_cpu', 'Homey CPU-last', { unit_of_measurement: '%', icon: 'mdi:cpu-64-bit' });
        S('sensor.homey_minne', 'system_memory', 'Homey minne brukt', { unit_of_measurement: '%', icon: 'mdi:memory' });
        S('sensor.homey_lagring', 'system_storage', 'Homey lagring brukt', { unit_of_measurement: '%', icon: 'mdi:harddisk' });
        S('sensor.homey_oppetid', 'system_uptime', 'Homey oppetid', { unit_of_measurement: 'h', icon: 'mdi:timer-outline' });
        S('sensor.homey_enheter', 'system_devices', 'Homey enheter', { icon: 'mdi:devices' });
        S('sensor.homey_enheter_offline', 'system_offline', 'Homey enheter offline', { icon: 'mdi:lan-disconnect' });
        S('sensor.homey_versjon', 'system_version', 'Homey-versjon', { icon: 'mdi:information-outline' });
      }
    }
  }

  // Fiks 70.37 · Homey-tillegg (GET /status): Nattmodus uten at Nattmodus-enheten er lagt til (switch.nattmodus, neste
  // vekking, status) og Privatmodus (switch.privatmodus, felles for alle – før lokalt per telefon). Av/på → appens API.
  const TS = raw.tilleggStatus, TPRIV = new Set(TS && TS.privat && TS.privat.on ? (TS.privat.kameraer || []) : []);
  if (TS && typeof TS === 'object') {
    const t0 = iso(TS.since) || new Date().toISOString(), tl = { device_id: null, area_id: null, platform: 'ki_nattmodus' };
    if (!states['switch.nattmodus'] && typeof TS.on === 'boolean') {
      put('switch.nattmodus', { state: TS.on ? 'on' : 'off', attributes: { friendly_name: 'Nattmodus', icon: TS.on ? 'mdi:weather-night' : 'mdi:white-balance-sunny', status: TS.text || undefined, kilde: TS.sourceText || undefined }, last_changed: t0, last_updated: t0 },
        { ...tl, unique_id: 'ki_tillegg_natt' }, { kind: 'tillegg', what: 'night' });
      const w = TS.wake && /^\d{1,2}:\d{2}$/.test(String(TS.wake.time || '')) ? String(TS.wake.time).padStart(5, '0') : 'unknown';
      if (!states['sensor.nattmodus_vekking_neste']) put('sensor.nattmodus_vekking_neste', { state: w, attributes: { friendly_name: 'Neste vekking', icon: 'mdi:alarm', dag: TS.wake ? TS.wake.day : undefined }, last_changed: t0, last_updated: t0 }, { ...tl, unique_id: 'ki_tillegg_vekking' }, { kind: 'ro' });
      if (!states['sensor.nattmodus_status']) put('sensor.nattmodus_status', { state: String(TS.text || 'unknown'), attributes: { friendly_name: 'Nattmodus status', icon: 'mdi:weather-night' }, last_changed: t0, last_updated: t0 }, { ...tl, unique_id: 'ki_tillegg_status' }, { kind: 'ro' });
    }
    // Fiks 70.37: søppeltømming fra Homey-tillegg (/status → soppel) → sensor.neste_tomming «dager,Type1,Type2» som brukerens HA-sensor
    const SO = TS.soppel;
    if (SO && Array.isArray(SO.typer) && SO.typer.length && !states['sensor.neste_tomming']) {
      put('sensor.neste_tomming', { state: [SO.neste_dager, ...(SO.neste || [])].join(','), attributes: { friendly_name: 'Neste tømming', icon: 'mdi:trash-can-outline', days: SO.neste_dager, neste_typer: SO.neste || [], typer: SO.typer, neste: SO.typer[0] && SO.typer[0].dato },
        last_changed: t0, last_updated: t0 }, { device_id: null, area_id: null, platform: 'ki_nattmodus', unique_id: 'ki_nattmodus_soppel' }, { kind: 'info', id: 'soppel' });
    }
    // Fiks 70.38: lading fra Homey-tillegg (/status → lading: laderen/Teslaen × KI Energi-prisen) → Tesla-popupen:
    // Pris for ladingen (estimat), Sist lading, og Sparing (KI Drivstoff-formen sensor.ki_drivstoff_*)
    const LD = TS.lading;
    if (LD && ((LD.ladere && LD.ladere.length) || LD.bil || LD.forrige || LD.maaned)) {
      const lp = { device_id: null, area_id: null, platform: 'ki_nattmodus' };
      const N = (eid, v, n, a, uid) => { if (states[eid]) return; put(eid, { state: v == null || !isFinite(v) ? 'unknown' : String(v), attributes: { friendly_name: n, state_class: 'measurement', ...a }, last_changed: t0, last_updated: t0 }, { ...lp, unique_id: 'ki_lading_' + uid }, { kind: 'ro' }); };
      const E = LD.estimat, F = LD.forrige, Mn = LD.maaned, Ar = LD.aar;
      N('sensor.ki_tesla_ladepris_estimat', E && E.kr, 'Pris for ladingen', { unit_of_measurement: 'kr', icon: 'mdi:cash', kwh: E ? E.kwh : undefined, snitt: E ? E.snitt : undefined, timer: E ? E.timer : undefined }, 'estimat');
      N('sensor.ki_tesla_forrige_lading_kostnad', F && F.kr, 'Sist lading', { unit_of_measurement: 'kr', icon: 'mdi:cash-check', kwh: F ? F.kwh : undefined, start: F ? F.start : undefined, slutt: F ? F.slutt : undefined, snitt: F ? F.snitt : undefined }, 'forrige');
      if (LD.okt) N('sensor.ki_tesla_lading_okt_kostnad', LD.okt.kr, 'Denne ladingen', { unit_of_measurement: 'kr', icon: 'mdi:cash-clock', kwh: LD.okt.kwh, start: LD.okt.start }, 'okt');
      N('sensor.ki_drivstoff_spart_denne_maneden', Mn && Mn.spart, 'Spart denne måneden', { unit_of_measurement: 'kr', icon: 'mdi:piggy-bank', kwh: Mn ? Mn.kwh : undefined, kostnad: Mn ? Mn.kr : undefined, diesel: Mn ? Mn.diesel_kr : undefined, diesel_ville_kostet: Mn ? Mn.diesel_kr : undefined, strom_kostet: Mn ? Mn.kr : undefined }, 'spart_mnd');
      N('sensor.ki_drivstoff_spart_i_ar', Ar && Ar.spart, 'Spart i år', { unit_of_measurement: 'kr', icon: 'mdi:piggy-bank-outline', kwh: Ar ? Ar.kwh : undefined, kostnad: Ar ? Ar.kr : undefined, diesel_ville_kostet: Ar ? Ar.diesel_kr : undefined, strom_kostet: Ar ? Ar.kr : undefined }, 'spart_aar');
      N('sensor.ki_drivstoff_kostnad_per_mil_elbil', LD.kost_per_mil_el, 'Elbil', { unit_of_measurement: 'kr/mil', icon: 'mdi:car-electric', forbruk: 'kWh/mil' }, 'mil_el');
      const SM = LD.sammenligning;
      N('sensor.ki_drivstoff_kostnad_per_mil_diesel', LD.kost_per_mil_diesel, SM && SM.bil ? SM.bil : 'Diesel', { unit_of_measurement: 'kr/mil', icon: 'mdi:car-estate', forbruk: 'l/mil' }, 'mil_diesel');
      N('sensor.ki_drivstoff_dieselpris', LD.dieselpris, 'Dieselpris', { unit_of_measurement: 'kr/l', icon: 'mdi:gas-station', kilde: SM ? SM.dieselpris_kilde : undefined, periode: SM ? SM.dieselpris_periode : undefined }, 'dieselpris');
      // Fiks 70.42 · Elbil mot dieselbil (Homey-tillegg 1.4.0): state = kr spart per mil med din lading, resten i attributtene
      if (SM) N('sensor.ki_drivstoff_sammenligning', SM.per_mil && SM.per_mil.snitt != null && SM.per_mil.diesel != null ? Math.round((SM.per_mil.diesel - SM.per_mil.snitt) * 100) / 100 : null, 'Elbil mot ' + (SM.bil || 'diesel'), { unit_of_measurement: 'kr/mil', icon: 'mdi:scale-balance', ...SM }, 'sammenligning');
      N('sensor.ki_drivstoff_ladepris', LD.ladepris, 'Ladepris', { unit_of_measurement: 'kr/kWh', icon: 'mdi:ev-station' }, 'ladepris');
      N('sensor.ki_drivstoff_liter_diesel_spart', Ar && Ar.liter, 'Liter diesel spart', { unit_of_measurement: 'L', icon: 'mdi:fuel' }, 'liter');
      N('sensor.ki_drivstoff_co2_spart', Ar && Ar.co2, 'CO₂ spart', { unit_of_measurement: 'kg', icon: 'mdi:molecule-co2' }, 'co2');
    }
    if (TS.privat && typeof TS.privat.on === 'boolean') {
      const p0 = iso(TS.privat.siden) || t0;
      put('switch.privatmodus', { state: TS.privat.on ? 'on' : 'off', attributes: { friendly_name: 'Privatmodus', icon: TS.privat.on ? 'mdi:video-off' : 'mdi:video' }, last_changed: p0, last_updated: p0 },
        { ...tl, unique_id: 'ki_tillegg_privat' }, { kind: 'tillegg', what: 'privat' });
    }
  }

  // 70.22 · Kameraer: alle Homey-enheter med et kamerabilde (Device.setCameraImage – f.eks. UniFi Protect-appen
  // com.ubnt.unifiprotect: bildet «snapshot») → camera.<navn>. Kamera-popupen henter bildet på nytt (…&_t=) bare mens
  // den er åpen; Homey lager et ferskt stillbilde for hvert GET /api/image/<id>. Status: opptak / tilkoblet fra appen.
  devs.forEach((d) => {
    // Fiks 70.24: Homey gir bildet enten som imageObj.url eller bare imageId (avhengig av versjon) – begge virker. UniFi-
    // kameraer og enheter med klassen camera tas med også uten bilde (da vises plassholderen).
    const imgs = vals(d.images).map((x) => (x && !x.imageObj && x.imageId ? { ...x, imageObj: { url: '/api/image/' + x.imageId } } : x));
    const camDev = d.class === 'camera' || (UNIFI_APP.test(appOf(d)) && /camera|doorbell|kamera/i.test(String(d.driverId || d.driverUri || '')));
    const im = imgs.find((x) => x && x.imageObj && x.imageObj.url && (x.type === 'camera' || /snapshot|camera|kamera/i.test(String(x.id || '')) || camDev)) || (camDev ? { imageObj: {} } : null);
    if (!im) return;
    const co = d.capabilitiesObj || {}, v = (c) => (co[c] ? co[c].value : null), ds = slug(d.name);
    const off = d.available === false || v('camera_connection_status') === false;
    const rec = v('camera_recording_status') === true;
    const lu = iso((im.imageObj && im.imageObj.lastUpdated) || (co.alarm_motion && co.alarm_motion.lastUpdated));
    const priv = !!camPriv()[d.id] || TPRIV.has(d.id); // Fiks 70.37: Privatmodus fra Homey-tillegg
    put(A.get('cam:' + d.id, 'camera.' + ds), { state: off ? 'unavailable' : priv ? 'idle' : rec ? 'recording' : 'idle', attributes: { friendly_name: d.name, entity_picture: priv || !im.imageObj.url ? undefined : absImg(im.imageObj.url), privat: priv || undefined, brand: /unifi|ubnt/i.test(appOf(d)) ? 'Ubiquiti' : undefined, motion_detection: v('alarm_motion') === true, opptaksmodus: v('camera_recording_mode') || undefined, siste_bevegelse: v('last_motion_at') || undefined, siste_ringing: v('last_ring_at') || undefined, siste_smartdeteksjon: v('last_smart_detection_at') || undefined, protect_id: UNIFI_APP.test(appOf(d)) && d.data && d.data.id ? String(d.data.id) : undefined, smart_score: v('last_smart_detection_score') || undefined, bevegelse_score: v('last_motion_score') || undefined, supported_features: 0 }, last_changed: lu, last_updated: lu },
      { device_id: d.id, area_id: zArea[d.zone] || null, platform: /unifi|ubnt/i.test(appOf(d)) ? 'unifiprotect' : 'homey', unique_id: d.id + '_camera' }, { kind: 'camera', id: d.id });
    // Personvern (UniFi Protect): appen har ingen personvern-capability, bare flowkortet «Sett opptaksmodus». Privat =
    // opptaksmodus «never» + svart bilde i appen; av = forrige modus tilbake. Per kamera: switch.<kamera>_privacy.
    if (UNIFI_APP.test(appOf(d))) put('switch.' + ds + '_privacy', { state: off ? 'unavailable' : priv ? 'on' : 'off', attributes: { friendly_name: d.name + ' personvern', icon: priv ? 'mdi:eye-off' : 'mdi:eye' }, last_changed: lu, last_updated: lu },
      { device_id: d.id, area_id: zArea[d.zone] || null, platform: 'unifiprotect', unique_id: d.id + '_privacy' }, { kind: 'campriv', id: d.id });
    // Fiks 70.68: status-LED (handlingskortet «Set camera status LED») → switch.<kamera>_status_light (antatt tilstand)
    if (UNIFI_APP.test(appOf(d)) && /protectcamera|protectdoorbell/i.test(String(d.driverId || d.driverUri || ''))) put('switch.' + ds + '_status_light', { state: off ? 'unavailable' : camLed()[d.id] === false ? 'off' : 'on', attributes: { friendly_name: d.name + ' status-LED', icon: 'mdi:led-on', assumed_state: true }, last_changed: lu, last_updated: lu },
      { device_id: d.id, area_id: zArea[d.zone] || null, platform: 'unifiprotect', unique_id: d.id + '_status_light' }, { kind: 'camled', id: d.id });
    // Fiks 70.33: ringeklokke (UniFi Protect G4/G5 Doorbell) – appen setter last_ring_at (ms) ved hvert ring → binary_sensor.<kamera>_doorbell
    // er «on» i 30 s etter ringet, så ringebanneret («Det ringer på · Inngang») og #ringeklokke virker som med HA-integrasjonen
    const ringKey = Object.keys(co).find((k) => /(^|_)last_ring(_at)?$|doorbell_ring|^alarm_doorbell$/.test(k));
    if (ringKey || /doorbell/i.test(String(d.driverId || '') + ' ' + d.name)) {
      const rv = ringKey ? co[ringKey].value : null;
      const rt = typeof rv === 'boolean' ? (rv ? new Date(co[ringKey].lastUpdated).valueOf() : 0) : typeof rv === 'number' ? rv : rv ? new Date(rv).valueOf() : 0;
      const on = rt > 0 && now.valueOf() - rt >= -5000 && now.valueOf() - rt < 30000;
      const lt = rt > 0 ? new Date(rt).toISOString() : lu;
      put('binary_sensor.' + ds + '_doorbell', { state: off ? 'unavailable' : on ? 'on' : 'off', attributes: { friendly_name: d.name + ' ringeklokke', device_class: 'occupancy', icon: 'mdi:doorbell-video' }, last_changed: lt, last_updated: lt },
        { device_id: d.id, area_id: zArea[d.zone] || null, platform: 'unifiprotect', unique_id: d.id + '_doorbell' }, { kind: 'ro', id: d.id });
    }
  });
  // Privatmodus (Innstillinger-toppkortet): alle innendørs UniFi-kameraer privat på/av. En Homey-variabel «Privatmodus»
  // vinner (den blir selv input_boolean.privatmodus).
  {
    const inne = devs.filter((d) => UNIFI_APP.test(appOf(d)) && (vals(d.images).length || d.class === 'camera') && isInneOf(raw, d));
    if (inne.length && !states['input_boolean.privatmodus'] && !states['switch.privatmodus']) {
      const P = camPriv(), on = inne.every((d) => P[d.id]);
      put('input_boolean.privatmodus', { state: on ? 'on' : 'off', attributes: { friendly_name: 'Privatmodus', icon: on ? 'mdi:video-off' : 'mdi:video', kameraer: inne.map((d) => d.name) }, last_changed: iso(), last_updated: iso() },
        { device_id: null, area_id: null, platform: 'unifiprotect', unique_id: 'ki_privatmodus' }, { kind: 'campriv', all: true });
    }
  }

  // OpenSprinkler-appen (no.kristo.opensprinkler): Vanning-kortet leser HA-integrasjonens form (platform opensprinkler):
  // sone = sensor.<sone>_station_status (+ binary_sensor.<sone>_station_running), kontrolleren = switch.<navn>_controller_enabled,
  // regnforsinkelse = binary_sensor.<navn>_rain_delay_active. Enhetenes egne av/på-brytere fjernes, så kontrolleren ikke
  // blir en sone. Kjør/stopp går via tjenestene opensprinkler.run/stop (act → onoff / button.run_<min>).
  {
    const OS = devs.filter((d) => /opensprinkler/i.test(appOf(d)));
    const osIds = new Set(OS.map((d) => d.id));
    if (OS.length) Object.keys(entities).forEach((eid) => { const e = entities[eid]; if (e && osIds.has(e.device_id) && /^switch\./.test(eid) && index[eid] && index[eid].cap === 'onoff') { delete states[eid]; delete entities[eid]; delete index[eid]; } });
    OS.forEach((d) => {
      const co = d.capabilitiesObj || {}, v = (c) => (co[c] ? co[c].value : null), un = d.available === false, ds = slug(d.name), dn = d.name || 'OpenSprinkler';
      const lu = (c) => iso(co[c] && co[c].lastUpdated), area = zArea[d.zone] || null;
      const reg = { device_id: d.id, area_id: area, platform: 'opensprinkler' };
      const st = (c, x) => (un ? 'unavailable' : x);
      if (co.os_remaining !== undefined || co['button.run_10'] !== undefined || /station/.test(String(d.driverId || ''))) {
        const run = v('onoff') === true;
        put('sensor.' + ds + '_station_status', { state: st('onoff', run ? 'running' : 'idle'), attributes: { friendly_name: dn, seconds_remaining: run ? Math.round((Number(v('os_remaining')) || 0) * 60) : 0, status: v('os_status') || '' }, last_changed: lu('onoff'), last_updated: lu('os_remaining') || lu('onoff') },
          { ...reg, unique_id: d.id + '_status' }, { kind: 'device', id: d.id, cap: 'onoff', os: 'station' });
        put('binary_sensor.' + ds + '_station_running', { state: st('onoff', run ? 'on' : 'off'), attributes: { friendly_name: dn + ' kjører', device_class: 'running' }, last_changed: lu('onoff'), last_updated: lu('onoff') },
          { ...reg, unique_id: d.id + '_running' }, { kind: 'device', id: d.id, cap: 'onoff', os: 'station' });
      } else {
        put('switch.' + ds + '_controller_enabled', { state: st('onoff', v('onoff') ? 'on' : 'off'), attributes: { friendly_name: dn, icon: 'mdi:sprinkler-variant' }, last_changed: lu('onoff'), last_updated: lu('onoff') },
          { ...reg, unique_id: d.id + '_enabled' }, { kind: 'device', id: d.id, cap: 'onoff', dom: 'switch', generic: true, os: 'controller' });
        if (co.os_rain_delay !== undefined) put('binary_sensor.' + ds + '_rain_delay_active', { state: st('os_rain_delay', v('os_rain_delay') ? 'on' : 'off'), attributes: { friendly_name: dn + ' regnforsinkelse', slutt: v('os_rain_delay_end') || null }, last_changed: lu('os_rain_delay'), last_updated: lu('os_rain_delay') },
          { ...reg, unique_id: d.id + '_rain' }, { kind: 'device', id: d.id, cap: 'os_rain_delay' });
      }
    });
  }

  // Flows som kan startes → skript (mappe «Scener»/«Scenes» → scene)
  const folders = raw.folders || {};
  const fl = [...vals(raw.flows).map((f) => ({ ...f, adv: false })), ...vals(raw.advflows).map((f) => ({ ...f, adv: true }))];
  fl.filter((f) => f.triggerable && f.enabled !== false).forEach((f) => {
    const fol = folders[f.folder], scene = !!(fol && /^(scen|scenes?$)/i.test(fol.name || ''));
    const dom = scene ? 'scene' : 'script';
    const eid = A.get('flow:' + f.id, dom + '.' + slug(f.name));
    put(eid, { state: scene ? 'unknown' : 'off', attributes: { friendly_name: f.name, icon: scene ? 'mdi:palette' : 'mdi:play-circle-outline', homey_flow: f.id, advanced: f.adv }, last_changed: iso(), last_updated: iso() },
      { device_id: null, area_id: null }, { kind: 'flow', id: f.id, adv: f.adv, dom });
  });

  // Fiks 70.37 · Homey Moods (stemninger per sone) → scene.* i rommet, så Rom-popupen får scenefliser (Maks lys, Komfort …)
  const MOOD_IC = [[/maks|max|full|lys opp/i, 'mdi:white-balance-sunny'], [/komfort|cozy|koselig|hygge/i, 'mdi:sofa'], [/middag|dinner|mat/i, 'mdi:silverware-fork-knife'],
    [/tv|film|kino|movie/i, 'mdi:television'], [/natt|night|sov|sleep/i, 'mdi:weather-night'], [/les|read/i, 'mdi:book-open-variant'], [/av$|off|slukk/i, 'mdi:lightbulb-off-outline']];
  vals(raw.moods).forEach((m) => {
    if (!m || !m.id || !m.name) return;
    const area = zArea[m.zone] || null, zn = raw.zones && raw.zones[m.zone] ? raw.zones[m.zone].name : '';
    const eid = A.get('mood:' + m.id, 'scene.' + slug((zn ? zn + ' ' : '') + m.name));
    const ic = (MOOD_IC.find(([re]) => re.test(m.name)) || [0, 'mdi:palette'])[1];
    put(eid, { state: 'unknown', attributes: { friendly_name: (zn ? zn + ' ' : '') + m.name, icon: ic, homey_mood: m.id }, last_changed: iso(), last_updated: iso() },
      { device_id: null, area_id: area }, { kind: 'mood', id: m.id, dom: 'scene' });
  });

  // Brukere → personer
  vals(raw.users).forEach((u) => {
    if (u.enabled === false) return;
    const eid = A.get('u:' + u.id, 'person.' + slug(u.name));
    const pic = u.avatar ? (/^(https?:|data:)/.test(u.avatar) ? u.avatar : raw.url + u.avatar) : undefined;
    // Fiks 70.23: Homey sier hjemme/borte; er personen borte, viser HA hvilken sone (Jobb, Hytta …) med posisjon
    const hpP = haPersonFor(raw.haPos, u), ha = (hpP && hpP.attributes) || {};
    let pst = u.present === false ? 'not_home' : u.present === true ? 'home' : 'unknown';
    if (hpP && hpP.state && !/^(unknown|unavailable)$/.test(hpP.state)) {
      if (u.present === false) pst = hpP.state === 'home' ? 'not_home' : hpP.state;
      else if (u.present == null) pst = hpP.state;
    }
    const haPic = ha.entity_picture ? (/^(https?:|data:)/.test(ha.entity_picture) ? ha.entity_picture : raw.haPos.url + ha.entity_picture) : undefined;
    const pos = hpP && ha.latitude != null ? { latitude: ha.latitude, longitude: ha.longitude, gps_accuracy: ha.gps_accuracy, source: ha.source, ha_person: hpP.entity_id } : hpP ? { ha_person: hpP.entity_id } : {};
    put(eid, { state: pst, attributes: { friendly_name: u.name, user_id: u.id, entity_picture: pic || haPic, asleep: u.asleep, id: slug(u.name), ...pos }, last_changed: (hpP && pst === hpP.state && hpP.last_changed) || iso(), last_updated: iso() },
      { device_id: null, area_id: null }, { kind: 'user', id: u.id });
    // Homeys egne Hjemme/Borte og Våken/Sover per bruker → skrivbare brytere (person-arket bruker dem automatisk)
    const sl = eid.split('.')[1];
    put('input_boolean.' + sl + '_hjemme', { state: u.present == null ? 'unknown' : u.present ? 'on' : 'off', attributes: { friendly_name: u.name + ' hjemme', icon: 'mdi:home-account', homey_user: u.id, homey_presence: 'present' }, last_changed: iso(), last_updated: iso() },
      { device_id: null, area_id: null }, { kind: 'userflag', id: u.id, flag: 'present' });
    put('input_boolean.' + sl + '_sover', { state: u.asleep == null ? 'unknown' : u.asleep ? 'on' : 'off', attributes: { friendly_name: u.name + ' sover', icon: 'mdi:sleep', homey_user: u.id, homey_presence: 'asleep' }, last_changed: iso(), last_updated: iso() },
      { device_id: null, area_id: null }, { kind: 'userflag', id: u.id, flag: 'asleep' });
  });

  // Fiks 70.23: sonene fra Home Assistant (navn, ikon, posisjon) – avatarene viser sonen personen er i
  if (raw.haPos && raw.haPos.zones) raw.haPos.zones.forEach((z) => {
    const a = z.attributes || {};
    put(z.entity_id, { state: z.state, attributes: { friendly_name: a.friendly_name, icon: a.icon, latitude: a.latitude, longitude: a.longitude, radius: a.radius, passive: a.passive, persons: a.persons }, last_changed: z.last_changed || iso(), last_updated: iso() },
      { device_id: null, area_id: null, platform: 'zone' }, { kind: 'hazone' });
  });

  // Logikk-variabler → hjelpere
  vals(raw.variables).forEach((x) => {
    const dom = x.type === 'boolean' ? 'input_boolean' : x.type === 'number' ? 'input_number' : 'input_text';
    const eid = A.get('v:' + x.id, dom + '.' + slug(x.name));
    const a = { friendly_name: x.name, editable: true };
    if (dom === 'input_number') Object.assign(a, { min: -1e9, max: 1e9, step: 0.1, mode: 'box' });
    if (dom === 'input_text') Object.assign(a, { min: 0, max: 255, mode: 'text' });
    put(eid, { state: dom === 'input_boolean' ? (x.value ? 'on' : 'off') : String(x.value == null ? '' : x.value), attributes: a, last_changed: iso(), last_updated: iso() }, { device_id: null, area_id: null }, { kind: 'var', id: x.id, type: x.type });
  });

  if (raw.weather) put('weather.home', raw.weather.state, { device_id: null, area_id: null }, { kind: 'weather' });

  // Fiks 70.35 · Homey-tillegg (no.kristo.nattmodus): opphold fra alle lagrede Homeyer → sensor.<sted>_oversikt i
  // KI Hyttebesøk-form (Kalender → Hytta), og Sonarr/Radarr-kalenderen → *_upcoming_media med «data» (Kalender → Framover).
  const T = raw.tillegg;
  if (T) {
    const brukt = new Set();
    (T.opphold || []).forEach((o) => {
      const d = o.data || {}, sted = d.sted || o.navn || 'Homey';
      let eid = 'sensor.' + slug(sted) + '_oversikt';
      if (brukt.has(eid)) eid = 'sensor.' + slug(sted + '_' + o.navn) + '_oversikt';
      brukt.add(eid);
      const t = iso(d.oppdatert);
      put(eid, { state: String((d.her_naa || []).length), attributes: { ...d, integrasjon: 'ki_hyttebesok', ki_type: 'oversikt', sted, homey: o.navn, friendly_name: sted + ' oversikt', icon: d.rolle === 'hytte' ? 'mdi:home-group' : 'mdi:home' }, last_changed: t, last_updated: t },
        { device_id: null, area_id: null, platform: 'ki_hyttebesok', unique_id: 'ki_tillegg_opphold_' + o.homeyId }, { kind: 'ro' });
    });
    const K = T.kalender || {};
    [['sonarr', 'Sonarr'], ['radarr', 'Radarr']].forEach(([k, navn]) => {
      if (!Array.isArray(K[k])) return;
      const t = iso(K.at);
      put('sensor.' + k + '_upcoming_media', { state: String(K[k].length), attributes: { data: K[k], friendly_name: navn + ' kommende', icon: k === 'sonarr' ? 'mdi:television-classic' : 'mdi:filmstrip', kilde: 'homey-tillegg' }, last_changed: t, last_updated: t },
        { device_id: null, area_id: null, platform: k + '_upcoming_media', unique_id: 'ki_tillegg_' + k }, { kind: 'ro' });
    });
    // Fiks 70.41 · iCal-kalenderne fra Homey-tillegg 1.4.0 → calendar.<navn> (state = pågår nå, som i HA). Hendelsene
    // hentes av callApi('GET', 'calendars/<id>?start&end') fra raw.tillegg.kalender.ical.
    const kBrukt = new Set();
    (K.ical || []).forEach((k) => {
      let eid = 'calendar.' + (slug(k.navn) || 'kalender');
      if (kBrukt.has(eid) || states[eid]) eid = 'calendar.' + slug((k.navn || 'kalender') + '_' + k.id);
      kBrukt.add(eid);
      const nowMs = Date.now(), evs = k.events || [];
      const ms = (e, end) => { const v = end ? e.end : e.start; return e.allDay ? new Date(v + 'T00:00:00').getTime() : Date.parse(v); };
      const cur = evs.find((e) => ms(e) <= nowMs && ms(e, true) > nowMs), nxt = cur || evs.find((e) => ms(e) > nowMs);
      const t = iso(K.at);
      put(eid, { state: cur ? 'on' : 'off', attributes: { friendly_name: k.navn || 'Kalender', icon: 'mdi:calendar', color: k.farge || undefined, kilde: 'homey-tillegg', homey_cal_id: k.id,
        ...(nxt ? { message: nxt.summary, start_time: nxt.start, end_time: nxt.end, all_day: !!nxt.allDay, location: nxt.location || '', description: nxt.description || '' } : {}), ...(k.feil ? { feil: k.feil } : {}) }, last_changed: t, last_updated: t },
        { device_id: null, area_id: null, platform: 'ical', unique_id: 'ki_tillegg_ical_' + k.id }, { kind: 'ro' });
    });
  }
  // Fiks 70.46 · Enhetsforbruk fra Homey-tillegg 1.5.0 (GET /forbruk) → samme sensorer som ki_enhetsforbruk i HA:
  // sensor.<enhet>_energy_daily|_monthly|_yearly (kWh) og sensor.um_daily_cost_<enhet>|um_monthly_cost_<enhet> (kr, spot)
  // + _norgespris. Huset → sensor.ki_energi_forbruk_maned/_aar (søsken til «Forbruk i dag», som Strøm-kortet finner).
  // Kurser-treet (Kategorier + Kurser/Rom) ligger på sensor.ki_enhetsforbruk_kurser (attributtet kurs).
  // Fiks 70.62 · Klima på Homey: det HA-integrasjonen gir Klima-kortet, bygget fra KI Energi-appens /motor, /motorinnstillinger,
  // /hus, /husinnstillinger og /status: sonenes entiteter (W nå, rom, settpunkt, historikk), uregulert/styrt effekt, de siste
  // 12 timene, forventet effekt, sparing, prognoselæring, tilstedeværelse og håndklevarmerens sparing (også med Norgespris).
  {
    const M2 = raw.kiMotor && typeof raw.kiMotor === 'object' ? raw.kiMotor : null, MI = raw.kiMotorInnst || {}, HU = raw.kiHus && typeof raw.kiHus === 'object' ? raw.kiHus : null, HI = raw.kiHusInnst || null, ST = raw.kiStatus || {};
    const tN = new Date().toISOString(), tall = (x) => (typeof x === 'number' && isFinite(x) ? x : null), r2 = (x) => Math.round(x * 100) / 100;
    const reg = (k) => ({ device_id: null, area_id: null, platform: 'ki_energi', unique_id: 'ki_energi_' + k }), kx = { kind: 'kienergi', id: 'motor', cap: '' };
    const sput = (eid, state, attrs, ix) => { if (!states[eid]) put(eid, { state: String(state == null ? 'unknown' : state), attributes: attrs || {}, last_changed: tN, last_updated: tN }, reg(eid.split('.')[1]), ix || kx); };
    // 1) Sonene: entitetene bak hver sone (termostat, effektmålere, temperaturføler) → «W nå», «rom», «settpunkt» og grafene
    const L = states['sensor.ki_laster'] && states['sensor.ki_laster'].attributes.kilde === 'app' ? states['sensor.ki_laster'].attributes.laster : null;
    if (L && L.length) {
      const byDev = {};
      Object.keys(index).forEach((eid) => { const ix = index[eid]; if (ix && ix.kind === 'device' && ix.id) (byDev[ix.id] = byDev[ix.id] || []).push(eid); });
      const ent = (id, cap) => (byDev[id] || []).find((e) => index[e].cap === cap) || null;
      const ZI = Array.isArray(MI.soner) ? MI.soner : [];
      L.forEach((l) => {
        const zi = ZI.find((z) => z && String(z.key) === String(l.key)) || {}, E = new Set();
        const ref = (x) => (x && typeof x === 'object' ? [x.enhet || x.id, x.kap || x.cap] : [x, null]);
        (Array.isArray(zi.termostater) ? zi.termostater : []).forEach((t) => { const [id] = ref(t); (byDev[id] || []).forEach((e) => { if (e.startsWith('climate.') || index[e].cap === 'measure_power') E.add(e); }); });
        [].concat(zi.effekt || [], zi.effektmaalere || []).forEach((x) => { const [id, kp] = ref(x), e = ent(id, kp || 'measure_power'); if (e) E.add(e); });
        if (zi.temp) { const [id, kp] = ref(zi.temp), e = ent(id, kp || 'measure_temperature'); if (e) E.add(e); }
        const ents = [...E], sk = slug(l.key);
        // Ingen egen måler/føler i Homey-modellen: motorens egne tall for sonen (nå-verdier)
        if (!ents.some((e) => e.startsWith('sensor.') && /power|effekt|_w$/i.test(e)) && tall(l.effekt_w) != null) { const e = 'sensor.ki_sone_' + sk + '_effekt'; sput(e, Math.round(l.effekt_w), { friendly_name: l.navn + ' effekt', unit_of_measurement: 'W', device_class: 'power', state_class: 'measurement' }); ents.push(e); }
        if (!ents.some((e) => e.startsWith('climate.') || (e.startsWith('sensor.') && /temp/i.test(e))) && tall(l.naa) != null) { const e = 'sensor.ki_sone_' + sk + '_temp'; sput(e, l.naa, { friendly_name: l.navn + ' temperatur', unit_of_measurement: '°C', device_class: 'temperature', state_class: 'measurement' }); ents.push(e); }
        l.entiteter = ents;
        if (l.prio == null && zi.prio != null) l.prio = zi.prio;
      });
    }
    if (M2) {
      // 2) Uregulert og styrt effekt (W). Historikken kommer fra Energimotor-enhetens Insights når den finnes.
      const em = devs.find((d) => d && d.capabilitiesObj && (d.capabilitiesObj.ki_uregulert_effekt || d.capabilitiesObj.ki_styrt_effekt));
      const W = { unit_of_measurement: 'W', device_class: 'power', state_class: 'measurement' };
      const dix = (c) => { const o = em && em.capabilitiesObj[c]; return o ? { kind: 'device', id: em.id, cap: c, scale: /^kw$/i.test(String(o.units || '')) ? 1000 : 1 } : kx; };
      if (tall(M2.uregulert_kw) != null) sput('sensor.ki_uregulert_effekt', Math.round(M2.uregulert_kw * 1000), { friendly_name: 'Uregulert effekt', ...W }, dix('ki_uregulert_effekt'));
      if (tall(M2.styrt_w) != null) sput('sensor.ki_styrt_effekt', Math.round(M2.styrt_w), { friendly_name: 'Styrt effekt', ...W }, dix('ki_styrt_effekt'));
      // 3) Forventet effekt: 15 min = motorens forventning; 1 t og 2 t fra sonenes timeplan (u × lært effekt) + prognosen
      if (tall(M2.forventet_kw) != null) {
        const Z = Array.isArray(M2.soner) ? M2.soner : [], harPlan = Z.some((z) => z && Array.isArray(z.plan) && z.plan.length > 2), pr = tall(M2.prognose_uregulert_kw) ?? tall(M2.uregulert_kw) ?? 0, res = tall(M2.reservert_kw) || 0;
        const om = (h) => (harPlan ? r2(pr + res + Z.reduce((q, z) => q + (z && z.styrt !== false && Array.isArray(z.plan) && z.plan[h] ? (Number(z.plan[h].u) || 0) * (Number((z.modell || {}).effekt_kw) || 0) : 0), 0)) : undefined);
        sput('sensor.ki_prognose', M2.forventet_kw, { friendly_name: 'Prognose', unit_of_measurement: 'kW', om_15_min_kw: M2.forventet_kw, om_30_min_kw: M2.forventet_kw, om_60_min_kw: om(1), om_120_min_kw: om(2), forklaring: M2.forklaring || '' });
      }
      if (tall(M2.forventet_time_kwh) != null) sput('sensor.ki_estimert_timesforbruk', M2.forventet_time_kwh, { friendly_name: 'Estimert timesforbruk', unit_of_measurement: 'kWh' });
      // 4) Sparing: motorens sparerapport (rom + bereder) → «KI sparer» og «Månedens tall»
      const sp = M2.spart && typeof M2.spart === 'object' ? M2.spart : null, N0 = ST.nettleie || {};
      const skygge = M2.aktiv === false ? 'Motoren er slått av, så ingenting spares ennå.' : M2.skygge ? 'Skyggemodus: motoren styrer ikke ovnene, så ingenting spares ennå.' : '';
      if (sp) {
        const romT = sp.rom_med != null && sp.rom_totalt != null ? `${sp.rom_med} av ${sp.rom_totalt} rom er med` : '', dg = sp.dager ? `målt i ${String(sp.dager).replace('.', ',')} døgn` : '';
        const merk = [skygge, (ST.pris || {}).norgespris_aktiv ? 'Regnet med Norgespris.' : '', 'Mot å holde dagtemperatur hele døgnet – et estimat.'].filter(Boolean).join(' ');
        sput('sensor.ki_sparing', sp.kr ?? 0, { friendly_name: 'KI sparer', unit_of_measurement: 'kr', total_kr_maned: sp.kr ?? 0, total_kwh_maned: sp.rom_kwh_spart ?? 0, merknad: merk,
          poster: { motor: { kr: sp.rom_kr ?? 0, kwh: sp.rom_kwh_spart ?? 0, tekst: [romT, dg].filter(Boolean).join(' · ') }, ...(sp.bereder_kwh || sp.bereder_kr ? { bereder: { kr: sp.bereder_kr ?? 0, kwh: 0, tekst: 'flyttet til billigere timer' } } : {}) } });
        const td = tall(N0.neste_trinn_pris) != null && tall(N0.kapasitetsledd) != null ? r2(N0.neste_trinn_pris - N0.kapasitetsledd) : undefined;
        sput('sensor.ki_besparelse', sp.kr ?? 0, { friendly_name: 'Besparelse', unit_of_measurement: 'kr', trinn_diff_kr: td, merknad: merk, rom_kr: sp.rom_kr, bereder_kr: sp.bereder_kr, kwh_spart: sp.rom_kwh_spart });
      }
      // 5) Prognoselæring: adaptiv reserve når profilen har nok timer
      const pt = M2.prognose_treff && typeof M2.prognose_treff === 'object' ? M2.prognose_treff : null;
      if (pt || tall(M2.reserve_kw) != null) sput('sensor.ki_prognoselaering', pt && pt.n >= 12 ? 'aktiv' : 'laerer', { friendly_name: 'Prognoselæring', forventet_slutt_kwh: M2.forventet_time_kwh, kwh: pt && tall(pt.feil_kw) != null ? Math.abs(pt.feil_kw) : 0, strategisk_reserve_kwh: tall(M2.reserve_kw) ?? 0, n: pt ? pt.n || 0 : 0, kilde: 'lastprofil', grunn: pt && pt.n < 12 ? 'Lastprofilen har for få timer ennå.' : '' });
    }
    // 6) De siste 12 timene (kWh per klokketime fra strømmålerens Insights) + nettleietrinnene
    { const N1 = ST.nettleie && typeof ST.nettleie === 'object' ? ST.nettleie : null, T12 = Array.isArray(raw.kiTimer12) ? raw.kiTimer12 : [];
      if (N1 || T12.length) sput('sensor.ki_nettleie', N1 ? N1.kapasitetsledd : null, { friendly_name: 'Nettleie', unit_of_measurement: 'kr', timer_siste_12: T12, ...(N1 ? { kapasitetsledd: N1.kapasitetsledd, neste_trinn_pris: N1.neste_trinn_pris, margin_kw: N1.margin_kw, trinn_tekst: N1.trinn_tekst, snitt_topp_kw: N1.snitt_topp_kw } : {}) }); }
    // 7) Tilstedeværelse (Bortemodus) fra husmotoren
    if (HU && HU.modus != null) {
      const mo = String(HU.modus), venter = /venter/i.test(mo), hjk = /hjemkomst/i.test(mo);
      const stt = HU.ferie || /ferie/i.test(mo) ? 'borte_lenge' : venter ? 'hjemkomst' : hjk || HU.borte || /^borte/i.test(mo) ? 'borte' : HU.alle_borte || /alle ute/i.test(mo) ? 'kort_tur' : 'hjemme';
      const siden = HU.borte_siden ? new Date(HU.borte_siden).valueOf() : NaN, hg = HU.helg || {};
      sput('sensor.ki_tilstedevaerelse', stt, { friendly_name: 'Tilstedeværelse', tekst: mo, minutter_borte: stt !== 'hjemme' && isFinite(siden) ? Math.max(0, Math.round((Date.now() - siden) / 60000)) : undefined,
        hjemkomst_aktiv: !!(HU.hjemkomst || hjk || venter), hjemkomst_planlagt: HU.hjemkomst || undefined, hjemkomst_tid: HU.hjemkomst_kl || undefined, venter_svar: !!(hg.spurt && !hg.svar),
        personer_hjemme: Array.isArray(HU.personer) ? HU.personer.filter((x) => x && x.hjemme).map((x) => x.navn) : undefined });
    }
    // 8) Funksjoner appen ikke har / som ikke er satt opp, vises ikke som «KI-styring av»
    const SS = states['sensor.ki_energi_status'];
    if (SS && SS.attributes && SS.state !== 'unavailable') {
      if (SS.attributes.gardiner === undefined && !states['sensor.ki_gardiner']) SS.attributes.gardiner = false;
      if (HI && typeof HI === 'object') {
        if (SS.attributes.hanklevarmer === undefined) SS.attributes.hanklevarmer = !!(HI.hanklevarmer && HI.hanklevarmer.bryter && HI.hanklevarmer.bryter.enhet);
        if (SS.attributes.vvb_bryter === undefined) SS.attributes.vvb_bryter = !!(HI.vvb && HI.vvb.bryter && HI.vvb.bryter.enhet);
      }
    }
    // 9) Håndklevarmeren: spart mot å stå på hele døgnet (planen: av utenfor vinduene), priset med dagens totalpris (også Norgespris)
    const HK = states['sensor.ki_hanklevarmer'], hi = HI && HI.hanklevarmer;
    if (HK && hi && hi.styr !== false) {
      const hm = (t) => { const m = /^(\d{1,2}):(\d{2})/.exec(String(t || '')); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };
      const nd = new Date(), nm = nd.getHours() * 60 + nd.getMinutes();
      const vin = [[hm(hi.morgenStart), hm(hi.morgenSlutt)], [hm(hi.kveldStart), hm(hi.kveldSlutt)]].filter(([f, t]) => f != null && t != null && t > f);
      const paDag = vin.reduce((q, [f, t]) => q + (t - f), 0), paNaa = vin.reduce((q, [f, t]) => q + Math.max(0, Math.min(nm, t) - f), 0);
      const mW = tall(HK.attributes.effekt_w), nomW = HK.state === 'pa' && mW > 5 ? mW : (Number(hi.nominellKw) > 0 ? Number(hi.nominellKw) * 1000 : mW > 5 ? mW : 46);
      const P0 = ST.pris || {}, pris = tall(P0.total) ?? tall(P0.strompris) ?? tall(P0.spot) ?? 1, kW = nomW / 1000, avT = (1440 - paDag) / 60;
      Object.assign(HK.attributes, { effekt_nominell_w: Math.round(nomW), pa_min_i_dag: paNaa + Math.max(0, 1440 - nm), spart_kwh_i_dag: r2(kW * Math.max(0, nm - paNaa) / 60),
        spart_kr_maned: r2(kW * avT * (nd.getDate() - 1 + nm / 1440) * pris), spart_kr_ar: Math.round(kW * avT * 365 * pris), pris_kr_kwh: pris, norgespris: !!P0.norgespris_aktiv });
    }
  }
  // Fiks 70.61 · Vannforbruk fra Homey-tillegg 1.6.0 (GET /vann) → KI Vann-kontrakten som Vanning-kortet leser:
  // sensor.hjemme_vann_i_dag (L, attributtene integrasjon/per_person/hendelser/mal), sensor.hjemme_<kategori>_i_dag,
  // _vannkostnad_i_dag, _forklart_av_sensorene, _modell og _storste_forbruker_i_dag. Kalenderen kommer fra døgnarkivet.
  const VN = raw.vann;
  if (VN && VN.integrasjon === 'ki_vann' && VN.maaler) {
    const t0 = VN.oppdatert || iso(), fr = { device_id: null, area_id: null, platform: 'ki_vann' }, d = VN.i_dag || {}, P = VANN_P;
    const vput = (k, state, attrs) => put(P + k, { state: String(state == null ? 'unknown' : state), attributes: { integrasjon: 'ki_vann', ...attrs }, last_changed: t0, last_updated: t0 }, fr, { kind: 'ro' });
    const L = { unit_of_measurement: 'L', device_class: 'water', state_class: 'total' };
    vput('vann_i_dag', d.total ?? 0, { friendly_name: 'Vann i dag', ...L, per_person: d.per_person ?? undefined, hendelser: VN.hendelser || [], mal: VN.mal || undefined, maaler: VN.maaler.navn });
    VANN_KAT.forEach(([k, nm]) => vput(k + '_i_dag', (d.kat || {})[k] ?? 0, { friendly_name: nm + ' i dag', ...L }));
    // Fiks 70.63: vannmåleren (m³) i toppkortet – også når appen (f.eks. Quandify) melder den under et eget kapabilitetsnavn
    if (typeof VN.maaler.verdi_m3 === 'number') put(P + 'vannmaler', { state: String(VN.maaler.verdi_m3), attributes: { integrasjon: 'ki_vann', friendly_name: VN.maaler.navn || 'Vannmåler', unit_of_measurement: 'm³', device_class: 'water', state_class: 'total_increasing' }, last_changed: VN.maaler.oppdatert || t0, last_updated: VN.maaler.oppdatert || t0 },
      fr, VN.maaler.id && VN.maaler.kap ? { kind: 'device', id: VN.maaler.id, cap: VN.maaler.kap } : { kind: 'ro' });
    if (d.kr != null) vput('vannkostnad_i_dag', d.kr, { friendly_name: 'Vannkostnad i dag', unit_of_measurement: 'kr', device_class: 'monetary', state_class: 'total' });
    vput('forklart_av_sensorene', d.forklart, { friendly_name: 'Forklart av sensorene', unit_of_measurement: '%' });
    const mo = VN.modell || {};
    vput('modell', mo.tilstand || 'ny', { friendly_name: 'Vannmodell', timer_i_vindu: mo.laert || 0, vinduer: mo.vinduer || 0, rater: mo.rater || {}, kilder: VN.kilder || undefined });
    vput('storste_forbruker_i_dag', d.storste || 'unknown', { friendly_name: 'Største forbruker i dag' });
  }
  const F = raw.forbruk;
  if (F && Array.isArray(F.enheter)) {
    const t0 = F.oppdatert || iso(), fr = { device_id: null, area_id: null, platform: 'ki_enhetsforbruk' }, sl = {};
    const r3 = (x) => (x == null ? null : Math.round(x * 1000) / 1000), r2 = (x) => (x == null ? null : Math.round(x * 100) / 100);
    const eKwh = (eid, v, nm, per, extra) => put(eid, { state: String(r3(v) ?? 0), attributes: { friendly_name: nm, unit_of_measurement: 'kWh', device_class: 'energy', state_class: 'total', integrasjon: 'ki_enhetsforbruk', periode: per, ...(extra || {}) }, last_changed: t0, last_updated: t0 }, fr, { kind: 'ro' });
    const eKr = (eid, v, nm, per, extra) => put(eid, { state: String(r2(v) ?? 0), attributes: { friendly_name: nm, unit_of_measurement: 'kr', device_class: 'monetary', state_class: 'total', integrasjon: 'ki_enhetsforbruk', periode: per, ...(extra || {}) }, last_changed: t0, last_updated: t0 }, fr, { kind: 'ro' });
    F.enheter.forEach((e) => {
      let k = slug(e.navn) || 'enhet';
      if (Object.values(sl).includes(k) || states['sensor.' + k + '_energy_daily']) k = slug(e.navn + '_' + String(e.id).slice(0, 4));
      sl[e.id] = k;
      const ex = { homey_device: e.id, kategori: e.kategori, kurs: e.kurs || undefined, rom: e.sone || undefined, kilde: e.kilde };
      eKwh('sensor.' + k + '_energy_daily', e.dag.kwh, e.navn + ' energi i dag', 'dag', { ...ex, forrige: e.forrige_dag ? e.forrige_dag.kwh : null });
      eKwh('sensor.' + k + '_energy_monthly', e.maaned.kwh, e.navn + ' energi denne måneden', 'maaned', { ...ex, forrige: e.forrige_maaned ? e.forrige_maaned.kwh : null });
      eKwh('sensor.' + k + '_energy_yearly', e.aar.kwh, e.navn + ' energi i år', 'aar', ex);
      eKr('sensor.um_daily_cost_' + k, e.dag.spot, e.navn + ' kostnad i dag', 'dag', ex);
      eKr('sensor.um_monthly_cost_' + k, e.maaned.spot, e.navn + ' kostnad denne måneden', 'maaned', ex);
      eKr('sensor.um_daily_cost_' + k + '_norgespris', e.dag.np, e.navn + ' kostnad i dag (Norgespris)', 'dag', ex);
      eKr('sensor.um_monthly_cost_' + k + '_norgespris', e.maaned.np, e.navn + ' kostnad denne måneden (Norgespris)', 'maaned', ex);
    });
    const H = F.hus || {};
    const KB = states['sensor.ki_energi_forbruk_i_dag'] ? 'sensor.ki_energi_forbruk' : 'sensor.ki_forbruk_hus';
    if (H.dag && !states[KB + '_i_dag']) eKwh(KB + '_i_dag', H.dag.kwh, 'Forbruk i dag', 'dag');
    if (H.maaned && !states[KB + '_maned']) eKwh(KB + '_maned', H.maaned.kwh, 'Forbruk denne måneden', 'maaned', { forrige: H.forrige_maaned ? H.forrige_maaned.kwh : null });
    if (H.aar && !states[KB + '_aar']) eKwh(KB + '_aar', H.aar.kwh, 'Forbruk i år', 'aar');
    const tot = { energy_daily: 'sensor.ki_forbruk_hus_energy_daily', energy_monthly: 'sensor.ki_forbruk_hus_energy_monthly', cost_daily: 'sensor.um_daily_cost_ki_forbruk_hus', cost_monthly: 'sensor.um_monthly_cost_ki_forbruk_hus' };
    if (H.dag) { eKwh(tot.energy_daily, H.dag.kwh, 'Hele huset energi i dag', 'dag'); eKr(tot.cost_daily, H.dag.spot, 'Hele huset kostnad i dag', 'dag'); eKr(tot.cost_daily + '_norgespris', H.dag.np, 'Hele huset kostnad i dag (Norgespris)', 'dag'); }
    if (H.aar) eKwh('sensor.ki_forbruk_hus_energy_yearly', H.aar.kwh, 'Hele huset energi i år', 'aar');
    if (H.maaned) { eKwh(tot.energy_monthly, H.maaned.kwh, 'Hele huset energi denne måneden', 'maaned'); eKr(tot.cost_monthly, H.maaned.spot, 'Hele huset kostnad denne måneden', 'maaned'); eKr(tot.cost_monthly + '_norgespris', H.maaned.np, 'Hele huset kostnad denne måneden (Norgespris)', 'maaned'); }
    // Fiks 70.64 · Strøm → Norgespris og Strømregning på Homey. Homey-tillegg fører huset per døgn/måned/år med kostnad
    // både med spotpris og med Norgespris (samme nettleie og avgifter i begge) → spart = spot − Norgespris. KI Energi
    // har månedens regning (strøm, nettleie, avgifter); døgnene fordeles etter månedens andeler (et anslag per post –
    // summen per døgn er den førte). Navnene er de Strøm-kortet leser (60-strom-regning.js).
    {
      const KS = raw.kiStatus || {}, P1 = KS.pris || {}, M1 = KS.maaned || {}, nk = (x) => (typeof x === 'number' && isFinite(x) ? x : null);
      const NB = 'sensor.norgespris_besparelse_', PC = 'sensor.strommaler_strommaler_powercalc_';
      const ymd = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const nd = new Date(), iDag = ymd(nd), man = new Date(nd.getFullYear(), nd.getMonth(), nd.getDate() - ((nd.getDay() + 6) % 7)), manId = ymd(man);
      const dagerA = (Array.isArray(F.dager) ? F.dager : []).filter((x) => x && x.id && x.id !== iDag);
      const alle = H.dag ? [...dagerA, { ...H.dag, id: iDag }] : dagerA;
      const sumP = (L) => (L.length ? L.reduce((q, x) => ({ kwh: q.kwh + (x.kwh || 0), spot: q.spot + (x.spot || 0), np: q.np + (x.np || 0) }), { kwh: 0, spot: 0, np: 0 }) : null);
      const uke = sumP(alle.filter((x) => x.id >= manId && x.id <= iDag));
      const per = { dag: ['daily', H.dag], uke: ['weekly', uke], maned: ['monthly', H.maaned], ar: ['yearly', H.aar] };
      const nm = { dag: 'i dag', uke: 'denne uken', maned: 'denne måneden', ar: 'i år' };
      Object.keys(per).forEach((k) => {
        const [pc, X] = per[k]; if (!X || !(X.kwh > 0)) return;
        if (!states[NB + k]) eKr(NB + k, X.spot - X.np, 'Spart med Norgespris ' + nm[k], k);
        if (!states[PC + pc + '_energy_cost_2']) eKr(PC + pc + '_energy_cost_2', X.spot, 'Kostnad med spotpris ' + nm[k], k);
        if (!states[PC + pc + '_energy_cost_3']) eKr(PC + pc + '_energy_cost_3', X.np, 'Kostnad med Norgespris ' + nm[k], k);
      });
      // Denne timen: prisforskjellen nå (alternativet − egen avtale) × timens forbruk
      const pf = nk(P1.prisforskjell_norgespris), tk = nk(KS.time && KS.time.kwh);
      if (pf != null && tk != null && !states[NB + 'time']) eKr(NB + 'time', (P1.har_norgespris ? pf : -pf) * tk, 'Spart med Norgespris denne timen', 'time');
      // Regningsboka: døgn (sum = det som faktisk ble betalt: Norgespris når avtalen er aktiv, ellers spot)
      const medNp = P1.har_norgespris != null ? !!P1.har_norgespris : !!P1.norgespris_aktiv;
      const betalt = (x) => (medNp ? x.np : x.spot);
      const st1 = nk(M1.strom_kr), av1 = nk(M1.avgifter_kr), ne1 = nk(M1.nettleie_kr), so1 = nk(M1.stromstotte_kr) || 0;
      let andel = null;
      if (st1 != null && ne1 != null) {
        let ne = ne1; const tot1 = nk(M1.kostnad_kr);
        if (av1 != null && tot1 != null && Math.abs(st1 + ne1 - so1 - tot1) + 0.5 < Math.abs(st1 + ne1 + av1 - so1 - tot1)) ne = Math.max(0, ne1 - av1); // avgiftene ligger i nettleien
        const T1 = st1 - so1 + ne + (av1 || 0);
        if (T1 > 0) andel = { kostnad: (st1 - so1) / T1, nettleie: ne / T1, avgifter: (av1 || 0) / T1 };
      }
      const poster = (sum) => (sum == null ? null : andel ? { kostnad: r2(sum * andel.kostnad), nettleie: r2(sum * andel.nettleie), avgifter: r2(sum * andel.avgifter) } : { kostnad: r2(sum) });
      const rad = (x) => ({ dato: x.id, sum: r2(betalt(x)), poster: poster(betalt(x)), energi: { forbruk_totalt: r3(x.kwh) }, pagaende: x.id === iDag });
      const dagerB = alle.filter((x) => /^\d{4}-\d\d-\d\d$/.test(x.id)).map(rad);
      if (dagerB.length && !Object.keys(states).some((id) => { const at = states[id].attributes; return at && at.integrasjon === 'ki_enhetsforbruk' && at.type === 'regning'; })) {
        const MN = ['januar', 'februar', 'mars', 'april', 'mai', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'desember'], aar = String(nd.getFullYear());
        const mArk = {}; (Array.isArray(F.maneder) ? F.maneder : []).forEach((x) => { if (x && x.id) mArk[x.id] = x; });
        if (H.forrige_maaned && H.forrige_maaned.id) mArk[H.forrige_maaned.id] = H.forrige_maaned;
        if (H.maaned) mArk[aar + '-' + String(nd.getMonth() + 1).padStart(2, '0')] = H.maaned;
        const maneder = MN.map((navn, i) => { const x = mArk[aar + '-' + String(i + 1).padStart(2, '0')], sum = x && x.kwh > 0 ? betalt(x) : null; return { navn, sum: r2(sum), poster: poster(sum), energi: x ? { forbruk_totalt: r3(x.kwh) } : null, pagaende: i === nd.getMonth(), fremtid: i > nd.getMonth() }; });
        const idg = dagerB.find((x) => x.pagaende) || null, iAr = H.aar && H.aar.kwh > 0 ? betalt(H.aar) : maneder.reduce((q, m) => q + (m.sum || 0), 0);
        put('sensor.ki_stromregning', { state: String(idg ? idg.sum : 0), attributes: { friendly_name: 'Strømregning', unit_of_measurement: 'kr', device_class: 'monetary', integrasjon: 'ki_enhetsforbruk', type: 'regning', kilde: 'Homey-tillegg + KI Energi',
          poster_anslag: !!andel, i_dag: idg ? idg.sum : null, poster_i_dag: idg ? idg.poster : null, denne_uken: uke ? r2(betalt(uke)) : null, i_ar: r2(iAr), ar: nd.getFullYear(), dager: dagerB, maneder }, last_changed: t0, last_updated: t0 }, fr, { kind: 'ro' });
      }
    }
    // Kurser-treet (samme skjema som ki-energi-card-strom / Strøm → Kurser)
    const byId = Object.fromEntries(F.enheter.map((e) => [e.id, e]));
    const leaf = (id) => { const e = byId[id], k = sl[id]; return e && k && !e.skjul ? { name: e.navn, cost_daily: 'sensor.um_daily_cost_' + k, cost_monthly: 'sensor.um_monthly_cost_' + k, energy_daily: 'sensor.' + k + '_energy_daily', energy_monthly: 'sensor.' + k + '_energy_monthly' } : null; };
    const leaves = (ids) => (ids || []).map(leaf).filter(Boolean);
    const KAT = F.kategorier || [], topp = KAT.filter((k) => !k.under);
    const node = (k) => {
      const subs = KAT.filter((x) => x.under === k.id);
      const children = subs.length ? subs.map((x) => ({ name: x.navn, icon: x.ikon, color: x.farge, children: leaves(x.enheter) })).filter((x) => x.children.length) : leaves(k.enheter);
      return { name: k.navn, icon: k.ikon, color: k.farge, children };
    };
    const kursG = (F.kurser || []).length
      ? { title: 'Kurser', subtitle: 'Per sikringskurs', items: F.kurser.map((k) => ({ name: k.navn, icon: 'mdi:fuse', fuse: k.id, amp: k.amp || 16, children: leaves(k.enheter) })).filter((x) => x.children.length) }
      : { title: 'Rom', subtitle: 'Per rom', items: (F.rom || []).map((r) => ({ name: r.navn, icon: 'mdi:door', children: leaves(r.enheter) })).filter((x) => x.children.length) };
    const kurs = {
      title: 'Energi', price_entity: states['sensor.ki_energi_strompris'] ? 'sensor.ki_energi_strompris' : undefined, alt_suffix: '_norgespris',
      default_period: 'day', default_unit: 'kr', default_price: 'spot', default_view: 'enkel', remember_view: true,
      totals: { cost_daily: tot.cost_daily, cost_monthly: tot.cost_monthly, energy_daily: tot.energy_daily, energy_monthly: tot.energy_monthly },
      groups: [{ title: 'Kategorier', subtitle: 'På tvers av rom', items: topp.map(node).filter((x) => x.children.length) }, kursG].filter((g) => g.items.length),
    };
    put('sensor.ki_enhetsforbruk_kurser', { state: String(F.enheter.filter((e) => !e.skjul).length), attributes: { friendly_name: 'Enhetsforbruk', icon: 'mdi:fuse', integrasjon: 'ki_enhetsforbruk', type: 'kurser', kurs, hovedmaaler: F.hovedmaaler ? F.hovedmaaler.navn : null, kilde: F.kilde }, last_changed: t0, last_updated: t0 }, fr, { kind: 'ro' });
  }
  const sun = raw.geo ? sunState(now, raw.geo.latitude, raw.geo.longitude) : null;
  if (sun) put('sun.sun', sun, { device_id: null, area_id: null }, { kind: 'sun' });
  return { states, entities, devices, areas, floors, index };
}

// Gjenbruk uendrede objekter, så kortene ikke tegnes på nytt uten grunn (som HA)
function keepSame(prev, next) {
  if (!prev) return next;
  const out = {};
  let same = Object.keys(prev).length === Object.keys(next).length;
  for (const k in next) {
    const p = prev[k], n = next[k];
    if (p && JSON.stringify(p) === JSON.stringify(n)) out[k] = p;
    else { out[k] = n; same = false; }
  }
  return same ? prev : out;
}

// HA-tidsstempler → Insights-oppløsning som dekker perioden
const RES = [['lastHour', 1], ['last6Hours', 6], ['last24Hours', 24], ['last7Days', 168], ['last14Days', 336], ['last31Days', 744], ['last3Months', 2232], ['last6Months', 4464], ['last2Years', 17520]];
export const resolutionFor = (start) => { const h = (Date.now() - start) / 36e5; return (RES.find(([, n]) => n * 1.02 >= h) || RES[RES.length - 1])[0]; }; // litt slingringsmonn: «siste 24 t» skal gi last24Hours
const PERIOD = { '5minute': 3e5, hour: 36e5, day: 864e5, week: 6048e5, month: 2592e6 };

/* ───────────── Tilkobling ───────────── */

export async function connect(onChange, opts) {
  opts = opts || {};
  let auth = lsGet(AUTH_KEY, null);
  if (!auth || !auth.url || (!auth.token && auth.kind !== 'cloud')) throw new InvalidAuth('Ikke koblet til Homey');
  // Eldre innlogging (før flere Homeyer): lokal adresse + skyadresse fra Homey-ID-en, og inn i lista
  if (!auth.kind) { auth = { ...auth, kind: 'key', local: auth.local || auth.url, remote: auth.remote || remoteUrl(auth.homeyId) }; lsSet(AUTH_KEY, auth); remember(auth); }
  // Sky-Homey uten økt (nettopp valgt i «Bytt sted») → ny økt; ellers lokal adresse hjemme og skyen ute
  if (auth.kind === 'cloud' && auth.key && auth.token !== auth.key) auth = await cloudSession(auth);
  else if (auth.kind === 'cloud' && !auth.token) auth = await cloudSession(auth);
  else if (!opts.fixedUrl) { const u = await pickUrl(auth); if (u !== auth.url) { auth = { ...auth, url: u }; lsSet(AUTH_KEY, auth); } }
  let url = auth.url, token = auth.token;
  /* Fiks 70.60 · Fjerntilgang hvor som helst: adressen velges ikke bare ved oppstart. Nettverksfeil (ikke svar fra
   * den lokale adressen når du har gått hjemmefra, eller fra skyen uten nett), appen kommer fram igjen og nettet
   * bytter (wifi ↔ mobil) → lokal adresse testes på nytt (2,5 s), ellers skyen (https://<homeyId>.connect.athom.com).
   * Sanntidskoblingen kobles på nytt mot den nye adressen. Hjemme igjen → tilbake til den lokale. */
  let liveSock = null, switching = null, restartLive = () => {};
  const netErr = (e) => !!e && !(e instanceof InvalidAuth) && !e.code && !/^HTTP |^Mangler tilgang/.test(String(e.message || ''));
  const otherUrl = () => [auth.local || '', auth.remote || remoteUrl(auth.homeyId) || ''].find((u) => u && u !== url) || null;
  const switchUrl = (why) => {
    if (opts.fixedUrl) return Promise.resolve(false);
    if (switching) return switching;
    switching = (async () => {
      let nu = null;
      try { nu = await pickUrl({ ...auth, url }); } catch (e) { nu = null; }
      if (!nu || nu === url) nu = why === 'feil' ? otherUrl() : null;
      if (!nu || nu === url) return false;
      dlog('nett', 'bytter til ' + (nu === (auth.remote || remoteUrl(auth.homeyId)) ? 'skyen' : 'lokal adresse') + ' (' + why + ')');
      url = nu; auth = { ...auth, url: nu }; lsSet(AUTH_KEY, auth); remember(auth);
      try { raw.url = nu; changed(); } catch (e) { /* bilder (kamera, albumbilde, avatarer) peker til den nye adressen */ }
      try { restartLive(); } catch (e) { /* */ }
      return true;
    })().finally(() => { switching = null; });
    return switching;
  };
  const call = async (m, p, b) => {
    try { return await api(url, token, m, p, b); }
    catch (e) {
      if (netErr(e) && (await switchUrl('feil'))) return api(url, token, m, p, b);
      // Utløpt sky-økt: hent en ny én gang og prøv igjen
      if (!(e instanceof InvalidAuth) || auth.kind !== 'cloud' || auth.key) throw e;
      auth = await cloudSession({ ...auth, token: '' }); url = auth.url; token = auth.token;
      return api(url, token, m, p, b);
    }
  };
  // «Bytt sted» i headeren lister Homeyene (src/06-server.js leser window.kiHomeySteder)
  if (typeof window !== 'undefined') {
    window.kiHomeySteder = {
      aktiv: () => (lsGet(AUTH_KEY, null) || {}).homeyId || '',
      liste: () => homeys().map((h) => { const st = homeyStyle(h.homeyId); return { id: h.homeyId, navn: st.navn || h.name || 'Homey', homeyNavn: h.name || 'Homey', ikon: st.ikon || '', farge: st.farge || '' }; }),
      // Fiks 70.10: eget navn, ikon og bakgrunnsfarge per Homey (lagres i appen, ikke på Homeyen)
      stil: (id) => homeyStyle(id),
      settStil: (id, st) => { setHomeyStyle(id, st); try { window.dispatchEvent(new CustomEvent('ki-homey-stil', { detail: { id } })); } catch (e) { /* */ } },
      sky: () => !!(auth.remote && url === auth.remote),
      bytt: (id) => { if (id === auth.homeyId) return; lsSet('ki-homey-manuell', Date.now()); if (useHomey(id)) location.reload(); },
      // Fiks 70.37: bytt automatisk til Homeyen der du er hjemme (Homey-brukerens «present»). Standard på.
      auto: () => lsGet('ki-homey-auto', true) !== false,
      settAuto: (on) => { lsSet('ki-homey-auto', !!on); if (on) lsSet('ki-homey-manuell', 0); try { window.dispatchEvent(new CustomEvent('ki-homey-stil', { detail: {} })); } catch (e) { /* */ } },
      leggTil: () => { location.href = new URL('../../index.html?setup', location.href).href; },
      // Alle Homeyene på Homey-kontoen: innlogging (Athom) eller ny henting når kontoen alt er logget inn
      fraKonto: () => { location.href = new URL('../../index.html?cloud', location.href).href; },
      konto: () => cloudLoggedIn(),
      // API-nøkkel på denne Homeyen (Homey-apper: innstillinger og appenes eget API). Sjekkes mot Homeyen før lagring.
      nokkel: async (key) => {
        key = String(key || '').trim();
        if (!key) throw new Error('Lim inn API-nøkkelen');
        await api(url, key, 'GET', 'manager/apps/app/');
        const n = { ...auth, token: key, ...(auth.kind === 'cloud' ? { key } : {}) };
        lsSet(AUTH_KEY, n); remember(n);
        location.reload();
      },
      harNokkel: () => auth.kind !== 'cloud' || !!auth.key,
    };
  }
  const ids = lsGet(IDS_KEY, {});
  const raw = { url, devices: {}, zones: {}, flows: {}, advflows: {}, folders: {}, users: {}, variables: {}, weather: null, geo: null };
  // Fiks 70.52: sist valgte ladestrøm per Tesla (Tesla-appen har ingen capability for ønsket strøm, bare målt)
  try { raw.teslaAmp = JSON.parse(localStorage.getItem('ki-tesla-amp') || '{}') || {}; } catch (e) { raw.teslaAmp = {}; }
  // Fiks 70.54: siste svar fra Homey-tillegg (kalendere, Sonarr/Radarr, opphold) per Homey, så Kalender-pillen og -popupen er der
  // med en gang appen starter – nettverkshentingen oppdaterer etterpå. Eldre enn ett døgn brukes ikke.
  const TC_KEY = 'ki-tillegg-cache:' + (auth.homeyId || '');
  try { const c = JSON.parse(localStorage.getItem(TC_KEY) || 'null'); if (c && c.t && Date.now() - c.t < 864e5 && c.v) raw.tillegg = c.v; } catch (e) { /* */ }
  // Fiks 70.55: får ikke hele svaret plass (f.eks. innebygde plakater), lagres det uten lange felt; resultatet vises i diagnosen
  let TC_STAT = null;
  const tcSave = (v) => {
    const slim = (x) => JSON.parse(JSON.stringify(x, (k, y) => (typeof y === 'string' && y.length > 600 ? undefined : y)));
    for (const [form, val] of [['hel', v], ['slank', v && slim(v)]]) {
      try { const txt = JSON.stringify({ t: Date.now(), v: val }); localStorage.setItem(TC_KEY, txt); TC_STAT = { lagret: form, kb: Math.round(txt.length / 1024) }; return; } catch (e) { TC_STAT = { feil: String((e && e.name) || e) }; }
    }
  };
  const forecast = { hourly: [], daily: [] };
  const opt = (p) => call('GET', p).catch((e) => { if (e instanceof InvalidAuth) throw e; return null; });

  let model = { states: {}, entities: {}, devices: {}, areas: {}, floors: {}, index: {} };
  let user = { id: '', name: auth.name || 'Homey', is_admin: true, is_owner: true };
  let config = null;

  const rebuild = () => {
    const before = JSON.stringify(ids);
    const m = buildModel(raw, ids);
    if (JSON.stringify(ids) !== before) lsSet(IDS_KEY, ids);
    model = { states: keepSame(model.states, m.states), entities: keepSame(model.entities, m.entities), devices: keepSame(model.devices, m.devices),
      areas: keepSame(model.areas, m.areas), floors: keepSame(model.floors, m.floors), index: m.index };
    // Fiks 70.33: ringeklokka slår seg av igjen etter 30 s – bygg på nytt da
    if (Object.keys(m.states).some((e) => /^binary_sensor\..+_doorbell$/.test(e) && m.states[e].state === 'on')) { clearTimeout(ringT); ringT = setTimeout(() => { rebuild(); onChange && onChange(); }, 31000); }
  };
  let ringT = 0;
  let pending = 0;
  const changed = () => { if (pending) return; pending = setTimeout(() => { pending = 0; rebuild(); onChange && onChange(); }, 30); };

  // Første lasting: enhetene må lykkes (ellers er nøkkelen/adressen feil), resten er valgfritt
  try { raw.devices = await call('GET', 'manager/devices/device/') || {}; }
  catch (e) { if (e instanceof InvalidAuth) throw e; throw new Error('Fikk ikke kontakt med Homey (' + (e.message || e) + ')'); }
  const [zones, flows, adv, folders, users, vars, me, sys, geo, appList, moods] = await Promise.all([
    opt('manager/zones/zone/'), opt('manager/flow/flow/'), opt('manager/flow/advancedflow/'), opt('manager/flow/flowfolder/'),
    opt('manager/users/user/'), opt('manager/logic/variable/'), opt('manager/users/user/me'), opt('manager/system/'), opt('manager/geolocation/option/location').then((g) => geoOf(g) || opt('manager/geolocation/')), opt('manager/apps/app/'), opt('manager/moods/mood/'),
  ]);
  // Fiks 70.11: installerte apper (bare ID-ene trengs – f.eks. om KI Energi finnes på denne Homeyen)
  raw.moods = moods && typeof moods === 'object' ? moods : {};
  if (appList && typeof appList === 'object') raw.apps = Object.fromEntries(vals(appList).filter((a) => a && a.id).map((a) => [a.id, { id: a.id, name: a.name || a.id }]));
  Object.assign(raw, { zones: zones || {}, flows: flows || {}, advflows: adv || {}, folders: folders || {}, users: users || {}, variables: vars || {} });
  // Fiks 70.43 · Homey 13 svarer 404 på manager/geolocation/ – posisjonen ligger i option/location (direkte eller som
  // { value }). Siste kjente posisjon huskes per Homey, og zone.home fra HA-posisjon brukes hvis Homey ikke har noen.
  raw.geo = geoOf(geo) || geoOf(lsGet('ki-homey-geo:' + auth.homeyId, null));
  if (raw.geo) lsSet('ki-homey-geo:' + auth.homeyId, raw.geo);
  if (me && me.id) user = { id: me.id, name: me.name || user.name, is_admin: me.role === 'owner' || me.role === 'manager', is_owner: me.role === 'owner', homey_role: me.role };
  const homeyName = homeyStyle(auth.homeyId).navn || (sys && (sys.homeyName || sys.name)) || auth.name || 'Homey';
  config = {
    location_name: homeyName, latitude: raw.geo ? raw.geo.latitude : null, longitude: raw.geo ? raw.geo.longitude : null, elevation: 0,
    unit_system: { length: 'km', mass: 'kg', temperature: '°C', volume: 'L', pressure: 'hPa', wind_speed: 'm/s', accumulated_precipitation: 'mm' },
    time_zone: (Intl.DateTimeFormat().resolvedOptions().timeZone) || 'Europe/Oslo', currency: 'NOK', country: 'NO', language: 'nb',
    version: 'homey-' + (auth.version || (sys && sys.homeyVersion) || ''), components: ['homey', 'person', 'sun', 'weather', 'frontend', 'input_boolean', 'input_number', 'input_text', 'script', 'scene'],
    state: 'RUNNING', external_url: auth.remote || null, internal_url: auth.local || url, platform: 'homey',
  };
  rebuild();

  // Vær fra met.no (Homeys posisjon), hver 30. min
  const loadWeather = async () => {
    if (!raw.geo) {
      const hz = raw.haPos && (raw.haPos.zones || []).find((z) => z.entity_id === 'zone.home');
      const g = hz && geoOf(hz.attributes);
      if (!g) return;
      raw.geo = g; lsSet('ki-homey-geo:' + auth.homeyId, g);
      config.latitude = g.latitude; config.longitude = g.longitude;
    }
    const la = raw.geo.latitude.toFixed(4), lo = raw.geo.longitude.toFixed(4);
    try {
      const r = await withTimeout(fetch('https://api.met.no/weatherapi/locationforecast/2.0/compact?lat=' + la + '&lon=' + lo, { headers: { Accept: 'application/json', 'User-Agent': 'ki-msh-homey/1.0 github.com/SebastianKristo/ki-msh' } }), 15000);
      if (!r.ok) throw new Error('HTTP ' + r.status);
      const w = metWeather(await r.json(), new Date());
      if (w) { raw.weather = w; forecast.hourly = w.forecast.hourly; forecast.daily = w.forecast.daily; fcSubs.forEach((f) => f()); changed(); }
    } catch (e) { /* uten nett: ingen værentitet */ }
  };
  const fcSubs = new Set();

  // ki-store og andre brukerdata lagres lokalt i appen (samme svar som frontend/get_user_data)
  const ud = lsGet(UD_KEY, {});
  // Fiks 70.14: det gamle standardoppsettet for headeren (Stor hilsen + fast 26–30 px på telefon) → Hilsen med 44 px
  // (bildene krymper før teksten), som i HA-demoen (70.12). Én gang per installasjon; andre valg røres ikke.
  try {
    const hd = ud.ki_dashboard && ud.ki_dashboard.cards && ud.ki_dashboard.cards['ki-home-header'];
    const ph = hd && hd.per_screen && hd.per_screen.phone;
    if (hd && !localStorage.getItem('ki-hdr-7014') && hd.mode === 'stor' && ph && Number(ph.size) <= 30) {
      hd.mode = 'hilsen'; delete ph.size;
      if (!Object.keys(ph).length) delete hd.per_screen.phone;
      if (!Object.keys(hd.per_screen).length) delete hd.per_screen;
      lsSet(UD_KEY, ud);
    }
    localStorage.setItem('ki-hdr-7014', '1');
  } catch (e) { /* */ }
  const udSubs = new Map();
  const udSet = (key, value) => { ud[key] = value; lsSet(UD_KEY, ud); (udSubs.get(key) || new Set()).forEach((f) => f({ value })); };

  // Insights → HA-historikk
  const logFor = (eid) => { const ix = model.index[eid]; if (!ix || (ix.kind !== 'device' && ix.kind !== 'tesla') || !ix.cap) return null; return 'homey:device:' + ix.id + ':' + ix.cap; };
  const ICACHE = new Map();
  // Fiks 70.53: finnes ikke loggen under «homey:device:<id>:<cap>» (eller gir ingen punkter), slås den opp i Homeys loggliste
  // (id/ownerUri/ownerId varierer mellom Homey-versjoner og apper) – lista mellomlagres i 10 min
  let LOGS = null, LOGS_T = 0;
  const logList = async () => {
    if (LOGS && Date.now() - LOGS_T < 6e5) return LOGS;
    try { LOGS = vals(await call('GET', 'manager/insights/log/') || {}); } catch (e) { LOGS = LOGS || []; }
    LOGS_T = Date.now(); return LOGS;
  };
  const ISTAT = {}; // diagnose: entitet → { logg, punkter, feil, oppslag }
  let INS_FORM = null; // Fiks 70.55: v3 | v2 | en – hvilken URL-form Insights svarer på
  const insights = async (eid, start) => { const v = await insightsRaw(eid, start), sc = (model.index[eid] || {}).scale; return sc && sc !== 1 ? v.map((p) => (typeof p.v === 'number' ? { ...p, v: p.v * sc } : p)) : v; }; // Fiks 70.62: kW → W
  const insightsRaw = async (eid, start) => {
    const id = logFor(eid); if (!id) return [];
    const res = resolutionFor(start), key = id + '|' + res, c = ICACHE.get(key);
    if (c && Date.now() - c.t < 3e5) return c.v;
    // Fiks 70.54: Tesla på en annen Homey (raw.teslaRemote) → Insights derfra
    const ix0 = model.index[eid], RT = ix0 && ix0.remote && raw.teslaRemote && raw.teslaRemote.homeyId === ix0.remote && raw.teslaRemote.call ? raw.teslaRemote : null, C = RT ? RT.call : call;
    // Fiks 70.55: Homeys API er /log/:uri/:id/entry (homey-api: uri = «homey:device:<id>», id = hele logg-ID-en i v3, bare
    // capabilityen i v2). Formen som virker huskes (INS_FORM); den gamle én-ledds-formen prøves sist.
    const get = async (lid) => {
      const uri = String(lid).split(':', 3).join(':'), cap = String(lid).split(':').slice(3).join(':') || String(lid).split(':').reverse()[0];
      const E = encodeURIComponent, F = { v3: E(uri) + '/' + E(lid), v2: E(uri) + '/' + E(cap), en: E(lid) };
      const order = [INS_FORM, 'v3', 'v2', 'en'].filter((x, i, a) => x && F[x] && a.indexOf(x) === i);
      let last = null;
      for (const f of order) {
        const path = F[f];
        try { const r = await C('GET', 'manager/insights/log/' + path + '/entry?resolution=' + res); if (!RT) INS_FORM = f; return ((r && r.values) || []).filter((p) => p && p.v != null); } catch (e) { last = e; }
      }
      throw last || new Error('insights');
    };
    let v = [], feil = null, brukt = id;
    try { v = await get(id); } catch (e) { feil = String((e && e.message) || e).slice(0, 80); }
    if (!v.length && !RT) {
      const ix = model.index[eid], uri = 'homey:device:' + ix.id;
      const L = (await logList()).filter((l) => l && l.id !== id && (l.ownerUri === uri || l.uri === uri || String(l.id || '').startsWith(uri + ':')) && (l.ownerId === ix.cap || String(l.id || '').endsWith(':' + ix.cap)));
      for (const l of L) { try { const w = await get(l.id); if (w.length) { v = w; brukt = l.id; break; } } catch (e) { feil = feil || String((e && e.message) || e).slice(0, 80); } }
    }
    ISTAT[eid] = { logg: brukt, oppløsning: res, punkter: v.length, feil: v.length ? null : feil };
    ICACHE.set(key, { t: Date.now(), v });
    return v;
  };
  // Fiks 70.53: målere uten egen energilogg (meter_power) → kWh regnet fra effektloggen (measure_power, W) på samme enhet
  const powerAsMeter = async (eid, start) => {
    const ix = model.index[eid]; if (!ix || ix.kind !== 'device' || !/^meter_power/.test(ix.cap || '')) return [];
    const pe = Object.keys(model.index).find((e) => { const x = model.index[e]; return x && x.kind === 'device' && x.id === ix.id && x.cap === 'measure_power'; });
    if (!pe) return [];
    const P = (await insights(pe, start)).filter((p) => typeof p.v === 'number').map((p) => ({ t: new Date(p.t).valueOf(), v: p.v })).sort((a, b) => a.t - b.t);
    if (P.length < 2) return [];
    let kwh = 0; const out = [{ t: P[0].t, v: 0 }];
    for (let i = 1; i < P.length; i++) { const dt = (P[i].t - P[i - 1].t) / 36e5; if (dt > 0 && dt < 7) kwh += Math.max(0, (P[i].v + P[i - 1].v) / 2) * dt / 1000; out.push({ t: P[i].t, v: kwh }); }
    ISTAT[eid] = { ...(ISTAT[eid] || {}), fra_effekt: pe, punkter_effekt: P.length };
    return out;
  };
  const history = async (m) => {
    const start = new Date(m.start_time).valueOf(), end = m.end_time ? new Date(m.end_time).valueOf() : Date.now();
    const out = {};
    await Promise.all((m.entity_ids || []).map(async (eid) => {
      const s = model.states[eid]; if (!s) return;
      const isBin = /^(binary_sensor|switch|light|input_boolean|fan)\./.test(eid);
      const pts = (await insights(eid, start)).filter((p) => p.v != null).map((p) => ({ t: new Date(p.t).valueOf(), v: p.v })).filter((p) => p.t >= start && p.t <= end);
      const st = (x) => (isBin ? (x ? 'on' : 'off') : String(x));
      const list = pts.map((p) => ({ s: st(p.v), lu: p.t / 1000 }));
      if (!list.length || list[list.length - 1].s !== s.state) list.push({ s: s.state, lu: Math.min(end, Date.now()) / 1000 });
      if (list[0] && !m.no_attributes) list[0].a = s.attributes;
      out[eid] = list;
    }));
    return out;
  };
  const meterEid = (devId) => {
    const L = Object.keys(model.index).filter((e) => { const ix = model.index[e]; return ix && ix.kind === 'device' && ix.id === devId && /^meter_power(\.imported)?$/.test(ix.cap || ''); });
    return L.find((e) => /imported/.test(model.index[e].cap)) || L[0] || null;
  };
  const energyPrefs = () => {
    const F = raw.forbruk;
    const hId = (F && F.hovedmaaler && F.hovedmaaler.id) || (vals(raw.devices).find((d) => d && d.energyObj && d.energyObj.cumulative && d.capabilitiesObj && (d.capabilitiesObj['meter_power.imported'] || d.capabilitiesObj.meter_power)) || {}).id;
    const grid = hId ? meterEid(hId) : null;
    const dc = ((F && F.enheter) || []).filter((e) => e.kilde === 'maaler' && !e.skjul).map((e) => { const x = meterEid(e.id); return x ? { stat_consumption: x, name: e.navn } : null; }).filter(Boolean);
    return { energy_sources: grid ? [{ type: 'grid', flow_from: [{ stat_energy_from: grid, stat_cost: null, entity_energy_price: null, number_energy_price: null }], flow_to: [], cost_adjustment_day: 0 }] : [], device_consumption: dc };
  };
  const statistics = async (m) => {
    const start = new Date(m.start_time).valueOf(), end = m.end_time ? new Date(m.end_time).valueOf() : Date.now(), step = PERIOD[m.period] || PERIOD.hour;
    const out = {};
    await Promise.all((m.statistic_ids || []).map(async (eid) => {
      if (raw.vann && eid.startsWith(VANN_P)) { const vr = vannStat(raw.vann, eid, start, end); if (vr) { if (vr.length) out[eid] = vr; return; } }
      let pts = (await insights(eid, start)).filter((p) => typeof p.v === 'number').map((p) => ({ t: new Date(p.t).valueOf(), v: p.v })).filter((p) => p.t >= start && p.t <= end);
      let fraEffekt = false;
      if (pts.length < 2) { const q = (await powerAsMeter(eid, start)).filter((p) => p.t >= start && p.t <= end); if (q.length >= 2) { pts = q; fraEffekt = true; } }
      if (!pts.length) return;
      const dly = !!(model.index[eid] && model.index[eid].daily); // Fiks 70.24: daglig kjøring = endring i kilometerstanden per periode
      const meter = fraEffekt || dly || (model.states[eid] && model.states[eid].attributes.state_class) === 'total_increasing';
      const B = new Map();
      pts.forEach((p) => { const k = Math.floor(p.t / step) * step; if (!B.has(k)) B.set(k, []); B.get(k).push(p.v); });
      let prevLast = null;
      out[eid] = [...B.entries()].sort((a, b) => a[0] - b[0]).map(([k, vs]) => {
        const last = vs[vs.length - 1], first = prevLast != null ? prevLast : vs[0];
        const r = { start: k, end: k + step, mean: vs.reduce((q, x) => q + x, 0) / vs.length, min: Math.min(...vs), max: Math.max(...vs), state: last, sum: last };
        if (meter) r.change = Math.max(0, last - first);
        if (dly && (first <= 0 || r.change > 1500)) r.change = null; // tull i historikken (0-verdier) gir ingen søyle
        if (dly) { r.max = r.change; r.state = r.change; r.sum = r.change; r.mean = r.change; r.min = 0; }
        prevLast = last;
        return r;
      });
    }));
    return out;
  };

  /* Skriving: tjenestekall → capabilities / flows / variabler */
  const setCap = async (devId, cap, value) => {
    const d = raw.devices[devId];
    if (d && d.capabilitiesObj && d.capabilitiesObj[cap]) { d.capabilitiesObj[cap] = { ...d.capabilitiesObj[cap], value, lastUpdated: new Date().toISOString() }; changed(); } // optimistisk
    await call('PUT', 'manager/devices/device/' + devId + '/capability/' + cap, { value });
  };
  // Fiks 70.29: Tesla på en annen Homey (raw.teslaRemote) – skriv dit, optimistisk her
  const teslaCap = async (ix, devId, cap, value) => {
    const R = ix.remote && raw.teslaRemote && raw.teslaRemote.homeyId === ix.remote ? raw.teslaRemote : null;
    if (!R) return setCap(devId, cap, value);
    const d = R.devices[devId];
    if (d && d.capabilitiesObj && d.capabilitiesObj[cap]) { d.capabilitiesObj[cap] = { ...d.capabilitiesObj[cap], value, lastUpdated: new Date().toISOString() }; changed(); }
    await R.call('PUT', 'manager/devices/device/' + devId + '/capability/' + cap, { value });
    setTimeout(loadTeslaRemote, 2500);
  };
  // Fiks 70.52: Tesla-appens handlingskort (flowkort uten flow) på batteri-enheten – lokalt eller på Homeyen bilen ligger på
  // Fiks 70.59 · Ajax Security: hubens flowkort – «Arm in away mode», «Arm in night mode», «Disarm the alarm», «Disarm night
  // mode» (ikke force/gruppe). Kortlista hentes én gang (10 min). Returnerer true når et kort ble kjørt.
  let ajaxCards = null, ajaxT = 0;
  const AJAX_RX = {
    away: (t) => /\barm/.test(t) && /away|borte/.test(t) && !/force|tving|night|natt|group|gruppe|disarm|deaktiv/.test(t),
    night: (t) => /\barm/.test(t) && /night|natt/.test(t) && !/force|tving|group|gruppe|disarm|deaktiv/.test(t),
    disarm: (t) => /disarm|deaktiver/.test(t) && !/night|natt|group|gruppe/.test(t),
    disarm_night: (t) => /disarm|deaktiver/.test(t) && /night|natt/.test(t) && !/group|gruppe/.test(t),
  };
  const ajaxFlow = async (d, kind) => {
    try {
      if (!ajaxCards || Date.now() - ajaxT > 10 * 60000) { ajaxCards = vals(await call('GET', 'manager/flow/flowcardaction/') || {}); ajaxT = Date.now(); }
      const uri = 'homey:app:' + appOf(d), duri = 'homey:device:' + d.id;
      const T = (c) => (String(c.id || '') + ' ' + txt(c.title) + ' ' + txt(c.titleFormatted)).toLowerCase().replace(/_/g, ' ');
      const mine = ajaxCards.filter((c) => c && [c.ownerUri, c.uri].some((u) => u === uri || u === duri) && !(c.args || []).some((x) => x && x.type !== 'device' && x.required !== false));
      const pick = (k) => mine.find((c) => AJAX_RX[k](T(c)));
      const c = pick(kind) || (kind === 'disarm_night' ? pick('disarm') : null);
      if (!c) { dlog('ajax', 'fant ikke flowkort for ' + kind); return false; }
      const dv = (c.args || []).find((x) => x && x.type === 'device'), args = dv ? { [dv.name]: { id: d.id, name: d.name } } : {};
      await call('POST', 'manager/flow/flowcardaction/' + encodeURIComponent(c.uri || uri) + '/' + encodeURIComponent(c.id) + '/run', { args });
      return true;
    } catch (e) { dlog('ajax', String((e && e.message) || e)); return false; }
  };
  const teslaFlow = async (ix, id, args) => {
    const R = ix.remote && raw.teslaRemote && raw.teslaRemote.homeyId === ix.remote ? raw.teslaRemote : null;
    const d = (R ? R.devices : raw.devices)[ix.id]; if (!d) return;
    const uri = 'homey:app:' + (appOf(d) || 'com.tesla.car');
    const all = { device: { id: d.id, name: d.name }, ...args }, C = R ? R.call : call;
    try { await C('POST', 'manager/flow/flowcardaction/' + encodeURIComponent(uri) + '/' + encodeURIComponent(id) + '/run', { args: all }); }
    catch (e) { await C('POST', 'manager/flow/flowcardaction/' + encodeURIComponent(uri) + '/' + encodeURIComponent(uri + ':' + id) + '/run', { args: all }); }
    if (ix.cap && d.capabilitiesObj && d.capabilitiesObj[ix.cap] && ix.flow === 'charge_limit') { d.capabilitiesObj[ix.cap] = { ...d.capabilitiesObj[ix.cap], value: args.limit }; changed(); }
    if (R) setTimeout(loadTeslaRemote, 2500);
  };
  // Fiks 70.35 · Homey-tillegg på alle lagrede Homeyer: opphold hvert 10. min, kalenderen fra den første som har
  // Sonarr/Radarr satt opp. Mangler appen (404) på en Homey, spørres den ikke igjen på 30 min.
  const TILLEGG = 'no.kristo.nattmodus', tMiss = {}, tSess = {};
  // Fiks 70.47: 404 kan bety at Homey-tillegg starter på nytt (oppdatering) – prøv igjen om 2 min, ikke 30
  const T_RETRY = 2 * 60000;
  const tCall = async (h, path) => {
    if (h.homeyId === auth.homeyId) return call('GET', path);
    let S = tSess[h.homeyId];
    if (!S) S = tSess[h.homeyId] = await sideSession(h);
    try { return await api(S.url, S.token, 'GET', path); } catch (e) { delete tSess[h.homeyId]; throw e; }
  };
  // Fiks 70.37 · Auto-bytt sted: er du ikke hjemme på denne Homeyen, men på en annen lagret Homey (Homey vet det via
  // brukerens tilstedeværelse), byttes det dit. Et manuelt bytte respekteres i 2 t. Sjekkes ved oppstart, når appen
  // kommer fram igjen og hvert 5. min.
  let autoT = 0;
  const autoSted = async () => {
    if (typeof window === 'undefined' || !window.kiHomeySteder || !window.kiHomeySteder.auto()) return;
    if (Date.now() - autoT < 60000) return; autoT = Date.now();
    if (Date.now() - Number(lsGet('ki-homey-manuell', 0) || 0) < 2 * 3600e3) return;
    const andre = homeys().filter((h) => h.homeyId && h.homeyId !== auth.homeyId);
    if (!andre.length) return;
    try { const me = await call('GET', 'manager/users/user/me'); if (!me || me.present !== false) return; } catch (e) { return; }
    for (const h of andre) {
      try {
        const me = await tCall(h, 'manager/users/user/me');
        if (me && me.present === true) {
          const nm = (homeyStyle(h.homeyId) || {}).navn || h.name || 'Homey';
          try { if (window.kiNote) window.kiNote((window.kiT ? window.kiT('Du er på §', 'You are at §') : 'Du er på §').replace('§', nm)); } catch (e) { /* */ }
          if (useHomey(h.homeyId)) setTimeout(() => location.reload(), 900);
          return;
        }
      } catch (e) { /* utilgjengelig – neste */ }
    }
  };
  if (typeof window !== 'undefined') {
    setTimeout(autoSted, 5000); setInterval(autoSted, 5 * 60000);
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') setTimeout(autoSted, 1500); });
  }
  const loadTillegg = async () => {
    const alle = [{ ...auth, homeyId: auth.homeyId }, ...homeys().filter((h) => h.homeyId && h.homeyId !== auth.homeyId)];
    const opphold = [], fra = new Date(Date.now() - 40 * 86400000).toISOString(), til = new Date(Date.now() + 62 * 86400000).toISOString();
    let kal = null, kFeil = null;
    // Fiks 70.55: opphold og kalender hentes samtidig, og kalenderen først fra Homeyen som hadde den sist (raskere oppstart)
    const kHid = raw.tillegg && raw.tillegg.kalender && raw.tillegg.kalender.homeyId;
    const kOrd = alle.slice().sort((a, b) => (b.homeyId === kHid ? 1 : 0) - (a.homeyId === kHid ? 1 : 0));
    await Promise.all([
      Promise.all(alle.map(async (h) => {
        if (tMiss[h.homeyId] && Date.now() - tMiss[h.homeyId] < T_RETRY) return;
        try {
          const d = await tCall(h, 'app/' + TILLEGG + '/opphold');
          if (d && d.integrasjon) opphold.push({ homeyId: h.homeyId, navn: homeyLabel(h), egen: h.homeyId === auth.homeyId, data: d });
        } catch (e) { tMiss[h.homeyId] = Date.now(); }
      })),
      (async () => {
        for (const h of kOrd) {
          if (kal || (tMiss[h.homeyId] && Date.now() - tMiss[h.homeyId] < T_RETRY)) continue;
          try {
            const k = await tCall(h, 'app/' + TILLEGG + '/kalender?start=' + encodeURIComponent(fra) + '&end=' + encodeURIComponent(til));
            if (k && (Array.isArray(k.sonarr) || Array.isArray(k.radarr) || (Array.isArray(k.ical) && k.ical.length))) kal = { ...k, at: Date.now(), homeyId: h.homeyId };
            else if (k && typeof k === 'object' && !kFeil) kFeil = { feil: k.feil || null, homey: homeyLabel(h) }; // Sonarr/Radarr feilet – vises i diagnosen
          } catch (e) { /* neste Homey */ }
        }
      })(),
    ]);
    opphold.sort((a, b) => (b.egen ? 1 : 0) - (a.egen ? 1 : 0) || String(a.navn).localeCompare(String(b.navn)));
    raw.tilleggKalFeil = kal ? null : kFeil;
    const neste = opphold.length || kal ? { opphold, kalender: kal } : null;
    // Fiks 70.54: et tomt svar (alle Homeyer feilet) visker ikke ut det mellomlagrede
    if (!neste && raw.tillegg && Object.values(tMiss).length) return;
    if (JSON.stringify(neste) !== JSON.stringify(raw.tillegg || null)) { raw.tillegg = neste; changed(); }
    tcSave(neste);
  };

  // Fiks 70.46: enhetsforbruk fra denne Homeyens Homey-tillegg (1.5.0), hvert minutt. 404 (eldre versjon/omstart) → prøv igjen om 2 min.
  let fMiss = 0;
  const loadForbruk = async () => {
    if (fMiss && Date.now() - fMiss < T_RETRY) return;
    try {
      const f = await call('GET', 'app/' + TILLEGG + '/forbruk');
      if (f && Array.isArray(f.enheter)) { raw.forbruk = f; changed(); }
    } catch (e) { fMiss = Date.now(); }
  };

  // Fiks 70.61: vannforbruket (hvor vannet gikk) fra Homey-tillegg 1.6.0, hvert 2. minutt
  let vMiss = 0;
  const loadVann = async () => {
    if (vMiss && Date.now() - vMiss < T_RETRY) return;
    try {
      const v = await call('GET', 'app/' + TILLEGG + '/vann');
      if (v && v.integrasjon === 'ki_vann') { raw.vann = v; changed(); }
    } catch (e) { vMiss = Date.now(); }
  };

  // Fiks 70.37: status (nattmodus + privatmodus) fra denne Homeyens Homey-tillegg, hvert minutt
  const loadTilleggStatus = async () => {
    if (tMiss[auth.homeyId] && Date.now() - tMiss[auth.homeyId] < T_RETRY && !raw.tilleggStatus) return;
    try {
      const d = await call('GET', 'app/' + TILLEGG + '/status');
      const n = d && typeof d === 'object' ? { on: d.on, since: d.since, text: d.text, sourceText: d.sourceText, wake: d.wake, privat: d.privat, soppel: d.soppel, soppelCfg: d.config && Array.isArray(d.config.soppel) ? d.config.soppel : [], protect: d.protect || null, lading: d.lading } : null;
      if (JSON.stringify(n) !== JSON.stringify(raw.tilleggStatus || null)) { raw.tilleggStatus = n; changed(); }
    } catch (e) { if (e instanceof InvalidAuth) return; tMiss[auth.homeyId] = Date.now(); if (raw.tilleggStatus) { raw.tilleggStatus = null; changed(); } }
  };

  // Fiks 70.37 · Støvsuger-rom (Roborock m.fl.): finn appens handlingskort med et rom-argument (autocomplete) og hent rommene
  let vrMiss = 0;
  // Fiks 70.39: tåler at enhetene ikke er lastet ennå (prøver igjen hvert minutt til rommene er funnet), kort på
  // enheten (uri homey:device:<id>), titler som { en, no }, nedtrekkslister med faste rom, og rom i enhetens egne
  // enum-capabilities (f.eks. vacuumcleaner_room / rooms) som reserve.
  let vrTry = 0;
  const txt = (x) => (x && typeof x === 'object' ? Object.values(x).join(' ') : String(x || ''));
  const ROOM_RX = /room|rom\b|rom$|segment|area|zone|sone/i;
  const loadVacRooms = async () => {
    const V = vals(raw.devices).filter((d) => ROBOROCK_APP.test(appOf(d)) || d.class === 'vacuumcleaner' || d.virtualClass === 'vacuumcleaner');
    if (!V.length) { if (vrTry++ < 10) setTimeout(loadVacRooms, 15000); return; }
    if (vrMiss && Date.now() - vrMiss < 30 * 60000) return;
    try {
      const cards = vals(await call('GET', 'manager/flow/flowcardaction/') || {});
      const out = {};
      for (const d of V) {
        const uri = 'homey:app:' + appOf(d), duri = 'homey:device:' + d.id;
        const argOf = (c) => (c.args || []).find((x) => x && (x.type === 'autocomplete' || (x.type === 'dropdown' && Array.isArray(x.values))) && ROOM_RX.test(String(x.name || '') + ' ' + txt(x.title) + ' ' + txt(x.placeholder)));
        const cs = cards.filter((c) => c && [c.ownerUri, c.uri].some((u) => u === uri || u === duri) && Array.isArray(c.args) && argOf(c))
          .sort((x, y) => (ROOM_RX.test(String(y.id) + txt(y.title)) ? 1 : 0) - (ROOM_RX.test(String(x.id) + txt(x.title)) ? 1 : 0));
        for (const c of cs) {
          const ag = argOf(c), dvA = c.args.find((x) => x.type === 'device'), cu = c.uri || uri;
          let L = null;
          if (ag.type === 'dropdown') L = ag.values.map((v) => ({ id: v.id, name: txt(v.label || v.title || v.name || v.id) }));
          else {
            const q = '?name=' + encodeURIComponent(ag.name) + '&query=&args=' + encodeURIComponent(JSON.stringify(dvA ? { [dvA.name]: { id: d.id, name: d.name } } : {}));
            try { L = await call('GET', 'manager/flow/flowcardaction/' + encodeURIComponent(cu) + '/' + encodeURIComponent(c.id) + '/autocomplete' + q); } catch (e) { L = null; }
          }
          const rooms = (Array.isArray(L) ? L : []).filter((r) => r && r.name).map((r) => ({ id: r.id != null ? r.id : r.name, name: txt(r.name), raw: r }));
          if (rooms.length) { out[d.id] = { uri: cu, id: c.id, arg: ag.name, devArg: dvA ? dvA.name : null, rooms }; break; }
        }
        if (!out[d.id]) { // reserve: en enum-capability med rommene som verdier
          const co = d.capabilitiesObj || {}, k = Object.keys(co).find((c) => ROOM_RX.test(c) && Array.isArray(co[c].values) && co[c].values.length > 1);
          if (k) out[d.id] = { cap: k, rooms: co[k].values.map((v) => ({ id: v.id, name: txt(v.title || v.id), raw: v })) };
        }
      }
      if (JSON.stringify(out) !== JSON.stringify(raw.vacRooms || {})) { raw.vacRooms = out; changed(); }
      if (!Object.keys(out).length && vrTry++ < 6) setTimeout(loadVacRooms, 60000); // appen var kanskje ikke klar
    } catch (e) { if (e instanceof InvalidAuth) return; vrMiss = Date.now(); }
  };

  // Fiks 70.37 · KI Utelys GET /status: prognose (tenn/slukk med tidsstempel) til Utelys-fanen
  let uMiss = 0;
  const loadUtelysStatus = async () => {
    const har = vals(raw.devices).some((d) => /(^|\.)utelys$/i.test(appOf(d)));
    if (!har || (uMiss && Date.now() - uMiss < 30 * 60000)) return;
    try {
      const d = await call('GET', 'app/no.kristo.utelys/status');
      const n = d && Array.isArray(d.forecast) ? { forecast: d.forecast.map((e) => ({ t: Number(e.t), on: !!e.on })) } : null;
      if (JSON.stringify(n) !== JSON.stringify(raw.utelysStatus || null)) { raw.utelysStatus = n; changed(); }
    } catch (e) { if (e instanceof InvalidAuth) return; uMiss = Date.now(); }
  };

  // Ingen Tesla her → finn den på en annen lagret Homey (Homey-navn med «Oslo» først) og hent bilens enheter hvert minutt
  const loadTeslaRemote = async () => {
    if (vals(raw.devices).some((d) => isTesla(d))) { if (raw.teslaRemote) { raw.teslaRemote = null; changed(); } return; }
    const andre = homeys().filter((h) => h.homeyId && h.homeyId !== auth.homeyId)
      .sort((a, b) => (/oslo/i.test(homeyLabel(b)) ? 1 : 0) - (/oslo/i.test(homeyLabel(a)) ? 1 : 0));
    const prøv = raw.teslaRemote ? [andre.find((h) => h.homeyId === raw.teslaRemote.homeyId)].filter(Boolean).concat(andre) : andre;
    for (const h of prøv) {
      try {
        let R = raw.teslaRemote && raw.teslaRemote.homeyId === h.homeyId && raw.teslaRemote.call && !raw.teslaRemote.stale ? raw.teslaRemote : null;
        if (!R) { const ss = await sideSession(h); R = { homeyId: h.homeyId, call: (m, p, b) => api(ss.url, ss.token, m, p, b) }; }
        const all = await R.call('GET', 'manager/devices/device/') || {};
        const T = {}; Object.values(all).forEach((d) => { if (isTesla(d)) T[d.id] = d; });
        if (!Object.keys(T).length) continue;
        raw.teslaRemote = { homeyId: R.homeyId, call: R.call, devices: T, navn: homeyLabel(h) }; changed(); return;
      } catch (e) { if (raw.teslaRemote && raw.teslaRemote.homeyId === h.homeyId) raw.teslaRemote = { ...raw.teslaRemote, stale: true }; } // ny økt neste runde, bilen vises som sist kjent
    }
  };
  const targets = (domain, data, target) => {
    const pick = (x) => (x == null ? [] : Array.isArray(x) ? x : [x]);
    let list = [...pick(data && data.entity_id), ...pick(target && target.entity_id)];
    const areasT = [...pick(data && data.area_id), ...pick(target && target.area_id)], devsT = [...pick(data && data.device_id), ...pick(target && target.device_id)];
    if (areasT.length || devsT.length) Object.values(model.entities).forEach((e) => {
      if ((areasT.includes(e.area_id) || devsT.includes(e.device_id)) && (domain === 'homeassistant' || e.entity_id.startsWith(domain + '.'))) list.push(e.entity_id);
    });
    if (list.includes('all')) list = Object.keys(model.states).filter((e) => e.startsWith(domain + '.'));
    return [...new Set(list)];
  };
  const act = async (eid, dom, svc, sd) => {
    const ix = model.index[eid], s = model.states[eid]; if (!ix || !s) return;
    // Fiks 70.37: Nattmodus/Privatmodus fra Homey-tillegg → appens POST /night | /privat
    if (ix.kind === 'tillegg') {
      const on = svc === 'toggle' ? s.state !== 'on' : svc === 'turn_on';
      const TS = raw.tilleggStatus || {};
      raw.tilleggStatus = ix.what === 'privat' ? { ...TS, privat: { ...(TS.privat || {}), on } } : { ...TS, on }; // optimistisk
      rebuild(); onChange && onChange();
      await call('POST', 'app/' + TILLEGG + '/' + (ix.what === 'privat' ? 'privat' : 'night'), { on, source: 'app' });
      setTimeout(loadTilleggStatus, 1500);
      return;
    }
    // Fiks 70.20: Hjemmealarm → appens POST /mode (utgangsforsinkelse, sjekk av åpne sensorer og tastatur som ved tastaturet)
    if (dom === 'alarm_control_panel' && (ix.kind === 'alarmapp' || ix.alarmApp)) {
      const m = { alarm_arm_away: 'armed', alarm_arm_vacation: 'armed', alarm_arm_home: 'partially_armed', alarm_arm_night: 'partially_armed', alarm_arm_custom_bypass: 'partially_armed', alarm_disarm: 'disarmed' }[svc];
      if (m) await raw.alarmMode(m);
      else if (svc === 'alarm_trigger') throw new Error('Panikk-alarm utløses fra tastaturet eller en flow');
      return;
    }
    // Personvern på UniFi-kameraer (én eller alle innendørs) → flowkortet «Sett opptaksmodus» (never / forrige modus)
    if (ix.kind === 'campriv') {
      const want = svc === 'toggle' ? s.state !== 'on' : svc === 'turn_on';
      const L = ix.all ? Object.values(raw.devices).filter((x) => x && UNIFI_APP.test(appOf(x)) && (vals(x.images).length || x.class === 'camera') && isInneOf(raw, x)) : [raw.devices[ix.id]].filter(Boolean);
      const P = camPriv();
      for (const d of L) {
        const co = d.capabilitiesObj || {}, cur = co.camera_recording_mode ? co.camera_recording_mode.value : null;
        if (want && !P[d.id]) P[d.id] = cur && cur !== 'never' ? cur : 'always';
        const mode = want ? 'never' : P[d.id] || 'always';
        if (!want) delete P[d.id];
        camPrivSet(P); rebuild(); onChange && onChange();
        await raw.runAction(appOf(d), 'ufv_set_recording_mode', { device: { id: d.id, name: d.name }, recording_mode: mode });
      }
      return;
    }
    if (ix.kind === 'camled') {
      const d = raw.devices[ix.id]; if (!d) return;
      const want = svc === 'toggle' ? s.state !== 'on' : svc === 'turn_on', L = camLed();
      L[d.id] = want; camLedSet(L); rebuild(); onChange && onChange();
      await raw.runAction(appOf(d), /doorbell/i.test(String(d.driverId || d.driverUri || '')) ? 'ufv_set_device_doorbell_status_led' : 'ufv_set_device_camera_status_led', { device: { id: d.id, name: d.name }, enabled: want });
      return;
    }
    // Tesla (com.tesla.car): skrivbare capabilities direkte (lås, sentry, frunk/bagasje, ladeport, lading, defrost, vinduer, klima)
    if (ix.kind === 'tesla') {
      // Fiks 70.52: ladegrense/ladestrøm er ikke skrivbare capabilities – Tesla-appens handlingskort (charge_limit / charge_current)
      if (dom === 'number') {
        if (!ix.flow || svc !== 'set_value' || sd.value == null) return;
        const v = Math.round(Number(sd.value));
        await teslaFlow(ix, ix.flow, { [ix.arg]: v });
        if (ix.flow === 'charge_current') { raw.teslaAmp = { ...(raw.teslaAmp || {}), [ix.id]: v }; try { localStorage.setItem('ki-tesla-amp', JSON.stringify(raw.teslaAmp)); } catch (e) {} rebuild(); onChange && onChange(); }
        return;
      }
      if (dom === 'climate') {
        const pool = ix.remote && raw.teslaRemote ? vals(raw.teslaRemote.devices) : Object.values(raw.devices);
        const ck = (x, k) => Object.keys((x && x.capabilitiesObj) || {}).find((c) => capKey(c) === k);
        const cd = pool.find((x) => x && isTesla(x) && (ck(x, 'target_temperature') || ck(x, 'climate_preconditioning')));
        if (!cd) return;
        if (svc === 'set_temperature' && sd.temperature != null && ck(cd, 'target_temperature')) await teslaCap(ix, cd.id, ck(cd, 'target_temperature'), Number(sd.temperature));
        const mode = svc === 'set_hvac_mode' ? sd.hvac_mode : sd.hvac_mode || (svc === 'turn_on' ? 'heat_cool' : svc === 'turn_off' ? 'off' : null);
        if (mode && ck(cd, 'climate_preconditioning')) await teslaCap(ix, cd.id, ck(cd, 'climate_preconditioning'), mode !== 'off');
        return;
      }
      const cur = !!(s && (s.state === 'on' || s.state === 'locked'));
      let val = svc === 'lock' ? true : svc === 'unlock' || svc === 'open' ? false : svc === 'toggle' ? !cur : svc === 'turn_on' || svc === 'open_cover' ? true : svc === 'turn_off' || svc === 'close_cover' ? false : null;
      if (val == null) return;
      if (ix.inv) val = !val; // switch.tesla_doors_lock: på = ulåst
      await teslaCap(ix, ix.id, ix.cap, val); return;
    }
    // Apple TV-fjernkontroll (com.basmilius.apple): HA-kommandoene (pyatv-navn) → appens remote_*-knapper
    if (ix.kind === 'appleremote') {
      const d = raw.devices[ix.id]; if (!d) return;
      const co = d.capabilitiesObj || {};
      if (svc === 'turn_on' || svc === 'turn_off') { if (co.onoff) await setCap(d.id, 'onoff', svc === 'turn_on'); return; }
      if (svc !== 'send_command') return;
      const MAP = { up: 'remote_up', down: 'remote_down', left: 'remote_left', right: 'remote_right', select: 'remote_select', menu: 'remote_back', back: 'remote_back', home: 'remote_home', top_menu: 'remote_home', play_pause: 'remote_playpause', play: 'remote_playpause', pause: 'remote_playpause', volume_up: 'volume_up', volume_down: 'volume_down' };
      const n = Math.max(1, Number(sd.num_repeats) || 1);
      for (const c of [].concat(sd.command || [])) { const cap = MAP[String(c).toLowerCase()]; if (!cap || !co[cap]) continue; for (let i = 0; i < n; i++) await setCap(d.id, cap, true); }
      return;
    }
    if (ix.kind === 'userflag') {
      const val = svc === 'toggle' ? s.state !== 'on' : svc === 'turn_on';
      // ManagerPresence har /me for egen bruker og /:id for andre. Les tilbake
      // brukerlisten som driver både personikonet og bryteren før vi viser ny status.
      const id = me && me.id === ix.id ? 'me' : encodeURIComponent(ix.id);
      await call('PUT', 'manager/presence/' + id + '/' + ix.flag, { value: val });
      if (!await refreshUsers()) await refreshUsers();
      if (raw.users[ix.id]?.[ix.flag] !== val) throw new Error('Homey bekreftet ikke statusendringen');
      return;
    }
    if (ix.kind === 'kisett') {
      let val;
      if (dom === 'input_boolean') val = svc === 'toggle' ? s.state !== 'on' : svc === 'turn_on';
      else if (dom === 'input_datetime') { const t = String(sd.time || sd.datetime || '').match(/(\d{1,2}):(\d{2})/); if (!t) return; val = t[1].padStart(2, '0') + ':' + t[2]; }
      else if (svc === 'set_value') val = sd.value == null || sd.value === '' ? null : Number(sd.value);
      else if (svc === 'increment' || svc === 'decrement') { const a0 = s.attributes || {}; val = Math.round((Number(s.state) + (svc === 'increment' ? 1 : -1) * (Number(a0.step) || 1)) * 1000) / 1000; }
      else return;
      await raw.kiSett(ix.id, ix.cap, val); return;
    }
    if (ix.kind === 'kimotor') {
      const val = svc === 'toggle' ? s.state !== 'on' : svc === 'turn_on';
      await raw.kiMotorSett(ix.id, val); return;
    }
    if (ix.kind === 'mood') { await call('POST', 'manager/moods/mood/' + ix.id + '/set', {}); return; }
    if (ix.kind === 'flow') { if (svc === 'turn_on' || svc === 'toggle' || svc === 'trigger') await call('POST', 'manager/flow/' + (ix.adv ? 'advancedflow/' : 'flow/') + ix.id + '/trigger', {}); return; }
    if (ix.kind === 'var') {
      const x = raw.variables[ix.id]; if (!x) return;
      let val = x.value;
      if (ix.type === 'boolean') val = svc === 'toggle' ? !x.value : svc === 'turn_on';
      else if (svc === 'set_value') val = ix.type === 'number' ? Number(sd.value) : String(sd.value);
      else if (svc === 'increment' || svc === 'decrement') val = Number(x.value || 0) + (svc === 'increment' ? 1 : -1);
      raw.variables[ix.id] = { ...x, value: val }; changed();
      await call('PUT', 'manager/logic/variable/' + ix.id, { variable: { value: val } });
      return;
    }
    if (ix.kind !== 'device') return;
    const d = raw.devices[ix.id]; if (!d) return;
    const co = d.capabilitiesObj || {}, has = (c) => !!co[c], cur = (c) => (co[c] ? co[c].value : undefined);
    const on = s.state === 'on' || s.state === 'open' || s.state === 'playing' || s.state === 'locked' || s.state === 'cleaning' || (dom === 'climate' && s.state !== 'off');
    const W = [];
    if (dom === 'opensprinkler') {
      // HA-integrasjonens tjenester mot Homey-appen: run (sone: button.run_<min> nærmest ønsket tid, ellers onoff), stop
      const stations = ix.os === 'controller' ? Object.values(raw.devices).filter((x) => x && x.id !== d.id && /opensprinkler/i.test(appOf(x)) && x.capabilitiesObj && x.capabilitiesObj.onoff && x.capabilitiesObj.onoff.value === true) : [d];
      if (svc === 'stop') { for (const x of stations) await setCap(x.id, 'onoff', false); return; }
      if (svc === 'run' && ix.os === 'station') {
        const want = Number(sd.run_seconds) / 60, Q = [5, 10, 15, 30, 60].filter((m) => has('button.run_' + m));
        const m = want > 0 && Q.length ? Q.reduce((a, b) => (Math.abs(b - want) < Math.abs(a - want) ? b : a)) : null;
        await setCap(d.id, m ? 'button.run_' + m : 'onoff', true); return;
      }
      const e = new Error('Ikke tilgjengelig med Homey: opensprinkler.' + svc); e.code = 'not_supported'; throw e;
    }
    if (dom === 'homeassistant') dom = eid.split('.')[0];
    if (svc === 'toggle') svc = dom === 'cover' ? (on ? 'close_cover' : 'open_cover') : dom === 'lock' ? (on ? 'unlock' : 'lock') : dom === 'media_player' && s.state !== 'off' && has('speaker_playing') ? 'media_play_pause' : on ? 'turn_off' : 'turn_on';
    const onoff = ix.cap && /^onoff/.test(ix.cap) ? ix.cap : 'onoff';
    if (dom === 'light') {
      if (svc === 'turn_off') W.push(has('onoff') ? ['onoff', false] : ['dim', 0]);
      else if (svc === 'turn_on') {
        let dim = null;
        if (sd.brightness_pct != null) dim = sd.brightness_pct / 100;
        else if (sd.brightness != null) dim = sd.brightness / 255;
        else if (sd.brightness_step_pct != null) dim = (cur('dim') || 0) + sd.brightness_step_pct / 100;
        else if (sd.brightness_step != null) dim = (cur('dim') || 0) + sd.brightness_step / 255;
        let hs = sd.hs_color || (sd.rgb_color ? rgbToHs(...sd.rgb_color) : null);
        if (!hs && sd.color_name === 'white') hs = [0, 0];
        let k = sd.color_temp_kelvin || sd.kelvin || (sd.color_temp ? 1e6 / sd.color_temp : null);
        if (hs && has('light_hue')) { W.push(['light_hue', ((hs[0] % 360) + 360) % 360 / 360], ['light_saturation', Math.max(0, Math.min(1, hs[1] / 100))]); if (has('light_mode')) W.push(['light_mode', 'color']); }
        if (k && has('light_temperature')) { W.push(['light_temperature', tempOf(k)]); if (has('light_mode')) W.push(['light_mode', 'temperature']); }
        if (dim != null && has('dim')) { dim = Math.max(0, Math.min(1, dim)); if (dim <= 0 && has('onoff')) W.push(['onoff', false]); else W.push(['dim', dim]); }
        if ((dim == null || dim > 0) && has('onoff') && cur('onoff') !== true) W.push(['onoff', true]);
      }
    } else if (ix.generic) {
      // egne capabilities: switch (av/på), number (set_value), select (select_option → enum-id)
      if (dom === 'switch' && (svc === 'turn_on' || svc === 'turn_off')) W.push([ix.cap, svc === 'turn_on']);
      if (dom === 'number' && svc === 'set_value') W.push([ix.cap, Number(sd.value)]);
      if (dom === 'select' && svc === 'select_option') { const o = s.attributes.options || [], ids = s.attributes.homey_values || o, i = o.indexOf(sd.option); W.push([ix.cap, i >= 0 ? ids[i] : sd.option]); }
    } else if (dom === 'switch' || dom === 'fan' || dom === 'input_boolean') {
      if (svc === 'turn_on' || svc === 'turn_off') W.push([onoff, svc === 'turn_on']);
      if (dom === 'fan' && (svc === 'set_percentage' || (svc === 'turn_on' && sd.percentage != null)) && has('dim')) { const p = Number(sd.percentage); W.push(p > 0 ? ['dim', p / 100] : ['onoff', false]); if (p > 0 && cur('onoff') !== true) W.push(['onoff', true]); }
    } else if (dom === 'climate') {
      if (svc === 'set_temperature' && sd.temperature != null) W.push(['target_temperature', Number(sd.temperature)]);
      const mode = svc === 'set_hvac_mode' ? sd.hvac_mode : svc === 'set_temperature' ? sd.hvac_mode : svc === 'turn_off' ? 'off' : svc === 'turn_on' ? 'on' : null;
      if (mode === 'off') W.push(has('onoff') ? ['onoff', false] : ['thermostat_mode', 'off']);
      else if (mode) { if (mode !== 'on' && has('thermostat_mode')) W.push(['thermostat_mode', mode]); if (has('onoff') && cur('onoff') === false) W.push(['onoff', true]); }
    } else if (dom === 'cover') {
      const pos = svc === 'open_cover' ? 1 : svc === 'close_cover' ? 0 : svc === 'set_cover_position' ? Number(sd.position) / 100 : null;
      if (svc === 'stop_cover') { if (has('windowcoverings_state')) W.push(['windowcoverings_state', 'idle']); }
      else if (pos != null) {
        if (has('windowcoverings_set')) W.push(['windowcoverings_set', pos]);
        else if (has('garagedoor_closed')) W.push(['garagedoor_closed', pos === 0]);
        else if (has('windowcoverings_closed')) W.push(['windowcoverings_closed', pos === 0]);
        else if (has('windowcoverings_state')) W.push(['windowcoverings_state', pos > 0 ? 'up' : 'down']);
      }
      if (svc === 'set_cover_tilt_position' && has('windowcoverings_tilt_set')) W.push(['windowcoverings_tilt_set', Number(sd.tilt_position) / 100]);
      if ((svc === 'open_cover_tilt' || svc === 'close_cover_tilt') && has('windowcoverings_tilt_set')) W.push(['windowcoverings_tilt_set', svc === 'open_cover_tilt' ? 1 : 0]);
    } else if (dom === 'lock') {
      if (svc === 'lock' || svc === 'unlock' || svc === 'open') W.push(['locked', svc === 'lock']);
    } else if (dom === 'alarm_control_panel') {
      const m = { alarm_arm_away: 'armed', alarm_arm_home: 'partially_armed', alarm_arm_night: 'partially_armed', alarm_arm_vacation: 'armed', alarm_arm_custom_bypass: 'partially_armed', alarm_disarm: 'disarmed' }[svc];
      // Fiks 70.59: Ajax-huben styres med appens egne flowkort (homealarm_state kan være skrivebeskyttet der)
      if (m && AJAX_APP.test(appOf(d)) && (await ajaxFlow(d, m === 'armed' ? 'away' : m === 'disarmed' ? (s.state === 'armed_night' ? 'disarm_night' : 'disarm') : 'night'))) return;
      if (m) W.push(['homealarm_state', m]);
    } else if (dom === 'vacuum') {
      const VR = raw.vacRooms && raw.vacRooms[ix.id];
      if (svc === 'send_command' && VR && /segment|room/i.test(String(sd.command || ''))) {
        // Fiks 70.37: rom-rengjøring = appens flowkort, ett kall per valgt rom (kortet tar ett rom om gangen)
        const ids = [].concat(sd.params && sd.params.segments ? sd.params.segments : sd.params || []).map(String);
        const dev = raw.devices[ix.id] || {};
        for (const rid of ids) {
          const r = VR.rooms.find((x) => String(x.id) === rid); if (!r) continue;
          if (VR.cap) { await setCap(ix.id, VR.cap, r.id); continue; } // reserve: rom-capabilityen (enum)
          const args = { [VR.arg]: r.raw && r.raw.label === undefined && r.raw.title === undefined ? r.raw : r.id }; if (VR.devArg) args[VR.devArg] = { id: dev.id, name: dev.name };
          await call('POST', 'manager/flow/flowcardaction/' + encodeURIComponent(VR.uri) + '/' + encodeURIComponent(VR.id) + '/run', { args });
        }
        return;
      }
      const m = { start: 'cleaning', pause: 'stopped', stop: 'stopped', return_to_base: 'docked', clean_spot: 'spot_cleaning', turn_on: 'cleaning', turn_off: 'docked' }[svc];
      if (m && has('vacuumcleaner_state')) W.push(['vacuumcleaner_state', m]); else if (m && has('onoff')) W.push(['onoff', m === 'cleaning' || m === 'spot_cleaning']);
    } else if (dom === 'media_player') {
      if (svc === 'turn_on' || svc === 'turn_off') W.push(['onoff', svc === 'turn_on']);
      if (svc === 'media_play' || svc === 'media_pause' || svc === 'media_stop') W.push(['speaker_playing', svc === 'media_play']);
      if (svc === 'media_play_pause') W.push(['speaker_playing', !cur('speaker_playing')]);
      if (svc === 'media_next_track') W.push(['speaker_next', true]);
      if (svc === 'media_previous_track') W.push(['speaker_prev', true]);
      if (svc === 'volume_set') W.push(['volume_set', Number(sd.volume_level)]);
      if (svc === 'volume_mute') W.push(['volume_mute', !!sd.is_volume_muted]);
      if (svc === 'volume_up' || svc === 'volume_down') W.push(has(svc) ? [svc, true] : ['volume_set', Math.max(0, Math.min(1, (cur('volume_set') || 0) + (svc === 'volume_up' ? 0.05 : -0.05)))]);
      if (svc === 'shuffle_set') W.push(['speaker_shuffle', !!sd.shuffle]);
      if (svc === 'repeat_set') W.push(['speaker_repeat', { off: 'none', one: 'track', all: 'playlist' }[sd.repeat] || 'none']);
      if (svc === 'media_seek') W.push(['speaker_position', Number(sd.seek_position)]);
    } else if (dom === 'button') {
      if (svc === 'press') W.push([ix.cap || 'button', true]);
    }
    for (const [c, val] of W.filter(([c]) => has(c))) await setCap(d.id, c, val);
  };
  const callService = async (domain, service, serviceData, target, notify, returnResponse) => {
    const sd = { ...(serviceData || {}) };
    if (domain === 'weather' && service === 'get_forecasts') {
      const out = {}; targets(domain, sd, target).forEach((e) => { out[e] = { forecast: forecast[sd.type || 'daily'] || [] }; });
      return returnResponse ? { response: out } : out;
    }
    if (domain === 'homeassistant' && (service === 'update_entity' || service === 'reload_all')) { await refreshDevices(); return {}; }
    // Fiks 70.20: overstyring av én sone (Klima → Soner) → appens /overstyr og /fjernoverstyring (uten sone = alle)
    if (domain === 'ki_energi' && (service === 'overstyr' || service === 'fjern_overstyring')) {
      const id = kiAppId(); if (!id) throw new Error('KI Energi er ikke installert på denne Homeyen');
      const rom = sd.sone || sd.rom;
      if (service === 'overstyr') await call('POST', 'app/' + id + '/overstyr', { rom, temp: Number(sd.temp), ...(sd.minutter ? { minutter: Number(sd.minutter) } : {}) });
      else await call('POST', 'app/' + id + '/fjernoverstyring', rom ? { rom } : {});
      setTimeout(loadKiHus, 800); return { context: { id: String(Date.now()) } };
    }
    // Fiks 70.13: KI Energi-tjenestene for berederen → appens /bereder (boost/avbryt/tving), som HA-integrasjonen
    if (domain === 'ki_energi' && /^vvb_(boost|avbryt_boost|tving_syklus)$/.test(service)) {
      const h = service === 'vvb_boost' ? 'boost' : service === 'vvb_avbryt_boost' ? 'avbryt' : 'tving';
      try { await raw.kiBereder(h, h === 'boost' ? { minutter: Number(sd.minutter) || 60 } : {}); }
      catch (er) {
        // API-et utilgjengelig → Energimotorens settbare ki_bereder_overstyr (t2 = på 2 t, av = avbryt; tving finnes bare i API/flow)
        if (!raw.kiMotorId || h === 'tving') throw er;
        await setCap(raw.kiMotorId, 'ki_bereder_overstyr', h === 'boost' ? 't2' : 'av'); await refreshDevices();
      }
      return { context: { id: String(Date.now()) } };
    }
    const ids2 = targets(domain, sd, target);
    ['entity_id', 'area_id', 'device_id'].forEach((k) => delete sd[k]);
    const errs = [];
    await Promise.all(ids2.map((e) => act(e, domain, service, sd).catch((er) => errs.push(er))));
    if (errs.length) { refreshDevices(); throw errs[0]; }
    return { context: { id: String(Date.now()) } };
  };

  // Homey-apper (Fiks 67 B): liste, innstillinger (Web API manager/apps), appens eget API (/api/app/<id>/…) og appens
  // egen innstillingsside. Våre egne apper (no.kristo.*) har siden med i appen (www/homey-apps/<id>/, se
  // scripts/vendor-apps.mjs); andre apper prøver Homey sin egen kopi, ellers viser dashbordet en generell editor.
  const enc = encodeURIComponent;
  const MINE = /^no\.kristo\./;
  const rel = (p) => { try { return new URL(p, location.href).href; } catch (e) { return p; } };
  let bundled = null;
  const bundledIndex = async () => {
    if (bundled) return bundled;
    try { const r = await fetch(rel('../../homey-apps/index.json')); bundled = r.ok ? await r.json() : {}; } catch (e) { bundled = {}; }
    return bundled;
  };
  const appName = (n) => (n && typeof n === 'object' ? n[((typeof window !== 'undefined' && window.kiLang && window.kiLang()) || lang) === 'en' ? 'en' : 'no'] || n.nl || n.en || Object.values(n)[0] : n) || '';
  // Uten tilgang til manager/apps (Homey-konto uten homey.app.readonly, API-nøkkel uten «Apper»): lista bygges fra appene
  // enhetene kommer fra (driverId homey:app:<appId>:…) + appene som er med i appen, merket noAccess (dashbordet forklarer hvorfor)
  const appsFromDevices = (b) => {
    const ids = new Set(Object.keys(b));
    Object.values(raw.devices || {}).forEach((d) => { const m = /^homey:app:([^:]+)/.exec(String((d && (d.driverId || d.driverUri)) || '')); if (m) ids.add(m[1]); });
    return [...ids].map((id) => ({ id, name: appName(b[id] && b[id].name) || id, version: (b[id] && b[id].version) || '', state: 'running', enabled: true, settings: !!b[id], origin: '', author: '',
      updateAvailable: false, color: null, mine: MINE.test(id), page: !!b[id], bundled: !!b[id], icon: null, usage: null, noAccess: true }))
      .sort((x, y) => (y.mine - x.mine) || x.name.localeCompare(y.name));
  };
  const apps = async () => {
    const b = await bundledIndex();
    let r;
    try { r = await call('GET', 'manager/apps/app/'); } catch (e) { if (e && e.code === 403) return appsFromDevices(b); throw e; }
    return Object.values(r || {}).map((a) => ({
      id: a.id, name: appName(a.name) || a.id, version: a.version || '', state: a.state || 'running', enabled: a.enabled !== false,
      settings: !!a.settings || !!b[a.id], origin: a.origin || 'appstore', author: (a.author && a.author.name) || '', updateAvailable: !!a.updateAvailable,
      color: a.color || null, mine: MINE.test(a.id), page: !!b[a.id] || !!a.settings, bundled: !!b[a.id],
      icon: a.iconObj && a.iconObj.url ? (/^https?:/.test(a.iconObj.url) ? a.iconObj.url : url + a.iconObj.url) : null,
      usage: a.usage || null,
    })).sort((x, y) => (y.mine - x.mine) || x.name.localeCompare(y.name));
  };
  const appPage = async (id) => {
    const b = await bundledIndex();
    if (b[id]) {
      try {
        const r = await fetch(rel('../../homey-apps/' + enc(id) + '/settings/index.html'));
        if (r.ok) { let locales = {}; try { locales = await (await fetch(rel('../../homey-apps/' + enc(id) + '/locales.json'))).json(); } catch (e) { /* uten oversettelser */ } return { html: await r.text(), locales, source: 'bundled' }; }
      } catch (e) { /* prøv Homey */ }
    }
    try {
      const base = url + '/app/' + enc(id) + '/settings/';
      const r = await withTimeout(fetch(base + 'index.html', { headers: { Authorization: 'Bearer ' + token } }), 6000);
      if (r.ok && /html/i.test((r.headers && r.headers.get && r.headers.get('content-type')) || '')) return { html: await r.text(), locales: {}, base, source: 'homey' };
    } catch (e) { /* ingen side */ }
    return null;
  };
  const appWS = (m) => {
    const id = enc(m.id || '');
    switch (m.type) {
      case 'homey/apps': return apps();
      case 'homey/app/settings': return call('GET', 'manager/apps/app/' + id + '/setting');
      case 'homey/app/setting/set': return call('PUT', 'manager/apps/app/' + id + '/setting/' + enc(m.name), { value: m.value });
      case 'homey/app/setting/unset': return call('DELETE', 'manager/apps/app/' + id + '/setting/' + enc(m.name));
      case 'homey/app/restart': return call('POST', 'manager/apps/app/' + id + '/restart', {});
      case 'homey/app/enable': return call('PUT', 'manager/apps/app/' + id + '/' + (m.enabled === false ? 'disable' : 'enable'), {});
      case 'homey/app/api': { const p = String(m.path || '/'); return call(String(m.method || 'GET').toUpperCase(), 'app/' + id + (p[0] === '/' ? p : '/' + p), m.method && !/^get$/i.test(m.method) ? (m.body == null ? {} : m.body) : undefined); }
      case 'homey/app/page': return appPage(m.id);
      default: return undefined;
    }
  };

  const callWS = async (m) => {
    const t = m && m.type;
    if (/^homey\/app/.test(t || '')) { const r = appWS(m); if (r !== undefined) return r; }
    switch (t) {
      case 'frontend/get_user_data': return { value: m.key in ud ? ud[m.key] : null };
      case 'frontend/set_user_data': udSet(m.key, m.value); return null;
      case 'history/history_during_period': return history(m);
      case 'recorder/statistics_during_period': return statistics(m);
      // Fiks 70.46: Energi-oppsett fra Homey – hovedmåleren (Homeys kumulative måler / Homey-tillegg) = strømnett,
      // enhetene med energimåler = enhetsforbruk. Statistikken kommer fra Insights (statistics over).
      case 'energy/get_prefs': return energyPrefs();
      case 'energy/info': return { cost_sensors: {}, solar_forecast_domains: [] };
      case 'config/entity_registry/list': case 'config/entity_registry/list_for_display': return Object.values(model.entities);
      case 'config/device_registry/list': return Object.values(model.devices);
      case 'config/area_registry/list': return Object.values(model.areas);
      case 'config/floor_registry/list': return Object.values(model.floors);
      case 'config/label_registry/list': return [];
      case 'auth/current_user': return user;
      case 'get_states': return Object.values(model.states);
      case 'get_config': return config;
      case 'get_services': return SERVICES;
      case 'call_service': return callService(m.domain, m.service, m.service_data, m.target, false, m.return_response);
      case 'persistent_notification/get': return [];
      case 'logbook/get_events': return [];
      case 'todo/item/list': return { items: [] };
      default: { const e = new Error('Ikke tilgjengelig med Homey: ' + t); e.code = 'not_supported'; throw e; }
    }
  };
  const callApi = async (method, path) => {
    if (/^history\/period/.test(path)) return [];
    // Fiks 70.41: iCal-kalenderne fra Homey-tillegg (HA-formen til calendar.get_events)
    const cm = /^calendars\/(calendar\.[^?]+)(?:\?(.*))?$/.exec(path || '');
    if (cm && method === 'GET') {
      const st = model.states[cm[1]], id = st && st.attributes.homey_cal_id;
      const cal = id && (((raw.tillegg || {}).kalender || {}).ical || []).find((k) => k.id === id);
      if (!cal) return [];
      const q = new URLSearchParams(cm[2] || ''), fra = Date.parse(q.get('start') || '') || -Infinity, til = Date.parse(q.get('end') || '') || Infinity;
      const ms = (v, allDay) => (allDay ? new Date(v + 'T00:00:00').getTime() : Date.parse(v));
      return (cal.events || []).filter((e) => ms(e.end, e.allDay) > fra && ms(e.start, e.allDay) < til).map((e) => ({
        summary: e.summary, uid: e.uid, location: e.location || '', description: e.description || '',
        start: e.allDay ? { date: e.start } : { dateTime: e.start }, end: e.allDay ? { date: e.end } : { dateTime: e.end },
      }));
    }
    const e = new Error('Ikke tilgjengelig med Homey: ' + method + ' ' + path); e.code = 'not_supported'; throw e;
  };

  const connection = {
    haVersion: 'homey', connected: true,
    sendMessagePromise: callWS,
    async subscribeMessage(cb, m) {
      const t = m && m.type;
      if (t === 'frontend/subscribe_user_data') {
        if (!udSubs.has(m.key)) udSubs.set(m.key, new Set());
        udSubs.get(m.key).add(cb); setTimeout(() => cb({ value: m.key in ud ? ud[m.key] : null }), 0);
        return async () => { udSubs.get(m.key).delete(cb); };
      }
      if (t === 'weather/subscribe_forecast') {
        const f = () => cb({ type: m.forecast_type, forecast: forecast[m.forecast_type] || [] });
        fcSubs.add(f); setTimeout(f, 0);
        return async () => { fcSubs.delete(f); };
      }
      if (t === 'persistent_notification/subscribe') { setTimeout(() => cb({ type: 'current', notifications: {} }), 0); return async () => {}; }
      const e = new Error('Ikke tilgjengelig med Homey: ' + t); e.code = 'not_supported'; throw e;
    },
    async subscribeEvents() { return async () => {}; },
    addEventListener() {}, removeEventListener() {}, close() {},
  };

  /* Sanntid: Homeys socket.io (samme protokoll som Athoms homey-api), ellers jevnlig henting */
  let live = false, pollT = 0;
  const refreshDevices = async () => { try { const d = await call('GET', 'manager/devices/device/'); if (d) { raw.devices = d; changed(); } } catch (e) { /* prøver igjen */ } };
  // Et sent svar fra en tidligere henting skal ikke overskrive en nyere sanntidsendring.
  let usersRevision = 0;
  const refreshUsers = async () => {
    const revision = usersRevision;
    const users = await call('GET', 'manager/users/user/');
    if (!users) throw new Error('Homey returnerte ingen brukere');
    if (revision !== usersRevision) return false;
    usersRevision++;
    if (JSON.stringify(users) === JSON.stringify(raw.users)) return true;
    raw.users = users;
    rebuild(); onChange && onChange();
    return true;
  };
  const refreshRest = async () => {
    const [z, f, a, v, mo] = await Promise.all([opt('manager/zones/zone/'), opt('manager/flow/flow/'), opt('manager/flow/advancedflow/'), opt('manager/logic/variable/'), opt('manager/moods/mood/')]).catch(() => []);
    if (mo) raw.moods = mo; if (z) raw.zones = z; if (f) raw.flows = f; if (a) raw.advflows = a; if (v) raw.variables = v;
    changed();
  };
  const poll = () => { clearTimeout(pollT); pollT = setTimeout(async () => { if (!document.hidden && !live) await refreshDevices(); poll(); }, live ? 60000 : 4000); };
  const realtime = async () => {
    if (opts.noSocket) return;
    let io;
    try { io = (await import('socket.io-client')).default; } catch (e) { return; }
    const hosts = [url];
    const m = /^http:\/\/(\d+\.\d+\.\d+\.\d+)(:\d+)?$/.exec(url);
    if (m) hosts.push('https://' + m[1].replace(/\./g, '-') + '.homey.homeylocal.com'); // Homey Pro 2023 sitt lokale https-navn
    const tryHost = (base) => new Promise((ok, no) => {
      const sock = io(base, { transports: ['websocket'], reconnection: true, reconnectionDelay: 2000, timeout: 8000 });
      const fail = (e) => { try { sock.close(); } catch (er) { /* */ } no(e); };
      const t = setTimeout(() => fail(new Error('timeout')), 10000);
      sock.once('connect_error', (e) => { clearTimeout(t); fail(e); });
      sock.on('connect', () => {
        sock.emit('handshakeClient', { token, homeyId: auth.homeyId }, (err, res) => {
          if (err || !res || !res.namespace) { clearTimeout(t); return fail(err || new Error('handshake')); }
          const ns = sock.io.socket(res.namespace);
          const sub = (uri, fn) => { ns.emit('subscribe', uri, () => {}); ns.off && ns.off(uri); ns.on(uri, fn); };
          const subscribeAll = () => {
            sub('homey:manager:devices', (ev, data) => {
              if (!data || !data.id) return;
              if (ev === 'device.delete') delete raw.devices[data.id];
              else if (ev === 'device.create' || ev === 'device.update') { const was = raw.devices[data.id]; raw.devices[data.id] = { ...(was || {}), ...data }; if (!was) subDev(data.id); }
              changed();
            });
            const subDev = (id) => sub('homey:device:' + id, (ev, data) => {
              if (ev !== 'capability' || !data) return;
              const d = raw.devices[id]; if (!d || !d.capabilitiesObj || !d.capabilitiesObj[data.capabilityId]) return;
              d.capabilitiesObj[data.capabilityId] = { ...d.capabilitiesObj[data.capabilityId], value: data.value, lastUpdated: data.transactionTime || new Date().toISOString() };
              changed();
            });
            Object.keys(raw.devices).forEach(subDev);
            sub('homey:manager:users', (ev, data) => { if (data && data.id) { usersRevision++; raw.users[data.id] = { ...(raw.users[data.id] || {}), ...data }; changed(); } });
            sub('homey:manager:logic', (ev, data) => { if (data && data.id && /^variable\./.test(ev)) { if (ev === 'variable.delete') delete raw.variables[data.id]; else raw.variables[data.id] = { ...(raw.variables[data.id] || {}), ...data }; changed(); } });
            sub('homey:manager:zones', () => refreshRest());
            sub('homey:manager:flow', (ev) => { if (/^(flow|advancedflow)\.(create|delete|update)$/.test(ev)) refreshRest(); });
          };
          ns.on('connect', () => { clearTimeout(t); live = true; subscribeAll(); ok(sock); });
          ns.on('disconnect', () => { live = false; poll(); });
          ns.on('reconnect', () => { live = true; refreshDevices(); refreshUsers().catch(() => {}); });
        });
      });
      sock.on('disconnect', () => { live = false; poll(); if (sock === liveSock) setTimeout(() => switchUrl('frakoblet').catch(() => {}), 1500); }); // Fiks 70.60
    });
    for (const h of hosts) { try { liveSock = await tryHost(h); return; } catch (e) { /* neste */ } }
  };
  // Fiks 70.60: ny adresse → ny sanntidskobling (den gamle lukkes), og alt hentes på nytt med en gang
  restartLive = () => { const o = liveSock; liveSock = null; live = false; try { if (o) { o.removeAllListeners && o.removeAllListeners(); o.close(); } } catch (e) { /* */ } realtime(); refreshDevices(); refreshUsers().catch(() => {}); refreshRest().catch(() => {}); poll(); };

  // Fiks 70.13: KI Energi-appens hus/bereder (appens eget Web API) – hvert minutt når appen er synlig, og rett etter handlinger
  const kiAppId = () => { const ids0 = raw.apps ? Object.keys(raw.apps) : []; const a0 = ids0.find((i) => KI_ENERGI_APP.test(i)); if (a0) return a0; const d0 = vals(raw.devices).find((d) => KI_ENERGI_APP.test(appOf(d))); return d0 ? appOf(d0) : ''; };
  let kiInnstT = 0;
  const loadKiHus = async () => {
    const id = kiAppId(); if (!id) return;
    // Fiks 70.18: motor (timebudsjett/status), status (effekt, pris, kostnad) og priser hentes hver for seg – også uten
    // Energimotor-/Strømkalkulator-enhetene (appen regner uansett; enhetene speiler bare verdiene)
    const get = (r) => call('GET', 'app/' + id + '/' + r).then((x) => (x && typeof x === 'object' ? x : null)).catch((e) => { if (e instanceof InvalidAuth) throw e; return undefined; });
    try {
      const [h, mo, stt] = await Promise.all([get('hus'), get('motor'), get('status')]);
      if (Date.now() - kiInnstT > 10 * 60000) { kiInnstT = Date.now(); const [hi, pr, mi] = await Promise.all([get('husinnstillinger'), get('priser'), get('motorinnstillinger')]); if (hi !== undefined) raw.kiHusInnst = hi; else kiInnstT = 0; /* Fiks 70.37: ikke svar → prøv igjen neste runde, ikke om 10 min */ if (mi !== undefined) raw.kiMotorInnst = mi; if (pr !== undefined) raw.kiPriser = pr; }
      if (h !== undefined) raw.kiHus = h;
      if (mo !== undefined) raw.kiMotor = mo;
      if (stt !== undefined) raw.kiStatus = stt;
      raw.kiSvar = [h, mo, stt].some((x) => x !== undefined);
      rebuild(); onChange && onChange();
    } catch (e) { /* utlogget: prøver igjen ved neste runde */ }
  };
  // Fiks 70.62: kWh per klokketime de siste 12 timene (Klima → «Siste 12 timer») fra strømmålerens Insights
  const loadKiTimer = async () => {
    if (!kiAppId()) return;
    try {
      const pr = energyPrefs(), grid = pr.energy_sources[0] && pr.energy_sources[0].flow_from[0].stat_energy_from; if (!grid) return;
      const h0 = Math.floor(Date.now() / 36e5) * 36e5, r = await statistics({ start_time: new Date(h0 - 13 * 36e5).toISOString(), end_time: new Date(h0).toISOString(), statistic_ids: [grid], period: 'hour' });
      const rows = (r[grid] || []).filter((x) => x.start >= h0 - 12 * 36e5 && x.start < h0 && typeof x.change === 'number' && x.change < 60).map((x) => ({ start: Math.round(x.start / 1000), kwh: Math.round(x.change * 1000) / 1000, kvalitet: 'malt' }));
      if (rows.length) { raw.kiTimer12 = rows; rebuild(); onChange && onChange(); }
    } catch (e) { /* ingen Insights */ }
  };
  // Fiks 70.20: motorbryterne → appens /motorinnstillinger (Energimotor-enhetens onoff når den finnes, for hovedbryteren)
  raw.kiMotorSett = async (key, val) => {
    const id = kiAppId(); if (!id) throw new Error('KI Energi er ikke installert på denne Homeyen');
    if (raw.kiMotor) { raw.kiMotor = { ...raw.kiMotor, [key]: val }; rebuild(); onChange && onChange(); } // optimistisk
    try {
      if (key === 'aktiv' && raw.kiMotorId && raw.devices[raw.kiMotorId] && (raw.devices[raw.kiMotorId].capabilitiesObj || {}).onoff) await setCap(raw.kiMotorId, 'onoff', val);
      else await call('PUT', 'app/' + id + '/motorinnstillinger', { [key]: val });
    } finally { setTimeout(loadKiHus, 800); }
  };
  // Fiks 70.21: én innstilling → /motorinnstillinger (delobjekt), /husinnstillinger (hele undergruppen, f.eks. vvb) eller /bortemodus
  // Kjør et handlingskort fra en app (flowkort uten flow), f.eks. UniFi Protect «Sett opptaksmodus»
  raw.runAction = async (app, id, args) => {
    const uri = 'homey:app:' + app;
    try { return await call('POST', 'manager/flow/flowcardaction/' + encodeURIComponent(uri) + '/' + encodeURIComponent(id) + '/run', { args }); }
    catch (e) { return call('POST', 'manager/flow/flowcardaction/' + encodeURIComponent(uri) + '/' + encodeURIComponent(uri + ':' + id) + '/run', { args }); }
  };
  raw.kiSett = async (kilde, sti, val) => {
    const id = kiAppId(); if (!id) throw new Error('KI Energi er ikke installert på denne Homeyen');
    const [k0, k1] = sti.split('.');
    if (kilde === 'husdata' && k0 === 'borte') { if (raw.kiHus) raw.kiHus = { ...raw.kiHus, borte: !!val }; rebuild(); onChange && onChange(); await call('POST', 'app/' + id + '/bortemodus', { paa: !!val }); setTimeout(loadKiHus, 800); return; }
    // Fiks 70.64: Hjemkomst på = forvarm til husets faste hjemkomsttid (ellers 13:00), av = hopp over den (/forleng);
    // Ferie på = /ferie uten sluttdato, av = bortemodus av (hjemme igjen)
    if (kilde === 'husdata' && (k0 === 'hjemkomst' || k0 === 'ferie')) {
      const tid = (raw.kiHusInnst && raw.kiHusInnst.hjemkomstTid) || '13:00';
      if (raw.kiHus) raw.kiHus = k0 === 'ferie' ? { ...raw.kiHus, ferie: !!val, borte: !!val } : { ...raw.kiHus, hjemkomst: val ? Date.now() + 36e5 : null, borte: val ? true : raw.kiHus.borte };
      rebuild(); onChange && onChange();
      if (k0 === 'ferie') await call('POST', 'app/' + id + (val ? '/ferie' : '/bortemodus'), val ? {} : { paa: false });
      else await call('POST', 'app/' + id + (val ? '/hjemkomst' : '/forleng'), val ? { tid } : {});
      setTimeout(loadKiHus, 800); return;
    }
    const src = kilde === 'motor' ? 'kiMotorInnst' : 'kiHusInnst', cur = raw[src] || {};
    // KI Energi bytter ut hele undergruppen (settInnstillinger) – varsler uten lagret objekt får appens standard med, så helgDag/-Tid beholdes
    const base = k0 === 'varsler' && kilde === 'hus' ? { helg: true, helgDag: 3, helgTid: '17:00', ferie: true, ferieDager: 2, hjemkomst: true } : {};
    const body = k1 ? { [k0]: { ...base, ...(cur[k0] || {}), [k1]: val } } : { [k0]: val };
    raw[src] = { ...cur, ...body }; rebuild(); onChange && onChange(); // optimistisk
    const r = await call('PUT', 'app/' + id + '/' + (kilde === 'motor' ? 'motorinnstillinger' : 'husinnstillinger'), body);
    if (r && typeof r === 'object' && !Array.isArray(r) && Object.keys(r).length > 2) raw[src] = r;
    setTimeout(loadKiHus, 800);
  };
  raw.kiBereder = async (handling, o) => { const id = kiAppId(); if (!id) throw new Error('KI Energi er ikke installert på denne Homeyen'); await call('POST', 'app/' + id + '/bereder', { handling, ...(o || {}) }); setTimeout(loadKiHus, 800); };

  // Fiks 70.20: Hjemmealarm-appens status (modus/fase/sensorer) – hvert 15. s når appen er synlig, og rett etter handlinger
  // Fiks 70.24: appen spørres direkte – applisten krever «homey.app.readonly», og appen har ofte ingen egne enheter
  // (Ring Keypad er en Z-Wave-enhet). Svarer den ikke, prøves den igjen etter 5 min.
  let alarmMiss = 0;
  const alarmAppId = () => { const ids0 = raw.apps ? Object.keys(raw.apps) : []; if (ids0.some((i) => ALARM_APP.test(i)) || vals(raw.devices).some((d) => ALARM_APP.test(appOf(d)))) return 'no.kristo.alarm'; return Date.now() - alarmMiss > 5 * 60000 ? 'no.kristo.alarm' : ''; };
  const loadAlarm = async () => {
    const id = alarmAppId(); if (!id) return;
    try {
      const s0 = await call('GET', 'app/' + id + '/status');
      raw.alarmStatus = s0 && typeof s0 === 'object' ? s0 : null; alarmMiss = 0;
      raw.alarmErr = null;
    } catch (e) { raw.alarmErr = String((e && e.message) || e); if (e instanceof InvalidAuth) return; alarmMiss = Date.now(); if (!raw.alarmStatus) return; raw.alarmStatus = null; }
    rebuild(); onChange && onChange();
  };
  raw.alarmMode = async (mode) => {
    const id = 'no.kristo.alarm';
    if (raw.alarmStatus) { raw.alarmStatus = { ...raw.alarmStatus, mode, phase: mode === 'disarmed' ? 'idle' : raw.alarmStatus.phase }; rebuild(); onChange && onChange(); } // optimistisk
    try { await call('POST', 'app/' + id + '/mode', { mode }); } finally { setTimeout(loadAlarm, 600); setTimeout(loadAlarm, 3000); }
  };

  // Fiks 70.23: posisjon/soner fra Home Assistant (bare /api/states – ingen annen HA-tilgang)
  const loadHaPos = async () => {
    const c = haPosCfg();
    if (!c.url || !c.token) { if (raw.haPos) { raw.haPos = null; rebuild(); onChange && onChange(); } return { ok: false, off: true }; }
    const url = String(c.url).trim().replace(/\/+$/, '');
    try {
      const r = await fetch(url + '/api/states', { headers: { Authorization: 'Bearer ' + c.token, 'Content-Type': 'application/json' } });
      if (!r.ok) throw new Error(r.status === 401 ? 'Tokenet ble avvist (401)' : 'HTTP ' + r.status);
      const all = await r.json();
      raw.haPos = { url, at: Date.now(), map: c.map || {}, persons: all.filter((x) => /^person\./.test(x.entity_id)), zones: all.filter((x) => /^zone\./.test(x.entity_id)), err: null };
    } catch (e) { raw.haPos = { ...(raw.haPos || { url, persons: [], zones: [] }), map: c.map || {}, err: String((e && e.message) || e) }; }
    rebuild(); onChange && onChange();
    if (!raw.geo && !raw.weather) loadWeather();
    return { ok: !raw.haPos.err, error: raw.haPos.err, persons: raw.haPos.persons.length, zones: raw.haPos.zones.length };
  };
  // Fiks 70.24: feilsøking – rå enhetsdata (app, klasse, capabilities, bilder) som brukeren kan kopiere/dele fra Innstillinger
  // Fiks 70.34: rapport = det som trengs for å feilsøke (bygg, tilkobling, alarm, kamera, apper, siste feil) – uten nøkler
  const rapport = () => {
    const devs = vals(raw.devices), st = model.states, dom = {};
    Object.keys(st).forEach((e) => { const d = e.split('.')[0]; dom[d] = (dom[d] || 0) + 1; });
    const appIds = raw.apps ? Object.keys(raw.apps) : null;
    const camDevs = devs.filter((d) => d.class === 'camera' || UNIFI_APP.test(appOf(d)) || vals(d.images).length);
    return {
      bygg: BUILD,
      enhet: typeof navigator !== 'undefined' ? navigator.userAgent : '',
      språk: (typeof localStorage !== 'undefined' && localStorage.getItem('ki-lang')) || '',
      homey: { navn: auth.name || '', versjon: auth.version || null, innlogging: auth.kind || '', via: auth.remote && url === auth.remote ? 'sky (fjerntilgang)' : 'lokalt', lagret: homeys().length },
      apper: appIds ? { tilgang: true, antall: appIds.length, liste: appIds.sort() } : { tilgang: false, merk: 'Mangler tilgang til applisten (homey.app.readonly) – appene gjettes fra enhetene', fra_enheter: [...new Set(devs.map(appOf).filter(Boolean))].sort() },
      entiteter: dom,
      alarm: {
        app_installert: appIds ? appIds.includes('no.kristo.alarm') : 'ukjent',
        status_hentet: !!raw.alarmStatus,
        modus: raw.alarmStatus ? raw.alarmStatus.mode : null,
        feil: raw.alarmErr || null,
        ajax: devs.filter(isAjaxHub).map((d) => ({ navn: d.name, driver: d.driverId || d.driverUri || '', caps: Object.keys(d.capabilitiesObj || {}).map((c) => c + '=' + String((d.capabilitiesObj[c] || {}).value).slice(0, 30)) })), // Fiks 70.59
        panel: Object.keys(st).filter((e) => e.startsWith('alarm_control_panel.')).map((e) => ({ id: e, tilstand: st[e].state, kilde: st[e].attributes && st[e].attributes.kilde, mangler: st[e].attributes && st[e].attributes.mangler })),
      },
      kamera: {
        unifi_installert: appIds ? appIds.some((i) => UNIFI_APP.test(i)) : 'ukjent',
        enheter: camDevs.map((d) => ({ navn: d.name, app: appOf(d), klasse: d.class, driver: d.driverId || d.driverUri || '', bilder: vals(d.images).map((x) => ({ id: x && x.id, type: x && x.type, url: !!(x && x.imageObj && x.imageObj.url), imageId: !!(x && x.imageId) })), caps: Object.keys(d.capabilitiesObj || {}) })),
        entiteter: Object.keys(st).filter((e) => e.startsWith('camera.')),
      },
      tillegg: { opphold: ((raw.tillegg || {}).opphold || []).map((o) => ({ homey: o.navn, sted: o.data.sted, opphold: (o.data.opphold || []).length })), kalender: (raw.tillegg || {}).kalender ? { sonarr: ((raw.tillegg.kalender.sonarr) || []).length, radarr: ((raw.tillegg.kalender.radarr) || []).length, ical: ((raw.tillegg.kalender.ical) || []).map((k) => ({ navn: k.navn, hendelser: (k.events || []).length, feil: k.feil || null })), feil: raw.tillegg.kalender.feil } : null, kalender_feil: raw.tilleggKalFeil || null, mangler_på: Object.keys(tMiss).filter((id) => Date.now() - tMiss[id] < T_RETRY).length, forbruk: raw.forbruk ? (raw.forbruk.enheter || []).length : (fMiss ? 'mangler' : null), vann: raw.vann ? { maaler: raw.vann.maaler ? { navn: raw.vann.maaler.navn, app: raw.vann.maaler.app } : null, i_dag: (raw.vann.i_dag || {}).total, modell: (raw.vann.modell || {}).tilstand, kilder: raw.vann.kilder || null } : (vMiss ? 'mangler' : null) },
      vær: { posisjon: !!raw.geo, hentet: !!raw.weather },
      støvsuger: devs.filter((d) => primaryDomain(d) === 'vacuum').map((d) => ({ navn: d.name, app: appOf(d), caps: Object.keys(d.capabilitiesObj || {}).map((c) => { const x = d.capabilitiesObj[c] || {}; return { id: c, tittel: x.title || null, enhet: x.units || null, verdi: typeof x.value === 'string' ? x.value.slice(0, 40) : x.value }; }) })),
      media: devs.filter((d) => APPLE_APP.test(appOf(d)) || /^(tv|settopbox|speaker|amplifier|mediaplayer)$/.test(d.class || '') || Object.keys(d.capabilitiesObj || {}).includes('speaker_playing')).map((d) => ({ navn: d.name, app: appOf(d), driver: d.driverId || d.driverUri || '', klasse: d.class, tilgjengelig: d.available !== false, domene: primaryDomain(d), entitet: Object.keys(st).find((e) => e.startsWith('media_player.') && (model.entities[e] || {}).device_id === d.id) || null, caps: Object.keys(d.capabilitiesObj || {}).length })),
      insights_form: INS_FORM,
      tillegg_mellomlager: TC_STAT,
      energi: (() => { try { const g = energyPrefs().energy_sources[0]; const gid = g && g.flow_from[0].stat_energy_from; return { strømnett: gid, statistikk: gid ? ISTAT[gid] || 'ikke hentet ennå' : null }; } catch (e) { return { feil: String(e) }; } })(),
      personer: vals(raw.users).filter((u) => u.enabled !== false).map((u) => { const hp = haPersonFor(raw.haPos, u); return { navn: u.name, homey_hjemme: u.present == null ? null : !!u.present, ha_person: hp ? hp.entity_id : null, ha_tilstand: hp ? hp.state : null }; }),
      feil: DLOG.slice(0, 40),
    };
  };
  // Fiks 70.66: tømmedagene legges inn i appen (Hjem → søppelkortet) og lagres i Homey-tillegg (POST /config { soppel })
  if (typeof window !== 'undefined') window.kiHomeySoppel = {
    har: () => !!raw.tilleggStatus,
    liste: () => ((raw.tilleggStatus || {}).soppelCfg || []).map((t) => ({ navn: String(t.navn || ''), dato: String(t.dato || ''), hver: Number(t.hver) || 7 })),
    lagre: async (L) => { await call('POST', 'app/' + TILLEGG + '/config', { config: { soppel: L } }); await loadTilleggStatus(); },
  };
  // Fiks 70.69: hendelser, miniatyrbilder og klipp rett fra UniFi Protect, via Homey-tillegg (≥ 1.7.0). Passordet blir på
  // Homey; hit kommer bare listen, bildene (data-URL) og klippet (MP4 som data-URL).
  if (typeof window !== 'undefined') window.kiHomeyProtect = {
    finnes: () => !!(raw.tilleggStatus && raw.tilleggStatus.protect),
    klar: () => !!(raw.tilleggStatus && raw.tilleggStatus.protect && raw.tilleggStatus.protect.klar),
    hendelser: (kamera, timer) => call('GET', 'app/' + TILLEGG + '/protect/hendelser?kamera=' + encodeURIComponent(kamera || '') + '&timer=' + (Number(timer) || 24)),
    miniatyr: (id) => call('GET', 'app/' + TILLEGG + '/protect/miniatyr?id=' + encodeURIComponent(id)),
    klipp: (id) => call('GET', 'app/' + TILLEGG + '/protect/klipp?id=' + encodeURIComponent(id)),
  };
  if (typeof window !== 'undefined') window.kiHomeyRapport = rapport;
  if (typeof window !== 'undefined') window.kiHomeyDiag = () => ({
    rapport: rapport(),
    homey: { versjon: (auth && auth.version) || null, tid: new Date().toISOString() },
    apper: raw.apps ? Object.keys(raw.apps) : [],
    soner: vals(raw.zones).map((z) => ({ id: z.id, navn: z.name, parent: z.parent })),
    enheter: vals(raw.devices).map((d) => ({ id: d.id, navn: d.name, app: appOf(d), klasse: d.class, virtualClass: d.virtualClass || undefined, driverId: d.driverId, driverUri: d.driverUri, ownerUri: d.ownerUri,
      sone: d.zone, tilgjengelig: d.available, klar: d.ready, bilder: d.images, capabilities: Object.fromEntries(Object.entries(d.capabilitiesObj || {}).map(([k, c]) => [k, { verdi: c && typeof c.value === 'string' && c.value.length > 200 ? c.value.slice(0, 200) + '…' : c && c.value, type: c && c.type, setable: c && c.setable, enhet: c && c.units, tittel: c && c.title }])) })),
  });
  if (typeof window !== 'undefined') window.kiHaPos = {
    cfg: haPosCfg,
    status: () => raw.haPos,
    users: () => vals(raw.users).filter((u) => u.enabled !== false).map((u) => ({ id: u.id, name: u.name, person: (haPersonFor(raw.haPos, u) || {}).entity_id || null })),
    set: (c) => { haPosSet(c); return loadHaPos(); },
    refresh: loadHaPos,
  };

  // Fiks 70.24: Teslaens kilometerstand ved midnatt (for daglig kjøring) – fra Insights, ved oppstart og hver time
  const loadTeslaDag = async () => {
    // Fiks 70.54: også når bilen ligger på en annen Homey (Insights hentes derfra). Mangler historikken, brukes første
    // kilometerstand appen så i dag (lagret på enheten), så daglig kjøring ikke blir stående som «ukjent».
    const eid = 'sensor.tesla_odometer'; if (!model || !model.index[eid]) return;
    const d0 = new Date(); d0.setHours(0, 0, 0, 0); const t0 = d0.valueOf();
    if (raw.teslaDag && raw.teslaDag.dato === t0 && raw.teslaDag.start > 0) return;
    let start = null;
    try {
      const pts = (await insights(eid, t0 - 864e5)).filter((p) => typeof p.v === 'number' && p.v > 0).map((p) => ({ t: new Date(p.t).valueOf(), v: p.v }));
      const før = pts.filter((p) => p.t <= t0), etter = pts.filter((p) => p.t > t0);
      start = før.length ? før[før.length - 1].v : etter.length ? etter[0].v : null;
    } catch (e) { /* */ }
    const nå = model.states[eid] ? Number(model.states[eid].state) : NaN;
    let L = null; try { L = JSON.parse(localStorage.getItem('ki-tesla-dag') || 'null'); } catch (e) { /* */ }
    if (start == null && L && L.dato === t0 && L.start > 0) start = L.start;
    if (start == null && nå > 0) start = nå;
    if (start > 0) { try { localStorage.setItem('ki-tesla-dag', JSON.stringify({ dato: t0, start })); } catch (e) { /* */ } }
    raw.teslaDag = { dato: t0, start, kilde: L && L.start === start ? 'enhet' : 'insights' }; rebuild(); onChange && onChange();
  };
  setTimeout(loadTeslaRemote, 2500);
  setInterval(() => { if (!document.hidden) loadTeslaRemote(); }, 60000);
  setTimeout(loadTillegg, 0); // Fiks 70.55: straks (var 3,5 s) – Kalender-pillen og -popupen venter på dette
  setTimeout(loadForbruk, 3000); setInterval(() => { if (!document.hidden) loadForbruk(); }, 60000);
  setTimeout(loadKiTimer, 6000); setInterval(() => { if (!document.hidden) loadKiTimer(); }, 10 * 60000);
  setTimeout(loadVann, 3500); setInterval(() => { if (!document.hidden) loadVann(); }, 120000);
  setTimeout(loadTilleggStatus, 2000); setInterval(loadTilleggStatus, 60000); setTimeout(loadUtelysStatus, 2500); setInterval(loadUtelysStatus, 5 * 60000); setTimeout(loadVacRooms, 4000); setInterval(loadVacRooms, 30 * 60000);
  setInterval(() => { if (!document.hidden) loadTillegg(); }, 10 * 60000);
  // Fiks 70.47: mangler noe fra Homey-tillegg → prøv hvert 2. min, og straks når appen kommer fram igjen
  setInterval(() => { if (!document.hidden && (!raw.tillegg || !raw.tillegg.kalender || Object.keys(tMiss).some((id) => Date.now() - tMiss[id] >= T_RETRY))) loadTillegg(); }, T_RETRY);
  if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') { setTimeout(loadTillegg, 1200); setTimeout(loadForbruk, 1500); setTimeout(loadVann, 1800); } });
  setTimeout(loadTeslaDag, 4000); setTimeout(loadTeslaDag, 15000); // Fiks 70.54: bil fra en annen Homey kommer etter første bygging
  setInterval(() => { if (!document.hidden) loadTeslaDag(); }, 3600e3);

  poll();
  realtime();
  loadHaPos();
  setInterval(() => { if (!document.hidden) loadHaPos(); }, 60000);
  loadAlarm();
  setInterval(() => { if (!document.hidden) loadAlarm(); }, 15000);
  loadKiHus();
  setInterval(() => { if (!document.hidden) loadKiHus(); }, 60000);
  loadWeather();
  setInterval(loadWeather, 30 * 60000);
  setInterval(() => { if (!document.hidden) refreshUsers().catch(() => {}); }, 30000);
  setInterval(() => { if (!document.hidden) { refreshRest(); changed(); } }, 5 * 60000); // soner/flows + solen
  // Fiks 70.60: appen fram igjen / nettet bytter → sjekk adressen først (hjemme = lokal, ute = skyen), så hent
  const recheck = (why) => switchUrl(why).catch(() => false).then((sw) => { if (!sw) { refreshDevices(); refreshUsers().catch(() => {}); loadHaPos(); } else loadHaPos(); });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) recheck('synlig'); });
  if (typeof window !== 'undefined') { window.addEventListener('online', () => recheck('nett')); try { const cn = navigator.connection; if (cn && cn.addEventListener) cn.addEventListener('change', () => recheck('nett')); } catch (e) { /* */ } }

  const formatEntityState = (s) => { const u = s.attributes && s.attributes.unit_of_measurement; return s.state + (u ? ' ' + u : ''); };
  const lang = (navigator.language || 'nb').slice(0, 2) === 'en' ? 'en' : 'nb';
  const current = () => ({
    states: model.states, entities: model.entities, devices: model.devices, areas: model.areas, floors: model.floors,
    user, config, services: SERVICES, themes: { darkMode: true, themes: {} },
    language: lang, locale: { language: lang, number_format: 'language', time_format: '24' },
    panelUrl: 'lovelace', connection, auth: { data: { hassUrl: url } }, homey: true,
    callWS, callService, callApi, formatEntityState, hassUrl: (p) => (p && p[0] === '/' ? url + p : p || ''),
  });
  return { current, hassUrl: url, homey: true, refresh: refreshDevices, get live() { return live; } };
}

const svc = (...n) => Object.fromEntries(n.map((x) => [x, { fields: {} }]));
const SERVICES = {
  homeassistant: svc('turn_on', 'turn_off', 'toggle', 'update_entity'),
  light: svc('turn_on', 'turn_off', 'toggle'), switch: svc('turn_on', 'turn_off', 'toggle'), fan: svc('turn_on', 'turn_off', 'toggle', 'set_percentage'),
  climate: svc('set_temperature', 'set_hvac_mode', 'turn_on', 'turn_off', 'toggle'),
  cover: svc('open_cover', 'close_cover', 'stop_cover', 'set_cover_position', 'toggle', 'set_cover_tilt_position', 'open_cover_tilt', 'close_cover_tilt'),
  lock: svc('lock', 'unlock', 'open'), alarm_control_panel: svc('alarm_arm_away', 'alarm_arm_home', 'alarm_arm_night', 'alarm_disarm'),
  vacuum: svc('start', 'pause', 'stop', 'return_to_base', 'clean_spot'),
  remote: svc('turn_on', 'turn_off', 'send_command'),
  media_player: svc('turn_on', 'turn_off', 'toggle', 'media_play', 'media_pause', 'media_stop', 'media_play_pause', 'media_next_track', 'media_previous_track', 'volume_set', 'volume_mute', 'volume_up', 'volume_down', 'shuffle_set', 'repeat_set', 'media_seek'),
  button: svc('press'), script: svc('turn_on', 'toggle'), scene: svc('turn_on'),
  input_boolean: svc('turn_on', 'turn_off', 'toggle'), input_number: svc('set_value', 'increment', 'decrement'), input_text: svc('set_value'),
  weather: svc('get_forecasts'), number: svc('set_value'), select: svc('select_option'),
};
