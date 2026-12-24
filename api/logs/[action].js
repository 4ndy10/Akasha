import crypto from 'node:crypto';
import zlib from 'node:zlib';
import {
  SESSION_MAX_AGE_SECONDS,
  appendSetCookie,
  buildNotOpenPayload,
  getRouteAction,
  getSession,
  isSystemOpenForRole,
  parseCookies,
  readJsonBody,
  readServerData,
  sendJson,
  serializeCookie,
  signToken,
  verifyToken,
} from '../../server/lib.js';
import {
  buildConsolaPayload,
  readConsolaProgress,
  resolvePhaseAccess,
  writeConsolaProgress,
} from '../../server/lib/consolaProgress.js';
import { getMod01PublicPhase, handleMod01Action, M1P4_COOKIE } from '../../server/lib/mod01.js';
import {
  M2P2_COOKIE,
  M2P3_COOKIE,
  getMod02Manual,
  getMod02PublicPhase,
  handleMod02Action,
  verifyManualShareToken,
} from '../../server/lib/mod02.js';
import { M3P4_COOKIE, getMod03PublicPhase, handleMod03Action } from '../../server/lib/mod03.js';
import { CONSOLA_PROGRESS_COOKIE } from '../../server/lib/consolaProgress.js';
import { isTestBypassAllowed } from '../../server/lib/testBypass.js';
import { createTicket, isHiddenTicket, listTickets } from '../../server/lib/ticketStore.js';

const UNLOCK_COOKIE = 'akasha_archivo11';
const BITACORA_C_COOKIE = 'akasha_bitacorac';
const CONSOLA_COOKIE = 'akasha_consola';
const ITTO_V50_COOKIE = 'akasha_itto_v50';
const ITTO_V50_COMPLETION_SUSPECT = 'Arataki_Itto_V50';
const ITTO_V50_COMPLETION_MOTIVO = 'Lectura completa del registro';

const CRC32_TABLE = new Uint32Array(256);
for (let i = 0; i < 256; i += 1) {
  let c = i;
  for (let k = 0; k < 8; k += 1) {
    c = (c & 1) !== 0 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  }
  CRC32_TABLE[i] = c >>> 0;
}

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i += 1) {
    c = CRC32_TABLE[(c ^ buf[i]) & 0xff] ^ (c >>> 8);
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makePngChunk(type, data) {
  const typeBuf = Buffer.from(type, 'ascii');
  const lenBuf = Buffer.alloc(4);
  lenBuf.writeUInt32BE(data.length, 0);
  const crcInput = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(crcInput), 0);
  return Buffer.concat([lenBuf, typeBuf, data, crcBuf]);
}

function parseHexRgb(hex) {
  const m = /^#?([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(String(hex || '').trim());
  if (!m) throw new Error('Invalid swatch hex color');
  return [parseInt(m[1], 16), parseInt(m[2], 16), parseInt(m[3], 16)];
}

function buildSolidRgbPngDataUrl(hexColor, width = 120, height = 120) {
  const [r, g, b] = parseHexRgb(hexColor);
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8; // 8-bit depth
  ihdr[9] = 2; // truecolor RGB (no alpha)
  ihdr[10] = 0; // deflate compression
  ihdr[11] = 0; // standard filter
  ihdr[12] = 0; // non-interlaced

  const stride = 1 + width * 3;
  const raw = Buffer.alloc(height * stride);
  for (let y = 0; y < height; y += 1) {
    const rowStart = y * stride;
    raw[rowStart] = 0; // filter type 0 (None)
    for (let x = 0; x < width; x += 1) {
      const px = rowStart + 1 + x * 3;
      raw[px] = r;
      raw[px + 1] = g;
      raw[px + 2] = b;
    }
  }

  const compressed = zlib.deflateSync(raw);
  const png = Buffer.concat([
    signature,
    makePngChunk('IHDR', ihdr),
    makePngChunk('IDAT', compressed),
    makePngChunk('IEND', Buffer.alloc(0)),
  ]);
  return `data:image/png;base64,${png.toString('base64')}`;
}

