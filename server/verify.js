import assert from 'node:assert/strict';
import fs from 'node:fs';
import { Readable } from 'node:stream';
import loginHandler from '../api/auth/login.js';
import logoutHandler from '../api/auth/logout.js';
import sessionHandler from '../api/auth/session.js';
import closeHandler from '../api/case/close.js';
import stateHandler from '../api/case/state.js';
import unlockHandler from '../api/case/unlock.js';
import {
  caesarAllShifts,
  decodeBase64,
  decodeBinary,
  decodeBraille,
  decodeMorse,
  dotsToBrailleChar,
  encodeBase64,
  encodeBinary,
  encodeBraille,
  encodeMorse,
  shiftCaesar,
} from '../src/modules/decodificador/codec.js';
import { hashScryptPassword, signToken, verifyScryptPassword, verifyToken } from './lib.js';

// 1. Decoder checks (including actual 0.png EXIF binary & Morse payloads)
assert.equal(decodeBase64(encodeBase64('Taller Akasha 2032').output).output, 'Taller Akasha 2032');
assert.equal(decodeBase64('***no-base64***').ok, false);

assert.equal(shiftCaesar('Ñdqgú KROD', 3, true).output, 'Ñandú HOLA');
assert.equal(caesarAllShifts('KROD').find((r) => r.shift === 3).output, 'HOLA');

assert.equal(
  decodeMorse('.-. . ...- .. ... .- .-. / .--. . .-. .. -- . - .-. ---').output,
  'REVISAR PERIMETRO',
);
assert.equal(decodeMorse(encodeMorse('SECTOR NORTE').output).output, 'SECTOR NORTE');

assert.equal(
  decodeBinary(
    '01010010 01000101 01010110 01001001 01010011 01000001 01010010 00100000 01010000 01000101 01010010 01001001 01001101 01000101 01010100 01010010 01001111',
  ).output,
  'REVISAR PERIMETRO',
);
assert.equal(decodeBinary(encodeBinary('AKASHA').output).output, 'AKASHA');
assert.equal(decodeBinary('1010').ok, false);

assert.equal(dotsToBrailleChar([1, 2, 4, 5, 6]), '\u283b');
assert.equal(decodeBraille(encodeBraille('Ñoño 2032').output).output, 'Ñoño 2032');

// 2. Crypto checks
const h = hashScryptPassword('FirefliesGaming2032_104');
assert.equal(verifyScryptPassword('FirefliesGaming2032_104', h), true);
assert.equal(verifyScryptPassword('FirefliesGaming2032_999', h), false);

const tok = signToken({ usuario: 'FirefliesGaming2032' }, 60);
assert.equal(verifyToken(tok)?.usuario, 'FirefliesGaming2032');
assert.equal(verifyToken(tok.slice(0, -2) + 'xx'), null);

// 3. Preserve 0.png EXIF chunk check
const png0 = fs.readFileSync('public/assets/evidencias/0.png');
assert.ok(png0.includes(Buffer.from('eXIf')), '0.png must keep its eXIf chunk');

// 4. End-to-end serverless handler flow (login -> state -> unlock -> cooldown -> ticket -> logout)
const jar = new Map();

function cookieHeader() {
  return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
}

async function callHandler(handler, { method = 'GET', body = null } = {}) {
  const payload = body ? JSON.stringify(body) : '';
  const req = Readable.from(payload ? [Buffer.from(payload, 'utf8')] : []);
  req.method = method;
  req.headers = {
    'content-type': 'application/json',
    ...(jar.size ? { cookie: cookieHeader() } : {}),
  };
  req.socket = { remoteAddress: '127.0.0.1' };

  const headers = new Map();
  let text = '';
  const res = {
    statusCode: 200,
    setHeader(k, v) {
      headers.set(k.toLowerCase(), v);
    },
    getHeader(k) {
      return headers.get(k.toLowerCase());
    },
    end(chunk = '') {
      text += String(chunk);
    },
  };

  await handler(req, res);

  const setCookies = headers.get('set-cookie') || [];
  const list = Array.isArray(setCookies) ? setCookies : [setCookies];
  for (const raw of list) {
    const [pair] = raw.split(';');
    const eq = pair.indexOf('=');
    const name = pair.slice(0, eq).trim();
    const val = pair.slice(eq + 1).trim();
    if (/Max-Age=0/i.test(raw)) jar.delete(name);
    else jar.set(name, val);
  }

  return { status: res.statusCode, text, json: text ? JSON.parse(text) : null, setCookies: list };
}

