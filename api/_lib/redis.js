// Upstash Redis over its REST interface: one JSON command per request, through fetch.

const TIMEOUT_MS = 5000;

/**
 * @typedef {object} Store the few commands the API needs
 * @property {(key: string) => Promise<string|null>} get
 * @property {(key: string, value: string) => Promise<void>} set
 * @property {(key: string) => Promise<void>} del
 * @property {(key: string, windowSecs: number) => Promise<number>} hit count one use of `key` in a window that starts with the first use; returns the count so far
 */

/**
 * @param {{ url: string, token: string, fetchImpl?: typeof fetch }} options the REST address and token of the database
 * @returns {Store}
 */
export function createRedis({ url, token, fetchImpl = fetch }) {
  const base = url.replace(/\/$/, '');
  async function post(path, body) {
    const res = await fetchImpl(base + path, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!res.ok) throw new Error(`the store answered ${res.status}`);
    return res.json();
  }
  return {
    async get(key) { return (await post('', ['GET', key])).result ?? null; },
    async set(key, value) { await post('', ['SET', key, value]); },
    async del(key) { await post('', ['DEL', key]); },
    async hit(key, windowSecs) {
      const [count, expiry] = await post('/pipeline', [['INCR', key], ['EXPIRE', key, windowSecs, 'NX']]);
      if (count.error || expiry.error) throw new Error('the store refused a count');
      return count.result;
    },
  };
}
