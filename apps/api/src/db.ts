import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { createClient, type Client } from '@libsql/client';

export function createDb(
  url: string = process.env.DATABASE_URL ?? 'file:./data/local.db',
  authToken?: string,
): Client {
  if (url.startsWith('file:') && url !== 'file::memory:') {
    const filePath = url.slice('file:'.length);
    mkdirSync(dirname(filePath), { recursive: true });
  }

  return createClient({
    url,
    authToken: authToken ?? (process.env.DATABASE_AUTH_TOKEN || undefined),
  });
}
