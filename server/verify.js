import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import checkHandler from '../api/auth/check.js';
import loginHandler from '../api/auth/login.js';
import logoutHandler from '../api/auth/logout.js';
import sessionHandler from '../api/auth/session.js';
import staffInspectHandler from '../api/case/staff-inspect.js';
import stateHandler from '../api/case/state.js';
import loginAliasHandler from '../api/login.js';
import accountsStatusHandler from '../api/staff/accounts-status.js';
import resetPasswordHandler from '../api/staff/reset-password.js';
import staffTicketsHandler from '../api/staff/tickets.js';
import ticketsHandler from '../api/tickets/index.js';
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

// 4. Real accounts.json structure check (61 definitive accounts: 11 staff + 50 participante, no passwords/duplicates/accents/spaces)
const realAccounts = readServerData('accounts.json').accounts;
assert.equal(realAccounts.length, 61, 'accounts.json must hold the 61 definitive accounts');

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
assert.equal(participantCount, 50, 'Expected 50 participante accounts');
assert.deepEqual(factionCounts, { Lumoni: 36, Fireflies: 19, Lostwings: 6 });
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
assert.ok(realStaffAcc && realStaffAcc.rol === 'staff' && realStaffAcc.faccion === 'Lumoni');
assert.ok(realPartAcc && realPartAcc.rol === 'participante' && realPartAcc.faccion === 'Lumoni');
assert.ok(firefliesAcc && firefliesAcc.rol === 'participante' && firefliesAcc.faccion === 'Fireflies');
assert.ok(lostwingsAcc && lostwingsAcc.rol === 'participante' && lostwingsAcc.faccion === 'Lostwings');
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

// 4b. Password store crypto, .gitignore rule, endpoints existence, and GAS REST contract
assert.equal(SESSION_MAX_AGE_SECONDS, 1209600, 'Session TTL must be 14 days (1209600 s)');
assert.equal(loginAliasHandler, loginHandler, '/api/login must delegate to /api/auth/login');
for (const endpointFile of [
  'api/auth/check.js',
  'api/auth/login.js',
  'api/login.js',
  'api/staff/accounts-status.js',
  'api/staff/reset-password.js',
  'api/staff/tickets.js',
  'api/tickets/index.js',
  'server/lib/passwordStore.js',
  'server/lib/ticketStore.js',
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
assert.equal(assignedAvatars, 61, 'Expected all 61 accounts linked to profile .webp files');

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
  cuadernoSrc.includes(
    'En esta pestaña encontrarás a aquellas personas que hayan sido nombradas sospechosas de algo. Toma en cuenta las pistas recolectadas e indica a tu gerente inmediato sobre tus sospechas, se registrará en esta plataforma tu mención de manera anónima. :)',
  ),
  'Sospechosos tab must show the configured empty-state message',
);

const cssSrc = fs.readFileSync('src/styles/base.css', 'utf8');
for (const faction of validFactions) {
  assert.ok(cssSrc.includes(`[data-faccion='${faction}']`), `Missing CSS faction theme for ${faction}`);
}
for (const hex of ['#14b3b4', '#078c96', '#065779', '#14337b', '#1b1363']) {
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
for (const imgClass of ['.profile-avatar-img', '.suspect-avatar-img', '.profile-avatar-img-lg']) {
  const blockRe = new RegExp(`\\${imgClass}\\s*\\{[^}]*object-fit:\\s*contain[^}]*\\}`);
  assert.match(cssSrc, blockRe, `${imgClass} must use object-fit: contain for uncropped transparent icons`);
}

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

  saveLocalProgress('LumoniAglaea2032', { activeTab: 'perfil' });
  assert.equal(loadLocalProgress('LumoniAglaea2032').activeTab, 'perfil');
  saveLocalProgress('LumoniAglaea2032', { activeTab: 'nubes' });
  assert.equal(loadLocalProgress('LumoniAglaea2032').activeTab, 'boletin', 'Removed tabs must fall back to boletin');
} finally {
  if (prevLocalStorageDesc) Object.defineProperty(globalThis, 'localStorage', prevLocalStorageDesc);
  else delete globalThis.localStorage;
}

// 8. End-to-end serverless flow using the real 61-account roster & staged subphases in os.tmpdir()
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
  assert.equal((await callHandler(ticketsHandler)).status, 403);
  jar.clear();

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

  // Staff password status endpoint lists all 61 accounts accurately
  const staffStatusRes = await callHandler(accountsStatusHandler);
  assert.equal(staffStatusRes.status, 200);
  assert.equal(staffStatusRes.json.total, 61);
  assert.equal(staffStatusRes.json.claimedCount, 1);
  assert.equal(
    staffStatusRes.json.accounts.find((a) => a.usuario === 'LumoniWriothesleyStaffElaris2032')?.hasPassword,
    true,
  );
  assert.equal(
    staffStatusRes.json.accounts.find((a) => a.usuario === 'LumoniAglaea2032')?.hasPassword,
    false,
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

  // Participant tickets flow: candidates exclude self, include Blade inside Lumoni, no usernames leaked
  const myTicketsInitial = await callHandler(ticketsHandler);
  assert.equal(myTicketsInitial.status, 200);
  assert.equal(myTicketsInitial.json.tickets.length, 0);
  assert.equal(myTicketsInitial.json.candidates.length, 60, 'Candidates must list all 60 other accounts');
  assert.equal(
    myTicketsInitial.json.candidates.some((c) => c.nombreVisible === 'Aglaea'),
    false,
    'Candidates must exclude the logged-in user',
  );
  const bladeCandidate = myTicketsInitial.json.candidates.find((c) => c.nombreVisible === 'Blade');
  assert.ok(bladeCandidate && bladeCandidate.faccion === 'Lumoni', 'Blade must appear inside Lumoni');
  assert.equal(
    /StaffElaris2032|2032/.test(JSON.stringify(myTicketsInitial.json.candidates)),
    false,
    'Candidates payload must not expose full login usernames',
  );

  // Ticket validation: self-report, unknown suspect, motivo < 10 or > 600 chars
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

  assert.equal((await callHandler(logoutHandler, { method: 'POST' })).status, 200);
  assert.equal((await callHandler(sessionHandler)).status, 401);

  console.log(
    'ALL CHECKS PASSED: decoders, scrypt password store (local + GAS contract), 2-step login & staff reset endpoints, investigation tickets (local + GAS contract + staff inbox), 14-day sessions, 61-account roster (11 staff / 50 participante), scheduled opening gate (2026-12-16T10:00:00Z), automatic releaseAt, staff preview, faction themes, profile storage, EXIF, and cleanup.',
  );
} finally {
  delete process.env.AKASHA_DATA_DIR;
  delete process.env.AKASHA_OPEN_AT_TEST;
  fs.rmSync(tmpDataDir, { recursive: true, force: true });
}
