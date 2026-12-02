import assert from 'node:assert/strict';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import jobsHandler from './api/jobs.js';
import cronHandler from './api/cron.js';
import subscribeHandler from './api/subscribe.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(__dirname, 'public');

function wrapVercelRes(res) {
  res.status = (code) => {
    res.statusCode = code;
    return res;
  };
  res.json = (obj) => {
    if (!res.getHeader('Content-Type')) {
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
    }
    res.end(JSON.stringify(obj));
    return res;
  };
  return res;
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  req.query = Object.fromEntries(url.searchParams.entries());

  if (req.method === 'POST') {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    try { req.body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); }
    catch { req.body = {}; }
  }

  wrapVercelRes(res);

  if (url.pathname === '/api/jobs') return jobsHandler(req, res);
  if (url.pathname === '/api/cron') return cronHandler(req, res);
  if (url.pathname === '/api/subscribe') return subscribeHandler(req, res);

  const rel = url.pathname === '/' ? 'index.html' : url.pathname.slice(1);
  const filePath = path.join(PUBLIC_DIR, rel);
  if (!fs.existsSync(filePath)) {
    res.statusCode = 404;
    return res.end('Not found');
  }
  const ext = path.extname(filePath);
  const mime = {
    '.html': 'text/html; charset=utf-8',
    '.json': 'application/json',
    '.js': 'application/javascript',
    '.png': 'image/png',
    '.jpg': 'image/jpeg'
  }[ext] || 'application/octet-stream';
  res.setHeader('Content-Type', mime);
  res.end(fs.readFileSync(filePath));
});

await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
const port = server.address().port;
const base = `http://127.0.0.1:${port}`;

try {
  // 1. HTML & PWA assets
  const home = await fetch(`${base}/`);
  assert.equal(home.status, 200);
  const html = await home.text();
  assert.ok(html.includes('SCM Tech'), 'HTML deve conter SCM Tech');
  assert.ok(html.includes('manifest.json'), 'HTML deve referenciar manifest.json');
  assert.ok(html.includes('apple-touch-icon.png'), 'HTML deve referenciar apple-touch-icon.png');

  const manifestRes = await fetch(`${base}/manifest.json`);
  assert.equal(manifestRes.status, 200);
  const manifest = await manifestRes.json();
  assert.equal(manifest.display, 'standalone');
  assert.ok(manifest.icons.length >= 2);

  for (const icon of ['/icon-192.png', '/icon-512.png', '/apple-touch-icon.png', '/sw.js']) {
    const r = await fetch(`${base}${icon}`);
    assert.equal(r.status, 200, `${icon} deve responder 200`);
  }

  // 2. API /api/jobs (normal e fresh)
  const jobsRes = await fetch(`${base}/api/jobs`);
  assert.equal(jobsRes.status, 200);
  const jobsJson = await jobsRes.json();
  assert.ok(Array.isArray(jobsJson.vagas) && jobsJson.vagas.length > 0, 'Deve retornar vagas reais');
  for (const v of jobsJson.vagas.slice(0, 10)) {
    assert.ok(v.id && v.titulo && v.url.startsWith('http'), 'Cada vaga deve ter id, titulo e url valida');
  }

  const freshRes = await fetch(`${base}/api/jobs?t=${Date.now()}`);
  assert.equal(freshRes.status, 200);
  assert.equal(freshRes.headers.get('cache-control'), 'no-store');

  // 3. API /api/subscribe (GET e POST)
  const subGet = await fetch(`${base}/api/subscribe`);
  assert.equal(subGet.status, 200);
  const subPost = await fetch(`${base}/api/subscribe`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ endpoint: 'https://example.com/push/test' })
  });
  assert.equal(subPost.status, 201);

  // 4. API /api/cron
  const cronRes = await fetch(`${base}/api/cron`);
  assert.equal(cronRes.status, 200);
  const cronJson = await cronRes.json();
  assert.equal(cronJson.ok, true);
  assert.ok(cronJson.total > 0, 'Cron deve coletar vagas > 0');

  console.log(`TODOS OS TESTES PASSARAM! (Vagas ao vivo: ${jobsJson.total} | Top >= 50 no cron: ${cronJson.top})`);
} finally {
  server.close();
}
