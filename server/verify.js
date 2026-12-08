import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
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
import {
  hashScryptPassword,
  readServerData,
  signToken,
  verifyScryptPassword,
  verifyToken,
} from './lib.js';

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

// 2. Crypto checks (64-byte scrypt key + 16-byte salt)
const syntheticHash = hashScryptPassword('SyntheticUser2032_000');
assert.match(syntheticHash, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
assert.equal(verifyScryptPassword('SyntheticUser2032_000', syntheticHash), true);
assert.equal(verifyScryptPassword('SyntheticUser2032_999', syntheticHash), false);

const tok = signToken({ usuario: 'SyntheticUser2032' }, 60);
assert.equal(verifyToken(tok)?.usuario, 'SyntheticUser2032');
assert.equal(verifyToken(tok.slice(0, -2) + 'xx'), null);

// 3. Real accounts.json structure check (no cleartext passwords checked here)
const realAccounts = readServerData('accounts.json').accounts;
const gaming = realAccounts.find((a) => a.usuario === 'FirefliesGaming2032');
const phainon = realAccounts.find((a) => a.usuario === 'LumoniPhainon2032');
assert.ok(gaming && gaming.faccion === 'Fireflies' && gaming.nombreVisible === 'Gaming');
assert.equal(gaming.avatar, '/assets/retratos/gaming.webp');
assert.match(gaming.hash, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
assert.ok(phainon && phainon.faccion === 'Lumoni' && phainon.nombreVisible === 'Phainon');
assert.equal(phainon.avatar, '/assets/retratos/phainon.webp');
assert.match(phainon.hash, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
assert.notEqual(gaming.hash.split(':')[1], phainon.hash.split(':')[1], 'Each account must have a unique salt');

// 4. Preserve 0.png EXIF chunk check
const png0 = fs.readFileSync('public/assets/evidencias/0.png');
assert.ok(png0.includes(Buffer.from('eXIf')), '0.png must keep its eXIf chunk');

// 5. End-to-end serverless flow using ephemeral accounts in os.tmpdir()
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akasha-verify-'));
try {
  fs.copyFileSync('server/data/subphases.json', path.join(tmpDataDir, 'subphases.json'));
  fs.copyFileSync('server/data/closure.json', path.join(tmpDataDir, 'closure.json'));
  fs.writeFileSync(
    path.join(tmpDataDir, 'accounts.json'),
    JSON.stringify({
      accounts: [
        {
          usuario: 'FirefliesUno2032',
          faccion: 'Fireflies',
          nombreVisible: 'Uno',
          avatar: '/assets/retratos/uno.webp',
          hash: hashScryptPassword('FirefliesUno2032_111'),
        },
        {
          usuario: 'LumoniDos2032',
          faccion: 'Lumoni',
          nombreVisible: 'Dos',
          avatar: '/assets/retratos/dos.webp',
          hash: hashScryptPassword('LumoniDos2032_222'),
        },
      ],
    }),
  );

  process.env.AKASHA_DATA_DIR = tmpDataDir;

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

  // Invalid credentials -> 401
  const badLogin = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'FirefliesUno2032', password: 'FirefliesUno2032_999' },
  });
  assert.equal(badLogin.status, 401);

  // Login User A
  const loginA = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'FirefliesUno2032', password: 'FirefliesUno2032_111' },
  });
  assert.equal(loginA.status, 200);
  assert.equal(loginA.json.user.faccion, 'Fireflies');
  assert.equal('hash' in loginA.json.user, false);

  // Unlock subphase 2 for User A and verify cookie carries usuario
  const u2 = await callHandler(unlockHandler, {
    method: 'POST',
    body: { key: 'revisar perímetro' },
  });
  assert.equal(u2.status, 200);
  assert.equal(u2.json.state.unlockedSubphases.length, 2);
  const progressPayload = verifyToken(decodeURIComponent(jar.get('akasha_progress')));
  assert.equal(progressPayload?.usuario, 'FirefliesUno2032');

  // Switch to User B in the same browser -> progress cookie must be discarded
  const loginB = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LumoniDos2032', password: 'LumoniDos2032_222' },
  });
  assert.equal(loginB.status, 200);
  assert.equal(jar.has('akasha_progress'), false, 'Progress cookie from User A must be discarded on User B login');

  const stB = await callHandler(stateHandler);
  assert.equal(stB.status, 200);
  assert.equal(stB.json.unlockedSubphases.length, 1);

  // Unlock subphase 2 & 3 for User B, verify cooldown cookie and signed ticket
  assert.equal(
    (await callHandler(unlockHandler, { method: 'POST', body: { key: 'REVISAR PERIMETRO' } })).status,
    200,
  );
  assert.equal(
    (await callHandler(unlockHandler, { method: 'POST', body: { key: 'SECTOR NORTE' } })).status,
    200,
  );

  const badClose = await callHandler(closeHandler, {
    method: 'POST',
    body: { suspectId: 'sosp-a', nodeIds: ['ev-chaleco-norte'] },
  });
  assert.equal(badClose.status, 400);
  assert.ok(jar.has('akasha_close_cd'));

  assert.equal(
    (
      await callHandler(closeHandler, {
        method: 'POST',
        body: { suspectId: 'sosp-c', nodeIds: ['ev-chaleco-norte', 'ev-sello-muelle'] },
      })
    ).status,
    429,
  );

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

  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);
  assert.equal((await callHandler(sessionHandler)).status, 401);

  console.log('ALL CHECKS PASSED: decoders, 64-byte scrypt, EXIF, auth, account-switch progress isolation, cooldown cookie, ticket.');
} finally {
  delete process.env.AKASHA_DATA_DIR;
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
}
