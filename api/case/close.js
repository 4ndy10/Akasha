import crypto from 'node:crypto';
import { getClosureCooldownSeconds, getUnlockedIds } from '../../server/case-state.js';
import {
  appendSetCookie,
  createTicketCode,
  getSession,
  readJsonBody,
  readServerData,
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
    return sendJson(res, 401, { error: 'Inicia sesión para emitir el ticket de cierre.' });
  }

  const { subphases } = readServerData('subphases.json');
  const unlockedSet = getUnlockedIds(req, session, subphases);
  if (unlockedSet.size < subphases.length) {
    return sendJson(res, 403, {
      error: 'Debes desbloquear todas las subfases antes de enviar el cierre.',
    });
  }

  const remaining = getClosureCooldownSeconds(req, session.usuario);
  if (remaining > 0) {
    return sendJson(res, 429, {
      error: `Espera ${remaining} s antes de intentar otro cierre.`,
      retryAfterSeconds: remaining,
    });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const suspectId = String(body.suspectId || '').trim();
  const nodeIds = Array.isArray(body.nodeIds)
    ? [...new Set(body.nodeIds.map((x) => String(x).trim()).filter(Boolean))].sort()
    : [];
  const justification = String(body.justification || '').trim().slice(0, 400);

  if (!suspectId || nodeIds.length === 0) {
    return sendJson(res, 400, {
      error: 'Selecciona un sospechoso y las evidencias u objetos asociados antes de enviar.',
    });
  }

  const closure = readServerData('closure.json');
  const cooldownSeconds = Number(closure.cooldownSeconds || 45);
  const expectedNodes = [...new Set(closure.requiredNodeIds || [])].sort();

  const matches =
    suspectId === closure.requiredSuspectId &&
    nodeIds.length === expectedNodes.length &&
    nodeIds.every((id, idx) => id === expectedNodes[idx]);

  if (!matches) {
    const cdToken = signToken(
      { usuario: session.usuario, until: Date.now() + cooldownSeconds * 1000 },
      cooldownSeconds + 5,
    );
    appendSetCookie(
      res,
      serializeCookie('akasha_close_cd', cdToken, { maxAge: cooldownSeconds, req }),
    );
    return sendJson(res, 400, {
      error: `Las asociaciones no coinciden con los registros del taller. Revisa el cuaderno e intenta de nuevo en ${cooldownSeconds} s.`,
      retryAfterSeconds: cooldownSeconds,
    });
  }

  const allSuspects = subphases.flatMap((sp) => sp.sospechosos || []);
  const allEvidences = subphases.flatMap((sp) => sp.evidencias || []);
  const suspectLabel = allSuspects.find((s) => s.id === suspectId)?.nombre || suspectId;
  const nodeLabels = nodeIds.map(
    (id) => allEvidences.find((e) => e.id === id)?.titulo || id,
  );

  const issuedAtUtc = new Date().toISOString();
  const verdictDigest = crypto
    .createHash('sha256')
    .update(`${suspectId}|${nodeIds.join(',')}`)
    .digest('hex')
    .slice(0, 12);
  const code = createTicketCode({
    usuario: session.usuario,
    faccion: session.faccion,
    issuedAtUtc,
    verdictDigest,
  });

  appendSetCookie(res, serializeCookie('akasha_close_cd', '', { maxAge: 0, req }));

  return sendJson(res, 200, {
    ticket: {
      code,
      usuario: session.usuario,
      faccion: session.faccion,
      nombreVisible: session.nombreVisible,
      issuedAtUtc,
      suspectLabel,
      nodeLabels,
      justification,
    },
  });
}
