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
    const level = media && (a.supported_features & 4) && Number.isFinite(a.volume_level) ? pct(a.volume_level)
      : light && (a.brightness != null || a.supported_color_modes?.some((m) => !['onoff', 'unknown'].includes(m))) ? pct((a.brightness || 0) / 255) : null;
    const glyph = media ? 'mdi:speaker' : light ? 'mdi:lightbulb-outline' : fan ? 'mdi:fan' : 'mdi:thermometer';
    const state = media && a.media_title ? a.media_title : M.fmtState(h, s.entity_id);
    const description = light || fan ? (active ? T('På', 'On') : T('Av', 'Off')) : state;
    return `<article class="card tile ${active ? 'active' : ''}" data-key="${id}">
      <button class="device" data-act="info" data-id="${id}"><i>${icon(glyph, 20)}</i><span>${name(s)}<small data-noi18n>${esc(description)}</small></span></button>
      <div class="controls">${level != null ? `<input type="range" min="0" max="100" value="${level}" data-input="${d}" data-id="${id}" aria-label="${media ? T('Volum', 'Volume') : T('Lysstyrke', 'Brightness')} · ${title(s)}" style="--pct:${level}%">` : ''}
      ${toggle ? button('toggle', s, media ? active ? 'mdi:pause' : 'mdi:play' : 'mdi:power', media ? T('Spill/pause', 'Play/pause') : T('Av/på', 'Toggle')) : button('info', s, 'mdi:chevron-right', T('Detaljer', 'Details'))}</div>
    </article>`;
  }

  class Orbit extends M.Card {
    render() {
      const h = this.hass;
      const rooms = M.tpsRoomsModel(h).filter((r) => r.on);
      const devices = M.all(h, ['light', 'climate', 'media_player', 'fan']).filter((id) => !M.unavailable(this.s(id)));
      const byRoom = new Map(rooms.map((r) => [r.id, []]));
      for (const id of devices) byRoom.get(M.areaOf(h, id))?.push(id);
      const available = rooms.filter((r) => byRoom.get(r.id).length);
      const room = available.find((r) => r.id === this.ui.area) || available.find((r) => r.fav) || available[0];
      const ids = room ? byRoom.get(room.id) : [];
      const scenes = M.all(h, 'scene').filter((id) => {
        const area = M.areaOf(h, id);
        return (!area || area === room?.id) && this.s(id).state !== 'unavailable';
      });
      const weather = this.s('weather.home');
      const temp = weather?.attributes?.temperature;
      const therm = ids.find((id) => domain(id) === 'climate' && Number.isFinite(this.s(id).attributes.temperature));
      const others = ids.filter((id) => id !== therm);
      const shown = this.ui.all ? others : others.slice(0, 4);
      if (!room && !scenes.length) return '';
      return `<div class="overview">
        ${scenes.length ? `<section class="card strip"><h3>${T('Scener', 'Scenes')}</h3><div class="scenes">${scenes.map((id, i) => {
          const s = this.s(id), glyph = s.attributes.icon || 'mdi:palette';
          return `<button class="press" data-key="${esc(id)}" data-act="scene" data-id="${esc(id)}" title="${title(s)}" style="--hue:${palette[i % palette.length]}"><i>${icon(glyph, 20)}</i>${name(s)}</button>`;
        }).join('')}</div></section>` : ''}
        ${room ? `<div class="heading"><label>${esc(room.name)}${icon('mdi:chevron-down', 18)}
          <select data-input="room" aria-label="${T('Velg rom', 'Select room')}">${available.map((r) => `<option value="${esc(r.id)}" ${r === room ? 'selected' : ''}>${esc(r.name)}</option>`).join('')}</select></label>
          ${Number.isFinite(temp) ? `<button class="weather" data-act="weather">${icon('mdi:weather-partly-cloudy', 17)}${T('Ute', 'Outside')} ${number(temp)}°</button>` : ''}</div>
          <div class="tiles">${therm ? dial(this.s(therm), h) : ''}${shown.map((id) => tile(this.s(id), h)).join('')}</div>
          ${others.length > 4 ? `<button class="more" data-act="more">${this.ui.all ? T('Vis færre','Show less') : T('Vis alle enheter','Show all devices') + ' (' + ids.length + ')'}</button>` : ''}` : ''}
      </div>`;
    }
    onAction(action, el, e) {
      e.stopPropagation();
      if (action === 'more') return this.setUI({ all: !this.ui.all });
      if (action === 'weather') return M.openPopup('#vaer');
      const id = el.dataset.id, s = this.s(id);
      if (!s) return;
      if (action === 'info') return M.moreInfo(this, id);
      if (action === 'scene' || action === 'toggle') return M.toggle(this.hass, id).catch(() => {});
      if (action !== 'up' && action !== 'down') return;
      const [min, max, step] = limits(s.attributes);
      const temperature = Math.min(max, Math.max(min, +(s.attributes.temperature + (action === 'up' ? step : -step)).toFixed(2)));
      M.call(this.hass, 'climate', 'set_temperature', { entity_id: id, temperature }).catch(() => {});
    }
    onInput(key, el, e, kind) {
      e.stopPropagation();
      if (key === 'room') { if (kind === 'change') this.setUI({ area: el.value, all: false }); return; }
      const n = Number(el.value), entity_id = el.dataset.id;
      el.style.setProperty('--pct', n + '%');
      if (kind !== 'change') return;
      M.haptic('selection');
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
  `;
  customElements.define('ki-orbit', Orbit);
})();
