/* msh-navbar-card · Navbar. Kilde: Hjem v2.dc.html (<nav>, «Mer»-meny, «Tilpass navbar», navbar-badges) + glass-drag.js.
 * Eget kort UTENFOR alle popups (egen seksjon i grid). Navbaren eies av kortinstansen og finnes KUN i dashbordet kortet
 * ligger i: portal-elementet er et barn av selve kortet (slottes inn i kortets shadow DOM), så det følger kortet inn og
 * ut av dashbordet. Har en forelder transform/containment (position: fixed ville blitt relativ til den), legges portalen
 * i document.body i stedet – fortsatt eid av kortet og fjernet straks kortet kobles fra eller brukeren navigerer til et
 * annet dashbord / en annen HA-side (location.pathname sjekkes mot dashbordets url_path). Ingen globale observere.
 * Plasseres mot dashbordflaten – aldri vinduet:
 *   mobil  = bunn (8 px over bunnen / safe area), sentrert i dashbordflaten, bredde min(flate − 28, 392), høyde 68
 *            (liquid glass: 64 – padding 4, kapsel 56 × én fane, radius 32/28, ikon 22, navn 11/600)
 *   bred   = vertikal rail ytterst til venstre i dashbordflaten (til høyre for HA-sidebaren), Fold-oppsettet (MSH.isFold), ingen zoom
 * Knapper åpner Bubble Card-popups via hash. Åpen popup (location.hash = knappens hash) markeres med en prikk under
 * ikonet (standard: #232323); liquid glass: ingen prikk, rosa ikon + mørk glass-kapsel som følger valgt fane.
 * Liquid glass speiles til <html data-ki-glass> (MSH.glassOn) → «Mer»-menyen og alle Tilpass-ark blir glass (MSH.glassSurface).
 * Merker (røde prikker) med vilkår: entitet + operator (Over/Under/Er/Er ikke) + verdi.
 * Config (alt redigeres i «Tilpass navbar» = kortets egen editor = HA GUI-editor):
 *   bar: [id…]  more: [id…]  hidden: [id…]
 *   buttons: { id: { icon, label, tap, custom, action, service, entity } }   (overstyring av innebygde + egne knapper)
 *     tap = «Handling» i HA-format (src/09-tap-picker.js): { action: navigate, navigation_path: '#tesla' } (popup eller
 *     egen hash) · { action: navigate, navigation_path: '/lovelace/x' } (dashbord-sti) · { action: url, url_path } ·
 *     { action: none } (egne knapper). Gammel nøkkel hash: '#x' leses fortsatt når tap mangler. Aktiv-prikk og
 *     toggle-lukk (MSH.closePopup) gjelder alle hasher, også egne. action = tjeneste/enhet for egne knapper (lås, alarm …).
 *     icon velges med felles ikonvelger (MSH.iconPicker, src/09-icon-picker.js).
 *   badges:  { id: [{ entity, op: '>'|'<'|'='|'!=', value, text }] }
 *   show_names, menu_names, shrink, width (kompakt|std|full), style (white|glass), layout (auto|mobil|stor),
 *   reserve_space, toasts, admin_tools
 *   hide_in_popups: ['#vaer'] (standard) – Fiks 57 C: popup-hasher der navbaren og Now Playing (mini-spilleren) glir ut
 *     (data-hidden på portalen, bare translate/opacity 180 ms, aldri display:none) og inn igjen når popupen lukkes.
 *     Flervalg «Skjul navbar og Now Playing i popups» i Tilpass navbar = GUI-editoren (samme element). [] = aldri skjul.
 *   mini: { on, cond: 'playing'|'always'|'entity', entity, state, hide_in_media, hide_in_popups, players: [], tv_vol: 'steps'|'slider' } – flytende
 *     mini-spiller over navbaren (Fiks 17.26), eget lag i portalen; skjules i #media, hold på play/pause = bare skjult til neste
 *     avspilling (sessionStorage, ingen pause – 19.7); TV: − / + i volum-pillen (19.15); players velges i MSH.entityMultiPicker (19.6)
 *   Hold 420 ms på et navbar-ikon og dra = ny rekkefølge i bar (19.9)
 */
