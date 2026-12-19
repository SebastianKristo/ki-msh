/* msh-hjem-fliser-card · «Fliser» – alternativ Hjem-visning (Fiks 70). Velges i «Tilpass» → Tema / Faner og kort og i
 * veiviseren («Hjem-visning: Standard · Fliser»), lagres som `view: 'fliser'` i msh-hjem-card (ki-store cards.<id>).
 * msh-hjem-card viser da header + prosa + dette kortet i stedet for faner/romkort, søppel, strømpris og gjøremål.
 *
 * Oppbygning (brukerens skisse): fanelinje (Hjem + etasjene, hold og dra = flytt, tab_order) → rutenett med to kolonner:
 *   lås · alarm (piller) → rom med temperatur, fukt og termostat-stepper → strømpris (søyler) · vær (kurve) →
 *   musikk (rosa når den spiller) · støvsuger → alle lys (gul når noe er på) · elbil → ventilasjon (hel bredde, nivå 1–3).
 *   Etasjefanene viser romflisene i etasjen.
 * Alt autokonfigureres fra HA (samme kilder som romkortene: M.romData, M.hjemLockList, M.priceSensor, M.hjemVac …).
 * En flis uten entitet vises ikke (unntatt rom på etasjefanene, som viser «–»). Config:
 *   tiles: [rekkefølge], hidden: [skjulte], ent: { <flis>: entity_id } (overstyring), hash: { <flis>: '#popup' },
 *   rooms: [area_id …] (rom på Hjem-fanen, standard = rom med termostat/temperatur, maks rooms_max = 4), tab_order.
 * Trykk på en flis åpner popupen (Bubble Card via hash), hold = more-info. Knappene (stepper, spill/pause, start, bryter,
 * nivå) stopper trykket, så flisen ikke åpnes. Haptic fra basekortet (data-haptic).
 */
