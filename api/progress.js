// GET, PUT and DELETE /api/progress: this person's stored progress; merge a copy into it; delete it.
import { app } from './_lib/instance.js';

export default { fetch: (request) => app.progress(request) };
