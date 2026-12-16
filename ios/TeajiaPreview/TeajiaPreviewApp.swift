import SwiftUI
import WebKit

@main
struct TeajiaPreviewApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate

    var body: some Scene {
        WindowGroup {
            PreviewScreen(url: siteURL)
        }
    }

    /// Every build, Debug included, opens the live website. The app never
    /// reaches the Tailscale development preview; that runs in Safari only.
    private var siteURL: URL {
        URL(string: "https://www.teajia.com/")!
    }
}

/// The site's own background (`--tea-bg`, #22201c), shown behind the web view
/// so there is no black flash before the first page paints.
private let siteBackground = UIColor(red: 34 / 255, green: 32 / 255, blue: 28 / 255, alpha: 1)

private struct PreviewScreen: View {
    @StateObject private var browser: PreviewBrowser

    init(url: URL) {
        _browser = StateObject(wrappedValue: PreviewBrowser(url: url))
    }

    // No native bar, title, reload button or progress line: the website fills
    // the screen edge to edge and handles the notch and home bar itself with
    // viewport-fit=cover and env(safe-area-inset-*). Swipe from the edge to go
    // back, pull down to reload.
    var body: some View {
        PreviewWebView(webView: browser.webView)
            .ignoresSafeArea()
            .background(Color(siteBackground).ignoresSafeArea())
            .overlay {
                if browser.failed {
                    ContentUnavailableView {
                        Label("Teajia unavailable", systemImage: "wifi.exclamationmark")
                    } description: {
                        Text("Check your internet connection and try again.")
                    } actions: {
                        Button("Try again", action: browser.reload)
                            .buttonStyle(.borderedProminent)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color(siteBackground).ignoresSafeArea())
                }
            }
    }
}

private struct PreviewWebView: UIViewRepresentable {
    let webView: WKWebView

    func makeUIView(context: Context) -> WKWebView { webView }
    func updateUIView(_ view: WKWebView, context: Context) {}
}

@MainActor
private final class PreviewBrowser: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    let webView: WKWebView
    private let home: URL
    @Published private(set) var failed = false
    private let refresher = UIRefreshControl()
    private var pageEndHold: NSKeyValueObservation?
    private lazy var googleSignIn = GoogleSignIn(webView: webView)

    init(url: URL) {
        home = url
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.userContentController.add(PushMessageHandler(), name: PushCenter.messageName)
        configuration.userContentController.addUserScript(Self.noToolbarLift)
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.isOpaque = false
        webView.backgroundColor = siteBackground
        webView.underPageBackgroundColor = siteBackground
        webView.scrollView.backgroundColor = siteBackground
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        refresher.tintColor = UIColor(red: 168 / 255, green: 135 / 255, blue: 77 / 255, alpha: 1)
        refresher.addTarget(self, action: #selector(pulledToRefresh), for: .valueChanged)
        webView.scrollView.refreshControl = refresher
        pageEndHold = webView.scrollView.observe(\.contentOffset) { scrollView, _ in
            MainActor.assumeIsolated { Self.holdAtPageEnd(scrollView) }
        }
        if let page = PushCenter.shared.attach(webView) {
            webView.load(URLRequest(url: page))
        } else {
            reload()
        }
    }

    /// The site raises its bottom bar (`--vv-lift`) to clear Safari's toolbar.
    /// The app has no toolbar, and a pull to refresh looks like one to that
    /// code, so here the lift is always zero.
    private static let noToolbarLift = WKUserScript(
        source: """
        const sheet = new CSSStyleSheet();
        sheet.replaceSync(':root { --vv-lift: 0px !important; }');
        document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
        """,
        injectionTime: .atDocumentStart,
        forMainFrameOnly: true
    )

    /// Stops the page from bouncing past its end, which would carry the site's
    /// fixed bottom bar up with it. The top still bounces for pull to refresh.
    /// Only a finger or a flick is held, so WebKit can still scroll a field
    /// clear of the keyboard.
    private static func holdAtPageEnd(_ scrollView: UIScrollView) {
        guard scrollView.isTracking || scrollView.isDragging || scrollView.isDecelerating else { return }
        let inset = scrollView.adjustedContentInset
        let end = max(-inset.top, scrollView.contentSize.height - scrollView.bounds.height + inset.bottom)
        // Half a point of slack, since UIKit rounds offsets to whole pixels.
        if scrollView.contentOffset.y > end + 0.5 {
            scrollView.contentOffset.y = end
        }
    }

    @objc private func pulledToRefresh() {
        failed = false
        webView.reload()
    }

    func reload() {
        failed = false
        webView.load(URLRequest(
            url: webView.url ?? home,
            cachePolicy: .reloadIgnoringLocalCacheData
        ))
    }

    private func isTeajiaPage(_ url: URL) -> Bool {
        guard url.scheme == home.scheme && url.port == home.port else { return false }
        if home.host == "www.teajia.com" {
            return url.host == "www.teajia.com" || url.host == "teajia.com"
        }
        return url.host == home.host
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if action.targetFrame?.isMainFrame == false { return .allow }
        if GoogleSignIn.isStart(url) {
            googleSignIn.start(from: url)
            return .cancel
        }
        if isTeajiaPage(url) { return .allow }
        if action.navigationType == .linkActivated,
           ["https", "http", "mailto", "tel", "whatsapp"].contains(url.scheme ?? "") {
            await UIApplication.shared.open(url)
        }
        return .cancel
    }

    func webView(
        _ view: WKWebView,
        createWebViewWith configuration: WKWebViewConfiguration,
        for action: WKNavigationAction,
        windowFeatures: WKWindowFeatures
    ) -> WKWebView? {
        if let url = action.request.url, isTeajiaPage(url) {
            view.load(action.request)
        }
        return nil
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        failed = false
        refresher.endRefreshing()
    }

    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        showFailure(error)
    }

    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        showFailure(error)
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        failed = true
    }

    private func showFailure(_ error: Error) {
        refresher.endRefreshing()
        let response = error as NSError
        if response.domain != NSURLErrorDomain || response.code != NSURLErrorCancelled {
            failed = true
        }
    }
}
