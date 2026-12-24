import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import zlib from 'node:zlib';
import authRouter, { handleLogin as authLoginFn } from '../api/auth/[action].js';
import caseRouter from '../api/case/[action].js';
import loginAliasHandler from '../api/login.js';
import logsRouter from '../api/logs/[action].js';
import staffRouter from '../api/staff/[action].js';
import ticketsHandler from '../api/tickets/index.js';

function routeTo(router, pathname) {
  return (req, res) => {
    const qs = req.url && req.url.includes('?') ? req.url.slice(req.url.indexOf('?')) : '';
    req.url = `${pathname}${qs}`;
    return router(req, res);
  };
}

const checkHandler = routeTo(authRouter, '/api/auth/check');
const loginHandler = routeTo(authRouter, '/api/auth/login');
const logoutHandler = routeTo(authRouter, '/api/auth/logout');
const sessionHandler = routeTo(authRouter, '/api/auth/session');
const staffInspectHandler = routeTo(caseRouter, '/api/case/staff-inspect');
const stateHandler = routeTo(caseRouter, '/api/case/state');
const sospechososHandler = routeTo(caseRouter, '/api/case/sospechosos');
const akashaChatHandler = routeTo(logsRouter, '/api/logs/akasha-chat');
const archivo11Handler = routeTo(logsRouter, '/api/logs/archivo-11');
const boletinCodeHandler = routeTo(logsRouter, '/api/logs/boletin-code');
const perfilMuestraHandler = routeTo(logsRouter, '/api/logs/perfil-muestra');
const bitacoraCHandler = routeTo(logsRouter, '/api/logs/bitacora-c');
const accountsStatusHandler = routeTo(staffRouter, '/api/staff/accounts-status');
const resetPasswordHandler = routeTo(staffRouter, '/api/staff/reset-password');
const staffTicketsHandler = routeTo(staffRouter, '/api/staff/tickets');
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
  SESSION_MAX_AGE_SECONDS,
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
import {
  getPassword,
  hashPassword,
  listClaimed,
  registerPassword,
  resetPassword,
  verifyPassword,
} from './lib/passwordStore.js';
import { getMyTickets, listTickets, submitTicket } from './lib/ticketStore.js';
import { createDevServer } from './dev.js';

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
const tok = signToken({ usuario: 'LumoniAglaea2032', rol: 'participante' }, 60);
assert.equal(verifyToken(tok)?.usuario, 'LumoniAglaea2032');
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

// 4. Real accounts.json structure check (62 accounts: 61 real + 1 test with excludeFromTickets: true; 11 staff + 51 participante)
const realAccounts = readServerData('accounts.json').accounts;
assert.equal(realAccounts.length, 62, 'accounts.json must hold 62 accounts (61 real + 1 test)');

const seenUsers = new Set();
const validRoles = new Set(['staff', 'participante']);
const validFactions = new Set(['Fireflies', 'Lumoni', 'Lostwings']);
let staffCount = 0;
let participantCount = 0;
const factionCounts = { Lumoni: 0, Fireflies: 0, Lostwings: 0 };

for (const acc of realAccounts) {
  assert.equal(typeof acc.usuario, 'string');
  assert.match(
    acc.usuario,
    /^[A-Za-z0-9]+$/,
    `usuario must contain only ASCII letters/digits with no spaces or accents: ${acc.usuario}`,
  );
  const lower = acc.usuario.toLowerCase();
  assert.equal(seenUsers.has(lower), false, `Duplicate usuario detected: ${acc.usuario}`);
  seenUsers.add(lower);

  assert.ok(validRoles.has(acc.rol), `Invalid rol for ${acc.usuario}: ${acc.rol}`);
  assert.ok(validFactions.has(acc.faccion), `Invalid faccion for ${acc.usuario}: ${acc.faccion}`);
  assert.equal(typeof acc.nombreVisible, 'string');
  assert.ok(acc.nombreVisible.trim().length > 0, `Empty nombreVisible for ${acc.usuario}`);
  assert.equal('hash' in acc, false, `accounts.json must not contain password hashes (${acc.usuario})`);
  assert.equal('password' in acc, false, `accounts.json must not contain passwords (${acc.usuario})`);

  factionCounts[acc.faccion] += 1;
  if (acc.rol === 'staff') staffCount += 1;
  else participantCount += 1;
}

assert.equal(staffCount, 11, 'Expected 11 staff accounts');
assert.equal(participantCount, 51, 'Expected 51 participante accounts (50 real + 1 test)');
assert.deepEqual(factionCounts, { Lumoni: 36, Fireflies: 19, Lostwings: 7 });

const excludedFromTickets = realAccounts.filter((a) => a.excludeFromTickets === true);
assert.equal(excludedFromTickets.length, 1, 'Expected exactly 1 account with excludeFromTickets: true');
assert.equal(
  realAccounts.filter((a) => a.excludeFromTickets !== true).length,
  61,
  'Expected 61 real accounts eligible for tickets',
);
assert.equal(
  realAccounts.filter((a) => a.faccion === 'Lostwings' && a.excludeFromTickets !== true).length,
  6,
  'Expected 6 Lostwings accounts eligible for tickets',
);
for (const retiredUser of [
  'staffelaris2032',
  'pruebapiloto2032',
  'firefliesflins2032',
  'lostwingsanaxagoras2032',
  'lostwingscarosp2032',
  'lumonibailu2032',
  'lostwingssunbringer2032',
]) {
  assert.equal(seenUsers.has(retiredUser), false, `Retired account must be removed: ${retiredUser}`);
}

const realStaffAcc = realAccounts.find((a) => a.usuario === 'LumoniWriothesleyStaffElaris2032');
const realPartAcc = realAccounts.find((a) => a.usuario === 'LumoniAglaea2032');
const firefliesAcc = realAccounts.find((a) => a.usuario === 'FirefliesAlbedo2032');
const lostwingsAcc = realAccounts.find((a) => a.usuario === 'LostwingsAlyosha2032');
const xipeAcc = realAccounts.find((a) => a.usuario === 'LumoniXipe2032');
const sigewinneAcc = realAccounts.find((a) => a.usuario === 'LumoniSigewinne2032');
const gamingAcc = realAccounts.find((a) => a.usuario === 'FirefliesGamingStaffElaris2032');
const testPartAcc = realAccounts.find((a) => a.usuario === 'LostwingsPruebas2032');
assert.ok(realStaffAcc && realStaffAcc.rol === 'staff' && realStaffAcc.faccion === 'Lumoni');
assert.ok(realPartAcc && realPartAcc.rol === 'participante' && realPartAcc.faccion === 'Lumoni');
assert.ok(firefliesAcc && firefliesAcc.rol === 'participante' && firefliesAcc.faccion === 'Fireflies');
assert.ok(lostwingsAcc && lostwingsAcc.rol === 'participante' && lostwingsAcc.faccion === 'Lostwings');
assert.ok(gamingAcc && gamingAcc.avatar === '/assets/retratos/Gaming_PFP.webp');
assert.ok(
  testPartAcc &&
    testPartAcc.nombreVisible === 'Pruebas' &&
    testPartAcc.rol === 'participante' &&
    testPartAcc.faccion === 'Lostwings' &&
    testPartAcc.avatar === gamingAcc.avatar &&
    testPartAcc.excludeFromTickets === true,
  'LostwingsPruebas2032 must match participante test account spec and share Gaming avatar',
);
assert.ok(
  xipeAcc &&
    xipeAcc.nombreVisible === 'Xipe' &&
    xipeAcc.rol === 'participante' &&
    xipeAcc.faccion === 'Lumoni' &&
    xipeAcc.avatar === '/assets/retratos/Xipe_PFP.webp',
);
assert.ok(
  sigewinneAcc &&
    sigewinneAcc.nombreVisible === 'Sigewinne' &&
    sigewinneAcc.rol === 'participante' &&
    sigewinneAcc.faccion === 'Lumoni' &&
    sigewinneAcc.avatar === '/assets/retratos/Sigewinne_PFP.webp',
);

