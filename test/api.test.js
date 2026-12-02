// The endpoints, called as functions: fake requests, a store in memory, and a key pair made here that
// plays Google (its public key is served by an injected fetch). No network, no real credentials.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from '../api/_lib/app.js';
import { createMemoryStore } from '../api/_lib/memory-store.js';
import { createRedis } from '../api/_lib/redis.js';
import { readConfig } from '../api/_lib/config.js';
import { JWKS_URL } from '../api/_lib/google.js';
import { toBase64Url, utf8 } from '../api/_lib/encoding.js';

const ORIGIN = 'https://cam.test';
const CLIENT = 'client-1.apps.googleusercontent.com';
const SECRET = 'a-session-secret-of-at-least-32-characters';
const START = Date.parse('2027-01-10T12:00:00Z');

const rsa = { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]) };
const google = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']);
const other = await crypto.subtle.generateKey(rsa, true, ['sign', 'verify']);
const jwk = { ...(await crypto.subtle.exportKey('jwk', google.publicKey)), kid: 'k1', alg: 'RS256', use: 'sig' };

/** A world: a clock, a store, a fake Google and an app on them. */
function world(env = { GOOGLE_CLIENT_ID: CLIENT, SESSION_SECRET: SECRET, KV_REST_API_URL: 'https://db.test', KV_REST_API_TOKEN: 'db-token' }, extra = {}) {
  const clock = { t: START };
  const store = createMemoryStore(() => clock.t);
  const calls = [];
  const state = { keys: [jwk], maxAge: 3600 };
  const fetchImpl = async (url) => {
    calls.push(String(url));
    if (String(url) !== JWKS_URL) throw new Error('unexpected request');
    return new Response(JSON.stringify({ keys: state.keys }), { headers: { 'cache-control': `public, max-age=${state.maxAge}, must-revalidate` } });
  };
  const logged = [];
  const app = createApp({ env, store, fetchImpl, now: () => clock.t, log: (m) => logged.push(m), ...extra });
  return { app, clock, store, calls, state, logged };
}

async function token(claims = {}, { key = google.privateKey, header = {} } = {}) {
  const secs = Math.floor(START / 1000);
  const body = { iss: 'https://accounts.google.com', aud: CLIENT, sub: '1100223344', name: 'Cam Montag', email: 'cam@example.test', picture: 'https://lh3.example.test/a', iat: secs - 10, exp: secs + 3000, ...claims };
  const head = toBase64Url(utf8(JSON.stringify({ alg: 'RS256', kid: 'k1', typ: 'JWT', ...header })));
  const payload = toBase64Url(utf8(JSON.stringify(body)));
  const sig = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', key, utf8(`${head}.${payload}`));
  return `${head}.${payload}.${toBase64Url(sig)}`;
}

function request(path, { method = 'GET', body, cookie, origin = ORIGIN, ip = '203.0.113.7', type = 'application/json', base = ORIGIN } = {}) {
  const headers = { 'x-real-ip': ip };
  if (origin) headers.origin = origin;
  if (cookie) headers.cookie = cookie;
  if (body !== undefined) headers['content-type'] = type;
  return new Request(base + path, { method, headers, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });
}

/** The name=value part of a Set-Cookie header, to send back. */
const cookieOf = (res) => /^([^;]+)/.exec(res.headers.get('set-cookie'))[1];

async function signIn(w, claims, over) {
  const res = await w.app.session(request('/api/session', { method: 'POST', body: { credential: await token(claims) }, ...over }));
  assert.equal(res.status, 200);
  return cookieOf(res);
}

const state = (letters, over = {}) => ({ letters: letters.padEnd(25, '.'), flags: '0'.repeat(25), secs: 30, solved: false, checks: 0, reveals: 0, updated: START - 1000, ...over });
const put = (w, cookie, doc, over) => w.app.progress(request('/api/progress', { method: 'PUT', body: doc, cookie, ...over }));

test('with no environment the feature is off: config says so, and nothing else answers or fetches', async () => {
  const w = world({});
  const res = await w.app.config(request('/api/config'));
  assert.deepEqual(await res.json(), { enabled: false });
  for (const [fn, path] of [['session', '/api/session'], ['progress', '/api/progress']]) assert.equal((await w.app[fn](request(path))).status, 404);
  assert.deepEqual(w.calls, []);
});

