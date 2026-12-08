import { renderAcceso } from './views/acceso/acceso.js';
import { renderCuaderno } from './views/cuaderno/cuaderno.js';

const appRoot = document.getElementById('app');

async function apiJson(url, options = {}) {
  try {
    const res = await fetch(url, {
      credentials: 'same-origin',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
      },
      ...options,
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, status: res.status, ...data };
  } catch {
    return { ok: false, status: 0, error: 'Sin conexión con la terminal. Revisa tu red e intenta de nuevo.' };
  }
}

async function openNotebook(user) {
  const stateRes = await apiJson('/api/case/state', { method: 'GET' });
  if (!stateRes.ok) {
    mountLogin();
    return;
  }

  renderCuaderno(appRoot, {
    user,
    initialCaseState: stateRes,
    api: {
      unlockSubphase: (key) =>
        apiJson('/api/case/unlock', {
          method: 'POST',
          body: JSON.stringify({ key }),
        }),
      submitClose: (payload) =>
        apiJson('/api/case/close', {
          method: 'POST',
          body: JSON.stringify(payload),
        }),
      async logout() {
        await apiJson('/api/auth/logout', { method: 'POST' });
        mountLogin();
      },
    },
  });
}

function mountLogin() {
  renderAcceso(appRoot, {
    async onLogin(credentials) {
      const res = await apiJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (res.ok && res.user) {
        await openNotebook(res.user);
      }
      return res;
    },
  });
}

async function bootstrap() {
  const session = await apiJson('/api/auth/session', { method: 'GET' });
  if (session.ok && session.user) {
    await openNotebook(session.user);
  } else {
    mountLogin();
  }
}

bootstrap();
