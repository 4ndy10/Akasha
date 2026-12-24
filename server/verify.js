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
const consolaAccesoHandler = routeTo(logsRouter, '/api/logs/consola-acceso');
const consolaFaseHandler = routeTo(logsRouter, '/api/logs/consola-fase');
const ittoV50Handler = routeTo(logsRouter, '/api/logs/itto-v50');
const devAccessHandler = routeTo(logsRouter, '/api/logs/dev-access');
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
import { CONSOLA_PROGRESS_COOKIE, signConsolaProgress } from './lib/consolaProgress.js';
import {
  M1P4_COOKIE,
  countMatrixSolutions,
  evaluatePipeCircuit,
  piShiftCipher,
  scoreMastermindGuess,
  validateMatrixSubmission,
} from './lib/mod01.js';
import {
  M2P2_COOKIE,
  M2P3_COOKIE,
  evaluateHangmanState,
  validateOscilloscopeSubmission,
} from './lib/mod02.js';
import {
  M3P4_COOKIE,
  computeNonogramClues,
  countBeaconSolutions,
  validateBeaconsPlacement,
  validateLogicSubmission,
  validateNonogramSubmission,
} from './lib/mod03.js';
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

// 1b. MOD-01 puzzle math checks (pipes connectivity, 6x6 unique solution, pi-cipher bijection, mastermind scoring)
const realMod01 = readServerData('mod_01.json');
assert.equal(
  evaluatePipeCircuit(realMod01['m1-p1'], realMod01['m1-p1'].initialRotations).reachedSink,
  false,
  'm1-p1 initial scrambled rotations must not already be solved',
);
assert.equal(
  evaluatePipeCircuit(realMod01['m1-p1'], realMod01['m1-p1'].solutionRotations).reachedSink,
  true,
  'm1-p1 solutionRotations must connect source to sink',
);
assert.equal(
  countMatrixSolutions(
    realMod01['m1-p2'].givens,
    realMod01['m1-p2'].size,
    realMod01['m1-p2'].boxRows,
    realMod01['m1-p2'].boxCols,
    2,
  ),
  1,
  'm1-p2 6x6 emblem matrix must have a mathematically unique solution',
);
assert.equal(
  validateMatrixSubmission(realMod01['m1-p2'], realMod01['m1-p2'].solution).ok,
  true,
  'm1-p2 stored solution must pass validation',
);
const m1p3 = realMod01['m1-p3'];
assert.equal(m1p3.piDigits, '314159265358979323846264338');
assert.equal(
  piShiftCipher(m1p3.expectedAnswer, m1p3.piDigits, { mode: m1p3.mode, decrypt: false }),
  m1p3.ciphertext,
  'm1-p3 ciphertext must match pi-shift encryption of expectedAnswer',
);
assert.equal(
  piShiftCipher(m1p3.ciphertext, m1p3.piDigits, { mode: m1p3.mode, decrypt: true }),
  m1p3.expectedAnswer,
  'm1-p3 decryption must uniquely recover expectedAnswer',
);
for (let i = 0; i < m1p3.expectedAnswer.length; i += 1) {
  const digit = Number(m1p3.piDigits[i]);
  assert.ok(digit >= 1 && digit <= 9, `m1-p3 pi digit at position ${i + 1} must be non-zero (no inverse ambiguity)`);
}
assert.deepEqual(scoreMastermindGuess([2, 5, 1, 6, 3], [2, 1, 1, 4, 5]), {
  states: ['exact', 'absent', 'exact', 'absent', 'present'],
  exact: 2,
  present: 1,
  misplaced: 1,
  absent: 2,
});
assert.deepEqual(scoreMastermindGuess([2, 5, 1, 6, 3], [1, 1, 1, 1, 1]), {
  states: ['absent', 'absent', 'exact', 'absent', 'absent'],
  exact: 1,
  present: 0,
  misplaced: 0,
  absent: 4,
});
assert.deepEqual(scoreMastermindGuess([2, 2, 1, 6, 3], [2, 1, 2, 2, 5]), {
  states: ['exact', 'present', 'present', 'absent', 'absent'],
  exact: 1,
  present: 2,
  misplaced: 2,
  absent: 2,
});
assert.deepEqual(scoreMastermindGuess([2, 5, 1, 6, 3], [2, 5, 1, 6, 3]), {
  states: ['exact', 'exact', 'exact', 'exact', 'exact'],
  exact: 5,
  present: 0,
  misplaced: 0,
  absent: 0,
});

// 1c. MOD-02 & MOD-03 mathematical verification (oscilloscope, hangman, logic uniqueness, nonogram, beacons uniqueness)
const realMod02 = readServerData('mod_02.json');
assert.equal(
  validateOscilloscopeSubmission(realMod02['m2-p1'], realMod02['m2-p1'].target).ok,
  true,
  'm2-p1 target parameters must pass oscilloscope validation',
);
assert.equal(
  validateOscilloscopeSubmission(realMod02['m2-p1'], { frequency: 1.0, amplitude: 20, phase: 0 }).ok,
  false,
);
assert.equal(
  evaluateHangmanState(realMod02['m2-p2'].secretWord, ['E', 'N', 'G', 'R', 'A', 'J', 'S'], 6).solved,
  true,
);

const realMod03 = readServerData('mod_03.json');
assert.equal(
  /xavier/i.test(JSON.stringify(realMod03)),
  false,
  'mod_03.json must not contain residual references to Xavier',
);
assert.deepEqual(
  realMod03['m3-p1'].people.map((p) => ({ id: p.id, name: p.name })),
  [
    { id: 'alhaitham', name: 'Alhaitham' },
    { id: 'drratio', name: 'Dr. Ratio' },
    { id: 'phainon', name: 'Phainon' },
    { id: 'itto', name: 'Itto' },
  ],
  'm3-p1 people must list Alhaitham, Dr. Ratio, Phainon, and Itto',
);
assert.equal(
  realMod03['m3-p1'].clues[3],
  'Itto no estuvo en Subestación ni en Ensamblaje.',
  'm3-p1 4th clue must reference Itto',
);
assert.equal(validateLogicSubmission(realMod03['m3-p1'], realMod03['m3-p1'].solution).ok, true);
assert.equal(validateLogicSubmission(realMod03['m3-p1'], [0, 1, 2, 3]).ok, false);
// Verify m3-p1 deduction has a unique solution across all 24 permutations of [0,1,2,3]
{
  const perms = [];
  const gen = (cur, rest) => {
    if (!rest.length) {
      perms.push(cur);
      return;
    }
    rest.forEach((v, i) => gen([...cur, v], [...rest.slice(0, i), ...rest.slice(i + 1)]));
  };
  gen([], [0, 1, 2, 3]);
  const validPerms = perms.filter(
    ([alh, ratio, phainon, itto]) =>
      alh !== 0 &&
      alh !== 1 && // Alhaitham not Calderas/Ensamblaje
      ratio !== 2 &&
      ratio !== 1 && // Dr. Ratio not Archivo/Ensamblaje
      alh !== 3 &&
      phainon !== 3 && // Subestación not Alhaitham/Phainon
      itto !== 3 &&
      itto !== 1 && // Itto not Subestación/Ensamblaje
      phainon !== 0, // Phainon not Calderas
  );
  assert.deepEqual(validPerms, [realMod03['m3-p1'].solution], 'm3-p1 must have a unique logical solution');
}
const nonoClues = computeNonogramClues(realMod03['m3-p2'].matrix);
assert.equal(nonoClues.rowClues.length, 8);
assert.equal(nonoClues.colClues.length, 8);
assert.equal(
  validateNonogramSubmission(realMod03['m3-p2'], realMod03['m3-p2'].matrix.flat()).ok,
  true,
);
assert.equal(
  countBeaconSolutions(realMod03['m3-p3'].size, realMod03['m3-p3'].obstacles),
  1,
  'm3-p3 6x6 beacon grid with obstacles must have a unique geometric solution',
);
assert.equal(
  validateBeaconsPlacement(realMod03['m3-p3'], realMod03['m3-p3'].solution).ok,
  true,
);
assert.equal(
  validateBeaconsPlacement(realMod03['m3-p3'], [
    [0, 2], [1, 3], [2, 5], [3, 0], [4, 1], [5, 4],
  ]).ok,
  false,
  'm3-p3 must reject beacon placed on obstacle',
);

// 1d. Anagram fragments integrity check (IFBNAE + DTUION + LVENIA == BIENVENIDO A TU FINAL)
const realConsolaMeta = readServerData('consola_acceso_meta.json');
const realIttoV50Meta = readServerData('itto_v50_chat.json');
const realFragments = realConsolaMeta.consoleConfig.modules.map((m) => m.fragment);
assert.deepEqual(realFragments, ['IFBNAE', 'DTUION', 'LVENIA']);
assert.equal(realConsolaMeta.keyConfig.finalKey, 'IFBNAE · DTUION · LVENIA');
const sortLetters = (s) => s.replace(/\s+/g, '').toUpperCase().split('').sort().join('');
assert.equal(
  sortLetters(realFragments.join('')),
  sortLetters(realIttoV50Meta.expectedPhrase),
  'Sorted letters of IFBNAE + DTUION + LVENIA must exactly match BIENVENIDO A TU FINAL without spaces',
);

