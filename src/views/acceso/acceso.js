export function renderAcceso(root, { onLogin, initialError = '', initialErrorStatus = 0 }) {
  const reducedMotion = Boolean(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,
  );
  const splashMs = reducedMotion ? 160 : 1200;

  root.innerHTML = `
    <main id="main-content" class="desk-shell is-login">
      <section class="login-sheet is-loading" aria-labelledby="login-title">
        <div class="login-splash" role="status" aria-label="Iniciando Terminal Akasha">
          <img
            src="/assets/texturas/emblema-akasha.webp"
            alt=""
            width="112"
            height="112"
            fetchpriority="high"
            class="splash-emblem"
          />
          <div class="splash-bar-track" aria-hidden="true">
            <div class="splash-bar-fill"></div>
          </div>
        </div>

        <div class="login-stage" hidden>
          <header class="login-header">
            <div class="emblem-medallion" aria-hidden="true">
              <img
                src="/assets/texturas/emblema-akasha.webp"
                alt=""
                width="84"
                height="84"
                fetchpriority="high"
                class="emblem-img"
              />
            </div>
            <h1 id="login-title">Terminal Akasha</h1>
          </header>

          <form class="login-form" novalidate>
            <div class="field">
              <label for="akasha-user">Usuario</label>
              <input
                id="akasha-user"
                name="usuario"
                type="text"
                autocomplete="username"
                spellcheck="false"
                required
              />
            </div>

            <p class="inline-note" data-role="login-error" aria-live="polite"></p>

            <button type="submit" class="btn-primary btn-full" data-role="login-submit">
              Entrar
            </button>
          </form>
        </div>
      </section>
    </main>
  `;

  const sheet = root.querySelector('.login-sheet');
  const splash = root.querySelector('.login-splash');
  const stage = root.querySelector('.login-stage');
  const form = root.querySelector('.login-form');
  const userInput = root.querySelector('#akasha-user');
  const errorEl = root.querySelector('[data-role="login-error"]');
  const submitBtn = root.querySelector('[data-role="login-submit"]');

  function showMessage(text, status = 0) {
    errorEl.textContent = text;
    if (!text) {
      errorEl.className = 'inline-note';
    } else if (status === 403) {
      errorEl.className = 'inline-note is-notice';
    } else {
      errorEl.className = 'inline-note is-error';
    }
  }

  if (initialError) {
    showMessage(initialError, initialErrorStatus);
  }

  window.setTimeout(() => {
    if (!root.contains(sheet)) return;
    splash.hidden = true;
    stage.hidden = false;
    sheet.classList.remove('is-loading');
    sheet.classList.add('is-ready');
  }, splashMs);

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const usuario = userInput.value.trim();

    if (!usuario) {
      showMessage('Ingresa tu usuario para continuar.');
      userInput.focus();
      return;
    }

    showMessage('');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Verificando acceso…';

    const res = await onLogin({ usuario });
    if (!res.ok) {
      showMessage(res.error || 'No se pudo iniciar sesión.', res.status);
      submitBtn.disabled = false;
      submitBtn.textContent = 'Entrar';
      userInput.focus();
    }
  });
}
