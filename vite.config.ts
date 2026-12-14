import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    plugins: [
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'autoUpdate',
        includeAssets: ['icon.svg', 'apple-touch-icon.png'],
        manifest: {
          name: 'NovaSwarm — Autonóm AI Ágens Raj',
          short_name: 'NovaSwarm',
          description: 'Autonóm, önfejlesztő AI ágens csapat és Linux rendszerműveleti központ.',
          theme_color: '#0f172a',
          background_color: '#f8fafc',
          display: 'standalone',
          start_url: '/',
          scope: '/',
          icons: [
            {
              src: 'pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
            },
            {
              src: 'pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
            },
            {
              src: 'pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 6 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,ico,png,svg,woff2}'],
          // A nyelvi chunkok nem precache-elődnek: igény szerint töltődnek.
          globIgnores: ['**/locale-*.js'],
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [/^\/api\//, /^\/v1\//, /^\/hooks\//, /^\/ws\//],
          runtimeCaching: [
            {
              urlPattern: ({ url }) => /\/assets\/locale-[^/]+\.js$/.test(url.pathname),
              handler: 'CacheFirst',
              options: {
                cacheName: 'novaswarm-locale-cache',
                expiration: { maxEntries: 16 },
              },
            },
            {
              urlPattern: ({ url }) => url.pathname.startsWith('/api/state'),
              handler: 'NetworkFirst',
              options: {
                cacheName: 'novaswarm-state-cache',
                networkTimeoutSeconds: 3,
              },
            },
          ],
        },
        devOptions: {
          enabled: true,
        },
      }),
      // Copies src/assets into dist/ so root-relative URLs like
      // "/src/assets/images/..." (e.g. generate_image output) still resolve
      // in production builds. Do not remove.
      {
        name: 'copy-unbundled-src-assets',
        apply: 'build',
        closeBundle(error?: Error): void {
          if (error) {
            return;
          }
          const distDir = path.resolve(import.meta.dirname, 'dist');
          const srcAssets = path.resolve(import.meta.dirname, 'src/assets');
          const distAssets = path.resolve(distDir, 'src/assets');
          if (fs.existsSync(distDir) && fs.existsSync(srcAssets)) {
            fs.cpSync(srcAssets, distAssets, { recursive: true, force: true });
          }
        },
      },
    ],
    resolve: {
      alias: {
        '@': path.resolve(import.meta.dirname, '.'),
      },
    },
    build: {
      rolldownOptions: {
        output: {
          codeSplitting: {
            groups: [
              {
                name: 'vendor-react',
                test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
                priority: 40,
              },
              {
                name: 'vendor-xterm',
                test: /node_modules[\\/]@xterm[\\/]/,
                priority: 30,
              },
              {
                name: 'vendor-lucide',
                test: /node_modules[\\/]lucide-react[\\/]/,
                priority: 25,
              },
              {
                name: 'feature-manifest',
                test: /src[\\/]featureManifest\.ts$/,
                priority: 20,
              },
              // Nyelvek külön, lusta chunkokban: csak a választott nyelv töltődik.
              ...['en', 'de', 'es', 'fr', 'it', 'pt', 'ru', 'zh', 'ja', 'ar'].map((code) => ({
                name: `locale-${code}`,
                test: new RegExp(`src[\\\\/]locales[\\\\/]${code}\\.ts$`),
                priority: 20,
              })),
              {
                name: 'locale-phrase-keys',
                test: /src[\\/]locales[\\/]phraseKeys\.ts$/,
                priority: 20,
              },
            ],
          },
        },
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts: true as const,
      // HMR is disabled in AI Studio via DISABLE_HMR env var (or K_SERVICE / CLOUD_RUN_TIMEOUT_SECONDS on Cloud Run).
      // Do not modify—file watching is disabled to prevent flickering during agent edits.
      hmr:
        process.env.DISABLE_HMR !== 'true' &&
        !process.env.K_SERVICE &&
        !process.env.CLOUD_RUN_TIMEOUT_SECONDS,
      ws:
        process.env.DISABLE_HMR === 'true' ||
        Boolean(process.env.K_SERVICE) ||
        Boolean(process.env.CLOUD_RUN_TIMEOUT_SECONDS)
          ? false
          : undefined,
      // Disable file watching when HMR is disabled to save CPU during agent edits.
      watch:
        process.env.DISABLE_HMR === 'true' ||
        Boolean(process.env.K_SERVICE) ||
        Boolean(process.env.CLOUD_RUN_TIMEOUT_SECONDS)
          ? null
          : {},
    },
  };
});
