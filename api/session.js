// GET, POST and DELETE /api/session: who is signed in; sign in with a Google credential; sign out.
import { app } from './_lib/instance.js';

export default { fetch: (request) => app.session(request) };
