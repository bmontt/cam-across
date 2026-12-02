// The three endpoints (config, session, progress) as Web-standard handlers: Request in, Response out.
// api/*.js bind them to the real environment; the local server and the tests bind them to a store in
// memory and their own way to check a credential.
import { emptyDoc, merge, normalize, same } from '../../public/js/sync.js';
import { RANGE, readConfig } from './config.js';
import { sha256Hex } from './encoding.js';
import { createVerifier } from './google.js';
import { fail, json, clientAddress, readJson, sameOrigin } from './http.js';
import { createRedis } from './redis.js';
import { cookieHeader, cookieSpec, readSession, requestCookie, signSession, SESSION_SECS } from './session.js';

/** Writes of one person per minute, and sign-ins per address per ten minutes. */
const WRITES_PER_MINUTE = 60;
const SIGN_INS_PER_TEN_MINUTES = 30;

/**
 * @param {object} [options]
 * @param {Record<string, string|undefined>} [options.env] read on every request (default: process.env)
 * @param {import('./redis.js').Store} [options.store] the database (default: Upstash Redis from the environment)
 * @param {(credential: unknown) => Promise<import('./google.js').Identity|null>} [options.verify] checks a credential (default: Google's ID token check for GOOGLE_CLIENT_ID)
 * @param {() => number} [options.now] the clock in ms
 * @param {typeof fetch} [options.fetchImpl] the network, for the database and Google's keys
 * @param {(message: string) => void} [options.log] where a failure is reported (default: console.error); it never gets a secret or a token
 * @returns {{ config: (request: Request) => Promise<Response>, session: (request: Request) => Promise<Response>, progress: (request: Request) => Promise<Response> }}
 */
export function createApp({ env = process.env, store: fixedStore, verify: fixedVerify, now = Date.now, fetchImpl = fetch, log = console.error } = {}) {
  let verifier = null;
  let verifierClient = '';

  /** The settings of this request; `on` is false while anything is missing, and then every endpoint but config is absent. */
  function setup() {
    const { clientId, secret, redis } = readConfig(env);
    const store = fixedStore ?? (redis ? createRedis({ ...redis, fetchImpl }) : null);
    if (!fixedVerify && verifierClient !== clientId) { verifier = createVerifier({ clientId, fetchImpl, now }); verifierClient = clientId; }
    return { on: !!(clientId && secret && store), clientId, secret, store, verify: fixedVerify ?? verifier };
  }

  const wrap = (allowed, run) => async (request) => {
    const cfg = setup();
    if (!cfg.on) return fail(404, 'Not found.');
    if (!allowed.includes(request.method)) return fail(405, 'That method is not allowed.', { allow: allowed.join(', ') });
    if (request.method !== 'GET' && !sameOrigin(request)) return fail(403, 'That request does not come from this site.');
    try { return await run(request, cfg); } catch (err) {
      log(`api: ${err.message}`);
      return fail(503, 'The service is not available. Try again later.');
    }
  };

  /** Who the request's cookie belongs to, with a fresh cookie to send back; null without a valid session. */
  async function identify(request, cfg) {
    const spec = cookieSpec(request);
    const payload = await readSession(cfg.secret, requestCookie(request, spec.name), now());
    if (!payload) return null;
    const renewed = cookieHeader(spec, await signSession(cfg.secret, { sub: payload.sub, exp: Math.floor(now() / 1000) + SESSION_SECS }));
    return { sub: payload.sub, renewed };
  }

  const read = (text) => {
    try { return normalize(JSON.parse(text), { ...RANGE, now: now() }); } catch { return emptyDoc(); }
  };

  return {
    async config(request) {
      if (request.method !== 'GET') return fail(405, 'That method is not allowed.', { allow: 'GET' });
      const { on, clientId } = setup();
      return json(200, on ? { enabled: true, clientId } : { enabled: false });
    },

    session: wrap(['GET', 'POST', 'DELETE'], async (request, cfg) => {
      const spec = cookieSpec(request);
      if (request.method === 'DELETE') return json(200, { signedIn: false }, { 'set-cookie': cookieHeader(spec, '') });
      if (request.method === 'GET') {
        const user = await identify(request, cfg);
        return user ? json(200, { signedIn: true }, { 'set-cookie': user.renewed }) : json(200, { signedIn: false });
      }
      const body = await readJson(request);
      if (body.response) return body.response;
      const address = await sha256Hex(clientAddress(request));
      if (await cfg.store.hit(`ca:v1:rl:s:${address}`, 600) > SIGN_INS_PER_TEN_MINUTES) return fail(429, 'Too many sign-ins. Try again in a few minutes.');
      const who = await cfg.verify(body.value?.credential);
      if (!who) return fail(401, 'Google did not accept that sign-in.');
      const token = await signSession(cfg.secret, { sub: who.sub, exp: Math.floor(now() / 1000) + SESSION_SECS });
      return json(200, { signedIn: true, name: who.name }, { 'set-cookie': cookieHeader(spec, token) });
    }),

    progress: wrap(['GET', 'PUT', 'DELETE'], async (request, cfg) => {
      const user = await identify(request, cfg);
      if (!user) return fail(401, 'Sign in first.', { 'set-cookie': cookieHeader(cookieSpec(request), '') });
      const id = await sha256Hex(user.sub);
      const key = `ca:v1:u:${id}`;
      const headers = { 'set-cookie': user.renewed };
      if (request.method === 'GET') return json(200, read(await cfg.store.get(key)), headers);
      if (await cfg.store.hit(`ca:v1:rl:w:${id}`, 60) > WRITES_PER_MINUTE) return fail(429, 'Too many saves. Try again in a minute.', headers);
      if (request.method === 'DELETE') {
        await cfg.store.del(key);
        return json(200, { deleted: true }, headers);
      }
      const body = await readJson(request);
      if (body.response) return body.response;
      const stored = read(await cfg.store.get(key));
      const merged = merge(stored, normalize(body.value, { ...RANGE, now: now() }));
      if (!same(merged, stored)) await cfg.store.set(key, JSON.stringify(merged));
      return json(200, merged, headers);
    }),
  };
}
