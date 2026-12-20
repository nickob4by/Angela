import { createClient } from '@libsql/client/web';
import { createApp } from './app.js';
import { initSchema } from './schema.js';
import { seedDefaults } from './seed.js';
import { createDbProofStorage } from './turso-storage.js';

export interface Env {
  DATABASE_URL: string;
  DATABASE_AUTH_TOKEN: string;
  ADMIN_PASSWORD: string;
  ASSETS: { fetch(request: Request): Promise<Response> };
}

let initialized = false;

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      const db = createClient({
        url: env.DATABASE_URL,
        authToken: env.DATABASE_AUTH_TOKEN,
      });

      if (!initialized) {
        await initSchema(db);
        await seedDefaults(db);
        initialized = true;
      }

      const storage = createDbProofStorage(db);
      const app = createApp({
        db,
        storage,
        adminPassword: env.ADMIN_PASSWORD || 'admin123',
      });
      return app.fetch(request);
    }

    return env.ASSETS.fetch(request);
  },
};
