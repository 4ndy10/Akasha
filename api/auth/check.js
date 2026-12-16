import {
  buildNotOpenPayload,
  isSystemOpenForRole,
  normalizeRole,
  readJsonBody,
  readServerData,
  sendJson,
} from '../../server/lib.js';
import { getPassword } from '../../server/lib/passwordStore.js';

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
  if (!usuario) {
    return sendJson(res, 400, { error: 'Ingresa tu usuario para continuar.' });
  }

  const { accounts } = readServerData('accounts.json');
  const account = accounts.find((a) => a.usuario === usuario);
  if (!account) {
    return sendJson(res, 404, {
      exists: false,
      error: 'No se encontró ese usuario en el padrón.',
    });
  }

  const rol = normalizeRole(account.rol);
  if (!isSystemOpenForRole(rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  try {
    const record = await getPassword(account.usuario);
    return sendJson(res, 200, {
      exists: true,
      hasPassword: Boolean(record.hasPassword),
    });
  } catch {
    return sendJson(res, 503, {
      error: 'No se pudo consultar el estado de la cuenta. Intenta de nuevo.',
    });
  }
}
