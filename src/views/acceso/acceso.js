export function renderAcceso(
  root,
  { onCheckUser, onLogin, initialError = '', initialErrorStatus = 0 },
) {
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

          <form class="login-form" data-step="user" novalidate>
            <div class="login-step" data-role="step-user">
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
            </div>

            <div class="login-step" data-role="step-password" hidden>
              <div class="login-user-bar">
                <span class="login-user-chip mono" data-role="checked-user" translate="no"></span>
                <button type="button" class="btn-link" data-action="change-user">
                  Cambiar usuario
                </button>
              </div>

              <p class="inline-note is-notice login-first-notice" data-role="first-login-notice" hidden>
                Primer ingreso: crea una contraseña personal para proteger tu cuenta
              </p>

              <div class="field">
                <label for="akasha-password" data-role="password-label">Contraseña</label>
                <input
                  id="akasha-password"
                  name="password"
                  type="password"
                  autocomplete="current-password"
                  required
                />
              </div>

              <div class="field" data-role="confirm-field" hidden>
                <label for="akasha-password-confirm">Confirmar contraseña</label>
                <input
                  id="akasha-password-confirm"
                  name="confirmPassword"
                  type="password"
                  autocomplete="new-password"
                />
              </div>
            </div>

            <p class="inline-note" data-role="login-error" aria-live="polite"></p>

            <button type="submit" class="btn-primary btn-full" data-role="login-submit">
              Continuar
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
  const stepUserEl = root.querySelector('[data-role="step-user"]');
  const stepPasswordEl = root.querySelector('[data-role="step-password"]');
  const userInput = root.querySelector('#akasha-user');
  const checkedUserEl = root.querySelector('[data-role="checked-user"]');
  const changeUserBtn = root.querySelector('[data-action="change-user"]');
  const firstNoticeEl = root.querySelector('[data-role="first-login-notice"]');
  const passwordLabelEl = root.querySelector('[data-role="password-label"]');
  const passwordInput = root.querySelector('#akasha-password');
  const confirmFieldEl = root.querySelector('[data-role="confirm-field"]');
  const confirmInput = root.querySelector('#akasha-password-confirm');
  const errorEl = root.querySelector('[data-role="login-error"]');
  const submitBtn = root.querySelector('[data-role="login-submit"]');

  let step = 'user'; // 'user' | 'register' | 'login'
  let checkedUser = '';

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

  function submitLabelForStep(currentStep) {
    if (currentStep === 'register') return 'Registrar y entrar';
    if (currentStep === 'login') return 'Ingresar';
    return 'Continuar';
  }

  function setStep(nextStep, usuario = '') {
    step = nextStep;
    form.dataset.step = nextStep;
    passwordInput.value = '';
    confirmInput.value = '';

    if (nextStep === 'user') {
      checkedUser = '';
      stepUserEl.hidden = false;
      stepPasswordEl.hidden = true;
      submitBtn.textContent = submitLabelForStep('user');
      submitBtn.disabled = false;
      userInput.focus();
      userInput.select();
      return;
    }

    checkedUser = usuario;
    checkedUserEl.textContent = usuario;
    stepUserEl.hidden = true;
    stepPasswordEl.hidden = false;
    stepPasswordEl.classList.remove('is-entering');
    void stepPasswordEl.offsetWidth;
    stepPasswordEl.classList.add('is-entering');

    const isRegister = nextStep === 'register';
    firstNoticeEl.hidden = !isRegister;
    confirmFieldEl.hidden = !isRegister;
    confirmInput.required = isRegister;
    passwordLabelEl.textContent = isRegister ? 'Crear contraseña' : 'Contraseña';
    passwordInput.autocomplete = isRegister ? 'new-password' : 'current-password';
    submitBtn.textContent = submitLabelForStep(nextStep);
    submitBtn.disabled = false;
    passwordInput.focus();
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

  changeUserBtn.addEventListener('click', () => {
    showMessage('');
    setStep('user');
  });

  form.addEventListener('submit', async (ev) => {
    ev.preventDefault();

    if (step === 'user') {
      const usuario = userInput.value.trim();
      if (!usuario) {
        showMessage('Ingresa tu usuario para continuar.');
        userInput.focus();
        return;
      }

      showMessage('');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Verificando usuario…';

      const res = await onCheckUser(usuario);
      if (!res.ok || !res.exists) {
        showMessage(res.error || 'No se pudo verificar el usuario.', res.status);
        submitBtn.disabled = false;
        submitBtn.textContent = submitLabelForStep('user');
        userInput.focus();
        return;
      }

      setStep(res.hasPassword ? 'login' : 'register', usuario);
      return;
    }

    const password = passwordInput.value;

    if (step === 'register') {
      const confirmPassword = confirmInput.value;
      if (!password) {
        showMessage('Crea una contraseña para continuar.');
        passwordInput.focus();
        return;
      }
      if (password !== password.trim()) {
        showMessage('La contraseña no puede empezar ni terminar con espacios.');
        passwordInput.focus();
        return;
      }
      if (password.length < 6) {
        showMessage('La contraseña debe tener al menos 6 caracteres.');
        passwordInput.focus();
        return;
      }
      if (password !== confirmPassword) {
        showMessage('Las contraseñas no coinciden.');
        confirmInput.focus();
        return;
      }

      showMessage('');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Registrando acceso…';

      const res = await onLogin({ usuario: checkedUser, password, confirmPassword });
      if (!res.ok) {
        if (res.status === 409 || res.code === 'ALREADY_REGISTERED') {
          setStep('login', checkedUser);
          showMessage(
            res.error || 'Esta cuenta ya tiene una contraseña registrada. Ingresa con tu clave.',
            res.status,
          );
          return;
        }
        showMessage(res.error || 'No se pudo registrar la contraseña.', res.status);
        submitBtn.disabled = false;
        submitBtn.textContent = submitLabelForStep('register');
        passwordInput.focus();
      }
      return;
    }

    if (!password) {
      showMessage('Ingresa tu contraseña para continuar.');
      passwordInput.focus();
      return;
    }

    showMessage('');
    submitBtn.disabled = true;
    submitBtn.textContent = 'Verificando acceso…';

    const res = await onLogin({ usuario: checkedUser, password });
    if (!res.ok) {
      showMessage(res.error || 'No se pudo iniciar sesión.', res.status);
      submitBtn.disabled = false;
      submitBtn.textContent = submitLabelForStep('login');
      passwordInput.focus();
    }
  });
}
