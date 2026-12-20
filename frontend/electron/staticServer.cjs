const http = require('http');
const fs = require('fs');
const path = require('path');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json',
};

/**
 * Serves built Vite React assets and cached offline images over loopback HTTP
 * so BrowserRouter, localStorage, Socket.IO, Razorpay, PDF previews, and offline images work identically.
 */
function startStaticServer(distDir, options = {}) {
  const resolvedRoot = distDir ? path.resolve(distDir) : null;
  const indexPath = resolvedRoot ? path.join(resolvedRoot, 'index.html') : null;
  const resolvedImagesDir = options.offlineImagesDir ? path.resolve(options.offlineImagesDir) : null;

  const sendFile = (res, target) => {
    const ext = path.extname(target).toLowerCase();
    res.writeHead(200, {
      'Content-Type': MIME_TYPES[ext] || 'application/octet-stream',
      'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000, immutable',
    });
    fs.createReadStream(target).pipe(res);
  };

  const server = http.createServer((req, res) => {
    const rawUrl = (req.url || '/').split('?')[0];

    // Serve locally downloaded menu & restaurant logo images cleanly in both dev & packaged builds
    if (resolvedImagesDir && rawUrl.startsWith('/offline-images/')) {
      const relImg = decodeURIComponent(rawUrl.slice('/offline-images/'.length)).replace(/^\/+/, '');
      const imgPath = path.resolve(resolvedImagesDir, relImg);
      if (!imgPath.startsWith(resolvedImagesDir)) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }
      fs.stat(imgPath, (err, stats) => {
        if (!err && stats.isFile()) {
          sendFile(res, imgPath);
        } else {
          res.writeHead(404);
          res.end('Not Found');
        }
      });
      return;
    }

    if (!resolvedRoot) {
      res.writeHead(404);
      res.end('Not Found');
      return;
    }

    const safeRel = decodeURIComponent(rawUrl).replace(/^\/+/, '');
    const filePath = path.resolve(resolvedRoot, safeRel || 'index.html');

    if (!filePath.startsWith(resolvedRoot)) {
      res.writeHead(403);
      res.end('Forbidden');
      return;
    }

    fs.stat(filePath, (err, stats) => {
      if (!err && stats.isFile()) {
        sendFile(res, filePath);
        return;
      }
      // SPA fallback for React Router routes (/login, /orders, /billing/manual, etc.)
      if (indexPath && fs.existsSync(indexPath)) {
        sendFile(res, indexPath);
      } else {
        res.writeHead(404);
        res.end('Not Found');
      }
    });
  });

  const preferredPort = Number(options.preferredPort || 54321);
  return new Promise((resolve, reject) => {
    const onListening = () => {
      const addr = server.address();
      const url = `http://127.0.0.1:${addr.port}`;
      resolve({
        server,
        url,
        imageBaseUrl: `${url}/offline-images`,
      });
    };

    const onError = (err) => {
      if (err?.code === 'EADDRINUSE' && preferredPort !== 0) {
        server.removeListener('error', onError);
        server.on('error', reject);
        server.listen(0, '127.0.0.1', onListening);
        return;
      }
      reject(err);
    };

    server.on('error', onError);
    server.listen(preferredPort, '127.0.0.1', onListening);
  });
}

module.exports = { startStaticServer };
