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

const ROUTES = {
  state: handleCaseState,
  'staff-inspect': handleStaffInspect,
};

export default async function handler(req, res) {
  const action = getRouteAction(req, '/api/case');
  const fn = ROUTES[action];
  if (!fn) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }
  return fn(req, res);
}
