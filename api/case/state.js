import { buildCaseState } from '../../server/case-state.js';
import { getSession, sendJson } from '../../server/lib.js';

export default async function handler(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para consultar el cuaderno.' });
  }

  return sendJson(res, 200, buildCaseState(req, session));
}
