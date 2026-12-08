import {
  appendSetCookie,
  checkLoginBackoff,
  clearLoginFailures,
  getClientKey,
  normalizeRole,
  parseCookies,
  readJsonBody,
  readServerData,
  recordLoginFailure,
  sendJson,
  serializeCookie,
  signToken,
  verifyScryptPassword,
  verifyToken,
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
  const password = String(body.password || '');
  const clientKey = getClientKey(req, usuario);

  const waitSec = checkLoginBackoff(clientKey);
  if (waitSec > 0) {
    return sendJson(res, 429, {
      error: `Demasiados intentos. Espera ${waitSec} s antes de reintentar.`,
      retryAfterSeconds: waitSec,
    });
  }

  const { accounts } = readServerData('accounts.json');
  const account = accounts.find((a) => a.usuario === usuario);

  if (!account || !verifyScryptPassword(password, account.hash)) {
    const delay = recordLoginFailure(clientKey);
    return sendJson(res, 401, {
      error:
        delay > 0
          ? `Credenciales no válidas. Espera ${delay} s antes de reintentar.`
          : 'Credenciales no válidas. Verifica usuario y código de 3 dígitos.',
      retryAfterSeconds: delay,
    });
  }

  clearLoginFailures(clientKey);
  const user = {
    usuario: account.usuario,
    faccion: account.faccion,
    nombreVisible: account.nombreVisible,
    avatar: account.avatar || null,
    rol: normalizeRole(account.rol),
  };

  const token = signToken(user, 60 * 60 * 8);
  appendSetCookie(res, serializeCookie('akasha_session', token, { maxAge: 60 * 60 * 8, req }));

  // Discard any unlocked-subphase cookie belonging to a different account on this browser
  const cookies = parseCookies(req);
  if (cookies.akasha_progress) {
    const progress = verifyToken(cookies.akasha_progress);
    if (!progress || progress.usuario !== account.usuario) {
      appendSetCookie(res, serializeCookie('akasha_progress', '', { maxAge: 0, req }));
    }
  }

  return sendJson(res, 200, { user });
}