test('the feature needs every setting: a short secret or a missing part turns it off', async () => {
  const full = { GOOGLE_CLIENT_ID: CLIENT, SESSION_SECRET: SECRET, KV_REST_API_URL: 'https://db.test', KV_REST_API_TOKEN: 't' };
  for (const missing of Object.keys(full)) {
    const { [missing]: _, ...rest } = full;
    assert.deepEqual(await (await createApp({ env: rest }).config(request('/api/config'))).json(), { enabled: false }, missing);
  }
  assert.deepEqual(await (await createApp({ env: { ...full, SESSION_SECRET: 'short' } }).config(request('/api/config'))).json(), { enabled: false });
  assert.deepEqual(await (await createApp({ env: full }).config(request('/api/config'))).json(), { enabled: true, clientId: CLIENT });
});

test('the Upstash names the integration sets, and the long names, both work', () => {
  assert.deepEqual(readConfig({ KV_REST_API_URL: 'https://a', KV_REST_API_TOKEN: 'b' }).redis, { url: 'https://a', token: 'b' });
  assert.deepEqual(readConfig({ UPSTASH_REDIS_REST_URL: 'https://c', UPSTASH_REDIS_REST_TOKEN: 'd' }).redis, { url: 'https://c', token: 'd' });
  assert.equal(readConfig({ KV_REST_API_URL: 'https://a' }).redis, null);
});

test('a Google credential signs in; the cookie is host-bound, HttpOnly, Secure and Lax; only the name comes back', async () => {
  const w = world();
  const res = await w.app.session(request('/api/session', { method: 'POST', body: { credential: await token() } }));
  assert.equal(res.status, 200);
  assert.deepEqual(await res.json(), { signedIn: true, name: 'Cam Montag' });
  const header = res.headers.get('set-cookie');
  assert.match(header, /^__Host-ca_session=[\w-]+\.[\w-]+; /);
  for (const flag of ['HttpOnly', 'Secure', 'SameSite=Lax', 'Path=/', `Max-Age=${180 * 24 * 3600}`]) assert.ok(header.includes(flag), flag);
  assert.ok(!header.includes('Domain'));
  assert.equal(res.headers.get('cache-control'), 'no-store');
  assert.ok(!header.includes('1100223344'), 'the Google id is not readable in the cookie');
});

test('on a plain http address the cookie has no prefix and no Secure flag', async () => {
  const w = world();
  const res = await w.app.session(request('/api/session', { method: 'POST', body: { credential: await token() }, base: 'http://localhost:4173', origin: 'http://localhost:4173' }));
  const header = res.headers.get('set-cookie');
  assert.match(header, /^ca_session=/);
  assert.ok(!header.includes('Secure'));
});

test('a credential that is not a valid current token for this client is refused with 401 and sets no cookie', async () => {
  const w = world();
  const secs = Math.floor(START / 1000);
  const bad = {
    'a different client': await token({ aud: 'someone-else' }),
    'a different issuer': await token({ iss: 'https://evil.example' }),
    'expired': await token({ exp: secs - 120 }),
    'issued in the future': await token({ iat: secs + 600 }),
    'no subject': await token({ sub: undefined }),
    'an empty subject': await token({ sub: '' }),
    'another key signed it': await token({}, { key: other.privateKey }),
    'a key id Google does not publish': await token({}, { header: { kid: 'nope' } }),
    'alg none': await token({}, { header: { alg: 'none' } }),
    'alg HS256': await token({}, { header: { alg: 'HS256' } }),
    'a changed payload': (await token()).replace(/\.[^.]+\./, `.${toBase64Url(utf8(JSON.stringify({ iss: 'accounts.google.com', aud: CLIENT, sub: 'someone-else', iat: secs, exp: secs + 99 })))}.`),
    'not three parts': 'a.b',
    'garbage': '%%%.%%%.%%%',
    'an empty text': '',
    'a number': 42,
    'too long': 'a'.repeat(5000),
  };
  for (const [why, credential] of Object.entries(bad)) {
    const res = await w.app.session(request('/api/session', { method: 'POST', body: { credential }, ip: `198.51.100.${Object.keys(bad).indexOf(why) + 1}` }));
    assert.equal(res.status, 401, why);
    assert.equal(res.headers.get('set-cookie'), null, why);
  }
  assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: {} }))).status, 401);
  assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: 'null' }))).status, 401);
});

test('both Google issuer spellings and a small clock difference are accepted', async () => {
  const w = world();
  const secs = Math.floor(START / 1000);
  for (const claims of [{ iss: 'accounts.google.com' }, { iat: secs + 30 }, { exp: secs - 30 }]) {
    assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: { credential: await token(claims) } }))).status, 200);
  }
});