function sha256Buf(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest();
}

function constantTimeEquals(a, b) {
  return crypto.timingSafeEqual(sha256Buf(a), sha256Buf(b));
}

function normalizeKey(value) {
  return String(value ?? '')
    .trim()
    .replace(/\s+/g, ' ')
    .toUpperCase();
}

function matchesExpectedKey(input, expected) {
  const normInput = normalizeKey(input);
  const normExpected = normalizeKey(expected);
  if (!normInput || !normExpected) return false;
  const compactInput = normInput.replace(/\s+/g, '');
  const compactExpected = normExpected.replace(/\s+/g, '');
  const exactMatch = constantTimeEquals(normInput, normExpected);
  const compactMatch = constantTimeEquals(compactInput, compactExpected);
  return exactMatch || compactMatch;
}

function normalizePhrase(value) {
  return String(value ?? '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ')
    .replace(/[.!,]+$/g, '')
    .trim();
}

function matchesExpectedPhrase(input, expected) {
  const normInput = normalizePhrase(input);
  const normExpected = normalizePhrase(expected);
  if (!normInput || !normExpected) return false;
  return constantTimeEquals(normInput, normExpected);
}

function isArchivo11Unlocked(req, session) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[UNLOCK_COOKIE]);
  return Boolean(payload?.archivo11 === true && payload?.usuario === session.usuario);
}

function isBitacoraCUnlocked(req, session) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[BITACORA_C_COOKIE]);
  return Boolean(payload?.bitacorac === true && payload?.usuario === session.usuario);
}

function isConsolaUnlocked(req, session) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[CONSOLA_COOKIE]);
  return Boolean(payload?.consola === true && payload?.usuario === session.usuario);
}

function isIttoV50Unlocked(req, session) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[ITTO_V50_COOKIE]);
  return Boolean(payload?.ittoV50 === true && payload?.usuario === session.usuario);
}

function resolveIttoV50Avatar(accounts, chat) {
  const list = Array.isArray(chat?.participants) ? chat.participants : [];
  const sourceName = list.find((p) => p?.accountName)?.accountName || 'Arataki Itto';
  const match = (accounts || []).find((acc) => acc.nombreVisible === sourceName);
  return match?.avatar || null;
}

function buildIttoV50ThreadPreview(accounts) {
  const chat = readServerData('itto_v50_chat.json');
  const avatar = resolveIttoV50Avatar(accounts, chat);
  const msgs = Array.isArray(chat.messages) ? chat.messages : [];
  const last = msgs[msgs.length - 1] || null;
  return {
    id: 'itto-v50',
    title: chat.threadTitle || 'Arataki_Itto_V50',
    avatar,
    lastMessage: last ? String(last.text || '').replace(/\s+/g, ' ').trim() : '',
    lastTime: last?.time || '',
    lastDate: last?.dateLabel || '',
  };
}

function buildIttoV50Payload(accounts) {
  const chat = readServerData('itto_v50_chat.json');
  const avatar = resolveIttoV50Avatar(accounts, chat);
  const roleBySender = new Map(
    (Array.isArray(chat.participants) ? chat.participants : []).map((p) => [p.name, p.role]),
  );
  return {
    locked: false,
    id: 'itto-v50',
    title: chat.threadTitle || 'Arataki_Itto_V50',
    avatar,
    warningMessage: chat.warningMessage || '',
    warningDelayMs: Number(chat.warningDelayMs) || 2500,
    messages: (chat.messages || []).map((msg) => {
      const explicitRole = roleBySender.get(msg.sender);
      const tone = explicitRole
        ? explicitRole === 'human'
          ? 'human'
          : 'robot'
        : msg.sender === 'Arataki Itto'
          ? 'human'
          : 'robot';
      return {
        id: msg.id,
        dateLabel: msg.dateLabel || '',
        sender: msg.sender,
        time: msg.time || '',
        text: msg.text || '',
        tone,
      };
    }),
  };
}

