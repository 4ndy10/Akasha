import {
  getSession,
  isStaff,
  readJsonBody,
  readServerData,
  sendJson,
} from '../../server/lib.js';
import { resetPassword } from '../../server/lib/passwordStore.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Sesión no iniciada.' });
  }

  if (!isStaff(session)) {
    return sendJson(res, 403, { error: 'Acceso restringido.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const usuario = String(body.usuario || '').trim();
  if (!usuario) {
    return sendJson(res, 400, { error: 'Indica el usuario a restablecer.' });
  }

  const { accounts } = readServerData('accounts.json');
  const account = accounts.find((a) => a.usuario === usuario);
  if (!account) {
    return sendJson(res, 404, { error: 'No se encontró ese usuario en el padrón.' });
  }

  try {
    await resetPassword(account.usuario);
    return sendJson(res, 200, { ok: true, usuario: account.usuario });
  } catch {
    return sendJson(res, 503, {
      error: 'No se pudo restablecer la contraseña. Intenta de nuevo.',
    });
  }
}
