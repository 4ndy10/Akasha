import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import loginHandler from '../api/auth/login.js';
import logoutHandler from '../api/auth/logout.js';
import sessionHandler from '../api/auth/session.js';
import staffInspectHandler from '../api/case/staff-inspect.js';
import stateHandler from '../api/case/state.js';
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
  clearProfileName,
  loadLocalProgress,
  loadProfileName,
  profileStorageKey,
  saveLocalProgress,
  saveProfileName,
} from '../src/modules/progreso/storage.js';
import {
  SYSTEM_OPEN_AT,
  getSecret,
  isHttpsRequest,
  isProd,
  isSystemOpenForRole,
  readServerData,
  serializeCookie,
  signToken,
  verifyToken,
} from './lib.js';

// 1. Decoder checks (all 5 tools, including actual 0.png EXIF binary & Morse payloads)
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

// 2. Session token signing, cookie Secure flag & ephemeral dev secret vs prod fail-closed checks
const tok = signToken({ usuario: 'SyntheticUser2032', rol: 'participante' }, 60);
assert.equal(verifyToken(tok)?.usuario, 'SyntheticUser2032');
assert.equal(verifyToken(tok.slice(0, -2) + 'xx'), null);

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

// 3. Scheduled opening constant & role gate checks (2026-12-16 02:00 Tijuana UTC-8 = 2026-12-16T10:00:00Z)
assert.equal(SYSTEM_OPEN_AT, '2026-12-16T10:00:00Z');
const beforeOpenMs = Date.parse('2026-12-16T09:59:59Z');
const atOpenMs = Date.parse('2026-12-16T10:00:00Z');
assert.equal(isSystemOpenForRole('participante', beforeOpenMs), false);
assert.equal(isSystemOpenForRole('staff', beforeOpenMs), true);
assert.equal(isSystemOpenForRole('participante', atOpenMs), true);
assert.equal(isSystemOpenForRole('staff', atOpenMs), true);

// 4. Real accounts.json structure check (passwordless user-only roster)
const realAccounts = readServerData('accounts.json').accounts;
assert.equal(realAccounts.length, 2, 'accounts.json should hold only the 2 configured test accounts');
const staffAcc = realAccounts.find((a) => a.usuario === 'StaffElaris2032');
const pilotoAcc = realAccounts.find((a) => a.usuario === 'PruebaPiloto2032');
assert.ok(staffAcc && staffAcc.rol === 'staff' && staffAcc.nombreVisible === 'Staff');
assert.equal(staffAcc.faccion, 'Taller');
assert.equal('hash' in staffAcc, false, 'accounts.json must not contain password hashes');
assert.equal('password' in staffAcc, false);
assert.ok(pilotoAcc && pilotoAcc.rol === 'participante' && pilotoAcc.nombreVisible === 'Piloto');
assert.equal(pilotoAcc.faccion, 'Fireflies');
assert.equal('hash' in pilotoAcc, false, 'accounts.json must not contain password hashes');
assert.equal('password' in pilotoAcc, false);

// 5. Removed modules & files must stay deleted; vercel.json must parse cleanly
for (const removed of [
  'api/case/unlock.js',
  'api/case/close.js',
  'server/data/closure.json',
  'src/modules/nubes',
  'src/modules/ticket',
]) {
  assert.equal(fs.existsSync(removed), false, `Removed module/file must not exist: ${removed}`);
}
const vercelCfg = JSON.parse(fs.readFileSync('vercel.json', 'utf8'));
assert.equal(vercelCfg.outputDirectory, 'dist');

// 6. Preserve 0.png EXIF chunk & verify emblem + normalized local fonts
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

// 6b. Login single-emblem sequence, staff-only archive box, and 5 uniform tab colors
const accesoSrc = fs.readFileSync('src/views/acceso/acceso.js', 'utf8');
assert.equal((accesoSrc.match(/emblema-akasha\.webp/g) || []).length, 1, 'Acceso must render a single clean emblem');
assert.equal(accesoSrc.includes('emblem-medallion'), false, 'Second medallion emblem must stay removed');
assert.equal(accesoSrc.includes('placeholder'), false, 'Login input must have no placeholder');
assert.ok(accesoSrc.includes('Bienvenido a...'));
assert.ok(accesoSrc.includes('Terminal Akasha'));

