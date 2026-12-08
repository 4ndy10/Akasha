import { buildCaseState, getUnlockedIds } from '../../server/case-state.js';
import {
  appendSetCookie,
  getSession,
  isStaff,
  normalizeKey,
  readJsonBody,
  readServerData,
  safeTextEqual,
  sendJson,
  serializeCookie,
  signToken,
} from '../../server/lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Inicia sesión para desbloquear subfases.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const { subphases } = readServerData('subphases.json');
  const unlockedSet = getUnlockedIds(req, session, subphases);
  const next = subphases.find((sp) => !unlockedSet.has(sp.id));

  if (!next) {
    return sendJson(res, 200, {
      unlocked: false,
      message: 'Todas las subfases ya están abiertas.',
      state: buildCaseState(req, session, unlockedSet),
    });
  }

  if (!isStaff(session) && next.releaseAt && Date.parse(next.releaseAt) > Date.now()) {
    return sendJson(res, 403, {
      error: 'Esta subfase aún no está habilitada por calendario.',
      releaseAt: next.releaseAt,
    });
  }

  const submitted = normalizeKey(body.key);
  const expected = normalizeKey(next.unlockKey);

  if (!submitted || !safeTextEqual(submitted, expected)) {
    return sendJson(res, 400, {
      error: 'La clave ingresada no abre la siguiente subfase. Revisa las pistas disponibles.',
    });
  }

  unlockedSet.add(next.id);
  const progressToken = signToken(
    { usuario: session.usuario, unlocked: [...unlockedSet] },
    60 * 60 * 24 * 30,
  );
  appendSetCookie(
    res,
    serializeCookie('akasha_progress', progressToken, { maxAge: 60 * 60 * 24 * 30, req }),
  );

  return sendJson(res, 200, {
    unlocked: true,
    unlockedId: next.id,
    state: buildCaseState(req, session, unlockedSet),
  });
}
