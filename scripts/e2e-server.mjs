import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';

const DIST_DIR = path.resolve('dist/karukolpo-frontend/browser');
const PORT = Number(process.env.E2E_PORT || 4205);

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.webp': 'image/webp',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
};

function json(res, status, data) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8' });
  res.end(JSON.stringify(data));
}

const server = http.createServer((req, res) => {
  const urlPath = (req.url || '/').split('?')[0];

  if (urlPath.startsWith('/api/')) {
    if (urlPath === '/api/site-notices' || urlPath.startsWith('/api/categories') || urlPath.startsWith('/api/combos')) {
      return json(res, 200, []);
    }
    if (urlPath.startsWith('/api/products')) {
      return json(res, 200, { items: [], total: 0 });
    }
    if (urlPath === '/api/maintenance/status') {
      return json(res, 200, { enabled: false, message: '' });
    }
    if (urlPath === '/api/admin/login' && req.method === 'POST') {
      return json(res, 401, { detail: 'Invalid credentials' });
    }
    return json(res, 200, {});
  }

  let filePath = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
  if (!fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    filePath = path.join(DIST_DIR, 'index.html');
  }

  const ext = path.extname(filePath);
  res.writeHead(200, { 'Content-Type': MIME[ext] || 'application/octet-stream' });
  fs.createReadStream(filePath).pipe(res);
});

server.listen(PORT, '127.0.0.1', () => {
  console.log(`[e2e-server] Serving ${DIST_DIR} on http://127.0.0.1:${PORT}`);
});
