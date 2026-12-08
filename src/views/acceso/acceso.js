export function renderAcceso(root, { onLogin, initialError = '' }) {
  root.innerHTML = `
    <main id="main-content" class="desk-shell is-login">
      <section class="login-sheet" aria-labelledby="login-title">
        <header class="login-header">
          <div class="seal-frame" aria-hidden="true">
            <img
              src="/assets/retratos/frame-profile-picture.webp"
              alt=""
              width="96"
              height="96"
              class="seal-img"
            />
            <span class="seal-monogram">AK</span>
          </div>
          <h1 id="login-title">Terminal Akasha</h1>
          <p class="muted">Acceso restringido al cuaderno de seguimiento del taller.</p>
        </header>

        <form class="login-form" novalidate>
          <div class="field">
            <label for="akasha-user">Usuario asignado</label>
            <input
              id="akasha-user"
              name="usuario"
              type="text"
              autocomplete="username"
              spellcheck="false"
              required
              placeholder="Ej. FirefliesGaming2032…"
            />
          </div>

          <div class="field">
            <label for="akasha-pass">Contraseña del padrón</label>
            <input
              id="akasha-pass"
              name="password"
              type="password"
              autocomplete="current-password"
              spellcheck="false"
              required
              placeholder="Usuario_000…"
            />
          </div>

          <p class="inline-note is-error" data-role="login-error" aria-live="polite"></p>

          <button type="submit" class="btn-primary btn-full" data-role="login-submit">
            Entrar a la terminal
          </button>
        </form>
      </section>
    </main>
  `;

  const form = root.querySelector('.login-form');
  const userInput = root.querySelector('#akasha-user');
  const passInput = root.querySelector('#akasha-pass');
  const errorEl = root.querySelector('[data-role="login-error"]');
  const submitBtn = root.querySelector('[data-role="login-submit"]');

  if (initialError) {
    errorEl.textContent = initialError;
  }

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const usuario = userInput.value.trim();
    const password = passInput.value;

    if (!usuario || !password) {
      errorEl.textContent = 'Completa usuario y contraseña antes de continuar.';
      (!usuario ? userInput : passInput).focus();
      return;
    }

    errorEl.textContent = '';
    submitBtn.disabled = true;
    submitBtn.textContent = 'Verificando acceso…';

    const res = await onLogin({ usuario, password });
    if (!res.ok) {
      errorEl.textContent = res.error || 'No se pudo iniciar sesión.';
      submitBtn.disabled = false;
      submitBtn.textContent = 'Entrar a la terminal';
      passInput.focus();
    }
  });
}
