// Felles bro mot Capacitor for appens lokale sider (onboarding og demo).
// Kortene sender HA-eventet 'haptic' på window (src/00-base.js); her blir det ekte haptikk på telefonen.
(function () {
  const C = window.Capacitor;
  const P = (C && C.Plugins) || {};
  window.kiNative = { isApp: !!(C && C.isNativePlatform && C.isNativePlatform()), platform: (C && C.getPlatform && C.getPlatform()) || 'web' };

  const MAP = { light: 'LIGHT', selection: 'LIGHT', medium: 'MEDIUM', heavy: 'HEAVY', success: 'SUCCESS', warning: 'WARNING', failure: 'ERROR' };
  window.kiHaptic = function (type) {
    const H = P.Haptics; if (!H) return;
    const t = MAP[type] || 'LIGHT';
    try {
      if (t === 'SUCCESS' || t === 'WARNING' || t === 'ERROR') H.notification({ type: t });
      // Fiks 70.37: selectionChanged() er stum på iOS uten selectionStart() først → lett impact gir «tic» per steg (hjul, slidere, faner)
      else if (type === 'selection') H.impact({ style: 'LIGHT' });
      else H.impact({ style: t });
    } catch (e) { /* */ }
  };
  // Fiks 70.28: språket følger telefonens språk for appen (iOS: Innstillinger → appen → Språk). Når systemspråket endres,
  // tar appen det (ki-lang); et valg gjort i appen gjelder til systemspråket endres igjen. 'ki-lang-sys' = sist sette systemspråk.
  if (window.kiNative.isApp) {
    try {
      const sys = /^(nb|nn|no)\b/i.test(navigator.language || '') ? 'no' : 'en';
      if (localStorage.getItem('ki-lang-sys') !== sys) { localStorage.setItem('ki-lang-sys', sys); localStorage.setItem('ki-lang', sys); }
    } catch (e) { /* */ }
  }
  if (window.kiNative.isApp) {
    window.addEventListener('haptic', (e) => window.kiHaptic(e.detail));
    try { P.StatusBar && P.StatusBar.setStyle({ style: 'DARK' }); } catch (e) { /* */ }
  }
})();
