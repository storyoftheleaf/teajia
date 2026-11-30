import SwiftUI
import WebKit

@main
struct TeajiaPreviewApp: App {
    var body: some Scene {
        WindowGroup {
            PreviewScreen(url: siteURL)
        }
    }

    private var siteURL: URL {
        #if DEBUG
        if let host = Bundle.main.object(forInfoDictionaryKey: "TeajiaPreviewHost") as? String,
           host.hasSuffix(".ts.net"),
           let portText = Bundle.main.object(forInfoDictionaryKey: "TeajiaPreviewPort") as? String,
           let port = Int(portText),
           (1...65_535).contains(port) {
            var preview = URLComponents()
            preview.scheme = "https"
            preview.host = host
            preview.port = port
            preview.path = "/"
            if let url = preview.url { return url }
        }
        #endif
        return URL(string: "https://www.teajia.com/")!
    }
}

private struct PreviewScreen: View {
    @StateObject private var browser: PreviewBrowser

    init(url: URL) {
        _browser = StateObject(wrappedValue: PreviewBrowser(url: url))
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack {
                Button("Back", systemImage: "chevron.backward") {
                    browser.webView.goBack()
                }
                .labelStyle(.iconOnly)
                .disabled(!browser.canGoBack)

                Spacer()
                Text("Teajia").font(.headline)
                Spacer()

                Button("Reload", systemImage: "arrow.clockwise", action: browser.reload)
                    .labelStyle(.iconOnly)
            }
            .buttonStyle(.borderless)
            .controlSize(.large)
            .padding(.horizontal)

            Divider()
            PreviewWebView(webView: browser.webView)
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
                        .background(.background)
                    }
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
    @Published private(set) var canGoBack = false

    init(url: URL) {
        home = url
        let configuration = WKWebViewConfiguration()
        configuration.allowsInlineMediaPlayback = true
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        reload()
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
        canGoBack = view.canGoBack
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
        let response = error as NSError
        if response.domain != NSURLErrorDomain || response.code != NSURLErrorCancelled {
            failed = true
        }
    }
}
