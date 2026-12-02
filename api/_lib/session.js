// The session cookie: base64url({ sub, exp }) + "." + HMAC-SHA256 of that text, keyed by SESSION_SECRET.
import { fromBase64Url, fromBase64UrlText, toBase64Url, utf8 } from './encoding.js';

/** How long a session lasts, and how long a cookie is kept. */
export const SESSION_SECS = 180 * 24 * 3600;

const keys = new Map();
function hmacKey(secret) {
  if (!keys.has(secret)) keys.set(secret, crypto.subtle.importKey('raw', utf8(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']));
  return keys.get(secret);
}

/**
 * The cookie's name and flags for a request. On https the name has the `__Host-` prefix (Secure, Path=/,
 * no Domain). On a plain http address (local work) the prefix and Secure are left out, since a browser refuses them.
 * @param {Request} request
 * @returns {{ name: string, secure: boolean }}
 */
export function cookieSpec(request) {
  const secure = new URL(request.url).protocol === 'https:';
  return { name: secure ? '__Host-ca_session' : 'ca_session', secure };
}

/**
 * @param {string} secret
 * @param {{ sub: string, exp: number }} payload `exp` in seconds
 * @returns {Promise<string>} the cookie value
 */
export async function signSession(secret, payload) {
  const body = toBase64Url(utf8(JSON.stringify(payload)));
  const mac = await crypto.subtle.sign('HMAC', await hmacKey(secret), utf8(body));
  return `${body}.${toBase64Url(mac)}`;
}

/**
 * @param {string} secret
 * @param {string|null|undefined} value a cookie value
 * @param {number} nowMs
 * @returns {Promise<{ sub: string, exp: number }|null>} the payload of a genuine, unexpired value; else null
 */
export async function readSession(secret, value, nowMs) {
  const [body, mac, extra] = (value ?? '').split('.');
  if (!body || !mac || extra !== undefined) return null;
  try {
    if (!(await crypto.subtle.verify('HMAC', await hmacKey(secret), fromBase64Url(mac), utf8(body)))) return null;
    const payload = JSON.parse(fromBase64UrlText(body));
    return typeof payload.sub === 'string' && payload.sub && Number.isFinite(payload.exp) && payload.exp * 1000 > nowMs ? payload : null;
  } catch { return null; }
}

/**
 * The Set-Cookie header of a session; an empty `value` removes the cookie.
 * @param {{ name: string, secure: boolean }} spec
 * @param {string} value
 * @returns {string}
 */
export function cookieHeader({ name, secure }, value) {
  return `${name}=${value}; Max-Age=${value ? SESSION_SECS : 0}; Path=/; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`;
}

/** @param {Request} request @param {string} name @returns {string|null} the value of a cookie of the request */
export function requestCookie(request, name) {
  for (const part of (request.headers.get('cookie') ?? '').split(';')) {
    const at = part.indexOf('=');
    if (part.slice(0, at).trim() === name) return part.slice(at + 1).trim();
  }
  return null;
}
