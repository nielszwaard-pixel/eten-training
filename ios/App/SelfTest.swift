#if DEBUG
import UIKit
import WebKit

/// Alleen voor de automatische test in de simulator: zet een testregel neer of leest hem terug.
enum SelfTest {
    static func run(_ web: WKWebView) {
        guard let stap = UserDefaults.standard.string(forKey: "zelftest") else { return }
        let js = """
        const wacht = ms => new Promise(r => setTimeout(r, ms));
        await wacht(8000);
        const db = await claude.use('db');
        if (stap === 'schrijf') await db.doc('food/test').set({date: new Date().toLocaleDateString('sv-SE'), meal: 'lunch', name: 'Testregel', kcal: 321, p: 1, c: 1, f: 1, ts: 1});
        await wacht(1500);
        return JSON.stringify({stap, schudden, veilig: isSecureContext, offlineklaar: !!navigator.serviceWorker?.controller, camera: !!navigator.mediaDevices?.getUserMedia, delen: !!navigator.canShare, caches: await caches.keys(), gegeten: document.getElementById('eaten').textContent, boven: getComputedStyle(document.querySelector('.top')).paddingTop});
        """
        web.callAsyncJavaScript(js, arguments: ["stap": stap, "schudden": UIApplication.shared.applicationSupportsShakeToEdit], in: nil, in: .page) { uitkomst in
            let tekst: String
            switch uitkomst {
            case .success(let v): tekst = "\(v)"
            case .failure(let e): tekst = "FOUT \(e)"
            }
            let map = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0]
            try? tekst.write(to: map.appendingPathComponent("zelftest-\(stap).txt"), atomically: true, encoding: .utf8)
        }
    }
}
#endif
