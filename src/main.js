import { renderAcceso } from './views/acceso/acceso.js';
import { renderCuaderno } from './views/cuaderno/cuaderno.js';

const appRoot = document.getElementById('app');

async function apiJson(url, options = {}) {
  try {
    const headers = { ...(options.headers || {}) };
    if (options.body && !headers['Content-Type']) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, {
      credentials: 'same-origin',
      cache: 'no-store',
      ...options,
      headers,
    });
    const text = await res.text();
    let data = {};
    if (text) {
      try {
        data = JSON.parse(text);
      } catch {
        return {
          ok: false,
          status: res.status,
          error: 'La terminal no devolvió una respuesta válida. Abre la app desde el servidor local (npm run dev).',
        };
      }
    }
    return { ok: res.ok, status: res.status, ...data };
  } catch {
    return { ok: false, status: 0, error: 'Sin conexión con la terminal. Revisa tu red e intenta de nuevo.' };
  }
}

async function openNotebook(user) {
  const stateRes = await apiJson('/api/case/state', { method: 'GET' });
  if (!stateRes.ok) {
    return {
      ok: false,
      status: stateRes.status,
      error:
        stateRes.error ||
        'No se pudo cargar el cuaderno tras iniciar sesión. Verifica que el navegador acepte cookies locales.',
    };
  }

  renderCuaderno(appRoot, {
    user,
    initialCaseState: stateRes,
    api: {
      async logout() {
        await apiJson('/api/auth/logout', { method: 'POST' });
        mountLogin();
      },
      async getAccountsStatus() {
        return apiJson('/api/staff/accounts-status', { method: 'GET' });
      },
      async resetUserPassword(usuario) {
        return apiJson('/api/staff/reset-password', {
          method: 'POST',
          body: JSON.stringify({ usuario }),
        });
      },
      async getMyTickets() {
        return apiJson('/api/tickets', { method: 'GET' });
      },
      async submitTicket({ sospechoso, motivo }) {
        return apiJson('/api/tickets', {
          method: 'POST',
          body: JSON.stringify({ sospechoso, motivo }),
        });
      },
      async getStaffTickets() {
        return apiJson('/api/staff/tickets', { method: 'GET' });
      },
      async getPublicSuspects() {
        return apiJson('/api/case/sospechosos', { method: 'GET' });
      },
      async getBoletinCode() {
        return apiJson('/api/logs/boletin-code', { method: 'GET' });
      },
      async getPerfilMuestra() {
        return apiJson('/api/logs/perfil-muestra', { method: 'GET' });
      },
      async checkPerfilRegistro(candidate) {
        return apiJson('/api/logs/itto-v50', {
          method: 'POST',
          body: JSON.stringify({ candidate }),
        });
      },
    },
  });

  return { ok: true };
}

function mountLogin(initialError = '', initialErrorStatus = 0) {
  renderAcceso(appRoot, {
    initialError,
    initialErrorStatus,
    async onCheckUser(usuario) {
      return apiJson('/api/auth/check', {
        method: 'POST',
        body: JSON.stringify({ usuario }),
      });
    },
    async onLogin(credentials) {
      const res = await apiJson('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify(credentials),
      });
      if (!res.ok || !res.user) {
        return res;
      }
      const opened = await openNotebook(res.user);
      return opened.ok ? res : opened;
    },
  });
}

async function bootstrap() {
  const session = await apiJson('/api/auth/session', { method: 'GET' });
  if (session.ok && session.user) {
    const opened = await openNotebook(session.user);
    if (!opened.ok) {
      mountLogin(opened.error, opened.status);
    }
  } else {
    mountLogin();
  }
}

bootstrap();
