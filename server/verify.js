import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import loginHandler from '../api/auth/login.js';
import logoutHandler from '../api/auth/logout.js';
import sessionHandler from '../api/auth/session.js';
import closeHandler from '../api/case/close.js';
import staffInspectHandler from '../api/case/staff-inspect.js';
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
  getSecret,
  hashScryptPassword,
  isHttpsRequest,
  isProd,
  readServerData,
  serializeCookie,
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

const tok = signToken({ usuario: 'SyntheticUser2032', rol: 'participante' }, 60);
assert.equal(verifyToken(tok)?.usuario, 'SyntheticUser2032');
assert.equal(verifyToken(tok.slice(0, -2) + 'xx'), null);

// 2b. Cookie Secure flag & ephemeral dev secret vs prod fail-closed checks
const localHttpReq = { headers: { host: 'localhost:3000' }, socket: { encrypted: false } };
const localIpReq = { headers: { host: '127.0.0.1:3000' }, socket: { encrypted: false } };
const httpsReq = { headers: { host: 'akasha.example', 'x-forwarded-proto': 'https' }, socket: {} };
assert.equal(isHttpsRequest(localHttpReq), false);
assert.equal(isHttpsRequest(localIpReq), false);
assert.equal(isHttpsRequest(httpsReq), true);

const localCookie = serializeCookie('akasha_session', 'abc', { req: localHttpReq });
assert.match(localCookie, /HttpOnly/);
assert.match(localCookie, /SameSite=Lax/);
assert.equal(/;\s*Secure\b/i.test(localCookie), false, 'Local HTTP cookie must not carry Secure');

const prodCookie = serializeCookie('akasha_session', 'abc', { req: httpsReq });
assert.match(prodCookie, /HttpOnly/);
assert.match(prodCookie, /SameSite=Lax/);
assert.match(prodCookie, /;\s*Secure\b/i);

const prevEnv = {
  NODE_ENV: process.env.NODE_ENV,
  VERCEL: process.env.VERCEL,
  VERCEL_ENV: process.env.VERCEL_ENV,
  AKASHA_SESSION_SECRET: process.env.AKASHA_SESSION_SECRET,
};
try {
  delete process.env.AKASHA_SESSION_SECRET;
  delete process.env.NODE_ENV;
  process.env.VERCEL = '1';
  process.env.VERCEL_ENV = 'development';
  assert.equal(isProd(), false, 'vercel dev must not be treated as production');
  assert.match(getSecret(), /^[0-9a-f]{64}$/, 'Local dev without secret must use ephemeral random secret');

  process.env.VERCEL_ENV = 'production';
  assert.equal(isProd(), true);
  assert.throws(() => getSecret(), /AKASHA_SESSION_SECRET/);
  assert.equal(isHttpsRequest(localHttpReq), false, 'Local HTTP must remain non-Secure even if NODE_ENV/VERCEL_ENV is production');
} finally {
  for (const [k, v] of Object.entries(prevEnv)) {
    if (v === undefined) delete process.env[k];
    else process.env[k] = v;
  }
}

