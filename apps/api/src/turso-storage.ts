import type { Client } from '@libsql/client';
import { isSafeProofKey, type ProofStorage } from './storage.js';

function uint8ToBase64(bytes: Uint8Array): string {
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

function base64ToUint8(b64: string): Uint8Array {
  const binary = atob(b64);
  const out = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    out[i] = binary.charCodeAt(i);
  }
  return out;
}

export function createDbProofStorage(db: Client): ProofStorage {
  return {
    async save(key: string, data: Uint8Array, contentType: string): Promise<void> {
      if (!isSafeProofKey(key)) throw new Error('Invalid proof key');
      await db.execute({
        sql: `INSERT INTO app_blobs (key, content_type, data_base64)
              VALUES (?, ?, ?)
              ON CONFLICT(key) DO UPDATE SET content_type = excluded.content_type, data_base64 = excluded.data_base64`,
        args: [key, contentType, uint8ToBase64(data)],
      });
    },
    async get(key: string): Promise<{ data: Uint8Array; contentType: string } | null> {
      if (!isSafeProofKey(key)) return null;
      const res = await db.execute({
        sql: `SELECT content_type, data_base64 FROM app_blobs WHERE key = ?`,
        args: [key],
      });
      const row = res.rows[0];
      if (!row) return null;
      return {
        contentType: String(row.content_type),
        data: base64ToUint8(String(row.data_base64)),
      };
    },
    async delete(key: string): Promise<void> {
      if (!isSafeProofKey(key)) return;
      await db.execute({ sql: `DELETE FROM app_blobs WHERE key = ?`, args: [key] });
    },
  };
}