(function () {
  const M = window.MSH, esc = M.esc, C = M.C;
  // Enhetens navn i «Gjelder bare denne enheten (…)»: modellen (Pixel 9 Pro), ellers det lagrede enhetsnavnet
  const devNm = () => { try { const d = M.deviceInfo ? M.deviceInfo() : {}; return d.model || d.label || (M.store && M.store.deviceName) || ''; } catch (e) { return ''; } };
  // Ytelse: fast tom config til M.mediaPlayers (mellomlagret per config-objekt – en ny {} per kall ga full ny beregning per spiller)
  const NOCFG = Object.freeze({});
  const PINK = C.accent;

  // Innebygde knapper (id = popup-hash uten #). Ikon/navn fra designets CAT.
  const CAT = { vanning: ['sprinkler', 'Sprinkler'], media: ['music_note', 'Musikk'], klima: ['thermostat', 'Klima'], ruter: ['tram', 'Ruter'], gjoremal: ['checklist', 'Gjøremål'], kart: ['map', 'Kart'], energi: ['bolt', 'Energi'] }; // energi (21.1): i «Mer» til den flyttes // kart (20.22): skjult til den legges til i Tilpass navbar // basseng: fjernet (bassengpopupen er slettet – en gammel «basseng» i bar/more filtreres bort)
  const DEF = { bar: ['vanning', 'media', 'klima', 'ruter'], more: ['gjoremal'] };
  // Fiks 70.2 · standard navbar: Støvsuger · Strøm · Musikk · Tesla · Server · Innstillinger – hver bare når popupen finnes;
  // mangler noen, fylles navbaren opp med de gamle standardknappene (Sprinkler, Klima, Ruter). Maks 6 i navbaren.
  const DEF_BAR = ['rolf', 'strom', 'media', 'tesla', 'server', 'settings', 'vanning', 'klima', 'ruter'];
  M.NAV_DEF_BAR = DEF_BAR; // strategien (04-strategy.js) bruker samme rekkefølge
  Object.assign(CAT, { rolf: ['mdi:robot-vacuum', 'Støvsuger'], strom: ['mdi:power-plug-outline', 'Strøm'], tesla: ['mdi:car-electric', 'Tesla'], server: ['mdi:server', 'Server'], settings: ['mdi:tune-variant', 'Innstillinger'] });
  // Fiks 60.3: Planter · Søvn · 3D-printer i «Mer» – bare når popupen finnes (strategiens rapport, ellers entitetene)
  Object.assign(CAT, { planter: ['potted_plant', 'Planter'], sovn: ['bedtime', 'Søvn'], '3d-printer': ['mdi:printer-3d', '3D-printer'] });
  // Fiks 70.47: Vær og Kalender i «Mer» når popupen finnes – ellers når man dem bare via pillene i oppsummeringen (Kalender bare med hendelser i dag)
  Object.assign(CAT, { vaer: ['mdi:weather-partly-cloudy', 'Vær'], kalender: ['mdi:calendar-month', 'Kalender'] });
  // Fiks 70.36: Sikkerhet og Kamera i «Mer» når popupen finnes (på Homey var de ellers bare nåbare fra Hjem-flisene)
  Object.assign(CAT, { sikkerhet: ['mdi:shield-home', 'Sikkerhet'], kamera: ['mdi:cctv', 'Kamera'] });
  const OPT = new Set(['planter', 'sovn', '3d-printer', 'rolf', 'strom', 'tesla', 'server', 'sikkerhet', 'kamera', 'vaer', 'kalender']);
  // Fiks 70.65 · Homey-appen: Ruter, Kart og Gjøremål finnes ikke der, og Vær og Kalender nås fra oppsummeringen på Hjem –
  // ingen av dem står i navbaren eller «Mer» (heller ikke fra et lagret oppsett)
  const HOMEY_OFF = new Set(['ruter', 'kart', 'gjoremal', 'vaer', 'kalender']);
  const optOk = (id) => {
    if (HOMEY_OFF.has(id) && ((M.lastHass || {}).config || {}).platform === 'homey') return false;
    if (!OPT.has(id)) return true;
    const R = M.popupReport, hash = '#' + id;
    if (R && Array.isArray(R.entries) && R.entries.length) return R.entries.some((e) => e.hash === hash && !e.hidden);
    const h = M.lastHass, f = M.popupNeeds && M.popupNeeds[hash];
    return !!(h && f && f(h));
  };
  // Popups i prosjektet (mål for egne knapper)
  const POPS = [['sikkerhet', 'shield', 'Sikkerhet'], ['kamera', 'videocam', 'Kamera'], ['lys', 'lightbulb', 'Lys'], ['klima', 'thermostat', 'Klima'], ['vaer', 'partly_cloudy_day', 'Vær'], ['gjoremal', 'checklist', 'Gjøremål'], ['vanning', 'sprinkler', 'Vann og sprinkler'], ['media', 'music_note', 'Media'], ['ruter', 'tram', 'Ruter'], ['kart', 'map', 'Kart'], ['energi', 'bolt', 'Energi'], ['planter', 'potted_plant', 'Planter'], ['sovn', 'bedtime', 'Søvn'], ['3d-printer', 'mdi:printer-3d', '3D-printer']];
  const ACTS = [['', 'block', 'Ingen'], ['lock_toggle', 'key', 'Veksle dørlås'], ['lock', 'lock', 'Lås dør'], ['unlock', 'lock_open', 'Lås opp'], ['alarm_toggle', 'shield', 'Veksle alarm'], ['alarm_on', 'shield', 'Armer alarm'], ['alarm_off', 'remove_moderator', 'Slå av alarm'], ['lights_on', 'lightbulb', 'Alle lys på'], ['lights_off', 'light_off', 'Alle lys av'], ['garage_toggle', 'garage', 'Veksle garasjeport'], ['tv_toggle', 'tv', 'Veksle TV'], ['vac_toggle', 'robot_2', 'Pause/start støvsuger'], ['service', 'terminal', 'Egendefinert tjeneste']];
  const ACT_DOM = { lock_toggle: 'lock', lock: 'lock', unlock: 'lock', alarm_toggle: 'alarm_control_panel', alarm_on: 'alarm_control_panel', alarm_off: 'alarm_control_panel', garage_toggle: 'cover', tv_toggle: 'media_player', vac_toggle: 'vacuum' };
  const OPS = [['>', 'Over'], ['<', 'Under'], ['=', 'Er'], ['!=', 'Er ikke']];
  const ICON_SUG = ['star', 'bolt', 'power', 'electrical_services', 'sprinkler', 'water_drop', 'music_note', 'speaker', 'electric_car', 'directions_car', 'view_week', 'dns', 'settings', 'tune', 'home', 'lightbulb', 'thermostat', 'bedtime', 'movie', 'garage', 'door_front', 'wb_sunny', 'favorite'];

  /* ------------------------------------------------------------ felles hjelpere */
  // Dashbord-elementet (samme oppslag som MSH.dashRect). Utenfor HA (test): øverste forelder under <body>.
  M.dashEl = M.dashEl || function (from) {
    const ha = document.querySelector('home-assistant');
    if (ha && ha.shadowRoot) {
      const panel = M.deep(ha.shadowRoot, 'ha-panel-lovelace');
      const root = panel && panel.shadowRoot && panel.shadowRoot.querySelector('hui-root');
      const el = (root && root.shadowRoot && (root.shadowRoot.querySelector('#view') || root.shadowRoot.querySelector('hui-view-container'))) || panel;
      if (el) return el;
    }
    let n = from, top = null;
    for (let i = 0; n && i < 80; i++) {
      if (n === document.body || n === document.documentElement) break;
      if (n.nodeType === 1) top = n;
      n = n.parentNode || n.host;
    }
    return top;
  };
  M.rectOf = M.rectOf || function (el) {
    if (!el) return M.dashRect();
    const r = el.getBoundingClientRect();
    if (!r.width) return M.dashRect();
    const left = Math.max(0, r.left), top = Math.max(0, r.top), right = Math.min(r.right, window.innerWidth);
    return { left, top, width: Math.max(280, right - left), height: window.innerHeight - top, right };
  };

  // Fiks 57 C: rektangelet uten elementets egen translate (skjul-forskyvningen, også midt i overgangen) – plassmålingene
  // (--ki-nav-occ-*, reserve) skal ikke endre seg når navbaren glir ut/inn
  const unT = (el, r) => {
    const t = el && getComputedStyle(el).translate;
    if (!t || t === 'none') return r;
    const px = (x, size) => { const n = parseFloat(x) || 0; return /%$/.test(x) ? (n * size) / 100 : n; }; // «-100%» = egen bredde/høyde
    const v = t.split(' '), dx = px(v[0] || '0', el.offsetWidth), dy = px(v[1] || '0', el.offsetHeight);
    if (!dx && !dy) return r;
    return { left: r.left - dx, right: r.right - dx, top: r.top - dy, bottom: r.bottom - dy, width: r.width, height: r.height, x: r.left - dx, y: r.top - dy };
  };
  // Liquid glass-drag (glass-drag.js, men koblet direkte på elementet – fungerer i shadow DOM).
  // --ki-nav-h (navbarens høyde, 0 = skjult/rail) på dokumentet – popupene legger luft i bunnen etter den
  M.setNavVars = (h) => {
    const st = document.documentElement.style, v = Math.max(0, Number(h) || 0) + 'px';
    if (st.getPropertyValue('--ki-nav-h') !== v) st.setProperty('--ki-nav-h', v);
    if (!h && st.getPropertyValue('--ki-nav-bottom') !== '0px') st.setProperty('--ki-nav-bottom', '0px');
  };
  // Fiks 23.3 · Ledig flate: navbaren måler seg selv og skriver --ki-nav-occ-top/right/bottom/left (px; 0 der navbaren
  // ikke er, ellers størrelse + avstand til kanten + 8 px) på dashbord-containeren (+ :root som reserve), og sender
  // window-event 'ki-nav-rect' med {top,right,bottom,left}. CSS-variabler arves gjennom shadow DOM → kart, person-ark osv.
  // leser dem uten å måle selv. MSH.navOcc() = siste måling. (--ki-nav-bottom/--ki-nav-h beholder sin gamle betydning.)
  const OCC0 = { top: 0, right: 0, bottom: 0, left: 0 };
  let occLast = { ...OCC0 }, occEl = null;
  M.navOcc = () => ({ ...occLast });
  M.setNavOcc = (occ, el) => {
    const o = { ...OCC0, ...(occ || {}) };
    ['top', 'right', 'bottom', 'left'].forEach((k) => { o[k] = Math.max(0, Math.round(Number(o[k]) || 0)); });
    const targets = [document.documentElement];
    if (el && el.style && el !== document.documentElement) targets.push(el);
    if (occEl && occEl !== el && occEl.style) ['top', 'right', 'bottom', 'left'].forEach((k) => occEl.style.removeProperty('--ki-nav-occ-' + k));
    occEl = el || null;
    targets.forEach((t) => ['top', 'right', 'bottom', 'left'].forEach((k) => { const v = o[k] + 'px'; if (t.style.getPropertyValue('--ki-nav-occ-' + k) !== v) t.style.setProperty('--ki-nav-occ-' + k, v); }));
    const same = ['top', 'right', 'bottom', 'left'].every((k) => occLast[k] === o[k]);
    occLast = o;
    if (!same) window.dispatchEvent(new CustomEvent('ki-nav-rect', { detail: { ...o } }));
    return o;
  };
  // Opptatt flate fra navbarens (og evt. mini-spillerens) rektangel r mot dashbordrektangelet D
  M.navOccFrom = (r, D) => {
    if (!r || !r.width || !r.height || !D) return { ...OCC0 };
    const Db = D.top + D.height, Dr = D.left + D.width, o = { ...OCC0 };
    const dl = r.left - D.left, dr = Dr - r.right, dt = r.top - D.top, db = Db - r.bottom;
    if (r.height > r.width) { if (dl <= dr) o.left = r.right - D.left + 8; else o.right = Dr - r.left + 8; }
    else if (db <= dt) o.bottom = Db - r.top + 8;
    else o.top = r.bottom - D.top + 8;
    return o;
  };
  // Liquid glass-dra (Fiks 3 · 7b / 17.19, fasit glass-drag.js) koblet direkte på containeren – virker i shadow DOM og i HA:
  //  · composedPath (ikke closest på document) avgjør hva som er truffet
  //  · glass-sjekk fra config: opt.enabled() (navbaren: config.style === 'glass', editorene: glassarket), aldri localStorage
  //  · touch-action fra start: navbar/meny 'none' (CSS), horisontale segmenter 'pan-y' (opt.touchAction overstyrer);
  //    stopPropagation på pointerdown/touchstart/touchmove/pointermove så Bubble Card ikke scroller/lukker popupen
  //  · hold og dra (8 px langs aksen) → linsen ER den rosa pillen (MSH.glassLens, 00-base.js): den aktive pillen skjules,
  //    linsen følger fingeren 1:1 (ingen overgang på left/top, bare width/height 120 ms), haptic('selection') per ny
  //    knapp. Slipp → linsen settes på knappen, click(), ekte pille vises etter to frames og linsen tones ut (120 ms).
  //  · MSH.animOff() (Fiks 17.18, sjekkes i pointerdown) → ingen linse; slipp aktiverer knappen direkte.
  //  · pointerdown ignoreres mens en drag pågår (to fingre).
  //  · Fiks 20.3 (fasit Hjem v3 glassTabs, modus pending/scroll/drag): flyter raden over (scrollWidth > clientWidth,
  //    eller forelderen er scroll-containeren) → modus «pending» uten capture. > 6 px sideveis → «scroll»: capture og
  //    scrollLeft = start − dx (touch-action: pan-y, så JS eier den vannrette bevegelsen); slipp velger ingenting.
  //    Slipp uten bevegelse = vanlig trykk (click). pointercancel (loddrett scroll) velger aldri. Valgt knapp rulles
  //    inn i synsfeltet etter et trykk (scrollLeft, ikke scrollIntoView). Rader som passer: glass-drag som før.
  // opt: { axis: 'x'|'y', enabled: () => bool, touchAction, tap: false (ingen MSH.glassTap-animasjon ved trykk) }
  M.glassDrag = M.glassDrag || function (c, opt = {}) {
    if (!c || c.__gd) return;
    c.__gd = true;
    let st = null, suppress = false;
    const on = () => !opt.enabled || opt.enabled();
    const axisOf = () => opt.axis || (getComputedStyle(c).flexDirection === 'column' ? 'y' : 'x');
    // touch-action fra start (morph gjenoppretter __mshTA etter en ny render)
    const initTA = () => {
      const ta0 = opt.touchAction || (c.isConnected ? getComputedStyle(c).touchAction : '');
      if (opt.touchAction || !ta0 || ta0 === 'auto') { c.__mshTA = opt.touchAction || (axisOf() === 'x' ? 'pan-y' : 'none'); c.style.touchAction = c.__mshTA; }
    };
    // Ytelse (oppstart): beregnet stil leses etter layout (MSH.afterLayout) – med container-spørringer på siden tvang
    // getComputedStyle her full layout midt i tegningen. Fast touchAction trenger ingen måling.
    if (opt.touchAction || !c.isConnected || !M.afterLayout) initTA(); else M.afterLayout(c, initTA, 'gd-ta');
    const pathIn = (e) => { const p = e.composedPath ? e.composedPath() : [e.target], i = p.indexOf(c); return i < 0 ? [] : p.slice(0, i); };
    const itemsOf = () => Array.from(c.querySelectorAll('button')).filter((b) => b.getClientRects().length && !b.closest('[data-gd-skip]'));
    const activeOf = () => (M.glassActive ? M.glassActive(c, itemsOf()) : null);
    const pick = (items, x, y) => { let best = null, bd = 1e9; items.forEach((b) => { const r = b.getBoundingClientRect(), cx = Math.max(r.left, Math.min(r.right, x)), cy = Math.max(r.top, Math.min(r.bottom, y)), d = Math.hypot(x - cx, y - cy); if (d < bd) { bd = d; best = b; } }); return best; };
    const place = (x, y, snap) => {
      const hit = pick(st.items, x, y);
      if (!hit) return;
      if (hit !== st.hit) { st.hit = hit; if (!snap) M.haptic('selection'); }
      if (!st.lens) return;
      const r = hit.getBoundingClientRect(), cr = c.getBoundingClientRect(), w = r.width, h = r.height;
      let L = st.ax === 'x' && !snap ? x - w / 2 : r.left, T = st.ax === 'y' && !snap ? y - h / 2 : r.top;
      L = Math.max(cr.left + 2, Math.min(cr.right - w - 2, L)); T = Math.max(cr.top + 2, Math.min(cr.bottom - h - 2, T));
      st.lens.place(L, T, w, h);
    };
    // scroll-containeren (raden selv, eller forelderen når raden ligger i en overflow-x-boks) – null når alt passer
    const scroller = () => { if (axisOf() !== 'x') return null; for (const n of [c, c.parentElement]) { if (n && n.scrollWidth > n.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return n; } return null; };
    const showActive = () => {
      const sc = scroller(), a = sc && activeOf();
      if (!a) return;
      const r = a.getBoundingClientRect(), sr = sc.getBoundingClientRect(), m = 24;
      if (r.left < sr.left + m) sc.scrollLeft += r.left - sr.left - m; else if (r.right > sr.right - m) sc.scrollLeft += r.right - sr.right + m;
    };
    if (!c.style.overscrollBehaviorX) c.style.overscrollBehaviorX = 'contain';
    const stop = (e) => e.stopPropagation();
    c.addEventListener('touchstart', stop, { passive: true });
    c.addEventListener('touchmove', (e) => { e.stopPropagation(); if (st && st.on && e.cancelable) e.preventDefault(); }, { passive: false });
    c.addEventListener('pointerdown', (e) => {
      e.stopPropagation();
      if (e.button || !on()) return;
      if (st && st.on) return; // to fingre: ignorer mens en drag pågår
      if (pathIn(e).some((n) => n.matches && n.matches('input,select,textarea,[data-gd-skip]'))) return;
      const sc = scroller();
      st = { sx: e.clientX, sy: e.clientY, ax: axisOf(), on: false, id: e.pointerId, off: !!(M.animOff && M.animOff()), mode: sc ? 'pending' : 'drag', sc, sl0: sc ? sc.scrollLeft : 0 };
    });
    c.addEventListener('pointermove', (e) => {
      if (!st || e.pointerId !== st.id) return;
      if (!on()) { if (st.lens && M.glassKill) M.glassKill(c, st.lens); st = null; return; } // f.eks. fane-omorganisering tok over
      const dx = e.clientX - st.sx, dy = e.clientY - st.sy;
      if (st.mode !== 'drag') { // Fiks 20.3: raden flyter over → scroll, aldri linse
        if (st.mode === 'pending') {
          if (Math.abs(dy) > 6 && Math.abs(dy) > Math.abs(dx)) { st = null; return; } // loddrett: siden scroller
          if (Math.abs(dx) <= 6) return;
          st.mode = 'scroll'; st.on = true; st.sc.style.scrollSnapType = 'none';
          try { c.setPointerCapture(e.pointerId); } catch (x) { /* */ }
        }
        e.stopPropagation(); e.preventDefault();
        st.sc.scrollLeft = st.sl0 - dx;
        return;
      }
      if (!st.on) {
        const along = st.ax === 'x' ? Math.abs(dx) : Math.abs(dy), across = st.ax === 'x' ? Math.abs(dy) : Math.abs(dx);
        if (across > 12 && across > along) { st = null; return; }
        if (along < 8) return;
        st.on = true; st.items = itemsOf(); st.hit = pick(st.items, st.sx, st.sy);
        if (!st.off && M.glassLens) {
          const act = activeOf(), s0 = st.items.includes(act) ? act : null;
          st.lens = M.glassLens(c, { from: s0, active: activeOf });
          if (s0) { const r = s0.getBoundingClientRect(); st.lens.place(r.left, r.top, r.width, r.height); st.lens.hide(s0); }
          if (M.lensFollow) st.lens.fw = M.lensFollow(st.lens.l, c); // sporet flytter seg under draget (Fiks 16.10)
        }
        try { c.setPointerCapture(e.pointerId); } catch (x) { /* */ }
      }
      e.stopPropagation();
      e.preventDefault();
      place(e.clientX, e.clientY);
    });
    const end = (e) => {
      if (!st || (e.pointerId != null && e.pointerId !== st.id)) return;
      const s0 = st; st = null;
      if (!s0.on) { if (s0.mode === 'pending' && e.type === 'pointerup') requestAnimationFrame(() => requestAnimationFrame(showActive)); return; }
      e.stopPropagation();
      try { c.releasePointerCapture(s0.id); } catch (x) { /* */ }
      if (s0.mode === 'scroll') { // slipp etter scroll: ingen fanebytte, ingen trykk-animasjon
        s0.sc.style.scrollSnapType = '';
        suppress = true; setTimeout(() => { suppress = false; }, 350);
        if (M.glassDragEnd) M.glassDragEnd();
        return;
      }
      const ok = s0.hit && e.type === 'pointerup', L = s0.lens;
      if (ok && L) { const r = s0.hit.getBoundingClientRect(); L.place(r.left, r.top, r.width, r.height); } // snap til knappen
      suppress = true; setTimeout(() => { suppress = false; }, 350);
      if (M.glassDragEnd) M.glassDragEnd(); // ingen trykk-animasjon (glassTap) etter et glass-dra
      if (ok) { M.haptic('light'); s0.hit.click(); } // knappens egen haptic faller innenfor 40 ms → én haptic
      // Fiks 24.2: fanen kan bli bredere etter byttet (ikon → ikon + navn) – mål den nye aktive fanen i neste rAF, la
      // linsen vokse dit (width .12s) og vis så ekte pille under (finish legger linsen på samme mål) → linsen tones ut
      if (L && ok) requestAnimationFrame(() => { const a = activeOf(); if (a && !L.dead && !L.fin) { const r = a.getBoundingClientRect(); L.place(r.left, r.top, r.width, r.height); } L.timers.push(setTimeout(() => L.finish(), 130)); });
      else if (L) L.finish(); // ekte pille under (to frames) → linsen tones ut
    };
    c.addEventListener('pointerup', end);
    c.addEventListener('pointercancel', end);
    c.addEventListener('lostpointercapture', (e) => { if (e.target === c && st && st.on && e.pointerId === st.id) end(e); }); // bare vår egen capture (knappens implisitte touch-capture bobler også hit)
    c.addEventListener('click', (e) => { if (suppress && e.isTrusted) { e.stopPropagation(); e.preventDefault(); suppress = false; } }, true);
    // Trykk-animasjon (Fiks 4 · 3) i samme rad, med samme glass-sjekk. opt.tap === false = av (navbar/meny).
    if (opt.tap !== false && M.glassTap) M.glassTap(c, { enabled: on, axis: opt.axis });
  };

  // Normalisert navbar-config (samme i kortet og editoren).
  function norm(c) {
    c = c || {};
    const B = c.buttons || {};
    const ok = (id) => (!!CAT[id] && optOk(id)) || !!(B[id] && B[id].custom);
    const bar = Array.isArray(c.bar) ? c.bar.filter(ok) : DEF_BAR.filter(ok).slice(0, 6);
    const more = (Array.isArray(c.more) ? c.more : DEF.more).filter((id) => ok(id) && !bar.includes(id));
    Object.keys(CAT).filter(ok).concat(Object.keys(B).filter((id) => B[id] && B[id].custom)).forEach((id) => { if (!bar.includes(id) && !more.includes(id)) more.push(id); });
    const hidden = new Set(Array.isArray(c.hidden) ? c.hidden : []);
    if (!(Array.isArray(c.bar) && c.bar.includes('kart')) && !(Array.isArray(c.more) && c.more.includes('kart'))) hidden.add('kart'); // 20.22: ny knapp, av til den slås på
    return { B, bar, more, hidden, badges: c.badges || {} };
  }
  // 70.22: Homey-appen har Iconify-ikoner (si: = Simple Icons) – Tesla-knappen får Tesla-logoen som standard
  const homeyIcons = () => { const h = M.lastHass; if (h && h.config && h.config.platform === 'homey' && CAT.tesla && CAT.tesla[0] === 'mdi:car-electric') CAT.tesla = ['si:tesla', CAT.tesla[1]]; };
  M.navCat = () => { homeyIcons(); return CAT; }; M.navNorm = norm; // Fiks 61.2: «Tilpass alt» → Navbar
  const catOf = (N, id) => { const b = N.B[id] || {}, d = id === 'tesla' && window.customIcons && window.customIcons.phu ? ['phu:tesla-icon', 'Tesla'] : CAT[id] || ['star', id]; return [b.icon || d[0], b.label || d[1]]; };
  // Trykk-handling (Fiks 15.6): buttons.<id>.tap i HA-format ({ action: navigate, navigation_path: '#tesla' | '/sti' },
  // { action: url, url_path }, { action: none }). Uten tap: gammel nøkkel buttons.<id>.hash, ellers innebygd '#<id>'.
  // Fiks 30.1: innebygd mål = standard-hashen; gamle alias-hasher (f.eks. #nibe) peker dit (M.canonHash)
  const canon = (h) => (M.canonHash ? M.canonHash(h) : h);
  const defHash = (id) => canon('#' + id);
  const legacyHash = (N, id) => { const b = N.B[id] || {}; let h = b.hash != null && b.hash !== '' ? b.hash : b.custom ? '' : defHash(id); h = String(h || '').trim(); return h && h[0] !== '#' ? '#' + h : h; };
  // Fiks 30.3: HA-standard nøkler buttons.<id>.tap_action / hold_action (gamle tap / hash leses fortsatt)
  const tapOf = (N, id) => { const b = N.B[id] || {}, t = M.tap && M.tap.norm(b.tap_action || b.tap); if (t) return t; const h = legacyHash(N, id); return h ? { action: 'navigate', navigation_path: h } : null; };
  const holdOf = (N, id) => { const b = N.B[id] || {}, t = M.tap && M.tap.norm(b.hold_action); return t && t.action !== 'none' ? t : null; };
  const hashOf = (N, id) => { const t = tapOf(N, id), p = t && t.action === 'navigate' ? String(t.navigation_path || '') : ''; return p[0] === '#' ? canon(p) : ''; };
  const ruleHit = (x, st) => {
    if (!x || !x.entity || !st) return false;
    const s = String(st.state), op = x.op || '=';
    if (op === '>' || op === '<') {
      const v = parseFloat(s), t = parseFloat(String(x.value ?? '').replace(',', '.'));
      if (isNaN(v) || isNaN(t)) return false;
      return op === '>' ? v > t : v < t;
    }
    const vals = String(x.value ?? '').split(/[,|]/).map((v) => v.trim().toLowerCase()).filter(Boolean);
    const n = parseFloat(s), m = vals.some((v) => v === s.toLowerCase() || (!isNaN(n) && !isNaN(parseFloat(v.replace(',', '.'))) && n === parseFloat(v.replace(',', '.'))));
    return op === '!=' ? !m : m;
  };

  /* ------------------------------------------------------------ mini-spiller (Fiks 17.26) */
  // Config: mini: { on, cond: 'playing'|'always'|'entity', entity, state, hide_in_media, hide_in_popups, players: [] } (standard: på, Noe spiller)
  const miniCfg = (c) => ({ on: true, cond: 'playing', entity: '', state: 'on', hide_in_media: true, players: [], ...((c && c.mini) || {}) });
  const MINI_KEY = 'ki:mini:hidden'; // «Skjult til neste avspilling» – sessionStorage (overlever reload i samme økt)
  const mStore = {
    get() { try { return JSON.parse(sessionStorage.getItem(MINI_KEY) || 'null'); } catch (e) { return null; } },
    set(v) { try { if (v) sessionStorage.setItem(MINI_KEY, JSON.stringify(v)); else sessionStorage.removeItem(MINI_KEY); } catch (e) { /* */ } },
  };
  // Fiks 50 A · sveip høyre fjerner BARE den viste spilleren: lagres per entity_id ({ id: { st, cid } }) i sessionStorage.
  // Den kommer tilbake når den spiller noe nytt (ny media_content_id) eller går fra idle/off (ikke pause) til playing.
  const MINI_GONE = 'ki:mini:gone';
  const mGone = {
    get() { try { const v = JSON.parse(sessionStorage.getItem(MINI_GONE) || 'null'); return v && typeof v === 'object' ? v : null; } catch (e) { return null; } },
    set(v) { try { if (v && Object.keys(v).length) sessionStorage.setItem(MINI_GONE, JSON.stringify(v)); else sessionStorage.removeItem(MINI_GONE); } catch (e) { /* */ } },
  };
  const mCid = (s) => { const a = (s && s.attributes) || {}; return a.media_content_id != null && a.media_content_id !== '' ? String(a.media_content_id) : a.media_title ? 't:' + a.media_title + '|' + (a.media_artist || '') : ''; };
  const mSig = (s) => { const a = (s && s.attributes) || {}; return (a.media_content_id || '') + '|' + (a.media_title || ''); };
  const mVolIcon = (a) => (a.is_volume_muted || a.volume_level === 0 ? 'mdi:volume-off' : a.volume_level == null || a.volume_level >= 0.67 ? 'mdi:volume-high' : a.volume_level >= 0.34 ? 'mdi:volume-medium' : 'mdi:volume-low');
  // Fiks 22.8: spoleposisjon (media_position + tid siden media_position_updated_at mens den spiller) og tidsformat
  const mPos = (s) => {
    const a = (s && s.attributes) || {}, dur = Number(a.media_duration), p0 = Number(a.media_position);
    if (a.media_position == null || !isFinite(p0)) return { dur: dur > 0 ? dur : 0, pos: null };
    const u = Date.parse(a.media_position_updated_at || ''), dt = s.state === 'playing' && isFinite(u) ? Math.max(0, (Date.now() - u) / 1000) : 0;
    return { dur: dur > 0 ? dur : 0, pos: dur > 0 ? Math.min(dur, p0 + dt) : p0 + dt };
  };
  // Fiks 60.5: kan spilleren spoles? Radio/direktekanal (media_content_type radio/channel) eller uten varighet → nei
  // (utvidet mini-spiller uten tidslinje, lavere kort)
  const mCanSeek = (s) => { const a = (s && s.attributes) || {}, t = String(a.media_content_type || '').toLowerCase(); return t !== 'radio' && t !== 'channel' && Number(a.media_duration) > 0; };
  const mFmt = (t) => { t = Math.max(0, Math.round(t)); const h = Math.floor(t / 3600), m = Math.floor((t % 3600) / 60), x = String(t % 60).padStart(2, '0'); return h ? `${h}:${String(m).padStart(2, '0')}:${x}` : `${m}:${x}`; };
  const mPic = (h, u) => { if (!u) return ''; u = String(u); if (u[0] === '/' && u[1] !== '/' && h && typeof h.hassUrl === 'function') { try { return h.hassUrl(u) || u; } catch (e) { return u; } } return u; };
  // Fiks 20.16 · «Skjul når en popup er åpen»: nav_profiles.mini_hide_popups (bruker × enhet, 19.13) vinner over mini.hide_in_popups
  const mHidePopOn = (m) => { const v = M.navProfile ? M.navProfile().mini_hide_popups : null; return v != null ? !!v : !(m && m.hide_in_popups === false); }; // 70.22: standard skjult i popuper
  // Er en Bubble Card-popup åpen? Hashen matcher en pop-up i dashbordet (bubble-card config.hash), eller Bubble har
  // .is-popup-opened / bubble-card-popup-open. Ingen pop-uper funnet ennå → enhver hash regnes som popup.
  // Resultatet huskes per hash (trær gås bare gjennom ved hash-bytte, ikke ved hver hass-oppdatering).
  let mPopC = null;
  // Fiks 68: mini-spilleren vises aldri i rom-popups (Bubble-popup med hashen der første kort er msh-rom-card).
  // mini.hide_in_rooms: false slår det av. Svaret mellomlagres per hash.
  let mRoomC = null;
  const mRoomOpen = () => {
    const hh = location.hash;
    if (!hh || hh.length < 2) return false;
    if (mRoomC && mRoomC.h === hh) return mRoomC.v;
    let v = false;
    const walk = (r, d) => {
      if (v || d > 14 || !r || !r.querySelectorAll) return;
      r.querySelectorAll('*').forEach((e) => {
        if (v) return;
        if (e.localName === 'bubble-card') {
          const c = e.config || e._config;
          if (c && c.card_type === 'pop-up' && String(c.hash) === hh) { v = !!(c.cards && c.cards[0] && c.cards[0].type === 'custom:msh-rom-card'); if (!v) return; }
        }
        if (e.shadowRoot) walk(e.shadowRoot, d + 1);
      });
    };
    walk(document, 0);
    mRoomC = { h: hh, v };
    return v;
  };
  const mPopOpen = () => {
    const hh = location.hash;
    if (!hh || hh.length < 2) return false;
    if (mPopC && mPopC.h === hh && (mPopC.v || Date.now() - mPopC.t < 400)) return mPopC.v;
    const hashes = new Set();
    let opened = false;
    const walk = (r, d) => {
      if (opened || d > 14 || !r || !r.querySelectorAll) return;
      r.querySelectorAll('*').forEach((e) => {
        if (opened) return;
        if (e.localName === 'bubble-card') { const c = e.config || e._config; if (c && c.card_type === 'pop-up' && c.hash) hashes.add(String(c.hash)); }
        if (e.classList && (e.classList.contains('bubble-card-popup-open') || (e.classList.contains('bubble-pop-up') && e.classList.contains('is-popup-opened')))) opened = true;
        else if (e.shadowRoot) walk(e.shadowRoot, d + 1);
      });
    };
    walk(document, 0);
    const v = opened || document.documentElement.classList.contains('bubble-card-popup-open') || document.body.classList.contains('bubble-card-popup-open') || hashes.has(hh) || !hashes.size;
    mPopC = { h: hh, v, t: Date.now() };
    return v;
  };
  const mStateOk = (x, s) => !!s && String(x || 'on').split(/[,|]/).map((v) => v.trim().toLowerCase()).filter(Boolean).includes(String(s.state).toLowerCase());
  const MINI_CSS = `
    .mini{position:fixed;z-index:23;height:64px;border-radius:40px;overflow:hidden;isolation:isolate;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;font-family:${M.FONT};transform-origin:bottom center;opacity:1;transition:opacity .25s ease,transform .25s cubic-bezier(.2,.8,.3,1),height .3s cubic-bezier(.2,.8,.3,1),border-radius .3s ease}
    /* Fiks 22.8: utvidet (sveip opp på play/pause) – 172 px, bunnen står fast; omslag/tekst + ⌄ · spole-slider · ⏮ −10 ⏯ +10 ⏭ */
    .mini.exp{height:172px;border-radius:32px}
    .mini.exp.nsk{height:124px} /* 60.5: radio / uten varighet – ingen tidslinje */
    .mrow.mx{flex-direction:column;align-items:stretch;justify-content:flex-start;gap:8px;padding:10px 12px 12px}
    .mxt{display:flex;align-items:center;gap:8px;height:48px;flex:none;min-width:0}
    .mseek{position:relative;height:40px;flex:none;border-radius:20px;overflow:hidden;display:flex;align-items:center;justify-content:space-between;padding:0 14px;font-size:13px;font-weight:600;font-variant-numeric:tabular-nums;background:rgb(0 0 0/0.08);touch-action:none;-webkit-touch-callout:none}
    .mini.glass .mseek{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.12*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .mseek.dis{opacity:.5}
    .mseek .mskf{position:absolute;left:0;top:0;bottom:0;background:${C.pink};border-radius:20px 0 0 20px;pointer-events:none}
    .mseek span{position:relative;z-index:1;pointer-events:none}
    .mxb{display:flex;align-items:center;justify-content:space-between;height:46px;flex:none;padding:0 2px}
    .mxb .mvb:disabled{opacity:.35}
    .mini.white{background:var(--ki-surface, var(--gray1000,#e1e1e1));color:var(--ki-text, var(--gray000,#232323));box-shadow:0 10px 30px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.35*var(--ki-ka-k,1))))}
    .mini.glass{background:${'linear-gradient(180deg,rgb(255 255 255/0.14),rgb(255 255 255/0.02) 45%,rgb(255 255 255/0.06))'},var(--ki-glass, rgba(40,40,44,0.5));color:var(--ki-glass-fg, #fafafa);backdrop-filter:blur(22px) saturate(190%) brightness(1.1);-webkit-backdrop-filter:blur(22px) saturate(190%) brightness(1.1);box-shadow:inset 0 0 0 0.5px rgb(255 255 255/0.18),inset 0 1px 0 rgb(255 255 255/0.25),0 18px 40px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.45*var(--ki-ka-k,1))))}
    .mini.off{opacity:0;pointer-events:none;--mo:24px}
    .msw{display:flex;height:100%;overflow-x:auto;overflow-y:hidden;scroll-snap-type:x mandatory;scrollbar-width:none;overscroll-behavior-x:contain;touch-action:none} /* Fiks 50 A: alltid none – alle gester i JS */
    .msw::-webkit-scrollbar{display:none}
    .mrow{flex:none;width:100%;height:100%;scroll-snap-align:start;display:flex;align-items:center;gap:8px;padding:8px 9px 8px 8px;min-width:0}
    .mhit{flex:1;min-width:0;height:48px;display:flex;align-items:center;gap:10px;text-align:left;border-radius:24px}
    .mart{position:relative;width:48px;height:48px;border-radius:50%;flex:none;display:grid;place-items:center;overflow:hidden;color:var(--ki-text, #fafafa)}
    .mart img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center;animation:mshMiniFade .2s ease-out}
    .mtx{flex:1;min-width:0;display:flex;flex-direction:column;gap:1px}
    .mtx b{font-size:15px;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.2}
    .mtx i{font-style:normal;font-size:13px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1.25;opacity:.62}
    .mvb{width:40px;height:40px;border-radius:20px;flex:none;display:grid;place-items:center;touch-action:manipulation;-webkit-touch-callout:none;user-select:none;-webkit-user-select:none} /* 36.9: trykk = volum, hold = demp */
    .mpp{width:46px;height:46px;border-radius:23px;flex:none;display:grid;place-items:center;background:var(--ki-pill-bg, #fafafa);color:var(--ki-pill-fg, #232323);box-shadow:0 2px 8px rgb(0 0 0/0.18);transition:transform .12s}
    .mpp:active,.mvb:active{transform:scale(.92)}
    /* Fiks 20.20: dra fra play/pause → ⏮/⏭ glir ut fra knappen til midten (± 62 px); fasit m.sk */
    .mpp{touch-action:none;-webkit-touch-callout:none}
    .msk{position:absolute;inset:0;pointer-events:none;z-index:3}
    .mskb{position:absolute;width:46px;height:46px;border-radius:23px;display:grid;place-items:center;opacity:0;transform:translateX(0) scale(.4);transition:transform .22s ease,opacity .22s ease,background .15s;box-shadow:0 4px 14px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.3*var(--ki-ka-k,1))))}
    .mini.white .mskb{background:var(--ki-surface, var(--gray1000,#e1e1e1));color:var(--ki-text, var(--gray000,#232323))}
    .mini.glass .mskb{background:var(--ki-surface, rgba(58,58,62,0.94));color:var(--ki-glass-fg, #fafafa);box-shadow:inset 0 0 0 0.5px rgb(255 255 255/0.18),0 6px 16px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.4*var(--ki-ka-k,1))))}
    .msk.out .mskb{opacity:1;transform:translateX(var(--tx)) scale(1);transition:transform .38s cubic-bezier(.34,1.4,.64,1),opacity .2s ease,background .15s}
    .msk.out .mskb.dis{opacity:.35}
    .msk.rdy .mskb,.msk.cl .mskb{transition-delay:0s!important}
    .msk.rdy .mskb{transition:transform .15s ease,opacity .15s ease,background .15s}
    .msk.out .mskb.on{transform:translateX(var(--tx)) scale(1.14);background:linear-gradient(135deg,#f7a8d9,${C.pink});color:var(--ki-on-accent, #232323)}
    .mvp{position:relative;flex:1;min-width:0;height:40px;border-radius:20px;overflow:hidden;display:flex;align-items:center;touch-action:none;background:rgb(0 0 0/0.1)}
    .mini.glass .mvp{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.12*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .mvf{position:absolute;left:0;top:0;bottom:0;background:${C.pink};border-radius:20px 0 0 20px;pointer-events:none}
    .mvl{position:relative;z-index:1;flex:1;display:flex;align-items:center;gap:6px;padding:0 12px;font-size:14px;font-weight:600;pointer-events:none;white-space:nowrap}
    .mvp .mst{position:relative;z-index:1;width:36px;height:40px;flex:none;display:grid;place-items:center;touch-action:manipulation}
    .mvp.tvs{padding:0 3px;gap:4px}
    .mvp.tvs .mvf{display:none}
    .mvp.tvs .mvl{justify-content:center;padding:0 4px}
    .mvp.tvs .mst{width:34px;height:34px;border-radius:17px;background:rgb(0 0 0/0.1)}
    .mini.glass .mvp.tvs .mst{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.14*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .mvp.tvs .mst:active{transform:scale(.9)}
    .mdots{position:absolute;left:50%;bottom:2px;transform:translateX(-50%);display:flex;gap:0;z-index:2}
    .mdots button{width:13px;height:9px;display:grid;place-items:center}
    .mdots button span{width:5px;height:5px;border-radius:3px;background:currentColor;opacity:.3;transition:opacity .2s}
    .mdots button.on span{opacity:.9}
    /* Fiks 35.3 · sveip: ned skjuler, venstre→høyre (første spiller) avdekker rødt «Fjern»-felt bak spilleren (1/3) */
    .mini.drag{transition:opacity .25s ease,height .3s cubic-bezier(.2,.8,.3,1),border-radius .3s ease}
    .mrmf{position:fixed;z-index:22;height:64px;border-radius:40px;overflow:hidden;display:flex;align-items:stretch;background:var(--red, #f28073);color:var(--ki-on-accent, #232323);font-family:${M.FONT};opacity:0;pointer-events:none;transition:opacity .2s ease;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}
    .mrmf.on{opacity:1;pointer-events:auto}
    .mrmf.x{height:172px;border-radius:32px}
    .mrmf.x.nsk{height:124px} /* Fiks 50: «Fjern» bak det utvidede kortet */
    .mrmb{width:33.34%;display:flex;align-items:center;justify-content:center;gap:6px;font-size:15px;font-weight:600;color:inherit;border-radius:40px 0 0 40px}
    .mrmb:active{background:rgb(0 0 0/0.08)}
    .mundo{position:fixed;z-index:23;height:64px;display:flex;align-items:center;justify-content:center;pointer-events:none;font-family:${M.FONT}}
    .mundo button{pointer-events:auto;height:40px;padding:0 16px;border-radius:20px;display:flex;align-items:center;gap:10px;font-size:13px;font-weight:500;white-space:nowrap;background:var(--ki-surface, #3a3a3a);color:var(--ki-text, #fafafa);box-shadow:0 10px 30px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.35*var(--ki-ka-k,1))));animation:mshMiniFade .2s ease-out}
    .mundo.glass button{background:var(--ki-glass, rgba(40,40,44,0.5));color:var(--ki-glass-fg, #fafafa);backdrop-filter:blur(22px) saturate(190%);-webkit-backdrop-filter:blur(22px) saturate(190%)}
    .mundo b{font-weight:600;color:var(--ki-pink-text, var(--pink, #f285c9))}
    @keyframes mshMiniFade{from{opacity:0}}
    @media (prefers-reduced-motion: reduce){.mini{transition:opacity .25s ease}.mini.off{--mo:0px}}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.mini.glass{background:var(--ki-surface-3, #2f2f2f)}} @container style(--ki-perf: lite){.mini.glass{background:var(--ki-surface-3, #2f2f2f)}} /* ytelsesmodus (00-b-perf.js): samme reserve uten blur */
  `;

  /* ------------------------------------------------------------ CSS */
  const NAV_CSS = `
    nav.nb{position:fixed;z-index:24;display:flex;box-sizing:border-box;overflow:hidden;isolation:isolate;border-radius:40px;touch-action:none;user-select:none;-webkit-user-select:none;font-family:${M.FONT};transition:transform .55s cubic-bezier(.34,1.56,.64,1)}
    nav.nb.row{flex-direction:row;justify-content:space-between;padding:9px 14px;transform-origin:bottom center;bottom:calc(var(--ki-nav-bottom, 8px) + var(--ki-nav-safe, env(safe-area-inset-bottom, 0px)))} /* Fiks 25.2: svevende over safe area */
    nav.nb.rail{flex-direction:column;justify-content:flex-start;padding:10px;transform-origin:left center;overflow-x:hidden;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:none} /* 55 B2: for høy rail scroller internt */
    nav.nb.rail::-webkit-scrollbar{display:none}
    nav.nb.white{background:var(--ki-surface, var(--gray1000,#e1e1e1));color:var(--ki-text, var(--gray000,#232323));backdrop-filter:blur(22px);-webkit-backdrop-filter:blur(22px);box-shadow:0 10px 30px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.35*var(--ki-ka-k,1))))}
    nav.nb.glass{background:var(--ki-glass, rgba(40,40,44,0.38));color:var(--ki-glass-fg, #fafafa);backdrop-filter:blur(22px) saturate(190%) brightness(1.1);-webkit-backdrop-filter:blur(22px) saturate(190%) brightness(1.1);box-shadow:0 18px 40px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.45*var(--ki-ka-k,1)))),0 2px 6px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.25*var(--ki-ka-k,1))))}
    nav.nb.inline{position:relative;left:auto!important;top:auto!important;bottom:auto!important;transform:none!important;margin:0 auto}
    nav.nb.inline.row{width:100%!important;max-width:392px}
    nav.nb .gl1{position:absolute;inset:0;border-radius:inherit;background:linear-gradient(180deg,rgb(255 255 255/0.14),rgb(255 255 255/0.02) 45%,rgb(255 255 255/0.06));pointer-events:none}
    nav.nb .sheen{position:absolute;inset:0;border-radius:inherit;pointer-events:none;opacity:0;transition:opacity .3s;background:radial-gradient(120px 60px at var(--lx,50%) 0%,rgb(255 255 255/0.28),transparent 70%)}
    nav.nb .gl2{position:absolute;inset:0;border-radius:inherit;box-shadow:inset 0 1px 0 rgb(255 255 255/0.35),inset 0 -1px 0 rgb(255 255 255/0.08),inset 0 0 0 0.5px rgb(255 255 255/0.18);pointer-events:none}
    nav.nb .ind{position:absolute;border-radius:999px;pointer-events:none;will-change:transform;transition:transform var(--ki-spring-bouncy-d,.5s) var(--ki-spring-bouncy,cubic-bezier(.34,1.4,.64,1)),opacity .25s} /* Fiks 67: flyttes med transform (Apple-fjær), ikke left/top */
    nav.nb.glass .ind{background:var(--ki-glass-ind, rgba(18,18,20,0.62));box-shadow:inset 0 2px 6px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.45*var(--ki-ka-k,1)))),inset 0 -1px 0 rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.06*var(--ki-wa-k,1)),var(--ki-wa-max,1))),inset 0 0 0 0.5px rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.05*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    nav.nb.white .ind{display:none}
    nav.nb .it{position:relative;z-index:1;min-width:0;border-radius:22px;display:flex;flex-direction:column;align-items:center;justify-content:center;transition:transform .35s cubic-bezier(.34,1.8,.64,1),color .25s}
    @container style(--ki-design: orbit){
      nav.nb.white,nav.nb.glass{background:var(--ki-surface);color:var(--ki-text);box-shadow:0 6px 26px rgb(0 0 0/.14);border-radius:26px}
      nav.nb .it.open{background:var(--ki-pill-bg);color:var(--ki-pill-fg)!important}
      nav.nb .it.open .od,nav.nb .ind{display:none}
      .mini{border-radius:20px;box-shadow:var(--ki-card-sh)}
      nav.nb.row{padding:5px!important;height:60px!important;border-radius:32px!important}
      nav.nb.rail{padding:6px!important;border-radius:32px!important}
      nav.nb .it{height:50px!important;color:var(--ki-text)!important;border-radius:26px!important;gap:3px!important}
      nav.nb .it.open{background:var(--ki-text)!important;color:var(--ki-bg)!important}
      nav.nb .it .nm{font:550 10px var(--ki-design-font)!important}
      nav.nb .it ha-icon{--mdc-icon-size:20px!important}
      nav.nb .gl1,nav.nb .gl2,nav.nb .sheen{display:none}
      .mbox.mbox{background:var(--ki-popup)!important;border-radius:24px!important;color:var(--ki-text)!important}
      .mbox .mi.mi{background:var(--ki-surface);border-radius:14px;color:var(--ki-text)!important;margin:3px 0}
      .mbox .mi.mi .mic{border-radius:50%!important;background:var(--orbit-tint)!important}
      .mbox .mi .mic,.mbox .mi .mic ha-icon{color:var(--orbit-ink)!important}
      .mbox.mbox .mi.mi .ml.ml{color:var(--ki-text)!important}
      .mbox .mh{color:var(--ki-text)!important}

    }
    nav.nb .it:active{transform:scale(.84)}
    nav.nb .it{-webkit-touch-callout:none}
    nav.nb.reord .it{transition:transform .2s cubic-bezier(.2,.8,.2,1)}
    nav.nb.reord .it.lift{transition:none;z-index:5;background:var(--ki-surface, rgba(255,255,255,0.92));color:var(--ki-text, #232323)!important;box-shadow:0 8px 22px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.35*var(--ki-ka-k,1))))}
    nav.nb.glass.reord .it.lift{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.28*var(--ki-wa-k,1)),var(--ki-wa-max,1)));color:var(--ki-text, #fafafa)!important}
    nav.nb.row .it{flex:1 1 0}
    nav.nb.rail .it{flex:none}
    nav.nb.glass .it ha-icon{filter:drop-shadow(0 1px 2px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.3*var(--ki-ka-k,1)))))}
    nav.nb .nm{white-space:nowrap;line-height:1.15}
    nav.nb .od{position:absolute;left:calc(50% - 2.5px);bottom:4px;width:5px;height:5px;border-radius:3px;background:var(--ki-text, var(--gray000,#232323));pointer-events:none;z-index:2;transform:scale(0);transition:transform .3s cubic-bezier(.34,1.8,.64,1)}
    nav.nb.glass .od{background:${C.pink}}
    nav.nb .it.open .od{transform:scale(1)}
    nav.nb .dot{position:absolute;left:calc(50% + 5px);top:calc(50% - 16px);width:11px;height:11px;border-radius:6px;background:var(--red,#f28073);pointer-events:none;z-index:2}
    nav.nb.row.glass{height:64px;padding:4px;border-radius:32px}
    nav.nb.row.glass .ind{border-radius:28px}
    nav.nb.row.glass .it{border-radius:28px}
    nav.nb.row.glass .dot{left:calc(50% + 4px);top:calc(50% - 20px);width:9px;height:9px;border-radius:5px}
    nav.nb.glass .od{display:none}
    nav.nb .gd-lens{position:absolute;z-index:3;pointer-events:none}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){nav.nb.glass{background:var(--ki-surface-3, #2f2f2f)}} @container style(--ki-perf: lite){nav.nb.glass{background:var(--ki-surface-3, #2f2f2f)}} /* ytelsesmodus (00-b-perf.js): samme reserve uten blur */
  `;
  const PORTAL_CSS = `
    :host{position:fixed;left:0;top:0;width:0;height:0;z-index:6;color:var(--ki-text, #fafafa);font-family:${M.FONT};-webkit-font-smoothing:antialiased;-webkit-tap-highlight-color:transparent}
    :host([data-ring]) nav.nb,:host([data-ring]) .mini{opacity:0 !important;pointer-events:none !important;transition:opacity .3s ease !important} /* 19.17: skjult mens #ringeklokke er åpen */
    :host([data-sheet]) nav.nb,:host([data-sheet]) .mini,:host([data-sheet]) .mbg,:host([data-sheet]) .mpos,:host([data-sheet]) .mpos *{pointer-events:none !important} /* 26.16: under Tilpass-arkets bakteppe */
    :host([data-kbd]) nav.nb,:host([data-kbd]) .mini{opacity:0 !important;pointer-events:none !important;transition:opacity .15s ease !important} /* Fiks 25.2: skjult mens tastaturet er oppe */
    :host([data-kart]) .mini{opacity:0 !important;pointer-events:none !important;transition:opacity .25s ease !important} /* 20.22: mini-spilleren skjult mens #kart er åpen */
    *,*::before,*::after{box-sizing:border-box}
    button{font:inherit;color:inherit;border:0;background:none;padding:0;margin:0;cursor:pointer;-webkit-tap-highlight-color:transparent}
    ${NAV_CSS}
    .mbg{position:fixed;inset:0;z-index:25}
    .mpos{position:fixed;z-index:26}
    .mbox{min-width:232px;max-height:calc(100vh - 120px);overflow-y:auto;scrollbar-width:none;padding:8px;border-radius:28px;background:var(--ki-popup, var(--ki-sheet, #2a2a2a));color:var(--ki-text, #fafafa);box-shadow:0 24px 60px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.5*var(--ki-ka-k,1)))),inset 0 0 0 1px rgb(var(--ki-wa-c,255 255 255)/.07);display:flex;flex-direction:column;gap:2px;touch-action:none;transform-origin:right bottom;animation:mshMenu var(--ki-spring-snappy-d,.32s) var(--ki-spring-snappy,cubic-bezier(.2,.85,.25,1))}
    .mh{display:flex;align-items:baseline;justify-content:space-between;padding:8px 12px 8px 14px;font-size:12px;font-weight:600;letter-spacing:.02em;color:var(--ki-text-mid, #979797)}
    .mh b{font-size:17px;font-weight:600;letter-spacing:-.01em;color:var(--ki-text, #fafafa)}
    .mbox::-webkit-scrollbar{display:none}
    .mbox.ic{min-width:0;padding:6px;border-radius:26px}
    .mi{touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none;transition:transform .18s ease}
    .mbox.reord .mi{transition:transform .18s ease}.mbox.reord .mi.lift{transition:none;z-index:5;background:var(--ki-surface, rgba(255,255,255,0.92));color:var(--ki-text, #232323)!important;box-shadow:0 8px 22px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.35*var(--ki-ka-k,1))))}
    .mbox.glass.reord .mi.lift{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.28*var(--ki-wa-k,1)),var(--ki-wa-max,1)));color:var(--ki-text, #fafafa)!important}
    .mbox{-webkit-user-select:none;user-select:none;-webkit-touch-callout:none}
    .mi{position:relative;height:52px;padding:0 12px 0 6px;border-radius:20px;display:flex;align-items:center;gap:12px;font-size:15px;font-weight:500;white-space:nowrap;flex:none;color:var(--ki-text, #fafafa)!important;animation:mshItem .38s cubic-bezier(.2,.85,.25,1) backwards;transition:background .15s,transform .18s cubic-bezier(.34,1.45,.64,1)}
    .mi .mic{width:40px;height:40px;border-radius:14px;flex:none;display:grid;place-items:center;background:color-mix(in srgb, var(--mc, #f285c9) 20%, transparent);transition:transform .25s cubic-bezier(.34,1.45,.64,1)}
    .mi .mic ha-icon{color:var(--mc, #f285c9)!important}
    .mi .ml{flex:1;min-width:0;text-align:left}
    .mi .mchev{opacity:.35;flex:none}
    .mi:hover{background:rgb(var(--ki-wa-c,255 255 255)/.05)}
    .mi:active{background:rgb(var(--ki-wa-c,255 255 255)/.08);transform:scale(.97)}
    .mi:active .mic{transform:scale(.88)}
    .mbox.ic .mi{width:52px;padding:0;border-radius:20px;justify-content:center}
    .mbox.ic .mi .mic{width:44px;height:44px}
    .mi .mdot{width:8px;height:8px;border-radius:4px;background:var(--red,#f28073);margin-left:auto;box-shadow:0 0 0 3px color-mix(in srgb, var(--red,#f28073) 25%, transparent)}
    .mbox.ic .mi .mdot{position:absolute;right:6px;top:6px;margin:0}
    .mi.tool{margin-top:2px;height:58px;padding:0 14px 0 8px;background:linear-gradient(145deg,rgb(242 133 201) -10%,rgb(245 205 198) 100%);color:var(--ki-on-accent, #2a1720)!important;box-shadow:0 8px 22px rgb(242 133 201/.25)}
    .mi.tool .mic{background:rgb(255 255 255/.4)}
    .mi.tool .mic ha-icon,.mi.tool ha-icon{color:var(--ki-on-accent, #2a1720)!important}
    .mi.tool .ml{display:flex;flex-direction:column;gap:1px;line-height:1.15}
    .mi.tool .ml small{font-size:11.5px;font-weight:500;opacity:.7}
    .mi.tool .mchev{opacity:.6}
    .mi.tool:hover{background:linear-gradient(145deg,rgb(242 133 201) -10%,rgb(245 205 198) 100%);filter:brightness(1.04)}
    .mbox.ic .mi.tool{height:52px;padding:0}
    .sep{flex:none;align-self:stretch;min-width:24px;height:1px;border-radius:1px;background:rgb(var(--ki-wa-c,255 255 255)/.08);margin:6px 12px}
    .mbox{position:relative}
    /* «Mer» i liquid glass (Fiks 3 · 7c): glassSurface('menu'), radius 32, bredde 64 (kun ikoner), ikoner #fafafa 22 */
    .mbox.glass{${M.glassSurface('menu')}border-radius:32px;padding:7px}
    .mbox.glass.ic{width:64px}
    .mbox.glass .mi{color:var(--ki-text, #fafafa)!important;border-radius:22px}
    .mbox.glass .mi.tool{color:var(--ki-on-accent, #2a1720)!important}
    .mbox.glass .mi:hover{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.08*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .mbox.glass .sep{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.18*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    ${M.glassFallback('.mbox.glass', 'menu')}
    ${MINI_CSS}
    @keyframes mshMenu{0%{opacity:0;transform:translateY(12px) scale(.88)}100%{opacity:1;transform:none}} /* Fiks 67: Liquid Glass «materialize» – bare opacity/transform med Apple-fjær (sprett fra fjæra, ingen filter-blur å regne om hver frame) */
    @keyframes mshItem{from{opacity:0;transform:translateY(8px)}}
    /* utvidet navbar */
    .mpos.exp{z-index:26}
    .mbox.exp{min-width:0;width:100%;max-height:calc(100vh - 80px);background:var(--nbg);color:var(--nc);box-shadow:0 -10px 40px rgb(0 0 0/.35);padding:12px 10px 0;display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:6px;transform-origin:center bottom;animation:mshExp .42s cubic-bezier(.2,.9,.25,1)}
    .mbox.exp .mh{grid-column:1/-1;color:color-mix(in srgb,var(--nc) 60%,transparent);padding:4px 10px 6px}
    .mbox.exp .mh b{color:var(--nc)}
    .mbox.exp .mi{height:auto;flex-direction:column;justify-content:center;gap:8px;padding:12px 4px 10px;border-radius:22px;font-size:12.5px;white-space:normal;text-align:center;color:var(--nc)!important}
    .mbox.exp .mi .ml{flex:none;text-align:center;line-height:1.15}
    .mbox.exp .mi .mic{width:48px;height:48px;border-radius:16px;background:var(--mc, #f285c9)}
    /* Fargede fliser: hel farge bak ikonet, mørkt ikon (som rom-ikonene), navnet i flisens farge blandet med tekstfargen */
    .mbox.exp .mi:not(.tool) .mic,.mbox.exp .mi:not(.tool) .mic ha-icon{color:var(--orbit-ink,#232323)!important} /* ki-hex-ok: mørkt ikon på aksentflaten (vinner over .mi .mic ha-icon = --mc, som ga usynlig ikon) */
    .mbox.exp .mi:not(.tool) .ml{color:color-mix(in srgb, var(--mc, #f285c9) 32%, var(--nc))!important;font-weight:600}
    .mbox.exp .mh,.mbox.exp .mh b{color:var(--nc)!important}
    .mbox.exp .mi:hover{background:color-mix(in srgb,var(--nc) 6%,transparent)}
    .mbox.exp .mi .mdot{position:absolute;top:10px;right:calc(50% - 30px);margin:0}
    .mbox.exp .sep{grid-column:1/-1;margin:2px 10px;background:color-mix(in srgb,var(--nc) 12%,transparent)}
    .mbox.exp .mi.tool{grid-column:1/-1;flex-direction:row;justify-content:flex-start;height:58px;padding:0 14px 0 8px;text-align:left;color:var(--ki-on-accent, #2a1720)!important}
    .mbox.exp .mi.tool .ml{flex:1;text-align:left}
    @keyframes mshExp{0%{clip-path:inset(calc(100% - var(--nh,72px)) 0 0 0 round 32px);opacity:.6}100%{clip-path:inset(0 0 0 0 round 32px);opacity:1}}
    @media (prefers-reduced-motion:reduce){.mbox,.mi{animation:none}}
  `;

  // Fiks 52 · Android (klassen ki-android, M.perf.android – uavhengig av Ytelsesmodus): Android-WebView tegner backdrop-filter
  // på nytt i hver ramme når blur-laget selv (eller en forelder) har transform-/opasitetsovergang. Derfor: navbarens,
  // menyens og mini-spillerens blur-lag står stille (ingen overgang/animasjon på dem); bare indre lag uten blur animeres
  // (transform/opasitet, will-change: transform på det animerte laget). Indikatoren i glass-navbaren (som glir) har ikke
  // egen blur på Android (navbarens blur ligger allerede under den). Sendes bare med på Android – iOS/PC uendret.
  const AND = !!(M.perf && M.perf.android); // Fiks 54
  const ANDROID_CSS = `
    nav.nb{transition:none!important}
    nav.nb.glass .ind{-webkit-backdrop-filter:none!important;backdrop-filter:none!important;will-change:transform}
    .mbox{animation:none!important}
    .mbox>*{animation:mshMenuIn .22s ease-out;will-change:transform}
    .mini.glass,.mini.glass.drag{transition:height .3s cubic-bezier(.2,.8,.3,1),border-radius .3s ease!important}
    :host([data-ring]) nav.nb,:host([data-ring]) .mini,:host([data-kart]) .mini{transition:none!important}
    @keyframes mshMenuIn{from{opacity:0;transform:translateY(6px)}}
    /* Fiks 53 · sveip mellom spillerne i mini-spilleren: blur-laget er et eget, fast ::before (translateZ(0)) bak raden;
       .mini selv har ingen backdrop-filter og flytter seg ikke under sveipet – bare raden (.msw, gjennomsiktig, uten blur)
       glir med transform. Navbar og mini-spiller er egne lag (isolation + contain: paint), så det ene tegner aldri det andre. */
    nav.nb,.mini{isolation:isolate;contain:layout paint}
    /* Fiks 54 A2: navbar og mini-spiller er søsken med hvert sitt faste lag (translateZ(0) står i den inline transformen),
       mini-spilleren har fast høyde 64 px (172 px utvidet) uansett spiller; ingen inntoning av omslaget (byttes etter decode()). */
    .mini:not(.exp){height:64px!important}
    .mart img{animation:none!important}
    .mini.glass{background:none!important;-webkit-backdrop-filter:none!important;backdrop-filter:none!important;box-shadow:0 18px 40px rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.45*var(--ki-ka-k,1))))!important}
    .mini.glass::before{content:"";position:absolute;inset:0;z-index:-1;border-radius:inherit;pointer-events:none;background:linear-gradient(180deg,rgb(255 255 255/0.14),rgb(255 255 255/0.02) 45%,rgb(255 255 255/0.06)),var(--ki-glass, rgba(40,40,44,0.5));-webkit-backdrop-filter:blur(22px) saturate(190%) brightness(1.1);backdrop-filter:blur(22px) saturate(190%) brightness(1.1);box-shadow:inset 0 0 0 0.5px rgb(255 255 255/0.18),inset 0 1px 0 rgb(255 255 255/0.25);transform:translateZ(0)}
    @supports not ((backdrop-filter:blur(1px)) or (-webkit-backdrop-filter:blur(1px))){.mini.glass::before{background:var(--ki-surface-3, #2f2f2f)}} @container style(--ki-perf: lite){.mini.glass::before{background:var(--ki-surface-3, #2f2f2f)}}
    .msw{background:transparent;-webkit-backdrop-filter:none;backdrop-filter:none;scroll-snap-type:x mandatory;overscroll-behavior-x:contain}
    /* Fiks 54: radene (ikke scroll-containeren – den klipper) glir med transform; ingen opasitet på kortene i raden */
    .mrow{scroll-snap-stop:always;will-change:transform}
    .mrow.sl{transition:transform .26s cubic-bezier(.2,.8,.2,1)}
    .mdots button span{transition:opacity .2s,transform .2s!important}
  `;

  // Fiks 57 C · hide_in_popups: popupen i listen er åpen → data-hidden på portalen (navbarens rot): navbaren glir ned
  // (bunn, translate 0 100%) / til venstre (rail, −M.RAIL.gap 0) og mini-spilleren ned, opasitet → 0, 180 ms – samme bilde som
  // popupen begynner å åpne (hashchange) og tilbake i samme bilde som den begynner å lukke. Bare translate (egen egenskap,
  // komponeres med den inline transformen) og opasitet – aldri display/visibility (54 A2: nodene blir liggende), ingen
  // blur-overgang (52 A). data-hfade gir overgangen bare mens byttet pågår. Står sist i stilen (vinner over ANDROID_CSS).
  // Railen (left = dashbordkanten + M.RAIL.gap) glir bare gap-avstanden til venstre mens den tones til 0 – den synlige boksen
  // krysser aldri dashbordets venstre kant og ligger aldri over HA-sidebaren, heller ikke midt i overgangen (CLAUDE.md).
  // Ingen klipping/animert clip-path: fortsatt bare translate/opasitet (52 A).
  const HIDE_CSS = `
    :host([data-hidden]) nav.nb,:host([data-hidden]) .mini,:host([data-hidden]) .mrmf{opacity:0 !important;pointer-events:none !important}
    :host([data-hidden]) nav.nb.row,:host([data-hidden]) .mini{translate:0 100% !important}
    :host([data-hidden]) nav.nb.rail{translate:-${(M.RAIL && M.RAIL.gap) || 20}px 0 !important}
    :host([data-hfade]) nav.nb,:host([data-hfade]) .mini{transition:translate .18s ease,opacity .18s ease !important}
    @media (prefers-reduced-motion: reduce){:host([data-hidden]) nav.nb,:host([data-hidden]) .mini{translate:none !important}:host([data-hfade]) nav.nb,:host([data-hfade]) .mini{transition:opacity .18s ease !important}}
  `;
  // Android (52 A: et blur-lag animeres aldri): mens navbaren/mini-spilleren glir (data-hfade) og mens de er skjult står
  // blur av på de glidende lagene; glass får den faste reserveflaten (som Ytelsesmodus). Hvit navbar har dekkende flate.
  const HIDE_AND_CSS = `
    :host([data-hfade]) nav.nb,:host([data-hidden]) nav.nb,:host([data-hfade]) .mini.glass::before,:host([data-hidden]) .mini.glass::before{-webkit-backdrop-filter:none!important;backdrop-filter:none!important}
    :host([data-hfade]) nav.nb.glass,:host([data-hidden]) nav.nb.glass,:host([data-hfade]) .mini.glass::before,:host([data-hidden]) .mini.glass::before{background:var(--ki-surface-3, #2f2f2f)!important}
  `;
  const HIDE_DEF = ['#vaer'];
  const hideHash = (h) => { let x = String(h == null ? '' : h).trim(); if (!x) return ''; if (x[0] !== '#') x = '#' + x; return M.canonHash ? M.canonHash(x) : x; };
  // Listen i config (hide_in_popups). Mangler den: standard ['#vaer'] – unntak (migrering, Fiks 56 I): Vær-kortets gamle
  // hide_navbar: false (eksplisitt «vis navbaren i fullskjerm») gir [] til listen lagres første gang (M.vaerNavLegacy, 48-vaer.js).
  const hideListOf = (c) => {
    if (c && Array.isArray(c.hide_in_popups)) return [...new Set(c.hide_in_popups.map(hideHash).filter(Boolean))];
    if (M.vaerNavLegacy && M.vaerNavLegacy() === false) return [];
    return [...HIDE_DEF];
  };
  M.NAV_HIDE_DEF = HIDE_DEF;
  M.navHideListOf = hideListOf;

  /* ------------------------------------------------------------ kortet */
  const orbitOn = () => document.documentElement.dataset.kiDesign === 'orbit';
  M.orbitTab = 'rooms';
  M.orbitGo = (tab) => {
    M.orbitTab = tab;
    window.dispatchEvent(new Event('ki-orbit-tab'));
  };
  class Navbar extends M.Card {
    static get cardName() { return 'Navbar'; }
    static get editorTitle() { return 'Tilpass navbar'; }
    static get editorSub() { return (M.tp && M.tp.entries(['navbar'])[0] || [])[3] || 'Knapper, rekkefølge, plassering og mini-spiller'; }
    static get defaults() { return { show_names: false, menu_names: true, shrink: true, width: 'std', style: 'white', layout: 'auto', dock: 'float', reserve_space: true, toasts: true, admin_tools: true }; }
    static get schema() {
      return [
        { type: 'navbar' },
        // Runde 2: «Kiosk-modus» er tatt ut av «Tilpass navbar» – den har egen rad i Tilpass-arket (og i Profil)
        // Fiks 20.6: kortet «Plassering og oppførsel» = brytere → Visning → Bredde → Avstand fra bunnen (nbplace); «Stil» rett etter
        { type: 'section', label: 'Plassering', icon: 'mdi:dock-left', fields: [
          { type: 'select', name: 'layout', label: 'Oppsett', options: [['auto', 'Auto'], ['mobil', 'Bunn (mobil)'], ['stor', 'Rail (bred)']], default: 'auto', help: 'Auto måler dashbordflaten (ikke vinduet): ≥ 1000 px, eller berøring ≥ 600 px (Fold åpen, iPad) = vertikal rail til venstre.' },
          // Fiks 25.2: standard Svevende (over safe area); «Fast i bunnen» = den gamle plasseringen uten safe area
          { type: 'select', name: 'dock', label: 'Plassering', options: [['float', 'Svevende'], ['fast', 'Fast i bunnen']], default: 'float', help: 'Svevende: navbaren svever over innholdet, over hjem-streken på iPhone. Fast i bunnen: helt nede ved kanten.' },
          { type: 'nbplace' },
        ] },
        { type: 'navbar', part: 'style' },
        // Fiks 57 C: flervalg av popup-hasher (hide_in_popups, standard ['#vaer']) – etter Stil/Mini-spiller (20.6: Stil rett etter «Plassering og oppførsel»)
        { type: 'section', id: 'nbhide', label: 'Skjul i popups', icon: 'mdi:eye-off-outline', meta: (h, c) => { const L = hideListOf(c); return L.length ? L.join(' · ') : 'Ingen'; }, fields: [{ type: 'nbhidepop' }] },
        // Runde 2: sjeldne/tekniske valg samlet og lukket
        { type: 'section', id: 'avansert', label: 'Avansert', icon: 'mdi:tune-variant', fields: [
          { type: 'boolean', name: 'reserve_space', label: 'Hold innholdet fri for navbaren', help: 'Legger luft i bunnen (eller til venstre som rail), så navbaren aldri dekker innhold.', default: true },
          { type: 'boolean', name: 'toasts', label: 'Vis korte bekreftelser nederst', default: true },
          { type: 'boolean', name: 'admin_tools', label: 'Vis «Tilpass» i Mer-menyen (for brukere uten admin)', default: true, help: 'Admin finner Tilpass i Innstillinger.' },
          { type: 'select', name: 'action_style', label: 'Vis handlingsvalg som', options: [['ruter', 'Rutenett'], ['liste', 'Liste']], default: 'ruter', help: 'Hvordan «Ved trykk» / «Ved hold» vises for knappene.' }, // 30.3
        ] },
      ];
    }
    static getConfigElement() { const e = document.createElement('msh-navbar-editor'); e.cardClass = this; return e; }
    get cardSize() { return 1; }
    set editMode(v) { this._edit = !!v; this._schedule(true); }
    set preview(v) { this._prev = !!v; this._schedule(true); }
    get _inline() { return !!(this._edit || this._prev || this.hasAttribute('preview')); }

    connectedCallback() {
      super.connectedCallback();
      this._designUpdate ||= () => this.update();
      window.addEventListener('ki-design-change', this._designUpdate);
      window.addEventListener('ki-orbit-tab', this._designUpdate);
      // Fiks 52: hash-bytte (popup åpnes/lukkes) oppdaterer bare navbarens egen lille tilstand – aktiv knapp/prikk,
      // indikatoren og skjul-attributtene (#vaer/#ringeklokke/#kart) – aldri hele tegningen (_render) midt i Bubbles
      // åpne-animasjon. Unntak: mini-spilleren skal skjules/vises (Media-popupen / «Skjul når en popup er åpen»).
      this._onHashNav = () => this._hashSync();
      this._onResize = () => this._schedule(true);
      // Fiks 70.4: navbaren og «spilles nå» krymper aldri ved scrolling (effekten er fjernet, også valget «Krymp ved scrolling»)
      this._onScroll = () => {};
      window.addEventListener('hashchange', this._onHashNav);
      window.addEventListener('location-changed', this._onHashNav);
      window.addEventListener('popstate', this._onHashNav);
      window.addEventListener('resize', this._onResize);
      window.addEventListener('orientationchange', this._onResize); // Fiks 23.3: ny måling av ledig flate
      // Fiks 55 B2: layout-modus (bunn ↔ rail) måles på nytt når appen kommer tilbake (visibilitychange → visible,
      // pageshow), ved rotasjon og når visualViewport endres – med én tvungen rAF først (Android rapporterer gammel
      // størrelse i første bilde) og en kontrollmåling etterpå. Kortets egen størrelse observeres også (0 → synlig).
      this._onVis = (e) => { if (e && e.type === 'visibilitychange' && document.visibilityState !== 'visible') return; this._remeasure(); };
      document.addEventListener('visibilitychange', this._onVis);
      window.addEventListener('pageshow', this._onVis);
      window.addEventListener('orientationchange', this._onVis);
      if (window.visualViewport) window.visualViewport.addEventListener('resize', this._onResize);
      // Fiks 25.2: tekstfelt med fokus på touch (iOS-/Android-tastaturet er oppe) → navbar og mini-spiller skjules, så de ikke
      // flyter midt på skjermen over tastaturet. Ingen endring på PC (mus).
      const isText = (n) => n && n.nodeType === 1 && (n.isContentEditable || (n.localName === 'textarea') || (n.localName === 'input' && !/^(checkbox|radio|range|button|submit|reset|color|file|image)$/i.test(n.type || '')));
      this._onFocusIn = (e) => { const t = e.composedPath ? e.composedPath()[0] : e.target; const on = isText(t) && window.matchMedia && matchMedia('(pointer: coarse)').matches; if (this._portal) this._portal.toggleAttribute('data-kbd', !!on); };
      this._onFocusOut = () => { clearTimeout(this._kbdT); this._kbdT = setTimeout(() => { const a = M.deepActive ? M.deepActive() : document.activeElement; let x = a; while (x && x.shadowRoot && x.shadowRoot.activeElement) x = x.shadowRoot.activeElement; if (this._portal && !isText(x)) this._portal.removeAttribute('data-kbd'); }, 120); };
      document.addEventListener('focusin', this._onFocusIn, true);
      document.addEventListener('focusout', this._onFocusOut, true);
      if (window.visualViewport) window.visualViewport.addEventListener('scroll', this._onResize);
      if (window.ResizeObserver && !this._hostRO) {
        this._hostRO = new ResizeObserver(() => {
          const on = this.getClientRects().length > 0;
          if (on === this._hostOn) return;
          const first = this._hostOn === undefined;
          this._hostOn = on;
          if (first) return; // første varsel (observe) = tilstanden ved oppkobling – connectedCallback tegner allerede (én tegning ved oppstart)
          // panelet fikk layout (oppstart etter splash / appen tilbake) og navbaren mangler → tegn i samme bilde
          if (on && !this._portal && this._config && this._hass) { if (this._raf) { cancelAnimationFrame(this._raf); this._raf = 0; } this._force = true; this._render(); }
          else this._schedule(true);
        });
        this._hostRO.observe(this);
      }
      window.addEventListener('ki-nav-bottom', this._onResize); // Fiks 18.6: slideren i Tilpass navbar (live)
      window.addEventListener('ki-device-info', this._onResize);
      // fiks 18.8: høyre fliskolonne målt på nytt – tegn bare når mini-spilleren faktisk står over kolonnen (rail)
      this._onTCol = () => { if (this._tcUsed !== false) this._schedule(true); };
      window.addEventListener('msh-tcol', this._onTCol);
      window.addEventListener('scroll', this._onScroll, { passive: true });
      // Fiks 26.16: Tilpass-ark åpent → navbar, mini-spiller og «Mer»-meny tar ikke imot trykk (ligger under bakteppet)
      this._onSheet = () => { if (this._portal) this._portal.toggleAttribute('data-sheet', !!(M.sheetOpen && M.sheetOpen())); };
      window.addEventListener('ki-sheet', this._onSheet);
      if (!this._onPc) { this._onPc = () => this._schedule(true); window.addEventListener('ki-pc-change', this._onPc); }
    }
    disconnectedCallback() {
      super.disconnectedCallback();
      window.removeEventListener('ki-design-change', this._designUpdate);
      window.removeEventListener('ki-orbit-tab', this._designUpdate);
      M.setNavVars(0);
      if (this._mTick) { clearInterval(this._mTick); this._mTick = null; } // 22.8
      window.removeEventListener('hashchange', this._onHashNav);
      window.removeEventListener('location-changed', this._onHashNav);
      window.removeEventListener('popstate', this._onHashNav);
      window.removeEventListener('resize', this._onResize);
      window.removeEventListener('orientationchange', this._onResize);
      document.removeEventListener('visibilitychange', this._onVis); // Fiks 55 B2
      window.removeEventListener('pageshow', this._onVis);
      window.removeEventListener('orientationchange', this._onVis);
      if (window.visualViewport) { window.visualViewport.removeEventListener('resize', this._onResize); window.visualViewport.removeEventListener('scroll', this._onResize); }
      document.removeEventListener('focusin', this._onFocusIn, true); document.removeEventListener('focusout', this._onFocusOut, true); clearTimeout(this._kbdT);
      if (this._hostRO) { this._hostRO.disconnect(); this._hostRO = null; this._hostOn = undefined; }
      cancelAnimationFrame(this._msRaf); clearTimeout(this._msT); clearTimeout(this._msT2); clearTimeout(this._keepT); clearTimeout(this._hfT);
      window.removeEventListener('ki-nav-bottom', this._onResize);
      window.removeEventListener('ki-device-info', this._onResize);
      window.removeEventListener('msh-tcol', this._onTCol);
      window.removeEventListener('scroll', this._onScroll);
      window.removeEventListener('ki-sheet', this._onSheet);
      if (this._ro) { this._ro.disconnect(); this._ro = null; this._roEl = null; }
      if (this._mRO) { this._mRO.disconnect(); this._mRO = null; this._mROel = null; }
      if (this._outside) window.removeEventListener('click', this._outside, true);
      [this._mExp, this._mHold, this._mVT, this._mVC].forEach((t) => clearTimeout(t));
      clearTimeout(this._mRep); clearInterval(this._mRep);
      this._hidePortal();
      this._dEl = null;
    }

    // Fjern portalen og gi dashbordet tilbake paddingen (kort frakoblet / annet dashbord / annen HA-side).
    _hidePortal() {
      M.setNavVars(0);
      M.setNavOcc(null, this._dEl); // Fiks 23.3
      if (this._occRO) { this._occRO.disconnect(); this._occRO = null; this._occROel = null; }
      document.documentElement.style.setProperty('--ki-mini-h', '0px');
      this._mShow = false;
      if (this._portal) { this._portal.remove(); this._portal = null; }
      this._railVars(false);
      this._reserve(null);
      if (this.ui.menu) this._ui = { ...this._ui, menu: false };
    }

    // Dashbordets url_path (første path-segment), låst første gang kortet er koblet til i dashbordet sitt.
    _pathOk() {
      const path = location.pathname || '/';
      if (!this._dashPath) {
        const pu = this._hass && this._hass.panelUrl;
        const seg = pu && (path === '/' + pu || path.indexOf('/' + pu + '/') === 0) ? pu : path.split('/')[1] || '';
        this._dashPath = '/' + seg;
      }
      const d = this._dashPath;
      return d === '/' || path === d || path.indexOf(d + '/') === 0;
    }
    // Vises kun når kortet er koblet til, synlig og brukeren står i kortets dashbord.
    _active() {
      const on = this.isConnected && this._pathOk() && this.getClientRects().length > 0;
      if (on) this._laidT = Date.now();
      return on;
    }
    // Fiks 55 B2 · «navbaren mangler etter appbytte/omstart»: når HA-appen kommer tilbake / starter på nytt, er kortet et
    // øyeblikk uten layout (getClientRects() tom – panelet vises på nytt, siden er skjult). Før ble portalen da fjernet, og
    // ingenting tegnet den igjen før neste resize (opptaket 11,3–13,6 s). Nå beholdes navbaren urørt mens kortet bare
    // midlertidig mangler layout: siden er skjult, eller det er < 1,2 s siden kortet sist hadde layout. Den skjules bare når
    // kortet er koblet fra, brukeren er i et annet dashbord, eller kortet har vært uten layout lenger (f.eks. et vilkår).
    _keepPortal() {
      if (!this._portal || !this.isConnected || !this._pathOk()) return false;
      if (document.visibilityState === 'hidden') return true;
      const age = Date.now() - (this._laidT || 0);
      if (age >= 1200) return false;
      clearTimeout(this._keepT);
      this._keepT = setTimeout(() => this._schedule(true), 1250 - age);
      return true;
    }
    // Ny måling etter appbytte/rotasjon: én tvungen rAF før navbaren posisjoneres (Android gir gammel størrelse i første
    // bilde), deretter kontrollmålinger (rotasjonen er ikke alltid ferdig rapportert når hendelsen kommer).
    _remeasure() {
      cancelAnimationFrame(this._msRaf);
      this._msRaf = requestAnimationFrame(() => { this._msRaf = 0; this._schedule(true); });
      clearTimeout(this._msT); clearTimeout(this._msT2);
      this._msT = setTimeout(() => this._schedule(true), 250);
      this._msT2 = setTimeout(() => this._schedule(true), 700);
    }

    // Dashbord-elementet kortet faktisk ligger i (host-kjeden opp fra kortet, aldri et globalt oppslag):
    // hui-root #view / hui-view-container → ha-panel-lovelace; utenfor HA (test): øverste forelder under <body>.
    _findDash() {
      let n = this.parentNode || this.host, top = null, panel = null;
      for (let i = 0; n && i < 120; i++) {
        if (n === document.body || n === document.documentElement) break;
        if (n.nodeType === 1) {
          if (n.id === 'view' || n.tagName === 'HUI-VIEW-CONTAINER') return n;
          if (n.tagName === 'HA-PANEL-LOVELACE') { panel = n; break; }
          top = n;
        }
        n = n.parentNode || n.host;
      }
      return panel || top;
    }
    _dash() {
      if (!this._dEl || !this._dEl.isConnected) { this._reserve(null); this._dEl = this._findDash(); }
      const el = this._dEl;
      if (el && window.ResizeObserver && this._roEl !== el) {
        if (this._ro) this._ro.disconnect();
        // Ytelse: dashbordflaten vokser i høyden mens Hjem tegnes – navbaren bruker bare left/top/bredde (+ vindushøyden),
        // så bare endringer i dem gir ny tegning (ellers 3–4 hele tegninger ved lasting)
        this._ro = new ResizeObserver(() => {
          const g = this._geoR, r = g && M.rectOf(el);
          if (g && r && r.left === g.left && r.top === g.top && r.width === g.width && r.height === g.height) return;
          this._schedule(true);
        });
        this._ro.observe(el);
        this._roEl = el;
      }
      if (el && M.perf && M.perf.tag) M.perf.tag(el); // Fiks 52: ki-android på dashbord-containeren
      return (this._geoR = M.rectOf(el));
    }
    // Kan position: fixed ligge inni kortet? Nei hvis en forelder (flat tree) lager ny containing block.
    _fixedSafe() {
      const chain = [];
      const hc = this.shadowRoot && this.shadowRoot.querySelector('ha-card');
      if (hc) chain.push(hc);
      let n = this;
      for (let i = 0; n && i < 120; i++) {
        if (n.nodeType === 1) chain.push(n);
        if (n === document.body) break;
        n = n.assignedSlot || n.parentNode || n.host;
      }
      for (const el of chain) {
        const cs = getComputedStyle(el);
        if ((cs.transform && cs.transform !== 'none') || (cs.perspective && cs.perspective !== 'none') || (cs.filter && cs.filter !== 'none')) return false;
        const bf = cs.backdropFilter || cs.webkitBackdropFilter;
        if (bf && bf !== 'none') return false;
        if (/paint|layout|strict|content/.test(cs.contain || '')) return false;
        if (/transform|filter|perspective/.test(cs.willChange || '')) return false;
        if (cs.containerType && cs.containerType !== 'normal') return false;
        if (cs.contentVisibility && cs.contentVisibility !== 'visible') return false;
      }
      return true;
    }
    _wide(w) {
      const p = this.config.layout || 'auto';
      if (p === 'mobil') return false;
      if (p === 'stor') return true;
      return M.isFold(w); // fiks 18.7: Fold-oppsettet – ≥ 1000 px, berøring ≥ 600 px (Fold åpen, iPad, PC)
    }
    _badge(N, id) {
      if (String(id).startsWith('__')) return null; // Del 44: interne knapper (Mer, verktøy) har aldri varselprikk
      const R = N.badges[id];
      if (!Array.isArray(R) || !R.length) return null;
      const hit = R.find((x) => ruleHit(x, this.s(x.entity)));
      return hit ? (hit.text || catOf(N, id)[1]) : null;
    }

    // HTML for selve navbaren (portal eller inline forhåndsvisning).
    _navHtml(N, geo, inline) {
      const c = this.config, glass = c.style === 'glass', rail = geo.rail;
      const barIds = N.bar.filter((id) => !N.hidden.has(id));
      const moreIds = (orbitOn() ? [...new Set([...N.bar, ...N.more])] : N.more).filter((id) => !N.hidden.has(id));
      const items = barIds.map((id) => { const [icon, label] = catOf(N, id); return { id, icon, label, hash: hashOf(N, id), badge: this._badge(N, id) }; });
      const orbit = !inline && orbitOn();
      if (orbit) {
        const labels = [['rooms', 'mdi:home-variant', 'Rom', 'Rooms'], ['devices', 'mdi:view-grid', 'Enheter', 'Devices'], ['overview', 'mdi:view-dashboard-outline', 'Oversikt', 'Overview']];
        items.splice(0, items.length, ...labels.map(([key, icon, no, en]) => ({ id: '__orbit_' + key, icon, label: window.kiT ? window.kiT(no, en) : no })));
      }
      items.push({ id: '__more', icon: 'more_horiz', label: 'Mer', hash: '', badge: null });
      const h = location.hash;
      let act = h ? items.findIndex((it) => it.hash && it.hash === h) : -1;
      if (act < 0 && h && moreIds.some((id) => hashOf(N, id) === h)) act = items.length - 1;
      if (orbit) act = this.ui.menu || h ? items.length - 1 : items.findIndex(it => it.id === '__orbit_' + M.orbitTab);
      const open = act; // knappen hvis popup er åpen (prikk under ikonet)
      if (act < 0 && this.ui.menu) act = items.length - 1;
      // strekk-animasjon når aktiv flytter seg
      if (act !== this._lastAct) {
        const dist = this._lastAct != null && this._lastAct >= 0 && act >= 0 ? Math.abs(act - this._lastAct) : 0;
        this._lastAct = act;
        if (dist) { this._dist = dist; this._moving = true; clearTimeout(this._mt); this._mt = setTimeout(() => { this._moving = false; this._syncNav(); }, 260); } // Fiks 52: bare indikatoren, ikke hele navbaren
      }
      const W = c.width || 'std', SZ = rail ? 60 : W === 'kompakt' ? 44 : W === 'full' ? 56 : 50, GAP = W === 'full' ? 14 : W === 'kompakt' ? 4 : 10, PAD = 10;
      // Liquid glass på bunnen (Fiks 3 · 7a): 64 px høy (padding 4, fane 56), ikon 22, navn 11/600, kapsel 56 × én fane
      const gRow = glass && !rail;
      const names = orbit || !!c.show_names || glass, itemH = gRow ? 56 : names ? SZ + (glass ? 16 : 10) : SZ, N_ = items.length;
      const compact = false; // Fiks 70.4: ingen krymping ved scrolling
      let style;
      if (inline) style = rail ? `gap:${GAP}px` : '';
      // Fiks 55 B2: railen sentreres loddrett på dashbordflaten med CSS (fixed: 50 % = visningshøyden, + halve toppen av
      // flaten) – ikke med en målt høyde fra JS, som var gammel etter rotasjon (railen havnet nede i hjørnet og ble kuttet).
      // Høyden er max-content, maks flatens høyde − 32 px; for høy rail scroller internt.
      else if (rail) { const t = Math.max(0, Math.round(geo.top)); style = `left:${geo.left + M.RAIL.gap}px;top:calc(50% + ${t / 2}px);max-height:calc(100% - ${t + 32}px);gap:${GAP}px;transform:translateY(-50%)${AND ? ' translateZ(0)' : ''}`; }
      else style = `left:${geo.left + geo.width / 2}px;width:${Math.round(Math.min(geo.width - 28, 392))}px;transform:translateX(-50%) scale(${compact ? 0.8 : 1}) translateY(${compact ? 8 : 0}px)${AND ? ' translateZ(0)' : ''}`;
      const mv = this._moving && act >= 0, d = Math.min(this._dist || 0, 4);
      // Fiks 67: indikatoren står fast (left/top) og flyttes med transform – translate i % er av egen bredde (= én fane)
      const A_ = Math.max(0, act);
      const indT = (rail ? `translate3d(0,${A_ * (itemH + GAP)}px,0)` : gRow ? `translate3d(${A_ * 100}%,0,0)` : `translate3d(calc(${A_} * (100% - 12px)),0,0)`)
        + (mv ? ` scaleX(${1 + d * 0.12}) scaleY(${1 - d * 0.04})` : '');
      const ind = rail
        ? `top:${PAD}px;left:${PAD}px;width:${SZ}px;height:${itemH}px`
        : gRow ? `top:4px;bottom:4px;left:4px;width:calc((100% - 8px) / ${N_})`
        : `top:5px;bottom:5px;left:8px;width:calc((100% - 28px) / ${N_} + 12px)`;
      const btns = items.map((it, i) => {
        const on = i === act;
        const col = glass ? (on ? (M.theme ? M.theme.accentText(C.pink) : C.pink) : 'var(--ki-glass-fg, #fafafa)') : 'var(--ki-text, var(--gray000,#232323))';
        return `<button class="it${i === open ? ' open' : ''}" data-key="${esc(it.id)}" data-act="go" data-id="${esc(it.id)}" data-haptic="${it.id === '__more' ? 'light' : 'selection'}" title="${esc(it.label + (it.badge ? ' · ' + it.badge : ''))}" aria-label="${esc(it.label)}" style="width:${rail ? SZ + 'px' : 'auto'};height:${itemH}px;gap:${gRow ? 0 : glass ? 3 : 1}px;color:${col};font-weight:${glass ? 600 : 500}">
          ${M.icon(it.icon, gRow ? 22 : rail ? 28 : 27)}
          ${names ? `<span class="nm" style="font-size:${gRow ? 11 : glass ? 13 : 9}px;font-weight:${glass ? 600 : 500};letter-spacing:${glass ? '-0.01em' : '0'}${gRow ? ';margin-top:2px' : ''}">${esc(it.label)}</span>` : ''}
          ${glass ? '' : '<span class="od"></span>'}
          ${it.badge ? '<span class="dot"></span>' : ''}
        </button>`;
      }).join('');
      return `<nav class="nb ${rail ? 'rail' : 'row'} ${glass ? 'glass' : 'white'} ${inline ? 'inline' : ''}" data-nav style="${style}">
        ${glass ? '<span class="gl1"></span><span class="sheen"></span><span class="gl2"></span>' : ''}
        <span class="ind" style="${ind};opacity:${act >= 0 ? 1 : 0};transform:${indT}"></span>
        ${btns}
      </nav>`;
    }

    // 24.5 · «Tilpass»-arket (Hjem v3 · tilpOpen): bunnark i ki-overlay-root (M.overlay – dashbordflaten, aldri over
    // HA-sidebaren; rail-utsparing). 28.8/28.11: toppkant 52 px (Fiks 40), maks 440 px, går til bunnen og dekker navbaren (tilpass: true). Ett kort #3a3a3a r24 med rader
    // (64 px): Tilpass alt · Tilpass Hjem · Tilpass navbar · Tilpass header · Kiosk-modus (På/Av). Trykk lukker arket og
    // åpner editoren (ki-open-editor / M.kioskSheet). Haptic light (én per trykk).
    _tilpassSheet() { return M.tps ? M.tps.open() : this._tilpassSheetV1(); } // Fiks 26.2: Mer → Tilpass åpner Tilpass-senteret (70-tilpass-senter.js)
    _tilpassSheetV1() {
      if (this._tpSheet && !this._tpSheet.closed) return this._tpSheet;
      const kioskOn = () => { const h = this._hass || M.lastHass || {}, e = M.kioskEntity ? M.kioskEntity() : null, st = e && h.states && h.states[e]; return !!(st && st.state === 'on'); };
      // Runde 2: inngangene kommer fra MSH.tp.entries (samme liste i Innstillinger, PC-oversikten og HA-hub-en)
      const SUBF = {
        pc: () => (M.pc && M.pc.mode() === 'pc' ? 'Oversikt for PC' : 'Mobilvisning'),
        kiosk: () => (kioskOn() ? 'På' : 'Av'),
        devices: () => { const n = M.store && M.store.devices ? M.store.devices().filter((d) => d.own > 0).length : 0; return n ? `${n} ${n === 1 ? 'enhet' : 'enheter'} med eget oppsett` : 'Gi nytt navn, nullstill eller slett'; },
      };
      const SHOW = { alt: !!M.openTilpassAlt, home: true, navbar: true, header: true, pc: !!M.pc, kiosk: !!M.kioskSheet, devices: !!(M.store && customElements.get('msh-settings-card')), ha: !!M.ha && ((this._hass || M.lastHass || {}).user || {}).is_admin !== false && ((this._hass || M.lastHass || {}).config || {}).platform !== 'homey' };
      const ROWS = M.tp.entries().filter((e) => SHOW[e[0]]).map(([k, icn, t, sub]) => [k, icn, t, SUBF[k] || sub, true]);
      const html = () => `<div class="tph kt-head">${M.tp.head({ title: 'Tilpass', sub: 'Velg hva du vil endre', done: 'done' })}</div>
        <div class="tpc">${ROWS.map(([k, icn, t, sub]) => `<button class="tpr" data-a="row" data-v="${k}" data-key="tp-${k}"><span class="tpi">${M.icon(icn, 22)}</span><span class="tpx"><b>${esc(t)}</b><i>${esc(typeof sub === 'function' ? sub() : sub)}</i></span>${M.icon('mdi:chevron-right', 22, 'color:var(--ki-text-3, #7f7f7f);flex:none')}</button>`).join('')}</div>`;
      // 28.8/28.11: geometrien (Fiks 40: top 52 px, maks 440 px, bunnforankret over navbaren, radius 38 38 0 0, bunnpadding) kommer fra M.overlay({ tilpass: true })
      const css = `.sh{background:var(--ki-popup, var(--gray050,#282828))}
        ${M.tp.CSS}
        .tph{padding:4px 2px 14px}
        .tpc{display:flex;flex-direction:column;${M.tp.GROUP}overflow:hidden}
        .tpr{${M.tp.ROW}min-height:64px;width:100%;box-sizing:border-box;text-align:left;color:var(--ki-text, #fafafa);border:0;${M.tp.ROW_SEP}}
        .tpr:first-child{box-shadow:none}
        .tpr:active{background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.04*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
        .tpi{width:40px;height:40px;border-radius:20px;flex:none;display:grid;place-items:center;background:var(--ki-surface-2, var(--gray300,#404040));color:var(--ki-text, #fafafa)}
        .tpx{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
        .tpx b{font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
        .tpx i{font-style:normal;font-size:12px;color:var(--ki-text-mid, #979797);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}`;
      const ov = M.overlay({ html: html(), css, maxWidth: 480, guard: 300, tilpass: true, onClose: () => { this._tpSheet = null; } });
      ov.host.setAttribute('data-tilpass', '');
      ov.root.addEventListener('click', (e) => {
        const el = e.target.closest && e.target.closest('[data-a]');
        if (!el) return;
        M.haptic('light');
        ov.close();
        if (el.dataset.a !== 'row') return;
        const k = el.dataset.v;
        if (k === 'alt') return window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: 'tilpass-alt' } }));
        if (k === 'kiosk') return M.kioskSheet && M.kioskSheet(this);
        if (k === 'pc') { const to = M.pc.mode() === 'pc' ? 'mobil' : 'pc'; M.pc.set(to); if (to === 'pc' && !M.pc.wide()) M.toast(kiT('PC-dashbordet vises når skjermen er minst 1100 px bred', 'The PC dashboard shows when the screen is at least 1100 px wide')); return; }
        if (k === 'devices') return this._devicesSheet();
        if (k === 'ha') return M.ha && M.ha.open();
        return window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: k } }));
      });
      this._tpSheet = ov;
      return ov;
    }
    // Fiks 35 · «Enheter»-arket (Mer → Tilpass → Enheter): samme enhetsoversikt som før lå nederst i Innstillinger
    // (msh-settings-card med view: 'devices' – gi nytt navn, nullstill, slett; lagres i ki-store devices.<id>).
    _devicesSheet() {
      if (this._dvSheet && !this._dvSheet.closed) return this._dvSheet;
      const css = `.sh{background:var(--ki-popup, var(--gray050,#282828))}
        ${M.tp.CSS}
        .tph{padding:4px 2px 14px}
        .dvh{font-size:12px;color:var(--ki-text-mid, #979797);padding:0 6px 10px;line-height:1.4}`;
      const html = `<div class="tph kt-head">${M.tp.head({ title: 'Enheter', sub: 'Eget oppsett per enhet', done: 'done' })}</div>
        <div class="dvh">Kamera og Person kan ha eget oppsett per enhet. Alt annet er felles for alle enhetene dine.</div><div class="dvw" data-dv></div>`;
      const ov = M.overlay({ html, css, maxWidth: 480, guard: 300, tilpass: true, onClose: () => { this._dvSheet = null; } });
      ov.host.setAttribute('data-enheter', '');
      const card = document.createElement('msh-settings-card');
      try { card.setConfig({ type: 'custom:msh-settings-card', card_id: 'tilpass-enheter', view: 'devices' }); } catch (e) { /* */ }
      card.hass = this._hass || this.hass || M.lastHass;
      const w = ov.root.querySelector('[data-dv]'); if (w) w.appendChild(card);
      ov.root.addEventListener('click', (e) => {
        const el = e.target.closest && e.target.closest('[data-a="done"]');
        if (!el) return;
        M.haptic('light');
        ov.close();
      });
      this._dvSheet = ov;
      return ov;
    }

    _menuHtml(N, geo) {
      const c = this.config, ic = c.menu_names === false, at = this.ui.menuAt || {};
      const moreIds = (orbitOn() ? [...new Set([...N.bar, ...N.more])] : N.more).filter((id) => !N.hidden.has(id));
      const MC = ['var(--blue,#73b9f2)', 'var(--green,#66d19e)', 'var(--yellow,#f2d26f)', 'var(--purple,#ad99e6)', 'var(--orange,#f2b573)', 'var(--pink,#f285c9)', 'var(--teal,#5fc4c4)', 'var(--red,#f28073)'];
      let n = 0;
      const item = (id, icon, label, color, act, badge, sub) => { const k = n++; const tool = act === 'mtool'; return `<button class="mi ${tool ? 'tool' : ''}" data-act="${act}" data-id="${esc(id)}" title="${esc(label)}" style="--mc:${tool ? '#2a1720' : MC[k % MC.length]};animation-delay:${40 + k * 28}ms"><span class="mic">${M.icon(icon, 21)}</span>${ic ? '' : `<span class="ml">${esc(label)}${tool && sub ? `<small>${esc(sub)}</small>` : ''}</span>`}${badge ? '<span class="mdot"></span>' : ''}${!ic && tool ? `<span class="mchev">${M.icon('mdi:chevron-right', 20)}</span>` : ''}</button>`; };
      const tools = [];
      // Tilpass ligger i Innstillinger (M.ha.tpSection, 69i-ha-app.js) – ikke lenger i Mer-menyen. Uten Innstillinger (ikke admin) beholdes knappen.
      if (c.admin_tools !== false && !(M.ha && M.ha.tpSection && ((this._hass || M.lastHass || {}).user || {}).is_admin !== false)) {
        // Fiks 17.27: verktøyene har samme farge som menypunktene over (glass: #fafafa via .mbox.glass .mi) – bare streken skiller
        // 24.5: én «Tilpass»-knapp (arket med Tilpass alt · Hjem · navbar · header · Kiosk-modus).
        // Del 44: verktøy-raden under streken er bare snarveier – aldri prikk/badge/teller (Hjem v3 menuTools).
        tools.push(item('__tilpass', 'tune', 'Tilpass', '', 'mtool', false, 'Hjem, navbar, header og mer'));
      }
      const list = moreIds.map((id) => { const [icon, label] = catOf(N, id); return item(id, icon, label, 'var(--ki-text, var(--gray000,#232323))', 'go', this._badge(N, id)); }).join('');
      // Fiks 19.9: bunn-navbar med mini-spiller → menyen løftes over mini-spilleren (målt høyde + 10) og max-height minskes like mye
      const lift = !geo.rail && this._mShow ? (this._mHm || 64) + 10 : 0;
      let pos;
      if (geo.rail) pos = `left:${Math.round(at.right != null ? at.right + 8 : geo.left + 106)}px;bottom:${Math.round(at.bottom != null ? window.innerHeight - at.bottom : 40)}px;transform:scale(1.15);transform-origin:left bottom`;
      else if (ic) pos = `left:${Math.round(at.cx || geo.left + geo.width / 2)}px;bottom:${Math.round(window.innerHeight - (at.top || window.innerHeight - 90) + 14 + lift)}px;transform:translateX(-50%)`;
      else pos = `right:${Math.round(Math.max(12, window.innerWidth - (at.right || geo.left + geo.width / 2 + 198) - 6))}px;bottom:${Math.round(window.innerHeight - (at.top || window.innerHeight - 90) + 14 + lift)}px`;
      // Navbaren utvides: panelet har navbarens bredde, flate og radius, ligger bak navbar-knappene og glir opp fra dem.
      // Mini-spilleren skjules mens panelet er åpent. Gjelder bunn-navbar (ikke rail og ikke ren ikonmeny).
      const navEl = this._portal && this._portal.shadowRoot && this._portal.shadowRoot.querySelector('[data-nav]'), NR = navEl && navEl.getBoundingClientRect();
      const exp = !geo.rail && !ic && NR && NR.width;
      if (exp) { at.navH = NR.height; pos = `left:${Math.round(NR.left)}px;width:${Math.round(NR.width)}px;bottom:${Math.round(window.innerHeight - NR.bottom)}px`; }
      // bakteppet tar ikke imot trykk de første 300 ms (trykket som åpnet menyen skal ikke lukke den igjen)
      const guard = Date.now() - (this._menuT || 0) < 300;
      return `<div class="mbg" data-act="mclose" data-haptic="off" style="pointer-events:${guard ? 'none' : 'auto'}"></div>
        <div class="mpos${exp ? ' exp' : ''}" style="${pos}">${exp ? `<style>nav.nb{z-index:27!important}.mini{opacity:0!important;pointer-events:none!important;transition:opacity .2s!important}.mbox.exp{--nbg:${at.navBg || 'var(--ki-surface,#e6e6e6)'};--nc:${at.navC || 'var(--ki-text,#232323)'};border-radius:${at.navR || '32px'};padding-bottom:${Math.round(at.navH + 10)}px!important}</style>` : ''}<div class="mbox ${ic ? 'ic' : ''} ${exp ? 'exp' : ''} ${c.style === 'glass' ? 'glass' : ''}" data-menu${lift ? ` style="max-height:calc(100vh - ${120 + lift}px)"` : geo.rail ? ` style="max-height:${Math.max(160, Math.floor(((at.bottom != null ? at.bottom : window.innerHeight - 40) - 12) / 1.15))}px"` : ''}>
          ${ic ? '' : `<div class="mh"><b>Mer</b><span>${moreIds.length}</span></div>`}${list}${list && tools.length ? '<div class="sep"></div>' : ''}${tools.join('')}
        </div></div>`;
    }

    render() {
      homeyIcons();
      const c = this.config, N = norm(c);
      this._syncGlass();
      this.s('zone.__msh_navbar'); // fast avhengighet: rendres kun når badge-entiteter endres
      const R = this._dash(), rail = this._wide(R.width);
      const geo = { left: R.left, top: R.top, width: R.width, height: R.height, rail }; // fiks 18.7/19.11: ingen zoom
      if (this._inline) {
        if (this._portal) { this._portal.remove(); this._portal = null; }
        this._reserve(null);
        const n = N.bar.filter((id) => !N.hidden.has(id)).length;
        return `<div class="pv"><div class="pvh">${M.icon('mdi:dock-bottom', 18)}<span>Navbar · ${n} knapper + Mer · ${rail ? 'rail til venstre' : 'bunn'} (flytende utenfor redigering)</span></div>${this._navHtml(N, { ...geo, rail: false }, true)}</div>`;
      }
      if (M.pc && M.pc.active()) { this._hidePortal(); return ''; } // Fiks 64: ingen navbar i PC-dashbordet
      if (!this._active()) {
        if (this._keepPortal()) return '<slot name="nav"></slot>'; // Fiks 55 B2: midlertidig uten layout – navbaren står urørt
        this._hidePortal(); return '';
      }
      this._renderPortal(N, geo);
      return '<slot name="nav"></slot>';
    }

    _renderPortal(N, geo) {
      this._geoNav = geo; // Fiks 52: _syncNav bruker samme geometri
      // Avstand fra bunnen (mobil): CSS-variabel på dokumentet – Hjem sin bunnmarg følger den
      // Fiks 18.6: per enhet (MSH.navBottom – egen verdi eller enhetens standard), uten effekt som rail
      const off = geo.rail ? 0 : M.navBottom();
      if (document.documentElement.style.getPropertyValue('--ki-nav-bottom') !== off + 'px') document.documentElement.style.setProperty('--ki-nav-bottom', off + 'px');
      if (!this._portal) {
        const p = document.createElement('div');
        p.className = 'msh-navbar-portal';
        p.attachShadow({ mode: 'open' });
        p.slot = 'nav';
        const sr = p.shadowRoot;
        sr.addEventListener('click', (e) => {
          const path = e.composedPath();
          let el = null;
          for (const n of path) { if (n === sr) break; if (n.matches && n.matches('[data-act]')) { el = n; break; } }
          if (!el) return;
          e.stopPropagation(); // ikke la kortets egen klikk-lytter (portalen er slottet inn i kortet) håndtere det én gang til
          // Trykk på knappen til åpen popup lukker den (Fiks 4 · 1) → én haptic('light')
          const h = el.dataset.act === 'go' && this._isOpen(el.dataset.id) ? 'light' : el.getAttribute('data-haptic');
          // Fiks 52: knapp/menypunkt som åpner en popup → haptic ETTER at menyen er lukket og hashen satt (_goPopup).
          // Kom det allerede en haptic for dette trykket (glass-slipp, < 40 ms) → ingen ny.
          if (el.dataset.act === 'go' && el.dataset.id !== '__more' && !this._isOpen(el.dataset.id)) this._goHap = h === 'off' || (M.hapticAge && M.hapticAge() < 40) ? 'off' : h || 'light';
          else if (h !== 'off') M.haptic(h || 'light');
          this.onAction(el.dataset.act, el, e);
          this._goHap = null;
        });
        this._miniBind(sr);
        this._portal = p;
        this._pFirst = true;
      }
      // Fiks 25.2: alltid direkte i document.body – inni kortet ble position: fixed relativt til en forelder med
      // transform/filter/contain (panel-visning, Bubble, temaets backdrop-filter), og sjekken kom ikke etter senere endringer
      this._railVars(geo.rail, geo);
      const parent = document.body;
      if (this._portal.parentNode !== parent) parent.appendChild(this._portal);
      const fast = this.config.dock === 'fast';
      this._portal.toggleAttribute('data-dock-fast', fast);
      // Fiks 68: iOS – navbaren står nede ved hjem-streken som Apples flytende fanelinje (~24 pt fra kanten på iPhone,
      // var 46 pt): bare safe area minus 14 px (min. 8 px) – iPhone SE uten hjem-strek får 8 px
      const ios = M.deviceInfo && /^iP(hone|ad)OS$|^iOS$/.test(M.deviceInfo().os);
      const safe = fast ? '0px' : ios ? 'max(8px, calc(env(safe-area-inset-bottom, 0px) - 14px))' : 'env(safe-area-inset-bottom, 0px)';
      if (document.documentElement.style.getPropertyValue('--ki-nav-safe') !== safe) document.documentElement.style.setProperty('--ki-nav-safe', safe);
      this._portal.toggleAttribute('data-ring', location.hash === '#ringeklokke'); // 19.17: navbar og mini-spiller skjules (#ringeklokke)
      this._syncHide(); // Fiks 57 C: glir ut mens en popup i hide_in_popups er åpen (standard #vaer)
      this._portal.toggleAttribute('data-sheet', !!(M.sheetOpen && M.sheetOpen())); // 26.16
      this._portal.toggleAttribute('data-kart', location.hash === '#kart'); // 20.22: mini-spilleren skjules, navbaren vises over kartet
      this._tcUsed = false; // settes av _tCol når mini-spilleren plasseres over fliskolonnen
      const mc = miniCfg(this.config), mini = mc.on !== false && (!orbitOn() || M.orbitTab === 'overview') ? this._miniHtml(geo, mc) : ''; // Fiks 17.26
      if (!mini) this._mShow = false;
      // Fiks 54 A2: navbaren, mini-spilleren og «Mer»-menyen er tre søsken-seksjoner (display: contents) som tegnes HVER
      // FOR SEG, og bare når deres egen HTML er endret. En hass-oppdatering for media, miniIdx/sveip eller tidtakeren i
      // mini-spilleren rører derfor aldri navbar-noden (før: morph av hele portalen ved hver media-oppdatering, også
      // navbaren – opptaket viste navbaren borte i enkeltrammer, også utenom sveip). innerHTML brukes bare ved første
      // tegning av portalen, aldri på navbaren etterpå.
      const sr0 = this._portal.shadowRoot;
      const css = `${PORTAL_CSS}${(M.perf && M.perf.CSS) || ''}${M.perf && M.perf.android ? ANDROID_CSS : ''}${HIDE_CSS}${M.perf && M.perf.android ? HIDE_AND_CSS : ''}`;
      const navH = this._navHtml(N, geo, false), menuH = this.ui.menu ? this._menuHtml(N, geo) : '';
      if (this._pFirst) {
        sr0.innerHTML = `<style>${css}</style><div class="pnav" data-sec="nav" style="display:contents">${navH}</div><div class="pmini" data-sec="mini" style="display:contents">${mini}</div><div class="pmenu" data-sec="menu" style="display:contents">${menuH}</div>`;
        this._pFirst = false;
        this._pSec = { css, nav: navH, mini, menu: menuH };
        this._navRenders = (this._navRenders || 0) + 1;
      } else {
        const P = this._pSec || (this._pSec = {}), sec = (k) => [...sr0.children].find((n) => n.dataset && n.dataset.sec === k); // (:scope virker ikke i ShadowRoot)
        if (P.css !== css) { const st = [...sr0.children].find((n) => n.localName === 'style'); if (st) st.textContent = css; P.css = css; }
        if (P.nav !== navH) { const el = sec('nav'); if (el) M.morph(el, navH); P.nav = navH; this._navRenders = (this._navRenders || 0) + 1; }
        if (P.mini !== mini) { const el = sec('mini'); if (el) M.morph(el, mini); P.mini = mini; }
        if (P.menu !== menuH) { const el = sec('menu'); if (el) M.morph(el, menuH); P.menu = menuH; }
      }
      if (AND) this._miniArtSync(sr0);
      const nav = sr0.querySelector('[data-nav]');
      // Fiks 55 B2: bunn ↔ rail = klassebytte på SAMME <nav> (morph), aldri ny node. Ingen transform-overgang i byttet
      // (den gled ellers på tvers av skjermen i 0,55 s) – navbaren står straks på sin nye plass.
      if (nav && this._railWas != null && this._railWas !== !!geo.rail) {
        nav.style.transition = 'none';
        requestAnimationFrame(() => requestAnimationFrame(() => { if (nav.isConnected) nav.style.transition = ''; }));
      }
      this._railWas = !!geo.rail;
      const glassOn = () => this.config.style === 'glass';
      if (nav && !nav.__b) {
        nav.__b = true;
        M.glassDrag(nav, { enabled: glassOn, tap: false });
        nav.addEventListener('pointermove', (e) => {
          if (!glassOn() || e.pointerType === 'touch') return;
          const r = nav.getBoundingClientRect(), sh = nav.querySelector('.sheen');
          if (sh) { sh.style.setProperty('--lx', ((e.clientX - r.left) / r.width) * 100 + '%'); sh.style.opacity = '1'; }
        });
        nav.addEventListener('pointerleave', () => { const sh = nav.querySelector('.sheen'); if (sh) sh.style.opacity = '0'; });
        this._navReorder(nav); // Fiks 19.9
      }
      const mb = this._portal.shadowRoot.querySelector('[data-menu]');
      // Fiks 22.6: glass-draget i menyen er av mens et ikon holdes/flyttes (dataset.glassDragOff) – trykket går alltid til knappen
      if (mb && !mb.__b) { mb.__b = true; M.glassDrag(mb, { enabled: () => glassOn() && mb.dataset.glassDragOff !== '1', tap: false }); this._menuReorder(mb); }
      // plass til innholdet (designet: padding-bottom 120 på mobil, padding-left 108–120 på bred)
      // Ytelse (oppstart): målingen kjøres i en egen oppgave rett etter malingen (layouten er da ferdig) – ikke i neste rAF,
      // der den kom etter delkortenes tegning og tvang layout av hele Hjem midt i rammen. (Ikke ResizeObserver: skrivingen
      // av --ki-nav-h o.l. endrer størrelsen på grunnere observerte elementer → «ResizeObserver loop»-feil.)
      setTimeout(() => {
        if (!nav || !nav.isConnected) return;
        const r = unT(nav, nav.getBoundingClientRect()); // 57 C: plassen måles uten skjul-forskyvningen
        // popupenes bunnluft (MSH.popupBottomPad): faktisk høyde på bunn-navbaren, 0 som rail
        M.setNavVars(geo.rail ? 0 : Math.round(r.height));
        if (!geo.rail && !this.ui.compact) this._navH = Math.round(r.height);
        // Mini-spilleren (17.26): --ki-mini-h = høyden den tar over navbaren (0 når skjult), og plass i bunnen av dashbordet
        const mEl = this._mShow && this._portal && this._portal.shadowRoot.querySelector('[data-mini]'), ds = document.documentElement.style;
        // Fiks 19.9: mini-spillerens høyde måles live (ResizeObserver) – «Mer»-menyen løftes like mye
        if (mEl && window.ResizeObserver && this._mROel !== mEl) {
          if (this._mRO) this._mRO.disconnect();
          this._mRO = new ResizeObserver(() => { const hh = mEl.offsetHeight; if (hh && hh !== this._mHm) { this._mHm = hh; if (this.ui.menu) this._schedule(true); } });
          this._mRO.observe(mEl); this._mROel = mEl;
        }
        if (mEl && mEl.offsetHeight) this._mHm = mEl.offsetHeight;
        const mH = mEl ? (this._mHm || 64) + 10 : 0;
        if (ds.getPropertyValue('--ki-mini-h') !== mH + 'px') ds.setProperty('--ki-mini-h', mH + 'px');
        if (mEl) { const sw = mEl.querySelector('.msw'), L = this._mLast || [], i = L.indexOf(this._mCur); if (sw && i >= 0 && sw.clientWidth && Math.round(sw.scrollLeft / sw.clientWidth) !== i) sw.scrollLeft = i * sw.clientWidth; }
        this._measureOcc(); // Fiks 23.3
        if (geo.rail) this._reserve({ left: Math.round(r.right - geo.left + 16), bottom: mH ? mH + 16 : null });
        else this._reserve({ bottom: Math.round(geo.top + geo.height - r.top + 16) + mH });
      }, 0);
    }

    // Fiks 57 C (erstatter 28.4 / 55 A1 / 56 I): hashen er i hide_in_popups → data-hidden + aria-hidden på portalen (navbar
    // og mini-spiller), ellers fjernet. Kalles fra hashchange/location-changed/popstate (straks – samme bilde som Bubble
    // begynner å åpne/lukke popupen, også på Android: ingen venting på at popupen har satt seg) og fra tegningen. Bare
    // attributter – ingen ny tegning. Listen endret (config) → window-event 'ki-nav-hide' (Vær legger om bunnluften).
    _hideList() { return hideListOf(this._rawConfig || this._config); }
    _syncHide() {
      const L = this._hideList(), sig = L.join(',');
      if (sig !== this._hSig) { const first = this._hSig === undefined; this._hSig = sig; if (!first) window.dispatchEvent(new CustomEvent('ki-nav-hide', { detail: { list: L } })); }
      if (!this._portal) return;
      const hh = hideHash(location.hash);
      // Fiks 60.2: #vaer skjuler navbaren bare når værscenen vises (ikke på Android / med stilen «Klassisk»)
      this._hFade(!this._inline && L.includes(hh) && !(hh === '#vaer' && M.vaerScene && !M.vaerScene()));
    }
    _syncVaer() { this._syncHide(); } // gammelt navn (48-vaer.js før 57)
    _hFade(on) {
      const P = this._portal;
      if (!P || P.hasAttribute('data-hidden') === on) return;
      P.setAttribute('data-hfade', ''); // overgangen leses fra stilen ETTER byttet → ingen tvungen layout her
      P.toggleAttribute('data-hidden', on);
      if (on) P.setAttribute('aria-hidden', 'true'); else P.removeAttribute('aria-hidden');
      clearTimeout(this._hfT);
      this._hfT = setTimeout(() => { const Q = this._portal; if (!Q) return; Q.removeAttribute('data-hfade'); this._measureOcc(); }, 240);
    }
    // Fiks 23.3: navbaren måler seg selv (ResizeObserver på <nav> + resize/orientering via _schedule) → MSH.setNavOcc
    _measureOcc() {
      const sr = this._portal && this._portal.shadowRoot, nav = sr && sr.querySelector('[data-nav]');
      if (!nav || !nav.isConnected) { M.setNavOcc(null, this._dEl); return; }
      if (window.ResizeObserver && this._occROel !== nav) {
        if (this._occRO) this._occRO.disconnect();
        this._occRO = new ResizeObserver(() => this._measureOcc());
        this._occRO.observe(nav); this._occROel = nav;
      }
      const D = M.rectOf(this._dEl), n = unT(nav, nav.getBoundingClientRect()); // 57 C: uten skjul-forskyvningen (translate)
      let r = { left: n.left, top: n.top, right: n.right, bottom: n.bottom, width: n.width, height: n.height };
      const hid = this._portal && (this._portal.hasAttribute('data-kart') || this._portal.hasAttribute('data-ring') || this._portal.hasAttribute('data-hidden')); // mini-spilleren er skjult i #kart/#ringeklokke/hide_in_popups
      const mEl = this._mShow && !hid && sr.querySelector('[data-mini]');
      if (mEl && n.width >= n.height) { const m = mEl.getBoundingClientRect(); if (m.height && m.top < r.top) { r.top = m.top; r.height = r.bottom - r.top; } }
      M.setNavOcc(M.navOccFrom(r, D), this._dEl);
    }

    /* ---------------- Fiks 19.9: hold og dra for å omorganisere ikonene i navbaren (som faner i Lys, TABORD) */
    // Hold 420 ms på et ikon → haptic medium, ikonet løftes (scale 1.12, lys flate + skygge) og følger fingeren langs navbaren
    // (x i bunn-navbar, y i rail). Slipp → ny rekkefølge i config.bar (samme felt som «Tilpass navbar»), haptic success,
    // klikket etter slipp spises (350 ms). > 8 px bevegelse før holdet er ferdig = vanlig trykk/scroll. «…» flyttes ikke;
    // skjulte ikoner beholder plassen sin i config. Under draget: glass-dra av (dataset.glassDragOff), _busy (ingen render).
    _navReorder(nav) {
      let st = null, swallow = 0;
      const items = () => Array.from(nav.querySelectorAll('.it')).filter((b) => b.dataset.id && b.dataset.id !== '__more');
      const axis = () => (nav.classList.contains('rail') ? 'y' : 'x');
      const ctr = (r, ax) => (ax === 'x' ? r.left + r.width / 2 : r.top + r.height / 2);
      const clear = () => { clearTimeout(st && st.t); window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
      const begin = () => {
        const its = items(), i = its.indexOf(st.el);
        if (i < 0) { clear(); st = null; return; }
        st.on = true; st.ax = axis(); st.its = its; st.i = i; st.to = i;
        st.c = its.map((b) => ctr(b.getBoundingClientRect(), st.ax));
        this._busy = true;
        nav.dataset.glassDragOff = '1';
        nav.classList.add('reord');
        st.el.classList.add('lift');
        // glass-trykket (additiv scale 1.07 fra MSH sin trykk-animasjon) skal ikke komme i tillegg til løftet (ble 1.2)
        try { st.el.getAnimations().forEach((a) => a.cancel()); } catch (e) { /* */ }
        st.el.style.transform = 'scale(1.12)';
        M.haptic('medium');
      };
      const mv = (e) => {
        if (!st || e.pointerId !== st.id) return;
        const dx = e.clientX - st.x, dy = e.clientY - st.y;
        if (!st.on) { if (Math.hypot(dx, dy) > 8) { clear(); st = null; } return; }
        e.stopPropagation(); if (e.cancelable) e.preventDefault();
        const d = st.ax === 'x' ? dx : dy, p = st.c[st.i] + d;
        let to = 0;
        st.c.forEach((c, j) => { if (j !== st.i && c < p) to++; });
        if (to !== st.to) { st.to = to; M.haptic('selection'); }
        st.its.forEach((b, j) => {
          if (j === st.i) { b.style.transform = `translate${st.ax.toUpperCase()}(${d}px) scale(1.12)`; return; }
          let k = j;
          if (st.i < st.to && j > st.i && j <= st.to) k = j - 1;
          else if (st.i > st.to && j < st.i && j >= st.to) k = j + 1;
          b.style.transform = k !== j ? `translate${st.ax.toUpperCase()}(${st.c[k] - st.c[j]}px)` : '';
        });
      };
      const up = (e) => {
        if (!st || (e.pointerId != null && e.pointerId !== st.id)) return;
        const s0 = st; st = null; clear();
        if (!s0.on) return;
        e.stopPropagation();
        swallow = Date.now();
        // Fiks 30.3: hold og slipp uten å flytte → hold_action (når den er satt)
        const hAct = e.type !== 'pointercancel' && s0.to === s0.i ? holdOf(norm(this.config), s0.el.dataset.id) : null;
        s0.its.forEach((b) => { b.style.transform = ''; b.classList.remove('lift'); });
        nav.classList.remove('reord');
        delete nav.dataset.glassDragOff;
        this._busy = false;
        const ids = s0.its.map((b) => b.dataset.id), [mvd] = ids.splice(s0.i, 1);
        ids.splice(s0.to, 0, mvd);
        if (e.type !== 'pointercancel' && s0.to !== s0.i) {
          M.haptic('success');
          const N = norm(this.config), bar = [...N.bar], pos = bar.map((id, j) => (N.hidden.has(id) ? -1 : j)).filter((j) => j >= 0);
          pos.forEach((j, k) => { if (ids[k] != null) bar[j] = ids[k]; }); // skjulte beholder plassen sin
          this._saveBar(bar);
        } else { this._schedule(true); if (hAct && M.tap) M.tap.run(this, hAct); }
      };
      nav.addEventListener('pointerdown', (e) => {
        if (e.button || st || this._inline || orbitOn()) return;
        const el = e.composedPath().find((n) => n.classList && n.classList.contains('it'));
        if (!el || !el.dataset.id || el.dataset.id === '__more') return;
        st = { el, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
        st.t = setTimeout(() => { if (st && st.el === el) begin(); }, 420);
        window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
      });
      nav.addEventListener('touchmove', (e) => { if (st && st.on) { e.stopPropagation(); if (e.cancelable) e.preventDefault(); } }, { passive: false });
      nav.addEventListener('contextmenu', (e) => e.preventDefault());
      nav.addEventListener('click', (e) => { if (Date.now() - swallow < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
    }
    /* ---------------- Fiks 22.6: «Mer»-menyen – hold 380 ms og dra for å flytte et ikon (som i navbaren, 19.9) */
    // Bare punktene over streken (data-act="go"); verktøyene under står fast. Aksen bestemmes av ikonenes plassering
    // (loddrett i vanlig meny/rail, vannrett når de ligger på rad). Haptic medium ved start, light ved slipp; rekkefølgen
    // lagres i config.more (skjulte beholder plassen sin). > 8 px før holdet = ingen drag; klikket etter et drag spises (350 ms).
    _menuReorder(mb) {
      let st = null, swallow = 0;
      const items = () => Array.from(mb.querySelectorAll('.mi[data-act="go"]')).filter((b) => b.dataset.id);
      const ctr = (r, ax) => (ax === 'x' ? r.left + r.width / 2 : r.top + r.height / 2);
      const clear = () => { clearTimeout(st && st.t); window.removeEventListener('pointermove', mv, true); window.removeEventListener('pointerup', up, true); window.removeEventListener('pointercancel', up, true); };
      const begin = () => {
        const its = items(), i = its.indexOf(st.el);
        if (i < 0 || !mb.isConnected) { clear(); delete mb.dataset.glassDragOff; st = null; return; }
        const rs = its.map((b) => b.getBoundingClientRect()), a = rs[0], z = rs[rs.length - 1];
        st.on = true; st.ax = rs.length > 1 && Math.abs(z.left - a.left) > Math.abs(z.top - a.top) ? 'x' : 'y'; st.its = its; st.i = i; st.to = i;
        st.c = rs.map((r) => ctr(r, st.ax));
        this._busy = true;
        mb.classList.add('reord');
        st.el.classList.add('lift');
        try { st.el.getAnimations().forEach((a) => a.cancel()); } catch (e) { /* */ } // ikke glass-trykket i tillegg (ble 1.16)
        st.el.style.transform = 'scale(1.08)';
        M.haptic('medium');
      };
      const mv = (e) => {
        if (!st || e.pointerId !== st.id) return;
        e.stopPropagation();
        const dx = e.clientX - st.x, dy = e.clientY - st.y;
        if (!st.on) { if (Math.hypot(dx, dy) > 8) { clear(); delete mb.dataset.glassDragOff; st = null; } return; }
        if (e.cancelable) e.preventDefault();
        const d = st.ax === 'x' ? dx : dy, p = st.c[st.i] + d;
        let to = 0;
        st.c.forEach((c, j) => { if (j !== st.i && c < p) to++; });
        if (to !== st.to) { st.to = to; M.haptic('selection'); }
        const T = st.ax.toUpperCase();
        st.its.forEach((b, j) => {
          if (j === st.i) { b.style.transform = `translate${T}(${d}px) scale(1.08)`; return; }
          let k = j;
          if (st.i < st.to && j > st.i && j <= st.to) k = j - 1;
          else if (st.i > st.to && j < st.i && j >= st.to) k = j + 1;
          b.style.transform = k !== j ? `translate${T}(${st.c[k] - st.c[j]}px)` : '';
        });
      };
      const up = (e) => {
        if (!st || (e.pointerId != null && e.pointerId !== st.id)) return;
        const s0 = st; st = null; clear();
        delete mb.dataset.glassDragOff;
        if (!s0.on) return;
        e.stopPropagation();
        swallow = this._mrSwallow = Date.now();
        s0.its.forEach((b) => { b.style.transform = ''; b.classList.remove('lift'); });
        mb.classList.remove('reord');
        this._busy = false;
        const ids = s0.its.map((b) => b.dataset.id), [mvd] = ids.splice(s0.i, 1);
        ids.splice(s0.to, 0, mvd);
        if (e.type === 'pointercancel') return this._schedule(true);
        M.haptic('light');
        if (s0.to === s0.i) return this._schedule(true);
        const N = norm(this.config), more = [...N.more], pos = more.map((id, j) => (N.hidden.has(id) ? -1 : j)).filter((j) => j >= 0);
        pos.forEach((j, k) => { if (ids[k] != null) more[j] = ids[k]; }); // skjulte beholder plassen sin (bakerst)
        this._saveBar(more, 'more');
      };
      mb.addEventListener('pointerdown', (e) => {
        e.stopPropagation();
        if (e.button || st || this._inline || orbitOn()) return;
        const el = e.composedPath().find((n) => n.classList && n.classList.contains('mi'));
        if (!el || el.dataset.act !== 'go' || !el.dataset.id) return;
        st = { el, id: e.pointerId, x: e.clientX, y: e.clientY, on: false };
        mb.dataset.glassDragOff = '1'; // glass-draget tar verken trykket eller holdet
        st.t = setTimeout(() => { if (st && st.el === el) begin(); }, 380);
        window.addEventListener('pointermove', mv, true); window.addEventListener('pointerup', up, true); window.addEventListener('pointercancel', up, true);
      });
      ['touchstart', 'touchmove'].forEach((t) => mb.addEventListener(t, (e) => { e.stopPropagation(); if (t === 'touchmove' && st && st.on && e.cancelable) e.preventDefault(); }, { passive: t === 'touchstart' }));
      mb.addEventListener('contextmenu', (e) => e.preventDefault());
      // klikket etter slipp spises – også når fingeren slippes utenfor menyen (bakteppet ville ellers lukket den)
      const root = mb.getRootNode();
      if (root && !root.__mshMr) { root.__mshMr = true; root.addEventListener('click', (e) => { if (Date.now() - (this._mrSwallow || 0) < 350) { e.stopPropagation(); e.preventDefault(); } }, true); }
      mb.addEventListener('click', (e) => { if (Date.now() - swallow < 350) { e.stopPropagation(); e.preventDefault(); } }, true);
    }
    // Lagre ny rekkefølge i config.bar (ki-store via MSH.saveCardConfig – samme config som «Tilpass navbar»); key 'more' = Mer-menyen (22.6)
    _saveBar(bar, key = 'bar') { return this._saveKeys({ [key]: bar }); }
    _saveKeys(patch) {
      const old = this._rawConfig || this.config || {}, next = { ...old, ...patch };
      delete next.__eff;
      this.setConfig(M.store ? { ...next, __eff: 1 } : next); // lokalt først (som MSH.applyLive), ki-store-lagringen følger
      try { const r = M.saveCardConfig(this.hass, old, next); if (r && r.catch) r.catch((err) => console.error('msh-navbar-card', 'lagring feilet', err)); return r; } catch (err) { console.error('msh-navbar-card', err); }
      return null;
    }

    /* ---------------- mini-spiller (Fiks 17.26): eget lag i portalen (aldri inni en popup), over bunn-navbaren / nederst (rail) */
    // Spillere som skal vises: den som spiller først, deretter sist brukt. Av → ingen avhengigheter (ingen lyttere).
    _miniList(m) {
      const h = this.hass;
      if (!h || !h.states) return [];
      const mb = M.__mediaBus && M.__mediaBus['#media'];
      let ids = Array.isArray(m.players) && m.players.length ? m.players.filter((id) => h.states[id])
        : M.mediaPlayers ? M.mediaPlayers(h, (mb && mb.cfg) || NOCFG).all.map((p) => p.id) : M.all(h, 'media_player');
      ids.forEach((id) => this.s(id));
      // Fiks 50 A: spillere fjernet med sveip (per entity_id) – tilbake ved ny media_content_id eller idle/off → playing
      const gone = mGone.get();
      if (gone) {
        let dirty = false;
        Object.keys(gone).forEach((id) => {
          const s = h.states[id], o = gone[id] || {};
          if (!s) return;
          const cid = mCid(s);
          if ((s.state === 'playing' && !/^(playing|paused|buffering)$/.test(o.st || '')) || (cid && cid !== o.cid)) { delete gone[id]; dirty = true; }
          else if (s.state !== o.st) { gone[id] = { ...o, st: s.state }; dirty = true; }
        });
        if (dirty) mGone.set(gone);
        ids = ids.filter((id) => !gone[id]);
      }
      const st = (id) => (h.states[id] || {}).state, t = (id) => Date.parse((h.states[id] || {}).last_changed) || 0, now = Date.now();
      const sort = (L) => L.sort((a, b) => (st(b) === 'playing') - (st(a) === 'playing') || t(b) - t(a));
      // Hold på pause skjulte mini-spilleren: tilbake når en spiller går til playing fra en annen tilstand eller får nytt spor
      const hid = mStore.get();
      if (hid && hid.s) {
        let reset = false, dirty = false;
        ids.forEach((id) => {
          const s = h.states[id], o = hid.s[id];
          if (!s) return;
          if (!o) { hid.s[id] = { st: s.state, sig: mSig(s) }; dirty = true; return; }
          if ((s.state === 'playing' && o.st !== 'playing') || (mSig(s) !== o.sig && mSig(s) !== '|')) reset = true;
          else if (s.state !== o.st) { o.st = s.state; dirty = true; }
        });
        if (reset) mStore.set(null); else if (dirty) mStore.set(hid);
        if (!reset) return [];
      }
      clearTimeout(this._mExp);
      let live;
      if (m.cond === 'entity') {
        const e = m.entity && h.states[m.entity];
        if (m.entity) this.s(m.entity);
        if (!mStateOk(m.state, e)) return [];
      }
      live = ids.filter((id) => st(id) === 'playing' || (st(id) === 'paused' && now - t(id) < 600000));
      // «Noe spiller»: pause teller i 10 min – render på nytt når den går ut
      const exp = ids.filter((id) => st(id) === 'paused' && now - t(id) < 600000).map((id) => 600000 - (now - t(id)));
      if (exp.length) { clearTimeout(this._mPauseT); this._mPauseT = setTimeout(() => this._schedule(true), Math.min(...exp) + 100); } // 60.5: egen timer – overskrev før den utvidede spilleren (_mExp)
      if (live.length || m.cond === 'playing') return sort(live);
      const last = sort(ids.filter((id) => !/^(unavailable|unknown)$/.test(st(id) || 'unavailable')))[0];
      return last ? [last] : [];
    }
    _miniHtml(geo, m) {
      const h = this.hass, glass = this.config.style === 'glass';
      let L = this._miniList(m);
      const popHide = (mHidePopOn(m) && mPopOpen()) || (m.hide_in_rooms !== false && mRoomOpen()); // Fiks 20.16: dekker også Media · Fiks 68: aldri i rom-popups
      // Bubble setter .is-popup-opened litt etter hash-byttet: én ny sjekk per hash (ingen polling)
      if (mHidePopOn(m) && !popHide && location.hash && this._mPopT !== location.hash) { this._mPopT = location.hash; setTimeout(() => this._schedule(true), 450); }
      const show = L.length > 0 && !popHide && !this._mGone && !(m.hide_in_media !== false && location.hash === '#media');
      if (L.length) this._mLast = L; else L = (this._mLast || []).filter((id) => h.states[id]); // behold innholdet mens den glir ut
      this._mShow = show;
      if (!L.length) return '';
      // Fiks 20.19: ved innlasting, retur fra bakgrunn og når spilleren dukker opp igjen står den på første spiller som spiller
      // (listen er sortert: spiller først, så sist endret). Posisjonen lagres bare i minnet.
      if (!this._mVis) {
        this._mVis = (e) => { if (document.visibilityState === 'hidden') { this._mHid = true; return; } if ((e.type === 'pageshow' && e.persisted) || this._mHid) { this._mHid = false; this._mFresh = true; this._schedule(true); } };
        document.addEventListener('visibilitychange', this._mVis); window.addEventListener('pageshow', this._mVis);
      }
      // Fiks 54 · Android: rekkefølgen i raden står fast mens mini-spilleren vises (sortering etter last_changed ville
      // flyttet kortene under fingeren); ny innlasting / retur / ny visning sorterer på nytt (20.19).
      if (AND && show && this._mFresh === false && this._mOrd) { const o = this._mOrd.filter((id) => L.includes(id)); L = o.concat(L.filter((id) => !o.includes(id))); }
      if (AND) { this._mOrd = L.slice(); this._mLast = L; }
      if (this._mFresh !== false || !show) { if (show) { this._mCur = L[0]; this._mFresh = false; } else this._mFresh = true; }
      if (!L.includes(this._mCur)) this._mCur = L[0];
      // Fiks 22.8: utvidet kort lukkes når mini-spilleren skjules eller en annen spiller velges; teller hvert sekund bare mens utvidet + playing
      if (this._mExp && (!show || this._mExp !== this._mCur || !L.includes(this._mExp))) this._mExp = null;
      const xs = this._mExp && h.states[this._mExp], tick = !!(xs && xs.state === 'playing');
      if (tick && !this._mTick) this._mTick = setInterval(() => { if (!this._busy) this._schedule(true); }, 1000);
      else if (!tick && this._mTick) { clearInterval(this._mTick); this._mTick = null; }
      const ci = Math.max(0, L.indexOf(this._mCur));
      const W = Math.round(Math.min(geo.width - 28, 392));
      let pos;
      if (geo.rail) {
        // Fiks 18.4/18.8: nederst til høyre, nøyaktig over høyre fliskolonne i Hjem (målt av msh-hjem-faner-card → M.hjemTCol)
        // Fiks 55 B2: alltid til høyre for railen og innenfor flaten (en gammel måling etter rotasjon kan ligge utenfor)
        const T0 = this._tCol(geo), lo = Math.round(geo.left + M.railPad()), hi = Math.round(geo.left + geo.width - 8);
        const tl = Math.max(lo, Math.min(T0.left, hi - 200)), T = { left: tl, width: Math.max(200, Math.min(T0.width - (tl - T0.left), hi - tl)) };
        pos = `left:${T.left}px;width:${T.width}px;bottom:max(16px, env(safe-area-inset-bottom, 0px));transform:translateY(var(--mo,0px)) translate(var(--mx,0px),var(--my,0px))${AND ? ' translateZ(0)' : ''}`;
      }
      else {
        // Følger navbarens krymping (scale .8 fra bunnen + translateY 8): samme skala, flyttet ned like mye som navbarens topp
        const compact = false, nh = this._navH || (glass ? 64 : 68);
        const dy = compact ? nh * 0.2 + 6.4 : 0;
        pos = `left:${geo.left + geo.width / 2}px;width:${W}px;bottom:calc(var(--ki-nav-bottom, 8px) + var(--ki-nav-safe, env(safe-area-inset-bottom, 0px)) + var(--ki-nav-h, ${nh}px) + 10px);transform:translateX(-50%) translateY(calc(${dy.toFixed(1)}px + var(--mo,0px))) translate(var(--mx,0px),var(--my,0px)) scale(${compact ? 0.8 : 1})${AND ? ' translateZ(0)' : ''}`;
      }
      const vo = this._mVolV;
      const rows = L.map((id) => {
        const s = h.states[id], a = s.attributes || {}, playing = s.state === 'playing';
        const name = this._miniName(id);
        const sub = [a.media_title, a.media_artist || a.media_album_artist].filter(Boolean).join(' · ') || a.app_name || a.source || (playing ? 'Spiller' : s.state === 'paused' ? 'Pauset' : M.fmtState(h, id));
        const T = this._miniTv(id), tv = T.tv, steps = tv && m.tv_vol !== 'slider'; // Fiks 19.15: TV → − / + i pillen
        // Fiks 51 A: felles M.stationArt – entity_picture, ellers kanallogo (Media-kortets station_logos + innebygd tabell);
        // feilet bilde → logoen / ikonet (M.stationArtBind i _miniBind). Utvidet: logoens aksent som glød rundt omslaget.
        const SA = M.stationArt ? M.stationArt(h, s, undefined, { noLogo: tv }) : { url: mPic(h, a.entity_picture_local || a.entity_picture), kind: 'picture' };
        const pic = SA.url, bad = this._mBad && this._mBad.has(pic), acc = SA.kind === 'logo' && SA.accent;
        const glow = acc && this._mExp === id ? `;box-shadow:0 6px 18px color-mix(in srgb, ${acc} 45%, transparent)` : '';
        let img = pic && !bad ? (M.stationArtImg ? M.stationArtImg(SA, { key: 'img_' + pic.slice(-60), attrs: 'width="48" height="48" decoding="async"' }) : `<img class="mimg" data-key="img_${esc(pic.slice(-60))}" src="${esc(pic)}" alt="" width="48" height="48" decoding="async" draggable="false">`) : '';
        // Fiks 54 · Android: omslaget eies av _miniArtSync (data-nomorph) – samme <img>-node per spiller, ny src først
        // etter img.decode() (det gamle omslaget står til da), aldri tomt omslag/ny node ved spor- eller spillerbytte.
        if (AND) { (this._mArtWant || (this._mArtWant = {}))[id] = img ? { src: pic, html: img } : null; img = `<span class="mimgw" data-nomorph data-key="mi_${esc(id)}" data-art="${esc(id)}"></span>`; }
        // 56 E: art-plassholder (uten kanallogo) i lys modus = --ki-surface-2 med ikon --ki-text-3 (mørk: rosa gradient som før)
        const art = `<span class="mart" data-sa-kind="${SA.kind || 'none'}" style="background:${acc ? acc : `var(--ki-surface-2, linear-gradient(135deg,${C.pink},${C.orange || '#f2b573'}))`}${acc ? '' : ';color:var(--ki-text-3, var(--ki-text, #fafafa))'}${glow}">${M.icon(tv ? 'mdi:television' : /radio/i.test(id + ' ' + name) || a.media_channel ? 'mdi:radio' : 'mdi:music-note', 24)}${img}</span>`;
        const vol = this._mVolId === id, feat = Number(a.supported_features) || 0, drag = !steps && (!!(feat & 4) || (!feat && a.volume_level != null)); // uten volume_set / TV: −/+
        const muted = !!a.is_volume_muted;
        let mid;
        if (vol) {
          const v = vo && vo.id === id && Date.now() - vo.t < 2500 ? vo.v : Number(a.volume_level) || 0, pct = Math.round(v * 100);
          mid = `<button class="mhit" style="flex:none" data-act="mrow" data-id="${esc(id)}" data-mhold="info" aria-label="${esc(name)}">${art}</button>
            <div class="mvp${steps ? ' tvs' : ''}" data-vol="${esc(id)}" data-set="${drag ? 1 : 0}">
              <span class="mvf" style="width:${pct}%"></span>
              ${drag ? '' : `<button class="mst" data-act="mvstep" data-id="${esc(id)}" data-d="-1" data-haptic="light" aria-label="Senk volum" style="pointer-events:auto">${M.icon('mdi:minus', 20)}</button>`}
              <span class="mvl">${M.icon(mVolIcon(a), 18, muted ? 'color:var(--ki-red-text, var(--red,#f28073))' : '')}${a.volume_level != null ? `<b>${pct}%</b>` : steps ? '' : '<b>–</b>'}</span>
              ${drag ? '' : `<button class="mst" data-act="mvstep" data-id="${esc(id)}" data-d="1" data-haptic="light" aria-label="Øk volum" style="pointer-events:auto">${M.icon('mdi:plus', 20)}</button>`}
            </div>`;
        } else mid = `<button class="mhit" data-act="mrow" data-id="${esc(id)}" data-mhold="info" aria-label="${esc(name)}">${art}<span class="mtx"><b>${esc(name)}</b><i>${esc(sub)}</i></span></button>`;
        if (this._mExp === id) return this._miniExpRow(id, s, a, art, name, sub, playing, tv);
        return `<div class="mrow" data-mid="${esc(id)}" data-key="mr_${esc(id)}">${mid}
          <button class="mvb" data-act="mvol" data-id="${esc(id)}" data-mhold="mute" title="Trykk: volum · hold: demp" aria-label="${vol ? 'Lukk volum' : muted ? 'Volum (dempet)' : 'Volum'}">${M.icon(vol ? 'mdi:close' : muted ? 'mdi:volume-off' : mVolIcon(a), 24, muted && !vol ? 'color:var(--ki-red-text, var(--red,#f28073))' : '')}</button>
          <button class="mpp" data-act="mplay" data-id="${esc(id)}" data-mhold="hide" aria-label="${playing ? 'Pause' : 'Spill'}">${M.icon(playing ? 'mdi:pause' : 'mdi:play', 26)}</button>
        </div>`;
      }).join('');
      const dots = L.length > 1 && !this._mExp ? `<div class="mdots">${L.map((id, i) => `<button class="${i === ci ? 'on' : ''}" data-act="mdot" data-i="${i}" data-haptic="selection" aria-label="Spiller ${i + 1}"><span></span></button>`).join('')}</div>` : '';
      // Fiks 35.3: avdekket «Fjern»-felt (this._mRm) / pågående sveip (this._mDrag) → --mx/--my; angre-pille etter sveip-skjul
      if (this._mRm && (!show || this._mRm.id !== this._mCur)) this._mRm = null; // Fiks 50: også utvidet (høyre = fjern)
      const dr = this._mDrag, mx = dr ? dr.mx : this._mRm ? this._mRm.px : 0, my = dr ? dr.my : 0;
      const rmOn = !!(this._mRm || (dr && dr.mx > 0));
      const U = this._mUndo && Date.now() < this._mUndo.until && !show ? this._mUndo : null;
      if (!U) this._mUndo = null;
      const field = `<div class="mrmf${rmOn ? ' on' : ''}${this._mExp ? ' x' : ''}${this._mExp && !mCanSeek(this.hass && this.hass.states[this._mExp]) ? ' nsk' : ''}" data-mrmf style="${pos}" aria-hidden="${rmOn ? 'false' : 'true'}"><button class="mrmb" data-act="mrm" data-id="${esc(this._mCur || '')}" data-haptic="off" aria-label="Fjern denne spilleren fra mini-spilleren">${M.icon('mdi:trash-can-outline', 22)}<span>Fjern</span></button></div>`;
      const undo = U ? `<div class="mundo${glass ? ' glass' : ''}" data-mundo style="${pos}"><button data-act="mundo" data-haptic="light">Mini-spilleren er skjult<b>Angre</b></button></div>` : '';
      return `${field}<div class="mini ${glass ? 'glass' : 'white'} ${show ? '' : 'off'}${this._mExp ? ' exp' : ''}${this._mExp && !mCanSeek(this.hass && this.hass.states[this._mExp]) ? ' nsk' : ''}${dr || this._mSnap ? ' drag' : ''}" data-mini style="${pos};--mx:${mx.toFixed(1)}px;--my:${my.toFixed(1)}px" aria-hidden="${show ? 'false' : 'true'}"><div class="msw">${rows}</div>${dots}</div>${undo}`;
    }
    // Visningsnavn for en spiller (samme som i Media-popupen), brukt i raden og i toasten «<navn> fjernet»
    _miniName(id) {
      const h = this.hass, s = h && h.states[id], a = (s && s.attributes) || {};
      return (M.mediaPlayers && (M.mediaPlayers(h, NOCFG).all.find((p) => p.id === id) || {}).name) || a.friendly_name || id;
    }
    // Fiks 22.8 · utvidet mini-spiller (172 px): omslag/tekst (trykk → #media) + ⌄ · spole-slider (nåtid / −gjenstår) ·
    // ⏮ · −10 s · play/pause · +10 s · ⏭. Uten varighet/posisjon eller SEEK → slider deaktivert med «–» og uten ±10 s;
    // direkte-TV uten varighet → ingen slider.
    _miniExpRow(id, s, a, art, name, sub, playing, tv) {
      const f = Number(a.supported_features) || 0, P = mPos(s), sv = this._mSeekV;
      const seekOk = !!(f & 2) && P.dur > 0 && P.pos != null;
      let pos = P.pos;
      if (sv && sv.id === id && (sv.drag || Date.now() - sv.t < 2500)) pos = sv.v;
      const pct = seekOk ? Math.max(0, Math.min(100, (pos / P.dur) * 100)) : 0;
      const seek = !mCanSeek(s) ? '' : `<div class="mseek${seekOk ? '' : ' dis'}" data-seek="${esc(id)}" data-dur="${P.dur}" data-set="${seekOk ? 1 : 0}" role="slider" aria-label="Spol" aria-valuemin="0" aria-valuemax="${Math.round(P.dur)}" aria-valuenow="${seekOk ? Math.round(pos) : 0}">
          <span class="mskf" style="width:${pct.toFixed(2)}%"></span><span class="msn">${seekOk ? mFmt(pos) : '–'}</span><span class="msr">${seekOk ? '−' + mFmt(P.dur - pos) : '–'}</span></div>`;
      const k = (act, d, icon, label, dis) => `<button class="mvb" data-act="${act}" data-id="${esc(id)}" data-d="${d}" data-haptic="light" aria-label="${label}"${dis ? ' disabled' : ''}>${M.icon(icon, 24)}</button>`;
      return `<div class="mrow mx" data-mid="${esc(id)}" data-key="mx_${esc(id)}">
        <div class="mxt"><button class="mhit" data-act="mrow" data-id="${esc(id)}" data-mhold="info" aria-label="${esc(name)}">${art}<span class="mtx"><b>${esc(name)}</b><i>${esc(sub)}</i></span></button>
          <button class="mvb" data-act="mexp" data-id="${esc(id)}" data-haptic="light" aria-label="Lukk">${M.icon('mdi:chevron-down', 26)}</button></div>
        ${seek}
        <div class="mxb">${k('mxtrk', -1, 'mdi:skip-previous', 'Forrige', !(f & 16))}${seekOk ? k('mx10', -10, 'mdi:rewind-10', 'Spol 10 s tilbake') : ''}
          <button class="mpp" data-act="mplay" data-id="${esc(id)}" data-mhold="hide" aria-label="${playing ? 'Pause' : 'Spill'}">${M.icon(playing ? 'mdi:pause' : 'mdi:play', 26)}</button>
          ${seekOk ? k('mx10', 10, 'mdi:fast-forward-10', 'Spol 10 s fram') : ''}${k('mxtrk', 1, 'mdi:skip-next', 'Neste', !(f & 32))}</div>
      </div>`;
    }
    // Spole-slider (22.8): trykk og dra setter posisjonen lokalt (haptic selection per 10 s), slipp → media_seek + toast
    _miniSeekDrag(el, e) {
      const id = el.dataset.seek, dur = Number(el.dataset.dur) || 0, fill = el.querySelector('.mskf'), ln = el.querySelector('.msn'), lr = el.querySelector('.msr');
      if (!dur) return;
      let b10 = null;
      const at = (ev) => {
        const r = el.getBoundingClientRect(), v = Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * dur;
        this._mSeekV = { id, v, t: Date.now(), drag: true };
        if (fill) fill.style.width = (v / dur) * 100 + '%';
        if (ln) ln.textContent = mFmt(v);
        if (lr) lr.textContent = '−' + mFmt(dur - v);
        const bb = Math.floor(v / 10);
        if (bb !== b10) { if (b10 != null) M.haptic('selection'); b10 = bb; }
      };
      try { el.setPointerCapture(e.pointerId); } catch (x) { /* */ }
      M.haptic('selection');
      at(e);
      const mv = (ev) => { ev.stopPropagation(); at(ev); };
      const up = (ev) => {
        ev.stopPropagation();
        el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', up); el.removeEventListener('pointercancel', up);
        const v = this._mSeekV;
        if (!v || v.id !== id) return;
        v.drag = false; v.t = Date.now();
        if (ev.type !== 'pointerup') { this._mSeekV = null; return this._schedule(true); }
        M.call(this.hass, 'media_player', 'media_seek', { entity_id: id, seek_position: Math.round(v.v) });
        if (this.config.toasts !== false) M.toast('Spoler til ' + mFmt(v.v));
        return undefined;
      };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    }
    // Høyre fliskolonne (fiks 18.8): målt verdi (siste måling beholdes på andre faner), ellers utregningen fra 18.4:
    // bredde (innholdsbredde − 8) / 2 (min. 260), høyrekant = innholdets padding-right (18).
    _tCol(geo) {
      this._tcUsed = true;
      const T = M.hjemTCol;
      if (T && T.width > 0) return T;
      const cw = geo.width - M.railPad() - 18, w = Math.max(260, (cw - 8) / 2);
      return { left: Math.round(geo.left + geo.width - 18 - w), width: Math.round(w) };
    }
    // Fiks 18.4: popups (Bubble Card) og ark sentreres på innholdsflaten til høyre for railen og dekker den ikke.
    // Bubble leser --bubble-content-inline-start (arves fra dashbordelementet); egne ark leser M.railOn.
    _railVars(rail, geo) {
      M.railOn = !!rail;
      const el = this._dEl;
      if (!el || !el.style) return;
      const v = rail ? Math.round(geo.left + M.railPad()) + 'px' : '';
      if (el.style.getPropertyValue('--bubble-content-inline-start') !== v) { if (v) el.style.setProperty('--bubble-content-inline-start', v); else el.style.removeProperty('--bubble-content-inline-start'); }
    }
    // Hendelser i mini-spilleren (kobles én gang på portalens shadow root)
    _miniBind(sr) {
      const hit = (e, sel) => { for (const n of e.composedPath()) { if (n === sr) break; if (n.matches && n.matches(sel)) return n; } return null; };
      const inMini = (e) => !!hit(e, '[data-mini]');
      // Fallgruve 2: drag/sveip i mini-spilleren skal aldri nå popupen/siden under
      ['touchstart', 'touchmove'].forEach((t) => sr.addEventListener(t, (e) => { if (inMini(e) || hit(e, '[data-mrmf]')) e.stopPropagation(); }, { passive: true }));
      sr.addEventListener('contextmenu', (e) => { if (inMini(e)) e.preventDefault(); });
      // Albumbildet feiler → ikon på farge (huskes, så det ikke prøves igjen ved neste render)
      if (M.stationArtBind) M.stationArtBind(sr, () => this._schedule(true)); // Fiks 51 A: feilet bilde → logo / ikon
      sr.addEventListener('error', (e) => { const t = e.target; if (t && t.classList && t.classList.contains('mimg')) { (this._mBad || (this._mBad = new Set())).add(t.getAttribute('src')); t.remove(); } }, true);
      // Et hold teller ikke som trykk
      sr.addEventListener('click', (e) => {
        // 36.9: klikket etter et utløst hold (demp / more-info) spises uansett hvor lenge man holdt (_mHeld nullstilles ved neste pointerdown)
        if (this._mHeld && inMini(e)) { this._mHeld = false; this._mSwallow = false; e.stopPropagation(); e.preventDefault(); return; }
        if (this._mSwallow && inMini(e)) { this._mSwallow = false; e.stopPropagation(); e.preventDefault(); return; }
        if (this._mRm && inMini(e)) { e.stopPropagation(); e.preventDefault(); M.haptic('light'); this._miniRmClose(); } // 35.3: trykk lukker «Fjern»
      }, true);
      sr.addEventListener('scroll', (e) => {
        const sw = e.target;
        if (!sw.classList || !sw.classList.contains('msw') || !sw.clientWidth) return;
        // Fiks 53 · Android: ingen tilstand per scroll-hendelse – sveipet skriver selv når det er ferdig; ellers etter
        // scrollend (reserve: 120 ms uten scroll)
        if (M.perf && M.perf.android && !e.__kiEnd) {
          if (this._mSlide) return;
          clearTimeout(this._mScT);
          const fin = () => { clearTimeout(this._mScT); sw.removeEventListener('scrollend', fin); if (!this._mSlide) sw.dispatchEvent(Object.assign(new Event('scroll', { bubbles: false }), { __kiEnd: true })); };
          sw.addEventListener('scrollend', fin, { once: true });
          this._mScT = setTimeout(fin, 120);
          return;
        }
        const i = Math.round(sw.scrollLeft / sw.clientWidth), row = sw.children[i];
        if (row && row.dataset.mid) this._mCur = row.dataset.mid;
        if (this._mExp && this._mCur !== this._mExp) { this._mExp = null; this._schedule(true); } // 22.8: bytt spiller lukker
        sr.querySelectorAll('.mdots button').forEach((b, j) => b.classList.toggle('on', j === i));
      }, true);
      sr.addEventListener('pointerdown', (e) => {
        if (hit(e, '[data-mrmf]')) { e.stopPropagation(); return; } // Fiks 50: «Fjern»-feltet (trykket går til klikket)
        if (e.button || !inMini(e)) return;
        e.stopPropagation();
        this._mHeld = false;
        const mini = hit(e, '[data-mini]');
        if (this._mRm) return this._miniSwipe(e, mini); // 35.3: «Fjern» avdekket → bare sveip / trykk lukker
        const sk = hit(e, '.mseek[data-set="1"]');
        if (sk) return this._miniSeekDrag(sk, e); // Fiks 22.8
        if (hit(e, '.mseek')) return undefined;
        const vp = hit(e, '.mvp[data-set="1"]');
        if (vp && !hit(e, '.mst')) return this._miniVolDrag(vp, e);
        // Fiks 19.15: hold på − / + gjentar trinnet hvert 250 ms (etter 400 ms); klikket etter holdet spises
        const st = hit(e, '.mst[data-act="mvstep"]');
        if (st) {
          const x0 = e.clientX, y0 = e.clientY, sid = st.dataset.id, dir = Number(st.dataset.d);
          const stop = () => { clearTimeout(this._mRep); clearInterval(this._mRep); if (this._mSwallow) setTimeout(() => { this._mSwallow = false; }, 400); sr.removeEventListener('pointerup', stop); sr.removeEventListener('pointercancel', stop); sr.removeEventListener('pointermove', mv); };
          const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) stop(); };
          sr.addEventListener('pointerup', stop); sr.addEventListener('pointercancel', stop); sr.addEventListener('pointermove', mv);
          clearTimeout(this._mRep); clearInterval(this._mRep);
          this._mRep = setTimeout(() => {
            this._mSwallow = true;
            const tick = () => { M.haptic('light'); this._miniStep(sid, dir); };
            tick();
            this._mRep = setInterval(tick, 250);
          }, 400);
          return;
        }
        const pp = hit(e, '.mpp[data-act="mplay"]');
        if (pp) return this._miniSkipDrag(pp, e); // Fiks 20.20: trykk / hold 550 ms / dra
        // Fiks 50 A/B: hele kortet – høyre = fjern, venstre = neste, opp = utvid (utvidet: ned lukker, unntatt kontroller)
        if (!(this._mExp && hit(e, '.mvb,.mseek,.mvp,.mst'))) this._miniSwipe(e, mini);
        const el = hit(e, '[data-mhold]');
        if (!el) return;
        // 36.9 (fasit volHoldDown/volHoldUp): pointerdown starter timeren; pointerup/-cancel/-leave og bevegelse > 8 px avbryter.
        // Utløst hold → _mHeld, så klikket etterpå (trykk-handlingen, f.eks. volum-pillen) svelges.
        const x0 = e.clientX, y0 = e.clientY, kind = el.dataset.mhold, id = el.dataset.id;
        const done = () => { clearTimeout(this._mHold); sr.removeEventListener('pointerup', done); sr.removeEventListener('pointercancel', done); sr.removeEventListener('pointermove', mv); el.removeEventListener('pointerleave', done); };
        const mv = (ev) => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 8) done(); };
        sr.addEventListener('pointerup', done); sr.addEventListener('pointercancel', done); sr.addEventListener('pointermove', mv); el.addEventListener('pointerleave', done);
        clearTimeout(this._mHold);
        this._mHold = setTimeout(() => {
          done();
          this._mHeld = true;
          M.haptic('medium');
          this._miniHold(kind, id);
        }, kind === 'hide' ? 550 : kind === 'mute' ? 500 : 520);
      });
    }
    // Fiks 20.20 · play/pause: trykk = spill/pause (klikket), hold 550 ms uten bevegelse = skjul (19.7), dra > 14 px =
    // ⏮/⏭ glir ut fra knappen til midten av mini-spilleren; slipp på markert knapp = forrige/neste (TV: kanal − / +).
    // Laget ligger utenfor morph (__mshKeep), så hass-oppdateringer under draget ikke fjerner det.
    _miniSkipDrag(pp, e) {
      const id = pp.dataset.id, x0 = e.clientX, y0 = e.clientY, pid = e.pointerId, mini = pp.closest('[data-mini]'), t0 = Date.now();
      let sk = null, sel = null, vert = false;
      try { pp.setPointerCapture(pid); } catch (x) { /* */ }
      const open = () => {
        const s = this.hass && this.hass.states[id], f = Number(((s && s.attributes) || {}).supported_features) || 0, tv = this._miniTv(id).tv;
        const mr = mini.getBoundingClientRect(), pr = pp.getBoundingClientRect(), k = mini.offsetWidth ? mr.width / mini.offsetWidth : 1;
        const px = (pr.left + pr.width / 2 - mr.left) / k, py = (pr.top + pr.height / 2 - mr.top) / k, cx = mini.offsetWidth / 2;
        const ok = { prev: !!(f & 16), next: !!(f & 32) };
        const btn = (side, dx, icon, delay) => `<span class="mskb${ok[side] ? '' : ' dis'}" data-sk="${side}" style="left:${(px - 23).toFixed(1)}px;top:${(py - 23).toFixed(1)}px;--tx:${(cx + dx - px).toFixed(1)}px;transition-delay:${delay}ms">${M.icon(icon, 24)}</span>`;
        const lay = document.createElement('div');
        lay.className = 'msk'; lay.__mshKeep = true;
        lay.innerHTML = btn('next', 62, tv ? 'mdi:plus' : 'mdi:skip-next', 0) + btn('prev', -62, tv ? 'mdi:minus' : 'mdi:skip-previous', 50);
        mini.__mshKeepN = (mini.__mshKeepN || 0) + 1;
        mini.appendChild(lay);
        void lay.offsetWidth; // startposisjon (i play-knappen) før de glir ut
        lay.classList.add('out');
        const t = setTimeout(() => lay.classList.add('rdy'), 440);
        sk = { lay, tv, ok, t, c: { prev: [mr.left + (cx - 62) * k, mr.top + py * k], next: [mr.left + (cx + 62) * k, mr.top + py * k] } };
      };
      const close = () => {
        if (!sk) return;
        const L = sk.lay;
        clearTimeout(sk.t);
        L.classList.remove('rdy'); L.classList.add('cl'); L.classList.remove('out');
        setTimeout(() => { L.remove(); mini.__mshKeepN = Math.max(0, (mini.__mshKeepN || 1) - 1); }, 230);
      };
      const end = () => {
        clearTimeout(this._mHold);
        pp.removeEventListener('pointermove', mv); pp.removeEventListener('pointerup', up); pp.removeEventListener('pointercancel', up);
        try { pp.releasePointerCapture(pid); } catch (x) { /* */ }
      };
      const mv = (ev) => {
        ev.stopPropagation();
        if (!sk) {
          // Fiks 22.8: retningen bestemmes ved første 14 px – loddrett = utvid/lukk (sveip opp/ned ≥ 20 px), aldri ⏮/⏭, og omvendt
          const dx = ev.clientX - x0, dy = ev.clientY - y0;
          if (!vert) {
            if (Math.hypot(dx, dy) <= 14) return;
            clearTimeout(this._mHold);
            if (Math.abs(dy) > Math.abs(dx)) vert = true;
          }
          if (vert) {
            // Fiks 50 B: loddrett fra play går til kortets felles sveip (gummistrikk opp → utvid, utvidet: ned → lukk);
            // ned på lukket kort / opp på utvidet gjør ingenting. Klikket etterpå spises uansett (ingen spill/pause).
            end();
            this._mSwallow = true; setTimeout(() => { this._mSwallow = false; }, 500);
            const exp = this._mExp === id;
            if (dy < 0 ? !exp : exp) this._miniSwipe({ clientX: x0, clientY: y0, pointerId: pid, t0 }, mini, dy < 0 ? 'up' : 'down', ev);
            return;
          }
          M.haptic('light');
          open();
        }
        const d = (side) => Math.hypot(ev.clientX - sk.c[side][0], ev.clientY - sk.c[side][1]);
        let n = null;
        ['prev', 'next'].forEach((side) => { if (sk.ok[side] && d(side) <= 40 && (!n || d(side) < d(n))) n = side; });
        if (n === sel) return;
        sel = n;
        sk.lay.querySelectorAll('.mskb').forEach((b) => b.classList.toggle('on', b.dataset.sk === sel));
        if (n) M.haptic('selection');
      };
      const up = (ev) => {
        ev.stopPropagation();
        end();
        if (vert) { if (this._mSwipeOn) return; this._mSwallow = true; setTimeout(() => { this._mSwallow = false; }, 400); return; } // 22.8: sveip gir ikke spill/pause
        if (!sk) return; // vanlig trykk → klikket gir spill/pause
        this._mSwallow = true; setTimeout(() => { this._mSwallow = false; }, 400); // klikket etter slipp spises
        if (ev.type === 'pointerup' && sel) {
          M.haptic('medium');
          M.call(this.hass, 'media_player', sel === 'prev' ? 'media_previous_track' : 'media_next_track', { entity_id: id });
          if (this.config.toasts !== false) M.toast(sk.tv ? (sel === 'prev' ? 'Kanal −' : 'Kanal +') : (sel === 'prev' ? 'Forrige spor' : 'Neste spor'));
        }
        close();
      };
      pp.addEventListener('pointermove', mv); pp.addEventListener('pointerup', up); pp.addEventListener('pointercancel', up);
      clearTimeout(this._mHold);
      this._mHold = setTimeout(() => {
        if (sk) return;
        end();
        this._mSwallow = true; setTimeout(() => { this._mSwallow = false; }, 700);
        M.haptic('medium');
        this._miniHold('hide', id);
      }, 550);
    }
    // Fiks 50 A/B · sveip på HELE mini-kortet (fasit Hjem v3 mini.swDown/swMove/swUp/swRemove). Sporet har alltid
    // touch-action: none, og alle gester håndteres her med stopPropagation (fallgruve 2). Retningen låses ved første 10 px:
    //  · høyre (uansett posisjon i karusellen): rødt «Fjern»-felt fra venstre – > 40 px → 1/3 ut (trykk «Fjern» eller sveip
    //    igjen > 24 px), > 60 % → fjernes direkte. Fjerner BARE den viste spilleren (per entity_id). Haptic selection ved
    //    terskler, medium ved fjerning.
    //  · venstre: neste spiller (> 30 px), fra den siste rundt til den første. Haptic light.
    //  · opp (lukket kort): gummistrikk (0,35 × dy, maks 28 px); slipp > 30 px eller > 0,5 px/ms → utvidet meny for den viste
    //    spilleren. Haptic selection ved 30 px, medium ved åpning.
    //  · ned (utvidet, unntatt søkelinje/volum/knapper): følger fingeren (0,4 × dy); > 40 px eller > 0,5 px/ms → lukker. Haptic light.
    //  setPointerCapture først når retningen er låst (trykk på knapper virker som før); klikket etter en gest spises (_mSwallow).
    //  pre = retning bestemt av kalleren (play-knappen), ev0 = første flytt.
    _miniSwipe(e, mini, pre, ev0) {
      const sr = this._portal && this._portal.shadowRoot;
      if (!mini || !sr) return;
      const sw = mini.querySelector('.msw'), x0 = e.clientX, y0 = e.clientY, pid = e.pointerId, t0 = e.t0 || Date.now();
      const W = mini.offsetWidth || 1, id = this._mCur, exp = !!this._mExp;
      const AND = !!(M.perf && M.perf.android) && !!sw; // Fiks 53: på Android flytter bare raden seg (blur-laget står stille)
      // Fiks 54: radene flyttes (ikke .msw – scroll-containeren klipper, så å flytte den ga tomme rammer i kortet)
      const rowX = (x) => { [...sw.children].forEach((r) => { r.style.transform = x ? `translateX(${x.toFixed(1)}px)` : ''; }); };
      const rm0 = this._mRm ? this._mRm.px : 0;
      let mode = pre || null, cap = false, mx = rm0, my = 0, dx = 0, dy = 0, tL = t0;
      const field = () => sr.querySelector('[data-mrmf]');
      const put = (x, y) => { mx = x; my = y; this._mDrag = { mx, my }; mini.style.setProperty('--mx', x.toFixed(1) + 'px'); mini.style.setProperty('--my', y.toFixed(1) + 'px'); };
      const thr = {};
      const cross = (k, on) => { if (!!thr[k] !== on) { thr[k] = on; M.haptic('selection'); } };
      const start = () => {
        if (cap) return;
        cap = true; this._mSwipeOn = true;
        clearTimeout(this._mHold);
        try { mini.setPointerCapture(pid); } catch (x) { /* */ }
        if (AND && mode === 'next') { this._busy = true; return; } // Fiks 53: ingen tegning (hass/tidtaker) før sveipet er skrevet
        mini.classList.add('drag'); put(mx, my);
        if (mode === 'rm') { const f = field(); if (f) f.classList.add('on'); }
      };
      const mv = (ev) => {
        if (ev.pointerId !== pid) return;
        ev.stopPropagation();
        dx = ev.clientX - x0; dy = ev.clientY - y0; tL = Date.now();
        if (!mode) {
          if (Math.abs(dx) <= 10 && Math.abs(dy) <= 10) return;
          if (Math.abs(dx) > Math.abs(dy)) mode = rm0 || dx > 0 ? 'rm' : 'next';
          else mode = rm0 ? 'no' : dy < 0 ? (exp ? 'no' : 'up') : (exp ? 'down' : 'no');
          if (mode === 'no') { stop(); return; }
        }
        if (ev.cancelable) ev.preventDefault();
        start();
        if (mode === 'up') { put(0, Math.max(-28, Math.min(0, dy * 0.35))); cross('u', dy < -30); }
        else if (mode === 'down') { put(0, Math.max(0, dy) * 0.4); cross('d', dy > 40); }
        else if (mode === 'rm') { const x = Math.min(W, rm0 + dx); put(x > 0 ? x : x * 0.15, 0); if (!rm0) cross('r', x > 40); cross('f', x > W * 0.6); }
        else if (mode === 'next') { const x = Math.max(-24, Math.min(0, dx * 0.2)); if (AND) rowX(x); else put(x, 0); }
      };
      const stop = () => {
        mini.removeEventListener('pointermove', mv); mini.removeEventListener('pointerup', up); mini.removeEventListener('pointercancel', up);
        try { if (cap) mini.releasePointerCapture(pid); } catch (x) { /* */ }
        setTimeout(() => { this._mSwipeOn = false; }, 0);
      };
      const back = () => { this._mDrag = null; mini.classList.remove('drag'); mini.style.setProperty('--mx', '0px'); mini.style.setProperty('--my', '0px'); };
      const up = (ev) => {
        if (ev.pointerId !== pid) return;
        ev.stopPropagation();
        stop();
        if (!cap) return; // trykk → klikket gjør jobben (i «Fjern»-tilstand: lukker)
        this._mSwallow = true; clearTimeout(this._mSwT); this._mSwT = setTimeout(() => { this._mSwallow = false; }, 400);
        // hastighet = strekning / tid fra pointerdown til siste flytt (px/ms)
        const cancel = ev.type === 'pointercancel', dt = Math.max(1, tL - t0), v = dy / dt;
        if (mode === 'up' || mode === 'down') {
          back();
          if (!cancel && mode === 'up' && (dy < -30 || v < -0.5)) { M.haptic('medium'); this._mExp = id; this._mCur = id; this._mVolId = null; this._mRm = null; }
          else if (!cancel && mode === 'down' && (dy > 40 || v > 0.5)) { M.haptic('light'); this._mExp = null; this._mVolId = null; }
          this._schedule(true);
          return undefined;
        }
        if (mode === 'next' && AND) return this._miniNextAnd(sw, sr, id, !cancel && (dx < -30 || (dx < -10 && dx / dt < -0.5)));
        if (mode === 'next') {
          back();
          const rows = sw ? [...sw.children] : [], n = rows.length, ci = Math.max(0, rows.findIndex((r) => r.dataset.mid === id));
          if (!cancel && n > 1 && (dx < -30 || (dx < -10 && dx / dt < -0.5))) {
            const i = ci + 1 < n ? ci + 1 : 0;
            M.haptic('light');
            this._mCur = rows[i].dataset.mid;
            if (this._mExp && this._mExp !== this._mCur) this._mExp = null;
            sr.querySelectorAll('.mdots button').forEach((b, j) => b.classList.toggle('on', j === i));
            sw.scrollTo({ left: i * sw.clientWidth, behavior: 'smooth' });
          }
          this._schedule(true);
          return undefined;
        }
        if (mode === 'rm') {
          if (!cancel && mx > W * 0.6) return this._miniRmGo('right', mini);
          if (rm0) {
            if (!cancel && dx > 24) return this._miniRmGo('right', mini);
            if (dx < -12 || cancel) return this._miniRmClose(mini);
            return this._miniRmOpen(mini, rm0, id);
          }
          if (!cancel && mx > 40) {
            this._miniRmOpen(mini, W / 3, id);
            if (this.config.toasts !== false) M.toast('Vil du fjerne? Sveip igjen eller trykk Fjern', { icon: 'mdi:trash-can-outline', force: true });
            return undefined;
          }
          return this._miniRmClose(mini);
        }
        return undefined;
      };
      mini.addEventListener('pointermove', mv); mini.addEventListener('pointerup', up); mini.addEventListener('pointercancel', up);
      if (pre) { start(); if (ev0) mv(ev0); }
    }
    // Fiks 53/54 · Android: neste spiller etter sveip. Radene glir med transform (scroll-containeren står stille og har
    // samme scrollLeft til glidningen er ferdig): gjeldende kort ut til venstre, neste inn fra høyre – også rundt fra den
    // siste til den første (ingen inntoning/opasitet). Aktiv spiller, prikker og scrollLeft skrives i samme oppgave når
    // overgangen er ferdig (transitionend, reserve 320 ms) – aldri midt i sveipet.
    _miniNextAnd(sw, sr, id, go) {
      const rows = [...sw.children], n = rows.length, ci = Math.max(0, rows.findIndex((r) => r.dataset.mid === id)), W = sw.clientWidth || 1;
      const cur = rows[ci];
      if (!cur) { this._busy = false; return undefined; }
      const tf = getComputedStyle(cur).transform, x0 = tf && tf !== 'none' ? new DOMMatrix(tf).m41 || 0 : 0;
      const i = go && n > 1 ? (ci + 1 < n ? ci + 1 : 0) : ci, nx = rows[i], D = (i - ci) * W;
      if (i !== ci) M.haptic('light');
      this._mSlide = true;
      rows.forEach((r) => r.classList.remove('sl'));
      if (i !== ci) nx.style.transform = `translateX(${(W + x0 - D).toFixed(1)}px)`; // rett til høyre for gjeldende kort
      void getComputedStyle(nx).transform; // startverdiene gjelder før overgangen
      cur.classList.add('sl'); nx.classList.add('sl');
      cur.style.transform = i === ci ? 'translateX(0px)' : `translateX(${-W}px)`;
      if (i !== ci) nx.style.transform = `translateX(${(-D).toFixed(1)}px)`; // ender der gjeldende kort sto
      clearTimeout(this._mSlT);
      let done = false;
      const fin = (e) => {
        if (done || (e && (e.target !== nx || e.propertyName !== 'transform'))) return;
        done = true;
        clearTimeout(this._mSlT);
        nx.removeEventListener('transitionend', fin);
        rows.forEach((r) => { r.classList.remove('sl'); r.style.transform = ''; });
        if (i !== ci) sw.scrollLeft = i * W; // samme oppgave som transformene nullstilles → ingen hopp
        this._mSlide = false; this._busy = false;
        const mid = nx.dataset.mid;
        if (mid) this._mCur = mid;
        if (this._mExp && this._mExp !== this._mCur) this._mExp = null;
        sr.querySelectorAll('.mdots button').forEach((b, j) => b.classList.toggle('on', j === i));
        if (i !== ci || this._skipped) { this._skipped = false; this._schedule(true); }
      };
      nx.addEventListener('transitionend', fin);
      this._mSlT = setTimeout(() => fin(), 320);
      return undefined;
    }
    // Fiks 54 · Android: omslagene i mini-spilleren. Hver spiller har ÉN <img> i sin .mimgw (data-nomorph, stabil nøkkel);
    // nytt bilde lastes og dekodes i en løs <img> først, og først da får den synlige noden ny src (+ stationArt-attributter).
    // Det gamle omslaget står til da; feiler dekodingen, prøves src likevel (stationArtBind tar logo-reserven).
    _miniArtSync(sr) {
      const W = this._mArtWant || {};
      sr.querySelectorAll('.mimgw[data-art]').forEach((w) => {
        const want = W[w.dataset.art], old = w.querySelector('img');
        if (!want) { if (old) old.remove(); w.__want = null; return; }
        if (old && old.getAttribute('src') === want.src) { w.__want = null; return; }
        const t = document.createElement('template');
        t.innerHTML = want.html;
        const ti = t.content.querySelector('img');
        if (!ti) return;
        const ni = document.importNode(ti, true); // (bilder i en <template> lastes ikke – importeres til dokumentet)
        if (!old) { w.appendChild(ni); return; } // første omslag for spilleren
        if (w.__want === want.src) return; // dekodes allerede
        w.__want = want.src;
        const put = () => {
          if (w.__want !== want.src || !old.isConnected) return;
          w.__want = null;
          [...old.attributes].forEach((a) => { if (!ni.hasAttribute(a.name)) old.removeAttribute(a.name); });
          [...ni.attributes].forEach((a) => { if (a.name !== 'src' && old.getAttribute(a.name) !== a.value) old.setAttribute(a.name, a.value); });
          old.setAttribute('src', want.src);
        };
        const p = ni.decode ? ni.decode() : null;
        if (p && p.then) p.then(put, put); else put();
      });
    }
    // «Fjern»-feltet avdekket: spilleren står 1/3 ut (px), haptic selection
    _miniRmOpen(mini, px, id) {
      this._mDrag = null; this._mRm = { id, px };
      if (mini) { mini.classList.remove('drag'); mini.style.setProperty('--mx', px.toFixed(1) + 'px'); mini.style.setProperty('--my', '0px'); }
      const f = this._portal && this._portal.shadowRoot.querySelector('[data-mrmf]'); if (f) f.classList.add('on');
      M.haptic('selection');
      this._schedule(true);
    }
    // Lukk «Fjern» / fjær tilbake etter et kort sveip
    _miniRmClose(mini) {
      mini = mini || (this._portal && this._portal.shadowRoot.querySelector('[data-mini]'));
      this._mDrag = null; this._mRm = null;
      if (mini) { mini.classList.remove('drag'); mini.style.setProperty('--mx', '0px'); mini.style.setProperty('--my', '0px'); }
      const f = this._portal && this._portal.shadowRoot.querySelector('[data-mrmf]');
      clearTimeout(this._mRmT);
      this._mRmT = setTimeout(() => { if (f && !this._mRm && !this._mDrag) f.classList.remove('on'); }, 220);
      this._schedule(true);
    }
    // Fiks 50 A · «Fjern»: glir helt ut mot høyre og fjerner BARE den viste spilleren (per entity_id, sessionStorage) –
    // karusellen hopper til neste (eller forrige, hvis det var den siste) + toast «<navn> fjernet». Var det den siste
    // spilleren, skjules mini-spilleren («Mini-spilleren er skjult» med «Angre»).
    _miniRmGo(dir, mini) {
      mini = mini || (this._portal && this._portal.shadowRoot.querySelector('[data-mini]'));
      const id = this._mCur, L = (this._mLast || []).slice(), i = L.indexOf(id), rest = L.filter((x) => x !== id);
      M.haptic('medium');
      if (!id) return;
      const name = this._miniName(id), prevGone = mGone.get(), prevHid = mStore.get();
      this._mGone = true; // skjult mens den glir ut (ingen hass-tegning henter den tilbake midt i animasjonen)
      if (mini) {
        mini.classList.remove('drag');
        const W = mini.offsetWidth || 400;
        this._mDrag = { mx: W + 40, my: 0 };
        mini.style.setProperty('--mx', this._mDrag.mx + 'px'); mini.style.setProperty('--my', '0px');
        mini.classList.add('off');
      }
      const f = this._portal && this._portal.shadowRoot.querySelector('[data-mrmf]'); if (f) f.classList.remove('on');
      clearTimeout(this._mGoT);
      this._mGoT = setTimeout(() => {
        this._mDrag = null; this._mRm = null; this._mGone = false; this._mExp = null; this._mVolId = null;
        const h = this.hass, s = h && h.states[id], G = { ...(mGone.get() || {}) };
        G[id] = { st: s ? s.state : '', cid: mCid(s) };
        mGone.set(G);
        if (rest.length) {
          this._mCur = rest[Math.min(Math.max(0, i), rest.length - 1)];
          this._mFresh = false;
          this._mSnap = true; clearTimeout(this._mSnapT); this._mSnapT = setTimeout(() => { this._mSnap = false; }, 80); // ikke gli tilbake fra høyre
          if (this.config.toasts !== false) M.toast(name + ' fjernet', { icon: 'mdi:trash-can-outline' });
        } else {
          this._mUndo = { prev: prevHid, gone: prevGone, until: Date.now() + 5000 };
          clearTimeout(this._mUndoT);
          this._mUndoT = setTimeout(() => { this._mUndo = null; this._schedule(true); }, 5100);
        }
        this._schedule(true);
      }, 260);
    }
    // Skjul mini-spilleren til neste avspilling (19.7: avspillingen fortsetter)
    _miniHide() {
      const h = this.hass;
      if (!h) return;
      const snap = {};
      (this._mLast || []).concat(M.all(h, 'media_player')).forEach((x) => { const t = h.states[x]; if (t) snap[x] = { st: t.state, sig: mSig(t) }; });
      mStore.set({ s: snap, t: Date.now() });
      this._mVolId = null; this._mExp = null;
      this._schedule(true);
    }
    // Dra på volum-pillen → volume_set (throttlet 150 ms), pillen lukkes 3 s etter siste justering
    _miniVolDrag(vp, e) {
      const id = vp.dataset.vol, fill = vp.querySelector('.mvf'), lab = vp.querySelector('.mvl b');
      let last = 0, pend = null;
      const call = (v) => { last = Date.now(); pend = null; M.call(this.hass, 'media_player', 'volume_set', { entity_id: id, volume_level: v }); };
      const send = (v) => { const dt = Date.now() - last; clearTimeout(this._mVT); if (dt >= 150) call(v); else { pend = v; this._mVT = setTimeout(() => { if (pend != null) call(pend); }, 150 - dt); } };
      const at = (ev) => {
        const r = vp.getBoundingClientRect(), v = Math.round(Math.max(0, Math.min(1, (ev.clientX - r.left) / r.width)) * 100) / 100;
        if (this._mVolV && this._mVolV.id === id && this._mVolV.v === v) { this._mVolV.t = Date.now(); return; }
        this._mVolV = { id, v, t: Date.now() };
        if (fill) fill.style.width = v * 100 + '%';
        if (lab) lab.textContent = Math.round(v * 100) + '%';
        send(v);
        this._miniVolTimer();
      };
      try { vp.setPointerCapture(e.pointerId); } catch (x) { /* */ }
      M.haptic('selection');
      // 36.9: dra slideren mens dempet → slå av demping
      const st = this.hass && this.hass.states[id];
      if (st && st.attributes && st.attributes.is_volume_muted) M.call(this.hass, 'media_player', 'volume_mute', { entity_id: id, is_volume_muted: false });
      at(e);
      const mv = (ev) => { ev.stopPropagation(); at(ev); };
      const up = () => { vp.removeEventListener('pointermove', mv); vp.removeEventListener('pointerup', up); vp.removeEventListener('pointercancel', up); if (pend != null) { clearTimeout(this._mVT); call(pend); } this._miniVolTimer(); };
      vp.addEventListener('pointermove', mv); vp.addEventListener('pointerup', up); vp.addEventListener('pointercancel', up);
    }
    // Fiks 19.15: er spilleren en TV? device_class tv, valgt som TV i Media (M.mediaPlayers / Media-kortets config) eller remote.* på samme enhet
    _miniTv(id) {
      const h = this.hass, a = ((h.states[id] || {}).attributes) || {};
      const mb = M.__mediaBus && M.__mediaBus['#media'];
      const p = M.mediaPlayers ? M.mediaPlayers(h, (mb && mb.cfg) || NOCFG, true).all.find((x) => x.id === id) : null;
      let tv = a.device_class === 'tv' || !!(p && p.kind === 'tv');
      const e = !tv && M.regEntry ? M.regEntry(h, id) : null;
      if (e && e.device_id) tv = M.all(h, 'remote', (s, x) => (M.regEntry(h, x) || {}).device_id === e.device_id).length > 0;
      return { tv, pc: (p && p.pc) || {} };
    }
    // Ett volumtrinn (−/+): samme tjeneste som «Volum styres av» i Media (knapp/bryter/skript når valgt, ellers media_player.volume_up/down)
    _miniStep(id, dir) {
      const h = this.hass, pc = this._miniTv(id).pc, ent = pc.volume === 'buttons' ? pc[dir > 0 ? 'volume_up' : 'volume_down'] : null;
      this._miniVolTimer();
      if (ent) {
        const d = String(ent).split('.')[0], sv = d === 'button' || d === 'input_button' ? 'press' : 'turn_on';
        return M.call(h, /^(button|input_button|script|scene|switch|light|input_boolean)$/.test(d) ? d : 'homeassistant', sv, { entity_id: ent });
      }
      return M.call(h, 'media_player', dir > 0 ? 'volume_up' : 'volume_down', { entity_id: id });
    }
    _miniVolTimer() {
      clearTimeout(this._mVC);
      this._mVC = setTimeout(() => { if (this._mVolId) { this._mVolId = null; this._schedule(true); } }, 3000);
    }
    _miniHold(kind, id) {
      const h = this.hass, s = h && h.states[id];
      if (!s) return;
      const toast = (t, o) => { if (this.config.toasts !== false) M.toast(t, o); };
      if (kind === 'info') return M.moreInfo(this, id);
      if (kind === 'mute') {
        const mute = !s.attributes.is_volume_muted;
        M.call(h, 'media_player', 'volume_mute', { entity_id: id, is_volume_muted: mute });
        return toast(mute ? 'Dempet' : 'Lyd på', { icon: mute ? 'mdi:volume-off' : 'mdi:volume-high', duration: 1400 }); // 36.9: 1,4 s
      }
      if (kind === 'hide') {
        // Fiks 19.7: skjuler BARE mini-spilleren – ingen media_pause/media_play_pause, avspillingen fortsetter uendret
        this._miniHide(id);
        return toast('Mini-spilleren er skjult');
      }
      return undefined;
    }
    _miniAction(name, el) {
      const h = this.hass, id = el.dataset.id, sr = this._portal && this._portal.shadowRoot;
      if (name === 'mplay') return M.call(h, 'media_player', 'media_play_pause', { entity_id: id });
      if (name === 'mvol') { this._mVolId = this._mVolId === id ? null : id; if (this._mVolId) this._miniVolTimer(); return this._schedule(true); }
      if (name === 'mvstep') return this._miniStep(id, Number(el.dataset.d));
      if (name === 'mexp') { this._mExp = null; return this._schedule(true); } // 22.8: ⌄ lukker
      if (name === 'mrm') return this._miniRmGo('right'); // 35.3: «Fjern» i det røde feltet
      if (name === 'mundo') { mStore.set(this._mUndo ? this._mUndo.prev : null); if (this._mUndo && 'gone' in this._mUndo) mGone.set(this._mUndo.gone); this._mUndo = null; this._mFresh = true; return this._schedule(true); }
      if (name === 'mxtrk') return M.call(h, 'media_player', Number(el.dataset.d) < 0 ? 'media_previous_track' : 'media_next_track', { entity_id: id });
      if (name === 'mx10') {
        const P = mPos(h.states[id]), sv = this._mSeekV, cur = sv && sv.id === id && Date.now() - sv.t < 2500 ? sv.v : P.pos;
        if (cur == null || !P.dur) return undefined;
        const v = Math.max(0, Math.min(P.dur, cur + Number(el.dataset.d)));
        this._mSeekV = { id, v, t: Date.now() };
        this._schedule(true);
        return M.call(h, 'media_player', 'media_seek', { entity_id: id, seek_position: Math.round(v) });
      }
      if (name === 'mdot') { // Fiks 50 A: prikkene hopper direkte til spilleren
        const sw = sr && sr.querySelector('.msw'), i = Number(el.dataset.i), row = sw && sw.children[i];
        if (row && row.dataset.mid) this._mCur = row.dataset.mid;
        if (sw) sw.scrollTo({ left: i * sw.clientWidth, behavior: 'smooth' });
        return undefined;
      }
      if (name === 'mrow') {
        // Media-popupen med denne spilleren valgt (Media-kortets onOpen velger standardfane først → velg etterpå)
        M.openPopup('#media');
        const pick = () => { const b = M.__mediaBus && M.__mediaBus['#media']; if (!b || !b.main || typeof b.main.select !== 'function' || !M.mediaPlayers) return; const p = M.mediaPlayers(this.hass, b.cfg || NOCFG).all.find((x) => x.id === id); if (p) b.main.select(p.kind, id); };
        setTimeout(pick, 150); setTimeout(pick, 500);
      }
      return undefined;
    }

    // Legg padding på dashbordelementet så navbaren ikke dekker innhold. null = gjenopprett.
    _reserve(v) {
      const el = this._dEl;
      if (!el || !el.style) return;
      if (!el.__mshPad) el.__mshPad = { bottom: el.style.paddingBottom, left: el.style.paddingLeft };
      const o = el.__mshPad;
      if (!v || this.config.reserve_space === false) {
        el.style.paddingBottom = o.bottom; el.style.paddingLeft = o.left;
        if (!v) delete el.__mshPad;
        return;
      }
      const b = v.bottom != null ? `calc(${v.bottom}px + env(safe-area-inset-bottom, 0px))` : o.bottom;
      const l = v.left != null ? v.left + 'px' : o.left;
      if (el.style.paddingBottom !== b) el.style.paddingBottom = b;
      if (el.style.paddingLeft !== l) el.style.paddingLeft = l;
    }

    // Er popupen til knappen åpen nå? (location.hash = knappens hash)
    _isOpen(id) {
      if (!id || id === '__more' || !location.hash) return false;
      const h = hashOf(norm(this.config), id);
      return !!h && h === location.hash;
    }

    onAction(name, el, ev) {
      const N = norm(this.config);
      if (name === 'go') {
        const id = el.dataset.id;
        if (orbitOn() && id?.startsWith('__orbit_')) {
          this._closeMenu(true);
          if (location.hash) M.closePopup();
          M.orbitGo(id.slice(8));
          return;
        }
        if (id === '__more') {
          if (this._inline) return;
          if (this.ui.menu) return this._closeMenu();
          const r = el.getBoundingClientRect(), nav = el.closest('nav'), nr = nav ? nav.getBoundingClientRect() : r;
          const ncs = nav ? getComputedStyle(nav) : null;
          return this._openMenu({ cx: r.left + r.width / 2, right: this._wide(this._dash().width) ? nr.right : r.right, top: r.top, bottom: nr.bottom, navL: nr.left, navW: nr.width, navT: nr.top, navH: nr.height, navBg: ncs ? (ncs.backgroundImage !== 'none' ? ncs.backgroundImage + ',' : '') + ncs.backgroundColor : '', navC: ncs ? ncs.color : '', navR: ncs ? ncs.borderTopLeftRadius : '' });
        }
        const hap = this._goHap; this._goHap = null;
        const fromMenu = !!this.ui.menu;
        this._closeMenu(true); // Fiks 52: menyen fjernes straks (ingen lukke-animasjon, ingen ny tegning)
        if (this.ui.compact) this.setUI({ compact: false }); // Fiks 52: ingen tegning når den allerede er full størrelse
        if (hashOf(N, id) === '#media') { if (mStore.get()) mStore.set(null); mGone.set(null); } // Fiks 19.7: Media i navbaren henter den skjulte mini-spilleren tilbake
        // Popupen til knappen er allerede åpen → lukk den (fasit Hjem v2: isOpen ? closePop() : open…).
        // Gjelder bunn, glass (slipp etter dra), rail og «Mer»-menyen – alle går via denne handlingen.
        // Dobbel hendelse ved åpning (f.eks. klikk + syntetisk klikk etter glass-slipp, dobbelttrykk): samme knapp < 400 ms
        // etter at den åpnet popupen lukker ikke – ellers fjernes hashen med én gang (Fiks 12).
        if (this._isOpen(id)) { if (this._opened && this._opened.id === id && Date.now() - this._opened.t < 400) return; M.closePopup(); return; } // Fiks 52: location-changed → _hashSync (ingen hel tegning)
        const b = N.B[id] || {};
        if (b.custom && b.action) this._run(b);
        const h = hashOf(N, id);
        if (h) { this._opened = { id, t: Date.now() }; this._goPopup(h, hap, fromMenu); }
        else { if (hap && hap !== 'off') M.haptic(hap); if (M.tap) M.tap.run(this, tapOf(N, id)); } // dashbord-sti / URL
        return;
      }
      if (name[0] === 'm' && /^m(play|vol|vstep|dot|row|exp|x10|xtrk|rm|undo)$/.test(name)) return this._miniAction(name, el); // Fiks 17.26
      if (name === 'mclose') { if (Date.now() - (this._menuT || 0) < 300) return; return this._closeMenu(); }
      if (name === 'mtool') {
        this._closeMenu(); // Fiks 52: uten ny tegning
        if (el.dataset.id === '__tilpass') return this._tilpassSheet(); // 24.5
        if (el.dataset.id === '__all') { return window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: 'tilpass-alt' } })); } // 23.7
        if (el.dataset.id === '__edit') { return window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: 'navbar' } })); }
        if (el.dataset.id === '__kiosk') { return M.kioskSheet && M.kioskSheet(this); }
        if (el.dataset.id === '__hdr') { return window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: 'header' } })); }
        if (el.dataset.id === '__home') { return window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: 'home' } })); }
        return;
      }
      return super.onAction(name, el, ev);
    }

    // «Mer»-menyen (Fiks 3 · 8): åpnes på click (portalens klikk-lytter stopper propagering), eksplisitt open/close.
    // Lukke-lytteren kobles på i neste frame og ignorerer alt de første 300 ms; utenfor = composedPath uten menyen/knappen.
    _openMenu(at) {
      this._menuT = Date.now();
      this.setUI({ menu: true, compact: false, menuAt: at });
      setTimeout(() => { if (this.ui.menu) this._schedule(true); }, 320); // slipp bakteppets pointer-events-vern
      if (!this._outside) {
        this._outside = (e) => {
          if (!this.ui.menu) { window.removeEventListener('click', this._outside, true); return; }
          if (Date.now() - (this._menuT || 0) < 300) return;
          const sr = this._portal && this._portal.shadowRoot, path = e.composedPath();
          if (sr && path.some((n) => n.nodeType === 1 && (n.hasAttribute('data-menu') || n.dataset.id === '__more' || n.classList.contains('mbg')))) return; // egne handlere
          this._closeMenu();
        };
      }
      requestAnimationFrame(() => { if (this.ui.menu) window.addEventListener('click', this._outside, true); });
    }
    // Fiks 52: menyen lukkes uten animasjon og uten ny tegning – menyens noder (bakteppe + boks) fjernes direkte og
    // indikatoren flyttes (_syncNav). Neste vanlige tegning har heller ingen meny (ui.menu = false).
    _closeMenu(silent) {
      if (this._outside) window.removeEventListener('click', this._outside, true);
      if (!this.ui.menu) return silent;
      this.setUI({ menu: false }, true);
      const sr = this._portal && this._portal.shadowRoot;
      if (!sr) { this._schedule(true); return silent; }
      sr.querySelectorAll('.mbg, .mpos').forEach((n) => n.remove()); // Fiks 54: ligger i menyens egen seksjon ([data-sec=menu])
      if (this._pSec) this._pSec.menu = '';
      this._syncNav();
      return silent;
    }
    // Fiks 52 · rekkefølgen når en knapp/et menypunkt åpner en popup: (1) menyen er lukket (over, uten animasjon),
    // (2) location.hash settes, (3) ÉN haptic. Android: hashen settes først i rammen ETTER at rammen uten meny er tegnet
    // (2 × rAF, ~33 ms – godt under 180 ms), så menyens blur aldri står samtidig med Bubble-popupens åpning/bygging.
    // iOS/PC: straks, som før.
    _goPopup(h, hap, fromMenu) {
      const go = () => { M.openPopup(h); if (hap && hap !== 'off') M.haptic(hap); };
      if (fromMenu && M.perf && M.perf.android) { requestAnimationFrame(() => requestAnimationFrame(go)); return; }
      go();
    }
    // Fiks 52: bare navbarens egen tilstand etter hash-bytte (se _onHashNav)
    _hashSync() {
      this._syncHide(); // Fiks 57 C
      const P = this._portal, hh = location.hash, prev = this._hashPrev;
      if (hh === prev && !this.ui.menu) return; // samme hash (popstate + hashchange for ett bytte)
      this._hashPrev = hh;
      if (!P || this._inline) { if (this.ui.menu) this.setUI({ menu: false }); return; }
      if (this.ui.menu) this._closeMenu(); // f.eks. tilbake-knappen mens menyen er åpen
      P.toggleAttribute('data-ring', hh === '#ringeklokke');
      P.toggleAttribute('data-kart', hh === '#kart');
      this._syncNav();
      // Mini-spilleren avhenger av hashen (Media-popupen / «Skjul når en popup er åpen») → full tegning bare da
      const m = miniCfg(this.config);
      if (m.on !== false && (this._mShow || (this._mLast && this._mLast.length)) && (mHidePopOn(m) || m.hide_in_rooms !== false || (m.hide_in_media !== false && (hh === '#media' || prev === '#media')))) this._schedule(true);
    }
    // Aktiv knapp (prikk/farge) og indikatoren fra samme mal som tegningen (_navHtml) – bare attributtene kopieres.
    _syncNav() {
      const sr = this._portal && this._portal.shadowRoot, nav = sr && sr.querySelector('[data-nav]');
      if (!nav || !this._geoNav || this._inline) return;
      const t = document.createElement('template'), html = this._navHtml(norm(this.config), this._geoNav, false);
      t.innerHTML = html;
      const nn = t.content.querySelector('[data-nav]');
      if (!nn) return;
      const ind = nav.querySelector(':scope > .ind'), ni = nn.querySelector(':scope > .ind');
      if (ind && ni && ind.getAttribute('style') !== ni.getAttribute('style')) ind.setAttribute('style', ni.getAttribute('style'));
      nn.querySelectorAll(':scope > .it[data-key]').forEach((b) => {
        const o = nav.querySelector(`:scope > .it[data-key="${CSS.escape(b.dataset.key)}"]`);
        if (!o) return;
        if (o.className !== b.className) o.className = b.className;
        if (o.style.color !== b.style.color) o.style.color = b.style.color;
      });
      if (this._pSec) this._pSec.nav = html; // Fiks 54: DOM-en tilsvarer nå denne malen (bare aktiv knapp/indikator avhenger av hashen)
    }
    // Liquid glass-flagget for resten av dashbordet (MSH.glassOn): speiler navbarens config til <html data-ki-glass>
    _syncGlass() {
      const g = this.config && this.config.style === 'glass' ? '1' : '0', ds = document.documentElement.dataset;
      if (ds.kiGlass === g) return;
      ds.kiGlass = g;
      M.glassNotify(); // Tilpass-arkene følger navbar-stilen bare når Liquid Glass-temaet (theme.liquid_glass) ikke er satt
    }

    // Handlinger for egne knapper (autokonfig: første lås/alarm/garasjeport/TV/støvsuger).
    _run(b) {
      const h = this.hass, a = b.action || '', toast = (t) => { if (this.config.toasts !== false) M.toast(t); };
      const first = (dom, f) => (b.entity && String(b.entity).indexOf(dom + '.') === 0 ? b.entity : M.all(h, dom, f)[0] || null);
      if (a.indexOf('lock') === 0 || a === 'unlock') {
        const id = first('lock'); if (!id) return toast('Fant ingen dørlås');
        const locked = (h.states[id] || {}).state === 'locked';
        const svc = a === 'lock' ? 'lock' : a === 'unlock' ? 'unlock' : locked ? 'unlock' : 'lock';
        return M.call(h, 'lock', svc, { entity_id: id }).then(() => toast(svc === 'lock' ? 'Dørlås låst' : 'Dørlås låst opp'));
      }
      if (a.indexOf('alarm') === 0) {
        const id = first('alarm_control_panel'); if (!id) return toast('Fant ingen alarm');
        const s = h.states[id], armed = s && s.state !== 'disarmed';
        const arm = a === 'alarm_on' || (a === 'alarm_toggle' && !armed);
        if (s && s.attributes.code_format && (!arm || s.attributes.code_arm_required !== false)) return M.moreInfo(this, id);
        return M.call(h, 'alarm_control_panel', arm ? 'alarm_arm_away' : 'alarm_disarm', { entity_id: id }).then(() => toast(arm ? 'Alarm armert' : 'Alarm slått av'));
      }
      if (a === 'lights_on' || a === 'lights_off') return M.call(h, 'light', a === 'lights_on' ? 'turn_on' : 'turn_off', { entity_id: 'all' }).then(() => toast(a === 'lights_on' ? 'Alle lys på' : 'Alle lys av'));
      if (a.indexOf('light:') === 0) return M.call(h, 'light', 'toggle', { area_id: a.slice(6) }).then(() => toast('Lys ' + M.areaName(h, a.slice(6))));
      if (a === 'garage_toggle') { const id = first('cover', (s) => s.attributes.device_class === 'garage'); if (!id) return toast('Fant ingen garasjeport'); const op = (h.states[id] || {}).state === 'open'; return M.call(h, 'cover', 'toggle', { entity_id: id }).then(() => toast(op ? 'Garasjeporten lukkes' : 'Garasjeporten åpnes')); }
      if (a === 'tv_toggle') { const id = first('media_player', (s) => s.attributes.device_class === 'tv'); if (!id) return toast('Fant ingen TV'); const on = (h.states[id] || {}).state !== 'off'; return M.call(h, 'media_player', 'toggle', { entity_id: id }).then(() => toast(on ? 'TV slått av' : 'TV slått på')); }
      if (a === 'vac_toggle') { const id = first('vacuum'); if (!id) return toast('Fant ingen støvsuger'); const run = (h.states[id] || {}).state === 'cleaning'; return M.call(h, 'vacuum', run ? 'pause' : 'start', { entity_id: id }).then(() => toast(run ? 'Støvsuger pauset' : 'Støvsuger starter')); }
      if (a === 'service' && b.service) {
        const s = String(b.service).trim();
        if (h.states[s]) return M.toggle(h, s).then(() => toast(M.name(h, s)));
        const [d, sv] = s.split('.');
        if (d && sv) return M.call(h, d, sv, b.data || {}).then(() => toast(b.label || s));
      }
      return null;
    }

    customize(focus) {
      return M.openEditor(this, { cardClass: this.constructor, focus, tag: 'msh-navbar-editor' });
    }

    get styles() {
      return `${NAV_CSS}
        :host{min-height:0}
        .pv{display:flex;flex-direction:column;gap:10px;padding:12px;border-radius:24px;background:var(--ki-surface-3, var(--gray100,#2f2f2f));box-shadow:inset 0 0 0 1px rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.05*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
        .pvh{display:flex;align-items:center;gap:8px;font-size:12px;color:var(--ki-text-mid, var(--gray700,#979797))}
      `;
    }
  }
  // Fiks 57 C · felles tilgang til hide_in_popups (Vær-snarveien i Tilpass Vær / Tilpass Hjem → Popups → Vær og GUI-editoren)
  const liveNav = () => { const out = []; (M.liveCards || new Map()).forEach((set) => set.forEach((el) => { if (el && el.localName === 'msh-navbar-card') out.push(el); })); return out.find((x) => x.isConnected) || out[0] || null; };
  const navStoreCfg = () => { const id = M.CARD_IDS && M.CARD_IDS.navbar; const v = id && M.store && M.store.eff ? M.store.eff('cards.' + id) : null; return v && typeof v === 'object' ? v : {}; };
  M.navHideList = () => { const el = liveNav(); return hideListOf(el ? el._rawConfig || el._config : navStoreCfg()); };
  M.navHidesIn = (hash) => M.navHideList().includes(hideHash(hash));
  // Legg til / fjern én hash i listen og lagre navbarens config (ki-store via MSH.saveCardConfig, som _saveBar)
  M.setNavHide = async (hash, on) => {
    const h = hideHash(hash), L = M.navHideList().filter((x) => x !== h);
    if (on) L.push(h);
    const el = liveNav();
    if (el) return el._saveKeys({ hide_in_popups: L });
    const id = M.CARD_IDS && M.CARD_IDS.navbar;
    if (!id || !M.store) return null;
    const r = await M.store.set('cards.' + id, { ...(M.store.get('cards.' + id) || {}), hide_in_popups: L }, { immediate: true });
    window.dispatchEvent(new CustomEvent('ki-nav-hide', { detail: { list: L } }));
    return r;
  };
  M.define('msh-navbar-card', Navbar, 'MSH Navbar', 'Flytende navbar utenfor popups: bunn på mobil, rail til venstre på bred skjerm. Åpner popups via hash, merker med vilkår, «Mer»-meny og liquid glass.');

  /* ------------------------------------------------------------ editor («Tilpass navbar») */
  const Base = customElements.get('msh-editor');
  if (!Base || customElements.get('msh-navbar-editor')) return;
  const ED_CSS = `
    .nbx{display:grid;grid-template-columns:minmax(0,1fr);gap:8px}
    .nbx .gt{padding:8px 8px 2px;${M.tp.SEC}} /* felles seksjonstittel (MSH.tp.SEC) */
    /* Felles Tilpass-design: knappene ligger i ÉN gruppeflate med skillelinjer (som listene i de andre arkene) */
    .ngrp{${M.tp.GROUP}display:flex;flex-direction:column;overflow:hidden}
    .ngrp>.nrow{border-radius:0;background:none;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}
    .ngrp>*+.nrow{border-top:1px solid var(--ki-sheet-line, rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.06*var(--ki-wa-k,1)),var(--ki-wa-max,1))))}
    .ngrp>.ned{margin:0 8px 8px;background:var(--ki-sheet-in, var(--ki-surface-2, #404040));box-shadow:none}
    .ngrp .nghint{padding:14px 16px;${M.tp.SUB}font-size:13px}
    .nrow{display:flex;align-items:center;gap:6px;height:56px;padding:0 6px 0 16px;border-radius:28px;background:var(--ki-surface, #3a3a3a);min-width:0}
    .nrow .lb{flex:1;min-width:0;font-size:15px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .b36{width:36px;height:36px;border-radius:18px;flex:none;display:grid;place-items:center}
    /* Fiks 66: piler uten egen mørk pille – samme stille ikonknapper som resten av raden */
    .ud{display:flex;flex:none;border-radius:18px;background:none;padding:0}
    .ud button{width:32px;height:36px;border-radius:16px;display:grid;place-items:center;color:var(--ki-text-1, #e1e1e1)}
    .ud button.off{opacity:.25;pointer-events:none}
    .ned{display:flex;flex-direction:column;gap:14px;padding:14px;border-radius:22px;background:var(--ki-surface, #3a3a3a)}
    .fl{display:flex;flex-direction:column;gap:6px}
    .cap{font-size:13px;font-weight:500;color:var(--ki-text-1, #e1e1e1)}
    .i44{height:44px;border-radius:14px;padding:0 14px;background:var(--ki-bg, #232323);color:var(--ki-text, #fafafa);font-size:15px;width:100%;min-width:0}
    .icp{width:44px;height:44px;border-radius:22px;flex:none;display:grid;place-items:center;background:var(--ki-bg, #232323)}
    msh-icon-field{--msh-if-bg:var(--ki-bg, #232323);--msh-if-ic:var(--ki-surface, #3a3a3a)} msh-tap-picker{--msh-tp-bg:var(--ki-bg, #232323)}
    :host([glass]) msh-icon-field{--msh-if-bg:rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.25*var(--ki-ka-k,1))));--msh-if-ic:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.12*var(--ki-wa-k,1)),var(--ki-wa-max,1)))} :host([glass]) msh-tap-picker{--msh-tp-bg:rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.25*var(--ki-ka-k,1))))}
    .ln{display:flex;gap:8px;align-items:center}
    .sug{display:flex;gap:6px;flex-wrap:wrap;max-height:124px;overflow-y:auto;scrollbar-width:none}
    .chp{${M.tp.CHIP}padding:0 10px;flex:none}
    .chp.on{${M.tp.CHIP_ON}}
    .bdg{display:flex;flex-direction:column;gap:8px;padding-top:12px;border-top:1px solid rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.08*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .bh{display:flex;align-items:center;gap:8px}
    .bh .t{flex:1;font-size:13px;font-weight:500}
    .st{flex:none;font-size:11px;font-weight:600;padding:4px 9px;border-radius:10px;background:var(--ki-bg, #232323);color:var(--ki-text-3, #7f7f7f);white-space:nowrap}
    .st.red{background:${M.alpha(C.red, 0.2)};color:${M.theme ? M.theme.accentText(C.red) : C.red}}
    .st.amb{background:${M.alpha(C.orange, 0.2)};color:${M.theme ? M.theme.accentText(C.orange) : C.orange}}
    .rule{display:flex;flex-direction:column;gap:8px;padding:10px;border-radius:18px;background:var(--ki-surface-3, #2f2f2f)}
    .r1{display:flex;align-items:center;gap:6px}
    .epk{flex:1;min-width:0;height:38px;border-radius:12px;background:var(--ki-bg, #232323);display:flex;align-items:center;gap:8px;padding:0 10px}
    .epk .v{flex:1;min-width:0;display:flex;flex-direction:column}
    .epk .v b{font-size:12px;font-weight:500;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .epk .v i{font-style:normal;font-size:10px;color:var(--ki-text-3, #7f7f7f);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
    .d34{width:34px;height:34px;border-radius:17px;flex:none;display:grid;place-items:center;background:${M.alpha(C.red, 0.2)};color:${M.theme ? M.theme.accentText(C.red) : C.red}}
    .seg{display:flex;gap:2px;padding:3px;border-radius:15px;background:var(--ki-bg, #232323);flex:none}
    .seg button{height:28px;padding:0 10px;border-radius:12px;font-size:12px;font-weight:500;white-space:nowrap;color:var(--ki-text-2, #afafaf)}
    .seg button.on{background:${PINK};color:var(--ki-on-accent, #2f2f2f)}
    .i34{flex:1;min-width:0;height:34px;border-radius:10px;padding:0 10px;background:var(--ki-bg, #232323);color:var(--ki-text, #fafafa);font-size:13px;text-align:center}
    .i36{height:36px;border-radius:10px;padding:0 10px;background:var(--ki-bg, #232323);color:var(--ki-text, #fafafa);font-size:13px;width:100%}
    .rule .inp{height:36px;border-radius:10px;background:var(--ki-bg, #232323);font-size:12px}
    .hint{${M.tp.SUB}}
    .hint b{color:var(--ki-text-1, #c7c7c7);font-weight:600}
    .ol{height:44px;border-radius:22px;display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500;box-shadow:inset 0 0 0 1.5px rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.18*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .s44{height:44px;width:100%;border-radius:14px;padding:0 12px;background:var(--ki-bg, #232323);color:var(--ki-text, #fafafa);font-size:14px;color-scheme:dark;cursor:pointer}
    .dlb{height:44px;border-radius:22px;background:${M.alpha(C.red, 0.2)};color:${M.theme ? M.theme.accentText(C.red) : C.red};display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500}
    .rsb{height:44px;border-radius:22px;background:var(--ki-bg, #232323);display:flex;align-items:center;justify-content:center;gap:6px;font-size:14px;font-weight:500}
    .add{height:54px;border-radius:27px;box-shadow:inset 0 0 0 1.5px rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.18*var(--ki-wa-k,1)),var(--ki-wa-max,1)));display:flex;align-items:center;justify-content:center;gap:8px;font-size:15px;font-weight:500}
    .tg{height:54px;padding:0 14px 0 16px;border-radius:27px;background:var(--ki-surface, #3a3a3a);display:flex;align-items:center;justify-content:space-between;font-size:15px;font-weight:500;width:100%}
    .tg .tx2{display:flex;flex-direction:column;gap:2px;min-width:0;text-align:left}
    .tg .tx2 b{font-size:15px;font-weight:500} .tg .tx2 i{font-style:normal;font-size:12px;font-weight:400;color:var(--ki-text-mid, #979797)}
    .tg:has(.tx2){height:auto;min-height:62px;padding-top:8px;padding-bottom:8px;border-radius:24px;gap:10px}
    .trk{position:relative;width:50px;height:30px;border-radius:15px;flex:none;background:var(--ki-ctrl, #545454);transition:background .2s}
    .trk.on{background:${M.SWITCH_ON}} /* Fiks 26: rosa brytere */
    .knb{position:absolute;top:3px;left:3px;width:24px;height:24px;border-radius:12px;background:#c7c7c7;transition:left .2s}
    .trk.on .knb{left:23px;background:var(--ki-surface-3, #2f2f2f)}
    ${M.tp ? M.tp.sw('.trk', ' .knb') : ''} /* Runde 2: felles bryter (MSH.tp.sw) */
    .wseg{display:flex;gap:2px;padding:4px;border-radius:24px;background:var(--ki-surface, #3a3a3a)}
    .nbbot{display:flex;flex-direction:column;gap:6px;padding:10px 12px;border-radius:16px;background:var(--ki-surface, #3a3a3a)}
    .nbbot .ln{display:flex;align-items:center;gap:10px}
    ${M.tp.range('.nbbot input[type=range]')}
    .nbbot input[type=range]{flex:1;min-width:0;touch-action:none}
    .nbbot .nbbv{flex:none;min-width:48px;text-align:right;font-size:13px;color:var(--ki-text, #fafafa);font-variant-numeric:tabular-nums}
    .nbbot .rsb{flex:none;height:36px;padding:0 14px;border-radius:18px}
    :host([glass]) .nbbot{${M.glassSurface('row')}}
    /* Fiks 20.6: inni kortet «Plassering og oppførsel» (#3a3a3a) – rader på indre flate #404040, avstand-delen skilt med tynn linje */
    .nbpl .tg,.nbpl .wseg{background:var(--ki-surface-2, #404040)}
    .nbpl .gt{padding:6px 4px 0}
    .nbpl .gt.nbbl{font-size:12px;color:var(--ki-text-mid, #979797);margin-top:6px;padding:12px 4px 0;border-top:1px solid rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.06*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .nbpl .nbbot{padding:4px 4px 0;background:none}
    :host([glass]) .nbpl .nbbot{background:none;box-shadow:none;backdrop-filter:none;-webkit-backdrop-filter:none}
    .wseg button{flex:1;height:40px;border-radius:20px;font-size:14px;font-weight:500;color:var(--ki-text-2, #afafaf)}
    .wseg button.on{background:${PINK};color:var(--ki-on-accent, #2f2f2f)}
    .profs{display:grid;grid-template-columns:1fr 1fr;gap:8px}
    .prof{display:flex;flex-direction:column;align-items:center;gap:14px;padding:16px;border-radius:26px;background:var(--ki-surface, #3a3a3a);min-width:0}
    .prof.on{box-shadow:inset 0 0 0 2px ${C.pink}}
    .pvw{display:flex;gap:10px;padding:12px 14px;border-radius:24px;max-width:100%;overflow:hidden}
    .pvw.white{background:var(--ki-surface, #e1e1e1);color:var(--ki-text, #232323)}
    .pvw.glass{background:linear-gradient(180deg,rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.18*var(--ki-wa-k,1)),var(--ki-wa-max,1))),rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.06*var(--ki-wa-k,1)),var(--ki-wa-max,1))));color:var(--ki-text, #fafafa);box-shadow:inset 0 1px 0 rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.35*var(--ki-wa-k,1)),var(--ki-wa-max,1))),inset 0 0 0 0.5px rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.2*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
    .pft{display:flex;align-items:center;justify-content:space-between;width:100%;gap:6px}
    .pft .x{display:flex;flex-direction:column;gap:2px;text-align:left;min-width:0}
    .pft .x b{font-size:15px;font-weight:600} .pft .x i{font-style:normal;font-size:12px;color:var(--ki-text-mid, #979797)}
    /* Liquid glass (glassark, se 01-editor): rader/grupper = glassSurface('row'), spor/felt rgba(0,0,0,.25), aktivt segment = glassboble */
    :host([glass]) .nrow,:host([glass]) .ned,:host([glass]) .tg,:host([glass]) .prof,:host([glass]) .rule,:host([glass]) .rsb{${M.glassSurface('row')}}
    :host([glass]) .prof.on{box-shadow:inset 0 0 0 2px ${C.pink}}
    :host([glass]) .seg,:host([glass]) .wseg,:host([glass]) .ud,:host([glass]) .i44,:host([glass]) .icp,:host([glass]) .epk,:host([glass]) .i34,:host([glass]) .i36,:host([glass]) .s44,:host([glass]) .st,:host([glass]) .rule .inp{background:rgb(0 0 0/max(var(--ki-ka-min,0),calc(0.25*var(--ki-ka-k,1))))}
    :host([glass]) .seg,:host([glass]) .wseg{touch-action:pan-y}
    :host([glass]) .seg button.on,:host([glass]) .wseg button.on{${M.GLASS_BUBBLE}}
    :host([glass]) .seg button,:host([glass]) .wseg button,:host([glass]) .gt,:host([glass]) .cap,:host([glass]) .pft .x i{color:var(--ki-text-2, rgba(255,255,255,0.62))}
    :host([glass]) .chp:not(.on),:host([glass]) .trk:not(.on){background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.14*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
  `;

  class NavEditor extends Base {
    constructor() {
      super();
      // Fiks 18.6: «Avstand fra bunnen» oppdaterer navbaren live mens man drar (lagres ved slipp i _change)
      this.shadowRoot.addEventListener('input', (e) => {
        const t = e.target;
        if (!t.dataset || !t.dataset.nbbot) return;
        M.setNavBottom(t.value, false);
        const lb = t.parentNode && t.parentNode.querySelector('.nbbv');
        if (lb) lb.textContent = t.value + ' px';
      });
      // Fallgruve 2: dra i slideren skal ikke nå popupen/arket under
      ['pointerdown', 'touchstart', 'touchmove'].forEach((ev) => this.shadowRoot.addEventListener(ev, (e) => { if (e.target && e.target.dataset && e.target.dataset.nbbot) e.stopPropagation(); }, { passive: true }));
      // Ikonvelger (msh-icon-field) og «Handling» (msh-tap-picker) sender value-changed
      this.shadowRoot.addEventListener('value-changed', (e) => {
        const t = e.composedPath().find((n) => n.dataset && (n.dataset.nbicon || n.dataset.nbtap));
        if (!t) return;
        e.stopPropagation();
        const v = e.detail ? e.detail.value : null;
        if (t.dataset.nbicon) return this._btn(t.dataset.nbicon, { icon: v || undefined });
        const id = t.dataset.nbtap, isC = !!(norm(this._config).B[id] || {}).custom, tp = M.tap.norm(v);
        // 30.3 · hold_action: Ingen lagres ikke
        if (t.dataset.nbw === 'hold') return this._btn(id, { hold_action: !tp || tp.action === 'none' ? undefined : tp });
        // Standard (innebygd '#<id>' / egen knapp uten handling) lagres ikke; ellers tap_action i HA-format, gamle tap/hash fjernes
        const std = isC ? !tp || tp.action === 'none' : !tp || (tp.action === 'navigate' && canon(tp.navigation_path) === defHash(id));
        return this._btn(id, { tap_action: std ? undefined : tp, tap: undefined, hash: undefined });
      });
    }
    _field(f, key) {
      if (f.type === 'navbar') return this._navbar(f.part);
      if (f.type === 'nbplace') return this._nbPlace(); // Fiks 20.6
      if (f.type === 'nbkiosk') return this._nbKiosk(); // Fiks 23.5
      if (f.type === 'nbhidepop') return this._nbHidePop(); // Fiks 57 C
      return super._field(f, key);
    }
    _render() {
      super._render();
      if (!this.shadowRoot) return;
      this.shadowRoot.querySelectorAll('.seg,.wseg').forEach((s) => M.glassDrag(s, { axis: 'x' }));
    }
    // Fiks 23.5: kiosk-statusen følger hass (bryter-entiteten) og ki-store (kiosk.*) mens editoren er åpen
    set hass(h) {
      const ks = (x) => { const e = M.kioskEntity ? M.kioskEntity() : '', st = x && x.states && x.states[e]; return e + ':' + (st ? st.state : ''); };
      const first = !this._hass, ch = !first && ks(this._hass) !== ks(h);
      this._hass = h;
      if (first || ch) this._render();
    }
    get hass() { return this._hass; }
    connectedCallback() {
      super.connectedCallback();
      if (!this._kUnsub && M.store && M.store.subscribe) this._kUnsub = M.store.subscribe((d, p) => { if (!p || /^kiosk(\.|$)/.test(p)) this._render(); });
    }
    disconnectedCallback() { if (super.disconnectedCallback) super.disconnectedCallback(); if (this._kUnsub) { this._kUnsub(); this._kUnsub = null; } }
    // Fiks 23.5 · «Kiosk-modus»: ny vei inn til 22.9 (MSH.kioskSheet/kioskEntity/kioskCount, 53-kiosk.js) – ingen ny config.
    // Rad 1: status + bryter (input_boolean.toggle som toppkortet i kiosk-arket). Rad 2: åpner kiosk-arket oppå dette arket.
    _nbKiosk() {
      if (!M.kioskEntity) return '';
      const h = this._hass || {}, ent = M.kioskEntity(), s = h.states && h.states[ent], on = !!(s && s.state === 'on');
      const n = M.kioskCount ? M.kioskCount() : 0;
      return `<style>.nbk{display:flex;flex-direction:column;gap:2px;padding:6px;border-radius:24px;background:var(--ki-surface, #3a3a3a)}
        .nbk .kr{display:flex;align-items:center;gap:12px;min-height:56px;padding:6px 10px;border-radius:18px;text-align:left;color:inherit;width:100%;box-sizing:border-box}
        .nbk .kic{width:40px;height:40px;border-radius:20px;display:grid;place-items:center;flex:none;background:var(--ki-surface-2, #404040);color:var(--ki-text-2, #afafaf)}
        .nbk .kic.on{background:${PINK};color:var(--ki-on-accent, #2f2f2f)}
        .nbk .kt{flex:1;min-width:0;display:flex;flex-direction:column;gap:2px}
        .nbk .kt b{font-size:15px;font-weight:500} .nbk .kt i{font-style:normal;font-size:12px;color:var(--ki-text-mid, #979797);overflow-wrap:anywhere}
        .nbk .ksep{height:1px;margin:0 10px;background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.06*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}
        :host([glass]) .nbk{${M.glassSurface('row')}}</style>
        <div class="nbx"><span class="gt">Kiosk-modus</span></div>
        <div class="nbk" data-key="nbkiosk">
          <div class="kr"><span class="kic ${on ? 'on' : ''}">${M.icon('mdi:fit-to-screen-outline', 22)}</span><span class="kt"><b>Kiosk-modus er ${on ? 'på' : 'av'}</b><i>${esc(ent)}${s ? '' : ' · finnes ikke'} · påvirker ${n} valg</i></span>
            <button class="trk ${on ? 'on' : ''}" role="switch" aria-checked="${on}" aria-label="Kiosk-modus" data-a="nbkiosk"><span class="knb"></span></button></div>
          <div class="ksep"></div>
          <button class="kr" data-a="nbkset"><span class="kic">${M.icon('mdi:tune-variant', 22)}</span><span class="kt"><b>Kiosk-innstillinger</b><i>Hvem og hva</i></span>${M.icon('mdi:chevron-right', 22, 'color:var(--ki-text-3, #7f7f7f)')}</button>
        </div>`;
    }
    _patch(obj) {
      const keys = Object.keys(obj);
      if (!keys.length) return;
      let c = { ...(this._config || {}) };
      keys.slice(0, -1).forEach((k) => { if (obj[k] === undefined) delete c[k]; else c[k] = obj[k]; });
      this._config = c;
      const last = keys[keys.length - 1];
      this._set(last, obj[last]);
    }
    _btn(id, patch) {
      const B = { ...((this._config || {}).buttons || {}) };
      const n = { ...(B[id] || {}), ...patch };
      Object.keys(n).forEach((k) => { if (n[k] == null || n[k] === '') delete n[k]; });
      if (Object.keys(n).length) B[id] = n; else delete B[id];
      this._set('buttons', Object.keys(B).length ? B : undefined);
    }
    _rules(id, list) {
      const all = { ...((this._config || {}).badges || {}) };
      if (list && list.length) all[id] = list; else delete all[id];
      this._set('badges', Object.keys(all).length ? all : undefined);
    }
    _navbar(part) {
      const h = this._hass, c = this._config || {}, N = norm(c), sel = this._nbSel || null;
      const row = (key, id, i, list) => {
        const [icon, label] = catOf(N, id), hid = N.hidden.has(id), open = sel === id, b = N.B[id] || {}, isC = !!b.custom;
        const R = Array.isArray(N.badges[id]) ? N.badges[id] : [];
        let html = `<div class="nrow" data-key="r_${esc(id)}" style="opacity:${hid ? 0.55 : 1}">
          ${M.icon(icon, 22)}
          <span class="lb">${esc(label)}${R.length ? `<span style="display:inline-block;width:7px;height:7px;border-radius:4px;background:${C.red};margin-left:6px;vertical-align:middle"></span>` : ''}</span>
          <button class="b36" data-a="nbsel" data-id="${esc(id)}" title="Rediger">${M.icon('edit', 20, `color:${open ? C.pink : 'var(--ki-text-2, #afafaf)'}`)}</button>
          <div class="ud"><button class="${i > 0 ? '' : 'off'}" data-a="nbmv" data-k="${key}" data-i="${i}" data-d="-1" title="Flytt opp">${M.icon('expand_less', 20)}</button><button class="${i < list.length - 1 ? '' : 'off'}" data-a="nbmv" data-k="${key}" data-i="${i}" data-d="1" title="Flytt ned">${M.icon('expand_more', 20)}</button></div>
          <button class="b36" data-a="nbhide" data-id="${esc(id)}" title="Vis / skjul">${M.icon(hid ? 'visibility_off' : 'visibility', 20, `color:${hid ? 'var(--ki-text-lo, #696969)' : 'var(--ki-text-2, #afafaf)'}`)}</button>
          <button class="b36" data-a="nbswap" data-id="${esc(id)}" data-k="${key}" title="${key === 'bar' ? 'Flytt til Mer-menyen' : 'Flytt til navbaren'}" aria-label="${key === 'bar' ? 'Flytt til Mer-menyen' : 'Flytt til navbaren'}">${M.icon(key === 'bar' ? 'mdi:arrow-down-bold-circle-outline' : 'mdi:arrow-up-bold-circle-outline', 22, 'color:var(--ki-text-2, #afafaf)')}</button>
        </div>`;
        if (!open) return html;
        const base = CAT[id] || ['star', 'Ny knapp'];
        const curIcon = b.icon || base[0];
        const sug = [...new Set([base[0], ...ICON_SUG])];
        const anyOn = R.some((x) => ruleHit(x, h.states[x.entity]));
        const rules = R.map((x, ri) => {
          const s = h.states[x.entity], hit = ruleHit(x, s), op = x.op || '=', num = op === '>' || op === '<';
          const unit = s && s.attributes.unit_of_measurement ? s.attributes.unit_of_measurement : '';
          return `<div class="rule" data-key="ru_${esc(id)}_${ri}">
            <div class="r1">
              <div class="epk">${M.icon(x.entity ? M.domainIcon(x.entity, s) : 'sensors', 18, 'color:var(--ki-text-2, #afafaf)')}<span class="v"><b>${esc(x.entity ? (s ? s.attributes.friendly_name || x.entity : x.entity) : 'Ikke valgt')}</b><i>${esc(x.entity ? x.entity + (s ? '' : ' · finnes ikke') : 'Velg entitet under')}</i></span></div>
              <span class="st ${hit ? 'amb' : ''}">${hit ? 'Slår til nå' : 'Ikke nå'}</span>
              <button class="d34" data-a="nbrdel" data-id="${esc(id)}" data-i="${ri}" title="Fjern">${M.icon('delete', 18)}</button>
            </div>
            ${this._search({ type: 'entity' }, `nbq_${id}_${ri}`, 'nbent', `${id}|${ri}`, x.entity ? 'Bytt entitet …' : 'Søk entitet …')}
            <div class="r1"><div class="seg">${OPS.map(([o, l]) => `<button class="${op === o ? 'on' : ''}" aria-selected="${op === o}" data-a="nbrop" data-id="${esc(id)}" data-i="${ri}" data-v="${esc(o)}">${l}</button>`).join('')}</div>
              <input class="i34" data-nbf="rval" data-id="${esc(id)}" data-i="${ri}" value="${esc(x.value ?? '')}" placeholder="${num ? '0' : 'on, open'}">${unit && num ? `<span style="font-size:12px;color:var(--ki-text-mid, #979797);flex:none">${esc(unit)}</span>` : ''}</div>
            <span class="hint">${num ? 'Tallverdi – prikken vises når entiteten er over/under.' : 'Skill flere tilstander med komma – én av dem holder (||).'} Nå: <b>${esc(s ? M.fmtState(h, x.entity) + (num ? '' : ` (${s.state})`) : '–')}</b></span>
            <input class="i36" data-nbf="rtext" data-id="${esc(id)}" data-i="${ri}" value="${esc(x.text || '')}" placeholder="Tekst i varselet">
          </div>`;
        }).join('');
        const tgt = [['', 'Ingen'], ...POPS.map(([k, , l]) => [defHash(k), l]), ...M.areas(h).map((a) => ['#' + a.id, a.name]), ...M.all(h, 'person').map((p) => ['#person-' + p.split('.')[1], 'Person · ' + M.name(h, p)])];
        (M.popupOptions ? M.popupOptions(h) : []).forEach((o) => { if (!tgt.some((t) => t[0] === o[0])) tgt.push(o); }); // egne popups
        const curH = hashOf(N, id);
        if (curH && !tgt.some((t) => t[0] === curH)) tgt.push([curH, curH]);
        const acts = [...ACTS.map(([k, , l]) => [k, l]), ...M.areas(h).map((a) => ['light:' + a.id, 'Lys ' + a.name])];
        html += `<div class="ned" data-key="e_${esc(id)}">
          <div class="fl"><span class="cap">Navn</span><input class="i44" data-nbf="label" data-id="${esc(id)}" value="${esc(b.label || (isC ? '' : ''))}" placeholder="${esc(isC ? 'Navn på knappen' : base[1])}"></div>
          <div class="fl"><span class="cap">Ikon</span>
            ${M.iconPicker ? M.iconPicker.html({ key: 'nbic_' + id, value: b.icon ? M.iconName(b.icon) : '', placeholder: M.iconName(base[0]), label: 'Ikon · ' + (b.label || base[1]), attrs: `data-nbicon="${esc(id)}"` })
    : `<div class="ln"><span class="icp">${M.icon(curIcon, 22)}</span><input class="i44" data-nbf="icon" data-id="${esc(id)}" value="${esc(b.icon || '')}" placeholder="${esc(base[0])}" style="flex:1"></div>`}
            <div class="sug">${sug.map((ic) => `<button class="chp ${curIcon === ic ? 'on' : ''}" data-a="nbicon" data-id="${esc(id)}" data-v="${esc(ic)}" title="${esc(ic)}">${M.icon(ic, 16)}</button>`).join('')}</div></div>
          <div class="bdg">
            <div class="bh">${M.icon('circle', 18, `color:${M.theme ? M.theme.accentText(C.red) : C.red}`)}<span class="t">Varselprikk</span><span class="st ${R.length && anyOn ? 'red' : ''}">${!R.length ? 'Ingen vilkår' : anyOn ? 'Vises nå' : 'Skjult nå'}</span></div>
            ${rules}
            <button class="ol" data-a="nbradd" data-id="${esc(id)}">${M.icon('add', 20)}Legg til vilkår</button>
            <span class="hint">Prikken vises når minst ett vilkår slår til.</span>
          </div>
          ${isC ? `<div class="fl"><span class="cap">Når du trykker · handling</span><select class="s44" data-nbf="action" data-id="${esc(id)}">${acts.map(([k, l]) => `<option value="${esc(k)}" ${String(b.action || '') === k ? 'selected' : ''}>${esc(l)}</option>`).join('')}</select>
            ${b.action === 'service' ? `<input class="i44" data-nbf="service" data-id="${esc(id)}" value="${esc(b.service || '')}" placeholder="Tjeneste eller entitet, f.eks. script.godnatt">` : ''}
            ${ACT_DOM[b.action] ? `<span class="cap">Entitet · ${b.entity ? esc(M.name(h, b.entity)) + ' (' + esc(b.entity) + ')' : 'auto: ' + esc(M.all(h, ACT_DOM[b.action])[0] || 'fant ingen')}</span>${this._search({ type: 'entity', domain: ACT_DOM[b.action] }, 'nbbe_' + id, 'nbbent', id, b.entity ? 'Bytt …' : 'Velg ' + ACT_DOM[b.action] + ' …')}${b.entity ? `<button class="rsb" data-a="nbbclr" data-id="${esc(id)}">${M.icon('restart_alt', 18)}Bruk auto</button>` : ''}` : ''}</div>` : ''}
          ${M.tap ? `<div class="fl"><span class="cap">${isC ? 'Når du trykker, og så' : 'Når du trykker'}</span>${M.tap.html({ key: 'nbtap_' + id, value: tapOf(N, id) || { action: 'none' }, style: c.action_style, entity: '', attrs: `data-nbtap="${esc(id)}" data-nbw="tap"` })}</div>
            <div class="fl"><span class="cap">Når du holder inne</span>${M.tap.html({ key: 'nbhold_' + id, value: holdOf(N, id) || { action: 'none' }, style: c.action_style, noneHint: 'Hold og dra flytter knappen. Ingen egen hold-handling.', attrs: `data-nbtap="${esc(id)}" data-nbw="hold"` })}</div>`
    : `<div class="fl"><span class="cap">${isC ? 'Og åpne popup' : 'Åpner popup'}</span><select class="s44" data-nbf="hash" data-id="${esc(id)}">${tgt.map(([k, l]) => `<option value="${esc(k)}" ${curH === k ? 'selected' : ''}>${esc(l)}${k ? ' · ' + esc(k) : ''}</option>`).join('')}</select></div>`}
          ${isC ? `<button class="dlb" data-a="nbdel" data-id="${esc(id)}">${M.icon('delete', 18)}Slett knappen</button>` : `<button class="rsb" data-a="nbreset" data-id="${esc(id)}">${M.icon('restart_alt', 18)}Nullstill til ${esc(base[1])}</button>`}
        </div>`;
        return html;
      };
      const group = (key, title) => `<span class="gt">${title}</span><div class="ngrp" data-key="g_${key}">${N[key].map((id, i, l) => row(key, id, i, l)).join('') || '<span class="nghint">Ingen knapper</span>'}</div>`;
      const style = c.style || 'white';
      const pvIcons = N.bar.filter((id) => !N.hidden.has(id)).map((id) => catOf(N, id)[0]).concat(['more_horiz']);
      // Fiks 20.6: knappene øverst · «Plassering og oppførsel» (schema-seksjonen, med Visning/Bredde/Avstand – _nbPlace) · så Stil og Mini-spiller
      if (part !== 'style') return `<style>${ED_CSS}</style><div class="nbx">
        ${group('bar', 'I navbaren')}
        ${group('more', 'I Mer-menyen')}
        <span class="gt">Ny knapp</span>
        <button class="add" data-a="nbadd">${M.icon('add', 22)}Legg til knapp</button>
      </div>`;
      return `<div class="nbx">
        <span class="gt">Stil</span>
        <div class="profs">${[['white', 'Standard', 'Hvit navbar'], ['glass', 'Glass', 'Glass-navbar med linse']].map(([k, l, sub]) => `<button class="prof ${style === k ? 'on' : ''}" data-a="nbstyle" data-v="${k}">
          <span class="pvw ${k}">${pvIcons.slice(0, 5).map((ic) => M.icon(ic, 18)).join('')}</span>
          <span class="pft"><span class="x"><b>${l}</b><i>${sub}</i></span>${M.icon('check_circle', 24, `color:${M.theme ? M.theme.accentText(C.pink) : C.pink};opacity:${style === k ? 1 : 0}`)}</span></button>`).join('')}</div>
        ${M.store ? `<button class="tg" data-a="nbtheme" data-v="${M.glassOn() ? 0 : 1}"><span class="tx2"><b>Glass i menyer og Tilpass-ark</b><i>Gjennomsiktige ark med uskarp bakgrunn · gjelder deg på alle enheter</i></span><span class="trk ${M.glassOn() ? 'on' : ''}"><span class="knb"></span></span></button>` : ''}
        <span class="gt">Mini-spiller</span>
        ${this._mini(c)}
      </div>`;
    }
    // Fiks 20.6: siste del av kortet «Plassering og oppførsel»: Visning-bryterne → Bredde → Avstand fra bunnen (skilt med tynn linje)
    _nbPlace() {
      const c = this._config || {}, W = c.width || 'std';
      const tog = (label, name, on) => `<button class="tg" data-a="nbtog" data-k="${name}" data-v="${on ? 0 : 1}">${esc(label)}<span class="trk ${on ? 'on' : ''}"><span class="knb"></span></span></button>`;
      return `<div class="nbx nbpl" data-key="nbpl">
        <span class="gt">Visning</span>
        ${tog('Vis navn', 'show_names', !!c.show_names)}
        ${tog('Vis navn i menyen', 'menu_names', c.menu_names !== false)}
        <span class="gt">Bredde</span>
        <div class="wseg">${[['kompakt', 'Kompakt'], ['std', 'Standard'], ['full', 'Full']].map(([k, l]) => `<button class="${W === k ? 'on' : ''}" aria-selected="${W === k}" data-a="nbw" data-v="${k}">${l}</button>`).join('')}</div>
        ${this._nbBottom()}
      </div>`;
    }
    // Fiks 57 C · «Skjul navbar og Now Playing i popups»: flervalg av alle popups (MSH.allPopups) + hasher i listen som ikke
    // finnes (egne). Lagres som hide_in_popups (alltid eksplisitt liste, [] = aldri skjul). Samme felt i Tilpass navbar og GUI-editoren.
    _nbHidePop() {
      const c = this._config || {}, L = hideListOf(c), pops = M.allPopups ? M.allPopups(this._hass) : [];
      const opts = pops.map((p) => [p.hash, p.name, p.icon || 'mdi:card-outline']);
      if (!opts.some((o) => o[0] === '#vaer')) opts.unshift(['#vaer', 'Vær', 'mdi:weather-partly-cloudy']);
      L.forEach((x) => { if (!opts.some((o) => o[0] === x)) opts.push([x, x, 'mdi:pound']); });
      opts.sort((a, b) => (L.includes(b[0]) ? 1 : 0) - (L.includes(a[0]) ? 1 : 0)); // valgte først (stabil sortering)
      const def = L.length === 1 && L[0] === '#vaer';
      return `<style>.nbhp .hpl{display:flex;flex-wrap:wrap;gap:6px;padding:0 2px}.nbhp .chp.hp{height:36px;padding:0 12px 0 10px;border-radius:18px}.nbhp .chp.hp:not(.on){background:var(--ki-surface-2, #404040)}:host([glass]) .nbhp .chp.hp:not(.on){background:rgb(var(--ki-wa-c,255 255 255)/clamp(var(--ki-wa-min,0),calc(0.14*var(--ki-wa-k,1)),var(--ki-wa-max,1)))}</style>
        <div class="nbx nbhp" data-key="nbhp"><span class="gt">Skjul navbar og Now Playing i popups</span>
        <div class="hpl" role="group" aria-label="Skjul navbar og Now Playing i popups">${opts.map(([k, l, ic]) => { const on = L.includes(k); return `<button class="chp hp${on ? ' on' : ''}" role="checkbox" aria-checked="${on}" data-a="nbhpop" data-v="${esc(k)}" title="${esc(k)}">${M.icon(on ? 'mdi:check' : ic, 16)}<span>${esc(l)}</span></button>`; }).join('')}</div>
        <span class="hint" style="padding:0 6px">Navbaren og Now Playing glir bort mens en valgt popup er åpen, og popupen fyller hele dashbordflaten. Standard: Vær.</span>
        ${def ? '' : `<button class="rsb" data-a="nbhpstd">${M.icon('restart_alt', 18)}Standard (bare Vær)</button>`}</div>`;
    }
    // Fiks 18.6 · «Avstand fra bunnen» – per enhet (MSH.navBottom, localStorage ki-nav-bottom + ki-store), ikke kortets config
    _nbBottom() {
      if (!M.navBottom) return '';
      const own = M.navBottomOwn(), def = M.navBottomDefault(), v = own == null ? def : own, dev = M.deviceInfo().model || M.deviceInfo().label;
      const rail = document.documentElement.style.getPropertyValue('--ki-nav-h') === '0px';
      return `<span class="gt nbbl">Avstand fra bunnen</span>
        <div class="nbbot" data-key="nbbot"><div class="ln"><input type="range" min="0" max="48" step="1" value="${v}" data-nbbot="1" aria-label="Avstand fra bunnen"><span class="nbbv num">${v} px</span></div>
        <div class="ln"><span class="hint" style="flex:1">${rail ? 'Navbaren står vertikalt nå – brukes når navbaren ligger i bunnen' : `Gjelder bare denne enheten${devNm() ? ' (' + esc(devNm()) + ')' : ''} · standard ${def} px`}</span>${own != null ? `<button class="rsb" data-a="nbbotstd">${M.icon('restart_alt', 18)}Standard</button>` : ''}</div></div>`;
    }
    // «Mini-spiller» (Fiks 17.26): navbar.mini – samme felt i «Tilpass navbar» og GUI-editoren (samme element)
    _mini(c) {
      const h = this._hass, m = miniCfg(c), cond = m.cond || 'playing';
      const tg = (label, key, on, sub) => `<button class="tg" data-a="nbmini" data-k="${key}" data-v="${on ? 0 : 1}">${sub ? `<span class="tx2"><b>${esc(label)}</b><i>${esc(sub)}</i></span>` : esc(label)}<span class="trk ${on ? 'on' : ''}"><span class="knb"></span></span></button>`;
      let html = tg('Vis over navbaren', 'on', m.on !== false, 'Flytende mini-spiller med play/pause og volum');
      if (m.on === false) return html;
      html += `<span class="cap" style="padding:0 6px">Vis når</span><div class="wseg">${[['playing', 'Noe spiller'], ['always', 'Alltid'], ['entity', 'Betingelse']].map(([k, l]) => `<button class="${cond === k ? 'on' : ''}" aria-selected="${cond === k}" data-a="nbmcond" data-v="${k}">${l}</button>`).join('')}</div>
        <span class="hint" style="padding:0 6px">${cond === 'playing' ? 'Når en spiller spiller, eller er pauset i inntil 10 min.' : cond === 'always' ? 'Alltid – siste spiller når ingenting spiller.' : 'Når entiteten har valgt tilstand (f.eks. input_boolean.vis_miniplayer = on).'}</span>`;
      if (cond === 'entity') {
        const s = m.entity && h.states[m.entity], hit = mStateOk(m.state, s);
        html += `<div class="ned" data-key="nbm_ent">
          <div class="r1"><div class="epk">${M.icon(m.entity ? M.domainIcon(m.entity, s) : 'toggle_on', 18, 'color:var(--ki-text-2, #afafaf)')}<span class="v"><b>${esc(m.entity ? (s ? s.attributes.friendly_name || m.entity : m.entity) : 'Ikke valgt')}</b><i>${esc(m.entity ? m.entity + (s ? '' : ' · finnes ikke') : 'Velg entitet under')}</i></span></div>
            <span class="st ${hit ? 'amb' : ''}">${hit ? 'Slår til nå' : 'Ikke nå'}</span></div>
          ${this._search({ type: 'entity' }, 'nbmq', 'nbment', 'mini', m.entity ? 'Bytt entitet …' : 'Søk entitet …')}
          <div class="fl"><span class="cap">Tilstand · skill flere med komma</span><input class="i44" data-nbf="mstate" value="${esc(m.state || 'on')}" placeholder="on"></div>
          <span class="hint">Nå: <b>${esc(s ? s.state : '–')}</b></span>
        </div>`;
      }
      html += tg('Skjul i Media-popupen', 'hide_in_media', m.hide_in_media !== false);
      // Fiks 20.16: per bruker × enhet (nav_profiles, lagres straks som «Avstand fra bunnen»)
      html += `<button class="tg" data-a="nbmhpop" data-v="${mHidePopOn(m) ? 0 : 1}"><span class="tx2"><b>Skjul når en popup er åpen</b><i>${esc('Gjelder bare denne enheten' + (devNm() ? ' (' + devNm() + ')' : ''))}</i></span><span class="trk ${mHidePopOn(m) ? 'on' : ''}"><span class="knb"></span></span></button>`;
      // Fiks 19.15: TV i mini-spilleren – − / + i pillen (standard) eller slider som for musikk
      const tvv = m.tv_vol === 'slider' ? 'slider' : 'steps';
      html += `<span class="cap" style="padding:0 6px">Volum for TV</span><div class="wseg">${[['steps', '− / +'], ['slider', 'Slider']].map(([k, l]) => `<button class="${tvv === k ? 'on' : ''}" aria-selected="${tvv === k}" data-a="nbmtv" data-v="${k}">${l}</button>`).join('')}</div>`;
      // Fiks 19.6: spillervalg som nedtrekksliste (MSH.entityMultiPicker) i stedet for en chip-vegg – tom = alle spillere
      if (M.entityMultiPicker) {
        html += `<span class="cap" style="padding:0 6px">Spillere</span>${M.entityMultiPicker.html({ key: 'nbm_pl', name: 'mini.players', value: Array.isArray(m.players) ? m.players : [], domains: ['media_player'], group: 'media', icon: 'mdi:speaker-multiple', emptyLabel: 'Alle spillere', emptySub: 'Mini-spilleren viser den som spiller', hint: 'Ingen valgt = alle spillere. Mini-spilleren viser den som spiller.' })}`;
      }
      return html;
    }
    _click(e) {
      const b = e.composedPath().find((n) => n.dataset && n.dataset.a);
      if (!b || b.dataset.a.indexOf('nb') !== 0) return super._click(e);
      const d = b.dataset, c = this._config || {}, N = norm(c);
      M.haptic(d.a === 'nbmv' ? 'selection' : 'light');
      const lists = () => ({ bar: [...N.bar], more: [...N.more] });
      const rulesOf = (id) => (Array.isArray(N.badges[id]) ? N.badges[id].map((x) => ({ ...x })) : []);
      switch (d.a) {
        case 'nbsel': this._nbSel = this._nbSel === d.id ? null : d.id; return this._render();
        case 'nbmv': { const L = lists()[d.k], i = Number(d.i), j = i + Number(d.d); if (j < 0 || j >= L.length) return; [L[i], L[j]] = [L[j], L[i]]; return this._set(d.k, L); }
        case 'nbhide': { const hs = new Set(N.hidden); hs.has(d.id) ? hs.delete(d.id) : hs.add(d.id); if (d.id === 'kart' && !hs.has('kart')) return this._patch({ hidden: hs.size ? [...hs] : undefined, more: N.more }); return this._set('hidden', hs.size ? [...hs] : undefined); }
        case 'nbswap': { const L = lists(), o = d.k === 'bar' ? 'more' : 'bar'; L[d.k] = L[d.k].filter((x) => x !== d.id); L[o].push(d.id); return this._patch({ [d.k]: L[d.k], [o]: L[o] }); }
        case 'nbkiosk': { // Fiks 23.5: samme som toppkortet i kiosk-arket
          const h = this._hass, ent = M.kioskEntity && M.kioskEntity();
          if (!h || !ent || !h.states[ent]) return M.toast && M.toast('Fant ikke ' + (ent || 'bryter-entiteten'));
          return M.call(h, ent.split('.')[0] === 'input_boolean' ? 'input_boolean' : 'homeassistant', 'toggle', { entity_id: ent });
        }
        case 'nbkset': { // kiosk-arket legges oppå dette arket (egen overlay i ki-overlay-root); lukkes → tilbake hit
          const ov = M.kioskSheet && M.kioskSheet({ hass: this._hass });
          if (!ov) return M.toast && M.toast('Kiosk-innstillinger er ikke tilgjengelig');
          ov.onClosed = () => this._render();
          return;
        }
        case 'nbadd': { const id = 'egen_' + Date.now().toString(36); const B = { ...(c.buttons || {}), [id]: { custom: true, icon: 'mdi:star', label: 'Ny knapp' } }; this._nbSel = id; return this._patch({ more: [...N.more, id], buttons: B }); }
        case 'nbdel': { const B = { ...(c.buttons || {}) }; delete B[d.id]; const bd = { ...(c.badges || {}) }; delete bd[d.id]; this._nbSel = null;
          return this._patch({ bar: N.bar.filter((x) => x !== d.id), more: N.more.filter((x) => x !== d.id), hidden: [...N.hidden].filter((x) => x !== d.id).length ? [...N.hidden].filter((x) => x !== d.id) : undefined, badges: Object.keys(bd).length ? bd : undefined, buttons: Object.keys(B).length ? B : undefined }); }
        case 'nbreset': { const B = { ...(c.buttons || {}) }; delete B[d.id]; return this._set('buttons', Object.keys(B).length ? B : undefined); }
        case 'nbicon': return this._btn(d.id, { icon: d.v });
        case 'nbradd': return this._rules(d.id, [...rulesOf(d.id), { entity: '', op: '=', value: '', text: '' }]);
        case 'nbrdel': { const R = rulesOf(d.id); R.splice(Number(d.i), 1); return this._rules(d.id, R); }
        case 'nbrop': { const R = rulesOf(d.id); if (!R[d.i]) return; R[d.i].op = d.v; return this._rules(d.id, R); }
        case 'nbent': { const [id, i] = String(d.name).split('|'); const R = rulesOf(id); if (!R[i]) return; R[i].entity = d.v; this._menu = null; this._q = {}; return this._rules(id, R); }
        case 'nbbent': this._menu = null; this._q = {}; return this._btn(d.name, { entity: d.v });
        case 'nbbclr': return this._btn(d.id, { entity: undefined });
        case 'nbtog': return this._set(d.k, d.v === '1');
        case 'nbw': return this._set('width', d.v);
        case 'nbstyle': return this._set('style', d.v);
        case 'nbmini': return this._set('mini.' + d.k, d.v === '1');
        case 'nbmcond': return this._set('mini.cond', d.v);
        case 'nbmhpop': { // Fiks 20.16: nav_profiles.mini_hide_popups på dette nivået (bruker × enhet); lik arvet verdi → fjernes
          const on = d.v === '1';
          if (!M.profileSet || !M.store) return this._set('mini.hide_in_popups', on ? undefined : false);
          const key = M.profileKey(M.userId(), M.deviceClass()), inh = M.profileGet('nav_profiles', null, key).mini_hide_popups;
          const base = inh != null ? !!inh : (c.mini || {}).hide_in_popups !== false;
          M.profileSet('nav_profiles', { mini_hide_popups: on === base ? undefined : on }, key);
          window.dispatchEvent(new CustomEvent('ki-nav-bottom'));
          return this._render();
        }
        case 'nbhpop': { const L = hideListOf(c), v = hideHash(d.v); return this._set('hide_in_popups', L.includes(v) ? L.filter((x) => x !== v) : [...L, v]); } // Fiks 57 C
        case 'nbhpstd': return this._set('hide_in_popups', [...HIDE_DEF]);
        case 'nbmtv': return this._set('mini.tv_vol', d.v === 'slider' ? 'slider' : undefined); // Fiks 19.15
        case 'nbment': this._menu = null; this._q = {}; return this._set('mini.entity', d.v);
        case 'nbmpl': {
          const all = M.mediaPlayers ? M.mediaPlayers(this._hass, NOCFG).all.map((p) => p.id) : M.all(this._hass, 'media_player');
          const cur = Array.isArray((c.mini || {}).players) && c.mini.players.length ? c.mini.players : all;
          const next = cur.includes(d.v) ? cur.filter((x) => x !== d.v) : all.filter((x) => cur.includes(x) || x === d.v);
          if (!next.length) return undefined; // minst én spiller
          return this._set('mini.players', next.length === all.length ? undefined : next);
        }
        case 'nbbotstd': M.setNavBottom(null, true); return this._render(); // Fiks 18.6: enhetens standard igjen
        case 'nbtheme': M.setGlassTheme(d.v === '1'); return this._render(); // ki-store theme.liquid_glass – ikke kortets config
        default:
      }
      return undefined;
    }
    _change(e) {
      const t = e.target;
      if (t.dataset && t.dataset.nbbot) { M.setNavBottom(Number(t.value) === M.navBottomDefault() ? null : t.value, true); M.haptic('light'); return this._render(); } // Fiks 18.6: lagres ved slipp
      if (t.dataset && t.dataset.search && t.dataset.act === 'nbment') {
        const v = t.value.trim();
        if (/^[a-z_]+\.[a-z0-9_]+$/.test(v)) { this._q = {}; this._menu = null; this._set('mini.entity', v); }
        return;
      }
      if (t.dataset && t.dataset.nbf === 'mstate') return this._set('mini.state', t.value.trim() || undefined);
      if (t.dataset && t.dataset.search && t.dataset.act === 'nbbent') {
        const v = t.value.trim();
        if (/^[a-z_]+\.[a-z0-9_]+$/.test(v)) { this._q = {}; this._menu = null; this._btn(t.dataset.name, { entity: v }); }
        return;
      }
      if (t.dataset && t.dataset.search && t.dataset.act === 'nbent') {
        const v = t.value.trim();
        if (/^[a-z_]+\.[a-z0-9_]+$/.test(v)) {
          const [id, i] = String(t.dataset.name).split('|');
          const R = (norm(this._config).badges[id] || []).map((x) => ({ ...x }));
          if (R[i]) { R[i].entity = v; this._q = {}; this._menu = null; this._rules(id, R); }
        }
        return;
      }
      if (t.dataset && t.dataset.nbf) {
        const f = t.dataset.nbf, id = t.dataset.id, v = t.value;
        if (f === 'rval' || f === 'rtext') {
          const R = (norm(this._config).badges[id] || []).map((x) => ({ ...x }));
          const i = Number(t.dataset.i);
          if (!R[i]) return;
          if (f === 'rval') R[i].value = v.trim(); else R[i].text = v;
          return this._rules(id, R);
        }
        if (f === 'hash') {
          const isC = !!(norm(this._config).B[id] || {}).custom;
          return this._btn(id, { hash: !isC && canon(v) === defHash(id) ? undefined : (v || (isC ? undefined : '')) });
        }
        if (f === 'icon') return this._btn(id, { icon: v.trim() || undefined });
        if (f === 'label') return this._btn(id, { label: v.trim() || undefined });
        if (f === 'action') return this._btn(id, { action: v || undefined });
        if (f === 'service') return this._btn(id, { service: v.trim() || undefined });
        return;
      }
      return super._change(e);
    }
  }
  customElements.define('msh-navbar-editor', NavEditor);
})();
