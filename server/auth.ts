import crypto from 'crypto';
import type { NextFunction, Request, Response } from 'express';
import { getSetting, setSetting } from './db.ts';

const EPHEMERAL_SECRET = crypto.randomBytes(32).toString('hex');

function getSessionSecret(): string {
  return process.env.SESSION_SECRET || EPHEMERAL_SECRET;
}

export type StaffRole = 'admin' | 'housekeeping';

export interface AuthTokenPayload {
  role: StaffRole;
  iat: number;
  exp: number;
}

export interface AuthenticatedRequest extends Request {
  staff?: AuthTokenPayload;
}

export function hashSecret(secret: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifySecretHash(secret: string, storedHash: string): boolean {
  const parts = storedHash.split(':');
  if (parts.length !== 2) return false;
  const [salt, expectedHex] = parts;
  const actualBuf = crypto.scryptSync(secret, salt, 64);
  const expectedBuf = Buffer.from(expectedHex, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return crypto.timingSafeEqual(actualBuf, expectedBuf);
}

export function signToken(role: StaffRole): string {
  const now = Math.floor(Date.now() / 1000);
  const payload: AuthTokenPayload = {
    role,
    iat: now,
    exp: now + 60 * 60 * 12, // 12 hours
  };
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  const sig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  return `${body}.${sig}`;
}

export function verifyToken(token: string): AuthTokenPayload | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [body, sig] = parts;
  const expectedSig = crypto
    .createHmac('sha256', getSessionSecret())
    .update(body)
    .digest('base64url');
  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length) return null;
  if (!crypto.timingSafeEqual(sigBuf, expectedBuf)) return null;

  try {
    const parsed = JSON.parse(
      Buffer.from(body, 'base64url').toString('utf8')
    ) as AuthTokenPayload;
    if (!parsed.role || !parsed.exp) return null;
    if (Math.floor(Date.now() / 1000) > parsed.exp) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function isAdminConfigured(): boolean {
  if (process.env.ADMIN_PASSWORD && process.env.ADMIN_PASSWORD.trim().length > 0) {
    return true;
  }
  return getSetting('admin_password_hash', '').length > 0;
}

export function isHousekeepingConfigured(): boolean {
  if (
    process.env.HOUSEKEEPING_PIN &&
    process.env.HOUSEKEEPING_PIN.trim().length > 0
  ) {
    return true;
  }
  return getSetting('housekeeping_pin_hash', '').length > 0;
}

export function validateAdminPassword(input: string): boolean {
  const envPass = process.env.ADMIN_PASSWORD?.trim();
  if (envPass && envPass.length > 0) {
    const a = Buffer.from(input);
    const b = Buffer.from(envPass);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const stored = getSetting('admin_password_hash', '');
  if (!stored) return false;
  return verifySecretHash(input, stored);
}

export function validateHousekeepingPin(input: string): boolean {
  const envPin = process.env.HOUSEKEEPING_PIN?.trim();
  if (envPin && envPin.length > 0) {
    const a = Buffer.from(input);
    const b = Buffer.from(envPin);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
  }
  const stored = getSetting('housekeeping_pin_hash', '');
  if (!stored) return false;
  return verifySecretHash(input, stored);
}

export function saveInitialCredentials(
  adminPassword: string,
  housekeepingPin: string
): boolean {
  if (isAdminConfigured()) return false;
  setSetting('admin_password_hash', hashSecret(adminPassword));
  if (housekeepingPin.trim().length >= 4) {
    setSetting('housekeeping_pin_hash', hashSecret(housekeepingPin.trim()));
  }
  return true;
}

export function requireRole(allowedRoles: StaffRole[]) {
  return (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required' });
      return;
    }
    const token = authHeader.slice('Bearer '.length).trim();
    const payload = verifyToken(token);
    if (!payload || !allowedRoles.includes(payload.role)) {
      res.status(403).json({ error: 'Insufficient permissions' });
      return;
    }
    req.staff = payload;
    next();
  };
}