// 1e. Parte C final script integrity check (86 messages, 12 dates, 13 dic included, no oceanside / pase_salida.png)
assert.equal(realIttoV50Meta.messages.length, 86, 'itto_v50_chat.json must contain all 86 definitive messages');
const v50UniqueDates = [...new Set(realIttoV50Meta.messages.map((m) => m.dateLabel))];
assert.equal(v50UniqueDates.length, 12, 'itto_v50_chat.json must span exactly 12 dates');
assert.equal(v50UniqueDates[0], '28 de noviembre de 2032');
assert.equal(v50UniqueDates[v50UniqueDates.length - 1], '23 de diciembre de 2032');
assert.ok(v50UniqueDates.includes('13 de diciembre de 2032'), 'itto_v50_chat.json must include 13 de diciembre de 2032');
const v50HistoryText = JSON.stringify(realIttoV50Meta.messages);
assert.equal(/oceanside/i.test(v50HistoryText), false, 'itto_v50_chat.json history must not mention oceanside');
assert.equal(/pase_salida\.png/i.test(v50HistoryText), false, 'itto_v50_chat.json history must not mention pase_salida.png');
assert.equal(/\[Provisional/i.test(v50HistoryText), false, 'itto_v50_chat.json must not contain provisional placeholders');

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
  'server/data/consola_acceso_meta.json',
  'server/data/mod_01.json',
  'server/data/mod_02.json',
  'server/data/mod_03.json',
  'server/lib/consolaProgress.js',
  'server/lib/mod01.js',
  'server/lib/mod02.js',
  'server/lib/mod03.js',
  'server/lib/passwordStore.js',
  'server/lib/testBypass.js',
  'server/lib/ticketStore.js',
  'public/registro-akasha/index.html',
  'public/archivo-11/index.html',
  'public/bitacora-c/index.html',
  'public/consola-acceso/index.html',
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
    ) &&
    vercelCfg.rewrites.some(
      (r) => r.source === '/consola-acceso' && r.destination === '/consola-acceso/index.html',
    ) &&
    vercelCfg.rewrites.some(
      (r) => r.source === '/consola-acceso/' && r.destination === '/consola-acceso/index.html',
    ),
  'vercel.json must rewrite /registro-akasha, /archivo-11, /bitacora-c, and /consola-acceso to their index.html files',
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
  'consola_acceso_meta.json',
  'itto_v50_chat.json',
  'mod_01.json',
  'mod_02.json',
  'mod_03.json',
]);
const secretBinaryPrefix = '01001011 01100101 01110010';
const archivo11DialogueSpoilerRe =
  /sermón de tres párrafos|pequeño grinch oficial|jodiendo el inventario|No me importa el pizarrón|Última sincronización:\s*14\/12\/2032 02:04|versión mamalona|49 intentos de compilación|cabaña del perímetro 7|Sistema de autodestrucción enlazado|Primera entrada en el registro marcada sin sarcasmo|demasiado tarde para hacer como que no pasó nada/i;
