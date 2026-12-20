import { serve } from '@hono/node-server';
import dotenv from 'dotenv';
import { resolve } from 'node:path';
import { createApp } from './app.js';
import { createDb } from './db.js';
import { initSchema } from './schema.js';
import { seedDefaults } from './seed.js';
import { createLocalProofStorage } from './storage.js';

// Load root .env when started from workspace root or apps/api
dotenv.config({ path: resolve(process.cwd(), '.env') });
dotenv.config({ path: resolve(process.cwd(), '../../.env') });

const port = Number(process.env.PORT ?? 3001);
const dbUrl = process.env.DATABASE_URL ?? 'file:./data/local.db';
const uploadDir = process.env.UPLOAD_DIR ?? './data/uploads';
const adminPassword = process.env.ADMIN_PASSWORD ?? 'change-me-local';

const db = createDb(dbUrl);
await initSchema(db);
await seedDefaults(db);

const storage = createLocalProofStorage(uploadDir);
const app = createApp({ db, storage, adminPassword });

serve({ fetch: app.fetch, port }, (info) => {
  console.log(`API running on http://localhost:${info.port}`);
});
