import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { execSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { VitePWA } from 'vite-plugin-pwa';
import { bootScript } from './src/theming/boot.ts';
import pkg from './package.json' with { type: 'json' };
import { RELEASES } from './src/releases.ts';

// The release number, the day of the build and the commit it was built from.
const commit = () => {
  try {
    return execSync('git rev-parse --short HEAD', { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
  } catch {
    return '';
  }
};
const day = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Europe/Zurich' });
const version = `${pkg.version} (${[day, commit()].filter(Boolean).join(', ')})`;

export default defineConfig(({ mode, command }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  // Every build's service worker has a name of its own. A browser only looks for changes to the script
  // it registered, so it stays on its version until the page registers a newer one (src/ui/update.ts).
  const build = command === 'build' ? Date.now().toString(36) : 'dev';
  const worker = `sw-${build}.js`;
  let out = 'dist';
  // Where the app is served, so that a page there can ask whether it is installed. The local one only for a local build.
  const sites = [
    env.VITE_CUSTOM_DOMAIN && `https://${env.VITE_CUSTOM_DOMAIN}`,
    env.VITE_FIREBASE_PROJECT_ID && `https://${env.VITE_FIREBASE_PROJECT_ID}.web.app`,
    env.VITE_USE_EMULATORS === 'true' && 'http://localhost:4173',
  ].filter(Boolean);

  return {
    define: { __APP_VERSION__: JSON.stringify(version), __BUILD__: JSON.stringify(build) },
    plugins: [
      react(),
      // Before the app has loaded, the page already has the colours of the theme this device uses.
      { name: 'theme-boot', transformIndexHtml: (html) => html.replace(/<!-- theme:.*?-->/, () => `<script>${bootScript()}</script>`) },
      VitePWA({
        filename: worker,
        registerType: 'prompt',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          id: '/',
          name: 'Trip Journal',
          short_name: 'Trips',
          lang: 'en',
          categories: ['travel'],
          description: 'A private journal for planning a group holiday.',
          related_applications: sites.map((site) => ({ platform: 'webapp', url: `${site}/manifest.webmanifest` })),
          // Installed on Android, theme_color paints the system's bottom bar on every screen: the page cannot change it.
          // The status bar follows the page's own theme-color tag, and background_color matches the splash.
          display: 'standalone',
          start_url: '/',
          background_color: '#fbe9e1',
          theme_color: '#232a5c',
          icons: [
            { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
            { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
            { src: 'icon-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
          ],
        },
        workbox: {
          importScripts: ['handover.js'],
          globPatterns: ['**/*.{js,css,html,svg,png,woff2}'],
          navigateFallbackDenylist: [/^\/__/],
          // Photos are fetched with CORS: an opaque copy would be counted as megabytes each against the storage quota.
          // A theme's own typefaces are kept once a device uses that theme; everyone else is spared the download.
          globIgnores: ['**/{dotgothic16,jersey,open-sans}*'],
          runtimeCaching: [
            {
              urlPattern: ({ request, sameOrigin }) => sameOrigin && request.destination === 'font',
              handler: 'CacheFirst',
              options: { cacheName: 'theme-fonts', expiration: { maxEntries: 30 }, cacheableResponse: { statuses: [200] } },
            },
            {
              urlPattern: ({ url }) => url.hostname === 'upload.wikimedia.org' || url.hostname === 'thumb.wikimedia.org',
              handler: 'CacheFirst',
              options: {
                cacheName: 'photos',
                fetchOptions: { mode: 'cors', credentials: 'omit' },
                expiration: { maxEntries: 600, maxAgeSeconds: 60 * 60 * 24 * 90, purgeOnQuotaError: true },
                cacheableResponse: { statuses: [200] },
              },
            },
            {
              urlPattern: ({ request }) => request.destination === 'image',
              handler: 'StaleWhileRevalidate',
              options: { cacheName: 'other-images', expiration: { maxEntries: 30, purgeOnQuotaError: true } },
            },
          ],
        },
      }),
      {
        name: 'version-file',
        apply: 'build',
        configResolved: (config) => void (out = config.build.outDir),
        // What a running copy compares itself with. Not precached: it is only worth reading from the site.
        generateBundle() {
          this.emitFile({ type: 'asset', fileName: 'version.json', source: JSON.stringify({ version: pkg.version, build, worker, releases: RELEASES }) });
        },
        // Copies from before each build had its own name still look for this one.
        closeBundle: { order: 'post', sequential: true, handler: () => copyFileSync(`${out}/${worker}`, `${out}/sw.js`) },
      },
    ],
    server: { port: 5173 },
  };
});
