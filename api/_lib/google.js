// Checks a Google ID token (the credential of Google Identity Services) without a library:
// the RS256 signature against Google's published keys, then the claims.
import { fromBase64Url, fromBase64UrlText, utf8 } from './encoding.js';

/** Where Google publishes the public keys of its tokens. */
export const JWKS_URL = 'https://www.googleapis.com/oauth2/v3/certs';

const ISSUERS = ['accounts.google.com', 'https://accounts.google.com'];
const SKEW_SECS = 60;           // how far a clock may differ
const DEFAULT_KEEP_SECS = 300;  // how long keys are kept when Google gives no Cache-Control
const RELOAD_SECS = 60;         // the shortest wait before keys are fetched again for an unknown key id
const TIMEOUT_MS = 5000;
const MAX_CREDENTIAL = 4096;

/**
 * @typedef {{ sub: string, name: string }} Identity who signed in: Google's account id, and the name for display only
 */

/**
 * A verifier of tokens for one OAuth client id. It keeps Google's keys in memory for as long as
 * Google's Cache-Control allows.
 * @param {{ clientId: string, fetchImpl?: typeof fetch, now?: () => number }} options
 * @returns {(credential: unknown) => Promise<Identity|null>} null for any token that is not a valid, current token for this client
 */
export function createVerifier({ clientId, fetchImpl = fetch, now = Date.now }) {
  let keys = new Map();
  let validUntil = 0;
  let fetchedAt = 0;

  async function load() {
    const res = await fetchImpl(JWKS_URL, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!res.ok) throw new Error(`Google's keys answered ${res.status}`);
    const { keys: list } = await res.json();
    const age = /max-age=(\d+)/.exec(res.headers.get('cache-control') ?? '');
    keys = new Map();
    for (const jwk of list) {
      if (jwk.kty !== 'RSA' || !jwk.kid) continue;
      keys.set(jwk.kid, await crypto.subtle.importKey('jwk', jwk, { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
    }
    fetchedAt = now();
    validUntil = fetchedAt + (age ? Number(age[1]) : DEFAULT_KEEP_SECS) * 1000;
  }

  /** The key of a key id; the keys are fetched again when they are stale, or when the id is new and the last fetch is not recent. */
  async function keyFor(kid) {
    if (now() >= validUntil || (!keys.has(kid) && now() - fetchedAt > RELOAD_SECS * 1000)) await load();
    return keys.get(kid) ?? null;
  }

  return async function verify(credential) {
    if (typeof credential !== 'string' || credential.length > MAX_CREDENTIAL) return null;
    const parts = credential.split('.');
    if (parts.length !== 3) return null;
    let header, claims, signature;
    try {
      header = JSON.parse(fromBase64UrlText(parts[0]));
      claims = JSON.parse(fromBase64UrlText(parts[1]));
      signature = fromBase64Url(parts[2]);
    } catch { return null; }
    if (header?.alg !== 'RS256' || typeof header.kid !== 'string' || !claims || typeof claims !== 'object') return null;
    const key = await keyFor(header.kid);
    if (!key || !(await crypto.subtle.verify('RSASSA-PKCS1-v1_5', key, signature, utf8(`${parts[0]}.${parts[1]}`)))) return null;
    const secs = now() / 1000;
    const ok = claims.aud === clientId && ISSUERS.includes(claims.iss)
      && Number.isFinite(claims.exp) && claims.exp > secs - SKEW_SECS
      && Number.isFinite(claims.iat) && claims.iat < secs + SKEW_SECS
      && typeof claims.sub === 'string' && claims.sub.length > 0 && claims.sub.length <= 255;
    if (!ok) return null;
    return { sub: claims.sub, name: typeof claims.name === 'string' ? claims.name.slice(0, 100) : '' };
  };
}