// Unauthenticated session & state fail closed
assert.equal((await callHandler(sessionHandler)).status, 401);
assert.equal((await callHandler(stateHandler)).status, 401);

// Bad login fails
const badLogin = await callHandler(loginHandler, {
  method: 'POST',
  body: { usuario: 'FirefliesGaming2032', password: 'FirefliesGaming2032_000' },
});
assert.equal(badLogin.status, 401);

// Valid login sets HttpOnly cookie and returns minimal public profile (no hash)
const goodLogin = await callHandler(loginHandler, {
  method: 'POST',
  body: { usuario: 'FirefliesGaming2032', password: 'FirefliesGaming2032_104' },
});
assert.equal(goodLogin.status, 200);
assert.equal(goodLogin.json.user.faccion, 'Fireflies');
assert.equal('hash' in goodLogin.json.user, false);
assert.ok(jar.has('akasha_session'));
assert.ok(goodLogin.setCookies.some((c) => /HttpOnly/i.test(c) && /SameSite=Lax/i.test(c)));

// Session endpoint confirms active user
const sess = await callHandler(sessionHandler);
assert.equal(sess.status, 200);
assert.equal(sess.json.user.usuario, 'FirefliesGaming2032');

// Initial state hides subphase 2/3 content and unlock keys
const st1 = await callHandler(stateHandler);
assert.equal(st1.status, 200);
assert.equal(st1.json.unlockedSubphases.length, 1);
assert.equal(st1.json.allUnlocked, false);
assert.equal(st1.text.includes('REVISAR PERIMETRO'), false);
assert.equal(st1.text.includes('ev-sello-muelle'), false);

// Premature closure rejected
const earlyClose = await callHandler(closeHandler, {
  method: 'POST',
  body: { suspectId: 'sosp-c', nodeIds: ['ev-chaleco-norte', 'ev-sello-muelle'] },
});
assert.equal(earlyClose.status, 403);

// Wrong unlock rejected; sequential unlocks succeed
const badUnlock = await callHandler(unlockHandler, {
  method: 'POST',
  body: { key: 'CLAVE EQUIVOCADA' },
});
assert.equal(badUnlock.status, 400);

const u2 = await callHandler(unlockHandler, {
  method: 'POST',
  body: { key: 'revisar perímetro' },
});
assert.equal(u2.status, 200);
assert.equal(u2.json.state.unlockedSubphases.length, 2);

const u3 = await callHandler(unlockHandler, {
  method: 'POST',
  body: { key: 'SECTOR NORTE' },
});
assert.equal(u3.status, 200);
assert.equal(u3.json.state.allUnlocked, true);

// Wrong closure sets signed HttpOnly cooldown cookie and blocks immediate retry
const badClose = await callHandler(closeHandler, {
  method: 'POST',
  body: { suspectId: 'sosp-a', nodeIds: ['ev-chaleco-norte'] },
});
assert.equal(badClose.status, 400);
assert.ok(jar.has('akasha_close_cd'));
assert.ok(badClose.setCookies.some((c) => c.startsWith('akasha_close_cd=') && /HttpOnly/i.test(c)));

const throttled = await callHandler(closeHandler, {
  method: 'POST',
  body: { suspectId: 'sosp-c', nodeIds: ['ev-chaleco-norte', 'ev-sello-muelle'] },
});
assert.equal(throttled.status, 429);

// Valid closure after cooldown issues signed ticket code
jar.delete('akasha_close_cd');
const okClose = await callHandler(closeHandler, {
  method: 'POST',
  body: {
    suspectId: 'sosp-c',
    nodeIds: ['ev-sello-muelle', 'ev-chaleco-norte'],
    justification: 'Coincide la ruta del lindero norte con el precinto.',
  },
});
assert.equal(okClose.status, 200);
assert.match(okClose.json.ticket.code, /^AK-[0-9A-F]{4}-[0-9A-F]{4}-[0-9A-F]{4}$/);

// Logout clears session
assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);
assert.equal((await callHandler(sessionHandler)).status, 401);

console.log('ALL CHECKS PASSED: decoders, scrypt, EXIF, auth, subphases, cooldown cookie, ticket.');
