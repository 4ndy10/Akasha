import crypto from 'node:crypto';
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

  return sendJson(res, 200, {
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
  });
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

const ROUTES = {
  'akasha-chat': handleAkashaChat,
  'boletin-code': handleBoletinCode,
  'archivo-11': handleArchivo11,
};

export default async function handler(req, res) {
  const action = getRouteAction(req, '/api/logs');
  const fn = ROUTES[action];
  if (!fn) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }
  return fn(req, res);
}
