// Small helpers for Web-standard handlers: JSON answers, the same-origin rule and bounded bodies.
import { byteLength } from './encoding.js';

/** The largest body that is read, in bytes. */
export const MAX_BODY = 256 * 1024;

/**
 * A JSON answer that no cache keeps.
 * @param {number} status
 * @param {unknown} body
 * @param {Record<string, string>} [headers] more headers; `set-cookie` is allowed
 * @returns {Response}
 */
export function json(status, body, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers } });
}

/** @param {number} status @param {string} error a short sentence @param {Record<string, string>} [headers] @returns {Response} */
export const fail = (status, error, headers) => json(status, { error }, headers);

/**
 * A request that changes something comes from this site: its Origin header names this host. With a
 * session cookie that is SameSite=Lax, this closes cross-site requests.
 * @param {Request} request
 * @returns {boolean}
 */
export function sameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  let host;
  try { host = new URL(origin).host; } catch { return false; }
  return [new URL(request.url).host, request.headers.get('x-forwarded-host')].includes(host);
}

/**
 * The JSON body of a request, or the answer to send instead.
 * @param {Request} request
 * @returns {Promise<{ value: unknown }|{ response: Response }>}
 */
export async function readJson(request) {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) return { response: fail(415, 'Send JSON.') };
  if (Number(request.headers.get('content-length')) > MAX_BODY) return { response: fail(413, 'That is too large.') };
  const text = await request.text();
  if (byteLength(text) > MAX_BODY) return { response: fail(413, 'That is too large.') };
  try { return { value: JSON.parse(text) }; } catch { return { response: fail(400, 'That is not JSON.') }; }
}

/** @param {Request} request @returns {string} the address of the client as the platform reports it, or '' */
export function clientAddress(request) {
  return request.headers.get('x-real-ip') ?? request.headers.get('x-forwarded-for')?.split(',')[0].trim() ?? '';
}