(function () {
  const M = window.MSH, esc = M.esc, C = M.C;
  const T = (no, en) => (window.kiT ? window.kiT(no, en) : no);
  // Fiks 70.8: statusfliser – sikkerhet (ring), trygghet (OK-ring), klima (stepper), apparater (x/y + bryter), lys (x/y),
  // media (spill-knapp + equalizer), energi (effekt-ring), elbillader (måler). «lystall» og «media» er skjult som standard
  // (samme data som «Alle lys» og «Musikk»); slås på i Tilpass fliser.
  const KEYS = ['lock', 'alarm', 'rooms', 'sikring', 'trygg', 'klima', 'apparat', 'strom', 'vaer', 'energi', 'lader', 'musikk', 'media', 'vac', 'lys', 'lystall', 'elbil', 'vent'];
  const DEF_HIDDEN = ['lystall', 'media'];
  const NAMES = { lock: 'Dørlås', alarm: 'Alarm', rooms: 'Rom', strom: 'Strøm', vaer: 'Vær', musikk: 'Musikk', vac: 'Støvsuger', lys: 'Alle lys', elbil: 'Elbil', vent: 'Ventilasjon', sikring: 'Sikkerhet', trygg: 'Trygghet', klima: 'Klima', apparat: 'Apparater', lystall: 'Lys (antall)', media: 'Media', energi: 'Energi', lader: 'Elbillader' };
  const ICONS = { lock: 'mdi:lock', alarm: 'mdi:shield-home', rooms: 'mdi:texture-box', strom: 'mdi:lightning-bolt', vaer: 'mdi:weather-partly-cloudy', musikk: 'mdi:music-note', vac: 'mdi:robot-vacuum', lys: 'mdi:lightbulb-group', elbil: 'mdi:car-electric', vent: 'mdi:fan' };
  const WXI = { 'clear-night': 'mdi:weather-night', cloudy: 'mdi:weather-cloudy', fog: 'mdi:weather-fog', hail: 'mdi:weather-hail', lightning: 'mdi:weather-lightning', 'lightning-rainy': 'mdi:weather-lightning-rainy', partlycloudy: 'mdi:weather-partly-cloudy', pouring: 'mdi:weather-pouring', rainy: 'mdi:weather-rainy', snowy: 'mdi:weather-snowy', 'snowy-rainy': 'mdi:weather-snowy-rainy', sunny: 'mdi:weather-sunny', windy: 'mdi:weather-windy', 'windy-variant': 'mdi:weather-windy-variant', exceptional: 'mdi:alert-circle-outline' };
  const FC = {}; // værmelding per entitet: { at, list }
  const fmt = (v, d) => (v == null || isNaN(v) ? '–' : Number(v).toLocaleString('nb-NO', { maximumFractionDigits: d == null ? 1 : d, minimumFractionDigits: 0 }));
  const svgW = (n) => Math.max(1, n - 1);

  /* ------------------------------------------------------------ autokonfig */
  const first = (h, dom, f) => M.all(h, dom, f)[0] || null;
  function auto(h, c) {
    const E = c.ent || {}, ok = (id) => (id && h.states[id] ? id : null);
    const lock = ok(E.lock) || (M.hjemLockList ? M.hjemLockList(h)[0] : first(h, 'lock')) || null;
    const alarm = ok(E.alarm) || (M.autoAlarm ? M.autoAlarm(h) : first(h, 'alarm_control_panel')); // Fiks 70.36
    const strom = ok(E.strom) || (M.priceSensor ? M.priceSensor(h, {}) : null);
    const vaer = ok(E.vaer) || first(h, 'weather');
    const mp = M.all(h, 'media_player');
    const musikk = ok(E.musikk) || mp.find((id) => h.states[id].state === 'playing') || mp.find((id) => /music|musikk|sonos|speaker|hoyttaler|spotify/i.test(id)) || mp[0] || null;
    const vac = ok(E.vac) || first(h, 'vacuum');
    const lys = M.all(h, 'light', (s) => !(s.attributes && s.attributes.entity_id && Array.isArray(s.attributes.entity_id)));
    const vent = ok(E.vent) || first(h, 'fan');
    const range = ok(E.elbil) || M.all(h, 'sensor', (s, id) => /^(km|mi)$/i.test(s.attributes.unit_of_measurement || '') && /range|rekkevidde/i.test(id + ' ' + (s.attributes.friendly_name || '')))[0] || null;
    // Fiks 70.8
    const st = h.states, dc = (id) => (st[id].attributes || {}).device_class, cat = (id) => h.entities && h.entities[id] && h.entities[id].entity_category;
    const locks = M.hjemLockList ? M.hjemLockList(h) : M.all(h, 'lock');
    const doors = M.all(h, 'binary_sensor', (x, id) => ['door', 'window', 'garage_door', 'opening'].includes(dc(id)) && !cat(id));
    const sikring = locks.length + doors.length ? { locks, doors } : null;
    const trygg = M.all(h, 'binary_sensor', (x, id) => ['smoke', 'moisture', 'gas', 'carbon_monoxide', 'heat', 'safety'].includes(dc(id)) && !cat(id));
    const cl = M.all(h, 'climate', (x) => x.attributes.current_temperature != null);
    const klima = ok(E.klima) || cl.find((id) => st[id].state !== 'off') || cl[0] || null;
    const apparat = M.all(h, 'switch', (x, id) => !cat(id) && !(h.entities && h.entities[id] && h.entities[id].hidden));
    const energi = ok(E.energi) || (M.stromEnt ? M.stromEnt(h, null, 'effekt') : null);
    const lader = ok(E.lader) || (M.stromEnt ? M.stromEnt(h, null, 'bil') : null);
    return { lock, alarm, strom, vaer, musikk, media: musikk, vac, lys: lys.length ? lys : null, lystall: lys.length ? lys : null, vent, elbil: range,
      sikring, trygg: trygg.length ? trygg : null, klima, apparat: apparat.length ? apparat : null, energi, lader };
  }
  const devOf = (h, id) => (h.entities && h.entities[id] && h.entities[id].device_id) || null;
  function carInfo(h, id) {
    const dev = devOf(h, id), same = (x) => dev && devOf(h, x) === dev;
    const bat = M.all(h, 'sensor', (s, x) => s.attributes.device_class === 'battery' && same(x))[0];
    const chg = M.all(h, 'binary_sensor', (s, x) => s.attributes.device_class === 'battery_charging' && same(x))[0];
    return { pct: bat ? M.num(h, bat) : null, charging: chg ? h.states[chg].state === 'on' : false };
  }
  function homeRooms(h, c) {
    const A = M.areas(h);
    if (Array.isArray(c.rooms) && c.rooms.length) return c.rooms.filter((id) => h.areas && h.areas[id]);
    const has = A.map((a) => { const au = M.roomAuto(h, a.id); return [a.id, au.thermo ? 0 : au.temp && !au.tempFallback ? 1 : 2]; }).filter((x) => x[1] < 2);
    return has.sort((x, y) => x[1] - y[1]).slice(0, Number(c.rooms_max) || 4).map((x) => x[0]);
  }

  /* ------------------------------------------------------------ værmelding (weather.get_forecasts, ellers attributter) */
  function forecast(card, id) {
    const s = card.hass && card.hass.states[id];
    if (!s) return [];
    if (Array.isArray(s.attributes.forecast) && s.attributes.forecast.length) return s.attributes.forecast;
    const F = FC[id];
    if (!F || Date.now() - F.at > 30 * 60000) {
      FC[id] = { at: Date.now(), list: (F && F.list) || [] };
      if (card.hass.callWS) card.hass.callWS({ type: 'call_service', domain: 'weather', service: 'get_forecasts', service_data: { type: 'hourly' }, target: { entity_id: id }, return_response: true })
        .then((r) => { const R = (r && (r.response || (r.result && r.result.response))) || {}; const L = (R[id] && R[id].forecast) || []; if (L.length) { FC[id] = { at: Date.now(), list: L }; card._schedule(true); } }).catch(() => {});
    }
    return FC[id].list;
  }

  /* ------------------------------------------------------------ fliser */
  const tileAttrs = (k, hash, ent) => `data-act="ft-open" data-k="${k}"${hash ? ` data-hash="${esc(hash)}"` : ''}${ent ? ` data-ent="${esc(ent)}" data-id="${esc(ent)}"` : ''}`;
  const btn = (act, attrs, inner, cls) => `<button class="${cls || 'fb'}" data-act="${act}" ${attrs || ''}>${inner}</button>`;

  function roomTile(card, area) {
    const r = M.romData(card, area, {});
    if (!r) return '';
    const alert = M.romAlert ? M.romAlert(card, r, false, null) : '';
    const sub = alert || (r.hum != null ? `${fmt(r.hum, 0)} % ${T('fukt', 'humidity')}` : '');
    const step = r.thermo ? `<div class="stp rk-kv">${btn('rk-set', `data-id="${esc(r.thermo)}" data-d="1" data-haptic="selection" aria-label="${esc(T('Varmere', 'Warmer'))}"`, M.icon('mdi:chevron-up', 22), 'sb')}<span class="rk-kt">${r.set != null ? fmt(r.set) + '°' : '–'}</span>${btn('rk-set', `data-id="${esc(r.thermo)}" data-d="-1" data-haptic="selection" aria-label="${esc(T('Kaldere', 'Colder'))}"`, M.icon('mdi:chevron-down', 22), 'sb')}</div>` : '';
    return `<div class="t room" ${tileAttrs('room', r.hash, r.ent)}>
      <div class="rt"><b data-noi18n>${esc(r.name)}</b><span class="ri" style="--rc:${r.col}">${M.icon(r.icon, 22)}${alert ? '<i class="bd">!</i>' : ''}</span></div>
      <div class="rb"><div class="rv"><span class="big">${r.temp != null ? fmt(r.temp, 0) : '–'}<small>°</small></span><span class="sub">${esc(sub)}</span></div>${step}</div>
    </div>`;
  }
  function pill(k, id, on, icon, title, sub, hash, col) {
    return `<div class="t pill${on ? ' on' : ''}" style="${on ? `--pc:${col}` : ''}" ${tileAttrs(k, hash, id)}><span class="pi">${M.icon(icon, 22)}</span><span class="tx"><b>${esc(title)}</b><i>${esc(sub)}</i></span></div>`;
  }
  function stromTile(card, id) {
    const h = card.hass, s = h.states[id], k = M.priceScale ? M.priceScale(s) : 1;
    const now = M.priceNow ? M.priceNow(h, id, k) : M.num(h, id), ser = (M.priceSeries ? M.priceSeries(h, id, k) : []).slice(0, 24);
    const vals = ser.filter((v) => v != null), mn = vals.length ? Math.min(...vals) : 0, mx = vals.length ? Math.max(...vals) : 1, hr = new Date().getHours();
    const lvl = (v) => (v == null ? C.ctrl : mx === mn ? C.green : (v - mn) / (mx - mn) < 0.34 ? C.green : (v - mn) / (mx - mn) < 0.67 ? C.orange : C.red);
    const bars = ser.map((v, i) => `<i style="height:${v == null ? 6 : Math.max(8, Math.round(((v - Math.min(0, mn)) / ((mx - Math.min(0, mn)) || 1)) * 100))}%;background:${i === hr ? C.yellow : lvl(v)};opacity:${i === hr ? 1 : 0.6}"></i>`).join('');
    const unit = /kr|nok/i.test(String(s.attributes.unit_of_measurement || '')) && k === 1 ? 'kr/kWh' : 'øre/kWh';
    return `<div class="t" ${tileAttrs('strom', '#strom', id)}><div class="hd">${M.icon('mdi:lightning-bolt', 18)}<b>${esc(T('Strøm', 'Power'))}</b></div>
      <div class="val"><span class="mid">${fmt(now, 1)}</span><small>${unit}</small></div>
      <div class="bars">${bars || '<i style="height:8%"></i>'.repeat(24)}</div><div class="ax"><span>00</span><span>12</span><span>23</span></div></div>`;
  }
  function vaerTile(card, id) {
    const s = card.hass.states[id], L = forecast(card, id).slice(0, 24), temps = L.map((f) => Number(f.temperature)).filter((v) => !isNaN(v));
    const cur = Number(s.attributes.temperature), hi = temps.length ? Math.max(...temps) : null, lo = temps.length ? Math.min(...temps) : null;
    const pts = temps.length > 1 ? temps : [0, 0], a = Math.min(...pts), b = Math.max(...pts), W = 120, H = 40;
    const xy = pts.map((v, i) => [Math.round((i / svgW(pts.length)) * W * 10) / 10, Math.round((b === a ? H / 2 : H - 4 - ((v - a) / (b - a)) * (H - 8)) * 10) / 10]);
    const tm = (i) => { const f = L[i]; if (!f || !f.datetime) return ''; const d = new Date(f.datetime); return String(d.getHours()).padStart(2, '0'); };
    const icon = WXI[s.state] || 'mdi:weather-partly-cloudy';
    return `<div class="t" ${tileAttrs('vaer', '#vaer', id)}><div class="hd">${M.icon(icon, 18)}<b>${esc(T('Vær', 'Weather'))}</b></div>
      <div class="val"><span class="mid">${isNaN(cur) ? '–' : fmt(cur, 0)}°</span><small>${hi != null ? `H ${fmt(hi, 0)}° · L ${fmt(lo, 0)}°` : ''}</small></div>
      <svg class="crv" viewBox="0 -2 ${W} ${H + 4}" preserveAspectRatio="none"><polyline points="${xy.map((p) => p.join(',')).join(' ')}" fill="none" stroke="${C.blue}" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" vector-effect="non-scaling-stroke"/></svg>
      <div class="ax"><span>${esc(T('Nå', 'Now'))}</span><span>${tm(Math.floor((L.length - 1) / 2))}</span><span>${tm(L.length - 1)}</span></div></div>`;
  }
  function musikkTile(card, id) {
    const h = card.hass, s = h.states[id], play = s.state === 'playing', ar = M.areaOf(h, id), an = ar ? M.areaName(h, ar) : '';
    const sub = play ? (s.attributes.media_title ? s.attributes.media_title : T('Spiller', 'Playing') + (an ? ' ' + T('i', 'in') + ' ' + an.toLowerCase() : '')) : s.state === 'paused' ? T('Pause', 'Paused') : T('Ingenting spilles', 'Nothing playing');
    return `<div class="t mus${play ? ' on' : ''}" ${tileAttrs('musikk', '#media', id)}><div class="hr">${M.icon('mdi:music-note-outline', 24)}${an ? `<span class="chip" data-noi18n>${esc(an)}</span>` : ''}</div>
      <div class="pp">${btn('ft-play', `data-id="${esc(id)}" aria-label="${esc(play ? T('Pause', 'Pause') : T('Spill', 'Play'))}"`, M.icon(play ? 'mdi:pause' : 'mdi:play', 28), 'ppb')}</div>
      <div class="ft"><b>${esc(T('Musikk', 'Music'))}</b><i data-noi18n>${esc(sub)}</i></div></div>`;
  }
  function vacTile(card, id) {
    const s = card.hass.states[id], run = /cleaning|returning/.test(s.state), bat = M.isNum(s.attributes.battery_level) ? Number(s.attributes.battery_level) : null;
    const st = { cleaning: T('Støvsuger', 'Cleaning'), returning: T('På vei hjem', 'Returning'), docked: T('Lader', 'Charging'), idle: T('Klar', 'Ready'), paused: T('Pause', 'Paused'), error: T('Feil', 'Error') }[s.state] || s.state;
    const hash = M.hjemVac ? M.hjemVac.hash(id) : '#rolf';
    return `<div class="t vac" ${tileAttrs('vac', hash, id)}><div class="hr"><span class="vi">${M.icon('mdi:target', 22)}</span>${btn('ft-vac', `data-id="${esc(id)}"`, esc(run ? T('Stopp', 'Stop') : T('Start', 'Start')), 'chipb')}</div>
      <div class="robot${run ? ' run' : ''}"><i></i></div>
      <div class="ft"><b data-noi18n>${esc((s.attributes.friendly_name || T('Støvsuger', 'Vacuum')))}</b><i>${esc(st)}${bat != null ? ` · ${fmt(bat, 0)} %` : ''}</i></div></div>`;
  }
  function lysTile(card, ids) {
    const h = card.hass, on = ids.filter((id) => h.states[id].state === 'on').length;
    return `<div class="t lys${on ? ' on' : ''}" ${tileAttrs('lys', '#lys', '')}><div class="hr"><b>${esc(T('Alle lys', 'All lights'))}</b>${btn('ft-lys', `role="switch" aria-checked="${on ? 'true' : 'false'}"`, '<span class="kn"></span>', 'sw' + (on ? ' on' : ''))}</div>
      <svg class="lamp" viewBox="0 0 80 70"><line x1="40" y1="0" x2="40" y2="14" stroke="currentColor" stroke-width="2"/><path d="M24 40 L32 14 H48 L56 40 Z" fill="currentColor"/>${on ? '<ellipse cx="40" cy="48" rx="20" ry="7" fill="rgb(255 255 255 / .55)"/>' : ''}</svg>
      <div class="ft"><i>${on} ${esc(T('av', 'of'))} ${ids.length} ${esc(T('på', 'on'))}</i></div></div>`;
  }
  function elbilTile(card, id) {
    const h = card.hass, km = M.num(h, id), ci = carInfo(h, id), hash = /tesla/i.test(id) ? '#tesla' : '';
    const sub = ci.charging ? `${T('Lader', 'Charging')}${ci.pct != null ? ' ' + fmt(ci.pct, 0) + ' %' : ''}` : ci.pct != null ? fmt(ci.pct, 0) + ' %' : '';
    return `<div class="t" ${tileAttrs('elbil', hash, id)}><div class="hr"><b>${esc(T('Elbil', 'EV'))}</b><span style="color:${ci.charging ? C.green : 'inherit'}">${M.icon('mdi:lightning-bolt-outline', 22)}</span></div>
      <div class="val"><span class="big">${fmt(km, 0)}</span><small>${esc(h.states[id].attributes.unit_of_measurement || 'km')}</small></div>
      <div class="prog"><i style="width:${ci.pct != null ? Math.max(0, Math.min(100, ci.pct)) : 0}%"></i></div><div class="ft"><i>${esc(sub)}</i></div></div>`;
  }
  function ventLevels(s) {
    const P = s.attributes.preset_modes;
    if (Array.isArray(P) && P.length > 1 && P.length <= 4) return P.map((p) => ({ label: p, preset: p, on: s.attributes.preset_mode === p }));
    const pc = Number(s.attributes.percentage), on = s.state === 'on';
    return [1, 2, 3].map((n) => ({ label: String(n), pct: Math.round((n * 100) / 3), on: on && !isNaN(pc) && Math.min(3, Math.max(1, Math.round((pc / 100) * 3))) === n }));
  }
  function ventTile(card, id) {
    const s = card.hass.states[id], L = ventLevels(s), cur = L.findIndex((x) => x.on), pc = Number(s.attributes.percentage);
    const sub = s.state !== 'on' ? T('Av', 'Off') : `${T('Nivå', 'Level')} ${cur >= 0 ? L[cur].label : '–'}${!isNaN(pc) ? ' · ' + fmt(pc, 0) + ' %' : ''}`;
    return `<div class="t wide" ${tileAttrs('vent', '', id)}><span class="vi2">${M.icon('mdi:fan', 24)}</span><span class="tx"><b data-noi18n>${esc(s.attributes.friendly_name || T('Ventilasjon', 'Ventilation'))}</b><i>${esc(sub)}</i></span>
      <div class="lv">${L.map((x, i) => btn('ft-vent', `data-id="${esc(id)}" data-i="${i}" data-haptic="selection"`, `<span data-noi18n>${esc(x.label)}</span>`, 'lb' + (x.on ? ' on' : ''))).join('')}</div></div>`;
  }

  /* ------------------------------------------------------------ statusfliser (Fiks 70.8) */
  const S2V = 'var(--ki-surface-2, var(--gray200, #3a3a3a))';
  // Ring (0–100 %) med innhold i midten. sweep < 360 = måler med åpning nederst.
  const ring = (pct, col, inner, o) => {
    o = o || {}; const sw = o.sweep || 360, r = 42, len = (sw / 360) * 100, p = Math.max(0, Math.min(100, pct || 0)) * len / 100, rot = sw === 360 ? -90 : 90 + (360 - sw) / 2;
    const tr = `transform="rotate(${rot} 50 50)"`, grad = o.grad ? `<defs><linearGradient id="${o.grad.id}" x1="0" y1="1" x2="1" y2="0">${o.grad.stops.map((c, i, a) => `<stop offset="${Math.round((i / (a.length - 1)) * 100)}%" style="stop-color:${c}"/>`).join('')}</linearGradient></defs>` : '';
    return `<div class="rgw"><svg class="rg" viewBox="0 0 100 100" aria-hidden="true">${grad}<circle cx="50" cy="50" r="${r}" fill="none" stroke="${S2V}" stroke-width="${o.w || 8}" pathLength="100" stroke-dasharray="${len} 100" stroke-linecap="round" ${tr}/>`
      + (p > 0 ? `<circle cx="50" cy="50" r="${r}" fill="none" stroke="${o.grad ? `url(#${o.grad.id})` : col}" stroke-width="${o.w || 8}" pathLength="100" stroke-dasharray="${p.toFixed(2)} 100" stroke-linecap="round" ${tr}/>` : '')
      + `</svg><div class="rc">${inner}</div></div>`;
  };
  const head = (icon, label, col) => `<div class="hd">${M.icon(icon, 18, col ? `color:${col}` : '')}<b>${esc(label)}</b></div>`;
  const watt = (h, id) => { const s = id && h.states[id]; if (!s || !M.isNum(s.state)) return null; const u = String(s.attributes.unit_of_measurement || 'W'); return Number(s.state) * (/^kW$/i.test(u) ? 1000 : /^MW$/i.test(u) ? 1e6 : 1); };
  function sikringTile(card, X, hash) {
    const h = card.hass, st = h.states;
    const openL = X.locks.filter((id) => st[id] && st[id].state !== 'locked'), openD = X.doors.filter((id) => st[id] && st[id].state === 'on');
    const tot = X.locks.length + X.doors.length, bad = openL.length + openD.length, pct = tot ? ((tot - bad) / tot) * 100 : 0, col = bad ? C.red : C.green;
    const sub = bad ? [openL.length ? `${openL.length} ${openL.length === 1 ? T('ulåst', 'unlocked') : T('ulåste', 'unlocked')}` : '', openD.length ? `${openD.length} ${T('åpne', 'open')}` : ''].filter(Boolean).join(' · ') : T('Alt er lukket', 'All closed');
    const inner = `<span class="rdot" style="background:${col}">${M.icon(openL.length ? 'mdi:lock-open-variant-outline' : 'mdi:lock-outline', 22)}</span>`;
    return `<div class="t" ${tileAttrs('sikring', hash, '')}>${head('mdi:key-variant', T('Sikkerhet', 'Security'))}${ring(pct, col, inner)}<div class="ft c"><i>${esc(sub)}</i></div></div>`;
  }
  function tryggTile(card, ids, hash) {
    const h = card.hass, on = ids.filter((id) => h.states[id] && h.states[id].state === 'on'), col = on.length ? C.red : C.green;
    const inner = on.length ? `<span class="rn" style="color:${col}">${on.length}</span><span class="rs">!</span>` : `<span class="rn ok">OK</span><span class="rs">${M.icon('mdi:check', 16)}</span>`;
    const sub = on.length ? (on.length === 1 ? M.name(h, on[0]) : `${on.length} ${T('varsler', 'alerts')}`) : `${ids.length} ${T('sensorer', 'sensors')}`;
    return `<div class="t" ${tileAttrs('trygg', hash, '')}>${head('mdi:shield-outline', T('Trygghet', 'Safety'))}${ring(100, col, inner, { w: 6 })}<div class="ft c"><i data-noi18n>${esc(sub)}</i></div></div>`;
  }
  function klimaTile(card, id, hash) {
    const s = card.hass.states[id], a = s.attributes, cur = Number(a.current_temperature), tgt = Number(a.temperature);
    const lo = Number(a.min_temp) || 7, hi = Number(a.max_temp) || 35, lv = isNaN(tgt) ? 0 : Math.max(1, Math.min(5, Math.round(((tgt - lo) / ((hi - lo) || 1)) * 5 + 0.5)));
    const off = s.state === 'off', col = off ? C.text3 : s.state === 'cool' ? C.blue : C.red;
    const bars = [1, 2, 3, 4, 5].map((n) => `<i style="background:${n <= lv && !off ? col : S2V};opacity:${n <= lv ? 0.4 + n * 0.12 : 1}"></i>`).join('');
    const stp = (d, ic, lab) => btn('ft-klima', `data-id="${esc(id)}" data-d="${d}" data-haptic="selection" aria-label="${esc(lab)}"`, M.icon(ic, 18), 'kb');
    return `<div class="t" ${tileAttrs('klima', hash, id)}>${head('mdi:thermometer', T('Klima', 'Climate'))}
      <div class="kv" style="color:${col}"><span class="big">${isNaN(cur) ? '–' : fmt(cur, 0)}<small>°</small></span></div>
      <div class="kst">${stp(-1, 'mdi:minus', T('Kaldere', 'Colder'))}<span class="kbars">${bars}</span>${stp(1, 'mdi:plus', T('Varmere', 'Warmer'))}</div>
      <div class="ft c"><i>${off ? esc(T('Av', 'Off')) : `${esc(T('Satt til', 'Set to'))} ${isNaN(tgt) ? '–' : fmt(tgt) + '°'}`}</i></div></div>`;
  }
  function countTile(card, k, ids, icon, label, hash, col) {
    const h = card.hass, on = ids.filter((id) => h.states[id] && h.states[id].state === 'on').length;
    return `<div class="t" ${tileAttrs(k, hash, '')}>${head(icon, label)}
      <div class="cnt"><span class="big" style="color:${on ? col : C.text3}">${on}</span><span class="of">/${ids.length}</span></div>
      <div class="cr">${btn(k === 'lystall' ? 'ft-lys' : 'ft-app', `role="switch" aria-checked="${on ? 'true' : 'false'}" aria-label="${esc(on ? T('Slå av alle', 'Turn all off') : T('Slå på alle', 'Turn all on'))}"${k === 'apparat' && !on ? ' disabled' : ''}`, '<span class="kn"></span>', 'sw2' + (on ? ' on' : ''))}</div></div>`;
  }
  function mediaTile(card, id) {
    const s = card.hass.states[id], play = s.state === 'playing', a = s.attributes;
    const sub = a.media_title ? a.media_title + (a.media_artist ? ' · ' + a.media_artist : '') : (a.friendly_name || '');
    return `<div class="t" ${tileAttrs('media', '#media', id)}>${head('mdi:music-note-outline', T('Media', 'Media'))}
      <div class="pp">${btn('ft-play', `data-id="${esc(id)}" aria-label="${esc(play ? T('Pause', 'Pause') : T('Spill', 'Play'))}"`, M.icon(play ? 'mdi:pause' : 'mdi:play', 26), 'ppd')}</div>
      <div class="eq${play ? ' on' : ''}">${[0.5, 0.8, 1, 0.65, 0.85, 0.4].map((v, i) => `<i style="height:${Math.round(v * 100)}%;animation-delay:${-(i * 0.17).toFixed(2)}s"></i>`).join('')}</div>
      <div class="ft c"><i data-noi18n>${esc(sub)}</i></div></div>`;
  }
  function energiTile(card, id, max) {
    const w = watt(card.hass, id), mx = Number(max) || 10000, big = w != null && Math.abs(w) >= 1000;
    const inner = `<span class="rn">${w == null ? '–' : big ? fmt(w / 1000, 1) : fmt(w, 0)}</span><span class="rs">${big ? 'kW' : 'W'}</span>`;
    return `<div class="t" ${tileAttrs('energi', '#strom', id)}>${head('mdi:lightning-bolt-outline', T('Energi', 'Energy'), C.orange)}${ring(w == null ? 0 : (w / mx) * 100, C.orange, inner, { w: 7 })}<div class="ft c"><i>${esc(T('Nå', 'Now'))} · ${esc(T('maks', 'max'))} ${fmt(mx / 1000, 0)} kW</i></div></div>`;
  }
  function laderTile(card, id, max) {
    const h = card.hass, w = watt(h, id), mx = (Number(max) || 11) * 1000, dev = devOf(h, id);
    const kwhId = dev ? M.all(h, 'sensor', (s, x) => s.attributes.device_class === 'energy' && devOf(h, x) === dev)[0] : null, kwh = kwhId ? M.num(h, kwhId) : null;
    const inner = `<span class="rn">${w == null ? '–' : fmt(w / 1000, 1)}</span><span class="rs">kW</span>`;
    return `<div class="t" ${tileAttrs('lader', '#strom', id)}>${head('mdi:ev-station', T('Elbillader', 'EV charger'))}${ring(w == null ? 0 : (w / mx) * 100, C.purple, inner, { sweep: 270, w: 9, grad: { id: 'lgd-' + M.slug(id), stops: [C.yellow, C.pink, C.purple] } })}<div class="ft c"><i>${kwh != null ? fmt(kwh, 1) + ' kWh' : w ? esc(T('Lader', 'Charging')) : esc(T('Lader ikke', 'Not charging'))}</i></div></div>`;
  }

  class Fliser extends M.Card {
    static get cardName() { return 'Hjem · fliser'; }
    static get editorTitle() { return 'Tilpass fliser'; }
    static getStubConfig() { return { card_id: M.uid() }; }
    static get schema() {
      return [
        { type: 'info', label: 'Fliser-visningen på Hjem. Flisene fylles ut automatisk; en flis uten entitet vises ikke.' },
        { type: 'order', name: 'tiles', hiddenName: 'hidden', label: 'Fliser (rekkefølge · skjul)', options: KEYS.map((k) => [k, NAMES[k]]) },
        { type: 'section', id: 'ent', label: 'Entiteter', icon: 'mdi:link-variant', fields: [
          { type: 'entity', name: 'ent.lock', label: 'Dørlås', domain: 'lock' },
          { type: 'entity', name: 'ent.alarm', label: 'Alarm', domain: 'alarm_control_panel' },
          { type: 'entity', name: 'ent.strom', label: 'Strømpris', domain: 'sensor' },
          { type: 'entity', name: 'ent.vaer', label: 'Vær', domain: 'weather' },
          { type: 'entity', name: 'ent.musikk', label: 'Musikk', domain: 'media_player' },
          { type: 'entity', name: 'ent.vac', label: 'Støvsuger', domain: 'vacuum' },
          { type: 'entity', name: 'ent.elbil', label: 'Elbil · rekkevidde', domain: 'sensor' },
          { type: 'entity', name: 'ent.vent', label: 'Ventilasjon', domain: 'fan' },
          { type: 'entity', name: 'ent.klima', label: 'Klima', domain: 'climate' },
          { type: 'entity', name: 'ent.energi', label: 'Energi · effekt', domain: 'sensor' },
          { type: 'entity', name: 'ent.lader', label: 'Elbillader · effekt', domain: 'sensor' },
          { type: 'number', name: 'energy_max', label: 'Energi · full ring (W)', min: 1000, max: 50000, step: 500, default: 10000 },
          { type: 'number', name: 'charger_max', label: 'Elbillader · full måler (kW)', min: 1, max: 350, default: 11 },
        ] },
        { type: 'section', id: 'rom', label: 'Rom på Hjem-fanen', icon: 'mdi:door', fields: [
          { type: 'number', name: 'rooms_max', label: 'Antall rom (automatisk)', min: 0, max: 12, default: 4, help: 'Rom med termostat først, deretter rom med temperatursensor' },
        ] },
      ];
    }
    get cardSize() { return 12; }
    _tabs(h) {
      const items = [{ key: 'hjem', label: T('Hjem', 'Home') }, ...M.floors(h).map((f) => ({ key: f.floor_id, label: M.floorShort ? M.floorShort(f.name) : f.name }))];
      const ord = Array.isArray(this.config.tab_order) ? this.config.tab_order : [];
      return [...ord.map((k) => items.find((x) => x.key === k)).filter(Boolean), ...items.filter((x) => !ord.includes(x.key))];
    }
    // Fiks 70.64: fanen huskes ikke mellom oppstarter – åpner på Hjem, også når appen har ligget i bakgrunnen (≥ 30 s)
    _cur(tabs) { const t = this.ui.tab; return tabs.some((x) => x.key === t) ? t : (tabs.find((x) => x.key === 'hjem') || tabs[0]).key; }
    connectedCallback() {
      super.connectedCallback();
      if (!this._onVis) {
        this._onVis = (e) => {
          if (document.visibilityState === 'hidden') { this._hidAt = Date.now(); return; }
          const away = e.type === 'pageshow' ? (e.persisted ? 1e9 : 0) : this._hidAt ? Date.now() - this._hidAt : 0;
          this._hidAt = 0;
          if (away >= 30000 && this.ui.tab != null) this.setUI({ tab: null });
        };
        document.addEventListener('visibilitychange', this._onVis);
        window.addEventListener('pageshow', this._onVis);
      }
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      if (this._onVis) { document.removeEventListener('visibilitychange', this._onVis); window.removeEventListener('pageshow', this._onVis); this._onVis = null; }
    }
    render() {
      const h = this.hass;
      if (!h) return '';
      const c = this.config, tabs = this._tabs(h), cur = this._cur(tabs);
      const bar = tabs.length > 1 && M.tabBar ? M.tabBar.html(tabs.map((t) => ({ key: t.key, label: t.label })), cur, { variant: 'gear', gear: false }) : '';
      let grid = '';
      if (cur !== 'hjem') {
        const rooms = M.areas(h).filter((a) => a.floor === cur);
        grid = rooms.length ? rooms.map((a) => roomTile(this, a.id)).join('') : `<div class="empty wide">${esc(T('Ingen rom i denne etasjen', 'No rooms on this floor'))}</div>`;
      } else {
        const A = auto(h, c), hid = Array.isArray(c.hidden) ? c.hidden : DEF_HIDDEN, ord = Array.isArray(c.tiles) ? c.tiles.filter((k) => KEYS.includes(k)) : [];
        const keys = [...ord, ...KEYS.filter((k) => !ord.includes(k))].filter((k) => !hid.includes(k));
        const out = [];
        keys.forEach((k) => {
          if (k === 'rooms') { homeRooms(h, c).forEach((a) => out.push(roomTile(this, a))); return; }
          const id = A[k];
          if (!id) return;
          if (k === 'lock') { const s = h.states[id], L = s.state === 'locked'; out.push(pill('lock', id, L, L ? 'mdi:lock-outline' : 'mdi:lock-open-variant-outline', L ? T('Låst', 'Locked') : s.state === 'unlocked' ? T('Ulåst', 'Unlocked') : s.state, M.hjemLockName ? M.hjemLockName(h, id) : (s.attributes.friendly_name || ''), (c.hash || {}).lock || '#dorlas', C.green)); }
          else if (k === 'alarm') { const s = h.states[id], on = /^armed/.test(s.state) || s.state === 'triggered'; out.push(pill('alarm', id, on, on ? 'mdi:shield-lock' : 'mdi:shield-outline', on ? T('På', 'On') : s.state === 'disarmed' ? T('Av', 'Off') : s.state, T('Alarm', 'Alarm'), (c.hash || {}).alarm || '#sikkerhet', C.red)); }
          else if (k === 'strom') out.push(stromTile(this, id));
          else if (k === 'vaer') out.push(vaerTile(this, id));
          else if (k === 'musikk') out.push(musikkTile(this, id));
          else if (k === 'vac') out.push(vacTile(this, id));
          else if (k === 'lys') out.push(lysTile(this, id));
          else if (k === 'elbil') out.push(elbilTile(this, id));
          else if (k === 'vent') out.push(ventTile(this, id));
          else if (k === 'sikring') out.push(sikringTile(this, id, (c.hash || {}).sikring || '#sikkerhet'));
          else if (k === 'trygg') out.push(tryggTile(this, id, (c.hash || {}).trygg || '#sikkerhet'));
          else if (k === 'klima') out.push(klimaTile(this, id, (c.hash || {}).klima || '#klima'));
          else if (k === 'apparat') out.push(countTile(this, 'apparat', id, 'mdi:power-plug-outline', T('Apparater', 'Appliances'), (c.hash || {}).apparat || '', C.blue));
          else if (k === 'lystall') out.push(countTile(this, 'lystall', id, 'mdi:lightbulb-outline', T('Lys', 'Lights'), (c.hash || {}).lystall || '#lys', C.blue));
          else if (k === 'media') out.push(mediaTile(this, id));
          else if (k === 'energi') out.push(energiTile(this, id, c.energy_max));
          else if (k === 'lader') out.push(laderTile(this, id, c.charger_max));
        });
        grid = out.join('') || `<div class="empty wide">${esc(T('Fant ingenting å vise her ennå', 'Found nothing to show here yet'))}</div>`;
      }
      return `<div class="w">${bar}<div class="g">${grid}</div></div>`;
    }
    afterRender() {
      if (M.tabBar) M.tabBar.bind(this, this.shadowRoot.querySelector('.mtb'), {
        active: () => this._cur(this._tabs(this.hass)),
        order: () => this._tabs(this.hass).map((t) => t.key),
        onSelect: (k) => this.setUI({ tab: k }),
        save: (full, keys) => M.mshPatchConfig(this, { tab_order: keys }),
      });
      this.shadowRoot.querySelectorAll('.stp,.lv,.pp,.sw,.chipb,.kst,.cr').forEach((el) => {
        if (el.__ft) return; el.__ft = true;
        const st = (e) => e.stopPropagation();
        el.addEventListener('pointerdown', st); el.addEventListener('touchstart', st, { passive: true });
      });
    }
    onAction(name, el, ev) {
      const d = el.dataset, h = this.hass;
      if (name === 'tab') return this.setUI({ tab: d.v });
      if (name === 'rk-set') return M.romkortAction(this, name, el, ev);
      if (name !== 'ft-open' && ev) { ev.stopPropagation(); ev.preventDefault(); }
      if (name === 'ft-open') { if (d.hash) return M.openPopup(d.hash); if (d.id) return M.moreInfo(this, d.id); return undefined; }
      if (name === 'ft-play') return M.call(h, 'media_player', 'media_play_pause', { entity_id: d.id }).catch(() => {});
      if (name === 'ft-vac') { const s = h.states[d.id]; const run = s && /cleaning|returning/.test(s.state); return M.call(h, 'vacuum', run ? 'return_to_base' : 'start', { entity_id: d.id }).catch(() => {}); }
      if (name === 'ft-lys') {
        const A = auto(h, this.config), ids = A.lys || [], on = ids.filter((id) => h.states[id].state === 'on');
        return M.call(h, 'light', on.length ? 'turn_off' : 'turn_on', { entity_id: on.length ? on : ids }).catch(() => {});
      }
      if (name === 'ft-klima') {
        const s = h.states[d.id]; if (!s) return undefined;
        const a = s.attributes, cur = Number(a.temperature); if (isNaN(cur)) return undefined;
        const v = Math.max(Number(a.min_temp) || 5, Math.min(Number(a.max_temp) || 35, cur + Number(d.d) * (Number(a.target_temp_step) || 0.5)));
        return M.call(h, 'climate', 'set_temperature', { entity_id: d.id, temperature: v }).catch(() => {});
      }
      if (name === 'ft-app') { // slår bare AV apparater som er på (aldri alle på)
        const ids = (auto(h, this.config).apparat || []).filter((id) => h.states[id].state === 'on');
        return ids.length ? M.call(h, 'switch', 'turn_off', { entity_id: ids }).catch(() => {}) : undefined;
      }
      if (name === 'ft-vent') {
        const s = h.states[d.id]; if (!s) return undefined;
        const x = ventLevels(s)[Number(d.i)]; if (!x) return undefined;
        if (x.on) return M.call(h, 'fan', 'turn_off', { entity_id: d.id }).catch(() => {});
        if (x.preset) return M.call(h, 'fan', 'set_preset_mode', { entity_id: d.id, preset_mode: x.preset }).catch(() => {});
        return M.call(h, 'fan', 'set_percentage', { entity_id: d.id, percentage: x.pct }).catch(() => {});
      }
      return super.onAction(name, el, ev);
    }
    get styles() {
      const S1 = 'var(--ki-surface, var(--gray100, #2f2f2f))', S2 = 'var(--ki-surface-2, var(--gray200, #3a3a3a))', TX = C.text, T2 = 'var(--ki-text-2, #afafaf)', T3 = C.text3, ON = 'var(--ki-on-accent, #2a1720)';
      return `${M.tabBar ? M.tabBar.CSS : ''}
        :host{display:block;width:100%}
        .w{display:flex;flex-direction:column;gap:16px}
        .g{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
        .t{position:relative;min-width:0;min-height:168px;box-sizing:border-box;padding:16px;border-radius:var(--orbit-radius,28px);background:${S1};color:${TX};box-shadow:var(--ki-card-sh, ${C.edge});display:flex;flex-direction:column;gap:6px;overflow:hidden;cursor:pointer;-webkit-tap-highlight-color:transparent;transition:transform .2s var(--ki-spring-snappy, ease)}
        .t:active{transform:scale(.97)}
        .wide{grid-column:1/-1}
        .empty.wide{min-height:auto}
        button{font:inherit;border:0;cursor:pointer;color:inherit;-webkit-tap-highlight-color:transparent}
        ha-icon{display:flex}
        b{font-size:15px;font-weight:600}
        i{font-style:normal}
        .tx{display:flex;flex-direction:column;min-width:0}.tx b,.tx i{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}.tx i{font-size:12px;color:${T2}}
        .pill{min-height:64px;flex-direction:row;align-items:center;gap:12px;padding:8px 16px 8px 8px;border-radius:32px}
        .pi{width:48px;height:48px;border-radius:24px;flex:none;display:flex;align-items:center;justify-content:center;background:${S2};color:${C.red}}
        .pill.on{background:var(--pc);color:${ON}}.pill.on .tx i{color:${ON};opacity:.75}.pill.on .pi{background:rgb(0 0 0 / .12);color:${ON}}
        .rt{display:flex;justify-content:space-between;align-items:flex-start;gap:8px}.rt b{padding-top:6px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
        .ri{position:relative;width:48px;height:48px;border-radius:24px;flex:none;display:flex;align-items:center;justify-content:center;background:var(--rc);color:${ON}}
        .bd{position:absolute;top:-4px;right:-4px;width:18px;height:18px;border-radius:9px;background:${C.red};color:${ON};font-size:12px;font-weight:700;display:flex;align-items:center;justify-content:center}
        .rb{flex:1;display:flex;align-items:flex-end;justify-content:space-between;gap:6px}
        .rv{display:flex;flex-direction:column;min-width:0}
        .big{font-size:44px;font-weight:300;line-height:1;letter-spacing:-.02em}.big small{font-size:24px}
        .sub{font-size:12px;color:${T2};margin-top:4px}
        .stp{flex:none;width:40px;border-radius:20px;background:var(--ki-step-bg, ${S2});box-shadow:var(--ki-step-sh, none);display:flex;flex-direction:column;align-items:center;padding:2px 0}
        .stp .sb{width:40px;height:34px;background:none;display:flex;align-items:center;justify-content:center;touch-action:manipulation}
        .rk-kt{font-size:13px;font-weight:600;padding:2px 0}
        .hd{display:flex;align-items:center;gap:8px}.hd ha-icon{color:${C.yellow}}
        .val{display:flex;align-items:baseline;gap:6px;margin-top:6px}.val small{font-size:12px;color:${T2}}
        .mid{font-size:30px;font-weight:400;letter-spacing:-.02em}
        .bars{flex:1;min-height:40px;display:flex;align-items:flex-end;gap:2px}.bars i{flex:1;border-radius:2px}
        .ax{display:flex;justify-content:space-between;font-size:10px;color:${T3}}
        .crv{width:100%;height:44px;flex:1;margin-top:6px}
        .hr{display:flex;justify-content:space-between;align-items:center;gap:8px}
        .chip{height:24px;padding:0 10px;border-radius:12px;background:rgb(0 0 0 / .14);font-size:12px;font-weight:600;display:flex;align-items:center}
        .mus.on{background:${C.pink};color:${ON}}.mus.on .ft i{color:${ON};opacity:.75}
        .pp{flex:1;display:flex;align-items:center;justify-content:center}
        .ppb{width:64px;height:64px;border-radius:32px;background:${S2};display:flex;align-items:center;justify-content:center}.mus.on .ppb{background:rgb(40 24 34);color:#fafafa} /* ki-hex-ok: mørk knapp på rosa */
        .ft{display:flex;flex-direction:column}.ft i{font-size:12px;color:${T2}}
        .vi{width:44px;height:44px;border-radius:22px;background:${C.green};color:${ON};display:flex;align-items:center;justify-content:center}
        .chipb{height:36px;padding:0 16px;border-radius:18px;background:${S2};font-size:14px;font-weight:600}
        .robot{flex:1;display:flex;align-items:center;justify-content:center;min-height:70px}
        .robot i{width:78px;height:78px;border-radius:50%;background:radial-gradient(circle, ${S2} 0 14px, ${S1} 15px 26px, ${S2} 27px 100%);box-shadow:0 0 0 3px ${S2}}
        .robot.run i{animation:rb 6s linear infinite}@keyframes rb{to{transform:rotate(360deg)}}
        .lys.on{background:${C.yellow};color:${ON}}.lys.on .ft i{color:${ON};opacity:.75}
        .lamp{flex:1;width:100%;max-height:84px;color:${T3}}.lys.on .lamp{color:rgb(40 34 20)} /* ki-hex-ok: lampeskjerm */
        .sw{width:44px;height:26px;border-radius:13px;background:var(--ki-ctrl, var(--gray400, #545454));position:relative;flex:none;padding:0}
        .sw .kn{position:absolute;top:3px;left:3px;width:20px;height:20px;border-radius:10px;background:var(--ki-knob, #fff);transition:transform .2s}
        .sw.on{background:rgb(40 34 20)}.sw.on .kn{transform:translateX(18px)} /* ki-hex-ok */
        .prog{height:8px;border-radius:4px;background:${S2};overflow:hidden;margin-top:auto}.prog i{display:block;height:100%;background:${C.green};border-radius:4px}
        .t.wide{min-height:76px;flex-direction:row;align-items:center;gap:12px;padding:10px 10px 10px 12px;border-radius:38px}
        .vi2{width:52px;height:52px;border-radius:26px;background:${S2};display:flex;align-items:center;justify-content:center;flex:none;color:${C.blue}}
        .t.wide .tx{flex:1}
        .lv{display:flex;gap:4px;padding:4px;border-radius:28px;background:${S2};flex:none}
        .lb{min-width:44px;height:44px;padding:0 8px;border-radius:22px;background:none;font-size:15px;font-weight:600;touch-action:manipulation}
        .lb.on{background:${C.blue};color:${ON}}
        /* Fiks 70.8 · statusfliser */
        .rgw{position:relative;flex:1;display:flex;align-items:center;justify-content:center;min-height:96px}
        .rg{width:100%;max-width:112px;height:auto;aspect-ratio:1;display:block}
        .rc{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;line-height:1}
        .rn{font-size:30px;font-weight:400;letter-spacing:-.02em}.rn.ok{color:${C.green}}
        .rs{font-size:12px;color:${T2};margin-top:2px;display:flex}
        .rdot{width:44px;height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;color:${ON}}
        .ft.c{align-items:center;text-align:center}.ft.c i{white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%}
        .kv{flex:1;display:flex;align-items:center;justify-content:center}
        .kst{display:flex;align-items:center;justify-content:space-between;gap:6px}
        .kb{width:34px;height:34px;border-radius:17px;background:${S2};display:flex;align-items:center;justify-content:center;flex:none;touch-action:manipulation}
        .kbars{display:flex;gap:4px;align-items:center}.kbars i{width:5px;height:18px;border-radius:3px}
        .cnt{flex:1;display:flex;align-items:baseline;justify-content:center;gap:4px;padding-top:8px}.cnt .of{font-size:20px;color:${T2}}
        .cr{display:flex;justify-content:flex-end}
        .sw2{width:52px;height:30px;border-radius:15px;background:var(--ki-ctrl, var(--gray400, #545454));position:relative;flex:none;padding:0;touch-action:manipulation}
        .sw2 .kn{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:12px;background:var(--ki-knob, #fff);transition:transform .2s var(--ki-spring-snappy, ease)}
        .sw2.on{background:${C.blue}}.sw2.on .kn{transform:translateX(22px)}
        .sw2:disabled{opacity:.5;cursor:default}
        .ppd{width:56px;height:56px;border-radius:28px;background:var(--ki-pill-bg, #1c1c1c);color:var(--ki-pill-fg, #fafafa);display:flex;align-items:center;justify-content:center}
        .eq{height:26px;display:flex;align-items:flex-end;justify-content:center;gap:4px}.eq i{width:5px;border-radius:3px;background:${C.blue};transform-origin:bottom;transform:scaleY(.35)}
        .eq.on i{animation:eq 1s ease-in-out infinite alternate}@keyframes eq{from{transform:scaleY(.3)}to{transform:scaleY(1)}}
        @media (prefers-reduced-motion:reduce){.eq.on i{animation:none;transform:none}}
      `;
    }
  }
  M.define('msh-hjem-fliser-card', Fliser, 'MSH Hjem · fliser', 'Alternativ Hjem-visning med fliser: lås, alarm, rom, strøm, vær, musikk, støvsuger, lys, elbil og ventilasjon.');
})();
