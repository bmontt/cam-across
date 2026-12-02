// Bytes and text: base64url (the form of a token) and hex (the form of a key). Web APIs only.

const enc = new TextEncoder();
const dec = new TextDecoder();

/** @param {string} text @returns {Uint8Array} the UTF-8 bytes */
export const utf8 = (text) => enc.encode(text);

/** @param {Uint8Array|ArrayBuffer} bytes @returns {string} base64url, no padding */
export function toBase64Url(bytes) {
  const binary = String.fromCharCode(...(bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes)));
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

/**
 * @param {string} text base64url
 * @returns {Uint8Array} the bytes
 * @throws {Error} when the text is not base64url
 */
export function fromBase64Url(text) {
  if (!/^[A-Za-z0-9_-]*$/.test(text)) throw new Error('not base64url');
  const binary = atob(text.replaceAll('-', '+').replaceAll('_', '/'));
  return Uint8Array.from(binary, (c) => c.charCodeAt(0));
}

/** @param {string} text base64url of UTF-8 text @returns {string} the text */
export const fromBase64UrlText = (text) => dec.decode(fromBase64Url(text));

/** @param {string} text @returns {number} its length in UTF-8 bytes */
export const byteLength = (text) => enc.encode(text).length;

/** @param {string} text @returns {Promise<string>} the SHA-256 of the text, as hex */
export async function sha256Hex(text) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', enc.encode(text)));
  return Array.from(digest, (b) => b.toString(16).padStart(2, '0')).join('');
}
