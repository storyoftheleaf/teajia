import Network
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

private let siteGold = UIColor(red: 168 / 255, green: 135 / 255, blue: 77 / 255, alpha: 1)
private let siteText = UIColor(red: 232 / 255, green: 223 / 255, blue: 212 / 255, alpha: 1)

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
                switch browser.cover {
                case .none:
                    EmptyView()
                case .savedPage:
                    SavedPageCover(page: browser.savedPage)
                        .transition(.opacity)
                case .firstOpening:
                    // Only before this phone has a saved copy: a first opening
                    // with no connection.
                    Text("teajia")
                        .font(.custom("Georgia", size: 34))
                        .foregroundStyle(Color(siteGold))
                        .frame(maxWidth: .infinity, maxHeight: .infinity)
                        .background(Color(siteBackground).ignoresSafeArea())
                        .transition(.opacity)
                }
            }
            .overlay(alignment: .top) {
                if browser.showsReconnecting {
                    Text("Reconnecting")
                        .font(.footnote)
                        .foregroundStyle(Color(siteText))
                        .padding(.horizontal, 14)
                        .padding(.vertical, 8)
                        .background(Color(siteBackground), in: RoundedRectangle(cornerRadius: 6))
                        .overlay(RoundedRectangle(cornerRadius: 6).stroke(Color(siteGold).opacity(0.5)))
                        .padding(.top, 8)
                        .transition(.opacity)
                        .allowsHitTesting(false)
                }
            }
            .animation(.easeOut(duration: 0.25), value: browser.cover)
            .animation(.easeOut(duration: 0.25), value: browser.showsReconnecting)
    }
}

private struct SavedPageCover: View {
    @ObservedObject var page: SavedPageView

