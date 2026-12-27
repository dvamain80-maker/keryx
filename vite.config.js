import { defineConfig } from 'vite';
import fs from 'fs';
import path from 'path';
import { resolve } from 'path';

function serveBundledBibles() {
  const biblesDir = resolve(__dirname, 'src-tauri/resources/bibles');

  const middleware = (req, res, next) => {
    const rawUrl = (req.url || '').split('?')[0];
    if (!rawUrl.startsWith('/bibles/')) return next();

    const rel = decodeURIComponent(rawUrl.slice('/bibles/'.length));
    if (!rel || rel.includes('..') || rel.includes('/') || rel.includes('\\') || !/\.json$/i.test(rel)) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    const filePath = path.join(biblesDir, rel);
    if (!filePath.startsWith(biblesDir) || !fs.existsSync(filePath)) {
      res.statusCode = 404;
      res.end('Not found');
      return;
    }

    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    fs.createReadStream(filePath).pipe(res);
  };

  return {
    name: 'serve-bundled-bibles',
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    }
  };
}

export default defineConfig({
  base: './',
  plugins: [serveBundledBibles()],
  server: {
    port: 5174,
    strictPort: false
  },
  preview: {
    port: 4174,
    strictPort: false
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        projector: resolve(__dirname, 'projector.html'),
        identify: resolve(__dirname, 'identify.html')
      }
    }
  }
});
