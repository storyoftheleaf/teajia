import UIKit
import WebKit

/// The last good copy of a page, kept so the app never opens to nothing.
///
/// The home page is kept on the phone, because that is where the app opens.
/// Any other page can hold a customer's details, so it is kept in memory only
/// and is gone once the app closes.
@MainActor
final class SavedPages {
    struct Saved {
        let copy: Data
        /// How the page looked, drawn at once while the copy itself opens.
        let still: UIImage?
    }

    private var lastPage: (address: String, saved: Saved)?
    private let file = URL.applicationSupportDirectory.appending(path: "SavedHome.webarchive")
    private let stillFile = URL.applicationSupportDirectory.appending(path: "SavedHome.jpg")

    func saved(_ url: URL) -> Saved? {
        if let lastPage, lastPage.address == Self.address(url) { return lastPage.saved }
        return Self.isHome(url) ? home : nil
    }

    var home: Saved? {
        guard let copy = try? Data(contentsOf: file) else { return nil }
        return Saved(copy: copy, still: UIImage(contentsOfFile: stillFile.path))
    }

    /// `still` is nil when the page was not at its top, where a copy opens.
    func keep(_ copy: Data, still: UIImage?, of url: URL) {
        lastPage = (Self.address(url), Saved(copy: copy, still: still))
        guard Self.isHome(url), let still else { return }
        do {
            try FileManager.default.createDirectory(at: .applicationSupportDirectory, withIntermediateDirectories: true)
            try write(copy, to: file)
            if let picture = still.jpegData(compressionQuality: 0.85) { try write(picture, to: stillFile) }
        } catch {
            NSLog("Teajia could not keep its home page: %@", error.localizedDescription)
        }
    }

    /// Stays on this phone, out of its backups.
    private func write(_ data: Data, to place: URL) throws {
        try data.write(to: place, options: [.atomic, .completeFileProtectionUntilFirstUserAuthentication])
        var place = place
        var values = URLResourceValues()
        values.isExcludedFromBackup = true
        try place.setResourceValues(values)
    }

    static func isHome(_ url: URL) -> Bool { url.path.isEmpty || url.path == "/" }

    /// Same page, whatever the fragment.
    static func address(_ url: URL) -> String {
        (url.host ?? "") + (isHome(url) ? "/" : url.path) + "?" + (url.query ?? "")
    }
}

/// Shows a saved copy over the live page. It is a still of the page: it
/// scrolls, and its scripts are off, so it can never act on old information.
@MainActor
final class SavedPageView: NSObject, ObservableObject, WKNavigationDelegate, UIGestureRecognizerDelegate {
    let webView: WKWebView
    /// A link on the copy, for the live page to open.
    var openLink: (URL) -> Void = { _ in }
    /// A tap, which the copy itself cannot answer.
    var tapped: () -> Void = {}
    private(set) var page: URL?
    private var saved: SavedPages.Saved?
    /// Over the copy until the copy has drawn itself.
    @Published private(set) var still: UIImage?

    init(background: UIColor, script: WKUserScript) {
        let configuration = WKWebViewConfiguration()
        configuration.websiteDataStore = .nonPersistent()
        configuration.defaultWebpagePreferences.allowsContentJavaScript = false
        configuration.userContentController.addUserScript(script)
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.isOpaque = false
        webView.backgroundColor = background
        webView.underPageBackgroundColor = background
        webView.scrollView.backgroundColor = background
        webView.scrollView.contentInsetAdjustmentBehavior = .never
        let tap = UITapGestureRecognizer(target: self, action: #selector(tap))
        tap.cancelsTouchesInView = false
        tap.delegate = self
        webView.addGestureRecognizer(tap)
    }

    func show(_ saved: SavedPages.Saved, of url: URL) {
        self.saved = saved
        still = saved.still
        page = url
        webView.load(saved.copy, mimeType: "application/x-webarchive", characterEncodingName: "utf-8", baseURL: url)
    }

    func clear() {
        saved = nil
        still = nil
        page = nil
        webView.loadHTMLString("", baseURL: nil)
    }

    var isMoving: Bool {
        let scroll = webView.scrollView
        return scroll.isTracking || scroll.isDragging || scroll.isDecelerating
    }

    @objc private func tap() { tapped() }

    func gestureRecognizer(_ one: UIGestureRecognizer, shouldRecognizeSimultaneouslyWith other: UIGestureRecognizer) -> Bool {
        true
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard action.navigationType == .linkActivated else {
            return action.navigationType == .other ? .allow : .cancel
        }
        if let url = action.request.url { openLink(url) }
        return .cancel
    }

    func webView(_ view: WKWebView, didFinish navigation: WKNavigation!) {
        // The site's bottom bar slides in as a page opens; let that pass first.
        Task { [weak self] in
            try? await Task.sleep(for: .milliseconds(700))
            self?.still = nil
        }
    }

    func webViewWebContentProcessDidTerminate(_ view: WKWebView) {
        if let saved, let page { show(saved, of: page) }
    }
}
