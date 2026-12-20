import crypto from 'node:crypto';
import {
  SESSION_MAX_AGE_SECONDS,
  appendSetCookie,
  buildNotOpenPayload,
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

function buildChatPayload() {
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
    messages: (chat.messages || []).map((msg) => ({
      id: msg.id,
      sender: msg.sender,
      side: msg.sender === 'Wriothesley' ? 'right' : 'left',
      color: chat.senderColors?.[msg.sender] || '#e9edef',
      avatar: avatarByName.get(msg.sender) || null,
      time: msg.time,
      parts: msg.parts || [],
    })),
  };
}

export default async function handler(req, res) {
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
    return sendJson(res, 200, { locked: false, chat: buildChatPayload() });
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
    chat: buildChatPayload(),
  });
}