test('Google\'s keys are cached for their max-age, fetched again after it, and not again for each unknown key id', async () => {
  const w = world();
  await signIn(w);
  await signIn(w);
  assert.equal(w.calls.length, 1);
  w.clock.t += 3601 * 1000;
  await signIn(w, { iat: Math.floor(w.clock.t / 1000), exp: Math.floor(w.clock.t / 1000) + 600 });
  assert.equal(w.calls.length, 2);
  for (let i = 0; i < 3; i++) assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: { credential: await token({}, { header: { kid: 'new' } }) } }))).status, 401);
  assert.equal(w.calls.length, 2, 'an unknown key id right after a fetch does not fetch again');
});

test('a rotated key is found: an unknown key id after a minute fetches the list again', async () => {
  const w = world();
  await signIn(w);
  const rotated = { ...(await crypto.subtle.exportKey('jwk', other.publicKey)), kid: 'k2', alg: 'RS256' };
  w.state.keys = [jwk, rotated];
  w.clock.t += 120 * 1000;
  const res = await w.app.session(request('/api/session', { method: 'POST', body: { credential: await token({ iat: Math.floor(w.clock.t / 1000) - 5, exp: Math.floor(w.clock.t / 1000) + 600 }, { key: other.privateKey, header: { kid: 'k2' } }) } }));
  assert.equal(res.status, 200);
  assert.equal(w.calls.length, 2);
});

test('GET /api/session tells who is signed in and renews the cookie; DELETE removes it', async () => {
  const w = world();
  const cookie = await signIn(w);
  const none = await w.app.session(request('/api/session'));
  assert.deepEqual(await none.json(), { signedIn: false });
  const res = await w.app.session(request('/api/session', { cookie }));
  assert.deepEqual(await res.json(), { signedIn: true });
  assert.ok(res.headers.get('set-cookie').startsWith('__Host-ca_session='));
  w.clock.t += 24 * 3600 * 1000;
  assert.notEqual(cookieOf(await w.app.session(request('/api/session', { cookie }))), cookie, 'a later use gives a later expiry');
  const out = await w.app.session(request('/api/session', { method: 'DELETE', cookie }));
  assert.match(out.headers.get('set-cookie'), /^__Host-ca_session=; Max-Age=0;/);
});

test('a cookie that is forged, changed or expired is no session', async () => {
  const w = world();
  const cookie = await signIn(w);
  const [body, mac] = cookie.split('=')[1].split('.');
  const forged = toBase64Url(utf8(JSON.stringify({ sub: 'someone-else', exp: 9_999_999_999 })));
  for (const value of [`${forged}.${mac}`, `${body}.${mac.slice(0, -2)}AA`, body, `${body}.${mac}.x`, '', 'x.y']) {
    const res = await w.app.progress(request('/api/progress', { cookie: `__Host-ca_session=${value}` }));
    assert.equal(res.status, 401, value);
  }
  assert.equal((await w.app.progress(request('/api/progress'))).status, 401);
  w.clock.t += 181 * 24 * 3600 * 1000;
  assert.equal((await w.app.progress(request('/api/progress', { cookie }))).status, 401, 'after 180 days');
  const other = world({ GOOGLE_CLIENT_ID: CLIENT, SESSION_SECRET: 'another-secret-of-at-least-32-chars!!', KV_REST_API_URL: 'x', KV_REST_API_TOKEN: 'y' });
  assert.equal((await other.app.progress(request('/api/progress', { cookie }))).status, 401, 'another secret');
});

test('progress starts empty, merges what devices send, and keeps the better state', async () => {
  const w = world();
  const cookie = await signIn(w);
  assert.deepEqual(await (await w.app.progress(request('/api/progress', { cookie }))).json(), { v: 1, puzzles: {}, solved: {}, critter: null });
  const first = await put(w, cookie, { v: 1, puzzles: { '2027-01-02': state('ABC') }, solved: {}, critter: null });
  assert.equal(first.status, 200);
  const second = await put(w, cookie, { v: 1, puzzles: { '2027-01-02': state('ABCDE', { updated: START }), '2027-01-03': state('Z', { solved: true }) }, solved: { '2027-01-03': { on: '2027-01-03', secs: 80, clean: true } }, critter: null });
  const merged = await second.json();
  assert.equal(merged.puzzles['2027-01-02'].letters, 'ABCDE'.padEnd(25, '.'));
  assert.deepEqual(merged.solved, { '2027-01-03': { on: '2027-01-03', secs: 80, clean: true } });
  const older = await (await put(w, cookie, { v: 1, puzzles: { '2027-01-02': state('QQ', { updated: START - 99999 }) }, solved: {}, critter: null })).json();
  assert.equal(older.puzzles['2027-01-02'].letters, 'ABCDE'.padEnd(25, '.'), 'an older state does not replace a newer one');
  assert.deepEqual(await (await w.app.progress(request('/api/progress', { cookie }))).json(), older);
});