function buildArchivo11Payload() {
  const { accounts = [] } = readServerData('accounts.json');
  const chat = readServerData('archivo_11_chat.json');
  const avatarByName = new Map(accounts.map((acc) => [acc.nombreVisible, acc.avatar || null]));
  const contactName = chat.contact || 'Blade';

  return {
    contact: {
      nombre: contactName,
      avatar: avatarByName.get(contactName) || null,
      subtitle: chat.subtitle || 'Chat privado · Archivo cifrado',
    },
    date: chat.date || '14 de diciembre de 2032',
    systemFooter: chat.systemFooter || 'Archivo cifrado · Última sincronización: 14/12/2032 02:04',
    messages: (chat.messages || []).map((msg) => {
      const entry = {
        id: msg.id,
        sender: msg.sender,
        side: msg.sender === 'Wriothesley' ? 'right' : 'left',
        color: chat.senderColors?.[msg.sender] || '#e9edef',
        avatar: avatarByName.get(msg.sender) || null,
        time: msg.time,
        parts: msg.parts || [],
      };
      if (msg.id === 'a11-14' && msg.sender === 'Wriothesley' && msg.time === '01:59') {
        entry.avatarLink = '/bitacora-c';
      }
      return entry;
    }),
  };
}

function buildPrivateThreadPreview(accounts) {
  const chat = readServerData('archivo_11_chat.json');
  const avatarByName = new Map(accounts.map((acc) => [acc.nombreVisible, acc.avatar || null]));
  const contactName = chat.contact || 'Blade';
  const msgs = Array.isArray(chat.messages) ? chat.messages : [];
  const last = msgs[msgs.length - 1] || null;
  const lastMessage = last
    ? (last.parts || [])
        .map((p) => (p.type === 'br' ? ' ' : p.text || ''))
        .join('')
        .replace(/\s+/g, ' ')
        .trim()
    : '';
  return {
    id: 'archivo-11',
    title: contactName,
    avatar: avatarByName.get(contactName) || null,
    lastMessage,
    lastTime: last?.time || '',
  };
}

export async function handleAkashaChat(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar este registro.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  const { accounts = [] } = readServerData('accounts.json');
  const chat = readServerData('akasha_chat.json');

  const allStaff = accounts.filter((acc) => acc.rol === 'staff');

  const members = allStaff
    .filter((acc) => acc.nombreVisible !== 'Blade')
    .map((acc) => ({
      nombre: acc.nombreVisible,
      avatar: acc.avatar || null,
    }));

  const avatarByName = new Map(members.map((m) => [m.nombre, m.avatar]));

  const messages = (chat.messages || []).map((msg) => ({
    id: msg.id,
    sender: msg.sender,
    color: chat.senderColors?.[msg.sender] || '#e9edef',
    avatar: avatarByName.get(msg.sender) || null,
    time: msg.time,
    parts: msg.parts || [],
    reactions: (msg.reactions || []).map((reaction) => {
      const users = (reaction.users || []).map((nombre) => ({
        nombre,
        avatar: avatarByName.get(nombre) || null,
      }));
      return {
        emoji: reaction.emoji,
        count: users.length,
        users,
      };
    }),
  }));

  const privateUnlocked = isArchivo11Unlocked(req, session);
  const ittoUnlocked = isIttoV50Unlocked(req, session);
  const payload = {
    group: {
      title: chat.group?.title || "Gerencia · /Wrio's 2032",
      date: chat.group?.date || '14 de diciembre de 2032',
      displayCount: allStaff.length,
      members,
    },
    messages,
    systemAlert: {
      text: '⚠ Terminal Akasha · Nuevo inicio de sesión registrado.',
      area: session.faccion || 'Taller',
      timestamp: new Date().toISOString(),
    },
    privateUnlocked,
    ittoUnlocked,
  };

  if (privateUnlocked) {
    payload.privateThreadPreview = buildPrivateThreadPreview(accounts);
  }

  if (ittoUnlocked) {
    payload.ittoThreadPreview = buildIttoV50ThreadPreview(accounts);
  }

  return sendJson(res, 200, payload);
}

