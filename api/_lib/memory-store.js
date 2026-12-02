// A store in memory with the commands of redis.js. For the local server and the tests.

/**
 * @param {() => number} [now] the clock in ms
 * @returns {import('./redis.js').Store & { size: () => number, keys: () => string[] }} `keys` and `size` let a test look inside
 */
export function createMemoryStore(now = Date.now) {
  const values = new Map();
  const counts = new Map();
  return {
    async get(key) { return values.get(key) ?? null; },
    async set(key, value) { values.set(key, value); },
    async del(key) { values.delete(key); },
    async hit(key, windowSecs) {
      const open = counts.get(key);
      const entry = open && open.until > now() ? open : { n: 0, until: now() + windowSecs * 1000 };
      entry.n++;
      counts.set(key, entry);
      return entry.n;
    },
    size: () => values.size,
    keys: () => [...values.keys()],
  };
}