test('the store holds one document under a hashed key, and nothing that names the person', async () => {
  const w = world();
  const cookie = await signIn(w);
  await put(w, cookie, { v: 1, puzzles: { '2027-01-02': state('ABC') }, solved: {}, critter: null, email: 'cam@example.test', name: 'Cam Montag' });
  assert.equal(w.store.size(), 1, 'one document');
  const [docKey] = w.store.keys().filter((k) => k.startsWith('ca:v1:u:'));
  assert.match(docKey, /^ca:v1:u:[0-9a-f]{64}$/);
  const dump = JSON.stringify([w.store.keys(), await w.store.get(docKey)]);
  for (const secret of ['1100223344', 'cam@example.test', 'Cam Montag', 'lh3.example.test']) assert.ok(!dump.includes(secret), `no "${secret}" in the store`);
  assert.deepEqual(Object.keys(JSON.parse(await w.store.get(docKey))).sort(), ['critter', 'puzzles', 'solved', 'v']);
});

test('two people have two documents', async () => {
  const w = world();
  const a = await signIn(w, { sub: 'a' }), b = await signIn(w, { sub: 'b' });
  await put(w, a, { v: 1, puzzles: { '2027-01-02': state('AAA') }, solved: {}, critter: null });
  assert.deepEqual((await (await w.app.progress(request('/api/progress', { cookie: b }))).json()).puzzles, {});
});

test('DELETE removes the stored document', async () => {
  const w = world();
  const cookie = await signIn(w);
  await put(w, cookie, { v: 1, puzzles: { '2027-01-02': state('ABC') }, solved: {}, critter: null });
  const res = await w.app.progress(request('/api/progress', { method: 'DELETE', cookie }));
  assert.deepEqual(await res.json(), { deleted: true });
  assert.ok(!w.store.keys().some((k) => k.startsWith('ca:v1:u:')));
  assert.deepEqual((await (await w.app.progress(request('/api/progress', { cookie }))).json()).puzzles, {});
});

test('what is stored is checked: dates in the range, letters A–Z, bounded numbers', async () => {
  const w = world();
  const cookie = await signIn(w);
  const junk = { v: 1, puzzles: { '2020-01-01': state('A'), '2027-01-02': state('a'), '2027-01-04': { ...state('ABC'), secs: 1e12, checks: -1, extra: 'x' }, '../x': state('A') }, solved: { '2027-01-04': { on: 'tomorrow', secs: 1, clean: true } }, critter: { visits: 1e12, seen: { 'A B': 1 }, found: 1, firstDate: '2027-01-01', more: 1 } };
  const doc = await (await put(w, cookie, junk)).json();
  assert.deepEqual(Object.keys(doc.puzzles), ['2027-01-04']);
  assert.deepEqual(doc.puzzles['2027-01-04'], { ...state('ABC'), secs: 360000, checks: 0 });
  assert.deepEqual(doc.solved, {});
  assert.deepEqual(doc.critter, { visits: 10000, seen: {}, found: 1, firstDate: '2027-01-01' });
});

test('methods, content type and size are checked', async () => {
  const w = world();
  const cookie = await signIn(w);
  assert.equal((await w.app.progress(request('/api/progress', { method: 'POST', body: {}, cookie }))).status, 405);
  assert.equal((await w.app.session(request('/api/session', { method: 'PUT', body: {} }))).status, 405);
  assert.equal((await w.app.config(request('/api/config', { method: 'POST', body: {} }))).status, 405);
  assert.equal((await put(w, cookie, '{}', { type: 'text/plain' })).status, 415);
  assert.equal((await put(w, cookie, '{nope')).status, 400);
  assert.equal((await put(w, cookie, 'x'.repeat(256 * 1024 + 1))).status, 413);
  assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: 'y'.repeat(256 * 1024 + 1) }))).status, 413);
});