export async function handleBoletinCode(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para continuar.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  const meta = readServerData('archivo_11_meta.json');
  return sendJson(res, 200, {
    message: meta.modalMessage,
    code: meta.cipherBinary,
  });
}

export async function handleArchivo11(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar este archivo.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  if (req.method === 'GET') {
    const bypass = isTestBypassAllowed(session, req);
    if (!isArchivo11Unlocked(req, session)) {
      return sendJson(res, 200, { locked: true, ...(bypass ? { canBypass: true } : {}) });
    }
    return sendJson(res, 200, {
      locked: false,
      chat: buildArchivo11Payload(),
      ...(bypass ? { canBypass: true } : {}),
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const meta = readServerData('archivo_11_meta.json');
  if (!matchesExpectedKey(body?.key, meta.expectedKey)) {
    return sendJson(res, 403, { error: 'Código incorrecto.' });
  }

  const unlockToken = signToken(
    { archivo11: true, usuario: session.usuario },
    SESSION_MAX_AGE_SECONDS,
  );
  appendSetCookie(
    res,
    serializeCookie(UNLOCK_COOKIE, unlockToken, {
      maxAge: SESSION_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );

  return sendJson(res, 200, {
    ok: true,
    locked: false,
    chat: buildArchivo11Payload(),
  });
}

export async function handlePerfilMuestra(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para continuar.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  const meta = readServerData('bitacora_c_meta.json');
  const swatches = (meta.swatchColors || []).map((hex) => buildSolidRgbPngDataUrl(hex, 120, 120));
  return sendJson(res, 200, {
    message: meta.swatchModalMessage,
    swatches,
  });
}

export async function handleBitacoraC(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar este registro.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  const bypass = isTestBypassAllowed(session, req);

  if (!isArchivo11Unlocked(req, session)) {
    return sendJson(res, 403, {
      error: 'Acceso no disponible.',
      ...(bypass ? { canBypass: true } : {}),
    });
  }

  const meta = readServerData('bitacora_c_meta.json');

  if (req.method === 'GET') {
    if (!isBitacoraCUnlocked(req, session)) {
      return sendJson(res, 200, { locked: true, ...(bypass ? { canBypass: true } : {}) });
    }
    return sendJson(res, 200, {
      locked: false,
      config: meta.gameConfig,
      ...(bypass ? { canBypass: true } : {}),
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const inputKey = String(body?.key ?? '').trim().toUpperCase();
  const expectedKey = String(meta.expectedKey ?? '').trim().toUpperCase();
  if (!inputKey || !expectedKey || !constantTimeEquals(inputKey, expectedKey)) {
    return sendJson(res, 403, { error: 'Código incorrecto.' });
  }

  const unlockToken = signToken(
    { bitacorac: true, usuario: session.usuario },
    SESSION_MAX_AGE_SECONDS,
  );
  appendSetCookie(
    res,
    serializeCookie(BITACORA_C_COOKIE, unlockToken, {
      maxAge: SESSION_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );

  return sendJson(res, 200, {
    ok: true,
    locked: false,
    config: meta.gameConfig,
  });
}

export async function handleConsolaAcceso(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar este registro.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  const bypass = isTestBypassAllowed(session, req);

  // ponytail: completion cookie (akasha_bitacorac_done) intentionally deferred so team play
  // and cross-device testing stay unblocked; plug check here if individual completion gate is added later.
  if (!isArchivo11Unlocked(req, session) || !isBitacoraCUnlocked(req, session)) {
    return sendJson(res, 403, {
      error: 'Acceso no disponible.',
      ...(bypass ? { canBypass: true } : {}),
    });
  }

  const meta = readServerData('consola_acceso_meta.json');

  if (req.method === 'GET') {
    if (!isConsolaUnlocked(req, session)) {
      return sendJson(res, 200, { locked: true, ...(bypass ? { canBypass: true } : {}) });
    }
    const doneSet = readConsolaProgress(req, session, meta);
    return sendJson(res, 200, {
      locked: false,
      ...buildConsolaPayload(meta, session, doneSet),
      ...(bypass ? { canBypass: true } : {}),
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const inputKey = String(body?.key ?? '').trim().toUpperCase();
  const expectedKey = String(meta.expectedKey ?? '').trim().toUpperCase();
  if (!inputKey || !expectedKey || !constantTimeEquals(inputKey, expectedKey)) {
    return sendJson(res, 403, { error: 'Código incorrecto.' });
  }

  const unlockToken = signToken(
    { consola: true, usuario: session.usuario },
    SESSION_MAX_AGE_SECONDS,
  );
  appendSetCookie(
    res,
    serializeCookie(CONSOLA_COOKIE, unlockToken, {
      maxAge: SESSION_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );

  const doneSet = readConsolaProgress(req, session, meta);
  return sendJson(res, 200, {
    ok: true,
    locked: false,
    ...buildConsolaPayload(meta, session, doneSet),
    ...(bypass ? { canBypass: true } : {}),
  });
}

export async function handleConsolaFase(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar este registro.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  // Read-only cooperative manual via signed share token (requires only active session)
  if (req.method === 'GET') {
    const url = new URL(req.url || '/', `http://${req.headers?.host || 'localhost'}`);
    const manualToken = String(url.searchParams.get('manual') || '').trim();
    if (manualToken) {
      if (!verifyManualShareToken(manualToken)) {
        return sendJson(res, 403, { error: 'Enlace de manual inválido o expirado.' });
      }
      return sendJson(res, 200, {
        ok: true,
        mode: 'manual',
        manual: getMod02Manual(),
      });
    }
  }

  if (
    !isArchivo11Unlocked(req, session) ||
    !isBitacoraCUnlocked(req, session) ||
    !isConsolaUnlocked(req, session)
  ) {
    return sendJson(res, 403, { error: 'Acceso no disponible.' });
  }

  let moduleId = '';
  let phaseId = '';
  let role = '';
  let body = {};

  if (req.method === 'GET') {
    const url = new URL(req.url || '/', `http://${req.headers?.host || 'localhost'}`);
    moduleId = String(url.searchParams.get('moduleId') || '').trim();
    phaseId = String(url.searchParams.get('phaseId') || '').trim();
    role = String(url.searchParams.get('role') || '').trim();
  } else {
    try {
      body = await readJsonBody(req);
    } catch {
      return sendJson(res, 400, { error: 'Solicitud inválida.' });
    }
    moduleId = String(body?.moduleId || '').trim();
    phaseId = String(body?.phaseId || '').trim();
    role = String(body?.role || '').trim();
  }

  if (!moduleId || !phaseId) {
    return sendJson(res, 400, { error: 'Especifica el módulo y la fase.' });
  }

  const meta = readServerData('consola_acceso_meta.json');
  const doneSet = readConsolaProgress(req, session, meta);
  const access = resolvePhaseAccess(meta, doneSet, moduleId, phaseId);

  if (!access.found) {
    return sendJson(res, 404, { error: 'Fase no encontrada.' });
  }
  if (!access.unlocked) {
    return sendJson(res, 403, { error: 'Fase bloqueada. Completa las fases previas primero.' });
  }

  const isInit = req.method === 'GET' || body?.action === 'init';
  const moduleEngines = {
    'mod-01': {
      init: () => getMod01PublicPhase(phaseId, req, session),
      action: () => handleMod01Action({ phaseId, body, req, res, session }),
    },
    'mod-02': {
      init: () => getMod02PublicPhase(phaseId, req, session, role),
      action: () => handleMod02Action({ phaseId, body, req, res, session }),
    },
    'mod-03': {
      init: () => getMod03PublicPhase(phaseId, req, session),
      action: () => handleMod03Action({ phaseId, body, req, res, session }),
    },
  };

  const engine = moduleEngines[moduleId];
  if (engine) {
    if (isInit) {
      const puzzle = engine.init();
      if (puzzle) {
        return sendJson(res, 200, {
          ok: true,
          status: access.phase.status,
          completed: access.phase.status === 'completed',
          puzzle,
        });
      }
    } else {
      const result = engine.action();
      if (result) {
        if (result.solved) {
          doneSet.add(phaseId);
          writeConsolaProgress(res, req, session, [...doneSet]);
          return sendJson(res, 200, {
            ...result.payload,
            ...buildConsolaPayload(meta, session, doneSet),
          });
        }
        return sendJson(res, result.status, result.payload);
      }
    }
  }

  return sendJson(res, 200, {
    ok: true,
    status: 'pending_implementation',
    message: 'Fase en preparación. Aún no habilitada.',
  });
}

function setGateCookie(res, req, name, payload) {
  const token = signToken(payload, SESSION_MAX_AGE_SECONDS);
  appendSetCookie(
    res,
    serializeCookie(name, token, {
      maxAge: SESSION_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );
}

function clearCookie(res, req, name) {
  appendSetCookie(
    res,
    serializeCookie(name, '', {
      maxAge: 0,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );
}

export async function handleIttoV50(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para continuar.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  if (req.method === 'GET') {
    if (!isIttoV50Unlocked(req, session)) {
      return sendJson(res, 403, { locked: true });
    }
    const { accounts = [] } = readServerData('accounts.json');
    return sendJson(res, 200, buildIttoV50Payload(accounts));
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  if (String(body?.action || '').trim() === 'revoke') {
    const hadValidCookie = isIttoV50Unlocked(req, session);
    clearCookie(res, req, ITTO_V50_COOKIE);

    if (hadValidCookie) {
      try {
        const { accounts = [] } = readServerData('accounts.json');
        const account = accounts.find((acc) => acc.usuario === session.usuario);
        if (account) {
          const existingTickets = await listTickets();
          const userLower = String(account.usuario).trim().toLowerCase();
          const alreadyRecorded = existingTickets.some(
            (t) =>
              isHiddenTicket(t) &&
              String(t.usuario || '').trim().toLowerCase() === userLower &&
              (String(t.motivo || '').trim() === ITTO_V50_COMPLETION_MOTIVO ||
                String(t.sospechoso || '').trim() === ITTO_V50_COMPLETION_SUSPECT),
          );
          if (!alreadyRecorded) {
            await createTicket({
              usuario: account.usuario,
              faccion: account.faccion || session.faccion || '',
              sospechoso: ITTO_V50_COMPLETION_SUSPECT,
              motivo: ITTO_V50_COMPLETION_MOTIVO,
              estado: 'Oculto',
              fecha: new Date().toISOString(),
              singlePerUser: false,
            });
          }
        }
      } catch (err) {
        console.error('[itto-v50] hidden completion record failed:', err?.message || err);
      }
    }

    return sendJson(res, 200, { ok: true, unlocked: false });
  }

  const meta = readServerData('itto_v50_chat.json');
  if (matchesExpectedPhrase(body?.candidate, meta.expectedPhrase)) {
    setGateCookie(res, req, ITTO_V50_COOKIE, { ittoV50: true, usuario: session.usuario });
    return sendJson(res, 200, {
      ok: true,
      unlocked: true,
      message: meta.unlockMessage || 'Registro desbloqueado.',
    });
  }

  return sendJson(res, 200, { ok: true, unlocked: false });
}

export async function handleDevAccess(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para continuar.' });
  }

  if (!isTestBypassAllowed(session, req)) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const action = String(body?.action || '').trim();

  if (action === 'unlock-target') {
    const target = String(body?.target || '').trim();
    if (!['archivo-11', 'bitacora-c', 'consola-acceso', 'all-gates', 'itto-v50'].includes(target)) {
      return sendJson(res, 400, { error: 'Objetivo de desbloqueo inválido.' });
    }
    if (target === 'itto-v50') {
      setGateCookie(res, req, ITTO_V50_COOKIE, { ittoV50: true, usuario: session.usuario });
      return sendJson(res, 200, { ok: true, action, target });
    }
    setGateCookie(res, req, UNLOCK_COOKIE, { archivo11: true, usuario: session.usuario });
    if (target === 'bitacora-c' || target === 'consola-acceso' || target === 'all-gates') {
      setGateCookie(res, req, BITACORA_C_COOKIE, { bitacorac: true, usuario: session.usuario });
    }
    if (target === 'consola-acceso' || target === 'all-gates') {
      setGateCookie(res, req, CONSOLA_COOKIE, { consola: true, usuario: session.usuario });
    }
    return sendJson(res, 200, { ok: true, action, target });
  }

  if (action === 'set-progress') {
    const meta = readServerData('consola_acceso_meta.json');
    const modules = Array.isArray(meta?.consoleConfig?.modules) ? meta.consoleConfig.modules : [];
    const orderedPhases = modules.flatMap((m) => (Array.isArray(m.phases) ? m.phases.map((p) => p.id) : []));
    const phaseId = String(body?.phaseId || '').trim();
    const moduleId = String(body?.moduleId || '').trim();
    const unlockOnly = body?.unlockOnly === true;

    let nextDone = null;
    if (phaseId) {
      const idx = orderedPhases.indexOf(phaseId);
      if (idx === -1) {
        return sendJson(res, 400, { error: 'Fase de progreso inválida.' });
      }
      nextDone = unlockOnly ? orderedPhases.slice(0, idx) : orderedPhases.slice(0, idx + 1);
    } else if (moduleId) {
      const modIdx = modules.findIndex((m) => m.id === moduleId);
      if (modIdx === -1) {
        return sendJson(res, 400, { error: 'Módulo de progreso inválido.' });
      }
      nextDone = modules
        .slice(0, modIdx + 1)
        .flatMap((m) => (Array.isArray(m.phases) ? m.phases.map((p) => p.id) : []));
    } else {
      return sendJson(res, 400, { error: 'Indica moduleId o phaseId.' });
    }

    writeConsolaProgress(res, req, session, nextDone);
    for (const roundCookie of [M1P4_COOKIE, M2P2_COOKIE, M2P3_COOKIE, M3P4_COOKIE]) {
      clearCookie(res, req, roundCookie);
    }

    return sendJson(res, 200, {
      ok: true,
      action,
      completedPhases: nextDone.length,
      ...(moduleId ? { moduleId } : {}),
      ...(phaseId ? { phaseId, unlockOnly } : {}),
    });
  }

  if (action === 'reset') {
    for (const name of [
      UNLOCK_COOKIE,
      BITACORA_C_COOKIE,
      CONSOLA_COOKIE,
      CONSOLA_PROGRESS_COOKIE,
      ITTO_V50_COOKIE,
      M1P4_COOKIE,
      M2P2_COOKIE,
      M2P3_COOKIE,
      M3P4_COOKIE,
    ]) {
      clearCookie(res, req, name);
    }
    return sendJson(res, 200, { ok: true, action });
  }

  return sendJson(res, 400, { error: 'Acción no reconocida.' });
}

const ROUTES = {
  'akasha-chat': handleAkashaChat,
  'boletin-code': handleBoletinCode,
  'archivo-11': handleArchivo11,
  'perfil-muestra': handlePerfilMuestra,
  'bitacora-c': handleBitacoraC,
  'consola-acceso': handleConsolaAcceso,
  'consola-fase': handleConsolaFase,
  'itto-v50': handleIttoV50,
  'dev-access': handleDevAccess,
};

export default async function handler(req, res) {
  const action = getRouteAction(req, '/api/logs');
  const fn = ROUTES[action];
  if (!fn) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }
  return fn(req, res);
}
