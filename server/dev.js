import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const port = Number(process.env.PORT || 3000);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.otf': 'font/otf',
  '.ttf': 'font/ttf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function resolveSafe(baseDir, relPath) {
  const target = path.resolve(baseDir, `.${relPath}`);
  const rel = path.relative(baseDir, target);
  if (rel.startsWith('..') || path.isAbsolute(rel)) return null;
  return target;
}

export function createDevServer() {
  return http.createServer(async (req, res) => {
    try {
      const url = new URL(req.url || '/', `http://${req.headers.host || 'localhost'}`);
      const pathname = decodeURIComponent(url.pathname);

      if (pathname.startsWith('/server/')) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }

      if (pathname.startsWith('/api/')) {
        const rel = pathname.replace(/^\/api\//, '').replace(/\/+$/, '');
        const apiDir = path.join(root, 'api');
        const directFile = rel ? resolveSafe(apiDir, `/${rel}.js`) : null;
        const indexFile = rel ? resolveSafe(apiDir, `/${rel}/index.js`) : null;
        let handlerFile =
          directFile && fs.existsSync(directFile) && fs.statSync(directFile).isFile()
            ? directFile
            : indexFile && fs.existsSync(indexFile) && fs.statSync(indexFile).isFile()
              ? indexFile
              : null;
        if (!handlerFile && rel) {
          const segments = rel.split('/').filter(Boolean);
          if (segments.length >= 2) {
            const parent = segments.slice(0, -1).join('/');
            const action = segments[segments.length - 1];
            const dynamicFile = resolveSafe(apiDir, `/${parent}/[action].js`);
            if (dynamicFile && fs.existsSync(dynamicFile) && fs.statSync(dynamicFile).isFile()) {
              handlerFile = dynamicFile;
              req.query = { ...Object.fromEntries(url.searchParams), action };
            }
          }
        }
        if (!handlerFile) {
          res.statusCode = 404;
          res.setHeader('Content-Type', 'application/json; charset=utf-8');
          res.end(JSON.stringify({ error: 'Ruta de API no encontrada.' }));
          return;
        }
        const mod = await import(pathToFileURL(handlerFile).href);
        await mod.default(req, res);
        return;
      }

      let filePath = null;
      if (pathname === '/' || pathname === '/index.html') {
        filePath = path.join(root, 'public', 'index.html');
      } else if (pathname === '/registro-akasha' || pathname === '/registro-akasha/') {
        filePath = path.join(root, 'public', 'registro-akasha', 'index.html');
      } else if (pathname === '/archivo-11' || pathname === '/archivo-11/') {
        filePath = path.join(root, 'public', 'archivo-11', 'index.html');
      } else if (pathname === '/bitacora-c' || pathname === '/bitacora-c/') {
        filePath = path.join(root, 'public', 'bitacora-c', 'index.html');
      } else if (pathname === '/consola-acceso' || pathname === '/consola-acceso/') {
        filePath = path.join(root, 'public', 'consola-acceso', 'index.html');
      } else if (pathname.startsWith('/src/')) {
        filePath = resolveSafe(root, pathname);
      } else if (pathname.startsWith('/data/')) {
        filePath = resolveSafe(root, pathname);
      } else {
        filePath = resolveSafe(path.join(root, 'public'), pathname);
      }

      if (!filePath || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
        res.statusCode = 404;
        res.end('Not found');
        return;
      }

      const ext = path.extname(filePath).toLowerCase();
      res.statusCode = 200;
      res.setHeader('Content-Type', MIME[ext] || 'application/octet-stream');
      fs.createReadStream(filePath).pipe(res);
    } catch (err) {
      res.statusCode = 500;
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Error interno en servidor local.', detail: err.message }));
    }
  });
}

function isEntryPoint() {
  if (!process.argv[1]) return false;
  const argvPath = path.resolve(process.argv[1]);
  const selfPath = fileURLToPath(import.meta.url);
  return process.platform === 'win32'
    ? argvPath.toLowerCase() === selfPath.toLowerCase()
    : argvPath === selfPath;
}

if (isEntryPoint()) {
  const server = createDevServer();
  server.listen(port, () => {
    console.log(`Terminal Akasha lista en http://localhost:${port} (también http://127.0.0.1:${port})`);
  });
}
