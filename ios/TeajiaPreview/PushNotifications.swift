import UIKit
import UserNotifications
import WebKit

/// Carries push notifications between Apple and the website in the web view.
///
/// The website asks for this phone's token with
/// `window.webkit.messageHandlers.teajiaPush.postMessage({ask: 'token'})` and
/// hears back through a `teajia-push-token` window event. Nobody is asked for
/// permission until the website asks, which it does only once signed in.
@MainActor
final class PushCenter {
    static let shared = PushCenter()
    static let messageName = "teajiaPush"

    private weak var webView: WKWebView?
    private var token: String?
    /// A page from a notification tapped before the web view existed.
    private var waitingPage: URL?

    #if DEBUG
    private let environment = "sandbox"
    #else
    private let environment = "production"
    #endif

    private init() {}

    /// Returns the page to open first when a notification started the app.
    func attach(_ webView: WKWebView) -> URL? {
        self.webView = webView
        defer { waitingPage = nil }
        return waitingPage
    }

    func siteAskedForToken() {
        if token != nil { sendToken() }
        Task {
            let granted = try? await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound, .badge])
            if granted == true {
                UIApplication.shared.registerForRemoteNotifications()
            }
        }
    }

    func received(deviceToken: Data) {
        let hex = deviceToken.map { String(format: "%02x", $0) }.joined()
        guard hex != token else { return }
        token = hex
        sendToken()
    }

    /// `path` comes from the notification; anything that is not a path on
    /// teajia.com opens the account page.
    func open(path: String?) {
        let wanted = path.flatMap { $0.hasPrefix("/") ? $0 : nil } ?? "/account"
        let url = URL(string: "https://www.teajia.com" + wanted)
            ?? URL(string: "https://www.teajia.com/account")!
        if let webView {
            webView.load(URLRequest(url: url))
        } else {
            waitingPage = url
        }
    }

    private func sendToken() {
        guard let token, let webView, let url = webView.url,
              Self.isTeajia(scheme: url.scheme, host: url.host) else { return }
        webView.evaluateJavaScript(
            "window.dispatchEvent(new CustomEvent('teajia-push-token',{detail:{token:'\(token)',environment:'\(environment)'}}))"
        )
    }

    static func isTeajia(scheme: String?, host: String?) -> Bool {
        scheme == "https" && (host == "www.teajia.com" || host == "teajia.com")
    }
}

/// WKUserContentController keeps a strong hold on its handlers, so the web view
/// gets this small object, which holds nothing back.
final class PushMessageHandler: NSObject, WKScriptMessageHandler {
    func userContentController(_ controller: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        guard message.name == PushCenter.messageName,
              message.frameInfo.isMainFrame,
              PushCenter.isTeajia(scheme: origin.protocol, host: origin.host),
              let body = message.body as? [String: Any],
              body["ask"] as? String == "token" else { return }
        PushCenter.shared.siteAskedForToken()
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(
        _ application: UIApplication,
        didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
    ) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func application(
        _ application: UIApplication,
        didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data
    ) {
        PushCenter.shared.received(deviceToken: deviceToken)
    }

    func application(
        _ application: UIApplication,
        didFailToRegisterForRemoteNotificationsWithError error: Error
    ) {
        NSLog("Teajia push registration failed: %@", error.localizedDescription)
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        willPresent notification: UNNotification,
        withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void
    ) {
        completionHandler([.banner, .sound])
    }

    func userNotificationCenter(
        _ center: UNUserNotificationCenter,
        didReceive response: UNNotificationResponse,
        withCompletionHandler completionHandler: @escaping () -> Void
    ) {
        if response.actionIdentifier == UNNotificationDefaultActionIdentifier {
            PushCenter.shared.open(path: response.notification.request.content.userInfo["path"] as? String)
        }
        completionHandler()
    }
}