const bitacoraCForbiddenRe =
  /bitacora_c_meta\.json|consola_acceso_meta\.json|itto_v50_chat\.json|mod_0[1-3]\.json|CENIZA|XVMRAZ|#?58564D|#?52415A|VENTISCA|TERMOSTATO|WFVNTBVGYR|ENGRANAJES|AK-74B9|FRAG-0[1-3]-PENDIENTE|LLAVE-FINAL-PENDIENTE|IFBNAE|DTUION|LVENIA|BIENVENIDO A TU FINAL|Arataki_Itto_V50|Arataki\s+Itto|Registro desbloqueado\.|SECUENCIA PREVENTIVA|Lectura completa del registro|\bOculto\b|\bganador\b|sudoku|damas|reinas|ktane|onikabuto|escarabajo/i;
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
  /AudioContext|webkitAudioContext|<audio/i.test(publicRegistroSrc),
  false,
  'public/registro-akasha/index.html must contain zero audio APIs or elements',
);
assert.equal(
  /Blade|te vas a quedar pelón|Gerencia · \/Wrio's 2032|StaffElaris2032|Arataki_Itto_V50|SECUENCIA PREVENTIVA|BIENVENIDO A TU FINAL/i.test(
    publicRegistroSrc,
  ),
  false,
  'public/registro-akasha/index.html must not contain static chat spoilers, Blade/V50 names, warning text, or usernames',
);
assert.ok(
  publicRegistroSrc.includes('/api/logs/itto-v50') &&
    publicRegistroSrc.includes('.message-row.is-right .bubble.is-v50-human') &&
    publicRegistroSrc.includes('.message-row.is-left .bubble.is-v50-bot') &&
    publicRegistroSrc.includes("isHuman ? 'is-right' : 'is-left'") &&
    publicRegistroSrc.includes('inner.append(list, sentinel)') &&
    publicRegistroSrc.includes('chatCanvas.clientHeight <= 0 || chatCanvas.scrollHeight <= 0') &&
    publicRegistroSrc.includes('IntersectionObserver') &&
    publicRegistroSrc.includes("action: 'revoke'") &&
    publicRegistroSrc.includes('v50RevokeSent') &&
    publicRegistroSrc.includes('crt-alert-backdrop') &&
    publicRegistroSrc.includes('Entendido'),
  'public/registro-akasha/index.html must align human right (orange) and robot left (red), guard end-of-scroll sentinel & single revoke, and show CRT alert overlay',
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
assert.equal(/innerHTML|\bitto\b/i.test(publicBitacoraCSrc), false, 'public/bitacora-c/index.html must not use innerHTML or mention itto');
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
  publicBitacoraCSrc.includes('/api/logs/bitacora-c') &&
    publicBitacoraCSrc.includes('window.location.replace') &&
    publicBitacoraCSrc.includes('cfg.finalWord') &&
    publicBitacoraCSrc.includes('drawFinalWordScene') &&
    publicBitacoraCSrc.includes('elfSpeedPxPerSec') &&
    publicBitacoraCSrc.includes('Math.hypot(dx, dy)') &&
    publicBitacoraCSrc.includes('Math.min(0.05') &&
    publicBitacoraCSrc.includes('max-width: none;') &&
    publicBitacoraCSrc.includes('left: 0;') &&
    publicBitacoraCSrc.includes('right: 0;'),
  'public/bitacora-c/index.html must anchor edge-to-edge horizontally, use elfSpeedPxPerSec with diagonal normalization & dt clamp, draw cfg.finalWord in canvas, and keep finale unskippable',
);
const publicConsolaSrc = fs.readFileSync('public/consola-acceso/index.html', 'utf8');
assert.equal(/innerHTML|\bitto\b/i.test(publicConsolaSrc), false, 'public/consola-acceso/index.html must not use innerHTML or mention itto');
assert.equal(
  /AudioContext|webkitAudioContext|<audio/i.test(publicConsolaSrc),
  false,
  'public/consola-acceso/index.html must contain zero audio APIs or elements',
);
assert.ok(
  publicConsolaSrc.includes('/api/logs/consola-acceso') &&
    publicConsolaSrc.includes('console-canvas') &&
    publicConsolaSrc.includes('crt-screen') &&
    publicConsolaSrc.includes('max-width: none;') &&
    publicConsolaSrc.includes('left: 0;') &&
    publicConsolaSrc.includes('right: 0;') &&
    publicConsolaSrc.includes('isVerticalConsoleViewport') &&
    publicConsolaSrc.includes('computeConsoleGeometry') &&
    publicConsolaSrc.includes('.console-stage.is-vertical') &&
    publicConsolaSrc.includes('orientation: portrait') &&
    publicConsolaSrc.includes("[data-state='exact']") &&
    publicConsolaSrc.includes("[data-state='present']") &&
    publicConsolaSrc.includes("[data-state='absent']") &&
    publicConsolaSrc.includes('Verde: exacto') &&
    publicConsolaSrc.includes('Amarillo: movido') &&
    publicConsolaSrc.includes('Gris: ausente') &&
    publicConsolaSrc.includes('Alfabeto de referencia A–Z (sin Ñ):') &&
    publicConsolaSrc.includes("const alphabetAz = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';") &&
    publicConsolaSrc.includes('repeat(13, minmax(0, 1fr))') &&
    publicConsolaSrc.includes('cipher-alpha-grid'),
  'public/consola-acceso/index.html must anchor edge-to-edge horizontally, support responsive vertical mode, render m1-p3 A-Z (26, no Ñ) reference grid, and render pixel-art console + per-slot exact/present/absent feedback',
);
assert.equal(
  /Exactos:|Movidos:|Ausentes:/.test(publicConsolaSrc),
  false,
  'public/consola-acceso/index.html must remove repetitive Exactos/Movidos/Ausentes text counters from m1-p4',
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
      /AudioContext|webkitAudioContext|<audio|innerHTML|GIVE GIFTS|VENTISCA/i.test(distBitacoraCSrc),
      false,
      'dist/bitacora-c/index.html must stay clean of audio, innerHTML, and hardcoded game titles/words',
    );
  }
  const distConsolaHtml = path.join('dist', 'consola-acceso', 'index.html');
  if (fs.existsSync(distConsolaHtml)) {
    const distConsolaSrc = fs.readFileSync(distConsolaHtml, 'utf8');
    assert.equal(
      /AudioContext|webkitAudioContext|<audio|innerHTML|VENTISCA|sudoku|damas|reinas|ktane|onikabuto|\bitto\b/i.test(
        distConsolaSrc,
      ),
      false,
      'dist/consola-acceso/index.html must stay clean of audio, innerHTML, and spoilers',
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
    !paseSalidaEntry.hidden,
  'ev-pase-salida must be visible (not hidden) in subphases.json for both participants and staff',
);
for (const entry of [...allBoletin, ...allEvidencias]) {
  assert.equal(
    /placeholder|polaroid/i.test(JSON.stringify(entry)),
    false,
    `No placeholder or polaroid allowed in boletin/evidencias: ${entry.id}`,
  );
}

const emblemFiles = [
  'emblem_yellow.png',
  'emblem_blue.png',
  'emblem_green.png',
  'emblem_pink.png',
  'emblem_purple.png',
  'emblem_red.png',
  'emblem_lostwing_queen.png',
];
for (const ef of emblemFiles) {
  const origPath = path.join('assets-originales', ef);
  const pubPath = path.join('public', 'assets', 'emblems', ef);
  assert.ok(fs.existsSync(origPath), `Missing original emblem in assets-originales/: ${ef}`);
  assert.ok(fs.existsSync(pubPath), `Missing copied emblem in public/assets/emblems/: ${ef}`);
  assert.equal(
    fs.statSync(origPath).size,
    fs.statSync(pubPath).size,
    `Copied emblem must match original byte size: ${ef}`,
  );
  if (fs.existsSync('dist')) {
    const distPath = path.join('dist', 'assets', 'emblems', ef);
    assert.ok(fs.existsSync(distPath), `Missing built emblem in dist/assets/emblems/: ${ef}`);
    assert.equal(
      fs.statSync(origPath).size,
      fs.statSync(distPath).size,
      `Built emblem must match original byte size: ${ef}`,
    );
  }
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
  cuadernoSrc.includes(
    '<a href="/consola-acceso" class="faction-badge faction-badge-link">${escapeHtml(user.faccion)}</a>',
  ),
  'Cuaderno faction pill must discreetly link to /consola-acceso dynamically for any faction',
);
assert.equal(
  /<a[^>]*href="\/consola-acceso"[^>]*title=/i.test(cuadernoSrc),
  false,
  'Hidden faction pill link must not expose a title tooltip',
);
assert.equal(
  (cuadernoSrc.match(/href="\/consola-acceso"/g) || []).length,
  1,
  'Only the header faction pill should link to /consola-acceso',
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
]) {
  assert.ok(cuadernoSrc.includes(staffCopy), `Missing expected UI copy in cuaderno.js: ${staffCopy}`);
}
assert.ok(
  cuadernoSrc.includes('role="status"') && cuadernoSrc.includes('api.checkPerfilRegistro'),
  'Perfil form in cuaderno.js must query checkPerfilRegistro and render discreet status feedback via textContent',
);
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
  fs.copyFileSync('server/data/consola_acceso_meta.json', path.join(tmpDataDir, 'consola_acceso_meta.json'));
  fs.copyFileSync('server/data/itto_v50_chat.json', path.join(tmpDataDir, 'itto_v50_chat.json'));
  fs.copyFileSync('server/data/mod_01.json', path.join(tmpDataDir, 'mod_01.json'));
  fs.copyFileSync('server/data/mod_02.json', path.join(tmpDataDir, 'mod_02.json'));
  fs.copyFileSync('server/data/mod_03.json', path.join(tmpDataDir, 'mod_03.json'));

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
  assert.equal((await callHandler(consolaAccesoHandler)).status, 401);
  assert.equal(
    (await callHandler(consolaAccesoHandler, { method: 'POST', body: { key: 'VENTISCA' } })).status,
    401,
  );
  assert.equal((await callHandler(consolaFaseHandler)).status, 401);
  assert.equal((await callHandler(ittoV50Handler)).status, 401);
  assert.equal(
    (await callHandler(ittoV50Handler, { method: 'POST', body: { candidate: 'BIENVENIDO A TU FINAL' } })).status,
    401,
  );
  assert.equal(
    (await callHandler(consolaFaseHandler, { method: 'POST', body: { moduleId: 'mod-01', phaseId: 'm1-p1' } })).status,
    401,
  );
  assert.equal(
    (await callHandler(devAccessHandler, { method: 'POST', body: { action: 'unlock-target', target: 'all-gates' } })).status,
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
  assert.equal((await callHandler(consolaAccesoHandler)).status, 403);
  assert.equal((await callHandler(consolaFaseHandler)).status, 403);
  assert.equal((await callHandler(ittoV50Handler)).status, 403);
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
    staffPaseSalida && staffPaseSalida.imagen === '/assets/evidencias/pase_salida.png' && !staffPaseSalida.hidden,
    'Staff must receive ev-pase-salida visible without hidden flag',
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
  assert.equal(chatRes.json.ittoUnlocked, false, 'Without akasha_itto_v50 cookie, ittoUnlocked must be false');
  assert.equal(
    'privateThreadPreview' in chatRes.json,
    false,
    'Without akasha_archivo11 cookie, privateThreadPreview must be omitted',
  );
  assert.equal(
    'ittoThreadPreview' in chatRes.json,
    false,
    'Without akasha_itto_v50 cookie, ittoThreadPreview must be omitted',
  );
  assert.equal(
    /\bBlade\b|privateThreadPreview|Arataki_Itto_V50|ittoThreadPreview/i.test(chatRes.text),
    false,
    'Blade, Arataki_Itto_V50, and thread previews must not appear anywhere in locked /api/logs/akasha-chat payload',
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

  // Regular participant (LumoniAglaea2032) must NEVER see canBypass or access /api/logs/dev-access (local or prod)
  assert.equal('canBypass' in archivo11Locked.json, false, 'Regular participant must not receive canBypass on archivo-11');
  const partBitacoraDenied = await callHandler(bitacoraCHandler);
  assert.equal(partBitacoraDenied.status, 403);
  assert.equal('canBypass' in partBitacoraDenied.json, false, 'Regular participant must not receive canBypass on bitacora-c');
  const partConsolaDenied = await callHandler(consolaAccesoHandler);
  assert.equal(partConsolaDenied.status, 403);
  assert.equal('canBypass' in partConsolaDenied.json, false, 'Regular participant must not receive canBypass on consola-acceso');
  assert.equal(
    (await callHandler(devAccessHandler, { method: 'POST', body: { action: 'unlock-target', target: 'all-gates' } })).status,
    404,
    'Regular participant must receive 404 on /api/logs/dev-access in local mode',
  );
  {
    const savedVercel = process.env.VERCEL;
    const savedNodeEnv = process.env.NODE_ENV;
    const savedAllow = process.env.AKASHA_ALLOW_TEST_BYPASS;
    const savedSecret = process.env.AKASHA_SESSION_SECRET;
    try {
      process.env.AKASHA_SESSION_SECRET = getSecret();
      process.env.VERCEL = '1';
      process.env.NODE_ENV = 'production';
      process.env.AKASHA_ALLOW_TEST_BYPASS = '1';
      assert.equal(
        (await callHandler(devAccessHandler, { method: 'POST', body: { action: 'unlock-target', target: 'all-gates' } })).status,
        404,
        'Regular participant must still receive 404 on /api/logs/dev-access even in prod with AKASHA_ALLOW_TEST_BYPASS=1',
      );
    } finally {
      if (savedVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = savedVercel;
      if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = savedNodeEnv;
      if (savedAllow === undefined) delete process.env.AKASHA_ALLOW_TEST_BYPASS;
      else process.env.AKASHA_ALLOW_TEST_BYPASS = savedAllow;
      if (savedSecret === undefined) delete process.env.AKASHA_SESSION_SECRET;
      else process.env.AKASHA_SESSION_SECRET = savedSecret;
    }
  }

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
    /GIVE GIFTS|CENIZA|58564D|52415A|VENTISCA|elfSpeedPxPerSec/i.test(bitacoraLockedWithA11.text),
    false,
    'Locked /api/logs/bitacora-c must not leak game config, elfSpeedPxPerSec, finalWord, or keys',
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
    elfSpeedPxPerSec: 92,
    reopenDelayMs: 5000,
    fireDurationMs: 7500,
    impactDurationMs: 220,
    snowDurationMs: 4000,
    finalWord: 'VENTISCA',
    finalWordAlpha: 0.13,
    wordDurationMs: 4500,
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
  assert.equal(bitacoraUnlockedGet.json.config.elfSpeedPxPerSec, 92);
  assert.equal(bitacoraUnlockedGet.json.config.finalWord, 'VENTISCA');
  assert.equal(bitacoraUnlockedGet.json.config.finalWordAlpha, 0.13);
  assert.equal(bitacoraUnlockedGet.json.config.wordDurationMs, 4500);

  // Consola Acceso endpoint: requires akasha_archivo11 + akasha_bitacorac, locked until VENTISCA, sets HttpOnly akasha_consola
  const consolaLocked = await callHandler(consolaAccesoHandler);
  assert.equal(consolaLocked.status, 200);
  assert.deepEqual(consolaLocked.json, { locked: true });
  assert.equal(
    /VENTISCA|CONSOLA DE ACCESO|MOD-01|Ranura bloqueada/i.test(consolaLocked.text),
    false,
    'Locked /api/logs/consola-acceso must not leak key or console config',
  );

  const consolaWrongKey = await callHandler(consolaAccesoHandler, {
    method: 'POST',
    body: { key: 'CLAVE ERRONEA' },
  });
  assert.equal(consolaWrongKey.status, 403);
  assert.equal(consolaWrongKey.json.error, 'Código incorrecto.');
  assert.equal(jar.has('akasha_consola'), false);

  const consolaUnlock = await callHandler(consolaAccesoHandler, {
    method: 'POST',
    body: { key: '  ventisca  ' },
  });
  assert.equal(consolaUnlock.status, 200);
  assert.equal(consolaUnlock.json.ok, true);
  assert.equal(consolaUnlock.json.locked, false);
  assert.equal(jar.has('akasha_consola'), true, 'Valid VENTISCA key must set HttpOnly akasha_consola cookie');
  assert.match(consolaUnlock.setCookies[0] || '', /akasha_consola=.*HttpOnly/);
  assert.match(consolaUnlock.setCookies[0] || '', /Max-Age=1209600/);
  assert.equal(consolaUnlock.json.console.title, 'CONSOLA DE ACCESO · TALLER');
  assert.equal(consolaUnlock.json.console.statusLine, 'MODO DE EMERGENCIA · ENLACE RESTRINGIDO');
  assert.equal(consolaUnlock.json.console.ui.accessButton, 'ACCEDER');
  assert.equal(consolaUnlock.json.console.ui.greetingPrefix, 'BIENVENIDO');
  assert.equal(consolaUnlock.json.console.ui.bannerText, 'COMPLETA LOS MÓDULOS PARA OBTENER LA LLAVE');
  assert.equal(consolaUnlock.json.displayName, 'Aglaea');
  assert.equal(consolaUnlock.json.boot.durationMs, 10000);
  assert.ok(consolaUnlock.json.boot.messages.loading.length >= 6);
  assert.ok(consolaUnlock.json.boot.messages.assembly.length >= 6);
  assert.ok(consolaUnlock.json.boot.messages.completion.length >= 4);
  assert.equal(
    /Blade|Wriothesley|Itto|escarabajo|incendio|cabaña|VENTISCA|CENIZA|sudoku|damas|reinas|ktane/i.test(
      JSON.stringify(consolaUnlock.json.boot),
    ),
    false,
    'Boot messages must contain zero spoilers',
  );
  assert.equal(consolaUnlock.json.console.modules.length, 3);
  assert.deepEqual(
    consolaUnlock.json.console.modules.map((m) => m.totalPhases),
    [4, 3, 4],
    'Modules must have 4 + 3 + 4 phases',
  );
  assert.deepEqual(
    consolaUnlock.json.console.modules.map((m) => m.status),
    ['available', 'locked', 'locked'],
    'Initial state must unlock only MOD-01',
  );
  assert.equal(consolaUnlock.json.console.modules[0].phases[0].status, 'available');
  assert.equal(consolaUnlock.json.console.modules[0].phases[1].status, 'locked');
  assert.equal(consolaUnlock.json.console.modules[1].phases[2].cooperative, true);
  assert.equal(consolaUnlock.json.console.modules[1].phases[2].roles.length, 2);
  for (const m of consolaUnlock.json.console.modules) {
    assert.equal('fragment' in m, false, `Incomplete module ${m.code} must omit fragment`);
  }
  assert.deepEqual(consolaUnlock.json.keyStatus, {
    unlockedFragments: 0,
    totalFragments: 3,
    allCompleted: false,
    finalKey: null,
  });
  assert.equal(
    /VENTISCA|expectedKey|FRAG-0[1-3]-PENDIENTE|LLAVE-FINAL-PENDIENTE|IFBNAE|DTUION|LVENIA|Elaris2032|sudoku|damas|reinas|ktane|onikabuto|\bitto\b/i.test(
      consolaUnlock.text,
    ),
    false,
    'Unlocked /api/logs/consola-acceso must never leak expectedKey, unearned fragments, finalKey, credentials, or future spoilers',
  );

  // /api/logs/consola-fase sequential gating + full MOD-01 playthrough (m1-p1 -> m1-p2 -> m1-p3 -> m1-p4 -> FRAG-01 + MOD-02 unlocked)
  assert.equal(
    (
      await callHandler(consolaFaseHandler, {
        method: 'POST',
        body: { moduleId: 'mod-01', phaseId: 'm1-p2', action: 'init' },
      })
    ).status,
    403,
    'Locked phase m1-p2 must be rejected with 403 before m1-p1 is completed',
  );
  assert.equal(
    (
      await callHandler(consolaFaseHandler, {
        method: 'POST',
        body: { moduleId: 'mod-02', phaseId: 'm2-p1', action: 'init' },
      })
    ).status,
    403,
    'Locked module mod-02 must be rejected with 403',
  );
  assert.equal(
    (
      await callHandler(consolaFaseHandler, {
        method: 'POST',
        body: { moduleId: 'mod-03', phaseId: 'm3-p1', action: 'init' },
      })
    ).status,
    403,
    'Locked module mod-03 must be rejected with 403',
  );
  assert.equal(
    (
      await callHandler(consolaFaseHandler, {
        method: 'POST',
        body: { moduleId: 'mod-99', phaseId: 'm9-p1', action: 'init' },
      })
    ).status,
    404,
  );

  // m1-p1 (pipes)
  const p1Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p1', action: 'init' },
  });
  assert.equal(p1Init.status, 200);
  assert.equal(p1Init.json.puzzle.kind, 'pipes');
  assert.equal('solutionRotations' in p1Init.json.puzzle, false, 'm1-p1 init must never leak solutionRotations');

  const p1Fail = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-01',
      phaseId: 'm1-p1',
      action: 'submit',
      rotations: realMod01['m1-p1'].initialRotations,
    },
  });
  assert.equal(p1Fail.status, 200);
  assert.equal(p1Fail.json.solved, false);
  assert.equal(jar.has(CONSOLA_PROGRESS_COOKIE), false);

  const p1Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-01',
      phaseId: 'm1-p1',
      action: 'submit',
      rotations: realMod01['m1-p1'].solutionRotations,
    },
  });
  assert.equal(p1Pass.status, 200);
  assert.equal(p1Pass.json.solved, true);
  assert.equal(jar.has(CONSOLA_PROGRESS_COOKIE), true);
  assert.equal(p1Pass.json.console.modules[0].phases[0].status, 'completed');
  assert.equal(p1Pass.json.console.modules[0].phases[1].status, 'available');

  // m1-p2 (6x6 emblem matrix)
  const p2Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p2', action: 'init' },
  });
  assert.equal(p2Init.status, 200);
  assert.equal(p2Init.json.puzzle.kind, 'matrix');
  assert.equal('solution' in p2Init.json.puzzle, false, 'm1-p2 init must never leak solution');

  const p2Fail = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p2', action: 'submit', grid: Array(36).fill(1) },
  });
  assert.equal(p2Fail.status, 200);
  assert.equal(p2Fail.json.solved, false);

  const p2Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-01',
      phaseId: 'm1-p2',
      action: 'submit',
      grid: realMod01['m1-p2'].solution,
    },
  });
  assert.equal(p2Pass.status, 200);
  assert.equal(p2Pass.json.solved, true);
  assert.equal(p2Pass.json.console.modules[0].phases[1].status, 'completed');
  assert.equal(p2Pass.json.console.modules[0].phases[2].status, 'available');

  // m1-p3 (pi-digits cipher)
  const p3Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p3', action: 'init' },
  });
  assert.equal(p3Init.status, 200);
  assert.equal(p3Init.json.puzzle.kind, 'pi-cipher');
  assert.equal('expectedAnswer' in p3Init.json.puzzle, false, 'm1-p3 init must never leak expectedAnswer');
  assert.equal(/TERMOSTATO/i.test(p3Init.text), false);

  const p3Fail = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p3', action: 'submit', answer: 'INCORRECTO' },
  });
  assert.equal(p3Fail.status, 200);
  assert.equal(p3Fail.json.solved, false);

  const p3Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p3', action: 'submit', answer: '  termostato ' },
  });
  assert.equal(p3Pass.status, 200);
  assert.equal(p3Pass.json.solved, true);
  assert.equal(p3Pass.json.console.modules[0].phases[2].status, 'completed');
  assert.equal(p3Pass.json.console.modules[0].phases[3].status, 'available');

  // m1-p4 (code-lock mastermind: 6-attempt cap, reset, and solve unlocking FRAG-01 + MOD-02)
  const p4Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p4', action: 'init' },
  });
  assert.equal(p4Init.status, 200);
  assert.equal(p4Init.json.puzzle.kind, 'code-lock');
  assert.equal('secretCode' in p4Init.json.puzzle, false, 'm1-p4 init must never leak secretCode');

  for (let attempt = 1; attempt <= 6; attempt += 1) {
    const miss = await callHandler(consolaFaseHandler, {
      method: 'POST',
      body: { moduleId: 'mod-01', phaseId: 'm1-p4', action: 'submit', guess: [1, 1, 1, 1, 1] },
    });
    assert.equal(miss.status, 200);
    assert.equal(miss.json.solved, false);
    assert.equal('secretCode' in miss.json, false);
    assert.deepEqual(miss.json.states, ['absent', 'absent', 'exact', 'absent', 'absent']);
    assert.equal(miss.json.attempts.length, attempt);
    assert.deepEqual(miss.json.attempts[attempt - 1].states, ['absent', 'absent', 'exact', 'absent', 'absent']);
    assert.equal(miss.json.attempts[attempt - 1].feedback.exact, 1);
    assert.equal(miss.json.gameOver, attempt === 6);
  }
  assert.equal(jar.has(M1P4_COOKIE), true);

  const p4Reset = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-01', phaseId: 'm1-p4', action: 'reset' },
  });
  assert.equal(p4Reset.status, 200);
  assert.equal(p4Reset.json.attempts.length, 0);
  assert.equal(jar.has(M1P4_COOKIE), false);

  const p4Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-01',
      phaseId: 'm1-p4',
      action: 'submit',
      guess: realMod01['m1-p4'].secretCode,
    },
  });
  assert.equal(p4Pass.status, 200);
  assert.equal(p4Pass.json.solved, true);
  assert.equal(jar.has(M1P4_COOKIE), false, 'Solving m1-p4 must clear attempt cookie');
  assert.deepEqual(
    p4Pass.json.console.modules.map((m) => m.status),
    ['completed', 'available', 'locked'],
    'Solving m1-p4 must complete MOD-01 and unlock MOD-02',
  );
  assert.equal(p4Pass.json.console.modules[0].fragment, 'IFBNAE');
  assert.equal('fragment' in p4Pass.json.console.modules[1], false);
  assert.equal(p4Pass.json.keyStatus.unlockedFragments, 1);
  assert.equal(p4Pass.json.keyStatus.finalKey, null);

  // --- Full MOD-02 playthrough (m2-p1 oscilloscope -> m2-p2 hangman -> m2-p3 cooperative + shared manual -> FRAG-02 + MOD-03) ---
  const m2p1Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p1', action: 'init' },
  });
  assert.equal(m2p1Init.status, 200);
  assert.equal(m2p1Init.json.puzzle.kind, 'oscilloscope');
  assert.equal('target' in m2p1Init.json.puzzle, false, 'm2-p1 must not expose target parameters directly');

  const m2p1Fail = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p1', action: 'submit', frequency: 1.0, amplitude: 20, phase: 0 },
  });
  assert.equal(m2p1Fail.status, 200);
  assert.equal(m2p1Fail.json.solved, false);

  const m2p1Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-02',
      phaseId: 'm2-p1',
      action: 'submit',
      ...realMod02['m2-p1'].target,
    },
  });
  assert.equal(m2p1Pass.status, 200);
  assert.equal(m2p1Pass.json.solved, true);
  assert.equal(m2p1Pass.json.console.modules[1].phases[1].status, 'available');

  // m2-p2 hangman
  const m2p2Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p2', action: 'init' },
  });
  assert.equal(m2p2Init.status, 200);
  assert.equal(m2p2Init.json.puzzle.kind, 'hangman');
  assert.equal(/ENGRANAJES/i.test(m2p2Init.text), false, 'm2-p2 init must never leak secretWord');

  for (const bad of ['Z', 'X', 'Q', 'W', 'K', 'Y']) {
    const miss = await callHandler(consolaFaseHandler, {
      method: 'POST',
      body: { moduleId: 'mod-02', phaseId: 'm2-p2', action: 'guess', letter: bad },
    });
    assert.equal(miss.status, 200);
    assert.equal(miss.json.solved, false);
  }
  assert.equal(jar.has(M2P2_COOKIE), true);
  const m2p2Reset = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p2', action: 'reset' },
  });
  assert.equal(m2p2Reset.status, 200);
  assert.equal(m2p2Reset.json.errors, 0);
  assert.equal(jar.has(M2P2_COOKIE), false);

  let m2p2Last = null;
  for (const ch of ['E', 'N', 'G', 'R', 'A', 'J', 'S']) {
    m2p2Last = await callHandler(consolaFaseHandler, {
      method: 'POST',
      body: { moduleId: 'mod-02', phaseId: 'm2-p2', action: 'guess', letter: ch },
    });
    assert.equal(m2p2Last.status, 200);
  }
  assert.equal(m2p2Last.json.solved, true);
  assert.equal(jar.has(M2P2_COOKIE), false);
  assert.equal(m2p2Last.json.console.modules[1].phases[2].status, 'available');

  // m2-p3 cooperative (defuser + manual + share-manual token)
  const m2p3DefInit = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p3', action: 'init', role: 'desactivador' },
  });
  assert.equal(m2p3DefInit.status, 200);
  assert.equal(m2p3DefInit.json.puzzle.kind, 'coop-defuser');
  assert.equal(m2p3DefInit.json.puzzle.serialCode, 'AK-74B9');
  assert.equal('solutions' in m2p3DefInit.json.puzzle, false);
  assert.equal('manual' in m2p3DefInit.json.puzzle, false, 'Defuser view must not receive manual');

  const m2p3ManInit = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p3', action: 'init', role: 'investigador' },
  });
  assert.equal(m2p3ManInit.status, 200);
  assert.equal(m2p3ManInit.json.puzzle.kind, 'coop-manual');
  assert.equal(m2p3ManInit.json.puzzle.manual.sections.length, 3);

  const shareRes = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p3', action: 'share-manual' },
  });
  assert.equal(shareRes.status, 200);
  assert.match(shareRes.json.manualPath, /^\/consola-acceso\?manual=/);
  const sharedToken = new URL(`http://localhost${shareRes.json.manualPath}`).searchParams.get('manual');
  const sharedManualGet = await callHandler(consolaFaseHandler, {
    method: 'GET',
    url: `/api/logs/consola-fase?manual=${encodeURIComponent(sharedToken)}`,
  });
  assert.equal(sharedManualGet.status, 200);
  assert.equal(sharedManualGet.json.mode, 'manual');
  assert.equal(sharedManualGet.json.manual.sections.length, 3);

  // Strike test + reset + solve all 3 subpanels
  const strike1 = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p3', action: 'subpanel', panel: 'cables', choice: 1 },
  });
  assert.equal(strike1.status, 200);
  assert.equal(strike1.json.strikes, 1);
  assert.equal(jar.has(M2P3_COOKIE), true);

  await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p3', action: 'reset' },
  });
  assert.equal(jar.has(M2P3_COOKIE), false);

  const sub1 = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-02', phaseId: 'm2-p3', action: 'subpanel', panel: 'cables', choice: 4 },
  });
  assert.equal(sub1.json.completedPanels.length, 1);

  const sub2 = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-02',
      phaseId: 'm2-p3',
      action: 'subpanel',
      panel: 'switches',
      switches: [true, false, true, true],
    },
  });
  assert.equal(sub2.json.completedPanels.length, 2);

  const sub3 = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-02',
      phaseId: 'm2-p3',
      action: 'subpanel',
      panel: 'sequence',
      order: ['rombo', 'delta', 'bloque', 'nodo'],
    },
  });
  assert.equal(sub3.status, 200);
  assert.equal(sub3.json.solved, true);
  assert.equal(jar.has(M2P3_COOKIE), false);
  assert.deepEqual(
    sub3.json.console.modules.map((m) => m.status),
    ['completed', 'completed', 'available'],
    'Completing m2-p3 must complete MOD-02 and unlock MOD-03',
  );
  assert.equal(sub3.json.console.modules[1].fragment, 'DTUION');
  assert.equal('fragment' in sub3.json.console.modules[2], false);
  assert.equal(sub3.json.keyStatus.unlockedFragments, 2);
  assert.equal(sub3.json.keyStatus.finalKey, null);

  // --- Full MOD-03 playthrough (m3-p1 logic -> m3-p2 nonogram -> m3-p3 beacons -> m3-p4 sonar -> FRAG-03 + finalKey) ---
  const m3p1Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-03', phaseId: 'm3-p1', action: 'init' },
  });
  assert.equal(m3p1Init.status, 200);
  assert.equal(m3p1Init.json.puzzle.kind, 'logic');
  assert.equal('solution' in m3p1Init.json.puzzle, false);
  assert.equal(/xavier|Elaris2032/i.test(m3p1Init.text), false, 'm3-p1 init must not mention Xavier or leak credentials');
  const m3p1Itto = m3p1Init.json.puzzle.people.find((p) => p.id === 'itto');
  assert.deepEqual(
    m3p1Itto,
    { id: 'itto', name: 'Itto', avatar: '/assets/retratos/AratakiItto_PFP.webp' },
    'm3-p1 must serve Itto with dynamically resolved avatar from accounts.json and no extra internal fields',
  );
  assert.equal(
    m3p1Init.json.puzzle.clues[3],
    'Itto no estuvo en Subestación ni en Ensamblaje.',
  );

  const m3p1Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-03', phaseId: 'm3-p1', action: 'submit', assignments: realMod03['m3-p1'].solution },
  });
  assert.equal(m3p1Pass.status, 200);
  assert.equal(m3p1Pass.json.solved, true);

  // m3-p2 nonogram
  const m3p2Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-03', phaseId: 'm3-p2', action: 'init' },
  });
  assert.equal(m3p2Init.status, 200);
  assert.equal(m3p2Init.json.puzzle.kind, 'nonogram');
  assert.equal('matrix' in m3p2Init.json.puzzle, false);

  const m3p2Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-03',
      phaseId: 'm3-p2',
      action: 'submit',
      grid: realMod03['m3-p2'].matrix.flat(),
    },
  });
  assert.equal(m3p2Pass.status, 200);
  assert.equal(m3p2Pass.json.solved, true);

  // m3-p3 beacons
  const m3p3Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-03', phaseId: 'm3-p3', action: 'init' },
  });
  assert.equal(m3p3Init.status, 200);
  assert.equal(m3p3Init.json.puzzle.kind, 'beacons');
  assert.equal('solution' in m3p3Init.json.puzzle, false);
  assert.equal(m3p3Init.json.puzzle.beaconSrc, '/assets/emblems/emblem_lostwing_queen.png');

  const m3p3Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-03',
      phaseId: 'm3-p3',
      action: 'submit',
      positions: realMod03['m3-p3'].solution,
    },
  });
  assert.equal(m3p3Pass.status, 200);
  assert.equal(m3p3Pass.json.solved, true);

  // m3-p4 sonar radar
  const m3p4Init = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-03', phaseId: 'm3-p4', action: 'init' },
  });
  assert.equal(m3p4Init.status, 200);
  assert.equal(m3p4Init.json.puzzle.kind, 'sonar');
  assert.equal('target' in m3p4Init.json.puzzle, false, 'm3-p4 must never expose target coordinate');

  const ping1 = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-03', phaseId: 'm3-p4', action: 'ping', row: 0, col: 0 },
  });
  assert.equal(ping1.status, 200);
  assert.equal(ping1.json.pings.length, 1);
  assert.equal(ping1.json.pings[0].distance, Number(Math.hypot(4, 8).toFixed(2)));
  assert.equal(jar.has(M3P4_COOKIE), true);

  const wrongConfirm = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: { moduleId: 'mod-03', phaseId: 'm3-p4', action: 'confirm', row: 0, col: 0 },
  });
  assert.equal(wrongConfirm.status, 200);
  assert.equal(wrongConfirm.json.solved, false);

  const m3p4Pass = await callHandler(consolaFaseHandler, {
    method: 'POST',
    body: {
      moduleId: 'mod-03',
      phaseId: 'm3-p4',
      action: 'confirm',
      row: realMod03['m3-p4'].target.row,
      col: realMod03['m3-p4'].target.col,
    },
  });
  assert.equal(m3p4Pass.status, 200);
  assert.equal(m3p4Pass.json.solved, true);
  assert.equal(jar.has(M3P4_COOKIE), false, 'Solving m3-p4 must clear sonar ping cookie');
  assert.deepEqual(
    m3p4Pass.json.console.modules.map((m) => m.status),
    ['completed', 'completed', 'completed'],
    'Solving m3-p4 must complete all 3 modules',
  );
  assert.equal(m3p4Pass.json.console.modules[2].fragment, 'LVENIA');
  assert.deepEqual(m3p4Pass.json.keyStatus, {
    unlockedFragments: 3,
    totalFragments: 3,
    allCompleted: true,
    finalKey: 'IFBNAE · DTUION · LVENIA',
  });

  // Progress cookie signed for a different usuario must be ignored completely
  const otherUserProgCookie = signConsolaProgress('FirefliesAlbedo2032', [
    'm1-p1', 'm1-p2', 'm1-p3', 'm1-p4',
    'm2-p1', 'm2-p2', 'm2-p3',
    'm3-p1', 'm3-p2', 'm3-p3', 'm3-p4',
  ]);
  jar.set(CONSOLA_PROGRESS_COOKIE, encodeURIComponent(otherUserProgCookie));
  const foreignProgRes = await callHandler(consolaAccesoHandler);
  assert.equal(foreignProgRes.status, 200);
  assert.deepEqual(
    foreignProgRes.json.console.modules.map((m) => m.status),
    ['available', 'locked', 'locked'],
    'Progress cookie from another usuario must be rejected/ignored',
  );
  assert.equal(foreignProgRes.json.keyStatus.unlockedFragments, 0);
  assert.equal(foreignProgRes.json.keyStatus.finalKey, null);
  jar.delete(CONSOLA_PROGRESS_COOKIE);

  const consolaUnlockedGet = await callHandler(consolaAccesoHandler);
  assert.equal(consolaUnlockedGet.status, 200);
  assert.equal(consolaUnlockedGet.json.locked, false);
  assert.equal(consolaUnlockedGet.json.console.title, 'CONSOLA DE ACCESO · TALLER');

  // Without akasha_bitacorac (with akasha_archivo11 still present), /api/logs/consola-acceso must respond 403
  const savedBitacoraCookie = jar.get('akasha_bitacorac');
  jar.delete('akasha_bitacorac');
  assert.equal((await callHandler(consolaAccesoHandler)).status, 403);
  assert.equal((await callHandler(consolaFaseHandler)).status, 403);
  assert.equal(
    (await callHandler(consolaAccesoHandler, { method: 'POST', body: { key: 'VENTISCA' } })).status,
    403,
  );
  // Without akasha_archivo11 (even if akasha_bitacorac is present), /api/logs/consola-acceso must respond 403
  jar.set('akasha_bitacorac', savedBitacoraCookie);
  jar.delete('akasha_archivo11');
  assert.equal((await callHandler(consolaAccesoHandler)).status, 403);
  assert.equal((await callHandler(consolaFaseHandler)).status, 403);
  assert.equal(
    (await callHandler(consolaAccesoHandler, { method: 'POST', body: { key: 'VENTISCA' } })).status,
    403,
  );
  jar.delete('akasha_consola');
  jar.delete('akasha_bitacorac');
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

  // 3rd chat (/api/logs/itto-v50) unlock via Perfil candidate, akasha-chat preview, silent hidden ticket on valid revoke, and deduplication
  const v50LockedGet = await callHandler(ittoV50Handler);
  assert.equal(v50LockedGet.status, 403);
  assert.deepEqual(v50LockedGet.json, { locked: true });
  assert.equal(
    /Arataki_Itto_V50|SECUENCIA PREVENTIVA|AratakiItto_PFP/i.test(v50LockedGet.text),
    false,
    'Locked GET /api/logs/itto-v50 must not leak title, avatar, or messages',
  );

  // Revoke WITHOUT valid akasha_itto_v50 cookie must NOT create any hidden ticket
  const ticketsLocalPath = path.join(tmpDataDir, 'tickets.local.json');
  const v50RevokeWithoutCookie = await callHandler(ittoV50Handler, {
    method: 'POST',
    body: { action: 'revoke' },
  });
  assert.equal(v50RevokeWithoutCookie.status, 200);
  assert.deepEqual(v50RevokeWithoutCookie.json, { ok: true, unlocked: false });
  assert.equal(
    /Oculto|ticket|ganador/i.test(v50RevokeWithoutCookie.text),
    false,
    'Revoke response must stay completely silent',
  );
  assert.equal(
    fs.existsSync(ticketsLocalPath),
    false,
    'Revoke without valid akasha_itto_v50 cookie must not create any ticket',
  );

  const v50NormalName = await callHandler(ittoV50Handler, {
    method: 'POST',
    body: { candidate: 'Exploradora Norte' },
  });
  assert.equal(v50NormalName.status, 200, 'Normal display name check must return 200 (not 403)');
  assert.deepEqual(v50NormalName.json, { ok: true, unlocked: false });
  assert.equal(jar.has('akasha_itto_v50'), false);

  const v50UnlockSpaces = await callHandler(ittoV50Handler, {
    method: 'POST',
    body: { candidate: '  bienvenido   a tu final! ' },
  });
  assert.equal(v50UnlockSpaces.status, 200);
  assert.deepEqual(v50UnlockSpaces.json, {
    ok: true,
    unlocked: true,
    message: 'Registro desbloqueado.',
  });
  assert.equal(jar.has('akasha_itto_v50'), true, 'Matching phrase must set HttpOnly akasha_itto_v50 cookie');
  assert.match(v50UnlockSpaces.setCookies[0] || '', /akasha_itto_v50=.*HttpOnly/);
  assert.match(v50UnlockSpaces.setCookies[0] || '', /Max-Age=1209600/);

  const chatWithV50Res = await callHandler(akashaChatHandler);
  assert.equal(chatWithV50Res.status, 200);
  assert.equal(chatWithV50Res.json.ittoUnlocked, true);
  assert.equal(chatWithV50Res.json.ittoThreadPreview.id, 'itto-v50');
  assert.equal(chatWithV50Res.json.ittoThreadPreview.title, 'Arataki_Itto_V50');
  assert.equal(chatWithV50Res.json.ittoThreadPreview.avatar, '/assets/retratos/AratakiItto_PFP.webp');
  assert.equal(/Elaris2032/i.test(chatWithV50Res.text), false, 'akasha-chat with 3rd chat must never leak usuario');

  const v50UnlockedGet = await callHandler(ittoV50Handler);
  assert.equal(v50UnlockedGet.status, 200);
  assert.equal(v50UnlockedGet.json.locked, false);
  assert.equal(v50UnlockedGet.json.id, 'itto-v50');
  assert.equal(v50UnlockedGet.json.title, 'Arataki_Itto_V50');
  assert.equal(v50UnlockedGet.json.avatar, '/assets/retratos/AratakiItto_PFP.webp');
  assert.equal(
    v50UnlockedGet.json.warningMessage,
    'ADVERTENCIA: ACCESO NO AUTORIZADO EN LA CONSOLA DE CONTROL PRINCIPAL, PREPARANDO LA SECUENCIA PREVENTIVA',
  );
  assert.equal(v50UnlockedGet.json.warningDelayMs, 2500);
  assert.equal(v50UnlockedGet.json.messages.length, 86, 'GET /api/logs/itto-v50 must return all 86 messages');
  assert.equal(
    v50UnlockedGet.json.messages[0].id,
    'itv-01',
  );
  assert.equal(
    v50UnlockedGet.json.messages[0].tone,
    'human',
    'Arataki Itto messages must map to human tone',
  );
  assert.equal(
    v50UnlockedGet.json.messages[1].tone,
    'robot',
    'Arataki_Itto_V50 messages must map to robot tone',
  );
  assert.equal(
    v50UnlockedGet.json.messages[85].id,
    'itv-86',
  );
  assert.equal(
    v50UnlockedGet.json.messages[85].dateLabel,
    '23 de diciembre de 2032',
  );
  assert.ok(v50UnlockedGet.json.messages.some((m) => m.dateLabel === '13 de diciembre de 2032'));
  assert.ok(v50UnlockedGet.json.messages.some((m) => m.dateLabel === '28 de noviembre de 2032' && m.tone === 'human'));
  assert.ok(v50UnlockedGet.json.messages.some((m) => m.dateLabel === '23 de diciembre de 2032' && m.tone === 'robot'));
  assert.equal(
    /Elaris2032|expectedPhrase|BIENVENIDO A TU FINAL/i.test(v50UnlockedGet.text),
    false,
    'GET /api/logs/itto-v50 must never expose credentials or expectedPhrase',
  );

  const v50Revoke = await callHandler(ittoV50Handler, {
    method: 'POST',
    body: { action: 'revoke' },
  });
  assert.equal(v50Revoke.status, 200);
  assert.deepEqual(v50Revoke.json, { ok: true, unlocked: false });
  assert.equal(
    /Oculto|ticket|ganador|id_ticket/i.test(v50Revoke.text),
    false,
    'Valid revoke JSON response must not mention Oculto, ticket, or ganador',
  );
  assert.equal(jar.has('akasha_itto_v50'), false, 'Revoke must clear akasha_itto_v50 cookie');
  assert.equal((await callHandler(ittoV50Handler)).status, 403, 'GET /api/logs/itto-v50 must return 403 after revoke');
  const chatAfterRevoke = await callHandler(akashaChatHandler);
  assert.equal(chatAfterRevoke.json.ittoUnlocked, false);
  assert.equal('ittoThreadPreview' in chatAfterRevoke.json, false);

  // Verify silent "Oculto" ticket was recorded once with exact timestamp including seconds
  const storedAfterFirstRevoke = JSON.parse(fs.readFileSync(ticketsLocalPath, 'utf8'));
  assert.equal(storedAfterFirstRevoke.length, 1, 'Valid revoke must record exactly one hidden ticket');
  const hiddenEntry = storedAfterFirstRevoke[0];
  assert.equal(hiddenEntry.usuario, 'LumoniAglaea2032');
  assert.equal(hiddenEntry.faccion, 'Lumoni');
  assert.equal(hiddenEntry.sospechoso, 'Arataki_Itto_V50');
  assert.equal(hiddenEntry.motivo, 'Lectura completa del registro');
  assert.equal(hiddenEntry.estado, 'Oculto');
  assert.match(
    hiddenEntry.fecha,
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/,
    'Hidden ticket fecha must include precise time with seconds',
  );
  const firstHiddenFecha = hiddenEntry.fecha;

  // Second unlock + revoke by the same user must NOT duplicate the hidden ticket and must preserve earliest fecha
  await new Promise((r) => setTimeout(r, 15));
  const v50UnlockTitleCase = await callHandler(ittoV50Handler, {
    method: 'POST',
    body: { candidate: 'Bienvenido a tu final' },
  });
  assert.equal(v50UnlockTitleCase.status, 200);
  assert.equal(v50UnlockTitleCase.json.unlocked, true);
  assert.equal(v50UnlockTitleCase.json.message, 'Registro desbloqueado.');
  const secondRevoke = await callHandler(ittoV50Handler, { method: 'POST', body: { action: 'revoke' } });
  assert.equal(secondRevoke.status, 200);
  assert.deepEqual(secondRevoke.json, { ok: true, unlocked: false });
  const storedAfterSecondRevoke = JSON.parse(fs.readFileSync(ticketsLocalPath, 'utf8'));
  assert.equal(storedAfterSecondRevoke.length, 1, 'Second revoke by same user must not duplicate hidden ticket');
  assert.equal(
    storedAfterSecondRevoke[0].fecha,
    firstHiddenFecha,
    'Deduplication must preserve the earliest completion timestamp',
  );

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
    stPart.json.evidencias.some((e) => e.id === 'ev-pase-salida' && e.imagen === '/assets/evidencias/pase_salida.png'),
    true,
    'pase_salida.png must be visible for authenticated participante accounts',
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
    {
      id: 'TK-HID001',
      fecha: '2026-12-16T01:08:00.000Z',
      usuario: 'LumoniAglaea2032',
      faccion: 'Lumoni',
      sospechoso: 'Blade',
      motivo: 'Motivo de ticket oculto no debe exponerse nunca.',
      estado: 'oculto',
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
  assert.equal(staffTicketsRes.json.total, 2, 'Staff inbox must exclude Oculto tickets');
  assert.equal(
    /Oculto|Arataki_Itto_V50|Lectura completa del registro/i.test(staffTicketsRes.text),
    false,
    'GET /api/staff/tickets must never expose hidden completion tickets',
  );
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
    testAccState.json.evidencias.some(
      (e) => e.id === 'ev-pase-salida' && e.imagen === '/assets/evidencias/pase_salida.png',
    ),
    true,
    'pase_salida.png must also be visible for LostwingsPruebas2032',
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

  // Verify test-bypass authorization & actions for LostwingsPruebas2032 (excludeFromTickets: true) and staff
  {
    const savedVercel = process.env.VERCEL;
    const savedNodeEnv = process.env.NODE_ENV;
    const savedAllow = process.env.AKASHA_ALLOW_TEST_BYPASS;
    const savedSecret = process.env.AKASHA_SESSION_SECRET;
    try {
      process.env.AKASHA_SESSION_SECRET = getSecret();
      // 1) Local default: LostwingsPruebas2032 receives canBypass: true (without leaking config/console) & can use dev-access
      delete process.env.VERCEL;
      delete process.env.NODE_ENV;
      delete process.env.AKASHA_ALLOW_TEST_BYPASS;

      const testA11Locked = await callHandler(archivo11Handler);
      assert.equal(testA11Locked.status, 200);
      assert.deepEqual(testA11Locked.json, { locked: true, canBypass: true });
      const testBit403 = await callHandler(bitacoraCHandler);
      assert.equal(testBit403.status, 403);
      assert.equal(testBit403.json.canBypass, true);
      assert.equal('config' in testBit403.json, false);
      const testCon403 = await callHandler(consolaAccesoHandler);
      assert.equal(testCon403.status, 403);
      assert.equal(testCon403.json.canBypass, true);
      assert.equal('console' in testCon403.json, false);

      // 2) Local opt-out (AKASHA_ALLOW_TEST_BYPASS=0): disabled -> 404 & no canBypass
      process.env.AKASHA_ALLOW_TEST_BYPASS = '0';
      assert.equal('canBypass' in (await callHandler(archivo11Handler)).json, false);
      assert.equal(
        (await callHandler(devAccessHandler, { method: 'POST', body: { action: 'unlock-target', target: 'archivo-11' } })).status,
        404,
      );

      // 3) Simulated production (VERCEL=1) without AKASHA_ALLOW_TEST_BYPASS=1: disabled -> 404 & no canBypass
      delete process.env.AKASHA_ALLOW_TEST_BYPASS;
      process.env.VERCEL = '1';
      assert.equal('canBypass' in (await callHandler(archivo11Handler)).json, false);
      assert.equal('canBypass' in (await callHandler(bitacoraCHandler)).json, false);
      assert.equal('canBypass' in (await callHandler(consolaAccesoHandler)).json, false);
      assert.equal(
        (await callHandler(devAccessHandler, { method: 'POST', body: { action: 'unlock-target', target: 'all-gates' } })).status,
        404,
      );

      // 4) Simulated production WITH AKASHA_ALLOW_TEST_BYPASS=1: enabled for LostwingsPruebas2032
      process.env.AKASHA_ALLOW_TEST_BYPASS = '1';
      const prodAllowedA11 = await callHandler(archivo11Handler);
      assert.equal(prodAllowedA11.json.canBypass, true);

      // Unlock targets sequentially & verify no plaintext keys leaked
      const devUnlock1 = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'unlock-target', target: 'archivo-11' },
      });
      assert.equal(devUnlock1.status, 200);
      assert.equal(devUnlock1.json.ok, true);
      assert.equal(jar.has('akasha_archivo11'), true);
      assert.equal(/BLADE|CENIZA|VENTISCA/i.test(devUnlock1.text), false);

      const devUnlockAll = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'unlock-target', target: 'consola-acceso' },
      });
      assert.equal(devUnlockAll.status, 200);
      assert.equal(jar.has('akasha_archivo11'), true);
      assert.equal(jar.has('akasha_bitacorac'), true);
      assert.equal(jar.has('akasha_consola'), true);
      assert.equal(/BLADE|CENIZA|VENTISCA/i.test(devUnlockAll.text), false);

      // set-progress by moduleId & by phaseId (unlockOnly: true)
      const progMod1 = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'set-progress', moduleId: 'mod-01' },
      });
      assert.equal(progMod1.status, 200);
      assert.equal(progMod1.json.completedPhases, 4);
      const stAfterMod1 = await callHandler(consolaAccesoHandler);
      assert.equal(stAfterMod1.status, 200);
      assert.equal(stAfterMod1.json.canBypass, true);
      assert.deepEqual(
        stAfterMod1.json.console.modules.map((m) => m.status),
        ['completed', 'available', 'locked'],
      );

      const progPhaseJump = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'set-progress', phaseId: 'm2-p3', unlockOnly: true },
      });
      assert.equal(progPhaseJump.status, 200);
      assert.equal(progPhaseJump.json.completedPhases, 6);
      const stAfterJump = await callHandler(consolaAccesoHandler);
      assert.equal(stAfterJump.json.console.modules[1].phases[1].status, 'completed');
      assert.equal(stAfterJump.json.console.modules[1].phases[2].status, 'available');

      const progAll = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'set-progress', moduleId: 'mod-03' },
      });
      assert.equal(progAll.status, 200);
      assert.equal(progAll.json.completedPhases, 11);
      const stAfterAll = await callHandler(consolaAccesoHandler);
      assert.equal(stAfterAll.json.keyStatus.allCompleted, true);
      assert.equal(stAfterAll.json.keyStatus.finalKey, 'IFBNAE · DTUION · LVENIA');

      // dev-access target: "itto-v50" emits akasha_itto_v50 without leaking phrase; reset clears it too
      const devUnlockV50 = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'unlock-target', target: 'itto-v50' },
      });
      assert.equal(devUnlockV50.status, 200);
      assert.equal(jar.has('akasha_itto_v50'), true);
      assert.equal(/BIENVENIDO A TU FINAL/i.test(devUnlockV50.text), false);
      assert.equal((await callHandler(ittoV50Handler)).status, 200);

      // reset clears the gate/progress/itto-v50 cookies while preserving akasha_session
      const devReset = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'reset' },
      });
      assert.equal(devReset.status, 200);
      assert.equal(jar.has('akasha_session'), true, 'dev-access reset must preserve akasha_session');
      assert.equal(jar.has('akasha_archivo11'), false);
      assert.equal(jar.has('akasha_bitacorac'), false);
      assert.equal(jar.has('akasha_consola'), false);
      assert.equal(jar.has('akasha_itto_v50'), false);
      assert.equal(jar.has(CONSOLA_PROGRESS_COOKIE), false);
      assert.equal((await callHandler(sessionHandler)).status, 200);

      // Also verify staff obeys VERCEL=1 fail-closed without AKASHA_ALLOW_TEST_BYPASS=1 and works locally
      assert.equal(
        (
          await callHandler(loginHandler, {
            method: 'POST',
            body: { usuario: 'LumoniWriothesleyStaffElaris2032', password: 'StaffClave2032' },
          })
        ).status,
        200,
      );
      delete process.env.AKASHA_ALLOW_TEST_BYPASS;
      process.env.VERCEL = '1';
      assert.equal(
        (await callHandler(devAccessHandler, { method: 'POST', body: { action: 'unlock-target', target: 'all-gates' } })).status,
        404,
        'Even staff must receive 404 in prod without AKASHA_ALLOW_TEST_BYPASS=1',
      );
      assert.equal('canBypass' in (await callHandler(archivo11Handler)).json, false);

      delete process.env.VERCEL;
      const staffLocalUnlock = await callHandler(devAccessHandler, {
        method: 'POST',
        body: { action: 'unlock-target', target: 'all-gates' },
      });
      assert.equal(staffLocalUnlock.status, 200);
      assert.equal(jar.has('akasha_consola'), true);
      await callHandler(devAccessHandler, { method: 'POST', body: { action: 'reset' } });
    } finally {
      if (savedVercel === undefined) delete process.env.VERCEL;
      else process.env.VERCEL = savedVercel;
      if (savedNodeEnv === undefined) delete process.env.NODE_ENV;
      else process.env.NODE_ENV = savedNodeEnv;
      if (savedAllow === undefined) delete process.env.AKASHA_ALLOW_TEST_BYPASS;
      else process.env.AKASHA_ALLOW_TEST_BYPASS = savedAllow;
      if (savedSecret === undefined) delete process.env.AKASHA_SESSION_SECRET;
      else process.env.AKASHA_SESSION_SECRET = savedSecret;
    }
  }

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

    const consolaPageRes = await fetch(`${base}/consola-acceso`);
    assert.equal(consolaPageRes.status, 200);
    assert.match(consolaPageRes.headers.get('content-type') || '', /text\/html/);
    const consolaHtml = await consolaPageRes.text();
    assert.ok(consolaHtml.includes('/api/logs/consola-acceso'));
    assert.equal(
      /VENTISCA|sudoku|damas|reinas|ktane|onikabuto|\bitto\b|AudioContext|webkitAudioContext|<audio|innerHTML/i.test(
        consolaHtml,
      ),
      false,
    );

    const consolaSlashRes = await fetch(`${base}/consola-acceso/`);
    assert.equal(consolaSlashRes.status, 200);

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

    const unauthConsolaRes = await fetch(`${base}/api/logs/consola-acceso`);
    assert.equal(unauthConsolaRes.status, 401);

    const unauthConsolaFaseRes = await fetch(`${base}/api/logs/consola-fase`);
    assert.equal(unauthConsolaFaseRes.status, 401);

    const unauthIttoV50Res = await fetch(`${base}/api/logs/itto-v50`);
    assert.equal(unauthIttoV50Res.status, 401);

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
    assert.equal((await fetch(`${base}/server/data/consola_acceso_meta.json`)).status, 404);
    assert.equal((await fetch(`${base}/server/data/itto_v50_chat.json`)).status, 404);
    assert.equal((await fetch(`${base}/server/data/mod_01.json`)).status, 404);
    assert.equal((await fetch(`${base}/server/data/mod_02.json`)).status, 404);
    assert.equal((await fetch(`${base}/server/data/mod_03.json`)).status, 404);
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
