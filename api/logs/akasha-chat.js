import {
  buildNotOpenPayload,
  getSession,
  isSystemOpenForRole,
  readServerData,
  sendJson,
} from '../../server/lib.js';

export default async function handler(req, res) {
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