test('a change needs this site as its Origin; a read does not', async () => {
  const w = world();
  const cookie = await signIn(w);
  for (const origin of [null, 'https://evil.example', 'null', 'https://cam.test.evil.example', 'not a url']) {
    assert.equal((await put(w, cookie, { v: 1 }, { origin })).status, 403, String(origin));
    assert.equal((await w.app.progress(request('/api/progress', { method: 'DELETE', cookie, origin }))).status, 403, String(origin));
    assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: { credential: await token() }, origin }))).status, 403, String(origin));
    assert.equal((await w.app.session(request('/api/session', { method: 'DELETE', cookie, origin }))).status, 403, String(origin));
  }
  assert.equal((await w.app.progress(request('/api/progress', { cookie, origin: null }))).status, 200);
});

test('a person may save 60 times a minute, and the count starts again after it', async () => {
  const w = world();
  const cookie = await signIn(w);
  const doc = { v: 1, puzzles: {}, solved: {}, critter: null };
  for (let i = 0; i < 60; i++) assert.equal((await put(w, cookie, doc)).status, 200, `save ${i + 1}`);
  const res = await put(w, cookie, doc);
  assert.equal(res.status, 429);
  assert.equal((await w.app.progress(request('/api/progress', { cookie }))).status, 200, 'reading is not counted');
  w.clock.t += 61 * 1000;
  assert.equal((await put(w, cookie, doc)).status, 200);
});

test('one address may sign in 30 times in ten minutes', async () => {
  const w = world();
  const credential = await token();
  for (let i = 0; i < 30; i++) assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: { credential } }))).status, 200);
  assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: { credential } }))).status, 429);
  assert.equal((await w.app.session(request('/api/session', { method: 'POST', body: { credential }, ip: '198.51.100.9' }))).status, 200, 'another address is not limited');
});

test('a failing store gives a short 503, and the log has no token, cookie or secret', async () => {
  const w = world();
  const cookie = await signIn(w);
  const broken = world({ GOOGLE_CLIENT_ID: CLIENT, SESSION_SECRET: SECRET, KV_REST_API_URL: 'https://db.test', KV_REST_API_TOKEN: 'db-token-123' }, {
    store: undefined,
    fetchImpl: async (url) => (String(url) === JWKS_URL ? new Response(JSON.stringify({ keys: [jwk] })) : new Response('boom', { status: 500 })),
  });
  const res = await broken.app.progress(request('/api/progress', { cookie }));
  assert.equal(res.status, 503);
  assert.deepEqual(Object.keys(await res.json()), ['error']);
  assert.ok(broken.logged.length > 0);
  for (const line of broken.logged) for (const secret of ['db-token-123', SECRET, cookie.split('=')[1]]) assert.ok(!line.includes(secret));
  assert.equal(w.logged.length, 0);
});

test('every answer says no-store', async () => {
  const w = world();
  const cookie = await signIn(w);
  const answers = [
    await w.app.config(request('/api/config')), await w.app.session(request('/api/session')), await w.app.session(request('/api/session', { method: 'PUT', body: {} })),
    await w.app.progress(request('/api/progress', { cookie })), await w.app.progress(request('/api/progress')), await put(w, cookie, {}, { origin: null }),
  ];
  for (const res of answers) assert.equal(res.headers.get('cache-control'), 'no-store');
});

test('the Redis client sends one authorised JSON command per request', async () => {
  const sent = [];
  const answers = [{ result: 'value' }, { result: 'OK' }, { result: 1 }, [{ result: 3 }, { result: 1 }]];
  const redis = createRedis({ url: 'https://db.test/', token: 'tok', fetchImpl: async (url, init) => { sent.push({ url: String(url), auth: init.headers.authorization, body: JSON.parse(init.body) }); return new Response(JSON.stringify(answers[sent.length - 1])); } });
  assert.equal(await redis.get('k'), 'value');
  await redis.set('k', 'v');
  await redis.del('k');
  assert.equal(await redis.hit('r', 60), 3);
  assert.deepEqual(sent.map((s) => s.body), [['GET', 'k'], ['SET', 'k', 'v'], ['DEL', 'k'], [['INCR', 'r'], ['EXPIRE', 'r', 60, 'NX']]]);
  assert.deepEqual(sent.map((s) => s.url), ['https://db.test', 'https://db.test', 'https://db.test', 'https://db.test/pipeline']);
  assert.ok(sent.every((s) => s.auth === 'Bearer tok'));
  await assert.rejects(createRedis({ url: 'https://db.test', token: 't', fetchImpl: async () => new Response('', { status: 401 }) }).get('k'));
});
