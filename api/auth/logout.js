import { appendSetCookie, sendJson, serializeCookie } from '../../server/lib.js';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  appendSetCookie(res, serializeCookie('akasha_session', '', { maxAge: 0, req }));
  return sendJson(res, 200, { ok: true });
}
