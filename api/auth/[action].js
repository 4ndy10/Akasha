import {
  SESSION_MAX_AGE_SECONDS,
  appendSetCookie,
  buildNotOpenPayload,
  checkLoginBackoff,
  clearLoginFailures,
  getClientKey,
  getRouteAction,
  getSession,
  isSystemOpenForRole,
  normalizeRole,
  readJsonBody,
  readServerData,
  recordLoginFailure,
  sendJson,
  serializeCookie,
  signToken,
} from '../../server/lib.js';
import {
  getPassword,
  hashPassword,
  registerPassword,
  verifyPassword,
} from '../../server/lib/passwordStore.js';

export async function handleCheck(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const usuario = String(body.usuario || '').trim();
  if (!usuario) {
    return sendJson(res, 400, { error: 'Ingresa tu usuario para continuar.' });
  }

  const { accounts } = readServerData('accounts.json');
  const account = accounts.find((a) => a.usuario === usuario);
  if (!account) {
    return sendJson(res, 404, {
      exists: false,
      error: 'No se encontró ese usuario en el padrón.',
    });
  }

  const rol = normalizeRole(account.rol);
  if (!isSystemOpenForRole(rol)) {
    return sendJson(res, 403, buildNotOpenPayload());
  }

  try {
    const record = await getPassword(account.usuario);
    return sendJson(res, 200, {
      exists: true,
      hasPassword: Boolean(record.hasPassword),
    });
  } catch {
    return sendJson(res, 503, {
      error: 'No se pudo consultar el estado de la cuenta. Intenta de nuevo.',
    });
  }
}

export async function handleLogin(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  let body;
  try {
    body = await readJsonBody(req);
  } catch {
    return sendJson(res, 400, { error: 'Solicitud inválida.' });
  }

  const usuario = String(body.usuario || '').trim();
  const clientKey = getClientKey(req, usuario);

  const waitSec = checkLoginBackoff(clientKey);
  if (waitSec > 0) {
    return sendJson(res, 429, {
      error: `Demasiados intentos. Espera ${waitSec} s antes de reintentar.`,
      retryAfterSeconds: waitSec,
    });
  }

  const { accounts } = readServerData('accounts.json');
  const account = usuario ? accounts.find((a) => a.usuario === usuario) : null;

  if (!account) {
    const delay = recordLoginFailure(clientKey);
    return sendJson(res, 401, {
      error:
        delay > 0
          ? `Acceso no válido. Espera ${delay} s antes de reintentar.`
          : 'Acceso no válido.',
      retryAfterSeconds: delay,
    });
  }

  const rol = normalizeRole(account.rol);
  if (!isSystemOpenForRole(rol)) {
    clearLoginFailures(clientKey);
    return sendJson(res, 403, buildNotOpenPayload());
  }

  let record;
  try {
    record = await getPassword(account.usuario);
  } catch {
    return sendJson(res, 503, {
      error: 'No se pudo verificar el estado de tu cuenta. Intenta de nuevo.',
    });
  }

  const password = typeof body.password === 'string' ? body.password : '';
  let registered = false;

  if (!record.hasPassword) {
    const confirmPassword = typeof body.confirmPassword === 'string' ? body.confirmPassword : '';
    if (!password) {
      return sendJson(res, 400, {
        error: 'Crea una contraseña para completar tu primer ingreso.',
      });
    }
    if (password !== password.trim()) {
      return sendJson(res, 400, {
        error: 'La contraseña no puede empezar ni terminar con espacios.',
      });
    }
    if (password.length < 6) {
      return sendJson(res, 400, {
        error: 'La contraseña debe tener al menos 6 caracteres.',
      });
    }
    if (password.length > 128) {
      return sendJson(res, 400, {
        error: 'La contraseña no puede superar los 128 caracteres.',
      });
    }
    if (password !== confirmPassword) {
      return sendJson(res, 400, {
        error: 'Las contraseñas no coinciden.',
      });
    }

    try {
      const hash = await hashPassword(password);
      await registerPassword(account.usuario, hash);
      registered = true;
    } catch (err) {
      if (err?.code === 'ALREADY_REGISTERED') {
        return sendJson(res, 409, {
          error: 'Esta cuenta ya tiene una contraseña registrada. Ingresa con tu clave.',
          code: 'ALREADY_REGISTERED',
        });
      }
      return sendJson(res, 503, {
        error: 'No se pudo registrar tu contraseña. Intenta de nuevo.',
      });
    }
  } else {
    if (!password) {
      return sendJson(res, 400, {
        error: 'Ingresa tu contraseña para continuar.',
      });
    }

    const valid = await verifyPassword(password, record.hash);
    if (!valid) {
      const delay = recordLoginFailure(clientKey);
      return sendJson(res, 401, {
        error:
          delay > 0
            ? `Contraseña incorrecta. Espera ${delay} s antes de reintentar.`
            : 'Contraseña incorrecta.',
        retryAfterSeconds: delay,
      });
    }
  }

  clearLoginFailures(clientKey);
  const user = {
    usuario: account.usuario,
    faccion: account.faccion,
    nombreVisible: account.nombreVisible,
    avatar: account.avatar || null,
    rol,
  };

  const token = signToken(user, SESSION_MAX_AGE_SECONDS);
  appendSetCookie(
    res,
    serializeCookie('akasha_session', token, { maxAge: SESSION_MAX_AGE_SECONDS, req }),
  );

  return sendJson(res, 200, { user, registered });
}

export async function handleLogout(req, res) {
  if (req.method !== 'POST') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  appendSetCookie(res, serializeCookie('akasha_session', '', { maxAge: 0, req }));
  return sendJson(res, 200, { ok: true });
}

export async function handleSession(req, res) {
  if (req.method !== 'GET') {
    return sendJson(res, 405, { error: 'Método no permitido.' });
  }

  const session = getSession(req);
  if (!session) {
    return sendJson(res, 401, { error: 'Sesión no iniciada.' });
  }

  return sendJson(res, 200, {
    user: {
      usuario: session.usuario,
      faccion: session.faccion,
      nombreVisible: session.nombreVisible,
      avatar: session.avatar || null,
      rol: session.rol,
    },
  });
}

const ROUTES = {
  check: handleCheck,
  login: handleLogin,
  logout: handleLogout,
  session: handleSession,
};

export default async function handler(req, res) {
  const action = getRouteAction(req, '/api/auth');
  const fn = ROUTES[action];
  if (!fn) {
    return sendJson(res, 404, { error: 'Ruta de API no encontrada.' });
  }
  return fn(req, res);
}
