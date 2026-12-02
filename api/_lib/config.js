// What the function reads from its environment, and the puzzle range a document may hold.
import { addDays } from '../../public/js/dates.js';
import site from '../../data/config.json' with { type: 'json' };

/** The first and the last puzzle date. */
export const RANGE = { first: site.launch, last: addDays(site.launch, site.days - 1) };

/** The shortest session secret that is accepted, in characters. */
const MIN_SECRET = 32;

/**
 * The settings in an environment: GOOGLE_CLIENT_ID, SESSION_SECRET and the Upstash Redis REST pair
 * (KV_REST_API_URL and KV_REST_API_TOKEN, or UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN).
 * @param {Record<string, string|undefined>} env
 * @returns {{ clientId: string, secret: string, redis: { url: string, token: string }|null }} an unset or too short value is an empty string; `redis` is null unless both parts are set
 */
export function readConfig(env) {
  const url = env.KV_REST_API_URL || env.UPSTASH_REDIS_REST_URL || '';
  const token = env.KV_REST_API_TOKEN || env.UPSTASH_REDIS_REST_TOKEN || '';
  const secret = env.SESSION_SECRET || '';
  return {
    clientId: env.GOOGLE_CLIENT_ID || '',
    secret: secret.length >= MIN_SECRET ? secret : '',
    redis: url && token ? { url, token } : null,
  };
}
