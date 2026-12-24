import {
  buildNotOpenPayload,
  getSession,
  isSystemOpenForRole,
  readJsonBody,
  readServerData,
  sendJson,
} from '../../server/lib.js';
import { getMyTickets, isHiddenTicket, submitTicket } from '../../server/lib/ticketStore.js';

const MIN_MOTIVO_LEN = 10;
const MAX_MOTIVO_LEN = 600;

function enrichForParticipant(ticket, byUsuario) {
  const suspect = byUsuario.get(ticket.sospechoso);
  return {
    id: ticket.id,
    fecha: ticket.fecha,
    sospechosoNombre: suspect?.nombreVisible || 'Desconocido',
    sospechosoFaccion: suspect?.faccion || '',
    sospechosoAvatar: suspect?.avatar || null,
    motivo: ticket.motivo,
  };
}

function buildCandidates(accounts, currentUsuario) {
  return accounts
    .filter((acc) => acc.usuario !== currentUsuario && acc.excludeFromTickets !== true)
    .sort((a, b) => a.nombreVisible.localeCompare(b.nombreVisible, 'es'))
    .map((acc) => ({
      id: acc.nombreVisible,
      nombreVisible: acc.nombreVisible,
      faccion: acc.faccion,
      avatar: acc.avatar || null,
    }));
}

export default async function handler(req, res) {
  if (req.method !== 'GET' && req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Sesión no iniciada.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  const { accounts } = readServerData('accounts.json');
  const byUsuario = new Map(accounts.map((acc) => [acc.usuario, acc]));

  if (req.method === 'GET') {
    try {
      const tickets = (await getMyTickets(session.usuario)).filter((t) => !isHiddenTicket(t));
      return sendJson(res, 200, {
        tickets: tickets.map((t) => enrichForParticipant(t, byUsuario)),
        candidates: buildCandidates(accounts, session.usuario),
      });
    } catch {
      return sendJson(res, 503, {
        error: 'No se pudieron consultar tus tickets. Intenta de nuevo.',
      });
    }
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const sospechosoInput = String(body.sospechoso || '').trim();
  if (!sospechosoInput) {
    return sendJson(res, 400, { error: 'Selecciona un sospechoso antes de enviar el ticket.' });
  }

  const suspect = accounts.find(
    (acc) => acc.usuario === sospechosoInput || acc.nombreVisible === sospechosoInput,
  );
  if (!suspect) {
    return sendJson(res, 400, { error: 'El sospechoso seleccionado no existe en el padrón.' });
  }

  if (suspect.usuario === session.usuario) {
    return sendJson(res, 400, { error: 'No puedes reportarte a ti mismo como sospechoso.' });
  }

  if (suspect.excludeFromTickets === true) {
    return sendJson(res, 400, { error: 'Esta cuenta no puede ser reportada como sospechosa.' });
  }

  const motivo = String(body.motivo || '').trim();
  if (motivo.length < MIN_MOTIVO_LEN) {
    return sendJson(res, 400, {
      error: `Describe los indicios con al menos ${MIN_MOTIVO_LEN} caracteres.`,
    });
  }
  if (motivo.length > MAX_MOTIVO_LEN) {
    return sendJson(res, 400, {
      error: `El motivo no puede superar los ${MAX_MOTIVO_LEN} caracteres.`,
    });
  }

  try {
    const created = await submitTicket({
      usuario: session.usuario,
      faccion: session.faccion,
      sospechoso: suspect.usuario,
      motivo,
      singlePerUser: false,
    });
    return sendJson(res, 201, {
      ticket: enrichForParticipant(created, byUsuario),
    });
  } catch {
    return sendJson(res, 503, {
      error: 'No se pudo registrar tu ticket. Intenta de nuevo.',
    });
  }
}
