import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, 'data');

let ephemeralDevSecret = null;

export function isProd() {
  if (process.env.VERCEL_ENV) {
    return process.env.VERCEL_ENV !== 'development';
  }
  return process.env.NODE_ENV === 'production';
}

export function getSecret() {
  const secret = process.env.AKASHA_SESSION_SECRET;
  if (secret && secret.length >= 16) return secret;
  if (isProd()) {
    throw new Error('AKASHA_SESSION_SECRET no está configurado en el entorno.');
  }
  if (!ephemeralDevSecret) {
    ephemeralDevSecret = crypto.randomBytes(32).toString('hex');
  }
  return ephemeralDevSecret;
}

export function isHttpsRequest(req) {
  if (!req) return isProd();
  const proto = String(req.headers?.['x-forwarded-proto'] || '')
    .split(',')[0]
    .trim()
    .toLowerCase();
  if (proto) return proto === 'https';
  if (req.socket?.encrypted) return true;
  const host = String(req.headers?.host || '').toLowerCase();
  const isLocalHost =
    host === 'localhost' ||
    host.startsWith('localhost:') ||
    host === '127.0.0.1' ||
    host.startsWith('127.0.0.1:') ||
    host.startsWith('[::1]');
  if (isLocalHost) return false;
  return isProd();
}

export function readServerData(filename) {
  const baseDir = process.env.AKASHA_DATA_DIR || DATA_DIR;
  const fullPath = path.join(baseDir, filename);
  return JSON.parse(fs.readFileSync(fullPath, 'utf8'));
}

export function hashScryptPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const key = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${key}`;
}

export function verifyScryptPassword(password, stored) {
  if (typeof password !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split(':');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, expectedHex] = parts;
  const expected = Buffer.from(expectedHex, 'hex');
  const derived = crypto.scryptSync(password, salt, expected.length);
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function hmacBase64Url(input, secret) {
  return crypto.createHmac('sha256', secret).update(input).digest('base64url');
}

export function signToken(payload, ttlSeconds) {
  const body = { ...payload };
  if (ttlSeconds) body.exp = Math.floor(Date.now() / 1000) + ttlSeconds;
  const encoded = Buffer.from(JSON.stringify(body), 'utf8').toString('base64url');
  const sig = hmacBase64Url(encoded, getSecret());
  return `${encoded}.${sig}`;
}

export function verifyToken(token) {
  if (typeof token !== 'string') return null;
  const dot = token.indexOf('.');
  if (dot <= 0) return null;
  const encoded = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  const expected = hmacBase64Url(encoded, getSecret());
  const a = Buffer.from(sig, 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
  try {
    const payload = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf8'));
    if (payload.exp && payload.exp < Math.floor(Date.now() / 1000)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function parseCookies(req) {
  const header = req.headers?.cookie || '';
  const out = {};
  for (const part of header.split(';')) {
    const eq = part.indexOf('=');
    if (eq === -1) continue;
    const k = part.slice(0, eq).trim();
    const v = part.slice(eq + 1).trim();
    if (k) out[k] = decodeURIComponent(v);
  }
  return out;
}

export function serializeCookie(
  name,
  value,
  { maxAge, httpOnly = true, sameSite = 'Lax', path: p = '/', req = null, secure } = {},
) {
  const parts = [`${name}=${encodeURIComponent(value)}`, `Path=${p}`, `SameSite=${sameSite}`];
  if (httpOnly) parts.push('HttpOnly');
  const useSecure = typeof secure === 'boolean' ? secure : isHttpsRequest(req);
  if (useSecure) parts.push('Secure');
  if (typeof maxAge === 'number') parts.push(`Max-Age=${maxAge}`);
  return parts.join('; ');
}

export function appendSetCookie(res, cookieStr) {
  const prev = res.getHeader('Set-Cookie');
  if (!prev) {
    res.setHeader('Set-Cookie', [cookieStr]);
  } else if (Array.isArray(prev)) {
    res.setHeader('Set-Cookie', [...prev, cookieStr]);
  } else {
    res.setHeader('Set-Cookie', [String(prev), cookieStr]);
  }
}

export function sendJson(res, status, data) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(data));
}

export async function readJsonBody(req, maxBytes = 16384) {
  if (req.body && typeof req.body === 'object') return req.body;
  if (typeof req.body === 'string') return JSON.parse(req.body);
  const chunks = [];
  let total = 0;
  for await (const chunk of req) {
    total += chunk.length;
    if (total > maxBytes) throw new Error('PAYLOAD_TOO_LARGE');
    chunks.push(chunk);
  }
  const raw = Buffer.concat(chunks).toString('utf8').trim();
  if (!raw) return {};
  return JSON.parse(raw);
}

export function normalizeRole(rol) {
  return rol === 'staff' ? 'staff' : 'participante';
}

export function isStaff(session) {
  return session?.rol === 'staff';
}

export function getSession(req) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies.akasha_session);
  if (!payload?.usuario) return null;
  return { ...payload, rol: normalizeRole(payload.rol) };
}

export function normalizeKey(input) {
  return String(input || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .toUpperCase();
}

export function safeTextEqual(a, b) {
  const ba = Buffer.from(String(a), 'utf8');
  const bb = Buffer.from(String(b), 'utf8');
  if (ba.length !== bb.length) return false;
  return crypto.timingSafeEqual(ba, bb);
}

export function createTicketCode({ usuario, faccion, issuedAtUtc, verdictDigest }) {
  const raw = `${usuario}|${faccion}|${issuedAtUtc}|${verdictDigest}`;
  const hex = crypto.createHmac('sha256', getSecret()).update(raw).digest('hex').toUpperCase();
  return `AK-${hex.slice(0, 4)}-${hex.slice(4, 8)}-${hex.slice(8, 12)}`;
}

// shortcut: in-memory login backoff resets across serverless cold starts (accepted in Q17);
// upgrade to Vercel KV/Upstash if cross-instance rate limiting is ever needed.
const loginAttempts = new Map();

export function getClientKey(req, usuario = '') {
  const fwd = req.headers?.['x-forwarded-for'];
  const ip = (Array.isArray(fwd) ? fwd[0] : String(fwd || '')).split(',')[0].trim() || req.socket?.remoteAddress || 'local';
  return `${ip}::${String(usuario).toLowerCase()}`;
}

export function checkLoginBackoff(key) {
  const rec = loginAttempts.get(key);
  if (!rec) return 0;
  const remainingMs = rec.until - Date.now();
  return remainingMs > 0 ? Math.ceil(remainingMs / 1000) : 0;
}

export function recordLoginFailure(key) {
  const prev = loginAttempts.get(key) || { count: 0, until: 0 };
  const count = prev.count + 1;
  const delaySec = count <= 2 ? 0 : Math.min(60, 2 ** (count - 2) * 3);
  loginAttempts.set(key, { count, until: Date.now() + delaySec * 1000 });
  return delaySec;
}

export function clearLoginFailures(key) {
  loginAttempts.delete(key);
}
