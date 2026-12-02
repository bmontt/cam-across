// The endpoints bound to the real environment: Upstash Redis and Google. One instance per function process.
import { createApp } from './app.js';

/** The handlers that api/config.js, api/session.js and api/progress.js export. */
export const app = createApp();
