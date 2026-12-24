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

const UNLOCK_COOKIE = 'akasha_archivo11';
const BITACORA_C_COOKIE = 'akasha_bitacorac';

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
  };

  if (privateUnlocked) {
    payload.privateThreadPreview = buildPrivateThreadPreview(accounts);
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
    if (!isArchivo11Unlocked(req, session)) {
      return sendJson(res, 200, { locked: true });
    }
    return sendJson(res, 200, { locked: false, chat: buildArchivo11Payload() });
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

  if (!isArchivo11Unlocked(req, session)) {
    return sendJson(res, 403, { error: 'Acceso no disponible.' });
  }

  const meta = readServerData('bitacora_c_meta.json');

  if (req.method === 'GET') {
    if (!isBitacoraCUnlocked(req, session)) {
      return sendJson(res, 200, { locked: true });
    }
    return sendJson(res, 200, { locked: false, config: meta.gameConfig });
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

const ROUTES = {
  'akasha-chat': handleAkashaChat,
  'boletin-code': handleBoletinCode,
  'archivo-11': handleArchivo11,
  'perfil-muestra': handlePerfilMuestra,
  'bitacora-c': handleBitacoraC,
};

export default async function handler(req, res) {
  const action = getRouteAction(req, '/api/logs');
  const fn = ROUTES[action];
  if (!fn) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }
  return fn(req, res);
}
