import legacy from '@vitejs/plugin-legacy';
import react from '@vitejs/plugin-react';
import path from 'path';
import type { Plugin } from 'vite';
import { defineConfig } from 'vite';
import eslint from 'vite-plugin-eslint';

// The backend's dev port; /auth and /api are proxied so dev runs on one origin.
const BACKEND = 'http://localhost:8790';

// The wall display is an iPad on iOS 12–14.
const OLD_SAFARI = ['safari12', 'ios12'];

const BASE = '/google-calendar-display/';

/**
 * The About and Privacy pages are static files (public/about/index.html, ...).
 * GitHub Pages serves a folder's index.html, but the dev server hands
 * /about/ to the app instead; this makes dev behave like the real site.
 */
function staticPages(pages: string[]): Plugin {
  // e.g. /google-calendar-display/privacy or .../privacy/?x=1
  const pattern = new RegExp(`^${BASE}(${pages.join('|')})/?(\\?.*)?$`);
  return {
    name: 'static-pages',
    configureServer(server) {
      server.middlewares.use((req, _res, next) => {
        const match = req.url?.match(pattern);
        if (match) {
          // The query group is missing when there is no query string.
          const search = (match[2] as string | undefined) ?? '';
          req.url = `${BASE}${match[1]}/index.html${search}`;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [
    staticPages(['about', 'privacy']),
    react({
      jsxRuntime: 'automatic',
    }),
    eslint({
      include: ['src/**/*.ts', 'src/**/*.tsx'],
      emitWarning: true,
      emitError: false,
      failOnWarning: false,
      failOnError: false,
    }),
    // iOS 12 runs the modern (ES module) bundle: its syntax is lowered to
    // Safari 12 and missing APIs are polyfilled. Older browsers get the
    // nomodule legacy bundle.
    legacy({
      targets: ['ios >= 10', 'safari >= 10'],
      modernTargets: [
        'ios >= 12',
        'safari >= 12',
        'chrome >= 64',
        'firefox >= 67',
        'edge >= 79',
      ],
      modernPolyfills: true,
    }),
  ],
  build: {
    cssTarget: OLD_SAFARI,
  },
  server: {
    port: 3000,
    proxy: {
      '/auth': BACKEND,
      '/api': BACKEND,
    },
  },
  base: BASE,
  resolve: {
    alias: {
      '@components': path.resolve(import.meta.dirname, './src/components'),
      '@api': path.resolve(import.meta.dirname, './src/api'),
      '@global': path.resolve(import.meta.dirname, './src/global'),
      '@calendar': path.resolve(import.meta.dirname, './src/calendar'),
    },
  },
});
