import UIKit
import Capacitor
import WebKit

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        window?.rootViewController = KiHostViewController()
        window?.makeKeyAndVisible()

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        SceneDelegateProxy.shared.scene(scene, openURLContexts: URLContexts)
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }
}

/// Webvisningen starter under statuslinjen (header havner ikke i statuslinjen), men går helt ned i bunnen,
/// så dashbordet synes bak og under navbaren. Navbaren løfter seg selv over hjem-indikatoren med
/// env(safe-area-inset-bottom); det krever viewport-fit=cover, som legges til på alle sider (også HA).
class KiHostViewController: UIViewController {
    let bridgeViewController = CAPBridgeViewController()

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(red: 0x23 / 255.0, green: 0x23 / 255.0, blue: 0x23 / 255.0, alpha: 1)
        addChild(bridgeViewController)
        let web = bridgeViewController.view!
        web.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web)
        let safe = view.safeAreaLayoutGuide
        NSLayoutConstraint.activate([
            web.topAnchor.constraint(equalTo: safe.topAnchor),
            web.bottomAnchor.constraint(equalTo: view.bottomAnchor),
            web.leadingAnchor.constraint(equalTo: safe.leadingAnchor),
            web.trailingAnchor.constraint(equalTo: safe.trailingAnchor),
        ])
        bridgeViewController.didMove(toParent: self)
        // Ingen zoom: knip og dobbelttrykk zoomer aldri (WKWebView følger ellers ikke alltid viewport-meta)
        if let sv = bridgeViewController.webView?.scrollView {
            sv.minimumZoomScale = 1
            sv.maximumZoomScale = 1
            sv.bouncesZoom = false
            sv.pinchGestureRecognizer?.isEnabled = false
        }
        let ucc = bridgeViewController.webView?.configuration.userContentController
        ucc?.addUserScript(WKUserScript(source: Self.viewportFitCover, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // Statuslinjen får fargen til det som ligger øverst i webvisningen (ark, hurtigpanel, innstillinger …), så det
        // ikke blir en stripe med annen farge mellom statuslinjen og innholdet
        topColor.host = self
        ucc?.add(topColor, name: "kiTop")
        ucc?.addUserScript(WKUserScript(source: Self.topColorJS, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
    }

    let topColor = KiTopColor()

    /// Leser fargen øverst på midten (alle lag, også i shadow DOM, med gjennomsiktighet) ~7 ganger i sekundet og sender
    /// den bare når den endrer seg.
    static let topColorJS = """
    (function () {
      if (window.__kiTop) return; window.__kiTop = 1;
      var last = '';
      function rgb(c) { var m = /rgba?\\(([^)]+)\\)/.exec(c || ''); if (!m) return null; var p = m[1].split(/[\\s,\\/]+/).filter(Boolean).map(parseFloat); return [p[0], p[1], p[2], p.length > 3 ? p[3] : 1]; }
      function stack(root, x, y, seen, out) {
        var l; try { l = root.elementsFromPoint(x, y); } catch (e) { return; }
        for (var i = 0; i < l.length; i++) { var el = l[i]; if (seen.has(el)) continue; seen.add(el); if (el.shadowRoot) stack(el.shadowRoot, x, y, seen, out); out.push(el); }
      }
      var pin = new WeakMap();
      function pinned(el) {
        var n = el, chain = [];
        for (var i = 0; n && i < 60; i++) {
          if (pin.has(n)) { var v = pin.get(n); chain.forEach(function (c) { pin.set(c, v); }); return v; }
          chain.push(n);
          if (i > 0 && n.nodeType === 1 && n.scrollTop > 0) { chain.forEach(function (c) { pin.set(c, false); }); return false; } // innhold i et scrollet felt
          if (n.nodeType === 1) { var p = getComputedStyle(n).position; if (p === 'fixed' || p === 'sticky') { chain.forEach(function (c) { pin.set(c, true); }); return true; } }
          n = n.parentNode || n.host;
        }
        chain.forEach(function (c) { pin.set(c, false); }); return false;
      }
      function sample() {
        pin = new WeakMap();
        if (document.hidden || !document.body) return;
        var out = [], tail = [document.body, document.documentElement];
        stack(document, window.innerWidth / 2, 1, new Set(), out);
        // Bare lag som ligger fast øverst (ark, popups, hurtigpanel, HA-headeren) – ikke innhold som scroller forbi
        // (en hvit pille i hilsenteksten gjorde ellers statuslinjen hvit mens man scrollet)
        var list = out.filter(function (e) { return tail.indexOf(e) < 0 && pinned(e); }).concat(tail);
        var r = 0, g = 0, b = 0, a = 0;
        for (var i = 0; i < list.length && a < 0.99; i++) {
          var cs = getComputedStyle(list[i]); if (cs.visibility === 'hidden') continue;
          var o = parseFloat(cs.opacity); if (isNaN(o)) o = 1;
          // Bakteppet til sentrerte popups ligger i ::before (hull over navbaren) – uten det ble statuslinjen stående udimmet
          var layers = [];
          try { var ps = getComputedStyle(list[i], '::before'); if (ps && ps.content && ps.content !== 'none' && ps.display !== 'none') { var pc = rgb(ps.backgroundColor); if (pc && pc[3]) layers.push(pc); } } catch (e) {}
          var c = rgb(cs.backgroundColor); if (c && c[3]) layers.push(c);
          for (var k = 0; k < layers.length && a < 0.99; k++) { var L = layers[k], w = (1 - a) * L[3] * o; r += w * L[0]; g += w * L[1]; b += w * L[2]; a += w; }
        }
        if (a < 0.01) return;
        var s = Math.round(r / a) + ',' + Math.round(g / a) + ',' + Math.round(b / a);
        if (s === last) return; last = s;
        try { window.webkit.messageHandlers.kiTop.postMessage(s); } catch (e) {}
      }
      setInterval(sample, 140); sample();
      // Et ark/en popup åpnes eller lukkes → følg inn-/uttoningen tett (hver ramme i 320 ms), så statuslinjen ikke henger etter
      function burst() { var t0 = Date.now(); (function f() { sample(); if (Date.now() - t0 < 320) requestAnimationFrame(f); })(); }
      window.addEventListener('ki-sheet', burst); window.addEventListener('hashchange', burst);
    })();
    """

    static let viewportFitCover = """
    (function () {
      function fix() {
        var m = document.querySelector('meta[name=viewport]');
        if (!m) { m = document.createElement('meta'); m.name = 'viewport'; m.content = 'width=device-width, initial-scale=1'; (document.head || document.documentElement).appendChild(m); }
        if (!/viewport-fit/.test(m.content)) m.content += ', viewport-fit=cover';
        // Ingen zoom (dobbelttrykk/knip) i appen – også på HA-sidene
        if (!/user-scalable/.test(m.content)) m.content += ', maximum-scale=1, user-scalable=no';
      }
      if (document.head) fix();
      document.addEventListener('DOMContentLoaded', fix);
    })();
    """

    // Statuslinje, rotasjon og hjem-indikator styres fortsatt av Capacitor (StatusBar-pluginen)
    // Lys flate øverst (lyst tema) → mørk tekst i statuslinjen; ellers bestemmer Capacitor som før
    var topIsLight: Bool? { didSet { if oldValue != topIsLight { setNeedsStatusBarAppearanceUpdate() } } }
    override var childForStatusBarStyle: UIViewController? { topIsLight == nil ? bridgeViewController : nil }
    override var preferredStatusBarStyle: UIStatusBarStyle { topIsLight == true ? .darkContent : .lightContent }
    override var childForStatusBarHidden: UIViewController? { bridgeViewController }
    override var childForHomeIndicatorAutoHidden: UIViewController? { bridgeViewController }
    override var supportedInterfaceOrientations: UIInterfaceOrientationMask { bridgeViewController.supportedInterfaceOrientations }
}

/// Mottar «r,g,b» fra webvisningen og farger flaten bak statuslinjen (svak referanse – ingen sirkel)
final class KiTopColor: NSObject, WKScriptMessageHandler {
    weak var host: UIViewController?
    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard let s = message.body as? String else { return }
        let p = s.split(separator: ",").compactMap { Double($0) }
        guard p.count == 3, let view = host?.view else { return }
        let col = UIColor(red: CGFloat(p[0] / 255), green: CGFloat(p[1] / 255), blue: CGFloat(p[2] / 255), alpha: 1)
        UIView.animate(withDuration: 0.08, delay: 0, options: [.beginFromCurrentState, .curveLinear]) { view.backgroundColor = col }
        let lum = (0.2126 * p[0] + 0.7152 * p[1] + 0.0722 * p[2]) / 255
        (host as? KiHostViewController)?.topIsLight = lum > 0.6
    }
}
