import AuthenticationServices
import CryptoKit
import UIKit
import WebKit

/// Google refuses to sign anyone in inside an app's web view, so the site's
/// "Continue with Google" link opens in Apple's sign-in sheet instead.
///
/// The app makes a secret and sends only its hash with the link. The sheet
/// closes on `teajia://signed-in?code=...`, and the code is worth a session
/// only together with the secret, so another app that saw it gets nothing.
@MainActor
final class GoogleSignIn: NSObject, ASWebAuthenticationPresentationContextProviding {
    private static let startPath = "/api/auth/google"
    private static let hosts = ["www.teajia.com", "teajia.com", "api.teajia.com"]

    private weak var webView: WKWebView?
    private var session: ASWebAuthenticationSession?

    init(webView: WKWebView) {
        self.webView = webView
    }

    /// The live site links to its own address; api.teajia.com answers too.
    static func isStart(_ url: URL) -> Bool {
        url.scheme == "https" && hosts.contains(url.host ?? "") && url.path == startPath
    }

    func start(from link: URL) {
        guard session == nil,
              let secret = Self.makeSecret(),
              var address = URLComponents(url: link, resolvingAgainstBaseURL: false) else { return }
        let challenge = Self.base64url(Data(SHA256.hash(data: Data(secret.utf8))))
        // Added to the encoded query, so the return address stays as the site wrote it.
        address.percentEncodedQuery = [address.percentEncodedQuery, "app_challenge=\(challenge)"]
            .compactMap { $0 }.joined(separator: "&")
        guard let url = address.url else { return }

        let sheet = ASWebAuthenticationSession(url: url, callbackURLScheme: "teajia") { [weak self] callback, _ in
            Task { @MainActor in
                guard let self else { return }
                self.session = nil
                // No code means it was cancelled or refused: stay on the page.
                guard let callback, callback.host == "signed-in",
                      let code = URLComponents(url: callback, resolvingAgainstBaseURL: false)?
                          .queryItems?.first(where: { $0.name == "code" })?.value else { return }
                await self.finish(code: code, secret: secret, link: link)
            }
        }
        sheet.prefersEphemeralWebBrowserSession = false
        sheet.presentationContextProvider = self
        session = sheet
        if !sheet.start() { session = nil }
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        webView?.window ?? ASPresentationAnchor()
    }

    private struct Session: Decodable {
        let token: String
        let `return`: String
    }

    private func finish(code: String, secret: String, link: URL) async {
        guard let exchange = URL(string: "https://\(link.host ?? "www.teajia.com")/api/auth/app-exchange") else { return }
        var request = URLRequest(url: exchange)
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        do {
            request.httpBody = try JSONEncoder().encode(["code": code, "verifier": secret])
            let (data, response) = try await URLSession.shared.data(for: request)
            guard (response as? HTTPURLResponse)?.statusCode == 200 else { throw URLError(.userAuthenticationRequired) }
            open(try JSONDecoder().decode(Session.self, from: data))
        } catch {
            NSLog("Teajia Google sign-in did not finish: %@", error.localizedDescription)
            showFailure()
        }
    }

    /// The site signs in from `#oauth_token=` when a page starts.
    private func open(_ signedIn: Session) {
        let path = signedIn.return.hasPrefix("/") ? signedIn.return : "/"
        guard let webView,
              let token = signedIn.token.addingPercentEncoding(withAllowedCharacters: Self.unreserved),
              var address = URLComponents(string: "https://www.teajia.com" + path) else { return showFailure() }
        address.percentEncodedFragment = "oauth_token=" + token
        guard let url = address.url else { return showFailure() }

        // The way back is usually the sign-in page already on screen. Only the
        // fragment differs then, which would not start the page again.
        if let current = webView.url, Self.withoutFragment(current) == Self.withoutFragment(url) {
            webView.evaluateJavaScript("location.hash = 'oauth_token=\(token)'; location.reload()")
        } else {
            webView.load(URLRequest(url: url))
        }
    }

    private func showFailure() {
        let alert = UIAlertController(
            title: "Google sign-in did not finish",
            message: "Please try again.",
            preferredStyle: .alert
        )
        alert.addAction(UIAlertAction(title: "OK", style: .default))
        webView?.window?.rootViewController?.present(alert, animated: true)
    }

    private static let unreserved = CharacterSet(
        charactersIn: "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-._~"
    )

    private static func withoutFragment(_ url: URL) -> String? {
        var parts = URLComponents(url: url, resolvingAgainstBaseURL: false)
        parts?.fragment = nil
        return parts?.string
    }

    private static func makeSecret() -> String? {
        var bytes = [UInt8](repeating: 0, count: 32)
        guard SecRandomCopyBytes(kSecRandomDefault, bytes.count, &bytes) == errSecSuccess else { return nil }
        return base64url(Data(bytes))
    }

    private static func base64url(_ data: Data) -> String {
        data.base64EncodedString()
            .replacingOccurrences(of: "+", with: "-")
            .replacingOccurrences(of: "/", with: "_")
            .replacingOccurrences(of: "=", with: "")
    }
}
