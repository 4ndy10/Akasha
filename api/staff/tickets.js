import {
  getSession,
  isStaff,
  readServerData,
  sendJson,
} from '../../server/lib.js';
import { listTickets } from '../../server/lib/ticketStore.js';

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
    const byUsuario = new Map(accounts.map((acc) => [acc.usuario, acc]));
    const tickets = await listTickets();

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
