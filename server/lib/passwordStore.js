import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';

const scryptAsync = promisify(crypto.scrypt);
const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', 'data');
const SALT_BYTES = 16;
const HASH_BYTES = 64;
const HEX_RE = /^[0-9a-f]+$/i;

function createAlreadyRegisteredError() {
  const err = new Error('Esta cuenta ya tiene una contraseña registrada.');
  err.code = 'ALREADY_REGISTERED';
  return err;
}

export async function hashPassword(plain) {
  if (typeof plain !== 'string' || !plain.length) {
    throw new Error('La contraseña debe ser una cadena no vacía.');
  }
  const saltHex = crypto.randomBytes(SALT_BYTES).toString('hex');
  const derived = await scryptAsync(plain, saltHex, HASH_BYTES);
  return `${saltHex}:${derived.toString('hex')}`;
}

export async function verifyPassword(plain, stored) {
  if (typeof plain !== 'string' || typeof stored !== 'string') return false;
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [saltHex, hashHex] = parts;
  if (!saltHex || !hashHex || hashHex.length % 2 !== 0) return false;
  if (!HEX_RE.test(saltHex) || !HEX_RE.test(hashHex)) return false;

  const expected = Buffer.from(hashHex, 'hex');
  if (!expected.length) return false;

  const derived = await scryptAsync(plain, saltHex, expected.length);
  if (derived.length !== expected.length) return false;
  return crypto.timingSafeEqual(derived, expected);
}

export function isGasConfigured() {
  return Boolean(
    String(process.env.AKASHA_GAS_URL || '').trim() &&
      String(process.env.AKASHA_GAS_SECRET || '').trim(),
  );
}

export function getLocalStorePath() {
  const baseDir = process.env.AKASHA_DATA_DIR || DEFAULT_DATA_DIR;
  return path.join(baseDir, 'passwords.local.json');
}

function readLocalStore() {
  const filePath = getLocalStorePath();
  if (!fs.existsSync(filePath)) return Object.create(null);
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return Object.create(null);
  const parsed = JSON.parse(raw);
  const out = Object.create(null);
  if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
    for (const [k, v] of Object.entries(parsed)) {
      if (typeof v === 'string' && v.length > 0) out[k] = v;
    }
  }
  return out;
}

// ponytail: local JSON store is single-process dev-only without file locks;
// production persists via Google Apps Script (AKASHA_GAS_URL + AKASHA_GAS_SECRET).
function writeLocalStore(store) {
  const filePath = getLocalStorePath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  const plain = {};
  for (const key of Object.keys(store)) {
    plain[key] = store[key];
  }
  fs.writeFileSync(filePath, `${JSON.stringify(plain, null, 2)}\n`, 'utf8');
}

async function callGas(action, payload = {}) {
  const url = String(process.env.AKASHA_GAS_URL || '').trim();
  const secret = String(process.env.AKASHA_GAS_SECRET || '').trim();
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, action, ...payload }),
  });

  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Respuesta inválida del servicio de contraseñas.');
    }
  }

  const errCode = data?.code || data?.error;
  if (errCode === 'ALREADY_REGISTERED') {
    throw createAlreadyRegisteredError();
  }

  if (!res.ok || data?.ok === false) {
    const err = new Error(
      typeof data?.error === 'string' && data.error
        ? data.error
        : 'Error al comunicarse con el servicio de contraseñas.',
    );
    if (typeof errCode === 'string') err.code = errCode;
    throw err;
  }

  return data;
}

export async function getPassword(usuario) {
  if (isGasConfigured()) {
    const data = await callGas('get', { usuario });
    const hash = typeof data?.hash === 'string' && data.hash.length > 0 ? data.hash : null;
    return {
      hasPassword: Boolean(data?.hasPassword || hash),
      hash,
    };
  }

  const store = readLocalStore();
  const hash = Object.prototype.hasOwnProperty.call(store, usuario) ? store[usuario] : null;
  return {
    hasPassword: Boolean(hash),
    hash,
  };
}

export async function registerPassword(usuario, hash) {
  if (isGasConfigured()) {
    await callGas('register', { usuario, hash });
    return { ok: true };
  }

  const store = readLocalStore();
  if (Object.prototype.hasOwnProperty.call(store, usuario) && store[usuario]) {
    throw createAlreadyRegisteredError();
  }
  store[usuario] = hash;
  writeLocalStore(store);
  return { ok: true };
}

export async function resetPassword(usuario) {
  if (isGasConfigured()) {
    await callGas('reset', { usuario });
    return { ok: true };
  }

  const store = readLocalStore();
  if (Object.prototype.hasOwnProperty.call(store, usuario)) {
    delete store[usuario];
    writeLocalStore(store);
  }
  return { ok: true };
}

export async function listClaimed() {
  if (isGasConfigured()) {
    const data = await callGas('list_claimed');
    return Array.isArray(data?.claimed) ? data.claimed.map(String) : [];
  }

  const store = readLocalStore();
  return Object.keys(store).filter((u) => Boolean(store[u]));
}
