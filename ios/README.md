# Teajia iPhone preview

Use this for day-to-day phone testing of the React site. The preview runs from the checkout you are editing and uses local fixtures. It also runs in Safari as a Home Screen app. TestFlight Release builds open the live Teajia website inside WKWebView. A Debug build can open the private development preview.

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

For private Debug builds, create `ios/TeajiaPreview/LocalPreview.xcconfig` with your Tailscale DNS name and HTTPS port:

```
TEAJIA_PREVIEW_HOST = your-mac.your-tailnet.ts.net
TEAJIA_PREVIEW_PORT = 10005
```

Open `ios/TeajiaPreview.xcodeproj`, select the `TeajiaPreview` scheme, and run on an iPhone simulator. A physical iPhone requires a development signing team and a profile for the app's bundle ID. Use the sandbox login in the private preview. TestFlight uses the live website and its real accounts. Website changes reach TestFlight once they are deployed to teajia.com. Changes to the native app still require a new build.

## App Store path

Keep the website as the source for catalog and editorial data. A public iPhone app can load those updates from Teajia's existing API and use the same Cloudflare account and inventory data. Bundle the reviewed client and provide an iPhone workflow with real utility, such as capturing a supplier quote with a photo and voice note. Test the capture through to the same record in desktop Library before submission.

Release changes to bundled functionality through signed builds. Development web changes can continue to appear immediately in the private preview and published web changes can reach installed Home Screen apps. Internal TestFlight is a way to distribute a signed beta. Apple's software requirements and minimum functionality apply to a public submission. See [App Review Guidelines](https://developer.apple.com/app-store/review/guidelines/) and [TestFlight](https://developer.apple.com/testflight/).
