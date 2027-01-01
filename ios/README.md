# Teajia iPhone preview

Use this for day-to-day phone testing of the React site. The preview runs from the checkout you are editing and uses local fixtures. It also runs in Safari as a Home Screen app. The native app, in every build including Debug, opens only the live Teajia website inside WKWebView. The development preview below runs in Safari only; the app never uses it.

## Run the preview

Install the checkout's root and Worker dependencies with `npm ci` and `npm ci --prefix worker`. Connect the Mac and iPhone to the same Tailscale network.

```sh
export TEAJIA_PREVIEW_HOST="$(tailscale status --self --json | jq -r '.Self.DNSName | rtrimstr(".")')"
bash scripts/iphone-preview.sh
```

From a second terminal, expose the local Vite server to your tailnet over HTTPS. Choose an unused HTTPS port if 10005 is already in use.

```sh
tailscale serve --bg --https=10005 http://127.0.0.1:7835
```

Open the resulting URL in Safari on iPhone. Use **Add to Home Screen** and enable **Open as Web App** for a dedicated icon. Sign in with the local fixture username and password, both `sandbox`. Edit this checkout or move the preview to the branch you want to try. Backend and frontend requests share one HTTPS origin. Frontend edits update the open page through Vite, and fixture records survive a restart.

The preview uses private Tailscale Serve. Keep it on Serve, since the development frontend and fixture sign-in are intended for the tailnet. The Mac needs to be awake and connected. To stop serving the URL, use `tailscale serve --https=10005 off`. Stop the local process with Ctrl-C, or boot out its specific LaunchAgent if you ran it through launchd.

## Run the native preview

Open `ios/TeajiaPreview.xcodeproj`, select the `TeajiaPreview` scheme, and run on an iPhone simulator. A physical iPhone requires a development signing team and a profile for the app's bundle ID. The app uses the live website and its real accounts. Website changes reach TestFlight once they are deployed to teajia.com. Changes to the native app still require a new build.

## Opening without a connection

The app never shows an error screen. It opens to a saved copy of the home page while the live page loads underneath, and swaps to the live page once that page has words and pictures on it. If the live page fails, the app tries again after 1, 2, 4, 8 and then every 15 seconds, and at once when the signal or the app comes back. A weak connection is left to finish: only 15 seconds with nothing arriving starts the page again.

- The home copy is kept on the phone, out of its backups. Any other page is kept in memory only, because it can hold a customer's details.
- A saved copy scrolls but its scripts are off. A tap on it shows "Reconnecting" for a moment.
- iPhone clearing the page from memory reopens the same page. It is not a connection problem.
- The app reads three marks from the site to know a page is not ready: `#app-loading`, `[data-page-outline]` and `[data-testid="page-load-error"]`. Keep them when those parts of the site change.

The code is in `TeajiaPreview/SavedPages.swift` and `TeajiaPreview/TeajiaPreviewApp.swift`. To test, run a local CONNECT proxy that can slow, stall or drop traffic, and launch a Debug build with `-TeajiaTestProxy <port>`.

## Push notifications

The website asks for the phone's token once someone is signed in, by posting `{ask: 'token'}` to the `teajiaPush` message handler. The app then asks iPhone for permission and answers with a `teajia-push-token` window event carrying `token` and `environment` (`sandbox` in Debug, `production` in Release). Only teajia.com pages are answered. Tapping a notification opens its top-level `path` on www.teajia.com, or `/account` without one. The code is in `TeajiaPreview/PushNotifications.swift`.

## Google sign-in

"Continue with Google" opens in Apple's sign-in sheet, since Google refuses sign-in inside an app's web view. The app adds `app_challenge` to the site's `/api/auth/google` link, receives `teajia://signed-in?code=...`, and trades the code for a session at `/api/auth/app-exchange`. It needs the server side of that exchange to be live. The code is in `TeajiaPreview/GoogleSignIn.swift`.

## Bottom bar

The site's bottom bar stays still in the app. A finger or a flick cannot take a page past its end, since that bounce moves the bar, while the top still bounces for pull to refresh. The app also holds the site's `--vv-lift` at zero, because that lift is for Safari's toolbar and a pull to refresh sets it off. Both are in `TeajiaPreview/TeajiaPreviewApp.swift`.

## App Store path

Keep the website as the source for catalog and editorial data. A public iPhone app can load those updates from Teajia's existing API and use the same Cloudflare account and inventory data. Bundle the reviewed client and provide an iPhone workflow with real utility, such as capturing a supplier quote with a photo and voice note. Test the capture through to the same record in desktop Library before submission.

Release changes to bundled functionality through signed builds. Development web changes can continue to appear immediately in the private preview and published web changes can reach installed Home Screen apps. Internal TestFlight is a way to distribute a signed beta. Apple's software requirements and minimum functionality apply to a public submission. See [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and [TestFlight](https://developer.apple.com/testflight/).