// 4b. Password store crypto, .gitignore rule, endpoints existence, Vercel Hobby function limit (<= 12), and GAS REST contract
assert.equal(SESSION_MAX_AGE_SECONDS, 1209600, 'Session TTL must be 14 days (1209600 s)');
assert.equal(loginAliasHandler, authLoginFn, '/api/login must delegate to /api/auth/login');
const apiJsFiles = fs
  .readdirSync('api', { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.js$/i.test(entry.name))
  .map((entry) => path.join(entry.parentPath || entry.path, entry.name));
assert.ok(
  apiJsFiles.length <= 12,
  `Vercel Hobby limit exceeded: found ${apiJsFiles.length} serverless functions in api/ (max 12)`,
);
assert.equal(
  apiJsFiles.length,
  6,
  `Expected strictly 6 serverless functions in api/, found ${apiJsFiles.length}`,
);
for (const endpointFile of [
  'api/auth/[action].js',
  'api/case/[action].js',
  'api/login.js',
  'api/logs/[action].js',
  'api/staff/[action].js',
  'api/tickets/index.js',
  'server/data/akasha_chat.json',
  'server/data/archivo_11_meta.json',
  'server/data/archivo_11_chat.json',
  'server/data/bitacora_c_meta.json',
  'server/lib/passwordStore.js',
  'server/lib/ticketStore.js',
  'public/registro-akasha/index.html',
  'public/archivo-11/index.html',
  'public/bitacora-c/index.html',
]) {
  assert.ok(fs.existsSync(endpointFile), `Missing required server/API file: ${endpointFile}`);
}
const gitignoreSrc = fs.readFileSync('.gitignore', 'utf8');
assert.ok(
  gitignoreSrc.split(/\r?\n/).some((line) => line.trim() === 'server/data/passwords.local.json'),
  'server/data/passwords.local.json must be listed in .gitignore',
);
assert.ok(
  gitignoreSrc.split(/\r?\n/).some((line) => line.trim() === 'server/data/tickets.local.json'),
  'server/data/tickets.local.json must be listed in .gitignore',
);
const devSrc = fs.readFileSync('server/dev.js', 'utf8');
assert.ok(devSrc.includes('/index.js'), 'server/dev.js must route directory index handlers like /api/tickets');

const hashA = await hashPassword('ClavePrueba2032!');
const hashB = await hashPassword('ClavePrueba2032!');
assert.match(hashA, /^[0-9a-f]{32}:[0-9a-f]{128}$/, 'hashPassword must use 16-byte saltHex:64-byte hashHex');
assert.notEqual(hashA, hashB, 'Each hashPassword call must use a unique random salt');
assert.equal(await verifyPassword('ClavePrueba2032!', hashA), true);
assert.equal(await verifyPassword('ClaveIncorrecta', hashA), false);
assert.equal(await verifyPassword('ClavePrueba2032!', 'malformed'), false);

// Mock Google Apps Script REST calls to verify payload, redirect:'follow', and ALREADY_REGISTERED handling
const prevFetch = globalThis.fetch;
const prevGasUrl = process.env.AKASHA_GAS_URL;
const prevGasSecret = process.env.AKASHA_GAS_SECRET;
try {
  const gasCalls = [];
  process.env.AKASHA_GAS_URL = 'https://script.google.com/macros/s/test/exec';
  process.env.AKASHA_GAS_SECRET = 'gas-test-secret';
  globalThis.fetch = async (url, opts) => {
    const body = JSON.parse(opts.body);
    gasCalls.push({ url, method: opts.method, redirect: opts.redirect, body });
    if (body.action === 'get') {
      return {
        ok: true,
        text: async () => JSON.stringify({ hasPassword: true, hash: hashA }),
      };
    }
    if (body.action === 'register' && body.usuario === 'DupUser') {
      return {
        ok: true,
        text: async () => JSON.stringify({ ok: false, error: 'ALREADY_REGISTERED' }),
      };
    }
    if (body.action === 'list_claimed') {
      return {
        ok: true,
        text: async () => JSON.stringify({ claimed: ['LumoniAglaea2032'] }),
      };
    }
    if (body.action === 'submit_ticket') {
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            ok: true,
            ticket: {
              id: 'TK-ABC123',
              fecha: '2026-12-15T23:00:00.000Z',
              usuario: body.usuario,
              faccion: body.faccion,
              sospechoso: body.sospechoso,
              motivo: body.motivo,
            },
          }),
      };
    }
    if (body.action === 'my_tickets') {
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            tickets: [
              {
                id: 'TK-ABC123',
                fecha: '2026-12-15T23:00:00.000Z',
                usuario: body.usuario,
                faccion: 'Lumoni',
                sospechoso: 'LumoniBladeStaffElaris2032',
                motivo: 'Indicio de prueba en GAS',
              },
            ],
          }),
      };
    }
    if (body.action === 'list_tickets') {
      return {
        ok: true,
        text: async () =>
          JSON.stringify({
            tickets: [
              {
                id: 'TK-OLD001',
                fecha: '2026-12-15T20:00:00.000Z',
                usuario: 'LumoniAglaea2032',
                faccion: 'Lumoni',
                sospechoso: 'FirefliesAlbedo2032',
                motivo: 'Reporte más antiguo',
              },
              {
                id: 'TK-NEW002',
                fecha: '2026-12-15T23:10:00.000Z',
                usuario: 'FirefliesAlbedo2032',
                faccion: 'Fireflies',
                sospechoso: 'LumoniBladeStaffElaris2032',
                motivo: 'Reporte más reciente',
              },
            ],
          }),
      };
    }
    return { ok: true, text: async () => JSON.stringify({ ok: true }) };
  };

  const gasGet = await getPassword('LumoniAglaea2032');
  assert.equal(gasGet.hasPassword, true);
  assert.equal(gasGet.hash, hashA);
  await assert.rejects(
    () => registerPassword('DupUser', hashA),
    (err) => err?.code === 'ALREADY_REGISTERED',
  );
  await resetPassword('LumoniAglaea2032');
  const gasClaimed = await listClaimed();
  assert.deepEqual(gasClaimed, ['LumoniAglaea2032']);

  const gasSubmitted = await submitTicket({
    usuario: 'LumoniAglaea2032',
    faccion: 'Lumoni',
    sospechoso: 'LumoniBladeStaffElaris2032',
    motivo: 'Indicio de prueba en GAS',
    singlePerUser: false,
  });
  assert.equal(gasSubmitted.id, 'TK-ABC123');
  const gasMy = await getMyTickets('LumoniAglaea2032');
  assert.equal(gasMy.length, 1);
  const gasAll = await listTickets();
  assert.deepEqual(
    gasAll.map((t) => t.id),
    ['TK-NEW002', 'TK-OLD001'],
    'listTickets must sort newest first',
  );

  assert.equal(gasCalls.length, 7);
  assert.equal(gasCalls[4].body.action, 'submit_ticket');
  assert.equal(gasCalls[4].body.singlePerUser, false);
  assert.equal(gasCalls[5].body.action, 'my_tickets');
  assert.equal(gasCalls[6].body.action, 'list_tickets');
  for (const c of gasCalls) {
    assert.equal(c.method, 'POST');
    assert.equal(c.redirect, 'follow');
    assert.equal(c.body.secret, 'gas-test-secret');
  }
} finally {
  globalThis.fetch = prevFetch;
  if (prevGasUrl === undefined) delete process.env.AKASHA_GAS_URL;
  else process.env.AKASHA_GAS_URL = prevGasUrl;
  if (prevGasSecret === undefined) delete process.env.AKASHA_GAS_SECRET;
  else process.env.AKASHA_GAS_SECRET = prevGasSecret;
}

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
assert.ok(
  Array.isArray(vercelCfg.rewrites) &&
    vercelCfg.rewrites.some(
      (r) => r.source === '/registro-akasha' && r.destination === '/registro-akasha/index.html',
    ) &&
    vercelCfg.rewrites.some(
      (r) => r.source === '/archivo-11' && r.destination === '/archivo-11/index.html',
    ) &&
    vercelCfg.rewrites.some(
      (r) => r.source === '/bitacora-c' && r.destination === '/bitacora-c/index.html',
    ) &&
    vercelCfg.rewrites.some(
      (r) => r.source === '/bitacora-c/' && r.destination === '/bitacora-c/index.html',
    ),
  'vercel.json must rewrite /registro-akasha, /archivo-11, and /bitacora-c to their index.html files',
);
for (const rw of vercelCfg.rewrites || []) {
  assert.equal(
    /^\/(api|assets)|\(\.\*\)|\*/.test(rw.source),
    false,
    `vercel.json rewrite must not intercept /api/* or /assets/*: ${rw.source}`,
  );
}
const secretFilesForbiddenInDist = new Set([
  'akasha_chat.json',
  'archivo_11_meta.json',
  'archivo_11_chat.json',
  'bitacora_c_meta.json',
]);
const secretBinaryPrefix = '01001011 01100101 01110010';
const archivo11DialogueSpoilerRe =
  /sermón de tres párrafos|pequeño grinch oficial|jodiendo el inventario|No me importa el pizarrón|Última sincronización:\s*14\/12\/2032 02:04/i;
const bitacoraCForbiddenRe =
  /bitacora_c_meta\.json|CENIZA|XVMRAZ|#?58564D|#?52415A|onikabuto|escarabajo|\bitto\b/i;
