import { getSession, sendJson } from '../../server/lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Sesión no iniciada.' });
  }

  return sendJson(res, 200, {
    user: {
      usuario: session.usuario,
      faccion: session.faccion,
      nombreVisible: session.nombreVisible,
      avatar: session.avatar || null,
      rol: session.rol,
    },
  });
}
