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
