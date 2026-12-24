import UIKit
import WebKit

/// De webapp in een eigen iPhone-app. De pagina komt van de site en bewaart zichzelf op het toestel,
/// dus aanpassingen aan de webapp komen vanzelf binnen, zonder nieuwe versie van deze app.
let site = URL(string: "https://nielszwaard-pixel.github.io/eten-training/")!

@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions options: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        // Anders vraagt iOS "Herstel typen" zodra de iPhone na het typen beweegt, bijvoorbeeld tijdens een training.
        application.applicationSupportsShakeToEdit = false
        window = Venster(frame: UIScreen.main.bounds)
        window?.rootViewController = WebViewController()
        window?.makeKeyAndVisible()
        return true
    }
}

/// Laat schudden nergens aankomen. Er zijn meldingen dat de instelling hierboven in een webpagina niet altijd genoeg is.
final class Venster: UIWindow {
    override func sendEvent(_ event: UIEvent) {
        if event.type == .motion { return }
        super.sendEvent(event)
    }
}

final class WebViewController: UIViewController {
    private var web: WKWebView!
    private let offline = UIStackView()
    private var downloads: [ObjectIdentifier: URL] = [:]

    override var preferredStatusBarStyle: UIStatusBarStyle { .lightContent }

    override func viewDidLoad() {
        super.viewDidLoad()
        let achtergrond = UIColor(named: "Start")
        view.backgroundColor = achtergrond

        let config = WKWebViewConfiguration()
        config.limitsNavigationsToAppBoundDomains = true
        config.allowsInlineMediaPlayback = true
        config.mediaTypesRequiringUserActionForPlayback = []
        web = WKWebView(frame: view.bounds, configuration: config)
        web.autoresizingMask = [.flexibleWidth, .flexibleHeight]
        web.scrollView.contentInsetAdjustmentBehavior = .never
        web.isOpaque = false
        web.backgroundColor = achtergrond
        web.navigationDelegate = self
        web.uiDelegate = self
        view.addSubview(web)

        setUpOffline()
        load()
    }

    @objc private func load() {
        offline.isHidden = true
        web.isHidden = false
        web.load(URLRequest(url: site))
    }

    /// Alleen te zien als de app nog nooit geladen is en er geen internet is.
    private func setUpOffline() {
        let tekst = UILabel()
        tekst.text = "De eerste keer is internet nodig.\nControleer je verbinding en probeer het opnieuw."
        tekst.textColor = .label
        tekst.numberOfLines = 0
        tekst.textAlignment = .center
        let knop = UIButton(configuration: .filled())
        knop.setTitle("Opnieuw proberen", for: .normal)
        knop.addTarget(self, action: #selector(load), for: .touchUpInside)
        offline.axis = .vertical
        offline.spacing = 20
        offline.alignment = .center
        offline.isHidden = true
        offline.addArrangedSubview(tekst)
        offline.addArrangedSubview(knop)
        offline.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(offline)
        NSLayoutConstraint.activate([
            offline.centerYAnchor.constraint(equalTo: view.centerYAnchor),
            offline.leadingAnchor.constraint(equalTo: view.leadingAnchor, constant: 32),
            offline.trailingAnchor.constraint(equalTo: view.trailingAnchor, constant: -32),
        ])
    }

    private func failed(_ error: Error) {
        // 102: de navigatie werd een download of ging naar Safari. Dat is geen fout.
        let e = error as NSError
        if e.code == NSURLErrorCancelled || (e.domain == "WebKitErrorDomain" && e.code == 102) { return }
        web.isHidden = true
        offline.isHidden = false
    }
}

extension WebViewController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { return decisionHandler(.cancel) }
        if action.shouldPerformDownload { return decisionHandler(.download) }
        if url.host == site.host || ["blob", "about"].contains(url.scheme ?? "") { return decisionHandler(.allow) }
        decisionHandler(.cancel)
        if url.scheme == "https" { UIApplication.shared.open(url) }
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) { download.delegate = self }
    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) { failed(error) }
    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) { load() }

    #if DEBUG
    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) { SelfTest.run(webView) }
    #endif
}

extension WebViewController: WKUIDelegate {
    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        if let url = action.request.url, url.scheme == "https" { UIApplication.shared.open(url) }
        return nil
    }

    /// iOS vraagt zelf al één keer om de camera. Een tweede vraag van de webpagina is niet nodig.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        decisionHandler(origin.host == site.host && type == .camera ? .grant : .deny)
    }
}

/// Een back-up die de webapp als bestand aanbiedt, gaat naar het deelscherm van iOS.
extension WebViewController: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename name: String, completionHandler: @escaping (URL?) -> Void) {
        let map = FileManager.default.temporaryDirectory.appendingPathComponent(UUID().uuidString)
        try? FileManager.default.createDirectory(at: map, withIntermediateDirectories: true)
        let doel = map.appendingPathComponent(name)
        downloads[ObjectIdentifier(download)] = doel
        completionHandler(doel)
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = downloads.removeValue(forKey: ObjectIdentifier(download)) else { return }
        present(UIActivityViewController(activityItems: [url], applicationActivities: nil), animated: true)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        downloads.removeValue(forKey: ObjectIdentifier(download))
    }
}
