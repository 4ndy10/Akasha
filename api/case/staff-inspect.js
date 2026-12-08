import { getSession, isStaff, readServerData, sendJson } from '../../server/lib.js';

// Read-only inspection endpoint exclusively for authenticated staff accounts.
// Never mutates progress or session cookies.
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

  const { subphases } = readServerData('subphases.json');
  const now = Date.now();

  return sendJson(res, 200, {
    rol: 'staff',
    subphases: subphases.map((sp) => ({
      id: sp.id,
      titulo: sp.titulo,
      releaseAt: sp.releaseAt || null,
      isFutureByCalendar: Boolean(sp.releaseAt && Date.parse(sp.releaseAt) > now),
      hasUnlockKey: Boolean(sp.unlockKey),
      hint: sp.hint || null,
      boletin: sp.boletin || [],
      evidencias: sp.evidencias || [],
      sospechosos: sp.sospechosos || [],
    })),
  });
}
