// GET /api/config: whether accounts are on, and the public Google client id.
import { app } from './_lib/instance.js';

export default { fetch: (request) => app.config(request) };
