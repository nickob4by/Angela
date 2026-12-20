import { mkdir, readFile, unlink, writeFile } from 'node:fs/promises';
import { extname, join, resolve } from 'node:path';

export interface ProofStorage {
  save(key: string, data: Uint8Array, contentType: string): Promise<void>;
  get(key: string): Promise<{ data: Uint8Array; contentType: string } | null>;
  delete(key: string): Promise<void>;
}

const SAFE_KEY_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]*\.(jpg|jpeg|png|webp)$/;

const CONTENT_TYPES: Record<string, string> = {
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
};

export function isSafeProofKey(key: string): boolean {
  return SAFE_KEY_PATTERN.test(key);
}

export function createLocalProofStorage(baseDir: string): ProofStorage {
  const root = resolve(baseDir);

  function resolveSafePath(key: string): string {
    if (!isSafeProofKey(key)) {
      throw new Error('Invalid proof key');
    }
    const target = resolve(join(root, key));
    if (!target.startsWith(`${root}/`)) {
      throw new Error('Invalid proof key');
    }
    return target;
  }

  return {
    async save(key: string, data: Uint8Array): Promise<void> {
      const target = resolveSafePath(key);
      await mkdir(root, { recursive: true });
      await writeFile(target, data);
    },
    async get(key: string): Promise<{ data: Uint8Array; contentType: string } | null> {
      if (!isSafeProofKey(key)) return null;
      const target = resolveSafePath(key);
      try {
        const buffer = await readFile(target);
        const contentType = CONTENT_TYPES[extname(key).toLowerCase()] ?? 'application/octet-stream';
        return { data: new Uint8Array(buffer), contentType };
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException)?.code === 'ENOENT') {
          return null;
        }
        throw err;
      }
    },
    async delete(key: string): Promise<void> {
      if (!isSafeProofKey(key)) return;
      const target = resolveSafePath(key);
      try {
        await unlink(target);
      } catch (err: unknown) {
        if ((err as NodeJS.ErrnoException)?.code !== 'ENOENT') {
          throw err;
        }
      }
    },
  };
}
