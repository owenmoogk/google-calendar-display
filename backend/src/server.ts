import { serve } from '@hono/node-server';
import { join } from 'node:path';

import { createApp } from './app';
import { createSessionTools } from './auth/middleware';
import { SessionStore } from './auth/sessions';
import { APP_VERSION, loadConfig } from './config';

const config = loadConfig();
// The only state: who is signed in, and their Google tokens (encrypted).
const sessions = await SessionStore.open(
  join(config.dataDir, 'sessions.enc'),
  config.sessionKey
);
const tools = createSessionTools(config, sessions);

const app = createApp({ config, sessions, tools });

const server = serve(
  { fetch: app.fetch, port: config.port, hostname: config.host },
  () => {
    console.log(
      `google-calendar-display backend ${APP_VERSION} on http://${config.host}:${String(config.port)}` +
        (config.devLogin ? ' (DEV_LOGIN)' : '')
    );
  }
);

const shutdown = () => {
  server.close();
  void sessions.flush().then(() => process.exit(0));
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
