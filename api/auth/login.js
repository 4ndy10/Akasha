import {
  appendSetCookie,
  buildNotOpenPayload,
  checkLoginBackoff,
  clearLoginFailures,
  getClientKey,
  isSystemOpenForRole,
  normalizeRole,
  readJsonBody,
  readServerData,
  recordLoginFailure,
  sendJson,
  serializeCookie,
  signToken,
} from '../../server/lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const usuario = String(body.usuario || '').trim();
  const clientKey = getClientKey(req, usuario);

  const waitSec = checkLoginBackoff(clientKey);
  if (waitSec > 0) {
    return sendJson(res, 429, {
      error: `Demasiados intentos. Espera ${waitSec} s antes de reintentar.`,
      retryAfterSeconds: waitSec,
    });
  }

  const { accounts } = readServerData('accounts.json');
  const account = usuario ? accounts.find((a) => a.usuario === usuario) : null;

  if (!account) {
    const delay = recordLoginFailure(clientKey);
    return sendJson(res, 401, {
      error:
        delay > 0
          ? `Acceso no válido. Espera ${delay} s antes de reintentar.`
          : 'Acceso no válido.',
      retryAfterSeconds: delay,
    });
  }

  const rol = normalizeRole(account.rol);
  if (!isSystemOpenForRole(rol)) {
    clearLoginFailures(clientKey);
    return sendJson(res, 403, buildNotOpenPayload());
  }

  clearLoginFailures(clientKey);
  const user = {
    usuario: account.usuario,
    faccion: account.faccion,
    nombreVisible: account.nombreVisible,
    avatar: account.avatar || null,
    rol,
  };

  const token = signToken(user, 60 * 60 * 8);
  appendSetCookie(res, serializeCookie('akasha_session', token, { maxAge: 60 * 60 * 8, req }));

  return sendJson(res, 200, { user });
}
