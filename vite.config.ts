/// <reference types="vitest" />
import path from 'path';
import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';
import fs from 'fs';
import { teaReferencePreviewPlugin } from './scripts/tea-reference-website-preview/vite-plugin.mjs';
import { pdfjsAssetsPlugin } from './scripts/pdfjs-assets-plugin.mjs';
import { readDeliveryPlugin } from './scripts/read-delivery-plugin.mjs';
import { routeFilesPlugin } from './scripts/route-files-plugin.mjs';
import { searchOpenPlugin } from './scripts/search-open-plugin.mjs';

const TEA_REFERENCE_PREVIEW_ONLY_MODULES = [
  '/src/pages/wisdom/PreviewWisdomHomePage.tsx',
  '/src/pages/wisdom/PreviewOriginIndexSection.tsx',
  '/src/admin/views/TeaReferenceReviewView.tsx',
] as const;

export function teaReferenceProductionLeakGuard({
  command,
  mode,
}: {
  command: 'build' | 'serve';
  mode: string;
}): Plugin | null {
  if (command !== 'build' || mode === 'tea-reference-preview') return null;
  return {
    name: 'tea-reference-production-leak-guard',
    generateBundle(_options, bundle) {
      const leaked = Object.values(bundle)
        .filter(output => output.type === 'chunk')
        .flatMap(chunk => Object.keys(chunk.modules))
        .map(id => id.replaceAll('\\', '/').split('?')[0])
        .filter(id => TEA_REFERENCE_PREVIEW_ONLY_MODULES.some(suffix => id.endsWith(suffix)));
      if (leaked.length > 0) {
        this.error(`Tea Reference preview modules leaked into the normal production build: ${[...new Set(leaked)].join(', ')}`);
      }
    },
  };
}

const YOUR_TABLE_ICONS = /@phosphor-icons\/react\/dist\/(?:csr|defs)\/(?:Bell|BoxArrowUp|CaretLeft|CaretRight|ChatCircleDots|Coins|EnvelopeSimple|HandCoins|Invoice|Microphone|Question|TrayArrowDown|UserPlus|WhatsappLogo)\.es\.js/;

