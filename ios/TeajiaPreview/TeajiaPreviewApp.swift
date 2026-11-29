import SwiftUI
import WebKit

@main
struct TeajiaPreviewApp: App {
    var body: some Scene {
        WindowGroup {
            if let url = previewURL {
                PreviewScreen(url: url)
            } else {
                ContentUnavailableView(
                    "Preview address missing",
                    systemImage: "gear",
                    description: Text("Set the preview host and port in the Xcode build settings.")
                )
            }
        }
    }

    private var previewURL: URL? {
        guard let host = Bundle.main.object(forInfoDictionaryKey: "TeajiaPreviewHost") as? String,
              host.hasSuffix(".ts.net"),
              let portText = Bundle.main.object(forInfoDictionaryKey: "TeajiaPreviewPort") as? String,
              let port = Int(portText),
              (1...65_535).contains(port) else { return nil }

        var address = URLComponents()
        address.scheme = "https"
        address.host = host
        address.port = port
        address.path = "/"
        return address.url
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
                Text("Teajia Preview").font(.headline)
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
                            Label("Preview unavailable", systemImage: "wifi.exclamationmark")
                        } description: {
                            Text("Connect to Tailscale and check that the preview is running on your Mac.")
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

    private func isPreview(_ url: URL) -> Bool {
        url.scheme == home.scheme && url.host == home.host && url.port == home.port
    }

    func webView(_ view: WKWebView, decidePolicyFor action: WKNavigationAction) async -> WKNavigationActionPolicy {
        guard let url = action.request.url else { return .cancel }
        if action.targetFrame?.isMainFrame == false { return .allow }
        if isPreview(url) { return .allow }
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
        if let url = action.request.url, isPreview(url) {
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
