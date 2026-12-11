export function renderAcceso(root, { onLogin, initialError = '', initialErrorStatus = 0 }) {
  const reducedMotion = Boolean(
    typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches,
  );
  const welcomeAtMs = reducedMotion ? 90 : 1150;
  const exitAtMs = reducedMotion ? 180 : 2350;
  const readyAtMs = reducedMotion ? 200 : 2580;

  root.innerHTML = `
    <main id="main-content" class="desk-shell is-login">
      <section class="login-sheet" data-phase="loading" aria-labelledby="login-title">
        <div class="login-emblem-wrap" aria-hidden="true">
          <img
            src="/assets/texturas/emblema-akasha.webp"
            alt=""
            width="104"
            height="104"
            fetchpriority="high"
            class="splash-emblem"
          />
        </div>

        <div class="login-intro" data-role="login-intro" role="status" aria-live="polite">
          <p class="login-welcome" data-role="login-welcome" hidden>Bienvenido a...</p>
          <div class="splash-bar-track" aria-hidden="true">
            <div class="splash-bar-fill"></div>
          </div>
        </div>

        <div class="login-stage" data-role="login-stage" hidden>
          <header class="login-header">
            <h1 id="login-title" class="login-brand-title">Terminal Akasha</h1>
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
  const intro = root.querySelector('[data-role="login-intro"]');
  const welcomeEl = root.querySelector('[data-role="login-welcome"]');
  const stage = root.querySelector('[data-role="login-stage"]');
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

  // Phase 2 (Animation 1): keep progress bar visible and reveal "Bienvenido a..." above it
  window.setTimeout(() => {
    if (!root.contains(sheet)) return;
    sheet.dataset.phase = 'welcome';
    welcomeEl.hidden = false;
  }, welcomeAtMs);

  // Brief fade-out of both progress bar and "Bienvenido a..." before final reveal
  window.setTimeout(() => {
    if (!root.contains(sheet)) return;
    intro.classList.add('is-exiting');
  }, exitAtMs);

  // Phase 3 (Animation 2): hide intro, reveal "Terminal Akasha" with distinct animation + login form
  window.setTimeout(() => {
    if (!root.contains(sheet)) return;
    intro.hidden = true;
    stage.hidden = false;
    sheet.dataset.phase = 'ready';
  }, readyAtMs);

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