for (const checkDir of ['src', 'public', 'dist']) {
  if (!fs.existsSync(checkDir)) continue;
  for (const entry of fs.readdirSync(checkDir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    const full = path.join(entry.parentPath || entry.path, entry.name);
    if (checkDir === 'dist') {
      assert.equal(
        secretFilesForbiddenInDist.has(entry.name),
        false,
        `Private server data file must never be packaged inside dist/: ${entry.name}`,
      );
    }
    if (/\.(html|js|css|json)$/i.test(entry.name)) {
      const content = fs.readFileSync(full, 'utf8');
      assert.equal(
        content.includes(secretBinaryPrefix),
        false,
        `Literal Archivo 11 binary must not exist in ${full}`,
      );
      assert.equal(
        /BLADE\s*\?/i.test(content),
        false,
        `Secret key "BLADE ?" must not exist in ${full}`,
      );
      assert.equal(
        archivo11DialogueSpoilerRe.test(content),
        false,
        `Archivo 11 dialogue spoiler must not exist in ${full}`,
      );
      assert.equal(
        bitacoraCForbiddenRe.test(content),
        false,
        `Bitácora C secret/spoiler token must not exist in ${full}`,
      );
    }
  }
}
const publicRegistroSrc = fs.readFileSync('public/registro-akasha/index.html', 'utf8');
assert.equal(/innerHTML/i.test(publicRegistroSrc), false, 'public/registro-akasha/index.html must not use innerHTML');
assert.equal(
  /Blade|te vas a quedar pelón|Gerencia · \/Wrio's 2032|StaffElaris2032/i.test(publicRegistroSrc),
  false,
  'public/registro-akasha/index.html must not contain static chat spoilers, Blade references, or usernames',
);
assert.ok(
  publicRegistroSrc.includes('.wa-shell') &&
    publicRegistroSrc.includes('.wa-sidebar') &&
    publicRegistroSrc.includes('.wa-pane') &&
    publicRegistroSrc.includes('Buscar un chat') &&
    publicRegistroSrc.includes('Registro de solo lectura'),
  'public/registro-akasha/index.html must implement the 2-column WhatsApp Web layout',
);
assert.ok(
  publicRegistroSrc.includes('/archivo-11') &&
    publicRegistroSrc.includes('.group-count-link') &&
    publicRegistroSrc.includes('cursor: default'),
  'public/registro-akasha/index.html must preserve the discreet 11 integrantes -> /archivo-11 link',
);
assert.ok(
  publicRegistroSrc.includes(
    "msg.avatarLink === '/bitacora-c' && msg.sender === 'Wriothesley' && msg.time === '01:59'",
  ) &&
    publicRegistroSrc.includes('.avatar-slot-link') &&
    publicRegistroSrc.includes('chat.systemFooter'),
  'public/registro-akasha/index.html must preserve the discreet Wriothesley 01:59 -> /bitacora-c avatar link and render chat.systemFooter',
);
assert.ok(
  publicRegistroSrc.includes('URLSearchParams(window.location.search)') &&
    publicRegistroSrc.includes("requestedChat === 'archivo-11'") &&
    publicRegistroSrc.includes('window.history.replaceState'),
  'public/registro-akasha/index.html must safely handle ?chat=archivo-11 and sync/clean URL with history.replaceState',
);
assert.ok(
  publicRegistroSrc.includes('height: 100vh;') &&
    publicRegistroSrc.includes('height: 100dvh;') &&
    publicRegistroSrc.includes('min-height: 0;') &&
    publicRegistroSrc.includes('overflow-y: auto;') &&
    publicRegistroSrc.includes('-webkit-overflow-scrolling: touch;'),
  'public/registro-akasha/index.html must include min-height: 0 and overflow-y: auto scroll rules',
);
const publicArchivo11Src = fs.readFileSync('public/archivo-11/index.html', 'utf8');
assert.equal(/innerHTML/i.test(publicArchivo11Src), false, 'public/archivo-11/index.html must not use innerHTML');
assert.equal(
  /Registro provisional|PENDIENTE|renderUnlockedChat/i.test(publicArchivo11Src),
  false,
  'public/archivo-11/index.html must not contain provisional text or render a standalone unlocked chat',
);
assert.ok(
  publicArchivo11Src.includes("'/registro-akasha?chat=archivo-11'") &&
    publicArchivo11Src.includes('window.location.replace(') &&
    publicArchivo11Src.includes('data.locked === false'),
  'public/archivo-11/index.html must immediately redirect to /registro-akasha?chat=archivo-11 when unlocked',
);
const publicBitacoraCSrc = fs.readFileSync('public/bitacora-c/index.html', 'utf8');
assert.equal(/innerHTML/i.test(publicBitacoraCSrc), false, 'public/bitacora-c/index.html must not use innerHTML');
assert.equal(
  /AudioContext|webkitAudioContext|<audio/i.test(publicBitacoraCSrc),
  false,
  'public/bitacora-c/index.html must contain zero audio APIs or elements',
);
assert.equal(
  /GIVE GIFTS|saltar animación|omitir animación|btn-skip|data-skip/i.test(publicBitacoraCSrc),
  false,
  'public/bitacora-c/index.html must not hardcode game titles or skip-animation controls',
);
assert.ok(
  publicBitacoraCSrc.includes('/api/logs/bitacora-c') && publicBitacoraCSrc.includes('window.location.replace'),
  'public/bitacora-c/index.html must query /api/logs/bitacora-c and redirect automatically at finale end',
);
if (fs.existsSync('dist')) {
  const distChatHtml = path.join('dist', 'registro-akasha', 'index.html');
  if (fs.existsSync(distChatHtml)) {
    const distChatSrc = fs.readFileSync(distChatHtml, 'utf8');
    assert.equal(
      /Blade|te vas a quedar pelón|Gerencia · \/Wrio's 2032|StaffElaris2032|innerHTML/i.test(distChatSrc),
      false,
      'dist/registro-akasha/index.html must not contain static chat spoilers, Blade, usernames, or innerHTML',
    );
    assert.ok(distChatSrc.includes('/archivo-11'), 'registro-akasha must discretely link to /archivo-11');
    assert.ok(distChatSrc.includes('/bitacora-c'), 'registro-akasha must preserve /bitacora-c link for Wriothesley 01:59');
  }
  const distArchivo11Html = path.join('dist', 'archivo-11', 'index.html');
  if (fs.existsSync(distArchivo11Html)) {
    const distArchivo11Src = fs.readFileSync(distArchivo11Html, 'utf8');
    assert.equal(
      /Blade|StaffElaris2032|01001011|Registro provisional|PENDIENTE/i.test(distArchivo11Src),
      false,
      'dist/archivo-11/index.html must not contain Blade spoilers, binary, provisional banners, or usernames',
    );
  }
  const distBitacoraCHtml = path.join('dist', 'bitacora-c', 'index.html');
  if (fs.existsSync(distBitacoraCHtml)) {
    const distBitacoraCSrc = fs.readFileSync(distBitacoraCHtml, 'utf8');
    assert.equal(
      /AudioContext|webkitAudioContext|<audio|innerHTML|GIVE GIFTS/i.test(distBitacoraCSrc),
      false,
      'dist/bitacora-c/index.html must stay clean of audio, innerHTML, and hardcoded game titles',
    );
  }
}

// 6. Preserve 0.png & 1.png EXIF chunks, verify evidences, avatars, and subphases content
const png0 = fs.readFileSync('public/assets/evidencias/0.png');
assert.ok(png0.includes(Buffer.from('eXIf')), '0.png must keep its eXIf chunk');
const png1 = fs.readFileSync('public/assets/evidencias/1.png');
assert.ok(png1.includes(Buffer.from('eXIf')), '1.png must keep its eXIf chunk');
assert.equal(
  fs.existsSync('public/assets/evidencias/lostwing_body.png'),
  false,
  'Legacy duplicate lostwing_body.png must be removed',
);

const portraitDirEntries = new Set(fs.readdirSync('public/assets/retratos'));
const pfpFiles = [...portraitDirEntries].filter((f) => f.endsWith('_PFP.webp'));
assert.equal(pfpFiles.length, 62, 'Expected 62 profile .webp files in public/assets/retratos/');
assert.equal(portraitDirEntries.has('Flins_PFP.webp'), false, 'Orphan Flins_PFP.webp must not exist');
assert.equal(portraitDirEntries.has('Bailu_PFP.webp'), false, 'Orphan Bailu_PFP.webp must not exist');

let assignedAvatars = 0;
for (const acc of realAccounts) {
  if (acc.avatar !== null) {
    assert.match(acc.avatar, /^\/assets\/retratos\/[A-Za-z0-9_]+\.webp$/);
    const fname = path.basename(acc.avatar);
    assert.ok(portraitDirEntries.has(fname), `Missing avatar file (exact case): ${fname}`);
    assignedAvatars += 1;
  }
}
assert.equal(assignedAvatars, 62, 'Expected all 62 accounts linked to profile .webp files');

const realSubphases = readServerData('subphases.json').subphases;
const allBoletin = realSubphases.flatMap((sp) => sp.boletin || []);
const allEvidencias = realSubphases.flatMap((sp) => sp.evidencias || []);
const allSospechosos = realSubphases.flatMap((sp) => sp.sospechosos || []);
assert.equal(allSospechosos.length, 0, 'Placeholder suspects must be removed from subphases.json');
assert.equal(allBoletin.length, 2, 'Expected 2 real boletin entries');
assert.deepEqual(
  allBoletin.map((b) => b.imagen),
  ['/assets/evidencias/0.png', '/assets/evidencias/1.png'],
);
assert.deepEqual(
  allEvidencias.map((e) => e.imagen),
  [
    '/assets/evidencias/0.png',
    '/assets/evidencias/1.png',
    '/assets/evidencias/pase_salida.png',
    '/assets/evidencias/lostwing_.png',
  ],
);
const paseSalidaEntry = allEvidencias.find((e) => e.id === 'ev-pase-salida');
assert.ok(
  paseSalidaEntry &&
    paseSalidaEntry.imagen === '/assets/evidencias/pase_salida.png' &&
    paseSalidaEntry.titulo === 'Pase autorizado de salida exterior' &&
    paseSalidaEntry.hidden === true,
  'ev-pase-salida must remain complete in subphases.json with hidden: true',
);
for (const entry of [...allBoletin, ...allEvidencias]) {
  assert.equal(
    /placeholder|polaroid/i.test(JSON.stringify(entry)),
    false,
    `No placeholder or polaroid allowed in boletin/evidencias: ${entry.id}`,
  );
}

for (const asset of [
  'public/assets/evidencias/0.png',
  'public/assets/evidencias/1.png',
  'public/assets/evidencias/pase_salida.png',
  'public/assets/evidencias/lostwing_.png',
  'public/assets/texturas/emblema-akasha.webp',
  'public/favicon.png',
  'public/fonts/denora.otf',
  'public/fonts/relationship-of-melodrame.ttf',
  'public/fonts/worldstar.ttf',
  'public/fonts/terminal-16-unicode.ttf',
]) {
  assert.ok(fs.existsSync(asset), `Missing required public asset: ${asset}`);
}

// 6b. Login single-emblem sequence, staff-only archive box, faction themes, and 5 uniform tab colors
const accesoSrc = fs.readFileSync('src/views/acceso/acceso.js', 'utf8');
assert.equal((accesoSrc.match(/emblema-akasha\.webp/g) || []).length, 1, 'Acceso must render a single clean emblem');
assert.equal(accesoSrc.includes('/registro-akasha'), false, 'Login view must NOT link to /registro-akasha');
assert.equal(accesoSrc.includes('emblem-medallion'), false, 'Second medallion emblem must stay removed');
assert.equal(accesoSrc.includes('placeholder'), false, 'Login input must have no placeholder');
assert.ok(accesoSrc.includes('Bienvenido a...'));
assert.ok(accesoSrc.includes('Terminal Akasha'));
for (const label of [
  'Continuar',
  'Primer ingreso: crea una contraseña personal para proteger tu cuenta',
  'Crear contraseña',
  'Confirmar contraseña',
  'Registrar y entrar',
  'Ingresar',
  'Cambiar usuario',
]) {
  assert.ok(accesoSrc.includes(label), `Missing two-step login copy in acceso.js: ${label}`);
}

const cuadernoSrc = fs.readFileSync('src/views/cuaderno/cuaderno.js', 'utf8');
assert.ok(
  cuadernoSrc.includes('href="/registro-akasha"') && cuadernoSrc.includes('class="binder-emblem-link"'),
  'Cuaderno emblem must discreetly link to /registro-akasha',
);
assert.equal(
  /<a[^>]*href="\/registro-akasha"[^>]*title=/i.test(cuadernoSrc),
  false,
  'Hidden emblem link must not expose a title tooltip',
);
assert.ok(
  cuadernoSrc.includes('function renderStaffArchiveBoxHtml(user, caseState)') &&
    cuadernoSrc.includes("if (user.rol !== 'staff') return '';"),
  'Archivo disponible box must be exclusive to staff',
);
for (const staffCopy of [
  'Control de contraseñas',
  'Activa',
  'Sin registrar',
  'Restablecer',
  'Bandeja de tickets',
  'Enviar ticket de sospechoso',
  'Tus tickets enviados',
  'Oculta para participantes',
]) {
  assert.ok(cuadernoSrc.includes(staffCopy), `Missing expected UI copy in cuaderno.js: ${staffCopy}`);
}
assert.ok(
  cuadernoSrc.includes("{ id: 'boletin', label: 'Boletín' }") &&
    cuadernoSrc.includes("{ id: 'evidencias', label: 'Evidencias' }") &&
    cuadernoSrc.includes("{ id: 'sospechosos', label: 'Sospechosos' }") &&
    cuadernoSrc.includes("{ id: 'tickets', label: 'Tickets' }") &&
    cuadernoSrc.includes("{ id: 'decodificador', label: 'Decodificador' }") &&
    cuadernoSrc.includes("{ id: 'perfil', label: 'Perfil' }"),
  'Cuaderno must expose all 6 tabs (Boletín, Evidencias, Sospechosos, Tickets, Decodificador, Perfil)',
);
assert.ok(
  cuadernoSrc.indexOf("id: 'sospechosos'") < cuadernoSrc.indexOf("id: 'tickets'") &&
    cuadernoSrc.indexOf("id: 'tickets'") < cuadernoSrc.indexOf("id: 'decodificador'"),
  'Tab order must place Sospechosos before Tickets and Tickets before Decodificador',
);
assert.ok(
  cuadernoSrc.includes('api.getPublicSuspects()') &&
    cuadernoSrc.includes('Aún no hay sospechosos registrados.') &&
    cuadernoSrc.includes('Reintentar'),
  'Sospechosos tab must query GET /api/case/sospechosos and handle empty and retry states',
);
const publicSuspectsFnMatch = cuadernoSrc.match(
  /function mountPublicSuspects\(panel\)\s*\{[\s\S]*?\n  function bindSuspectTickets/,
);
assert.ok(publicSuspectsFnMatch, 'mountPublicSuspects helper must exist in cuaderno.js');
assert.equal(
  /innerHTML/i.test(publicSuspectsFnMatch[0]),
  false,
  'Public Sospechosos tab must render exclusively with safe DOM APIs / textContent (no innerHTML)',
);
assert.ok(
  cuadernoSrc.includes('boletinClickCount === 5') && cuadernoSrc.includes('openBoletinCodeModal()'),
  'Boletín 5-click hidden trigger must remain intact',
);
assert.equal(
  (cuadernoSrc.match(/<button\b[^>]*data-action="perfil-muestra"/g) || []).length,
  1,
  'Perfil 1-click trigger button must exist exclusively once (on the large Perfil portrait)',
);
assert.equal(
  /<button\b[^>]*data-action="perfil-muestra"[^>]*\btitle=/i.test(cuadernoSrc),
  false,
  'Perfil 1-click trigger must not expose a title tooltip',
);
assert.equal(
  /class="profile-oval[^"]*"[^>]*data-action="perfil-muestra"/.test(cuadernoSrc),
  false,
  'Small header portrait (.profile-oval) must NOT carry the perfil-muestra trigger',
);
assert.ok(
  cuadernoSrc.includes('class="profile-portrait-lg${user.avatar ? \' has-avatar\' : \'\'} profile-portrait-trigger"') &&
    cuadernoSrc.includes('alt = `Muestra ${idx + 1}`'),
  'Perfil large portrait must trigger the swatch modal with neutral Muestra alt texts',
);
const decoderViewSrc = fs.readFileSync('src/modules/decodificador/view.js', 'utf8');
assert.equal(
  /atbash|hexadecimal/i.test(decoderViewSrc),
  false,
  'Decodificador tab must not add Atbash or Hexadecimal',
);

const cssSrc = fs.readFileSync('src/styles/base.css', 'utf8');
for (const faction of validFactions) {
  assert.ok(cssSrc.includes(`[data-faccion='${faction}']`), `Missing CSS faction theme for ${faction}`);
}
for (const hex of ['#14b3b4', '#078c96', '#065779', '#0d457a', '#14337b', '#1b1363']) {
  assert.ok(cssSrc.includes(hex), `Missing tab palette color: ${hex}`);
}
assert.equal(
  /\.binder-tab\[aria-selected='true'\][^{]*\{[^}]*inset\s+\d+px/.test(cssSrc),
  false,
  'Active tab must have uniform color without inset stripe',
);

// 6c. Profile frame removal across src/, public/, and dist/ + transparent avatar icon rules
const framePattern = /frame[-_]?profile[-_]?picture|profile-frame-img|suspect-frame/i;
for (const entry of fs.readdirSync('src', { recursive: true, withFileTypes: true })) {
  if (!entry.isFile()) continue;
  const full = path.join(entry.parentPath || entry.path, entry.name);
  const content = fs.readFileSync(full, 'utf8');
  assert.equal(
    framePattern.test(content),
    false,
    `Profile frame reference must not exist in ${full}`,
  );
}
for (const dir of ['public', 'dist']) {
  if (!fs.existsSync(dir)) continue;
  for (const entry of fs.readdirSync(dir, { recursive: true, withFileTypes: true })) {
    if (!entry.isFile()) continue;
    assert.equal(
      /frame[-_]?profile[-_]?picture/i.test(entry.name),
      false,
      `Profile frame asset must not exist in ${dir}/: ${entry.name}`,
    );
  }
}
for (const sel of ['.profile-oval.has-avatar', '.suspect-portrait.has-avatar', '.profile-portrait-lg.has-avatar']) {
  assert.ok(cssSrc.includes(sel), `Missing transparent avatar container rule: ${sel}`);
}
for (const imgClass of [
  '.profile-avatar-img',
  '.suspect-avatar-img',
  '.profile-avatar-img-lg',
  '.public-suspect-avatar-img',
]) {
  const blockRe = new RegExp(`\\${imgClass}\\s*\\{[^}]*object-fit:\\s*contain[^}]*\\}`);
  assert.match(cssSrc, blockRe, `${imgClass} must use object-fit: contain for uncropped transparent icons`);
}
assert.match(
  cssSrc,
  /\.perfil-swatch-img\s*\{[^}]*opacity:\s*1;[^}]*filter:\s*none;[^}]*backdrop-filter:\s*none;[^}]*mix-blend-mode:\s*normal;[^}]*box-shadow:\s*none;[^}]*border-radius:\s*0;[^}]*border:\s*none;[^}]*image-rendering:\s*pixelated;/s,
  'Perfil swatch <img> CSS must preserve exact RGB values without filters, borders, or blending',
);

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
  assert.equal(profileStorageKey('LumoniAglaea2032'), 'akasha:profile:LumoniAglaea2032');
  assert.equal(loadProfileName('LumoniAglaea2032', 'Aglaea'), 'Aglaea');
  assert.equal(saveProfileName('LumoniAglaea2032', '  Exploradora   Norte  '), 'Exploradora Norte');
  assert.equal(loadProfileName('LumoniAglaea2032', 'Aglaea'), 'Exploradora Norte');
  assert.equal(loadProfileName('LumoniWriothesleyStaffElaris2032', 'Wriothesley'), 'Wriothesley');
  clearProfileName('LumoniAglaea2032');
  assert.equal(loadProfileName('LumoniAglaea2032', 'Aglaea'), 'Aglaea');

  saveLocalProgress('LumoniAglaea2032', { activeTab: 'tickets' });
  assert.equal(loadLocalProgress('LumoniAglaea2032').activeTab, 'tickets');
  saveLocalProgress('LumoniAglaea2032', { activeTab: 'perfil' });
  assert.equal(loadLocalProgress('LumoniAglaea2032').activeTab, 'perfil');
  saveLocalProgress('LumoniAglaea2032', { activeTab: 'nubes' });
  assert.equal(loadLocalProgress('LumoniAglaea2032').activeTab, 'boletin', 'Removed tabs must fall back to boletin');
} finally {
  if (prevLocalStorageDesc) Object.defineProperty(globalThis, 'localStorage', prevLocalStorageDesc);
  else delete globalThis.localStorage;
}