// 3. Real accounts.json structure check (no cleartext passwords checked here)
const realAccounts = readServerData('accounts.json').accounts;
assert.equal(realAccounts.length, 2, 'accounts.json should hold only the 2 configured test accounts');
const staffAcc = realAccounts.find((a) => a.usuario === 'StaffElaris2032');
const pilotoAcc = realAccounts.find((a) => a.usuario === 'PruebaPiloto2032');
assert.ok(staffAcc && staffAcc.rol === 'staff' && staffAcc.nombreVisible === 'Staff');
assert.equal(staffAcc.faccion, 'Taller');
assert.match(staffAcc.hash, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
assert.ok(pilotoAcc && pilotoAcc.rol === 'participante' && pilotoAcc.nombreVisible === 'Piloto');
assert.equal(pilotoAcc.faccion, 'Fireflies');
assert.match(pilotoAcc.hash, /^scrypt:[0-9a-f]{32}:[0-9a-f]{128}$/);
assert.notEqual(staffAcc.hash.split(':')[1], pilotoAcc.hash.split(':')[1], 'Each account must have a unique salt');

// 4. Preserve 0.png EXIF chunk & verify emblem + normalized local fonts
const png0 = fs.readFileSync('public/assets/evidencias/0.png');
assert.ok(png0.includes(Buffer.from('eXIf')), '0.png must keep its eXIf chunk');

for (const asset of [
  'public/assets/texturas/emblema-akasha.webp',
  'public/favicon.png',
  'public/fonts/denora.otf',
  'public/fonts/relationship-of-melodrame.ttf',
  'public/fonts/worldstar.ttf',
  'public/fonts/terminal-16-unicode.ttf',
]) {
  assert.ok(fs.existsSync(asset), `Missing required public asset: ${asset}`);
}

// 5. End-to-end serverless flow using ephemeral accounts & future releaseAt in os.tmpdir()
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akasha-verify-'));
try {
  const futureIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const baseSubphases = JSON.parse(fs.readFileSync('server/data/subphases.json', 'utf8'));
  // Set subfase-2 to a future releaseAt for staff vs participant verification
  baseSubphases.subphases[1].releaseAt = futureIso;
  fs.writeFileSync(path.join(tmpDataDir, 'subphases.json'), JSON.stringify(baseSubphases));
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
          usuario: 'LumoniStaff2032',
          faccion: 'Lumoni',
          nombreVisible: 'Staff Dos',
          avatar: '/assets/retratos/dos.webp',
          rol: 'staff',
          hash: hashScryptPassword('LumoniStaff2032_222'),
        },
      ],
    }),
  );

  process.env.AKASHA_DATA_DIR = tmpDataDir;

  const jar = new Map();
  function cookieHeader() {
    return [...jar.entries()].map(([k, v]) => `${k}=${v}`).join('; ');
  }

  async function callHandler(handler, { method = 'GET', body = null, headers: extraHeaders = {}, url = '/' } = {}) {
    const payload = body ? JSON.stringify(body) : '';
    const req = Readable.from(payload ? [Buffer.from(payload, 'utf8')] : []);
    req.method = method;
    req.url = url;
    req.headers = {
      'content-type': 'application/json',
      ...extraHeaders,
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

  // Unauthenticated endpoints fail closed
  assert.equal((await callHandler(sessionHandler)).status, 401);
  assert.equal((await callHandler(stateHandler)).status, 401);
  assert.equal((await callHandler(staffInspectHandler)).status, 401);

  // Invalid credentials -> 401
  assert.equal(
    (
      await callHandler(loginHandler, {
        method: 'POST',
        body: { usuario: 'FirefliesUno2032', password: 'FirefliesUno2032_999' },
      })
    ).status,
    401,
  );

  // --- Normal participant flow with future releaseAt ---
  const loginPart = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'FirefliesUno2032', password: 'FirefliesUno2032_111' },
  });
  assert.equal(loginPart.status, 200);
  assert.equal(loginPart.json.user.rol, 'participante');
  assert.equal('hash' in loginPart.json.user, false);

  const sessPart = await callHandler(sessionHandler);
  assert.equal(sessPart.status, 200);
  assert.equal(sessPart.json.user.rol, 'participante');

  const stPart = await callHandler(stateHandler, {
    url: '/api/case/state?rol=staff',
    headers: { 'x-role': 'staff' },
  });
  assert.equal(stPart.status, 200);
  assert.equal(stPart.json.nextLocked.releasedNow, false, 'Participant must see future subphase blocked by releaseAt');
  assert.equal('staffAheadSubphases' in stPart.json, false, 'Participant must not receive staff metadata');

  // Participant cannot unlock future subphase even with valid key and spoofed headers/query
  const blockedUnlock = await callHandler(unlockHandler, {
    method: 'POST',
    url: '/api/case/unlock?rol=staff',
    headers: { 'x-role': 'staff' },
    body: { key: 'REVISAR PERIMETRO' },
  });
  assert.equal(blockedUnlock.status, 403);

  // Participant cannot access staff-inspect endpoint
  const deniedInspect = await callHandler(staffInspectHandler, {
    url: '/api/case/staff-inspect?rol=staff',
    headers: { 'x-role': 'staff' },
  });
  assert.equal(deniedInspect.status, 403);

  // --- Staff flow with future releaseAt ---
  const loginStaff = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LumoniStaff2032', password: 'LumoniStaff2032_222' },
  });
  assert.equal(loginStaff.status, 200);
  assert.equal(loginStaff.json.user.rol, 'staff');

  // Staff read-only inspect returns all future subphases without modifying cookies
  const inspectRes = await callHandler(staffInspectHandler);
  assert.equal(inspectRes.status, 200);
  assert.equal(inspectRes.setCookies.length, 0, 'staff-inspect must not mutate cookies');
  assert.equal(inspectRes.json.subphases.length, 3);
  assert.equal(inspectRes.json.subphases[1].isFutureByCalendar, true);

  // Staff state ignores releaseAt and surfaces discreet staffAheadSubphases list
  const stStaff = await callHandler(stateHandler);
  assert.equal(stStaff.status, 200);
  assert.equal(stStaff.json.nextLocked.releasedNow, true, 'Staff must bypass future releaseAt');
  assert.equal(stStaff.json.staffAheadSubphases.length, 1);
  assert.equal(stStaff.json.staffAheadSubphases[0].id, 'subfase-2');

  // Staff still follows real key-based unlock flow (wrong key -> 400, right key -> 200)
  assert.equal(
    (await callHandler(unlockHandler, { method: 'POST', body: { key: 'CLAVE FALSA' } })).status,
    400,
  );
  const u2Staff = await callHandler(unlockHandler, {
    method: 'POST',
    body: { key: 'revisar perímetro' },
  });
  assert.equal(u2Staff.status, 200);
  assert.equal(u2Staff.json.state.unlockedSubphases.length, 2);
  const progressPayload = verifyToken(decodeURIComponent(jar.get('akasha_progress')));
  assert.equal(progressPayload?.usuario, 'LumoniStaff2032');

  // Switching back to participant discards staff's akasha_progress cookie
  const switchBack = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'FirefliesUno2032', password: 'FirefliesUno2032_111' },
  });
  assert.equal(switchBack.status, 200);
  assert.equal(jar.has('akasha_progress'), false, 'Switching accounts must discard previous akasha_progress cookie');

  // Log back in as staff to complete subphase 3, cooldown cookie, and signed ticket
  await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LumoniStaff2032', password: 'LumoniStaff2032_222' },
  });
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

  console.log('ALL CHECKS PASSED: decoders, 64-byte scrypt, EXIF, staff vs participant releaseAt, staff-inspect, progress isolation, cooldown, ticket.');
} finally {
  delete process.env.AKASHA_DATA_DIR;
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
}
