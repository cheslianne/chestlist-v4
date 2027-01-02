import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, loadEnv } from 'vite';

const appDir = import.meta.dirname;
const repoRoot = path.resolve(appDir, '../..');

/** These files keep one source, in apps/web/public, until that app is removed (ADR-090). */
const SHARED_TYPES = {
  'privacy.html': 'text/html; charset=utf-8',
  'terms.html': 'text/html; charset=utf-8',
  'offline.html': 'text/html; charset=utf-8',
  'manifest.webmanifest': 'application/manifest+json',
  'sw.js': 'text/javascript; charset=utf-8',
  'icons/apple-touch-icon.png': 'image/png',
  'icons/icon-192.png': 'image/png',
  'icons/icon-512.png': 'image/png',
  'icons/icon-maskable-512.png': 'image/png',
  'icons/shortcut-96.png': 'image/png',
};

function sharedFiles() {
  const read = (file) => readFile(path.resolve(repoRoot, 'apps/web/public', file));
  return {
    name: 'chestlist-shared-files',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const asked = (req.url ?? '').split('?')[0].replace(/^\/|\/$/g, '');
        const file = /^(privacy|terms)$/.test(asked) ? `${asked}.html` : asked;
        if (!Object.hasOwn(SHARED_TYPES, file)) return next();
        try {
          const body = await read(file);
          res.setHeader('Content-Type', SHARED_TYPES[file]);
          res.end(body);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      for (const fileName of Object.keys(SHARED_TYPES)) {
        this.emitFile({ type: 'asset', fileName, source: await read(fileName) });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, '');
  return {
    root: appDir,
    envDir: repoRoot,
    plugins: [svelte({ configFile: false }), sharedFiles()],
    build: { outDir: path.resolve(appDir, 'dist'), emptyOutDir: true },
    server: {
      port: 5174,
      fs: { allow: [repoRoot] },
      proxy: { '/api': env.API_PROXY_TARGET || `http://localhost:${env.PORT || 3000}` },
    },
    test: { include: ['tests/**/*.test.js'] },
  };
});