const cuadernoSrc = fs.readFileSync('src/views/cuaderno/cuaderno.js', 'utf8');
assert.ok(
  cuadernoSrc.includes("function renderStaffArchiveBoxHtml(user, caseState)") &&
    cuadernoSrc.includes("if (user.rol !== 'staff') return '';"),
  'Archivo disponible box must be exclusive to staff',
);

const cssSrc = fs.readFileSync('src/styles/base.css', 'utf8');
for (const hex of ['#14b3b4', '#078c96', '#065779', '#14337b', '#1b1363']) {
  assert.ok(cssSrc.includes(hex), `Missing tab palette color: ${hex}`);
}
assert.equal(/\.binder-tab\[aria-selected='true'\][^{]*\{[^}]*inset\s+\d+px/.test(cssSrc), false, 'Active tab must have uniform color without inset stripe');

// 7. Client profile & tab storage checks (akasha:profile:<usuario>)
const memStore = new Map();
const prevLocalStorageDesc = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
Object.defineProperty(globalThis, 'localStorage', {
  configurable: true,
  writable: true,
  value: {
    getItem: (k) => (memStore.has(k) ? memStore.get(k) : null),
    setItem: (k, v) => memStore.set(k, String(v)),
    removeItem: (k) => memStore.delete(k),
  },
});
try {
  assert.equal(profileStorageKey('PruebaPiloto2032'), 'akasha:profile:PruebaPiloto2032');
  assert.equal(loadProfileName('PruebaPiloto2032', 'Piloto'), 'Piloto');
  assert.equal(saveProfileName('PruebaPiloto2032', '  Explorador   Norte  '), 'Explorador Norte');
  assert.equal(loadProfileName('PruebaPiloto2032', 'Piloto'), 'Explorador Norte');
  assert.equal(loadProfileName('StaffElaris2032', 'Staff'), 'Staff');
  clearProfileName('PruebaPiloto2032');
  assert.equal(loadProfileName('PruebaPiloto2032', 'Piloto'), 'Piloto');

  saveLocalProgress('PruebaPiloto2032', { activeTab: 'perfil' });
  assert.equal(loadLocalProgress('PruebaPiloto2032').activeTab, 'perfil');
  saveLocalProgress('PruebaPiloto2032', { activeTab: 'nubes' });
  assert.equal(loadLocalProgress('PruebaPiloto2032').activeTab, 'boletin', 'Removed tabs must fall back to boletin');
} finally {
  if (prevLocalStorageDesc) Object.defineProperty(globalThis, 'localStorage', prevLocalStorageDesc);
  else delete globalThis.localStorage;
}

// 8. End-to-end serverless flow (pre-opening gate, user-only auth, automatic releaseAt, staff preview)
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akasha-verify-'));
try {
  const futureSubphaseIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const pastSubphaseIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const baseSubphases = JSON.parse(fs.readFileSync('server/data/subphases.json', 'utf8'));
  // subfase-1: releaseAt null (open), subfase-2: past releaseAt (open), subfase-3: future releaseAt (hidden for participant)
  baseSubphases.subphases[0].releaseAt = null;
  baseSubphases.subphases[1].releaseAt = pastSubphaseIso;
  baseSubphases.subphases[2].releaseAt = futureSubphaseIso;
  fs.writeFileSync(path.join(tmpDataDir, 'subphases.json'), JSON.stringify(baseSubphases));

  fs.writeFileSync(
    path.join(tmpDataDir, 'accounts.json'),
    JSON.stringify({
      accounts: [
        {
          usuario: 'FirefliesUno2032',
          faccion: 'Fireflies',
          nombreVisible: 'Uno',
          avatar: null,
          rol: 'participante',
        },
        {
          usuario: 'LumoniStaff2032',
          faccion: 'Lumoni',
          nombreVisible: 'Staff Dos',
          avatar: null,
          rol: 'staff',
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

  // --- Phase A: BEFORE scheduled opening (force future openAt) ---
  process.env.AKASHA_OPEN_AT_TEST = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  // Unknown user -> generic 401
  const unknownLogin = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'UsuarioInexistente2032' },
  });
  assert.equal(unknownLogin.status, 401);

  // Valid participant before opening -> 403 scheduled opening notice, no cookie set
  const blockedPartLogin = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'FirefliesUno2032' },
  });
  assert.equal(blockedPartLogin.status, 403);
  assert.equal(blockedPartLogin.json.openAt, SYSTEM_OPEN_AT);
  assert.match(blockedPartLogin.json.error, /16 de diciembre de 2026/);
  assert.equal(jar.has('akasha_session'), false, 'Blocked participant must not receive session cookie');

  // Participant with pre-existing session cookie before opening -> 403 on /api/case/state
  const forgedPartToken = signToken(
    { usuario: 'FirefliesUno2032', faccion: 'Fireflies', nombreVisible: 'Uno', avatar: null, rol: 'participante' },
    300,
  );
  jar.set('akasha_session', encodeURIComponent(forgedPartToken));
  const blockedPartState = await callHandler(stateHandler);
  assert.equal(blockedPartState.status, 403);
  assert.equal(blockedPartState.json.openAt, SYSTEM_OPEN_AT);
  jar.clear();

  // Staff before opening -> 200 login, 200 state with all subphases + staffAheadSubphases
  const staffLoginBefore = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LumoniStaff2032' },
  });
  assert.equal(staffLoginBefore.status, 200);
  assert.equal(staffLoginBefore.json.user.rol, 'staff');
  assert.equal(jar.has('akasha_progress'), false, 'akasha_progress cookie must never be set');

  const stStaff = await callHandler(stateHandler);
  assert.equal(stStaff.status, 200);
  assert.equal(stStaff.json.unlockedSubphases.length, 3, 'Staff must see all subphases including future releaseAt');
  assert.equal(stStaff.json.staffAheadSubphases.length, 1);
  assert.equal(stStaff.json.staffAheadSubphases[0].id, 'subfase-3');

  const inspectRes = await callHandler(staffInspectHandler);
  assert.equal(inspectRes.status, 200);
  assert.equal(inspectRes.setCookies.length, 0, 'staff-inspect must not mutate cookies');
  assert.equal(inspectRes.json.subphases.length, 3);
  assert.equal(inspectRes.json.subphases[2].isFutureByCalendar, true);

  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);
  assert.equal((await callHandler(sessionHandler)).status, 401);

  // --- Phase B: AFTER scheduled opening (force past openAt) ---
  process.env.AKASHA_OPEN_AT_TEST = new Date(Date.now() - 60 * 1000).toISOString();

  // Participant logs in with usuario only (no password)
  const partLoginAfter = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'FirefliesUno2032' },
  });
  assert.equal(partLoginAfter.status, 200);
  assert.equal(partLoginAfter.json.user.rol, 'participante');
  assert.equal(jar.has('akasha_progress'), false);

  const sessPart = await callHandler(sessionHandler);
  assert.equal(sessPart.status, 200);
  assert.equal(sessPart.json.user.usuario, 'FirefliesUno2032');

  // Participant automatically gets subfase-1 (null releaseAt) & subfase-2 (past releaseAt), NOT subfase-3 (future)
  const stPart = await callHandler(stateHandler, {
    url: '/api/case/state?rol=staff',
    headers: { 'x-role': 'staff' },
  });
  assert.equal(stPart.status, 200);
  assert.deepEqual(
    stPart.json.unlockedSubphases.map((s) => s.id),
    ['subfase-1', 'subfase-2'],
  );
  assert.equal(stPart.json.nextScheduled.id, 'subfase-3');
  assert.equal('staffAheadSubphases' in stPart.json, false, 'Participant must not receive staff metadata');
  assert.equal(
    stPart.json.evidencias.some((e) => e.subfaseId === 'subfase-3'),
    false,
    'Future subphase evidences must never leak to participants',
  );

  // Participant cannot access staff-inspect even with spoofed headers/query
  const deniedInspect = await callHandler(staffInspectHandler, {
    url: '/api/case/staff-inspect?rol=staff',
    headers: { 'x-role': 'staff' },
  });
  assert.equal(deniedInspect.status, 403);

  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);
  assert.equal((await callHandler(sessionHandler)).status, 401);

  console.log(
    'ALL CHECKS PASSED: decoders, user-only auth, scheduled opening gate (2026-12-16T10:00:00Z), automatic releaseAt, staff preview, profile storage, EXIF, and cleanup.',
  );
} finally {
  delete process.env.AKASHA_DATA_DIR;
  delete process.env.AKASHA_OPEN_AT_TEST;
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
}
