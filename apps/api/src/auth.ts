import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import type { Client } from '@libsql/client';
import type { Context } from 'hono';
import { getCookie } from 'hono/cookie';

export const ADMIN_SESSION_COOKIE = 'ella_admin_session';
const SESSION_TTL_HOURS = 24 * 7;
const ADMIN_PASS_SETTING_KEY = 'admin_password_hash';

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const derived = scryptSync(password, salt, 32).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

export function verifyPasswordHash(password: string, stored: string): boolean {
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, hex] = parts;
  const expected = Buffer.from(hex, 'hex');
  const actual = scryptSync(password, salt, expected.length);
  if (actual.length !== expected.length) return false;
  return timingSafeEqual(actual, expected);
}

export async function verifyAdminPassword(
  db: Client,
  provided: string,
  envFallback: string,
): Promise<boolean> {
  const res = await db.execute({
    sql: `SELECT value FROM app_settings WHERE key = ?`,
    args: [ADMIN_PASS_SETTING_KEY],
  });
  const stored = res.rows[0]?.value ? String(res.rows[0].value) : null;
  if (stored) {
    return verifyPasswordHash(provided, stored);
  }
  return safeComparePassword(provided, envFallback);
}

export async function setAdminPassword(db: Client, newPassword: string): Promise<void> {
  const hashed = hashPassword(newPassword);
  await db.execute({
    sql: `INSERT INTO app_settings (key, value, updated_at)
          VALUES (?, ?, datetime('now'))
          ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')`,
    args: [ADMIN_PASS_SETTING_KEY, hashed],
  });
}

export function safeComparePassword(provided: string, expected: string): boolean {
  const a = Buffer.from(provided, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export async function createAdminSession(db: Client): Promise<{ token: string; expiresAt: string }> {
  const token = randomBytes(32).toString('hex');
  const expiresAt = new Date(Date.now() + SESSION_TTL_HOURS * 3600 * 1000).toISOString();
  await db.execute({
    sql: `INSERT INTO admin_sessions (token, expires_at) VALUES (?, ?)`,
    args: [token, expiresAt],
  });
  return { token, expiresAt };
}

export async function deleteAdminSession(db: Client, token: string): Promise<void> {
  await db.execute({
    sql: `DELETE FROM admin_sessions WHERE token = ?`,
    args: [token],
  });
}

export function extractSessionToken(c: Context): string | null {
  const authHeader = c.req.header('authorization');
  if (authHeader?.toLowerCase().startsWith('bearer ')) {
    const bearer = authHeader.slice(7).trim();
    if (bearer) return bearer;
  }
  const cookieToken = getCookie(c, ADMIN_SESSION_COOKIE);
  return cookieToken ?? null;
}

export async function isValidAdminSession(db: Client, token: string | null): Promise<boolean> {
  if (!token) return false;
  const res = await db.execute({
    sql: `SELECT expires_at FROM admin_sessions WHERE token = ?`,
    args: [token],
  });
  const row = res.rows[0];
  if (!row) return false;
  if (new Date(String(row.expires_at)).getTime() <= Date.now()) {
    await deleteAdminSession(db, token);
    return false;
  }
  return true;
}
