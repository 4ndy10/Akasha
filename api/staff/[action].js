import {
  getRouteAction,
  getSession,
  isStaff,
  normalizeRole,
  readJsonBody,
  readServerData,
  sendJson,
} from '../../server/lib.js';
import { listClaimed, resetPassword } from '../../server/lib/passwordStore.js';
import { isHiddenTicket, listTickets } from '../../server/lib/ticketStore.js';

export async function handleAccountsStatus(req, res) {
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

export async function handleResetPassword(req, res) {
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

export async function handleStaffTickets(req, res) {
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
    const byUsuario = new Map(accounts.map((acc) => [acc.usuario, acc]));
    const tickets = (await listTickets()).filter((t) => !isHiddenTicket(t));

    const enriched = tickets.map((t) => {
      const sender = byUsuario.get(t.usuario);
      const suspect = byUsuario.get(t.sospechoso);
      return {
        id: t.id,
        fecha: t.fecha,
        usuario: t.usuario,
        remitenteNombre: sender?.nombreVisible || t.usuario,
        faccion: t.faccion || sender?.faccion || '',
        sospechoso: t.sospechoso,
        sospechosoNombre: suspect?.nombreVisible || t.sospechoso,
        sospechosoFaccion: suspect?.faccion || '',
        sospechosoAvatar: suspect?.avatar || null,
        motivo: t.motivo,
      };
    });

    return sendJson(res, 200, {
      total: enriched.length,
      tickets: enriched,
    });
  } catch {
    return sendJson(res, 503, {
      error: 'No se pudo consultar la bandeja de tickets. Intenta de nuevo.',
    });
  }
}

const ROUTES = {
  'accounts-status': handleAccountsStatus,
  'reset-password': handleResetPassword,
  tickets: handleStaffTickets,
};

export default async function handler(req, res) {
  const action = getRouteAction(req, '/api/staff');
  const fn = ROUTES[action];
  if (!fn) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }
  return fn(req, res);
}
