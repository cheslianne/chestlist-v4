import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { svelte } from '@sveltejs/vite-plugin-svelte';
import { defineConfig, loadEnv } from 'vite';

const appDir = import.meta.dirname;
const repoRoot = path.resolve(appDir, '../..');

/** Privacy and Terms keep one source, in apps/web/public, until that app is removed (ADR-090). */
function legalPages() {
  const read = (page) => readFile(path.resolve(repoRoot, 'apps/web/public', `${page}.html`));
  return {
    name: 'chestlist-legal-pages',
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        const page = /^\/(privacy|terms)(?:\.html)?\/?(?:\?|$)/.exec(req.url ?? '')?.[1];
        if (!page) return next();
        try {
          const html = await read(page);
          res.setHeader('Content-Type', 'text/html; charset=utf-8');
          res.end(html);
        } catch (error) {
          next(error);
        }
      });
    },
    async generateBundle() {
      for (const page of ['privacy', 'terms']) {
        this.emitFile({ type: 'asset', fileName: `${page}.html`, source: await read(page) });
      }
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, repoRoot, '');
  return {
    root: appDir,
    envDir: repoRoot,
    plugins: [svelte({ configFile: false }), legalPages()],
    build: { outDir: path.resolve(appDir, 'dist'), emptyOutDir: true },
    server: {
      port: 5174,
      fs: { allow: [repoRoot] },
      proxy: { '/api': env.API_PROXY_TARGET || `http://localhost:${env.PORT || 3000}` },
    },
    test: { include: ['tests/**/*.test.js'] },
  };
});