// 8. End-to-end serverless flow using the 62-account roster (61 real + 1 test) & staged subphases in os.tmpdir()
const tmpDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'akasha-verify-'));
try {
  const futureSubphaseIso = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
  const pastSubphaseIso = new Date(Date.now() - 60 * 60 * 1000).toISOString();
  const baseSubphases = JSON.parse(fs.readFileSync('server/data/subphases.json', 'utf8'));
  baseSubphases.subphases[0].releaseAt = null;
  baseSubphases.subphases[1].releaseAt = pastSubphaseIso;
  baseSubphases.subphases.push({
    id: 'subfase-3',
    titulo: 'Subfase 3 (fixture de verificación de calendario)',
    releaseAt: futureSubphaseIso,
    boletin: [],
    evidencias: [{ id: 'ev-future-fixture', tipoNodo: 'pista', titulo: 'Fixture', descripcion: 'Fixture' }],
    sospechosos: [],
  });
  fs.writeFileSync(path.join(tmpDataDir, 'subphases.json'), JSON.stringify(baseSubphases));
  fs.copyFileSync('server/data/accounts.json', path.join(tmpDataDir, 'accounts.json'));
  fs.copyFileSync('server/data/akasha_chat.json', path.join(tmpDataDir, 'akasha_chat.json'));
  fs.copyFileSync('server/data/archivo_11_meta.json', path.join(tmpDataDir, 'archivo_11_meta.json'));
  fs.copyFileSync('server/data/archivo_11_chat.json', path.join(tmpDataDir, 'archivo_11_chat.json'));
  fs.copyFileSync('server/data/bitacora_c_meta.json', path.join(tmpDataDir, 'bitacora_c_meta.json'));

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
  assert.equal((await callHandler(sospechososHandler)).status, 401);
  assert.equal((await callHandler(akashaChatHandler)).status, 401);
  assert.equal((await callHandler(boletinCodeHandler)).status, 401);
  assert.equal((await callHandler(archivo11Handler)).status, 401);
  assert.equal(
    (await callHandler(archivo11Handler, { method: 'POST', body: { key: 'BLADE ?' } })).status,
    401,
  );
  assert.equal((await callHandler(perfilMuestraHandler)).status, 401);
  assert.equal((await callHandler(bitacoraCHandler)).status, 401);
  assert.equal(
    (await callHandler(bitacoraCHandler, { method: 'POST', body: { key: 'CENIZA' } })).status,
    401,
  );
  assert.equal((await callHandler(staffInspectHandler)).status, 401);
  assert.equal((await callHandler(accountsStatusHandler)).status, 401);
  assert.equal((await callHandler(staffTicketsHandler)).status, 401);
  assert.equal((await callHandler(ticketsHandler)).status, 401);
  assert.equal(
    (await callHandler(ticketsHandler, { method: 'POST', body: { sospechoso: 'Blade', motivo: 'Motivo de prueba' } })).status,
    401,
  );
  assert.equal(
    (await callHandler(resetPasswordHandler, { method: 'POST', body: { usuario: 'LumoniAglaea2032' } })).status,
    401,
  );

  // --- Phase A: BEFORE scheduled opening (force future openAt) ---
  process.env.AKASHA_OPEN_AT_TEST = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  // Unknown or retired provisional users -> 404 on /api/auth/check, generic 401 on /api/auth/login
  const unknownCheck = await callHandler(checkHandler, {
    method: 'POST',
    body: { usuario: 'UsuarioInexistente2032' },
  });
  assert.equal(unknownCheck.status, 404);
  assert.equal(unknownCheck.json.exists, false);

  assert.equal(
    (await callHandler(loginHandler, { method: 'POST', body: { usuario: 'UsuarioInexistente2032' } })).status,
    401,
  );
  assert.equal(
    (await callHandler(loginHandler, { method: 'POST', body: { usuario: 'StaffElaris2032' } })).status,
    401,
  );
  assert.equal(
    (await callHandler(loginHandler, { method: 'POST', body: { usuario: 'PruebaPiloto2032' } })).status,
    401,
  );

  // Real participant (LumoniAglaea2032) before opening -> 403 scheduled opening notice, no cookie set
  const blockedPartCheck = await callHandler(checkHandler, {
    method: 'POST',
    body: { usuario: 'LumoniAglaea2032' },
  });
  assert.equal(blockedPartCheck.status, 403);
  const blockedPartLogin = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LumoniAglaea2032', password: 'Password123', confirmPassword: 'Password123' },
  });
  assert.equal(blockedPartLogin.status, 403);
  assert.equal(blockedPartLogin.json.openAt, SYSTEM_OPEN_AT);
  assert.match(blockedPartLogin.json.error, /16 de diciembre de 2026/);
  assert.equal(jar.has('akasha_session'), false, 'Blocked participant must not receive session cookie');

  // Participant with pre-existing session cookie before opening -> 403 on /api/case/state
  const forgedPartToken = signToken(
    { usuario: 'LumoniAglaea2032', faccion: 'Lumoni', nombreVisible: 'Aglaea', avatar: null, rol: 'participante' },
    300,
  );
  jar.set('akasha_session', encodeURIComponent(forgedPartToken));
  const blockedPartState = await callHandler(stateHandler);
  assert.equal(blockedPartState.status, 403);
  assert.equal(blockedPartState.json.openAt, SYSTEM_OPEN_AT);
  assert.equal((await callHandler(sospechososHandler)).status, 403);
  assert.equal((await callHandler(ticketsHandler)).status, 403);
  assert.equal((await callHandler(akashaChatHandler)).status, 403);
  assert.equal((await callHandler(boletinCodeHandler)).status, 403);
  assert.equal((await callHandler(archivo11Handler)).status, 403);
  assert.equal((await callHandler(perfilMuestraHandler)).status, 403);
  assert.equal((await callHandler(bitacoraCHandler)).status, 403);
  jar.clear();

  // Test participant account (LostwingsPruebas2032) must also be blocked before opening (no staff privileges)
  assert.equal(
    (await callHandler(checkHandler, { method: 'POST', body: { usuario: 'LostwingsPruebas2032' } })).status,
    403,
  );
  assert.equal(
    (
      await callHandler(loginHandler, {
        method: 'POST',
        body: { usuario: 'LostwingsPruebas2032', password: 'Password123', confirmPassword: 'Password123' },
      })
    ).status,
    403,
  );

  // Real staff (LumoniWriothesleyStaffElaris2032) before opening -> check, validate, register, then login
  const staffCheckBefore = await callHandler(checkHandler, {
    method: 'POST',
    body: { usuario: 'LumoniWriothesleyStaffElaris2032' },
  });
  assert.equal(staffCheckBefore.status, 200);
  assert.deepEqual(staffCheckBefore.json, { exists: true, hasPassword: false });

  // First-login password validation rules (>= 6 chars, no leading/trailing spaces, match confirmPassword)
  assert.equal(
    (
      await callHandler(loginHandler, {
        method: 'POST',
        body: { usuario: 'LumoniWriothesleyStaffElaris2032', password: 'short', confirmPassword: 'short' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await callHandler(loginHandler, {
        method: 'POST',
        body: { usuario: 'LumoniWriothesleyStaffElaris2032', password: '  Staff2032  ', confirmPassword: '  Staff2032  ' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await callHandler(loginHandler, {
        method: 'POST',
        body: { usuario: 'LumoniWriothesleyStaffElaris2032', password: 'StaffClave2032', confirmPassword: 'OtraClave2032' },
      })
    ).status,
    400,
  );

  const staffLoginBefore = await callHandler(loginHandler, {
    method: 'POST',
    body: {
      usuario: 'LumoniWriothesleyStaffElaris2032',
      password: 'StaffClave2032',
      confirmPassword: 'StaffClave2032',
    },
  });
  assert.equal(staffLoginBefore.status, 200);
  assert.equal(staffLoginBefore.json.user.rol, 'staff');
  assert.equal(staffLoginBefore.json.user.faccion, 'Lumoni');
  assert.equal(staffLoginBefore.json.user.nombreVisible, 'Wriothesley');
  assert.match(staffLoginBefore.setCookies[0] || '', /Max-Age=1209600/, 'Session cookie must set 14-day Max-Age');
  assert.equal(jar.has('akasha_progress'), false, 'akasha_progress cookie must never be set');

  const staffCheckAfterReg = await callHandler(checkHandler, {
    method: 'POST',
    body: { usuario: 'LumoniWriothesleyStaffElaris2032' },
  });
  assert.equal(staffCheckAfterReg.status, 200);
  assert.deepEqual(staffCheckAfterReg.json, { exists: true, hasPassword: true });

  const stStaff = await callHandler(stateHandler);
  assert.equal(stStaff.status, 200);
  assert.equal(stStaff.json.unlockedSubphases.length, 3, 'Staff must see all subphases including future releaseAt');
  assert.equal(stStaff.json.staffAheadSubphases.length, 1);
  assert.equal(stStaff.json.staffAheadSubphases[0].id, 'subfase-3');
  const staffPaseSalida = stStaff.json.evidencias.find((e) => e.id === 'ev-pase-salida');
  assert.ok(
    staffPaseSalida && staffPaseSalida.hidden === true,
    'Staff must still receive hidden evidences with hidden: true for preview',
  );

  const inspectRes = await callHandler(staffInspectHandler);
  assert.equal(inspectRes.status, 200);
  assert.equal(inspectRes.setCookies.length, 0, 'staff-inspect must not mutate cookies');
  assert.equal(inspectRes.json.subphases.length, 3);
  assert.equal(inspectRes.json.subphases[2].isFutureByCalendar, true);

  // Staff password status endpoint lists all 62 accounts accurately (including LostwingsPruebas2032 tagged for staff)
  const staffStatusRes = await callHandler(accountsStatusHandler);
  assert.equal(staffStatusRes.status, 200);
  assert.equal(staffStatusRes.json.total, 62);
  assert.equal(staffStatusRes.json.claimedCount, 1);
  assert.equal(
    staffStatusRes.json.accounts.find((a) => a.usuario === 'LumoniWriothesleyStaffElaris2032')?.hasPassword,
    true,
  );
  assert.equal(
    staffStatusRes.json.accounts.find((a) => a.usuario === 'LumoniAglaea2032')?.hasPassword,
    false,
  );
  const testStatusEntry = staffStatusRes.json.accounts.find((a) => a.usuario === 'LostwingsPruebas2032');
  assert.ok(
    testStatusEntry &&
      testStatusEntry.rol === 'participante' &&
      testStatusEntry.faccion === 'Lostwings' &&
      testStatusEntry.hasPassword === false &&
      testStatusEntry.excludeFromTickets === true,
    'Staff password control must list LostwingsPruebas2032 with excludeFromTickets: true',
  );

  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);
  assert.equal((await callHandler(sessionHandler)).status, 401);

  // Returning staff user with wrong password -> 401, with right password via /api/login alias -> 200
  assert.equal(
    (
      await callHandler(loginAliasHandler, {
        method: 'POST',
        body: { usuario: 'LumoniWriothesleyStaffElaris2032', password: 'WrongPassword' },
      })
    ).status,
    401,
  );
  const staffRelogin = await callHandler(loginAliasHandler, {
    method: 'POST',
    body: { usuario: 'LumoniWriothesleyStaffElaris2032', password: 'StaffClave2032' },
  });
  assert.equal(staffRelogin.status, 200);
  assert.match(staffRelogin.setCookies[0] || '', /Max-Age=1209600/);
  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);

  // --- Phase B: AFTER scheduled opening (force past openAt) ---
  process.env.AKASHA_OPEN_AT_TEST = new Date(Date.now() - 60 * 1000).toISOString();

  // Real participant (LumoniAglaea2032) checks, registers password on first login, then logs back in
  const partCheckFirst = await callHandler(checkHandler, {
    method: 'POST',
    body: { usuario: 'LumoniAglaea2032' },
  });
  assert.equal(partCheckFirst.status, 200);
  assert.deepEqual(partCheckFirst.json, { exists: true, hasPassword: false });

  const partLoginAfter = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LumoniAglaea2032', password: 'AglaeaClave2032', confirmPassword: 'AglaeaClave2032' },
  });
  assert.equal(partLoginAfter.status, 200);
  assert.equal(partLoginAfter.json.user.rol, 'participante');
  assert.equal(partLoginAfter.json.user.faccion, 'Lumoni');
  assert.equal(partLoginAfter.json.user.nombreVisible, 'Aglaea');
  assert.match(partLoginAfter.setCookies[0] || '', /Max-Age=1209600/);
  assert.equal(jar.has('akasha_progress'), false);

  const sessPart = await callHandler(sessionHandler);
  assert.equal(sessPart.status, 200);
  assert.equal(sessPart.json.user.usuario, 'LumoniAglaea2032');

  // Protected hidden chat endpoint: 10 visible staff members (Blade hidden) with displayCount: 11, 26 messages, italic "verity" without literal underscores, no *Elaris2032 leaked
  const chatRes = await callHandler(akashaChatHandler);
  assert.equal(chatRes.status, 200);
  assert.equal(chatRes.json.group.title, "Gerencia · /Wrio's 2032");
  assert.equal(chatRes.json.group.date, '14 de diciembre de 2032');
  assert.equal(chatRes.json.group.displayCount, 11, 'Chat group displayCount must remain 11');
  assert.equal(chatRes.json.group.members.length, 10, 'Chat group must list 10 visible staff members (excluding Blade)');
  assert.equal(
    chatRes.json.group.members.some((m) => m.nombre === 'Blade'),
    false,
    'Blade must be excluded from /api/logs/akasha-chat group.members',
  );
  assert.equal(chatRes.json.privateUnlocked, false, 'Without akasha_archivo11 cookie, privateUnlocked must be false');
  assert.equal(
    'privateThreadPreview' in chatRes.json,
    false,
    'Without akasha_archivo11 cookie, privateThreadPreview must be omitted',
  );
  assert.equal(
    /\bBlade\b|privateThreadPreview/i.test(chatRes.text),
    false,
    'Blade and privateThreadPreview must not appear anywhere in locked /api/logs/akasha-chat payload',
  );
  assert.equal(chatRes.json.messages.length, 26, 'Chat must return all 26 messages');
  assert.equal(
    /Elaris2032/i.test(chatRes.text),
    false,
    'Chat API payload must never leak login usernames (*Elaris2032)',
  );
  for (const member of chatRes.json.group.members) {
    assert.equal('usuario' in member, false, 'Group member must not expose usuario');
    assert.match(member.avatar, /^\/assets\/retratos\/[A-Za-z0-9_]+\.webp$/);
  }
  const msg5 = chatRes.json.messages[4];
  assert.equal(msg5.sender, 'Wriothesley');
  assert.equal(msg5.color, '#7fb3c8');
  assert.ok(
    msg5.parts.some((p) => p.type === 'em' && p.text === 'verity'),
    'Message 5 must render verity as structured italic part',
  );
  assert.equal(
    JSON.stringify(msg5.parts).includes('_verity_'),
    false,
    'Message 5 must not contain literal underscores around verity',
  );
  const msg18 = chatRes.json.messages[17];
  assert.ok(
    msg18.parts.some(
      (p) =>
        p.type === 'strong' &&
        p.text === 'la quiero encendida y vigilando cada maldito inicio de sesión que caiga ahí.',
    ),
    'Message 18 must keep bold emphasis part',
  );
  for (const m of chatRes.json.messages) {
    assert.match(m.avatar, /^\/assets\/retratos\/[A-Za-z0-9_]+\.webp$/, `Missing sender avatar for ${m.sender}`);
    for (const r of m.reactions) {
      assert.equal(r.count, r.users.length);
      for (const u of r.users) {
        assert.match(u.avatar, /^\/assets\/retratos\/[A-Za-z0-9_]+\.webp$/, `Missing reactor avatar for ${u.nombre}`);
      }
    }
  }
  assert.equal(chatRes.json.systemAlert.text, '⚠ Terminal Akasha · Nuevo inicio de sesión registrado.');
  assert.equal(chatRes.json.systemAlert.area, 'Lumoni');
  assert.ok(!Number.isNaN(Date.parse(chatRes.json.systemAlert.timestamp)));

  // Hidden Boletin 5-click code endpoint: returns binary + modalMessage, never expectedKey
  const boletinCodeRes = await callHandler(boletinCodeHandler);
  assert.equal(boletinCodeRes.status, 200);
  assert.equal(
    boletinCodeRes.json.message,
    'Código de acceso. ¿Tal vez te sea útil para la conversación?',
  );
  assert.equal(
    boletinCodeRes.json.code,
    '01001011 01100101 01110010 01010110 01001100 01011001 01001111 01100001 01001010 01110001 00111101 00111101',
  );
  assert.equal(
    /BLADE|expectedKey/i.test(boletinCodeRes.text),
    false,
    '/api/logs/boletin-code must never leak expectedKey or BLADE ?',
  );

  // Hidden Archivo 11 endpoint: locked before key, rejects wrong key with 403, unlocks with "BLADE ?" & sets akasha_archivo11 cookie
  const archivo11Locked = await callHandler(archivo11Handler);
  assert.equal(archivo11Locked.status, 200);
  assert.deepEqual(archivo11Locked.json, { locked: true });
  assert.equal(
    /Blade|PENDIENTE|pizarrón|grinch/i.test(archivo11Locked.text),
    false,
    'Locked /api/logs/archivo-11 must not leak Blade or messages',
  );

  const archivo11Wrong = await callHandler(archivo11Handler, {
    method: 'POST',
    body: { key: 'CLAVE INCORRECTA' },
  });
  assert.equal(archivo11Wrong.status, 403);
  assert.equal(archivo11Wrong.json.error, 'Código incorrecto.');
  assert.equal(/Blade/i.test(archivo11Wrong.text), false, 'Wrong-key response must not hint at Blade');
  assert.equal(jar.has('akasha_archivo11'), false);

  const archivo11Unlock = await callHandler(archivo11Handler, {
    method: 'POST',
    body: { key: '  blade ? ' },
  });
  assert.equal(archivo11Unlock.status, 200);
  assert.equal(archivo11Unlock.json.ok, true);
  assert.equal(archivo11Unlock.json.locked, false);
  assert.equal(jar.has('akasha_archivo11'), true, 'Valid key must set HttpOnly akasha_archivo11 cookie');
  assert.match(archivo11Unlock.setCookies[0] || '', /akasha_archivo11=.*HttpOnly/);
  assert.match(archivo11Unlock.setCookies[0] || '', /Max-Age=1209600/);
  assert.equal(archivo11Unlock.json.chat.contact.nombre, 'Blade');
  assert.equal(archivo11Unlock.json.chat.contact.avatar, '/assets/retratos/Blade_PFP.webp');
  assert.equal(archivo11Unlock.json.chat.date, '14 de diciembre de 2032');
  assert.equal(
    archivo11Unlock.json.chat.systemFooter,
    'Archivo cifrado · Última sincronización: 14/12/2032 02:04',
  );
  assert.equal(archivo11Unlock.json.chat.messages.length, 20, 'Archivo 11 must return all 20 definitive messages');
  assert.equal(/\[PENDIENTE\]/i.test(archivo11Unlock.text), false, 'Archivo 11 must not contain [PENDIENTE]');
  assert.equal(/Elaris2032/i.test(archivo11Unlock.text), false, 'Archivo 11 payload must never leak login usernames');
  for (const m of archivo11Unlock.json.chat.messages) {
    assert.match(m.avatar, /^\/assets\/retratos\/[A-Za-z0-9_]+\.webp$/, `Missing sender avatar for ${m.sender}`);
    if (m.sender === 'Wriothesley') {
      assert.equal(m.color, '#7fb3c8');
      assert.equal(m.side, 'right');
      assert.equal(m.avatar, '/assets/retratos/Wriothesley_PFP.webp');
    } else {
      assert.equal(m.sender, 'Blade');
      assert.equal(m.color, '#c44d58');
      assert.equal(m.side, 'left');
      assert.equal(m.avatar, '/assets/retratos/Blade_PFP.webp');
    }
    assert.ok(Array.isArray(m.parts) && m.parts.length > 0);
  }
  assert.equal(archivo11Unlock.json.chat.messages[0].time, '01:40');
  assert.equal(archivo11Unlock.json.chat.messages[0].sender, 'Wriothesley');
  assert.equal(
    archivo11Unlock.json.chat.messages[0].parts[0].text,
    'te saqué de la lista visible del grupo antes de que el doctor empezara con otro sermón de tres párrafos',
  );
  assert.equal(archivo11Unlock.json.chat.messages[19].time, '02:04');
  assert.equal(archivo11Unlock.json.chat.messages[19].sender, 'Blade');
  assert.equal(archivo11Unlock.json.chat.messages[19].parts[0].text, 'No me importa el pizarrón.');
  const linkedMessages = archivo11Unlock.json.chat.messages.filter((m) => Boolean(m.avatarLink));
  assert.equal(linkedMessages.length, 1, 'Only a single Archivo 11 message may link to /bitacora-c');
  assert.equal(linkedMessages[0].id, 'a11-14');
  assert.equal(linkedMessages[0].sender, 'Wriothesley');
  assert.equal(linkedMessages[0].time, '01:59');
  assert.equal(linkedMessages[0].avatarLink, '/bitacora-c');

  // With valid akasha_archivo11 cookie, /api/logs/akasha-chat must return privateUnlocked: true + privateThreadPreview without leaking usuario
  const chatUnlockedRes = await callHandler(akashaChatHandler);
  assert.equal(chatUnlockedRes.status, 200);
  assert.equal(chatUnlockedRes.json.privateUnlocked, true);
  assert.deepEqual(chatUnlockedRes.json.privateThreadPreview, {
    id: 'archivo-11',
    title: 'Blade',
    avatar: '/assets/retratos/Blade_PFP.webp',
    lastMessage: 'No me importa el pizarrón.',
    lastTime: '02:04',
  });
  assert.equal(
    chatUnlockedRes.json.group.members.length,
    10,
    'Even when unlocked, group.members must stay at 10 visible staff members',
  );
  assert.equal(chatUnlockedRes.json.group.displayCount, 11);
  assert.equal(
    /Elaris2032/i.test(chatUnlockedRes.text),
    false,
    'Unlocked /api/logs/akasha-chat must never leak login usernames',
  );

  // Hidden Perfil 1-click color swatches endpoint: lossless truecolor RGB PNGs with exact pixel values and zero text leaks
  const perfilMuestraRes = await callHandler(perfilMuestraHandler);
  assert.equal(perfilMuestraRes.status, 200);
  assert.equal(
    perfilMuestraRes.json.message,
    'Muestra de registro. ¿Tal vez te sea útil para otro archivo?',
  );
  assert.equal(Array.isArray(perfilMuestraRes.json.swatches), true);
  assert.equal(perfilMuestraRes.json.swatches.length, 2);
  assert.equal(
    /#?58564D|#?52415A|XVMRAZ|CENIZA/i.test(perfilMuestraRes.text),
    false,
    '/api/logs/perfil-muestra must never include literal hex codes, Atbash, or key strings',
  );

  function decodeAndVerifySolidPng(dataUrl, expectedRgb) {
    assert.match(dataUrl, /^data:image\/png;base64,[A-Za-z0-9+/=]+$/);
    const buf = Buffer.from(dataUrl.slice('data:image/png;base64,'.length), 'base64');
    assert.deepEqual(buf.subarray(0, 8), Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]));
    let offset = 8;
    let width = 0;
    let height = 0;
    const idatParts = [];
    const chunkTypes = [];
    while (offset < buf.length) {
      const len = buf.readUInt32BE(offset);
      const type = buf.subarray(offset + 4, offset + 8).toString('ascii');
      const data = buf.subarray(offset + 8, offset + 8 + len);
      chunkTypes.push(type);
      if (type === 'IHDR') {
        width = data.readUInt32BE(0);
        height = data.readUInt32BE(4);
        assert.equal(width, 120);
        assert.equal(height, 120);
        assert.equal(data[8], 8, 'PNG must be 8-bit depth');
        assert.equal(data[9], 2, 'PNG must be truecolor RGB (colorType 2, no alpha)');
        assert.equal(data[10], 0);
        assert.equal(data[11], 0);
        assert.equal(data[12], 0);
      } else if (type === 'IDAT') {
        idatParts.push(data);
      }
      offset += 12 + len;
    }
    assert.deepEqual(
      chunkTypes,
      ['IHDR', 'IDAT', 'IEND'],
      'Swatch PNG must contain only IHDR, IDAT, IEND (no ICC or text metadata chunks)',
    );
    const raw = zlib.inflateSync(Buffer.concat(idatParts));
    const stride = 1 + width * 3;
    assert.equal(raw.length, height * stride);
    for (let y = 0; y < height; y += 1) {
      assert.equal(raw[y * stride], 0, 'Scanline filter byte must be 0');
      for (let x = 0; x < width; x += 1) {
        const px = y * stride + 1 + x * 3;
        assert.equal(raw[px], expectedRgb[0]);
        assert.equal(raw[px + 1], expectedRgb[1]);
        assert.equal(raw[px + 2], expectedRgb[2]);
      }
    }
  }
  decodeAndVerifySolidPng(perfilMuestraRes.json.swatches[0], [88, 86, 77]);
  decodeAndVerifySolidPng(perfilMuestraRes.json.swatches[1], [82, 65, 90]);

  // Bitácora C endpoint: requires akasha_archivo11 (403 without), locked until CENIZA, sets HttpOnly akasha_bitacorac
  const bitacoraLockedWithA11 = await callHandler(bitacoraCHandler);
  assert.equal(bitacoraLockedWithA11.status, 200);
  assert.deepEqual(bitacoraLockedWithA11.json, { locked: true });
  assert.equal(
    /GIVE GIFTS|CENIZA|58564D|52415A/i.test(bitacoraLockedWithA11.text),
    false,
    'Locked /api/logs/bitacora-c must not leak game config or keys',
  );

  const bitacoraWrongKey = await callHandler(bitacoraCHandler, {
    method: 'POST',
    body: { key: 'CLAVE ERRONEA' },
  });
  assert.equal(bitacoraWrongKey.status, 403);
  assert.equal(bitacoraWrongKey.json.error, 'Código incorrecto.');
  assert.equal(jar.has('akasha_bitacorac'), false);

  const bitacoraUnlock = await callHandler(bitacoraCHandler, {
    method: 'POST',
    body: { key: '  ceniza  ' },
  });
  assert.equal(bitacoraUnlock.status, 200);
  assert.equal(bitacoraUnlock.json.ok, true);
  assert.equal(bitacoraUnlock.json.locked, false);
  assert.equal(jar.has('akasha_bitacorac'), true, 'Valid CENIZA key must set HttpOnly akasha_bitacorac cookie');
  assert.match(bitacoraUnlock.setCookies[0] || '', /akasha_bitacorac=.*HttpOnly/);
  assert.match(bitacoraUnlock.setCookies[0] || '', /Max-Age=1209600/);
  assert.deepEqual(bitacoraUnlock.json.config, {
    phase1Title: 'GIVE GIFTS',
    phase2Title: 'GIVE GIFTS ?',
    giftsPerChildPerCycle: 3,
    reopenDelayMs: 5000,
    fireDurationMs: 7500,
    impactDurationMs: 220,
    snowDurationMs: 4000,
    redirectTo: '/archivo-11',
  });
  assert.equal(
    /CENIZA|expectedKey|swatchColors|58564D|52415A/i.test(bitacoraUnlock.text),
    false,
    'Unlocked /api/logs/bitacora-c must not leak expectedKey or swatchColors',
  );

  const bitacoraUnlockedGet = await callHandler(bitacoraCHandler);
  assert.equal(bitacoraUnlockedGet.status, 200);
  assert.equal(bitacoraUnlockedGet.json.locked, false);
  assert.equal(bitacoraUnlockedGet.json.config.phase1Title, 'GIVE GIFTS');
  assert.equal(bitacoraUnlockedGet.json.config.phase2Title, 'GIVE GIFTS ?');

  // Without akasha_archivo11 cookie, /api/logs/bitacora-c must respond 403 for both GET and POST
  jar.delete('akasha_bitacorac');
  jar.delete('akasha_archivo11');
  assert.equal((await callHandler(bitacoraCHandler)).status, 403);
  assert.equal(
    (await callHandler(bitacoraCHandler, { method: 'POST', body: { key: 'CENIZA' } })).status,
    403,
  );
  assert.equal(jar.has('akasha_bitacorac'), false);

  // Restore akasha_archivo11 for subsequent Archivo 11 verification
  const archivo11Reunlock = await callHandler(archivo11Handler, {
    method: 'POST',
    body: { key: '  blade ? ' },
  });
  assert.equal(archivo11Reunlock.status, 200);

  // Subsequent GET with akasha_archivo11 cookie remains unlocked; spaceless "blade?" is also accepted
  const archivo11UnlockedGet = await callHandler(archivo11Handler);
  assert.equal(archivo11UnlockedGet.status, 200);
  assert.equal(archivo11UnlockedGet.json.locked, false);
  assert.equal(archivo11UnlockedGet.json.chat.contact.nombre, 'Blade');
  assert.equal(archivo11UnlockedGet.json.chat.messages.length, 20);
  assert.equal(archivo11UnlockedGet.json.chat.date, '14 de diciembre de 2032');
  assert.equal(
    archivo11UnlockedGet.json.chat.systemFooter,
    'Archivo cifrado · Última sincronización: 14/12/2032 02:04',
  );

  jar.delete('akasha_archivo11');
  const archivo11CompactUnlock = await callHandler(archivo11Handler, {
    method: 'POST',
    body: { key: 'blade?' },
  });
  assert.equal(archivo11CompactUnlock.status, 200);
  assert.equal(archivo11CompactUnlock.json.locked, false);
  jar.delete('akasha_archivo11');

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
  assert.equal(
    stPart.json.evidencias.some((e) => e.id === 'ev-pase-salida' || e.hidden === true),
    false,
    'Hidden evidences must be excluded for participante accounts',
  );
  assert.equal(
    stPart.text.includes('pase_salida.png'),
    false,
    'Hidden evidence filename must not appear in participant API JSON payload',
  );

  // Participant cannot access staff endpoints even with spoofed headers/query
  const deniedInspect = await callHandler(staffInspectHandler, {
    url: '/api/case/staff-inspect?rol=staff',
    headers: { 'x-role': 'staff' },
  });
  assert.equal(deniedInspect.status, 403);
  assert.equal(
    (await callHandler(accountsStatusHandler, { headers: { 'x-role': 'staff' } })).status,
    403,
  );
  assert.equal(
    (
      await callHandler(resetPasswordHandler, {
        method: 'POST',
        body: { usuario: 'LumoniAglaea2032' },
        headers: { 'x-role': 'staff' },
      })
    ).status,
    403,
  );
  assert.equal(
    (await callHandler(staffTicketsHandler, { headers: { 'x-role': 'staff' } })).status,
    403,
  );

  // Participant tickets flow: candidates exclude self & excludeFromTickets accounts, include Blade inside Lumoni, no usernames leaked
  const myTicketsInitial = await callHandler(ticketsHandler);
  assert.equal(myTicketsInitial.status, 200);
  assert.equal(myTicketsInitial.json.tickets.length, 0);
  assert.equal(
    myTicketsInitial.json.candidates.length,
    60,
    'Real user candidates must list the 60 other real accounts (excluding self and excludeFromTickets)',
  );
  assert.equal(
    myTicketsInitial.json.candidates.some((c) => c.nombreVisible === 'Aglaea'),
    false,
    'Candidates must exclude the logged-in user',
  );
  assert.equal(
    myTicketsInitial.json.candidates.some((c) => c.nombreVisible === 'Pruebas'),
    false,
    'Candidates must exclude accounts with excludeFromTickets: true',
  );
  assert.equal(
    myTicketsInitial.json.candidates.filter((c) => c.faccion === 'Lostwings').length,
    6,
    'Lostwings picker must show only the 6 real Lostwings accounts',
  );
  const bladeCandidate = myTicketsInitial.json.candidates.find((c) => c.nombreVisible === 'Blade');
  assert.ok(bladeCandidate && bladeCandidate.faccion === 'Lumoni', 'Blade must appear inside Lumoni');
  assert.equal(
    /StaffElaris2032|2032/.test(JSON.stringify(myTicketsInitial.json.candidates)),
    false,
    'Candidates payload must not expose full login usernames',
  );

  // Ticket validation: self-report, excluded test account (by usuario or nombreVisible), unknown suspect, motivo < 10 or > 600 chars
  assert.equal(
    (
      await callHandler(ticketsHandler, {
        method: 'POST',
        body: { sospechoso: 'LumoniAglaea2032', motivo: 'No debería poder reportarme a mí misma.' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await callHandler(ticketsHandler, {
        method: 'POST',
        body: { sospechoso: 'LostwingsPruebas2032', motivo: 'Intento manual contra cuenta de pruebas por usuario.' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await callHandler(ticketsHandler, {
        method: 'POST',
        body: { sospechoso: 'Pruebas', motivo: 'Intento manual contra cuenta de pruebas por nombre visible.' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await callHandler(ticketsHandler, {
        method: 'POST',
        body: { sospechoso: 'PersonajeInexistente', motivo: 'Motivo válido de más de diez caracteres.' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await callHandler(ticketsHandler, {
        method: 'POST',
        body: { sospechoso: 'Blade', motivo: 'Corto' },
      })
    ).status,
    400,
  );
  assert.equal(
    (
      await callHandler(ticketsHandler, {
        method: 'POST',
        body: { sospechoso: 'Blade', motivo: 'x'.repeat(601) },
      })
    ).status,
    400,
  );

  // Submit two tickets from the same participant (singlePerUser: false)
  const firstTicket = await callHandler(ticketsHandler, {
    method: 'POST',
    body: {
      sospechoso: 'LumoniBladeStaffElaris2032',
      motivo: 'Se encontraron notas cifradas cerca de la zona de ensamblaje.',
    },
  });
  assert.equal(firstTicket.status, 201);
  assert.match(firstTicket.json.ticket.id, /^TK-[A-Z0-9]{6}$/);
  assert.equal(firstTicket.json.ticket.sospechosoNombre, 'Blade');
  assert.equal(firstTicket.json.ticket.sospechosoAvatar, '/assets/retratos/Blade_PFP.webp');
  assert.equal('sospechoso' in firstTicket.json.ticket, false, 'Participant ticket must not expose suspect login username');

  await new Promise((r) => setTimeout(r, 15));
  const secondTicket = await callHandler(ticketsHandler, {
    method: 'POST',
    body: {
      sospechoso: 'Albedo',
      motivo: 'Coincidencia de horarios entre el boletín y el pase de salida.',
    },
  });
  assert.equal(secondTicket.status, 201);
  assert.match(secondTicket.json.ticket.id, /^TK-[A-Z0-9]{6}$/);
  assert.equal(secondTicket.json.ticket.sospechosoNombre, 'Albedo');

  const myTicketsAfter = await callHandler(ticketsHandler);
  assert.equal(myTicketsAfter.status, 200);
  assert.deepEqual(
    myTicketsAfter.json.tickets.map((t) => t.id),
    [secondTicket.json.ticket.id, firstTicket.json.ticket.id],
    'My tickets must be ordered newest first',
  );

  // Public anonymous /api/case/sospechosos endpoint: strict filtering, alphabetical ordering, zero metadata leak
  const ticketsFile = path.join(tmpDataDir, 'tickets.local.json');
  const rawLocalTickets = JSON.parse(fs.readFileSync(ticketsFile, 'utf8'));
  const augmentedTickets = [
    ...rawLocalTickets,
    {
      id_ticket: 'TK-IGN001',
      fecha: '2026-12-16T01:00:00.000Z',
      usuario: 'LumoniAglaea2032',
      faccion: 'Lumoni',
      Sospechoso: '  blade  ',
      Motivo: '  Acceso fuera de turno detectado en bitácora.  ',
      estado: 'abierto',
    },
    {
      id_ticket: 'TK-IGN005',
      fecha: '2026-12-16T01:02:00.000Z',
      usuario: 'LumoniAglaea2032',
      faccion: 'Lumoni',
      sospechoso: '  dr.   rátio ',
      motivo: 'Anotaciones en el tablero de gerencia.',
      estado: 'abierto',
    },
    {
      id: 'TK-IGN002',
      fecha: '2026-12-16T01:05:00.000Z',
      usuario: 'LumoniAglaea2032',
      faccion: 'Lumoni',
      sospechoso: 'LostwingsPruebas2032',
      motivo: 'Cuenta excluida de tickets no debe mostrarse.',
      estado: 'pendiente',
    },
    {
      id: 'TK-IGN003',
      fecha: '2026-12-16T01:06:00.000Z',
      usuario: 'LumoniAglaea2032',
      faccion: 'Lumoni',
      sospechoso: 'CuentaFantasma',
      motivo: 'Cuenta inexistente debe omitirse.',
    },
    {
      id: 'TK-IGN004',
      fecha: '2026-12-16T01:07:00.000Z',
      usuario: 'LumoniAglaea2032',
      faccion: 'Lumoni',
      sospechoso: 'Albedo',
      motivo: '   ',
    },
    { id: '', fecha: '', usuario: '', faccion: '', sospechoso: '', motivo: '' },
  ];
  fs.writeFileSync(ticketsFile, JSON.stringify(augmentedTickets, null, 2));
  try {
    const publicSuspectsRes = await callHandler(sospechososHandler);
    assert.equal(publicSuspectsRes.status, 200);
    assert.deepEqual(Object.keys(publicSuspectsRes.json), ['suspects']);
    assert.deepEqual(publicSuspectsRes.json.suspects, [
      {
        nombre: 'Albedo',
        avatar: '/assets/retratos/Albedo_PFP.webp',
        motivos: ['Coincidencia de horarios entre el boletín y el pase de salida.'],
      },
      {
        nombre: 'Blade',
        avatar: '/assets/retratos/Blade_PFP.webp',
        motivos: [
          'Acceso fuera de turno detectado en bitácora.',
          'Se encontraron notas cifradas cerca de la zona de ensamblaje.',
        ],
      },
      {
        nombre: 'Dr. Ratio',
        avatar: '/assets/retratos/DrRatio_PFP.webp',
        motivos: ['Anotaciones en el tablero de gerencia.'],
      },
    ]);
    for (const s of publicSuspectsRes.json.suspects) {
      assert.deepEqual(
        Object.keys(s).sort(),
        ['avatar', 'motivos', 'nombre'],
        'Public suspect entry must expose ONLY nombre, avatar, and motivos',
      );
    }
    assert.equal(
      /id_ticket|TK-|fecha|usuario|faccion|estado|Elaris2032|Aglaea|Pruebas|Lumoni|Fireflies|Lostwings/i.test(
        publicSuspectsRes.text,
      ),
      false,
      '/api/case/sospechosos must never expose id_ticket, fecha, usuario, faccion, estado, credentials, or excluded accounts',
    );

    // Malformed local JSON must fail with HTTP 500 error (never silent empty suspects)
    fs.writeFileSync(ticketsFile, '{malformed-json', 'utf8');
    const badLocalRes = await callHandler(sospechososHandler);
    assert.equal(badLocalRes.status, 500, 'Malformed local tickets JSON must return 500');
    assert.equal(typeof badLocalRes.json?.error, 'string');
    assert.equal('suspects' in (badLocalRes.json || {}), false);

    // Non-array local JSON must also fail with HTTP 500 error
    fs.writeFileSync(ticketsFile, JSON.stringify({ notAnArray: true }), 'utf8');
    const nonArrayLocalRes = await callHandler(sospechososHandler);
    assert.equal(nonArrayLocalRes.status, 500, 'Non-array local tickets JSON must return 500');
    assert.equal('suspects' in (nonArrayLocalRes.json || {}), false);

    // Upstream GAS failure must fail with HTTP 502 error (never silent empty suspects)
    const savedFetch = globalThis.fetch;
    const savedGasUrl = process.env.AKASHA_GAS_URL;
    const savedGasSecret = process.env.AKASHA_GAS_SECRET;
    try {
      process.env.AKASHA_GAS_URL = 'https://script.google.com/macros/s/fail-test/exec';
      process.env.AKASHA_GAS_SECRET = 'gas-fail-secret';
      globalThis.fetch = async () => ({
        ok: false,
        status: 500,
        text: async () => JSON.stringify({ ok: false, error: 'GAS offline' }),
      });
      const gasFailRes = await callHandler(sospechososHandler);
      assert.equal(gasFailRes.status, 502, 'Upstream GAS failure must return 502');
      assert.equal(typeof gasFailRes.json?.error, 'string');
      assert.equal('suspects' in (gasFailRes.json || {}), false);
    } finally {
      globalThis.fetch = savedFetch;
      if (savedGasUrl === undefined) delete process.env.AKASHA_GAS_URL;
      else process.env.AKASHA_GAS_URL = savedGasUrl;
      if (savedGasSecret === undefined) delete process.env.AKASHA_GAS_SECRET;
      else process.env.AKASHA_GAS_SECRET = savedGasSecret;
    }
  } finally {
    fs.writeFileSync(ticketsFile, JSON.stringify(rawLocalTickets, null, 2));
  }

  // Staff resets LumoniAglaea2032's password and inspects all tickets in newest-first order
  assert.equal(
    (
      await callHandler(loginHandler, {
        method: 'POST',
        body: { usuario: 'LumoniWriothesleyStaffElaris2032', password: 'StaffClave2032' },
      })
    ).status,
    200,
  );
  const staffTicketsRes = await callHandler(staffTicketsHandler);
  assert.equal(staffTicketsRes.status, 200);
  assert.equal(staffTicketsRes.json.total, 2);
  assert.deepEqual(
    staffTicketsRes.json.tickets.map((t) => t.id),
    [secondTicket.json.ticket.id, firstTicket.json.ticket.id],
    'Staff inbox must list tickets newest first',
  );
  assert.equal(staffTicketsRes.json.tickets[1].usuario, 'LumoniAglaea2032');
  assert.equal(staffTicketsRes.json.tickets[1].sospechosoNombre, 'Blade');
  assert.equal(staffTicketsRes.json.tickets[1].sospechosoAvatar, '/assets/retratos/Blade_PFP.webp');
  const resetRes = await callHandler(resetPasswordHandler, {
    method: 'POST',
    body: { usuario: 'LumoniAglaea2032' },
  });
  assert.equal(resetRes.status, 200);
  assert.deepEqual(resetRes.json, { ok: true, usuario: 'LumoniAglaea2032' });
  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);

  const checkAfterReset = await callHandler(checkHandler, {
    method: 'POST',
    body: { usuario: 'LumoniAglaea2032' },
  });
  assert.equal(checkAfterReset.status, 200);
  assert.deepEqual(checkAfterReset.json, { exists: true, hasPassword: false });

  // Participant re-registers a new password after reset
  const partReregister = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LumoniAglaea2032', password: 'NuevaClave2032', confirmPassword: 'NuevaClave2032' },
  });
  assert.equal(partReregister.status, 200);

  // Verify Fireflies & Lostwings participants also register and log in cleanly after opening
  for (const [usuario, faccion] of [
    ['FirefliesAlbedo2032', 'Fireflies'],
    ['LostwingsAlyosha2032', 'Lostwings'],
  ]) {
    const res = await callHandler(loginHandler, {
      method: 'POST',
      body: { usuario, password: `${faccion}2032!`, confirmPassword: `${faccion}2032!` },
    });
    assert.equal(res.status, 200);
    assert.equal(res.json.user.faccion, faccion);
  }

  // Verify LostwingsPruebas2032: full participante UI/API view (no staff privileges), receives 61 real candidates
  const testAccLogin = await callHandler(loginHandler, {
    method: 'POST',
    body: { usuario: 'LostwingsPruebas2032', password: 'PruebasClave2032!', confirmPassword: 'PruebasClave2032!' },
  });
  assert.equal(testAccLogin.status, 200);
  assert.equal(testAccLogin.json.user.rol, 'participante');
  assert.equal(testAccLogin.json.user.faccion, 'Lostwings');
  assert.equal(testAccLogin.json.user.nombreVisible, 'Pruebas');
  assert.equal(testAccLogin.json.user.avatar, '/assets/retratos/Gaming_PFP.webp');

  const testAccState = await callHandler(stateHandler, {
    url: '/api/case/state?rol=staff',
    headers: { 'x-role': 'staff' },
  });
  assert.equal(testAccState.status, 200);
  assert.equal('staffAheadSubphases' in testAccState.json, false, 'Test account must not receive staff metadata');
  assert.equal(
    testAccState.json.evidencias.some((e) => e.id === 'ev-pase-salida' || e.hidden === true),
    false,
    'Hidden evidences must remain hidden for LostwingsPruebas2032',
  );
  assert.equal(
    (await callHandler(staffInspectHandler, { headers: { 'x-role': 'staff' } })).status,
    403,
  );
  assert.equal(
    (await callHandler(accountsStatusHandler, { headers: { 'x-role': 'staff' } })).status,
    403,
  );
  assert.equal(
    (
      await callHandler(resetPasswordHandler, {
        method: 'POST',
        body: { usuario: 'LumoniAglaea2032' },
        headers: { 'x-role': 'staff' },
      })
    ).status,
    403,
  );
  assert.equal(
    (await callHandler(staffTicketsHandler, { headers: { 'x-role': 'staff' } })).status,
    403,
  );

  const testAccTickets = await callHandler(ticketsHandler);
  assert.equal(testAccTickets.status, 200);
  assert.equal(
    testAccTickets.json.candidates.length,
    61,
    'LostwingsPruebas2032 must receive all 61 real accounts as ticket candidates',
  );
  assert.equal(
    testAccTickets.json.candidates.some((c) => c.nombreVisible === 'Pruebas'),
    false,
    'LostwingsPruebas2032 must not appear in its own candidates list',
  );
  assert.equal(
    testAccTickets.json.candidates.filter((c) => c.faccion === 'Lostwings').length,
    6,
    'LostwingsPruebas2032 must see the 6 real Lostwings accounts in the picker',
  );
  assert.equal(
    (
      await callHandler(ticketsHandler, {
        method: 'POST',
        body: { sospechoso: 'LostwingsPruebas2032', motivo: 'No debería poder reportar la cuenta de pruebas.' },
      })
    ).status,
    400,
  );

  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);
  assert.equal((await callHandler(sessionHandler)).status, 401);

  // 9. Verify server/dev.js routes /registro-akasha cleanly while keeping /api/* and /assets/* intact
  const devSrv = createDevServer();
  await new Promise((resolve) => devSrv.listen(0, '127.0.0.1', resolve));
  try {
    const { port: devPort } = devSrv.address();
    const base = `http://127.0.0.1:${devPort}`;

    const chatPageRes = await fetch(`${base}/registro-akasha`);
    assert.equal(chatPageRes.status, 200);
    assert.match(chatPageRes.headers.get('content-type') || '', /text\/html/);
    const chatPageHtml = await chatPageRes.text();
    assert.ok(chatPageHtml.includes('/api/logs/akasha-chat'));
    assert.equal(/te vas a quedar pelón|Elaris2032/i.test(chatPageHtml), false);

    const chatPageSlashRes = await fetch(`${base}/registro-akasha/`);
    assert.equal(chatPageSlashRes.status, 200);

    const archivo11PageRes = await fetch(`${base}/archivo-11`);
    assert.equal(archivo11PageRes.status, 200);
    assert.match(archivo11PageRes.headers.get('content-type') || '', /text\/html/);
    const archivo11Html = await archivo11PageRes.text();
    assert.ok(archivo11Html.includes('/api/logs/archivo-11'));
    assert.equal(/Blade|01001011|Elaris2032/i.test(archivo11Html), false);

    const archivo11SlashRes = await fetch(`${base}/archivo-11/`);
    assert.equal(archivo11SlashRes.status, 200);

    const bitacoraCPageRes = await fetch(`${base}/bitacora-c`);
    assert.equal(bitacoraCPageRes.status, 200);
    assert.match(bitacoraCPageRes.headers.get('content-type') || '', /text\/html/);
    const bitacoraCHtml = await bitacoraCPageRes.text();
    assert.ok(bitacoraCHtml.includes('/api/logs/bitacora-c'));
    assert.equal(/CENIZA|XVMRAZ|AudioContext|webkitAudioContext|<audio|GIVE GIFTS/i.test(bitacoraCHtml), false);

    const bitacoraCSlashRes = await fetch(`${base}/bitacora-c/`);
    assert.equal(bitacoraCSlashRes.status, 200);

    const unauthApiRes = await fetch(`${base}/api/logs/akasha-chat`);
    assert.equal(unauthApiRes.status, 401);

    const unauthBoletinCodeRes = await fetch(`${base}/api/logs/boletin-code`);
    assert.equal(unauthBoletinCodeRes.status, 401);

    const unauthArchivo11Res = await fetch(`${base}/api/logs/archivo-11`);
    assert.equal(unauthArchivo11Res.status, 401);

    const unauthPerfilMuestraRes = await fetch(`${base}/api/logs/perfil-muestra`);
    assert.equal(unauthPerfilMuestraRes.status, 401);

    const unauthBitacoraCRes = await fetch(`${base}/api/logs/bitacora-c`);
    assert.equal(unauthBitacoraCRes.status, 401);

    assert.equal((await fetch(`${base}/api/logs/inexistente`)).status, 404);
    assert.equal((await fetch(`${base}/api/auth/session`)).status, 401);
    assert.equal((await fetch(`${base}/api/case/state`)).status, 401);
    assert.equal((await fetch(`${base}/api/case/sospechosos`)).status, 401);
    assert.equal((await fetch(`${base}/api/case/staff-inspect`)).status, 401);
    assert.equal((await fetch(`${base}/api/staff/accounts-status`)).status, 401);
    assert.equal((await fetch(`${base}/api/staff/tickets`)).status, 401);
    assert.equal((await fetch(`${base}/api/tickets`)).status, 401);
    assert.equal(
      (
        await fetch(`${base}/api/staff/reset-password`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ usuario: 'LumoniAglaea2032' }),
        })
      ).status,
      401,
    );
    assert.equal(
      (
        await fetch(`${base}/api/auth/check`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ usuario: 'UsuarioInexistente2032' }),
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await fetch(`${base}/api/login`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ usuario: 'UsuarioInexistente2032' }),
        })
      ).status,
      401,
    );

    const assetRes = await fetch(`${base}/assets/retratos/Wriothesley_PFP.webp`);
    assert.equal(assetRes.status, 200);
    assert.match(assetRes.headers.get('content-type') || '', /image\/webp/);

    const blockedServerData = await fetch(`${base}/server/data/akasha_chat.json`);
    assert.equal(blockedServerData.status, 404);
    assert.equal((await fetch(`${base}/server/data/archivo_11_meta.json`)).status, 404);
    assert.equal((await fetch(`${base}/server/data/archivo_11_chat.json`)).status, 404);
    assert.equal((await fetch(`${base}/server/data/bitacora_c_meta.json`)).status, 404);
  } finally {
    await new Promise((resolve) => devSrv.close(resolve));
  }

  console.log(
    'ALL CHECKS PASSED: decoders, scrypt password store (local + GAS contract), 2-step login & staff reset endpoints, investigation tickets (local + GAS contract + staff inbox + excludeFromTickets), 14-day sessions, 62-account roster (11 staff / 51 participante; 61 real + 1 test), scheduled opening gate (2026-12-16T10:00:00Z), automatic releaseAt, staff preview, hidden /registro-akasha chat & protected API, faction themes, profile storage, EXIF, and cleanup.',
  );
} finally {
  delete process.env.AKASHA_DATA_DIR;
  delete process.env.AKASHA_OPEN_AT_TEST;
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
}
