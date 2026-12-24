import { buildCaseState } from '../../server/case-state.js';
import {
  buildNotOpenPayload,
  getRouteAction,
  getSession,
  isStaff,
  isSystemOpenForRole,
  readServerData,
  sendJson,
} from '../../server/lib.js';
import { isGasConfigured } from '../../server/lib/passwordStore.js';
import { isHiddenTicket, listTickets } from '../../server/lib/ticketStore.js';

function normalizeSuspectKey(value) {
  return String(value || '')
    .trim()
    .replace(/\s+/g, ' ')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

export async function handleCaseState(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar el cuaderno.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  return sendJson(res, 200, buildCaseState(session));
}

// Read-only inspection endpoint exclusively for authenticated staff accounts.
// Never mutates session cookies.
export async function handleStaffInspect(req, res) {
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

  const { subphases } = readServerData('subphases.json');
  const now = Date.now();

  return sendJson(res, 200, {
    rol: 'staff',
    subphases: subphases.map((sp) => ({
      id: sp.id,
      titulo: sp.titulo,
      releaseAt: sp.releaseAt || null,
      isFutureByCalendar: Boolean(sp.releaseAt && Date.parse(sp.releaseAt) > now),
      boletin: sp.boletin || [],
      evidencias: sp.evidencias || [],
      sospechosos: sp.sospechosos || [],
    })),
  });
}

export async function handleCaseSospechosos(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar los sospechosos.' });
  }

  if (!isSystemOpenForRole(session.rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  try {
    const { accounts = [] } = readServerData('accounts.json');
    const lookup = new Map();
    for (const acc of accounts) {
      if (acc.excludeFromTickets === true) continue;
      for (const candidate of [acc.nombre, acc.nombreVisible, acc.usuario]) {
        const key = normalizeSuspectKey(candidate);
        if (key) lookup.set(key, acc);
      }
    }

    const tickets = await listTickets();
    const grouped = new Map();

    for (const row of tickets) {
      if (isHiddenTicket(row)) continue;
      const suspectKey = normalizeSuspectKey(row?.sospechoso);
      const motivo = String(row?.motivo || '').trim();
      if (!suspectKey || !motivo) continue;

      const acc = lookup.get(suspectKey);
      if (!acc || acc.excludeFromTickets === true) continue;

      const nombre = acc.nombreVisible || acc.nombre;
      let entry = grouped.get(nombre);
      if (!entry) {
        entry = {
          nombre,
          avatar: acc.avatar || null,
          motivos: [],
        };
        grouped.set(nombre, entry);
      }
      entry.motivos.push(motivo);
    }

    const suspects = [...grouped.values()]
      .sort((a, b) => a.nombre.localeCompare(b.nombre, 'es', { sensitivity: 'base' }))
      .map((entry) => ({
        nombre: entry.nombre,
        avatar: entry.avatar,
        motivos: entry.motivos.sort((a, b) => a.localeCompare(b, 'es', { sensitivity: 'base' })),
      }));

    return sendJson(res, 200, { suspects });
  } catch {
    const status = isGasConfigured() ? 502 : 500;
    return sendJson(res, status, {
      error: 'No se pudo consultar el registro de sospechosos. Intenta de nuevo.',
    });
  }
}

const ROUTES = {
  state: handleCaseState,
  'staff-inspect': handleStaffInspect,
  sospechosos: handleCaseSospechosos,
};

export default async function handler(req, res) {
  const action = getRouteAction(req, '/api/case');
  const fn = ROUTES[action];
  if (!fn) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }
  return fn(req, res);
}
