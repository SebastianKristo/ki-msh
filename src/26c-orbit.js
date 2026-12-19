/* Orbit – romkontroller på Hjem. Bruker eksisterende enheter, tjenestekall og mer-info. */
(function () {
  const M = window.MSH, { esc, icon } = M;
  const T = (no, en) => window.kiT ? window.kiT(no, en) : no;
  const palette = ['#fa4339', '#3d5afe', '#6c29ed', '#00be66', '#fc8b00']; // ki-hex-ok: scenefarger
  const domain = (id) => id.split('.')[0];
  const title = (s) => esc(s.attributes.friendly_name || s.entity_id);
  const number = (v) => Number(v.toFixed(2)).toLocaleString(window.kiLang?.() === 'en' ? 'en-GB' : 'nb-NO');
  const limits = (a) => [a.min_temp ?? 5, a.max_temp ?? 35, a.target_temp_step || .5];
  const pct = (n) => Math.round(Math.min(1, Math.max(0, n)) * 100);
  const name = (s) => `<b data-noi18n>${title(s)}</b>`;
  const button = (action, s, glyph, label, disabled = false) =>
    `<button class="round press" data-act="${action}" data-id="${esc(s.entity_id)}" aria-label="${esc(label)} · ${title(s)}" ${disabled ? 'disabled' : ''}>${icon(glyph, 19)}</button>`;

  function dial(s, h) {
    const a = s.attributes, [min, max] = limits(a), temp = a.temperature;
    const value = pct((temp - min) / (max - min));
    const unit = h.config?.unit_system?.temperature || '°C';
    const current = Number.isFinite(a.current_temperature) ? T('Nå ', 'Now ') + number(a.current_temperature) + ' ' + unit : T('Temperatur', 'Temperature');
    return `<section class="dial card" data-key="${esc(s.entity_id)}">
      <button class="device" data-act="info" data-id="${esc(s.entity_id)}"><i>${icon('mdi:thermostat', 21)}</i><span>${name(s)}<small>${esc(current)}</small></span>${icon('mdi:chevron-right', 19)}</button>
      <div class="ring">
        <svg viewBox="0 0 220 204" aria-hidden="true"><path d="M37 180 A101 101 0 1 1 183 180" pathLength="100"/>
          <path class="arc" d="M37 180 A101 101 0 1 1 183 180" pathLength="100" stroke-dasharray="${value} 100"/></svg>
        <div class="scale"><small>${T('Måltemperatur', 'Target')}</small><strong>${number(temp)}°</strong>
          <div>${button('down', s, 'mdi:minus', T('Kaldere', 'Cooler'), temp <= min)}${button('up', s, 'mdi:plus', T('Varmere', 'Warmer'), temp >= max)}</div></div>
        <footer><span>${number(min)}°</span><span>${number(max)}°</span></footer>
      </div></section>`;
  }

  function tile(s, h) {
    const d = domain(s.entity_id), a = s.attributes, id = esc(s.entity_id);
    const media = d === 'media_player', light = d === 'light', fan = d === 'fan';
    const active = media ? s.state === 'playing' : s.state === 'on';
    const toggle = light || fan || (media && (a.supported_features & (active ? 1 : 16384)));
    const level = fan && Number.isFinite(a.percentage) && (a.supported_features & 1) ? a.percentage : media && (a.supported_features & 4) && Number.isFinite(a.volume_level) ? pct(a.volume_level)
      : light && (a.brightness != null || a.supported_color_modes?.some((m) => !['onoff', 'unknown'].includes(m))) ? pct((a.brightness || 0) / 255) : null;
    const glyph = glyphFor(s.entity_id);
    const state = media && a.media_title ? a.media_title : M.fmtState(h, s.entity_id);
    const description = light || fan || d === 'switch' ? (active ? T('På', 'On') : T('Av', 'Off'))
      : d === 'climate' && Number.isFinite(a.temperature) ? number(a.temperature) + '°' : s.state === 'off' ? T('Av','Off') : state;
    return `<article class="card tile ${active ? 'active' : ''}" data-key="${id}">
      <button class="device" data-act="info" data-id="${id}"><i>${icon(glyph, 20)}</i><span>${name(s)}<small data-noi18n>${esc(description)}</small></span></button>
      <div class="controls">${level != null ? `<input type="range" min="0" max="100" value="${level}" data-input="${d}" data-id="${id}" aria-label="${fan ? T('Hastighet','Speed') : media ? T('Volum', 'Volume') : T('Lysstyrke', 'Brightness')} · ${title(s)}" style="--pct:${level}%">` : ''}
      ${toggle ? button('toggle', s, media ? active ? 'mdi:pause' : 'mdi:play' : 'mdi:power', media ? T('Spill/pause', 'Play/pause') : T('Av/på', 'Toggle')) : button('info', s, 'mdi:chevron-right', T('Detaljer', 'Details'))}</div>
    </article>`;
  }

  function glyphFor(id) {
    return { light: 'mdi:lightbulb-outline', fan: 'mdi:fan', media_player: 'mdi:speaker', climate: 'mdi:thermostat', switch: 'mdi:power-socket-eu' }[domain(id)] || 'mdi:devices';
  }
  function detail(s, h) {
    if (!s) return '';
    const id = s.entity_id, d = domain(id), a = s.attributes;
    const art = d === 'media_player' && a.entity_picture;
    const color = d === 'light' && a.supported_color_modes?.some(m => ['hs','xy','rgb','rgbw','rgbww'].includes(m));
    const level = d === 'fan' ? a.percentage : d === 'light' ? (a.brightness == null ? null : pct(a.brightness / 255)) : null;
    const dimmer = d === 'light' && (level != null || a.supported_color_modes?.some(m => !['onoff','unknown'].includes(m)));
    const presets = [4,35,60,145,192,232,272,333];
    const media = d === 'media_player';
    return `<div class="detail" data-key="focus-${esc(id)}">
      <div class="detailhead"><i>${icon(glyphFor(id), 25)}</i><h2>${title(s)}</h2><small>${esc(M.areaName(h, M.areaOf(h,id)) || '')}</small></div>
      ${art ? `<img class="cover" alt="" src="${esc(art)}">` : ''}
      ${d === 'climate' && Number.isFinite(a.temperature) ? dial(s,h) : dimmer ? `<div class="dimmer">
        <input type="range" min="0" max="100" value="${level || 0}" data-input="light" data-id="${esc(id)}" aria-label="${T('Lysstyrke','Brightness')}" style="--pct:${level || 0}%">
        ${button('toggle',s,'mdi:power',T('Av/på','Toggle'))}</div>` : tile(s,h)}
      ${level != null ? `<div class="meter"><strong>${level}%</strong> ${d === 'fan' ? T('Hastighet','Speed') : T('Lysstyrke','Brightness')}</div>` : ''}
      ${color ? `<div class="colors">${presets.map(v => `<button data-act="color" data-id="${esc(id)}" data-hue="${v}" style="--h:hsl(${v} 88% 55%)" aria-label="${T('Fargetone','Hue')} ${v}°"></button>`).join('')}</div>
        <input aria-label="${T('Fargetone','Hue')}" class="hue" type="range" min="0" max="359" value="${a.hs_color?.[0] || 0}" data-input="hue" data-id="${esc(id)}">` : ''}
      ${media && a.media_artist ? `<b>${esc(a.media_artist)}</b>` : ''}
      ${media ? `<div class="transport">${a.supported_features & 16 ? button('previous',s,'mdi:skip-previous',T('Forrige','Previous')) : ''}${a.supported_features & 32 ? button('next',s,'mdi:skip-next',T('Neste','Next')) : ''}</div>` : ''}
      <button class="more" data-act="advanced" data-id="${esc(id)}">${T('Alle innstillinger','All settings')} ${icon('mdi:chevron-right',16)}</button>
    </div>`;
  }

  class Orbit extends M.Card {
    connectedCallback() {
      super.connectedCallback();
      this._tab ||= () => this.update();
      window.addEventListener('ki-orbit-tab', this._tab);
    }
    disconnectedCallback() {
      window.removeEventListener('ki-orbit-tab', this._tab);
      this._sheet?.close();
      super.disconnectedCallback();
    }
    render() {
      const h = this.hass;
      if (this.focusId) return detail(this.s(this.focusId), h);
      if (this._sheet) this._sheet.card.hass = h;
      const rooms = M.tpsRoomsModel(h).filter(r => r.on);
      const devices = M.all(h, ['light', 'climate', 'media_player', 'fan', 'switch']).filter(id => !M.unavailable(this.s(id)));
      const byRoom = new Map(rooms.map(r => [r.id, []]));
      for (const id of devices) byRoom.get(M.areaOf(h, id))?.push(id);
      const hasClimate = r => byRoom.get(r.id).some(id => domain(id) === 'climate');
      const room = rooms.find(r => r.id === this.ui.area) || rooms.find(r => r.fav && hasClimate(r)) ||
        rooms.find(hasClimate) || rooms.find(r => r.fav && byRoom.get(r.id).length) || rooms.find(r => byRoom.get(r.id).length) || rooms[0];
      const catalog = M.orbitTab === 'devices';
      const visible = devices.filter(id => !M.areaOf(h,id) || byRoom.has(M.areaOf(h,id)));
      const filters = [['all',T('Alle','All')], ['light',T('Lys','Lights')], ['climate',T('Klima','Climate')], ['media_player',T('Media','Media')], ['fan',T('Vifter','Fans')], ['switch',T('Brytere','Switches')]]
        .filter(([type]) => type === 'all' || visible.some(id => domain(id) === type));
      const filter = filters.some(([type]) => type === this.ui.filter) ? this.ui.filter : 'all';
      const ids = catalog ? visible.filter(id => filter === 'all' || domain(id) === filter) : room ? byRoom.get(room.id) : [];
      const scenes = M.all(h, 'scene').filter(id => {
        const area = M.areaOf(h, id);
        return (!area || area === room?.id) && this.s(id).state !== 'unavailable';
      });
      const weather = this.s('weather.home') || this.s(M.all(h,'weather')[0] || 'weather.none');
      const temp = weather?.attributes?.temperature;
      const forecast = {cloudy:'Skyet', sunny:'Sol', partlycloudy:'Delvis skyet', rainy:'Regn', snowy:'Snø', fog:'Tåke', 'clear-night':'Klarvær', pouring:'Kraftig regn', windy:'Vind'}[weather?.state];
      const therm = ids.find(id => domain(id) === 'climate' && Number.isFinite(this.s(id).attributes.temperature));
      const others = ids.filter(id => id !== therm);
      const focus = ids.includes(this.ui.focus) ? this.ui.focus : therm || ids[0];
      const hour = new Date().getHours(), hello = hour < 10 ? T('God morgen','Good morning') : hour < 18 ? T('God dag','Good afternoon') : T('God kveld','Good evening');
      const first = (h.user?.name || '').trim().split(/\s+/)[0];
      const home = h.config?.location_name || T('Hjem','Home');
      const lights = visible.filter(id => domain(id) === 'light' && this.s(id).state === 'on').length;
      const header = `<header><button class="location" data-act="overview"><i>${icon('mdi:home-variant',19)}</i><span><b>${esc(home)}</b><small>${rooms.length} ${T('rom','rooms')}</small></span>${icon('mdi:chevron-down',16)}</button>
        <div class="tools">${M.all(h,'camera').length ? `<button class="round" data-act="camera" aria-label="${T('Kamera','Camera')}">${icon('mdi:cctv',21)}</button>` : ''}
        <button class="round" data-act="settings" aria-label="${T('Innstillinger','Settings')}">${icon('mdi:cog-outline',21)}</button></div></header>`;
      return `<div class="workspace"><main class="overview">${header}
        ${catalog ? `<h1>${T('Enheter','Devices')}</h1><div class="filters">${filters.map(([key,label]) => `<button data-act="filter" data-id="${key}" aria-pressed="${filter === key}">${label}</button>`).join('')}</div>` : `
        <div class="welcome"><div><h1>${hello}${first ? ',<br>' + esc(first) : ''}!</h1>
          <small>${lights} ${T('lys er på','lights on')}</small></div>
          ${Number.isFinite(temp) ? `<button class="forecast card" data-act="weather"><span>${icon(weather.attributes.icon || 'mdi:weather-partly-cloudy',19)} ${T('Ute','Outside')}</span><strong>${number(temp)}°</strong><small>${esc(forecast ? T(forecast, M.fmtState(h,weather.entity_id)) : M.fmtState(h,weather.entity_id))}</small></button>` : ''}</div>
        ${scenes.length ? `<section class="card strip"><h3>${T('Scener','Scenes')}</h3><div class="scenes">${scenes.map((id,i) => {
          const s = this.s(id);
          return `<button class="press" data-key="${esc(id)}" data-act="scene" data-id="${esc(id)}" title="${title(s)}" style="--hue:${palette[i % palette.length]}"><i>${icon(s.attributes.icon || 'mdi:palette',20)}</i>${name(s)}</button>`;
        }).join('')}</div></section>` : ''}
        ${room ? `<div class="heading"><label>${esc(room.name)}${icon('mdi:chevron-down',18)}
          <select data-input="room" aria-label="${T('Velg rom','Select room')}">${rooms.map(r => `<option value="${esc(r.id)}" ${r === room ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
          <button class="more" data-act="room" data-id="${esc(room.id)}">${T('Åpne rom','Open room')} ${icon('mdi:arrow-top-right',15)}</button></div>` : ''}`}
        <div class="tiles">${therm ? dial(this.s(therm),h) : ''}${others.map(id => tile(this.s(id),h)).join('')}</div>
        ${!ids.length ? `<button class="more" data-act="overview">${T('Vis oversikt','Show overview')}</button>` : ''}
        </main>
        ${focus ? `<aside>${detail(this.s(focus),h)}</aside><div class="rail">${ids.map(id => `<button class="card ${focus === id ? 'chosen' : ''}" data-act="info" data-id="${esc(id)}"><i>${icon(glyphFor(id),25)}</i>${name(this.s(id))}</button>`).join('')}</div>` : ''}
      </div>`;
    }
    onAction(action, el, e) {
      e.stopPropagation();
      if (action === 'filter') return this.setUI({ filter: el.dataset.id, focus:null });
      if (action === 'overview') return M.orbitGo('overview');
      if (action === 'room') return M.openPopup('#' + el.dataset.id);
      if (action === 'settings') return this.hass.user?.is_admin !== false && M.ha?.open ? M.ha.open() : M.tps.open();
      if (action === 'camera') return M.openPopup('#kamera');
      if (action === 'weather') return M.openPopup('#vaer');
      const id = el.dataset.id, s = this.s(id);
      if (!s) return;
      if (action === 'color') return M.call(this.hass,'light','turn_on',{ entity_id:id, hs_color:[Number(el.dataset.hue), 100] }).catch(() => {});
      if (action === 'previous' || action === 'next') return M.call(this.hass,'media_player','media_' + action + '_track',{ entity_id:id }).catch(() => {});
      if (action === 'advanced' || (action === 'info' && this.focusId)) return M.moreInfo(this,id);
      if (action === 'info') {
        if (this.getBoundingClientRect().width >= 580) return this.setUI({ focus:id });
        const sheet = M.overlay({ html:'<ki-orbit></ki-orbit>', onClose: () => { if (this._sheet === sheet) this._sheet = null; } });
        const card = sheet.body.querySelector('ki-orbit');
        card.focusId = id;
        card.setConfig({ embedded:true, card_id:'ki-orbit-detail' });
        card.hass = this.hass;
        sheet.card = card;
        this._sheet = sheet;
        return;
      }
      if (action === 'scene' || action === 'toggle') return M.toggle(this.hass, id).catch(() => {});
      if (action !== 'up' && action !== 'down') return;
      const [min, max, step] = limits(s.attributes);
      const temperature = Math.min(max, Math.max(min, +(s.attributes.temperature + (action === 'up' ? step : -step)).toFixed(2)));
      M.call(this.hass, 'climate', 'set_temperature', { entity_id: id, temperature }).catch(() => {});
    }
    onInput(key, el, e, kind) {
      e.stopPropagation();
      if (key === 'room') { if (kind === 'change') this.setUI({ area: el.value, focus: null }); return; }
      const n = Number(el.value), entity_id = el.dataset.id;
      el.style.setProperty('--pct', n + '%');
      const meter = el.closest('.detail')?.querySelector('.meter strong');
      if (meter && (key === 'fan' || key === 'light')) meter.textContent = n + '%';
      if (kind !== 'change') return;
      M.haptic('selection');
      if (key === 'hue') M.call(this.hass,'light','turn_on',{entity_id,hs_color:[n,100]}).catch(() => {});
      if (key === 'fan') M.call(this.hass,'fan','set_percentage',{entity_id,percentage:n}).catch(() => {});
      if (key === 'media_player') M.call(this.hass, key, 'volume_set', { entity_id, volume_level: n / 100 }).catch(() => {});
      if (key === 'light') M.call(this.hass, key, n ? 'turn_on' : 'turn_off', n ? { entity_id, brightness_pct: n } : { entity_id }).catch(() => {});
    }
    get styles() { return CSS; }
  }
  const CSS = `
    .overview{display:grid;gap:12px;min-width:0;container-type:inline-size}
    .card{min-width:0;background:var(--ki-surface);border-radius:var(--ki-radius,18px);box-shadow:var(--ki-card-sh);padding:14px}
    .strip{padding:14px 0 12px}.strip h3{margin:0 16px 10px;font-size:15px;font-weight:650}
    .scenes{display:flex;gap:8px;overflow-x:auto;scrollbar-width:none;padding:0 12px}
    .scenes button{display:grid;flex:0 0 64px;min-width:0;justify-items:center;gap:6px}
    i,.round{width:38px;height:38px;flex:none;border-radius:50%;display:grid;place-items:center;background:var(--orbit-tint);color:var(--orbit-ink)}
    .scenes i{background:color-mix(in srgb,var(--hue) 16%,var(--ki-surface));color:var(--hue)}
    .scenes b{font-size:11px;width:64px;text-align:center;font-weight:500}
    .heading,.heading label,.device,.controls,.scale div,.weather,footer{display:flex;align-items:center;gap:8px}
    .heading,.controls,footer{justify-content:space-between}
    .heading{padding:2px 3px 0}.heading label{position:relative;font-size:20px;font-weight:650;overflow-wrap:anywhere;letter-spacing:-.03em}
    select{position:absolute;inset:0;width:100%;opacity:0;cursor:pointer}.heading label:focus-within{outline:2px solid var(--ki-accent)}
    .weather,.more{font-size:12px;font-weight:550;padding:9px 13px;border-radius:22px;background:var(--ki-surface);white-space:nowrap;box-shadow:var(--ki-card-sh)}
    .weather ha-icon{color:var(--orange)}.more{justify-self:center}
    .tiles{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:var(--ki-gap,10px)}
    .tile{display:flex;flex-direction:column;gap:10px;justify-content:space-between;padding:12px}
    .device{width:100%;text-align:left}.device span{min-width:0;flex:1}
    .device i{width:33px;height:33px}
    small,b{display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    b{font-size:14px;font-weight:600}small{font-size:12px;color:var(--ki-text-mid);margin-top:3px}
    .round{width:40px;height:40px}.round:disabled{opacity:.35}
    .active{color:white;background:var(--ki-accent)}.active small{color:rgb(255 255 255/.87)}
    .active i,.active .round{background:rgb(255 255 255/.17);color:white}
    .controls{justify-content:flex-end;--paint:var(--ki-accent);--track:var(--ki-surface-2)}
    .active .controls{--paint:white;--track:rgb(255 255 255/.25)}
    input[type=range]{appearance:none;-webkit-appearance:none;min-width:0;width:100%;height:34px;border-radius:13px;cursor:pointer;background:linear-gradient(to right,var(--paint) var(--pct),var(--track) var(--pct));touch-action:pan-y}
    input::-webkit-slider-thumb{-webkit-appearance:none;width:5px;height:28px;border-radius:3px;background:var(--paint)}
    .dial{grid-row:span 2;display:flex;flex-direction:column;justify-content:center;gap:8px;padding:12px}
    .ring{position:relative;width:100%;max-width:235px;align-self:center;aspect-ratio:220/204}
    svg{width:100%;display:block;fill:none;stroke:var(--ki-surface-2);stroke-width:7;stroke-linecap:round}.arc{stroke:var(--ki-accent)}
    .scale{position:absolute;inset:9% 0 0;display:grid;place-content:center;text-align:center;gap:5px}
    .scale strong{font-size:clamp(23px,8cqw,38px);font-weight:550;letter-spacing:-.05em;line-height:1.15}
    .scale div{justify-content:center}.scale .round{width:36px;height:36px}
    footer{position:absolute;inset:auto 10% -3px;font-size:11px;color:var(--ki-text-mid)}
    @container (max-width:345px){.dial{grid-column:span 2;flex-direction:row;align-items:center}.ring{max-width:148px}.tile{padding:9px}.device{gap:4px}.device i{width:27px;height:27px}}
    @container (min-width:540px){.tiles{grid-template-columns:repeat(3,minmax(0,1fr))}}
    :host{container-type:inline-size}
    .filters{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;padding-bottom:2px}
    .filters button{padding:10px 16px;border-radius:22px;background:var(--ki-surface);font-size:14px;box-shadow:var(--ki-card-sh)}
    .filters button[aria-pressed=true]{background:var(--ki-text);color:var(--ki-bg)}
    .detail .dimmer{display:grid;place-items:center;gap:12px}
    .detail .dimmer input[type=range]{writing-mode:vertical-lr;direction:rtl;width:96px;height:clamp(150px,27dvh,250px);border-radius:28px;background:linear-gradient(to top,var(--ki-accent) var(--pct),var(--ki-surface) var(--pct));box-shadow:var(--ki-card-sh);touch-action:none}
    .dimmer input::-webkit-slider-thumb{height:5px;width:62px;background:white}
    .workspace{display:grid;grid-template-columns:minmax(0,1fr);align-items:start;gap:18px}
    .overview{gap:16px}
    header,.location,.tools,.transport,.colors,.more{display:flex;align-items:center;gap:8px}
    header,.welcome,.colors{justify-content:space-between}
    .location{background:var(--ki-surface);border-radius:26px;padding:5px 13px 5px 5px;text-align:left;max-width:65%;box-shadow:var(--ki-card-sh)}
    .location span{min-width:0}.location small{margin:0;font-size:10px}.location b{font-size:13px}
    .location i{background:var(--ki-text);color:var(--ki-bg);width:34px;height:34px}
    .tools .round{background:var(--ki-surface);box-shadow:var(--ki-card-sh);color:var(--ki-text);width:43px;height:43px}
    .welcome{display:flex;align-items:center;gap:10px;margin:6px 2px}
    .welcome>div{min-width:0;overflow-wrap:anywhere}
    h1,h2{margin:0;line-height:1.04;font-weight:650;letter-spacing:-.045em;overflow-wrap:anywhere}
    h1{font-size:clamp(26px,8cqw,38px)}.welcome small{margin-top:8px}
    .forecast{display:grid;grid-template-columns:auto auto;align-items:center;gap:5px 12px;text-align:left;max-width:47%;flex:none}
    .forecast span{font-size:12px}.forecast ha-icon{color:var(--orange)}.forecast strong{font-size:20px;letter-spacing:-.04em}
    .forecast small{grid-column:span 2;margin:0}
    .rail,aside{display:none}
    .detail{display:grid;justify-items:center;align-content:center;gap:20px;text-align:center;padding:16px 0 24px;min-width:0;grid-template-columns:minmax(0,1fr)}
    .detailhead i{margin:0 auto 12px;width:50px;height:50px;background:var(--ki-surface);box-shadow:var(--ki-card-sh)}
    .detailhead{max-width:100%}.detailhead small{margin-top:7px}.detail h2{font-size:24px}
    .detail .dial{background:transparent;box-shadow:none;padding:0;width:100%}.detail .dial .device{display:none}
    .detail .ring{max-width:305px}.detail .scale strong{font-size:40px}.detail .scale div{gap:16px}
    .detail .round{width:46px;height:46px}.detail .tile{width:100%;max-width:320px;padding:18px;gap:16px}
    .detail .tile .device{cursor:pointer}.detail .tile .device b{font-size:16px}.detail .tile .device small{font-size:14px}
    .detail .controls{align-items:center}.detail input[type=range]{height:44px}
    .detail .cover{width:65%;max-width:220px;aspect-ratio:1;object-fit:cover;border-radius:20px;box-shadow:0 12px 32px rgb(0 0 0/.16)}
    .colors{width:100%;max-width:300px;gap:0}.colors button{width:12.5%;height:44px;background:radial-gradient(circle,var(--h) 10px,transparent 11px)}
    .detail input.hue{background:linear-gradient(to right,red,yellow,lime,cyan,blue,magenta,red);max-width:300px}
    .hue::-webkit-slider-thumb{background:white!important;box-shadow:0 1px 5px rgb(0 0 0/.25)}
    .meter{font-size:13px;color:var(--ki-text-mid)}.meter strong{color:var(--ki-text);font-size:24px}
    @container (min-width:580px){
      .workspace:has(aside){grid-template-columns:minmax(0,1.1fr) minmax(0,1fr)}
      aside{display:grid;position:sticky;top:16px;background:var(--ki-popup);border-radius:26px;padding:20px;min-height:min(74dvh,670px);max-height:90dvh;overflow:auto}
      .workspace .overview .tiles{grid-template-columns:repeat(2,minmax(0,1fr))}
    }
    @container (min-width:830px){
      .workspace:has(aside){grid-template-columns:minmax(0,1.2fr) minmax(0,1fr) 112px}
      .rail{display:grid;align-content:start;gap:10px;overflow:auto;max-height:90dvh;position:sticky;top:16px;padding:2px}
      .rail button{display:grid;justify-items:center;gap:9px;padding:14px 6px}
      .rail b{max-width:100%;font-size:12px}
      .rail .chosen{box-shadow:inset 0 0 0 2px var(--ki-accent)}
    }
  `;
  customElements.define('ki-orbit', Orbit);
})();
