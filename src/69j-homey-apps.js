/* KI MSH · Homey-apper (Fiks 67 B) – bare i KI MSH Homey (hass.config.platform === 'homey').
 * Innstillinger-arket (MSH.ha) åpner «Homey-apper» i stedet for Home Assistant-huben:
 *   Homey-apper (mine apper no.kristo.* øverst, søk) → appen (status, av/på, start på nytt, lagrede verdier) →
 *   appens EGEN innstillingsside (samme side som i Homey-appen).
 * Innstillingssiden kjører i en sandkasse-iframe (srcdoc, uten allow-same-origin – siden når aldri API-nøkkelen) med en
 * liten Homey-bro i stedet for /homey.js: Homey.get/set/unset (appens innstillinger), Homey.api (appens eget Web API),
 * Homey.__ + data-i18n (appens oversettelser), alert/confirm, ready, on, openURL. Hvert kall går via postMessage til
 * dashbordet → hass.callWS('homey/app/…') i live-homey.js → Homey Web API (manager/apps, /api/app/<id>/…).
 * Apper uten egen side får en generell editor over verdiene (av/på, tall, tekst, JSON).
 * Krever at API-nøkkelen har tilgang til «Apper» (homey.app.control) – ellers en tydelig melding.
 */
(function () {
  const M = window.MSH;
  if (!M || !M.ha || M.ha.homeyApps) return;
  const esc = M.esc, ui = M.ha.ui;
  const T = (n, e) => (window.kiT ? window.kiT(n, e) : n);
  const hassNow = () => M.lastHass || ((document.querySelector('home-assistant') || {}).hass) || null;
  const isHomey = (h) => !!(h && h.config && h.config.platform === 'homey');
  const STATE = { running: ['Kjører', 'Running'], starting: ['Starter', 'Starting'], stopping: ['Stopper', 'Stopping'], stopped: ['Stoppet', 'Stopped'], crashed: ['Krasjet', 'Crashed'] };
  const stateTxt = (a) => (a.enabled === false ? T('Slått av', 'Disabled') : T(...(STATE[a.state] || [a.state, a.state])));
  const noAccess = (e) => /403|tilgang|access|scope/i.test(String((e && (e.message || e.code)) || e));
  /* Fiks 69.2 · Homey-konto (Web API-klient) gir bare homey.app.readonly – innstillinger og appenes eget API krever en
   * API-nøkkel med «Apper». kiHomeySteder.nokkel(key) legger nøkkelen på denne Homeyen (sjekkes mot Homeyen, så reload). */
  const keyS = () => window.kiHomeySteder || null;
  const needKey = () => { const S = keyS(); return !!(S && S.harNokkel && !S.harNokkel()); };
  const KEY_ROW = () => ui.row({ a: 'hkey', icon: 'mdi:key-variant', iconBg: 'var(--orange,#f2b573)', title: T('Legg til API-nøkkel', 'Add API key'), sub: T('Homey-kontoen gir bare lesetilgang til apper. Med en API-nøkkel kan du endre innstillingene til appene.', 'The Homey account only gives read access to apps. With an API key you can change the apps’ settings.'), chev: true, key: 'hkey' });
  const keyBtn = () => (keyS() && keyS().nokkel ? ui.btn(T('Legg til API-nøkkel', 'Add API key'), 'hkey', null, 'sm', 'mdi:key-variant') : '');
  const keySheet = (c) => {
    const S = keyS();
    if (!S || !S.nokkel) return;
    c.sheet({
      title: T('API-nøkkel for Homey-apper', 'API key for Homey apps'),
      html: `<div class="mut" style="margin:0 4px 10px">${esc(T('Lag en nøkkel på my.homey.app → Innstillinger → API-nøkler. Kryss av for «Apper» (og gjerne alt annet), og lim den inn her. Nøkkelen brukes for denne Homeyen, både hjemme og ute.', 'Create a key at my.homey.app → Settings → API keys. Tick “Apps” (and preferably everything else) and paste it here. The key is used for this Homey, at home and away.'))}</div>${ui.field({ f: 'hk', label: T('API-nøkkel', 'API key'), ph: 'xxxxxxxx-xxxx-…', mono: true })}<div class="bts">${ui.btn(T('Lagre', 'Save'), 'hksave', null, 'pk')}</div>`,
      onAct: (x, b) => {
        if (x !== 'hksave') return false;
        const v = (b.closest('.psc').querySelector('[data-f="hk"]') || {}).value || '';
        S.nokkel(v).catch((e) => { M.haptic('failure'); M.toast(noAccess(e) ? ACCESS() : String((e && e.message) || e), { type: 'error' }); });
        return false;
      },
    });
  };
  const ACCESS = () => (needKey()
    ? T('Homey-kontoen har ikke tilgang til apper. Kryss av for «homey.app.readonly» på Web API-klienten (tools.developer.homey.app) og logg inn på nytt – og legg til en API-nøkkel med «Apper» for å endre innstillingene.', 'The Homey account has no access to apps. Tick “homey.app.readonly” on the Web API client (tools.developer.homey.app) and log in again – and add an API key with “Apps” to change the settings.')
    : ACCESS0());
  const ACCESS0 = () => T('API-nøkkelen mangler tilgangen «Apper». Lag en ny nøkkel på my.homey.app → Innstillinger → API-nøkler med «Apper» krysset av.', 'The API key lacks the “Apps” permission. Create a new key at my.homey.app → Settings → API keys with “Apps” ticked.');
  const appIcon = (a, s) => (a.icon ? `<img src="${esc(a.icon)}" alt="" style="width:${s}px;height:${s}px;object-fit:contain" onerror="this.replaceWith(document.createTextNode(''))">` : ui.ic(a.mine ? 'mdi:puzzle-star' : 'mdi:puzzle', s));
  let cache = null; // applisten (fersk ved hver åpning av lista)
  const appOf = (id) => (cache || []).find((a) => a.id === id) || { id, name: id, enabled: true, state: 'running' };

  /* ------------------------------------------------------------ lista */
  /* ------------------------------------------------------------ Innstillinger i Homey-appen: Tilpass + Homeyer + apper */
  const C = { pink: 'var(--pink,#f285c9)', blue: 'var(--blue,#73b9f2)', orange: 'var(--orange,#f2b573)', green: 'var(--green,#66d19e)', purple: 'var(--purple,#ad99e6)', teal: 'var(--teal,#5fc4c4)', red: 'var(--red,#f28073)' };
  const steder = () => window.kiHomeySteder || null;
  M.ha.page('homey-hub', {
    root: true,
    title: () => T('Innstillinger', 'Settings'),
    sub: (c) => { const h = c.h, S = steder(); return [(h && h.config && h.config.location_name) || 'Homey', S && S.sky && S.sky() ? T('via Homey-skyen', 'via the Homey cloud') : ''].filter(Boolean).join(' · '); },
    render(c) {
      const S = steder(), list = S ? S.liste() : [], cur = S ? S.aktiv() : '';
      const TPC = { home: C.blue, navbar: C.orange, header: C.green };
      const tp = [
        ...(M.tps ? [ui.row({ a: 'tp', v: 'tema', icon: 'mdi:palette-outline', iconBg: C.blue, title: T('Design og tema', 'Design and theme'), sub: document.documentElement.dataset.kiDesign === 'orbit' ? 'Orbit' : T('Klassisk', 'Classic'), chev: true })] : []),
        ...(M.tps ? [ui.row({ a: 'tp', v: 'center', icon: 'mdi:tune', iconBg: C.pink, title: T('Tilpass', 'Customize'), sub: T('Tema, Hjem, navbar, rom og mer', 'Theme, Home, navbar, rooms and more'), chev: true })] : []),
        ...(M.tp && M.tp.entries ? M.tp.entries(Object.keys(TPC)) : []).map(([k, icon, title, sub]) => ui.row({ a: 'tp', v: k, icon, iconBg: TPC[k], title, sub, chev: true })),
        ...(M.openTilpassAlt ? [ui.row({ a: 'tp', v: 'alt', icon: 'mdi:auto-fix', iconBg: C.purple, title: T('Tilpass alt', 'Customize everything'), sub: T('Veiviseren fra første oppstart', 'The first-run wizard'), chev: true })] : []),
      ];
      // Fiks 70.10: eget ikon/farge/navn per Homey; blyanten åpner «Tilpass <Homey>»
      const hy = list.map((x) => ui.row({ a: 'homey', v: x.id, key: 'hy-' + x.id, icon: x.ikon || 'mdi:hexagon-outline', iconBg: x.farge || (x.id === cur ? C.teal : null), titleHtml: `<span data-noi18n>${esc(x.navn)}</span>`, sub: x.id === cur ? T('Du er her', 'You are here') : T('Bytt til denne', 'Switch to this one'),
        right: S && S.settStil ? `<button class="hb" data-a="homey-edit" data-v="${esc(x.id)}" aria-label="${esc(T('Tilpass', 'Customize'))}" data-haptic="light">${ui.ic('mdi:pencil-outline', 20)}</button>` : '', chev: x.id !== cur }));
      return `${ui.sec(T('Tilpass dashbordet', 'Customize dashboard'))}${ui.group(tp.join(''))}
        ${ui.sec(T('Homeyer', 'Homeys'))}${ui.group([...hy, ...(S && S.fraKonto ? [ui.row({ a: 'homey-cloud', icon: 'mdi:account-sync-outline', title: S.konto && S.konto() ? T('Hent Homeyene fra Homey-kontoen', 'Get the Homeys from your Homey account') : T('Logg inn med Homey-kontoen', 'Log in with your Homey account'), sub: T('Alle Homeyene (hjemmene) på kontoen legges til', 'All Homeys (homes) on the account are added'), chev: true })] : []), ui.row({ a: 'homey-add', icon: 'mdi:account-circle-outline', title: T('Legg til Homey', 'Add Homey'), sub: T('Logg inn med Homey-konto eller bruk IP og API-nøkkel', 'Log in with a Homey account or use IP and API key'), chev: true })].join(''))}
        ${ui.sec('Homey')}${ui.group([ui.row({ a: 'go', v: 'homey-apps', icon: 'mdi:puzzle-outline', iconBg: C.blue, title: T('Homey-apper', 'Homey apps'), sub: T('Innstillinger og appenes egne sider', 'Settings and the apps’ own pages'), chev: true }),
          ...(window.kiHomeyRapport ? [ui.row({ a: 'go', v: 'homey-debug', icon: 'mdi:stethoscope', iconBg: C.red, title: T('Feilsøking', 'Troubleshooting'), sub: T('Bygg, feil, alarm og kamera · kopier rapporten', 'Build, errors, alarm and camera · copy the report'), chev: true })] : []),
          ...(window.kiHomeyDiag ? [ui.row({ a: 'go', v: 'homey-diag', icon: 'mdi:bug-outline', iconBg: C.orange, title: T('Enhetsdata', 'Device data'), sub: T('Feilsøking · kopier eller del rådata fra Homey', 'Troubleshooting · copy or share raw data from Homey'), chev: true })] : []),
          ...(window.kiHaPos ? [ui.row({ a: 'go', v: 'homey-hapos', icon: 'mdi:map-marker-account-outline', iconBg: C.green, title: T('Posisjon fra Home Assistant', 'Location from Home Assistant'), sub: haPosSub(), chev: true })] : [])].join(''))}`;
    },
    act(c, a, el) {
      const v = el && el.dataset ? el.dataset.v : '';
      if (a === 'go') return c.push(v);
      if (a === 'homey-edit') return c.push('homey-stil', { id: v });
      if (a === 'homey') { const S = steder(); if (S && v !== S.aktiv()) { M.haptic('selection'); S.bytt(v); } return undefined; }
      if (a === 'homey-add') { const S = steder(); if (S) S.leggTil(); return undefined; }
      if (a === 'homey-cloud') { const S = steder(); if (S && S.fraKonto) S.fraKonto(); return undefined; }
      if (a === 'tp') {
        c.close();
        setTimeout(() => {
          if (v === 'tema' && M.tps) return M.tps.open('tema');
          if (v === 'center' && M.tps) return M.tps.open();
          window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: v === 'alt' ? 'tilpass-alt' : v } }));
        }, 320);
      }
      return undefined;
    },
  });

  /* Fiks 70.23: Home Assistant bare for posisjon – hvilken sone personene er i når Homey sier «borte».
     URL + langtidstoken lagres bare på denne enheten (live-homey.js, window.kiHaPos). */
  const HP = () => window.kiHaPos || null;
  const haPosSub = () => {
    const P = HP(), cfg = P ? P.cfg() : {}, st = P ? P.status() : null;
    if (!cfg.url) return T('Av · soner for personer som er borte', 'Off · zones for people who are away');
    if (st && st.err) return T('Feil: ', 'Error: ') + st.err;
    return st ? T(`${st.persons.length} personer · ${st.zones.length} soner`, `${st.persons.length} people · ${st.zones.length} zones`) : T('Kobler til …', 'Connecting …');
  };
  /* Fiks 70.24: Enhetsdata (feilsøking) – rådata per enhet: app, klasse, capabilities og bilder. Kopier/del én enhet
     eller alt som JSON, så feil i oversettelsen (f.eks. kamera, Apple TV, støvsugerrom) kan rettes fra ekte data. */
  const diagQ = { q: '' };
  const diagShare = (obj, name) => {
    const txt = JSON.stringify(obj, null, 2);
    const done = () => { M.haptic('success'); M.toast(T('Kopiert', 'Copied')); };
    if (navigator.share) return navigator.share({ title: name, text: txt }).catch(() => (navigator.clipboard ? navigator.clipboard.writeText(txt).then(done) : null));
    if (navigator.clipboard) return navigator.clipboard.writeText(txt).then(done, () => M.toast(T('Kunne ikke kopiere', 'Could not copy'), { type: 'error' }));
    return null;
  };
  // Fiks 70.34 · Feilsøking: én rapport (window.kiHomeyRapport fra live-homey.js) å kopiere og lime inn i en feilmelding
  const ja = (v) => (v === true ? T('ja', 'yes') : v === false ? T('nei', 'no') : String(v == null ? '–' : v));
  M.ha.page('homey-debug', {
    title: () => T('Feilsøking', 'Troubleshooting'),
    sub: () => T('Kopier rapporten og lim den inn der du melder feilen', 'Copy the report and paste it where you report the problem'),
    render() {
      const R = window.kiHomeyRapport ? window.kiHomeyRapport() : null; if (!R) return ui.empty('mdi:stethoscope', T('Bare i Homey-appen', 'Only in the Homey app'));
      const b = R.bygg || {}, A = R.alarm || {}, K = R.kamera || {}, ap = R.apper || {};
      const kv = (icon, title, sub, bg) => ui.row({ icon, iconBg: bg || null, title, subHtml: `<span data-noi18n>${esc(sub)}</span>` });
      const feil = (R.feil || []).slice(0, 15).map((f, i) => ui.row({ key: 'f-' + i, icon: f.kind === 'api' ? 'mdi:cloud-alert-outline' : 'mdi:alert-circle-outline', iconBg: 'var(--red,#f28073)', titleHtml: `<span data-noi18n>${esc(f.msg)}</span>`, subHtml: `<span data-noi18n>${esc([f.kind, f.status, f.feil, f.fil, new Date(f.t).toLocaleTimeString()].filter(Boolean).join(' · '))}</span>` })).join('');
      return `<div class="bts" style="margin:0 0 12px">${ui.btn(T('Kopier rapport', 'Copy report'), 'dbg-copy', null, 'sm', 'mdi:content-copy')}${ui.btn(T('Del', 'Share'), 'dbg-share', null, 'sm', 'mdi:share-variant-outline')}${ui.btn(T('Tøm feil', 'Clear errors'), 'dbg-clear', null, 'sm', 'mdi:delete-outline')}</div>
        ${ui.sec(T('Appen', 'The app'))}${ui.group([kv('mdi:tag-outline', T('Versjon', 'Version'), `${b.versjon || '–'}${b.commit ? ' · ' + b.commit : ''}`, C.blue), kv('mdi:clock-outline', T('Bygget', 'Built'), b.bygget ? new Date(b.bygget).toLocaleString() : '–'), kv('mdi:hexagon-outline', 'Homey', `${(R.homey || {}).navn || '–'} · ${(R.homey || {}).versjon || '–'} · ${(R.homey || {}).via || ''}`, C.teal)].join(''))}
        ${ui.sec(T('Hjemmealarm', 'Home Alarm'))}${ui.group([kv('mdi:shield-home-outline', T('Appen installert', 'App installed'), ja(A.app_installert), A.status_hentet ? C.green : C.orange), kv('mdi:download-network-outline', T('Status hentet', 'Status fetched'), A.status_hentet ? `${ja(true)} · ${A.modus || '–'}` : `${ja(false)}${A.feil ? ' · ' + A.feil : ''}`), kv('mdi:view-dashboard-outline', T('Panel', 'Panel'), (A.panel || []).map((p) => `${p.id} = ${p.tilstand}${p.mangler ? ' (' + p.mangler + ')' : ''}`).join(', ') || T('ingen', 'none'))].join(''))}
        ${ui.sec(T('Kamera', 'Camera'))}${ui.group([kv('mdi:cctv', T('UniFi Protect installert', 'UniFi Protect installed'), ja(K.unifi_installert), (K.entiteter || []).length ? C.green : C.orange), kv('mdi:devices', T('Kamera-enheter fra Homey', 'Camera devices from Homey'), (K.enheter || []).map((d) => `${d.navn} (${d.app || '?'}, ${d.klasse}, ${d.bilder.length} bilde)`).join(', ') || T('ingen', 'none')), kv('mdi:camera-outline', T('Kameraer i appen', 'Cameras in the app'), (K.entiteter || []).join(', ') || T('ingen', 'none'))].join(''))}
        ${ui.sec(T('Apper', 'Apps'))}${ui.group(kv('mdi:puzzle-outline', ap.tilgang ? T(`${ap.antall} apper`, `${ap.antall} apps`) : T('Ingen tilgang til applisten', 'No access to the app list'), ap.tilgang ? (ap.liste || []).join(', ') : (ap.fra_enheter || []).join(', '), ap.tilgang ? C.green : C.orange))}
        ${ui.sec(T(`Siste feil · ${(R.feil || []).length}`, `Recent errors · ${(R.feil || []).length}`))}${feil ? ui.group(feil) : ui.empty('mdi:check-circle-outline', T('Ingen feil registrert', 'No errors recorded'))}`;
    },
    act(c, a) {
      const R = window.kiHomeyRapport ? window.kiHomeyRapport() : null; if (!R) return undefined;
      const txt = '```json\n' + JSON.stringify(R, null, 2) + '\n```';
      const done = () => { M.haptic('success'); M.toast(T('Rapporten er kopiert', 'Report copied')); };
      if (a === 'dbg-copy') return navigator.clipboard ? navigator.clipboard.writeText(txt).then(done, () => M.toast(T('Kunne ikke kopiere', 'Could not copy'), { type: 'error' })) : diagShare(R, 'KI MSH-feilsøking');
      if (a === 'dbg-share') { M.haptic('light'); return navigator.share ? navigator.share({ title: 'KI MSH-feilsøking', text: txt }).catch(() => null) : diagShare(R, 'KI MSH-feilsøking'); }
      if (a === 'dbg-clear') { if (window.kiDebugLog) window.kiDebugLog.length = 0; M.haptic('light'); c.render(); }
      return undefined;
    },
  });
  M.ha.page('homey-diag', {
    title: () => T('Enhetsdata', 'Device data'),
    sub: () => T('Trykk på en enhet for å dele dataene', 'Tap a device to share its data'),
    render() {
      const D = window.kiHomeyDiag ? window.kiHomeyDiag() : null; if (!D) return ui.empty('mdi:bug-outline', T('Bare i Homey-appen', 'Only in the Homey app'));
      const q = diagQ.q.toLowerCase(), L = D.enheter.filter((d) => !q || `${d.navn} ${d.app} ${d.klasse}`.toLowerCase().includes(q)).sort((a, b) => String(a.app).localeCompare(String(b.app)) || String(a.navn).localeCompare(String(b.navn)));
      return `${ui.field({ f: 'diag-q', value: diagQ.q, ph: T('Søk: navn, app eller klasse', 'Search: name, app or class'), attrs: 'type="search"' })}
        <div class="bts" style="margin:8px 0 12px">${ui.btn(T('Del alt', 'Share all'), 'diag-all', null, 'sm', 'mdi:share-variant-outline')}</div>
        ${ui.sec(T(`${L.length} enheter`, `${L.length} devices`))}${ui.group(L.map((d) => ui.row({ a: 'diag-one', v: d.id, key: 'dg-' + d.id, icon: 'mdi:code-json', titleHtml: `<span data-noi18n>${esc(d.navn)}</span>`, subHtml: `<span data-noi18n>${esc(d.app || '–')} · ${esc(d.klasse || '–')} · ${Object.keys(d.capabilities).length} cap${(d.bilder || []).length ? ' · ' + (d.bilder || []).length + ' bilde' : ''}</span>` })).join(''))}`;
    },
    input(c, el, val) { if (el.dataset.f === 'diag-q') { diagQ.q = String(val || ''); c.render(); } },
    act(c, a, el) {
      const D = window.kiHomeyDiag ? window.kiHomeyDiag() : null; if (!D) return undefined;
      if (a === 'diag-all') { M.haptic('light'); return diagShare(D, 'Homey-enheter'); }
      if (a === 'diag-one') { const d = D.enheter.find((x) => x.id === el.dataset.v); M.haptic('light'); return d ? diagShare({ homey: D.homey, enhet: d }, d.navn) : undefined; }
      return undefined;
    },
  });

  const hpDraft = { url: null, token: null };
  const HAPOS = {
    title: () => T('Posisjon', 'Location'),
    sub: () => T('Soner fra Home Assistant · Homey avgjør hjemme/borte', 'Zones from Home Assistant · Homey decides home/away'),
    render(c) {
      const P = HP(); if (!P) return ui.empty('mdi:map-marker-off', T('Bare i Homey-appen', 'Only in the Homey app'));
      const cfg = P.cfg(), st = P.status(), on = !!cfg.url;
      if (hpDraft.url == null) { hpDraft.url = cfg.url || ''; hpDraft.token = cfg.token || ''; }
      const info = `<div class="fh" style="padding:4px 6px 10px;line-height:1.45">${esc(T('Homey sier om du er hjemme eller borte. Er du borte, viser avataren hvilken sone du er i (Jobb, Hytta …) fra Home Assistant. Appen leser bare person- og sone-entitetene.', 'Homey says whether you are home or away. When you are away, the avatar shows which zone you are in (Work, Cabin …) from Home Assistant. The app only reads the person and zone entities.'))}</div>`;
      const stat = !on ? '' : st && st.err ? ui.group(ui.row({ icon: 'mdi:alert-circle-outline', iconBg: 'var(--red,#f28073)', title: T('Kunne ikke hente posisjon', 'Could not get location'), sub: st.err }))
        : st ? ui.group(ui.row({ icon: 'mdi:check-circle-outline', iconBg: C.green, title: T('Tilkoblet', 'Connected'), subHtml: `<span data-noi18n>${esc(st.url)}</span> · ${esc(T(`${st.persons.length} personer, ${st.zones.length} soner`, `${st.persons.length} people, ${st.zones.length} zones`))}` })) : ui.spin(T('Kobler til …', 'Connecting …'));
      const persons = (st && st.persons) || [];
      const opts = [['', T('Automatisk (samme navn)', 'Automatic (same name)')], ['-', T('Ingen', 'None')], ...persons.map((p) => [p.entity_id, (p.attributes || {}).friendly_name || p.entity_id])];
      const map = on && st && !st.err ? `${ui.sec(T('Personer', 'People'))}${ui.group(P.users().map((u) => {
        const hp = persons.find((p) => p.entity_id === u.person), zst = hp ? hp.state : null;
        return `<div class="hr" data-key="hp-${esc(u.id)}" style="flex-wrap:wrap"><span class="ht"><b data-noi18n>${esc(u.name)}</b><i>${hp ? `<span data-noi18n>${esc((hp.attributes || {}).friendly_name || hp.entity_id)}</span> · ${esc(zst === 'home' ? T('hjemme', 'home') : zst === 'not_home' ? T('borte', 'away') : zst)}` : esc(T('Ingen person i Home Assistant', 'No person in Home Assistant'))}</i></span>
          <div style="flex:1 1 100%">${ui.select({ f: 'hp-map', t: u.id, value: (cfg.map || {})[u.id] || '', opts })}</div></div>`;
      }).join(''))}` : '';
      return `${info}${ui.sec(T('Home Assistant', 'Home Assistant'))}
        ${ui.field({ f: 'hp-url', value: hpDraft.url, ph: 'https://ha.example.no:8123', label: T('Adresse', 'Address'), mono: true, type: 'url', attrs: 'data-noi18n inputmode="url"' })}
        ${ui.field({ f: 'hp-token', value: hpDraft.token, ph: T('Langtidstilgangstoken', 'Long-lived access token'), label: T('Token', 'Token'), type: 'password', mono: true, hint: T('Lag det i Home Assistant: Profil → Sikkerhet → Langtidstilgangstokener. Lagres bare på denne enheten.', 'Create it in Home Assistant: Profile → Security → Long-lived access tokens. Stored only on this device.') })}
        <div class="bts" style="margin:10px 0 14px">${ui.btn(T('Lagre og koble til', 'Save and connect'), 'hp-save', null, 'pri', 'mdi:link-variant')}${on ? ui.btn(T('Koble fra', 'Disconnect'), 'hp-off', null, 'sm', 'mdi:link-variant-off') : ''}</div>
        ${stat}${map}`;
    },
    input(c, el, val, commit) {
      const f = el.dataset.f;
      if (f === 'hp-url') hpDraft.url = String(val || '');
      else if (f === 'hp-token') hpDraft.token = String(val || '');
      else if (f === 'hp-map' && commit !== false) {
        const P = HP(); if (!P) return;
        const cfg = P.cfg(), map = { ...(cfg.map || {}) };
        if (val) map[el.dataset.t] = val; else delete map[el.dataset.t];
        M.haptic('selection');
        P.set({ ...cfg, map }).then(() => c.render());
      }
    },
    act(c, a) {
      const P = HP(); if (!P) return undefined;
      if (a === 'hp-save') {
        const url = String(hpDraft.url || '').trim().replace(/\/+$/, ''), token = String(hpDraft.token || '').trim();
        if (!/^https?:\/\//.test(url) || !token) { M.haptic('failure'); M.toast(T('Fyll inn adresse (https://…) og token', 'Enter an address (https://…) and a token'), { type: 'error' }); return undefined; }
        M.haptic('light');
        P.set({ ...P.cfg(), url, token }).then((r) => { if (r && r.ok) { M.haptic('success'); M.toast(T('Posisjon fra Home Assistant er på', 'Location from Home Assistant is on')); } else M.haptic('failure'); c.render(); });
        c.render();
      }
      if (a === 'hp-off') { M.haptic('light'); hpDraft.url = ''; hpDraft.token = ''; P.set(null).then(() => c.render()); }
      return undefined;
    },
  };
  M.ha.page('homey-hapos', HAPOS);

  /* Fiks 70.24: onboarding i Homey-appen (første oppstart på enheten) – Velkommen/språk → Homeyer → Posisjon fra
     Home Assistant (valgfritt) → Ferdig (Tilpass alt eller rett til dashbordet). Flagget ligger per enhet. */
  const OB_KEY = 'ki-homey-onboarded';
  const obDone = () => { try { return !!localStorage.getItem(OB_KEY); } catch (e) { return true; } };
  const obSet = () => { try { localStorage.setItem(OB_KEY, String(Date.now())); } catch (e) { /* */ } if (M.store && M.store.set) M.store.set('onboarded', true, { now: true }); };
  const OB_STEPS = ['homey-ob-1', 'homey-ob-2', 'homey-ob-3', 'homey-ob-4'];
  const obNav = (n, opts) => `<div class="bts" style="margin:18px 0 6px;display:flex;gap:8px;justify-content:space-between">${opts && opts.skip ? ui.btn(T('Hopp over', 'Skip'), 'ob-skip', null, 'sm') : '<span></span>'}${ui.btn(opts && opts.next ? opts.next : T('Neste', 'Next'), 'ob-next', String(n), 'pri', 'mdi:arrow-right')}</div>`;
  const obDots = (i) => `<div style="display:flex;gap:6px;justify-content:center;margin:2px 0 14px">${OB_STEPS.map((_, k) => `<i style="width:${k === i ? 18 : 6}px;height:6px;border-radius:3px;background:${k === i ? 'var(--pink,#f285c9)' : 'var(--ki-text-3, #7f7f7f)'};transition:width .25s"></i>`).join('')}</div>`;
  const obAct = (c, a, el) => {
    if (a === 'ob-skip') { M.haptic('light'); obSet(); c.close(); return true; }
    if (a === 'ob-next') { M.haptic('light'); const n = Number(el.dataset.v); if (n < OB_STEPS.length) c.push(OB_STEPS[n]); return true; }
    return false;
  };
  M.ha.page('homey-ob-1', {
    root: true,
    title: () => T('Velkommen', 'Welcome'),
    sub: (c) => T('Koblet til ', 'Connected to ') + ((c.h && c.h.config && c.h.config.location_name) || 'Homey'),
    render() {
      const lang = window.kiLang ? window.kiLang() : 'no';
      return `${obDots(0)}<div class="fh" style="padding:4px 6px 12px;line-height:1.5;font-size:14px">${esc(T('Dashbordet bygges automatisk fra sonene, enhetene og appene i Homey. Noen få steg, så er du i gang – alt kan endres senere i Innstillinger.', 'The dashboard is built automatically from the zones, devices and apps in Homey. A few steps and you are ready – everything can be changed later in Settings.'))}</div>
        ${ui.sec(T('Språk', 'Language'))}<div style="display:flex;gap:8px;padding:4px">${ui.chip('Norsk', lang !== 'en', 'ob-lang', 'no')}${ui.chip('English', lang === 'en', 'ob-lang', 'en')}</div>
        ${M.tps?.designPicker ? `<div style="padding:14px 4px;display:grid;gap:12px">${M.tps.designPicker()}</div>` : ''}
        ${obNav(1, { skip: true })}`;
    },
    act(c, a, el) {
      if (a === 'design') { M.tps.setDesign(el.dataset.v); c.render(); return; }
      if (a === 'ob-lang') { M.haptic('selection'); if (window.kiSetLang) window.kiSetLang(el.dataset.v); c.render(); return undefined; }
      obAct(c, a, el); return undefined;
    },
  });
  M.ha.page('homey-ob-2', {
    title: () => T('Homeyer', 'Homeys'),
    sub: () => T('Bytt mellom hjem fra navnet øverst', 'Switch between homes from the name at the top'),
    render() {
      const S = steder(), list = S ? S.liste() : [], cur = S ? S.aktiv() : '';
      const rows = list.map((x) => ui.row({ icon: x.ikon || 'mdi:hexagon-outline', iconBg: x.farge || (x.id === cur ? C.teal : null), titleHtml: `<span data-noi18n>${esc(x.navn)}</span>`, sub: x.id === cur ? T('Denne', 'This one') : T('Lagt til', 'Added') }));
      const add = [...(S && S.fraKonto ? [ui.row({ a: 'homey-cloud', icon: 'mdi:account-sync-outline', title: S.konto && S.konto() ? T('Hent Homeyene fra Homey-kontoen', 'Get the Homeys from your Homey account') : T('Logg inn med Homey-kontoen', 'Log in with your Homey account'), sub: T('Alle hjemmene på kontoen legges til', 'All homes on the account are added'), chev: true })] : []),
        ui.row({ a: 'homey-add', icon: 'mdi:plus', title: T('Legg til en annen Homey', 'Add another Homey'), sub: T('Homey-konto eller IP og API-nøkkel', 'Homey account or IP and API key'), chev: true })];
      return `${obDots(1)}${ui.sec(T('Dine Homeyer', 'Your Homeys'))}${ui.group(rows.join('') || ui.row({ icon: 'mdi:hexagon-outline', title: 'Homey' }))}${ui.sec(T('Flere hjem?', 'More homes?'))}${ui.group(add.join(''))}${obNav(2)}`;
    },
    act(c, a, el) {
      const S = steder();
      if (a === 'homey-add' && S) { S.leggTil(); return undefined; }
      if (a === 'homey-cloud' && S && S.fraKonto) { S.fraKonto(); return undefined; }
      obAct(c, a, el); return undefined;
    },
  });
  M.ha.page('homey-ob-3', {
    title: () => T('Posisjon (valgfritt)', 'Location (optional)'),
    sub: HAPOS.sub,
    render(c) { const P = HP(), on = P && P.cfg().url; return `${obDots(2)}${HAPOS.render(c)}${obNav(3, { next: on ? T('Neste', 'Next') : T('Hopp over dette', 'Skip this') })}`; },
    input: HAPOS.input,
    act(c, a, el) { if (obAct(c, a, el)) return undefined; return HAPOS.act(c, a, el); },
  });
  M.ha.page('homey-ob-4', {
    title: () => T('Klar', 'Ready'),
    sub: () => T('Alt er satt opp automatisk', 'Everything is set up automatically'),
    render() {
      return `${obDots(3)}<div class="fh" style="padding:4px 6px 14px;line-height:1.5;font-size:14px">${esc(T('Vil du gå gjennom tema, navbar, faner og rom nå? Du kan også gjøre det senere fra Innstillinger → Tilpass.', 'Do you want to go through theme, navbar, tabs and rooms now? You can also do it later from Settings → Customize.'))}</div>
        ${ui.group([ui.row({ a: 'ob-tp', icon: 'mdi:auto-fix', iconBg: C.purple, title: T('Tilpass alt', 'Customize everything'), sub: T('Veiviseren: tema, navbar, faner, rom …', 'The wizard: theme, navbar, tabs, rooms …'), chev: true }), ui.row({ a: 'ob-done', icon: 'mdi:view-dashboard-outline', iconBg: C.green, title: T('Åpne dashbordet', 'Open the dashboard'), sub: T('Bruk standardoppsettet', 'Use the default setup'), chev: true })].join(''))}`;
    },
    act(c, a) {
      if (a === 'ob-done') { M.haptic('success'); obSet(); c.close(); }
      if (a === 'ob-tp') { M.haptic('light'); obSet(); c.close(); setTimeout(() => window.dispatchEvent(new CustomEvent('ki-open-editor', { detail: { editor: 'tilpass-alt' } })), 320); }
      return undefined;
    },
  });
  // Første oppstart: Hjem-kortet kaller M.onboardMaybe – i Homey-appen åpnes denne onboardingen i stedet for HA-varianten
  let obTried = false;
  const prevOb = M.onboardMaybe;
  M.onboardMaybe = function (hass) {
    if (!isHomey(hass)) return prevOb ? prevOb(hass) : undefined;
    if (obTried || obDone() || window.__kiNoOnboard) return undefined;
    obTried = true;
    setTimeout(() => { if (!obDone()) M.ha.open('homey-ob-1'); }, 900);
    return undefined;
  };
  M.homeyOnboarding = () => M.ha.open('homey-ob-1');

  /* Fiks 70.10: «Tilpass <Homey>» – eget navn, ikon og bakgrunnsfarge per Homey (lagres i appen med en gang) */
  // Fiks 70.19: hurtigvalg for steder (alle ikoner finnes fortsatt i søkevelgeren over)
  const STED_IKONER = ['mdi:home', 'mdi:home-modern', 'mdi:home-roof', 'mdi:barn', 'mdi:tractor', 'mdi:city', 'mdi:office-building', 'mdi:lighthouse', 'mdi:castle', 'mdi:tent', 'mdi:pine-tree', 'mdi:beach', 'mdi:sail-boat', 'mdi:snowflake'];
  const STIL_FARGER = () => (M.THEME_COLORS || []).filter(([k]) => /^(red|orange|yellow|lime|green|teal|blue|light-blue|purple|pink|brown)$/.test(k)).map(([k, hex]) => `var(--${k}, ${hex})`);
  const stilHy = (id) => { const S = steder(); return ((S && S.liste()) || []).find((x) => x.id === id) || { id, navn: 'Homey', homeyNavn: 'Homey' }; };
  M.ha.page('homey-stil', {
    title: (c, args) => T('Tilpass ', 'Customize ') + stilHy(args && args.id).navn,
    sub: () => T('Lagres med en gang', 'Saved instantly'),
    render(c, args) {
      const S = steder(), id = args && args.id, x = stilHy(id), st = (S && S.stil && S.stil(id)) || {};
      const prev = ui.row({ icon: st.ikon || 'mdi:hexagon-outline', iconBg: st.farge || C.teal, titleHtml: `<span data-noi18n>${esc(st.navn || x.homeyNavn)}</span>`, subHtml: `<span data-noi18n>${esc(x.homeyNavn)}</span>` });
      const dots = [`<button class="ch ${!st.farge ? 'on' : ''}" data-a="hs-farge" data-v="" aria-pressed="${!st.farge}">${esc(T('Standard', 'Default'))}</button>`,
        ...STIL_FARGER().map((f) => `<button data-a="hs-farge" data-v="${esc(f)}" aria-label="${esc(f)}" aria-pressed="${st.farge === f}" style="width:36px;height:36px;border:0;padding:0;border-radius:18px;background:${f};box-shadow:${st.farge === f ? '0 0 0 3px var(--ki-popup, #282828), 0 0 0 5px var(--ki-text, #fafafa)' : 'none'}"></button>`)].join('');
      return `${ui.group(prev)}
        ${ui.sec(T('Navn', 'Name'))}${ui.field({ f: 'hs-navn', value: st.navn || '', ph: x.homeyNavn, hint: T('Tomt = navnet fra Homey', 'Empty = the name from Homey'), attrs: 'data-noi18n autocapitalize="words"' })}
        ${ui.sec(T('Ikon', 'Icon'))}${M.iconPicker ? `<div data-f="hs-ikon">${M.iconPicker.html({ key: 'hs-ikon-' + id, value: st.ikon || '', placeholder: 'mdi:hexagon-outline', label: T('Ikon', 'Icon'), attrs: 'data-f="hs-ikon"' })}</div>` : ui.field({ f: 'hs-ikon', value: st.ikon || '', ph: 'mdi:hexagon-outline', mono: true })}
        <div style="display:flex;flex-wrap:wrap;gap:8px;padding:10px 4px 0">${STED_IKONER.map((i) => `<button data-a="hs-ikon-q" data-v="${esc(i)}" aria-pressed="${st.ikon === i}" style="width:44px;height:44px;border:0;padding:0;border-radius:22px;display:grid;place-items:center;color:var(--ki-text, #fafafa);background:${st.ikon === i ? 'var(--ki-surface-2, #404040)' : 'var(--ki-surface, #3a3a3a)'};box-shadow:${st.ikon === i ? '0 0 0 2px var(--ki-text, #fafafa)' : 'none'}">${M.icon(i, 22)}</button>`).join('')}</div>
        ${ui.sec(T('Bakgrunnsfarge', 'Background colour'))}<div style="display:flex;flex-wrap:wrap;gap:10px;align-items:center;padding:4px">${dots}</div>
        <div class="bts" style="margin-top:12px">${ui.btn(T('Tilbakestill', 'Reset'), 'hs-reset', null, 'sm', 'mdi:restore')}</div>`;
    },
    input(c, el, val, commit, args) {
      const S = steder(), id = args && args.id; if (!S || !S.settStil) return;
      const f = el.dataset.f;
      if (f === 'hs-navn') { S.settStil(id, { navn: String(val || '').trim() }); if (commit) c.render(); }
      else if (f === 'hs-ikon') { S.settStil(id, { ikon: String(val || '') }); c.render(); }
    },
    act(c, a, el, args) {
      const S = steder(), id = args && args.id; if (!S || !S.settStil) return undefined;
      if (a === 'hs-farge') { M.haptic('selection'); S.settStil(id, { farge: el.dataset.v || '' }); c.render(); }
      if (a === 'hs-ikon-q') { M.haptic('selection'); S.settStil(id, { ikon: el.dataset.v || '' }); c.render(); }
      if (a === 'hs-reset') { M.haptic('light'); S.settStil(id, { navn: '', ikon: '', farge: '' }); c.render(); }
      return undefined;
    },
  });

  M.ha.page('homey-apps', {
    title: () => T('Homey-apper', 'Homey apps'),
    sub: (c) => { const h = c.h; return (h && h.config && h.config.location_name) || 'Homey'; },
    right: () => `<button class="hb" data-a="refresh" aria-label="${esc(T('Oppdater', 'Refresh'))}" data-haptic="light">${ui.ic('mdi:refresh', 22)}</button>`,
    reload: true,
    async load(c) { cache = await c.ws('homey/apps'); c.state.apps = cache; },
    render(c) {
      const st = c.state;
      if (st.__err) return ui.empty('mdi:alert-circle-outline', noAccess(st.__err) ? ACCESS() : st.__err, `<div class="bts">${ui.btn(T('Prøv igjen', 'Try again'), 'retry', null, 'sm')}${keyBtn()}</div>`);
      if (!st.apps) return ui.spin();
      const q = String(st.q || '').trim().toLowerCase();
      const list = st.apps.filter((a) => !q || a.name.toLowerCase().includes(q) || a.id.toLowerCase().includes(q));
      const row = (a) => ui.row({
        a: 'app', v: a.id, key: 'app-' + a.id, chev: true,
        icon: null, titleHtml: `<span data-noi18n>${esc(a.name)}</span>`,
        subHtml: a.noAccess ? `<span data-noi18n>${esc(a.id)}</span>` : `<span data-noi18n>v${esc(a.version)}</span> · ${esc(stateTxt(a))}${a.page ? ' · ' + esc(T('egen innstillingsside', 'own settings page')) : ''}`,
        right: `${a.state === 'crashed' ? ui.badge('!', true) : ''}${a.updateAvailable ? `<span class="mut">${esc(T('Oppdatering', 'Update'))}</span>` : ''}`,
      }).replace('<span class="ht">', `<span class="hi" style="${a.color ? `background:${esc(a.color)};color:var(--ki-on-accent, #2a1720)` : ''}">${appIcon(a, 22)}</span><span class="ht">`); // ki-hex-ok
      const limited = st.apps.some((a) => a.noAccess);
      const mine = list.filter((a) => a.mine), other = list.filter((a) => !a.mine);
      return `${limited ? `<div class="mut" style="margin:0 4px 8px">${esc(ACCESS())} ${esc(T('Lista under viser bare appene enhetene dine kommer fra.', 'The list below only shows the apps your devices come from.'))}</div>` : ''}${needKey() ? ui.group(KEY_ROW(), 'g-key') : ''}${ui.field({ f: 'q', value: st.q || '', ph: T('Søk i apper', 'Search apps'), type: 'search' })}
        ${mine.length ? ui.sec(T('Mine apper', 'My apps')) + ui.group(mine.map(row), 'g-mine') : ''}
        ${other.length ? ui.sec(T('Andre apper', 'Other apps')) + ui.group(other.map(row), 'g-other') : ''}
        ${!list.length ? ui.empty('mdi:puzzle-outline', q ? T('Ingen apper passer søket', 'No apps match the search') : T('Ingen apper', 'No apps')) : ''}`;
    },
    input(c, el, val) { if (el.dataset.f === 'q') { c.state.q = val; c.render(); } },
    act(c, a, el) {
      if (a === 'refresh') { c.state.apps = null; c.render(); return c.ws('homey/apps').then((r) => { cache = r; c.state.apps = r; c.render(); }); }
      if (a === 'app') return c.push('homey-app', { id: el.dataset.v });
      if (a === 'hkey') return keySheet(c);
    },
  });

  /* ------------------------------------------------------------ én app */
  const kindOf = (v) => (typeof v === 'boolean' ? 'bool' : typeof v === 'number' ? 'num' : typeof v === 'string' ? 'str' : 'json');
  const valField = (k, v) => {
    const kind = kindOf(v), f = 'set:' + k;
    if (kind === 'bool') return ui.row({ titleHtml: `<span data-noi18n>${esc(k)}</span>`, right: ui.sw(v, 'tgl', k) + unsetBtn(k), key: 'v-' + k });
    const body = kind === 'json'
      ? ui.field({ f, value: JSON.stringify(v, null, 2), area: true, mono: true, rows: Math.min(10, JSON.stringify(v, null, 2).split('\n').length), t: 'json' })
      : ui.field({ f, value: v, type: kind === 'num' ? 'number' : 'text', t: kind, mono: kind === 'num' });
    return `<div class="hr" data-key="v-${esc(k)}" style="flex-direction:column;align-items:stretch;gap:6px"><span style="display:flex;align-items:center;gap:8px"><b data-noi18n style="flex:1;min-width:0;font-weight:600;font-size:14px;word-break:break-all">${esc(k)}</b><span class="mut">${esc({ num: T('tall', 'number'), str: T('tekst', 'text'), json: 'JSON' }[kind])}</span>${unsetBtn(k)}</span>${body}</div>`;
  };
  const unsetBtn = (k) => `<button class="hb" data-a="unset" data-v="${esc(k)}" aria-label="${esc(T('Fjern verdien', 'Remove the value'))}" style="width:32px;height:32px">${ui.ic('mdi:delete-outline', 18)}</button>`;
  M.ha.page('homey-app', {
    userTitle: true, live: false,
    title: (c, args) => appOf(args.id).name,
    sub: (c, args) => { const a = appOf(args.id); return [a.version && 'v' + a.version, a.author].filter(Boolean).join(' · '); },
    async load(c, args) {
      if (!cache) cache = await c.ws('homey/apps').catch(() => null);
      try { c.state.vals = (await c.ws('homey/app/settings', { id: args.id })) || {}; } catch (e) { c.state.valsErr = e; }
    },
    render(c, args) {
      const a = appOf(args.id), st = c.state, armed = c.armed('restart');
      const head = ui.group([
        ui.row({ titleHtml: `<span>${esc(T('Status', 'Status'))}</span>`, sub: stateTxt(a) + (a.updateAvailable ? ' · ' + T('oppdatering tilgjengelig', 'update available') : ''), key: 'st' }),
        ui.row({ title: T('Appen er på', 'App enabled'), sub: T('Slått av = Homey stopper appen og enhetene dens', 'Off = Homey stops the app and its devices'), right: ui.sw(a.enabled !== false, 'enable', null, c.isBusy('enable')), key: 'en' }),
        ui.row({ a: 'restart', title: armed ? T('Trykk igjen for å starte på nytt', 'Tap again to restart') : T('Start appen på nytt', 'Restart the app'), icon: 'mdi:restart', key: 'rs', right: c.isBusy('restart') ? '<span class="spn"></span>' : '' }),
      ], 'g-st');
      const page = a.page ? ui.group(ui.row({ a: 'page', title: T('Åpne innstillinger', 'Open settings'), sub: T('Appens egen innstillingsside', "The app's own settings page"), icon: 'mdi:cog', chev: true, key: 'pg' }), 'g-pg') : '';
      let vals;
      if (st.valsErr) vals = ui.empty('mdi:lock-outline', noAccess(st.valsErr) ? ACCESS() : c.errText(st.valsErr), noAccess(st.valsErr) ? `<div class="bts">${keyBtn()}</div>` : '');
      else if (!st.vals) vals = ui.spin();
      else {
        const keys = Object.keys(st.vals).sort();
        vals = keys.length ? ui.group(keys.map((k) => valField(k, st.vals[k])), 'g-vals') : ui.empty('mdi:tune-variant', T('Appen har ingen lagrede verdier ennå', 'The app has no stored values yet'));
        vals += `<div class="bts">${ui.btn(T('Ny verdi', 'New value'), 'add', null, 'sm', 'mdi:plus')}</div>`;
      }
      const store = a.origin === 'appstore' ? ui.group(ui.row({ a: 'store', title: T('Vis i Homey App Store', 'View in the Homey App Store'), icon: 'mdi:storefront-outline', ext: true, key: 'store' }), 'g-store') : '';
      return `${needKey() ? ui.group(KEY_ROW(), 'g-key') : ''}${head}${page}${ui.sec(T('Lagrede verdier', 'Stored values'))}<div class="mut" style="margin:-4px 4px 4px">${esc(T('Det appen har lagret (Homey.settings). Endringer lagres når du går ut av feltet.', 'What the app has stored (Homey.settings). Changes are saved when you leave the field.'))}</div>${vals}${store}`;
    },
    async act(c, a, el, args) {
      const id = args.id, app = appOf(id);
      if (a === 'page') return c.push('homey-app-page', { id });
      if (a === 'hkey') return keySheet(c);
      if (a === 'store') { M.haptic('light'); return window.open('https://homey.app/a/' + encodeURIComponent(id), '_blank'); }
      if (a === 'enable') {
        const on = app.enabled === false;
        await c.busy('enable', c.ws('homey/app/enable', { id, enabled: on }));
        app.enabled = on; M.haptic('success'); return c.render();
      }
      if (a === 'restart') {
        if (!c.confirm('restart')) return;
        await c.busy('restart', c.ws('homey/app/restart', { id }));
        M.haptic('success'); M.toast(T('Appen starter på nytt', 'The app is restarting'));
        return;
      }
      if (a === 'tgl') { const k = el.dataset.v, v = !c.state.vals[k]; await set(c, id, k, v); return; }
      if (a === 'unset') {
        const k = el.dataset.v;
        if (!c.confirm('unset:' + k)) return;
        await c.ws('homey/app/setting/unset', { id, name: k });
        delete c.state.vals[k]; M.haptic('success'); return c.render();
      }
      if (a === 'add') {
        c.sheet({
          title: T('Ny verdi', 'New value'),
          html: `${ui.field({ f: 'nk', label: T('Navn', 'Name'), ph: 'config', mono: true })}${ui.field({ f: 'nv', label: T('Verdi (tekst, tall, true/false eller JSON)', 'Value (text, number, true/false or JSON)'), area: true, mono: true, rows: 3 })}<div class="bts">${ui.btn(T('Lagre', 'Save'), 'nsave', null, 'pk')}</div>`,
          onAct: (x, b) => {
            if (x !== 'nsave') return false;
            const root = b.closest('.psc'), k = root.querySelector('[data-f="nk"]').value.trim(), raw = root.querySelector('[data-f="nv"]').value;
            if (!k) { M.haptic('failure'); return false; }
            let v = raw; try { v = JSON.parse(raw); } catch (e) { v = raw; }
            set(c, id, k, v).catch((e) => c.err(e));
            return true;
          },
        });
      }
    },
    async input(c, el, val, commit, args) {
      const f = el.dataset.f || '';
      if (!commit || !f.startsWith('set:')) return;
      const k = f.slice(4), kind = el.dataset.t;
      let v = val;
      if (kind === 'num') { v = Number(val); if (!isFinite(v)) { M.haptic('failure'); return; } }
      if (kind === 'json') { try { v = JSON.parse(val); } catch (e) { M.haptic('failure'); M.toast(T('Ugyldig JSON', 'Invalid JSON'), { type: 'error' }); return; } }
      if (JSON.stringify(v) === JSON.stringify(c.state.vals[k])) return;
      try { await set(c, args.id, k, v); } catch (e) { c.err(e); }
    },
  });
  async function set(c, id, k, v) {
    await c.ws('homey/app/setting/set', { id, name: k, value: v });
    c.state.vals = { ...(c.state.vals || {}), [k]: v };
    M.haptic('success'); M.toast(T('Lagret', 'Saved'));
    c.render();
  }

  /* ------------------------------------------------------------ appens egen innstillingsside (sandkasse) */
  // Broen i iframen. Erstatter <script src="/homey.js">: samme API som Homeys settings-sider bruker.
  const SHIM = function (LANG, LOC, DARK) {
    var q = {}, n = 0, L = {}, ready = false;
    var call = function (op, args) { return new Promise(function (res, rej) { var id = ++n; q[id] = { res: res, rej: rej }; parent.postMessage({ kiHomey: 1, id: id, op: op, args: args || [] }, '*'); }); };
    window.addEventListener('message', function (e) {
      if (e.source !== parent) return;
      var d = e.data || {};
      if (d.kiHomeyR && q[d.id]) { var p = q[d.id]; delete q[d.id]; if (d.err) { var er = new Error(d.err); p.rej(er); } else p.res(d.val); }
      else if (d.kiHomeyEv) (L[d.ev] || []).forEach(function (f) { try { f(d.data); } catch (x) { console.error(x); } });
    });
    var cb = function (p, f) { if (typeof f === 'function') p.then(function (v) { f(null, v); }, function (e) { f(e); }); return p; };
    var tr = function (key, tokens) {
      var o = LOC[LANG] || LOC.en || LOC.no || {}, v = String(key).split('.').reduce(function (a, k) { return a && a[k]; }, o);
      if (v == null) { var f = LOC.en || {}; v = String(key).split('.').reduce(function (a, k) { return a && a[k]; }, f); }
      if (v && typeof v === 'object') v = v[LANG] || v.en;
      v = v == null ? key : String(v);
      if (tokens) Object.keys(tokens).forEach(function (t) { v = v.split('__' + t + '__').join(tokens[t]); });
      return v;
    };
    var H = {
      ready: function () { if (!ready) { ready = true; call('ready'); } },
      get: function (k, f) { if (typeof k === 'function') return cb(call('getAll'), k); return cb(call('get', [k]), f); },
      set: function (k, v, f) { return cb(call('set', [k, v]), f); },
      unset: function (k, f) { return cb(call('unset', [k]), f); },
      api: function (m, p, b, f) { if (typeof b === 'function') { f = b; b = undefined; } return cb(call('api', [m, p, b]), f); },
      alert: function (m, i, f) { if (typeof i === 'function') f = i; return cb(call('alert', [String(m && m.message || m)]), f); },
      confirm: function (m, i, f) { if (typeof i === 'function') f = i; return cb(call('confirm', [String(m)]), f); },
      popup: function (u, o, f) { return cb(call('openURL', [u]), f); },
      openURL: function (u, f) { return cb(call('openURL', [u]), f); },
      setTitle: function (t) { call('title', [t]); },
      setSubtitle: function () {},
      getLanguage: function (f) { return cb(Promise.resolve(LANG), f); },
      on: function (ev, f) { (L[ev] = L[ev] || []).push(f); },
      emit: function () {},
      __: tr,
    };
    window.Homey = H;
    if (DARK) document.documentElement.classList.add('homey-dark-mode');
    var boot = function () {
      if (DARK && document.body) document.body.classList.add('homey-dark-mode');
      document.querySelectorAll('[data-i18n]').forEach(function (el) { var t = tr(el.getAttribute('data-i18n')); if (t !== el.getAttribute('data-i18n')) el.innerHTML = t; });
      document.querySelectorAll('[data-i18n-placeholder]').forEach(function (el) { el.setAttribute('placeholder', tr(el.getAttribute('data-i18n-placeholder'))); });
      if (typeof window.onHomeyReady === 'function') { try { window.onHomeyReady(H); } catch (x) { console.error(x); } } else H.ready();
      setTimeout(H.ready, 4000); // som Homey: siden vises uansett
    };
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot); else boot();
  };
  // Homeys standardklasser (homey-form-*, homey-button-*, homey-title …) i appens farger – sidene bruker dem
  const HOMEY_CSS = (dark) => {
    const c = dark ? { bg: '#262626', fg: '#fafafa', s: '#3a3a3a', s2: '#404040', mut: '#979797', line: 'rgba(255,255,255,.1)' } : { bg: '#f0f0f0', fg: '#1c1c1c', s: '#ffffff', s2: '#ebebeb', mut: '#5b5b5b', line: 'rgba(0,0,0,.1)' }; // ki-hex-ok: iframe uten temavariabler
    return `:root{--homey-color-mono-000:${c.bg};--homey-color-mono-1000:${c.fg};--homey-text-color:${c.fg};--homey-background-color:${c.bg};--homey-color-highlight:#f285c9;color-scheme:${dark ? 'dark' : 'light'}} /* ki-hex-ok */
      html,body{margin:0;background:${c.bg};color:${c.fg};font:15px/1.45 -apple-system,BlinkMacSystemFont,"Space Grotesk","Segoe UI",Roboto,sans-serif;-webkit-text-size-adjust:100%}
      body{padding:12px 16px 40px;box-sizing:border-box}
      .homey-title{font-size:22px;font-weight:600;margin:4px 0 6px}.homey-subtitle{color:${c.mut};margin:0 0 14px}
      .homey-form-fieldset{border:0;margin:0 0 16px;padding:12px 14px;border-radius:20px;background:${c.s}}
      .homey-form-legend{font-weight:600;font-size:13px;padding:0;margin-bottom:6px}
      .homey-form-group{display:flex;flex-direction:column;gap:4px;margin:8px 0}
      .homey-form-label{font-size:12px;color:${c.mut}}
      .homey-form-input,.homey-form-select,.homey-form-textarea{font:inherit;color:inherit;background:${c.s2};border:0;border-radius:12px;padding:10px 12px;min-height:44px;box-sizing:border-box;width:100%}
      .homey-form-checkbox,.homey-form-radio{accent-color:#f285c9} /* ki-hex-ok */
      [class^="homey-button"],[class*=" homey-button"]{font:inherit;font-weight:600;border:0;border-radius:999px;padding:10px 18px;min-height:44px;cursor:pointer;background:${c.s2};color:${c.fg}}
      .homey-button-primary,.homey-button-primary-full{background:#f285c9;color:#2a1720} /* ki-hex-ok */
      .homey-button-danger,.homey-button-danger-full{background:#f28073;color:#2a1720} /* ki-hex-ok */
      [class$="-full"][class^="homey-button"]{width:100%}
      .homey-button-small{min-height:34px;padding:6px 14px;font-size:13px}`;
  };
  const buildDoc = (pg, lang, dark) => {
    const shim = `<script>(${SHIM.toString()})(${JSON.stringify(lang)},${JSON.stringify(pg.locales || {})},${dark ? 'true' : 'false'});<\/script>`;
    const style = `<style>${HOMEY_CSS(dark)}</style>`;
    let html = String(pg.html || '');
    const re = /<script[^>]*src=["'][^"']*homey\.js["'][^>]*>\s*<\/script>/i;
    html = re.test(html) ? html.replace(re, shim) : shim + html;
    const head = `${pg.base ? `<base href="${esc(pg.base)}">` : ''}<meta name="viewport" content="width=device-width,initial-scale=1">${style}`;
    html = /<head[^>]*>/i.test(html) ? html.replace(/<head[^>]*>/i, (m) => m + head) : head + html;
    return html;
  };
  M.ha.page('homey-app-page', {
    userTitle: true, live: false, ownErr: true,
    title: (c, args) => appOf(args.id).name,
    sub: () => T('Innstillinger', 'Settings'),
    async load(c, args) { c.state.pg = (await c.ws('homey/app/page', { id: args.id })) || false; },
    render(c, args) {
      const st = c.state;
      if (st.__err) return ui.empty('mdi:alert-circle-outline', c.errText(st.__err));
      if (st.pg === undefined) return ui.spin(T('Henter innstillingssiden …', 'Loading the settings page …'));
      if (st.pg === false) return ui.empty('mdi:file-hidden', T('Fant ikke appens innstillingsside. Verdiene kan endres på forrige side.', "Couldn't find the app's settings page. The values can be changed on the previous page."), `<div class="bts">${ui.btn(T('Tilbake', 'Back'), 'back', null, 'sm')}</div>`);
      return `<div class="hapf" data-key="hapf-${esc(args.id)}" style="position:relative;margin:0 -16px;min-height:calc(100vh - 120px)">${st.ready ? '' : `<div style="position:absolute;inset:0">${ui.spin()}</div>`}</div>`;
    },
    after(c, args, root) {
      const st = c.state, box = root.querySelector('.hapf');
      if (!box || !st.pg) return;
      if (box.__fr && box.__fr.isConnected) return;
      const fr = document.createElement('iframe');
      fr.__mshKeep = true;
      fr.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
      fr.setAttribute('title', appOf(args.id).name);
      fr.style.cssText = 'display:block;width:100%;height:calc(100vh - 120px);border:0;background:transparent;opacity:0;transition:opacity .25s';
      const lang = (window.kiLang && window.kiLang()) === 'en' ? 'en' : 'no';
      const dark = !(M.theme && M.theme.mode && M.theme.mode() === 'light');
      fr.srcdoc = buildDoc(st.pg, lang, dark);
      box.appendChild(fr); box.__fr = fr;
      const id = args.id;
      const reply = (d, val, err) => { try { fr.contentWindow.postMessage({ kiHomeyR: 1, id: d.id, val, err }, '*'); } catch (e) { /* lukket */ } };
      const run = (op, a) => {
        switch (op) {
          case 'ready': st.ready = true; fr.style.opacity = '1'; { const sp = box.querySelector('.em'); if (sp && sp.parentElement) sp.parentElement.remove(); } return Promise.resolve(null);
          case 'get': return c.ws('homey/app/settings', { id }).then((all) => (all ? all[a[0]] : undefined) ?? null);
          case 'getAll': return c.ws('homey/app/settings', { id });
          case 'set': return c.ws('homey/app/setting/set', { id, name: String(a[0]), value: a[1] }).then(() => { M.haptic('light'); return null; });
          case 'unset': return c.ws('homey/app/setting/unset', { id, name: String(a[0]) }).then(() => null);
          case 'api': return c.ws('homey/app/api', { id, method: a[0], path: a[1], body: a[2] });
          case 'alert': M.toast(a[0]); M.haptic('light'); return Promise.resolve(null);
          case 'confirm': M.haptic('warning'); return Promise.resolve(window.confirm(a[0]));
          case 'openURL': if (/^https?:/i.test(String(a[0]))) window.open(String(a[0]), '_blank'); return Promise.resolve(null);
          case 'title': return Promise.resolve(null);
          default: return Promise.reject(new Error('ukjent: ' + op));
        }
      };
      const onMsg = (e) => {
        if (e.source !== fr.contentWindow) return; // bare vår egen iframe
        const d = e.data;
        if (!d || d.kiHomey !== 1 || typeof d.op !== 'string') return;
        run(d.op, Array.isArray(d.args) ? d.args : []).then((v) => reply(d, v), (er) => {
          // Mangler tilgang (Homey-konto uten API-nøkkel): si hvorfor og tilby nøkkelen – én gang per side
          if (noAccess(er) && !st.keyHint) { st.keyHint = true; M.haptic('failure'); if (needKey()) keySheet(c); else M.toast(ACCESS(), { type: 'error' }); }
          reply(d, null, c.errText(er));
        });
      };
      window.addEventListener('message', onMsg);
      const stop = new MutationObserver(() => { if (!fr.isConnected) { window.removeEventListener('message', onMsg); stop.disconnect(); } });
      stop.observe(root, { childList: true, subtree: true });
      // dra i siden scroller iframen, ikke arket (og sveip-tilbake fra kanten virker fortsatt)
      ['touchstart', 'touchmove'].forEach((t) => fr.addEventListener(t, (e) => e.stopPropagation(), { passive: true }));
      setTimeout(() => { if (!st.ready) { st.ready = true; fr.style.opacity = '1'; const sp = box.querySelector('.em'); if (sp && sp.parentElement) sp.parentElement.remove(); } }, 4500);
    },
  });

  /* ------------------------------------------------------------ i Homey-appen åpner Innstillinger appene */
  const open0 = M.ha.open;
  const HOMEY_PAGES = new Set(['homey-hub', 'homey-apps', 'homey-app', 'homey-app-page', 'homey-hapos', 'homey-stil', 'homey-diag', 'homey-ob-1', 'homey-ob-2', 'homey-ob-3', 'homey-ob-4']);
  M.ha.open = function (page, args) {
    if (isHomey(hassNow()) && !HOMEY_PAGES.has(page)) page = 'homey-hub';
    return open0.call(M.ha, page, args);
  };
  M.ha.homeyApps = { appOf, buildDoc, isHomey };
})();