export default defineConfig(({ command, mode }) => {
  const releaseRevision = process.env.CF_PAGES_COMMIT_SHA || process.env.GITHUB_SHA || '';
  // The Pages Git build and the independent CI build must produce byte-identical
  // public artifacts for the same immutable source revision. Twelve hex digits
  // give a 48-bit release marker; BigInt avoids Number precision loss before
  // base36 conversion. The client compares this marker for equality only.
  const BUILD_ID = /^[a-f0-9]{40}$/i.test(releaseRevision)
    ? BigInt(`0x${releaseRevision.slice(0, 12)}`).toString(36)
    : Date.now().toString(36);
  // Every dev server forwards /api to the real API, and the browser calls its
  // own origin. The worker's CORS list names only port 7777, so a preview on
  // any other port that called the API directly had every request refused and
  // showed the connection notice on every page. Same-origin works on any port.
  // TEAJIA_API_PROXY wins; otherwise VITE_API_URL (from .env.local) is the target.
  const env = loadEnv(mode, process.cwd(), '');
  const apiProxyTarget = command === 'serve' && mode !== 'test'
    ? (process.env.TEAJIA_API_PROXY || env.TEAJIA_API_PROXY || env.VITE_API_URL || '').replace(/\/+$/, '')
    : '';
  return {
    base: '/',
    // Wisdom data loads after a tea page draws; unit tests start with it here.
    // The worker suite shares one built database per run (worker/tests/helpers/databaseTemplate.ts).
    test: {
      setupFiles: ['./tests/helpers/wisdomDataReady.ts'],
      globalSetup: ['./tests/helpers/databaseTemplateRun.ts'],
    },
    define: {
      __API_SAME_ORIGIN__: JSON.stringify(Boolean(apiProxyTarget)),
    },
    server: {
      port: 7777,
      strictPort: true,
      host: 'localhost',
      cors: true,
      // Opt-in same-origin API proxy. The worker's CORS allowlist is pinned to
      // port 7777, so a second sandbox site on any other port cannot reach it
      // directly. Set TEAJIA_API_PROXY=http://localhost:8787 to route /api
      // through this server instead, which sidesteps CORS entirely.
      // A target that is this server itself (dev:test points VITE_API_URL at
      // its own port) would forward forever; the marker header stops the
      // second hop and lets the request fall through as it always did.
      proxy: apiProxyTarget
        ? {
            '/api': {
              target: apiProxyTarget,
              changeOrigin: true,
              headers: { 'x-teajia-dev-proxy': '1' },
              bypass: req => (req.headers['x-teajia-dev-proxy'] ? req.url : undefined),
            },
          }
        : undefined,
      watch: {
        usePolling: true,
        interval: 500,
      },
    },
    preview: {
      port: 4173,
      host: 'localhost',
    },
    plugins: [
      teaReferenceProductionLeakGuard({ command, mode }),
      readDeliveryPlugin(),
      react(),
      pdfjsAssetsPlugin(),
      routeFilesPlugin(),
      searchOpenPlugin(),
      teaReferencePreviewPlugin({
        command,
        mode,
        handoffPath: process.env.TEA_REFERENCE_HANDOFF_PATH || '',
      }),
      VitePWA({
        // Reliability boundary: never let an old service worker replay a stale
        // application shell. A stale shell can reference an AdminApp chunk from
        // a superseded deployment and enter a rapid preload/reload loop before
        // the fixed client code gets a chance to run. The generated sw.js now
        // replaces existing registrations, clears their caches, and unregisters
        // itself. Static assets remain edge-cached by Cloudflare/browser headers.
        selfDestroying: true,
        // Do not register the cleanup worker in browsers that never had one.
        // Existing registrations still poll /sw.js and receive the self-
        // destroying replacement; new visitors remain service-worker-free.
        injectRegister: null,
        registerType: 'autoUpdate',
        workbox: {
          // Precache ONLY the tiny shell (entry page, icon, fonts) — NOT the
          // multi-MB JS/CSS chunks. A small precache finishes installing even on
          // a firewalled/jumpy connection, so the service worker actually updates
          // to each new build instead of leaving a browser pinned on an old one
          // (which was surfacing as "Failed to fetch dynamically imported module
          // .../AdminApp-*.js"). The hashed /assets/* files are cached on demand
          // by the runtime rules below (fonts included).
          globPatterns: ['**/*.html'],
          // Drop superseded precaches when a new service worker activates.
          cleanupOutdatedCaches: true,
          // Never serve the SPA shell for API paths — they must always hit the
          // network (and the edge proxy / Worker), including the Google OAuth
          // top-level navigation to /api/auth/google.
          navigateFallbackDenylist: [/^\/api\//, /^\/media\//, /^\/mcp/, /^\/oauth/, /^\/\.well-known/, /^\/version\.json/],
          runtimeCaching: [
            {
              // Private setup data and revocable public photos always require the current grant.
              urlPattern: ({ url }) => /^\/api\/(?:tasting-journal(?:\/|$)|public\/(?:sit-links\/people|proposals)\/|casual-sits\/|people\/[^/]+\/casual-sits$|after-sit(?:\/|$)|me\/(?:people|kept-setups|personal-kept-setups|private-sits)(?:\/|$)|rsvp\/[^/]+\/(?:kept-setup|guest-book)(?:\/|$)|admin\/events\/[^/]+\/(?:after-sit|recap-photo-review|recap-credits|guest-book)(?:\/|$)|events\/[^/]+\/recap-photo(?:\/|$))/.test(url.pathname),
              method: 'GET',
              handler: 'NetworkOnly',
              options: { fetchOptions: { cache: 'no-store' } },
            },
            {
              // Hashed app scripts + styles. Content-hashed per build, so once a
              // given file is cached it never changes — CacheFirst is safe and
              // fast. A new build ships new filenames (via the freshly-updated
              // index), which simply miss and fetch once. Deliberately NOT
              // precached so the install stays tiny and always completes.
              urlPattern: ({ url }) => url.pathname.startsWith('/assets/') || url.pathname.startsWith('/fonts/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'assets-cache',
                expiration: { maxEntries: 250, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              // Same-origin API reads (the app now calls /api/* on its own
              // origin via the China-reachable Pages proxy). NetworkFirst lets
              // a jumpy/firewalled GET fall back to the last-good response
              // instead of failing outright. POSTs (login etc.) are never
              // cached by Workbox, so auth always goes to the network.
              urlPattern: ({ url }) => url.pathname.startsWith('/api/'),
              method: 'GET',
              handler: 'NetworkFirst',
              options: {
                cacheName: 'api-cache',
                expiration: { maxEntries: 50, maxAgeSeconds: 60 * 60 },
              },
            },
            {
              urlPattern: /^https:\/\/media\.teajia\.co\//,
              handler: 'CacheFirst',
              options: {
                cacheName: 'media-cache',
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
            {
              // Same-origin media proxy (China-reachable path for R2 uploads —
              // see functions/media/[[path]].ts). Objects are immutable, so
              // CacheFirst: once a photo lands it never re-fetches, which also
              // papers over GFW flakiness on revisits.
              urlPattern: ({ url }) => url.pathname.startsWith('/media/'),
              handler: 'CacheFirst',
              options: {
                cacheName: 'media-cache',
                expiration: { maxEntries: 200, maxAgeSeconds: 60 * 60 * 24 * 30 },
              },
            },
          ],
        },
        manifest: false,
      }),
      {
        // The build stamp goes in the page, never in a script: a stamp in the
        // entry script renames every chunk that imports it on every build
        // (src/lib/versionCheck.ts thisBuild()).
        name: 'teajia-build-meta',
        transformIndexHtml() {
          return [{ tag: 'meta', attrs: { name: 'teajia-build', content: BUILD_ID }, injectTo: 'head-prepend' }];
        },
      },
      {
        name: 'copy-cloudflare-files',
        writeBundle() {
          for (const file of ['_redirects', '_headers']) {
            const src = path.resolve(__dirname, file);
            const dest = path.resolve(__dirname, 'dist', file);
            if (fs.existsSync(src)) {
              fs.copyFileSync(src, dest);
            }
          }
          fs.writeFileSync(
            path.resolve(__dirname, 'dist', 'version.json'),
            JSON.stringify({ buildId: BUILD_ID })
          );
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, 'src'),
      },
    },
    build: {
      manifest: true,
      outDir: 'dist',
      // No source maps in dist: 'hidden' still wrote every .js.map into the
      // deployed site, where anyone could read all of src with its comments,
      // and comments quote vendors by name (worker/tests/source-lock.test.ts).
      sourcemap: false,
      minify: 'terser',
      terserOptions: {
        compress: {
          drop_console: true,
          drop_debugger: true,
        },
      },
      target: 'esnext',
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('node_modules/react-dom') || id.includes('node_modules/react/')) {
              return 'vendor';
            }
            if (id.includes('node_modules/react-router')) {
              return 'router';
            }
            // All of TanStack Query in one chunk: with only react-query here,
            // query-core's useQueries half landed in Your table's chunk, which
            // this chunk then imported, and the first page failed to start.
            if (id.includes('node_modules/@tanstack/')) {
              return 'query';
            }
            // Each Phosphor icon carries its six weights (about 1 kB gzipped), and
            // these are drawn on Your Table alone, so no other page pays for them.
            if (YOUR_TABLE_ICONS.test(id)) return 'your-table-icons';
            // Icons and motion are shared by the first page and by pages that
            // load later. Left to Rollup, a single icon could land in its own
            // chunk that imports the entry while the entry imports it, and the
            // page failed with "Cannot access before initialization".
            if (id.includes('node_modules/lucide-react') || id.includes('node_modules/@phosphor-icons')) {
              return 'icons';
            }
            if (id.includes('node_modules/framer-motion') || id.includes('node_modules/motion-dom') || id.includes('node_modules/motion-utils')) {
              return 'motion';
            }
          },
        },
      },
    },
  };
});
