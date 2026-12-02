// Tiny static server for local work (clean URLs like Vercel). Not used in production.
// It also runs the functions of api/ with a database in memory. They are off, as on a fresh deploy,
// until GOOGLE_CLIENT_ID and SESSION_SECRET are set (then a real Google sign-in works on this address).
// With CA_TEST_AUTH=1 they are on with a test identity: POST /api/session also accepts { "test": "<id>" }
// and signs that id in. That path lives in this file only; the deployed functions have none.
import { createServer } from 'node:http';
import { randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { createApp } from '../api/_lib/app.js';
import { createVerifier } from '../api/_lib/google.js';
import { createMemoryStore } from '../api/_lib/memory-store.js';
import { ROOT } from './lib/bank.js';

const pub = path.join(ROOT, 'public');
const types = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml' };
const port = +process.env.PORT || 4173;
const testAuth = process.env.CA_TEST_AUTH === '1';

const env = testAuth
  ? { GOOGLE_CLIENT_ID: 'test-client.invalid', SESSION_SECRET: randomUUID() + randomUUID(), ...process.env }
  : process.env;
const google = createVerifier({ clientId: env.GOOGLE_CLIENT_ID ?? '' });
const api = createApp({
  env,
  store: createMemoryStore(),
  verify: testAuth ? async (credential) => (/^test:[\w.-]{1,40}$/.test(credential) ? { sub: credential, name: `Test ${credential.slice(5)}` } : google(credential)) : google,
});
const handlers = { '/api/config': api.config, '/api/session': api.session, '/api/progress': api.progress };

/** A node request as a Web Request; a test sign-in becomes a credential only the test verifier accepts. */
async function webRequest(req, url) {
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (!['host', 'connection', 'content-length'].includes(name)) headers.set(name, [value].flat().join(', '));
  headers.set('x-real-ip', req.socket.remoteAddress);
  const method = req.method;
  let body;
  if (method !== 'GET' && method !== 'HEAD') {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    body = Buffer.concat(chunks);
    if (testAuth && url.pathname === '/api/session' && method === 'POST') {
      try {
        const { test } = JSON.parse(body.toString());
        if (typeof test === 'string') body = JSON.stringify({ credential: `test:${test}` });
      } catch { /* not JSON: the handler answers */ }
    }
  }
  return new Request(url, { method, headers, body });
}

createServer(async (req, res) => {
  const url = new URL(req.url, `http://${req.headers.host}`);
  const handler = handlers[url.pathname];
  if (handler) {
    const answer = await handler(await webRequest(req, url));
    const headers = {};
    for (const [name, value] of answer.headers) if (name !== 'set-cookie') headers[name] = value;
    res.writeHead(answer.status, { ...headers, 'set-cookie': answer.headers.getSetCookie() }).end(await answer.text());
    return;
  }
  let p = decodeURIComponent(url.pathname);
  if (p.endsWith('/')) p += 'index.html';
  if (!path.extname(p)) p += '.html';
  const file = path.join(pub, p);
  if (!file.startsWith(pub)) { res.writeHead(403).end(); return; }
  try {
    const body = await readFile(file);
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' }).end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
}).listen(port, () => console.log(`cam-across dev server on http://localhost:${port}${testAuth ? ' (accounts on, test identity)' : ''}`));
