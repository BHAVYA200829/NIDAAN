'use strict';
/* ============================================================
   NIDAAN — zero-dependency static + API server
   Run:  node server.js        (PORT=8080 by default)
   ============================================================ */

const http = require('http');
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');

const PORT = Number(process.env.PORT) || 8080;
const HOST = process.env.HOST || '0.0.0.0';
const ROOT = path.join(__dirname, 'public');
const VERSION = '1.3.0';
const STARTED = Date.now();

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webmanifest': 'application/manifest+json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.ico': 'image/x-icon',
  '.txt': 'text/plain; charset=utf-8',
  '.map': 'application/json; charset=utf-8'
};

/* ---------- in-memory IoT state ---------- */
const state = {
  vitals: null,      // last accepted packet
  seq: 0,            // increments per accepted packet
  received: 0,       // total packets
  lastAt: 0
};

function log(...args) {
  const t = new Date().toISOString().slice(11, 19);
  console.log('[' + t + ']', ...args);
}

function sendJson(res, code, obj) {
  const body = Buffer.from(JSON.stringify(obj, null, 2));
  res.writeHead(code, {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': body.length,
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
  res.end(body);
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) { reject(new Error('payload too large')); req.destroy(); return; }
      chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')));
    req.on('error', reject);
  });
}

const num = (v, lo, hi) => (typeof v === 'number' && isFinite(v) && v >= lo && v <= hi ? v : null);

/* ---------- API ---------- */
async function handleApi(req, res, url) {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET,POST,OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type'
    });
    return res.end();
  }

  if (url.pathname === '/api/health' && req.method === 'GET') {
    return sendJson(res, 200, {
      status: 'ok',
      service: 'nidaan',
      version: VERSION,
      uptimeSec: Math.round((Date.now() - STARTED) / 1000),
      node: process.version,
      packetsReceived: state.received
    });
  }

  if (url.pathname === '/api/vitals' && req.method === 'GET') {
    if (!state.vitals) return sendJson(res, 200, { seq: 0, empty: true });
    return sendJson(res, 200, Object.assign({}, state.vitals, {
      seq: state.seq,
      ageSec: Math.round((Date.now() - state.lastAt) / 1000)
    }));
  }

  if (url.pathname === '/api/vitals' && req.method === 'POST') {
    let raw;
    try { raw = await readBody(req, 16 * 1024); }
    catch (e) { return sendJson(res, 413, { ok: false, error: 'payload too large' }); }

    let body;
    try { body = JSON.parse(raw || '{}'); }
    catch (e) { return sendJson(res, 400, { ok: false, error: 'invalid JSON' }); }

    const packet = {
      device: String(body.device || body.id || 'iot-node').slice(0, 40),
      hr: num(body.hr, 20, 260),
      spo2: num(body.spo2, 50, 100),
      temp: num(body.temp, 25, 45),
      sys: num(body.sys, 50, 260),
      dia: num(body.dia, 30, 160)
    };

    if (packet.hr === null && packet.spo2 === null && packet.temp === null && packet.sys === null) {
      return sendJson(res, 422, { ok: false, error: 'no valid field (hr, spo2, temp, sys, dia)' });
    }

    state.vitals = packet;
    state.seq += 1;
    state.received += 1;
    state.lastAt = Date.now();

    log('vitals', packet.device, JSON.stringify(packet));
    return sendJson(res, 201, { ok: true, seq: state.seq, accepted: packet });
  }

  if (url.pathname === '/api/conditions' && req.method === 'GET') {
    // lightweight catalogue, read from the same data file the UI uses
    try {
      const src = fs.readFileSync(path.join(ROOT, 'assets/js/data.js'), 'utf8');
      const names = [];
      const re = /name:'([^']+)'/g;
      let m;
      while ((m = re.exec(src))) names.push(m[1]);
      return sendJson(res, 200, { count: names.length, conditions: names });
    } catch (e) {
      return sendJson(res, 500, { ok: false, error: 'catalogue unavailable' });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'unknown endpoint' });
}

/* ---------- static files ---------- */
function serveStatic(req, res, url) {
  let rel = decodeURIComponent(url.pathname);
  if (rel === '/' || rel === '') rel = '/index.html';

  const file = path.join(ROOT, path.normalize(rel).replace(/^(\.\.[/\\])+/, ''));
  if (!file.startsWith(ROOT)) {
    res.writeHead(403, { 'Content-Type': 'text/plain' });
    return res.end('Forbidden');
  }

  fs.stat(file, (err, st) => {
    if (err || !st.isFile()) {
      res.writeHead(404, { 'Content-Type': 'text/html; charset=utf-8' });
      return res.end('<h1>404</h1><p>Not found. <a href="/">Back to NIDAAN</a></p>');
    }

    const ext = path.extname(file).toLowerCase();
    const type = MIME[ext] || 'application/octet-stream';
    const isText = /text|javascript|json|svg|manifest/.test(type);
    const cache = ext === '.html' ? 'no-cache' : 'public, max-age=3600';

    const headers = {
      'Content-Type': type,
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Permissions-Policy': 'camera=(self), microphone=(), geolocation=()'
    };

    const accept = String(req.headers['accept-encoding'] || '');
    if (isText && st.size > 1024 && /gzip/.test(accept)) {
      const raw = fs.readFileSync(file);
      const gz = zlib.gzipSync(raw, { level: 6 });
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = gz.length;
      headers['Vary'] = 'Accept-Encoding';
      res.writeHead(200, headers);
      return res.end(req.method === 'HEAD' ? undefined : gz);
    }

    headers['Content-Length'] = st.size;
    res.writeHead(200, headers);
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).pipe(res);
  });
}

/* ---------- server ---------- */
const server = http.createServer((req, res) => {
  const started = Date.now();
  let url;
  try { url = new URL(req.url, 'http://' + (req.headers.host || 'localhost')); }
  catch (e) {
    res.writeHead(400); return res.end('Bad request');
  }

  res.on('finish', () => {
    log(req.method, url.pathname, res.statusCode, (Date.now() - started) + 'ms');
  });

  if (url.pathname.startsWith('/api/')) {
    handleApi(req, res, url).catch((e) => {
      log('api error', e.message);
      if (!res.headersSent) sendJson(res, 500, { ok: false, error: 'server error' });
    });
    return;
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    res.writeHead(405, { Allow: 'GET, HEAD' });
    return res.end('Method not allowed');
  }

  serveStatic(req, res, url);
});

server.listen(PORT, HOST, () => {
  log('NIDAAN v' + VERSION + ' listening on http://' + HOST + ':' + PORT);
  log('static root:', ROOT);
  log('API: GET /api/health · GET|POST /api/vitals · GET /api/conditions');
  if (HOST === '0.0.0.0') {
    log('LAN: http://<your-ip>:' + PORT + '  (Web Bluetooth needs HTTPS or localhost)');
  }
});

['SIGINT', 'SIGTERM'].forEach((sig) => {
  process.on(sig, () => {
    log('shutting down');
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2000);
  });
});