    var body: some View {
        PreviewWebView(webView: page.webView)
            .overlay {
                if let still = page.still {
                    Image(uiImage: still)
                        .resizable()
                        .scaledToFill()
                        .allowsHitTesting(false)
                        .accessibilityHidden(true)
                }
            }
            .ignoresSafeArea()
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

    /// What lies over the live page until it has something to show.
    enum Cover { case none, savedPage, firstOpening }
    @Published private(set) var cover = Cover.none {
        didSet {
            #if DEBUG
            NSLog("TeajiaCover %@", String(describing: cover))
            #endif
        }
    }
    @Published private(set) var showsReconnecting = false

    let savedPage = SavedPageView(background: siteBackground, script: noToolbarLift)
    private let savedPages = SavedPages()
    private let connection = NWPathMonitor()
    private var hadConnection = true

    /// The page being opened, tried again until it arrives.
    private var wanted: URL
    /// True while the live page is up and usable.
    private var isLive = false
    private var hasBeenLive = false
    /// False until the page asked for has replaced the one before it.
    private var hasArrived = false
    private var failures = 0
    private var brokenPages = 0
    private var lastProgress = Date()
    private var textArrived: Date?
    private var watch: Task<Void, Never>?
    private var retry: Task<Void, Never>?
    private var hideReconnecting: Task<Void, Never>?
    private var progress: NSKeyValueObservation?
    private var address: NSKeyValueObservation?

    private let refresher = UIRefreshControl()
    private var pageEndHold: NSKeyValueObservation?
    private lazy var googleSignIn = GoogleSignIn(webView: webView)

    init(url: URL) {
        home = url
        wanted = url
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        configuration.userContentController.add(PushMessageHandler(), name: PushCenter.messageName)
        configuration.userContentController.addUserScript(Self.noToolbarLift)
        #if DEBUG
        TestConnection.apply(to: configuration.websiteDataStore)
        #endif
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
        refresher.tintColor = siteGold
        refresher.addTarget(self, action: #selector(pulledToRefresh), for: .valueChanged)
        webView.scrollView.refreshControl = refresher
        pageEndHold = webView.scrollView.observe(\.contentOffset) { scrollView, _ in
            MainActor.assumeIsolated { Self.holdAtPageEnd(scrollView) }
        }
        progress = webView.observe(\.estimatedProgress) { [weak self] _, _ in
            MainActor.assumeIsolated { self?.lastProgress = Date() }
        }
        // The site moves between its pages without a new load, so the page to
        // come back to is read from the address, not from the last load.
        address = webView.observe(\.url) { [weak self] view, _ in
            MainActor.assumeIsolated {
                guard let self, self.isLive, let url = view.url, self.isTeajiaPage(url) else { return }
                self.wanted = url
            }
        }
        savedPage.openLink = { [weak self] in self?.openFromSavedPage($0) }
        savedPage.tapped = { [weak self] in self?.sayReconnecting() }
        watchConnection()
        wanted = PushCenter.shared.attach(webView) ?? home
        coverPage()
        load()
    }

    // MARK: Opening a page, and trying again until it opens

    private func load(ignoringCache: Bool = false) {
        retry?.cancel()
        retry = nil
        isLive = false
        hasArrived = false
        webView.load(URLRequest(
            url: wanted,
            cachePolicy: ignoringCache ? .reloadIgnoringLocalCacheData : .useProtocolCachePolicy,
            timeoutInterval: Self.silence
        ))
        watchUntilLive()
    }

    /// A weak connection is left to finish as long as anything still arrives.
    /// Only this many seconds of nothing at all start the page again.
    private static let silence: TimeInterval = 15

    private func tryAgain(ignoringCache: Bool = false) {
        guard retry == nil else { return }
        let waits: [Double] = [1, 2, 4, 8, 15]
        let wait = waits[min(failures, waits.count - 1)]
        failures += 1
        watch?.cancel()
        retry = Task { [weak self] in
            try? await Task.sleep(for: .seconds(wait))
            guard !Task.isCancelled else { return }
            self?.load(ignoringCache: ignoringCache)
        }
    }

    /// The signal is back, or the app is: try now rather than at the next turn.
    private func tryNow() {
        lastProgress = Date()
        guard retry != nil else { return }
        failures = 0
        load()
    }

    private func watchConnection() {
        connection.pathUpdateHandler = { [weak self] path in
            MainActor.assumeIsolated {
                guard let self else { return }
                let connected = path.status == .satisfied
                if connected && !self.hadConnection { self.tryNow() }
                self.hadConnection = connected
            }
        }
        connection.start(queue: .main)
        let center = NotificationCenter.default
        center.addObserver(self, selector: #selector(cameBack), name: UIApplication.willEnterForegroundNotification, object: nil)
        center.addObserver(self, selector: #selector(leaving), name: UIApplication.willResignActiveNotification, object: nil)
    }

    @objc private func cameBack() { tryNow() }
    @objc private func leaving() { keepCopy() }

    /// Looks at the page itself: a finished download is no proof that the site
    /// started, and the site is often usable well before the last file lands.
    private func watchUntilLive() {
        watch?.cancel()
        lastProgress = Date()
        textArrived = nil
        watch = Task { [weak self] in
            while !Task.isCancelled {
                try? await Task.sleep(for: .milliseconds(250))
                guard !Task.isCancelled, let self else { return }
                self.webView.evaluateJavaScript(Self.pageState) { [weak self] state, _ in
                    MainActor.assumeIsolated { self?.saw(state as? String) }
                }
                let quiet = Date().timeIntervalSince(self.lastProgress)
                if quiet > (self.webView.isLoading ? Self.silence : 12) {
                    self.tryAgain()
                    return
                }
            }
        }
    }

    private static let pageState = """
    (() => {
      if (!location.host.endsWith('teajia.com')) return 'loading';
      const root = document.getElementById('root');
      if (!root) return document.readyState === 'complete' ? 'ready' : 'loading';
      if (root.querySelector('[data-testid="page-load-error"]')) return 'broken';
      // The site's own "Loading Teajia" stands here until its scripts start. Its
      // button means a file was lost; until the page is complete, others may still come.
      const starting = document.getElementById('app-loading');
      if (starting) {
        return document.readyState === 'complete' && starting.querySelector('button') ? 'broken' : 'loading';
      }
      const main = document.getElementById('main-content') || root;
      if (!main.innerText.trim() || main.querySelector('[data-page-outline]')) return 'loading';
      const waiting = [...document.images].some(image => {
        const box = image.getBoundingClientRect();
        return !image.complete && box.width > 0 && box.top < innerHeight && box.bottom > 0;
      });
      return waiting ? 'pictures' : 'ready';
    })()
    """

    private func saw(_ state: String?) {
        guard !isLive, hasArrived, retry == nil else { return }
        switch state {
        case "broken":
            // WebKit remembers a file that failed and hands the failure back to
            // the next try, so that memory is cleared first. Files already on
            // the phone stay, unless the page keeps coming up broken.
            brokenPages += 1
            let ignoringCache = brokenPages > 2
            webView.configuration.websiteDataStore.removeData(
                ofTypes: [WKWebsiteDataTypeMemoryCache], modifiedSince: .distantPast
            ) {}
            tryAgain(ignoringCache: ignoringCache)
        case "pictures":
            let arrived = textArrived ?? Date()
            textArrived = arrived
            if Date().timeIntervalSince(arrived) > 6 { becameLive() }
        case "ready":
            becameLive()
        default:
            break
        }
    }

    private func becameLive() {
        // Never swap the page under a moving finger; the next look will do it.
        if cover == .savedPage && savedPage.isMoving { return }
        watch?.cancel()
        isLive = true
        hasBeenLive = true
        if let url = webView.url, isTeajiaPage(url) { wanted = url }
        failures = 0
        brokenPages = 0
        showsReconnecting = false
        if cover == .savedPage, let page = savedPage.page, let url = webView.url,
           SavedPages.address(page) == SavedPages.address(url) {
            let from = savedPage.webView.scrollView, to = webView.scrollView
            let end = max(0, to.contentSize.height - to.bounds.height)
            to.contentOffset.y = min(max(0, from.contentOffset.y), end)
        }
        cover = .none
        Task { [weak self] in
            // After the fade, and once the pictures have settled.
            try? await Task.sleep(for: .seconds(3))
            guard let self, self.isLive else { return }
            self.savedPage.clear()
            self.keepCopy()
        }
    }

    // MARK: The saved copy

    private func coverPage() {
        if let saved = savedPages.saved(wanted) {
            savedPage.show(saved, of: wanted)
            cover = .savedPage
        } else if !hasBeenLive, let saved = savedPages.home {
            savedPage.show(saved, of: home)
            cover = .savedPage
        } else {
            cover = .firstOpening
        }
    }

    private func keepCopy() {
        guard isLive, let url = webView.url, isTeajiaPage(url) else { return }
        let isAtTop = webView.scrollView.contentOffset.y <= 0
        webView.takeSnapshot(with: nil) { [weak self] picture, _ in
            self?.webView.createWebArchiveData { result in
                guard let self, self.isLive, self.webView.url == url, case .success(let copy) = result else { return }
                self.savedPages.keep(copy, still: isAtTop ? picture : nil, of: url)
            }
        }
    }

    private func openFromSavedPage(_ url: URL) {
        guard isTeajiaPage(url), !GoogleSignIn.isStart(url) else {
            if !isTeajiaPage(url) { UIApplication.shared.open(url) }
            return
        }
        wanted = url
        failures = 0
        load()
    }

    private func sayReconnecting() {
        showsReconnecting = true
        hideReconnecting?.cancel()
        hideReconnecting = Task { [weak self] in
            try? await Task.sleep(for: .seconds(2.5))
            guard !Task.isCancelled else { return }
            self?.showsReconnecting = false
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
        wanted = webView.url ?? home
        webView.reload()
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
        if isTeajiaPage(url) {
            wanted = url
            return .allow
        }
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

    /// A server error is a page that did not arrive, not one to show.
    func webView(_ view: WKWebView, decidePolicyFor response: WKNavigationResponse) async -> WKNavigationResponsePolicy {
        if response.isForMainFrame, let answer = response.response as? HTTPURLResponse, answer.statusCode >= 500 {
            didNotArrive()
            return .cancel
        }
        return .allow
    }

    func webView(_ view: WKWebView, didCommit navigation: WKNavigation!) {
        hasArrived = true
        // A new page has replaced the one on screen: a reload, or a link that
        // leaves the page. Give it a moment, then cover it if it is slow.
        guard isLive else { return }
        isLive = false
        watchUntilLive()
        Task { [weak self] in
            try? await Task.sleep(for: .seconds(1.5))
            guard let self, !self.isLive, self.cover == .none else { return }
            self.coverPage()
        }
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        refresher.endRefreshing()
    }

    func webView(_ view: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        loadFailed(error)
    }

    func webView(_ view: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        loadFailed(error)
    }

    /// iPhone clears pages from memory while the app is away. That says nothing
    /// about the connection, so the page simply opens again.
    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        isLive = false
        coverPage()
        load()
    }

    private func loadFailed(_ error: Error) {
        refresher.endRefreshing()
        let problem = error as NSError
        // Anything else is the app's own doing, such as a newer page replacing this one.
        guard problem.domain == NSURLErrorDomain, problem.code != NSURLErrorCancelled else { return }
        didNotArrive()
    }

    private func didNotArrive() {
        refresher.endRefreshing()
        if isLive {
            // The page on screen is still good. Leave it, and say so once.
            sayReconnecting()
            return
        }
        if cover == .none { coverPage() }
        tryAgain()
    }
}

#if DEBUG
/// Debug builds only: `-TeajiaTestProxy 9911` sends the website through a local
/// proxy on the Mac, which can slow, stall or drop the connection.
enum TestConnection {
    static func apply(to store: WKWebsiteDataStore) {
        let port = UserDefaults.standard.integer(forKey: "TeajiaTestProxy")
        guard let port = NWEndpoint.Port(rawValue: UInt16(clamping: port)), port.rawValue > 0 else { return }
        store.proxyConfigurations = [
            ProxyConfiguration(httpCONNECTProxy: .hostPort(host: "127.0.0.1", port: port))
        ]
    }
}
#endif
