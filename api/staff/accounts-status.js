import {
  getSession,
  isStaff,
  normalizeRole,
  readServerData,
  sendJson,
} from '../../server/lib.js';
import { listClaimed } from '../../server/lib/passwordStore.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Sesión no iniciada.' });
  }

  if (!isStaff(session)) {
    return sendJson(res, 403, { error: 'Acceso restringido.' });
  }

  try {
    const { accounts } = readServerData('accounts.json');
    const claimed = await listClaimed();
    const claimedSet = new Set(claimed);

    const list = accounts.map((acc) => ({
      usuario: acc.usuario,
      nombreVisible: acc.nombreVisible,
      faccion: acc.faccion,
      rol: normalizeRole(acc.rol),
      hasPassword: claimedSet.has(acc.usuario),
      ...(acc.excludeFromTickets === true ? { excludeFromTickets: true } : {}),
    }));

    const claimedCount = list.filter((a) => a.hasPassword).length;

    return sendJson(res, 200, {
      total: list.length,
      claimedCount,
      accounts: list,
    });
  } catch {
    return sendJson(res, 503, {
      error: 'No se pudo consultar el estado de las contraseñas. Intenta de nuevo.',
    });
  }
}
