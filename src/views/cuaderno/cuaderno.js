import { renderDecoder } from '../../modules/decodificador/view.js';
import {
  clearProfileName,
  loadLocalProgress,
  loadProfileName,
  saveLocalProgress,
  saveProfileName,
} from '../../modules/progreso/storage.js';

const TABS = [
  { id: 'boletin', label: 'Boletín' },
  { id: 'evidencias', label: 'Evidencias' },
  { id: 'sospechosos', label: 'Sospechosos' },
  { id: 'decodificador', label: 'Decodificador' },
  { id: 'perfil', label: 'Perfil' },
];

const FACTION_NOTES = {
  Fireflies: 'Área de manufactura y piezas base del taller.',
  Lumoni: 'Área de ensamblaje y revisión de lotes.',
  Lostwings: 'Área de traslado, rutas exteriores y entrega.',
  Taller: 'Registro operativo general del taller.',
};

export function renderCuaderno(root, { user, initialCaseState, api }) {
  const caseState = initialCaseState;
  const localState = loadLocalProgress(user.usuario);
  let displayName = loadProfileName(user.usuario, user.nombreVisible);
  let selectedItemId = null;
  let staffPasswordsOpen = false;
  let staffPasswordsFilter = '';
  let staffAccounts = null;
  let staffAccountsLoading = false;
  let staffPasswordsFeedback = { text: '', isError: false };

  function persistLocal() {
    saveLocalProgress(user.usuario, localState);
  }

  function syncDisplayedName() {
    const topName = root.querySelector('[data-role="utility-display-name"]');
    if (topName) topName.textContent = displayName;
    const initials = getInitials(displayName || user.faccion);
    root.querySelectorAll('[data-role="user-initials"]').forEach((el) => {
      el.textContent = initials;
    });
    const profileHeading = root.querySelector('[data-role="profile-heading-name"]');
    if (profileHeading) profileHeading.textContent = displayName;
  }

  function render() {
    const activeTab = localState.activeTab;

    root.innerHTML = `
      <div class="desk-shell is-notebook" data-faccion="${escapeAttr(user.faccion)}">
        <header class="top-utility" aria-label="Barra de sesión">
          <div class="utility-identity">
            <span class="faction-dot" aria-hidden="true"></span>
            <strong translate="no" data-role="utility-display-name">${escapeHtml(displayName)}</strong>
            <span class="muted" translate="no">${escapeHtml(user.faccion)} · ${escapeHtml(user.usuario)}</span>
          </div>
          <div class="utility-actions">
            <button type="button" class="btn-ghost" data-action="logout">Cerrar sesión</button>
          </div>
        </header>

        <main id="main-content" class="binder-frame">
          <div class="binder-leather">
            <div class="binder-pages">
              <section class="page page-left" aria-label="Índice y archivo del cuaderno">
                <div class="profile-strip">
                  <div class="profile-oval${user.avatar ? ' has-avatar' : ''}">
                    <span class="profile-initials" data-role="user-initials" aria-hidden="true">${escapeHtml(getInitials(displayName || user.faccion))}</span>
                    ${
                      user.avatar
                        ? `<img
                            src="${escapeAttr(user.avatar)}"
                            alt="Retrato de ${escapeAttr(displayName)}"
                            width="76"
                            height="76"
                            class="profile-avatar-img"
                          />`
                        : ''
                    }
                  </div>
                  <div class="profile-meta">
                    <div class="binder-brand">
                      <img
                        src="/assets/texturas/emblema-akasha.webp"
                        alt=""
                        width="30"
                        height="30"
                        class="binder-emblem"
                        aria-hidden="true"
                      />
                      <h1 class="binder-title">Terminal Akasha</h1>
                    </div>
                    <p class="faction-badge">${escapeHtml(user.faccion)}</p>
                    <p class="muted small">${escapeHtml(FACTION_NOTES[user.faccion] || 'Registro operativo del taller.')}</p>
                  </div>
                </div>

                ${renderStaffArchiveBoxHtml(user, caseState)}

                <div class="left-index" data-role="left-index"></div>
              </section>

              <div class="binder-rings" aria-hidden="true">
                <span></span><span></span><span></span>
                <span></span><span></span><span></span>
              </div>

              <section
                class="page page-right"
                role="tabpanel"
                id="panel-${activeTab}"
                aria-labelledby="tab-${activeTab}"
                data-role="right-panel"
              ></section>
            </div>

            <nav class="binder-tabs" role="tablist" aria-label="Secciones del cuaderno">
              ${TABS.map((t) => {
                const selected = t.id === activeTab;
                return `
                  <button
                    type="button"
                    role="tab"
                    id="tab-${t.id}"
                    class="binder-tab is-${t.id}"
                    data-tab="${t.id}"
                    aria-selected="${selected}"
                    aria-controls="panel-${t.id}"
                    aria-label="${t.label}"
                    title="${t.label}"
                  >
                    <span>${t.label}</span>
                  </button>
                `;
              }).join('')}
            </nav>
          </div>
        </main>
      </div>
    `;

    mountActiveTab();
    bindEvents();
  }

  function mountActiveTab() {
    const leftIndex = root.querySelector('[data-role="left-index"]');
    const rightPanel = root.querySelector('[data-role="right-panel"]');
    const tab = localState.activeTab;

    if (tab === 'boletin') {
      const items = caseState.boletin || [];
      const active = items.find((i) => i.id === selectedItemId) || items[0] || null;
      leftIndex.innerHTML = renderIndexList('Ediciones y partes', items, active?.id, 'titulo', 'fecha');
      rightPanel.innerHTML = active
        ? `
          <article class="detail-sheet">
            <header class="detail-head">
              <p class="muted mono">${escapeHtml(active.fecha || '')}</p>
              <h2>${escapeHtml(active.titulo)}</h2>
            </header>
            <p>${escapeHtml(active.resumen)}</p>
            ${
              active.imagen
                ? `
                  <figure class="evidence-figure">
                    <img
                      src="${escapeAttr(active.imagen)}"
                      alt="${escapeAttr(active.titulo)}"
                      width="${active.imagenWidth || 800}"
                      height="${active.imagenHeight || 1000}"
                      class="press-img"
                    />
                    <figcaption>
                      <span>${escapeHtml(active.nota || '')}</span>
                      <a href="${escapeAttr(active.imagen)}" download class="btn-link">
                        ${active.descargaOriginal || /\.png$/i.test(active.imagen) ? 'Descargar archivo PNG original' : 'Descargar imagen'}
                      </a>
                    </figcaption>
                  </figure>
                `
                : active.nota
                  ? `<p class="muted small">${escapeHtml(active.nota)}</p>`
                  : ''
            }
          </article>
        `
        : '<p class="muted">No hay boletines disponibles todavía.</p>';
      return;
    }

    if (tab === 'evidencias') {
      const items = caseState.evidencias || [];
      const active = items.find((i) => i.id === selectedItemId) || items[0] || null;
      leftIndex.innerHTML = renderIndexList('Evidencias registradas', items, active?.id, 'titulo', 'etiqueta');
      rightPanel.innerHTML = active
        ? `
          <article class="detail-sheet">
            <header class="detail-head">
              <span class="node-pill is-${active.tipoNodo === 'objeto' ? 'objeto' : 'pista'}">
                ${active.tipoNodo === 'objeto' ? 'Objeto' : 'Pista'}
              </span>
              <h2>${escapeHtml(active.titulo)}</h2>
              <p class="muted">${escapeHtml(active.etiqueta || '')}</p>
            </header>
            <p>${escapeHtml(active.descripcion)}</p>
            ${
              active.imagen
                ? `
                  <figure class="evidence-figure ${active.marco === 'polaroid' ? 'is-polaroid' : ''}">
                    <img
                      src="${escapeAttr(active.imagen)}"
                      alt="${escapeAttr(active.titulo)}"
                      width="${active.imagenWidth || 600}"
                      height="${active.imagenHeight || 720}"
                      loading="lazy"
                      class="evidence-img"
                    />
                    <figcaption>
                      <span>${escapeHtml(active.etiqueta || 'Archivo adjunto')}</span>
                      <a href="${escapeAttr(active.imagen)}" download class="btn-link">
                        ${/\.png$/i.test(active.imagen) ? 'Descargar archivo PNG original' : 'Descargar imagen'}
                      </a>
                    </figcaption>
                  </figure>
                `
                : ''
            }
          </article>
        `
        : '<p class="muted">Aún no hay evidencias disponibles.</p>';
      return;
    }

    if (tab === 'sospechosos') {
      const items = caseState.sospechosos || [];
      const active = items.find((i) => i.id === selectedItemId) || items[0] || null;
      leftIndex.innerHTML = renderIndexList('Fichas de sospechosos', items, active?.id, 'nombre', 'area');
      rightPanel.innerHTML = active
        ? `
          <article class="detail-sheet">
            <header class="detail-head">
              <span class="node-pill is-sospechoso">${escapeHtml(active.area)}</span>
              <h2>${escapeHtml(active.nombre)}</h2>
              <p class="muted">${escapeHtml(active.rol)}</p>
            </header>
            <div class="suspect-portrait${active.avatar ? ' has-avatar' : ''}">
              <span class="suspect-monogram" aria-hidden="true">${escapeHtml(active.area.slice(0, 2).toUpperCase())}</span>
              ${
                active.avatar
                  ? `<img
                      src="${escapeAttr(active.avatar)}"
                      alt="Retrato de ${escapeAttr(active.nombre)}"
                      width="104"
                      height="104"
                      loading="lazy"
                      class="suspect-avatar-img"
                    />`
                  : ''
              }
            </div>
            <p>${escapeHtml(active.resumen)}</p>
          </article>
        `
        : '<p class="muted">En esta pestaña encontrarás a aquellas personas que hayan sido nombradas sospechosas de algo. Toma en cuenta las pistas recolectadas e indica a tu gerente inmediato sobre tus sospechas, se registrará en esta plataforma tu mención de manera anónima. :)</p>';
      bindBrokenImageFallback(rightPanel, '.suspect-avatar-img');
      return;
    }

    if (tab === 'decodificador') {
      leftIndex.innerHTML = `
        <div class="decoder-guide">
          <h3>Guía rápida</h3>
          <ul>
            <li><strong>Base64:</strong> decodifica UTF-8 estándar.</li>
            <li><strong>César:</strong> alfabeto A–Z (Ñ y tildes intactas) con tabla de 25 desplazamientos.</li>
            <li><strong>Morse:</strong> ITU estándar (espacio entre letras, <code>/</code> entre palabras).</li>
            <li><strong>Binario:</strong> bloques de 8 bits ASCII/UTF-8.</li>
            <li><strong>Braille:</strong> Unicode español + rejilla clicable de 6 puntos.</li>
          </ul>
        </div>
      `;
      renderDecoder(rightPanel);
      return;
    }

    if (tab === 'perfil') {
      leftIndex.innerHTML = `
        <div class="profile-side-note">
          <h3>Credencial del cuaderno</h3>
          <p class="muted small">
            Tu retrato, usuario y área asignada provienen del padrón oficial y permanecen en solo lectura.
          </p>
          <p class="muted small">
            Puedes personalizar únicamente tu nombre visible en este navegador.
          </p>
        </div>
      `;
      rightPanel.innerHTML = `
        <article class="detail-sheet profile-sheet">
          <header class="detail-head">
            <span class="faction-badge">${escapeHtml(user.faccion)}</span>
            <h2 data-role="profile-heading-name" translate="no">${escapeHtml(displayName)}</h2>
            <p class="muted">${escapeHtml(FACTION_NOTES[user.faccion] || 'Registro operativo del taller.')}</p>
          </header>

          <div class="profile-card">
            <div class="profile-portrait-lg${user.avatar ? ' has-avatar' : ''}">
              <span class="profile-initials-lg" data-role="user-initials" aria-hidden="true">${escapeHtml(getInitials(displayName || user.faccion))}</span>
              ${
                user.avatar
                  ? `<img
                      src="${escapeAttr(user.avatar)}"
                      alt="Retrato de ${escapeAttr(displayName)}"
                      width="120"
                      height="120"
                      class="profile-avatar-img-lg"
                    />`
                  : ''
              }
            </div>

            <dl class="profile-readonly">
              <div>
                <dt>Usuario de acceso</dt>
                <dd class="mono" translate="no">${escapeHtml(user.usuario)}</dd>
              </div>
              <div>
                <dt>Área asignada</dt>
                <dd translate="no">${escapeHtml(user.faccion)}</dd>
              </div>
            </dl>
          </div>

          <form class="profile-form" novalidate>
            <div class="field">
              <label for="profile-name-input">Nombre visible</label>
              <input
                id="profile-name-input"
                name="nombreVisible"
                type="text"
                maxlength="60"
                autocomplete="nickname"
                value="${escapeAttr(displayName)}"
                required
              />
            </div>

            <div class="profile-actions">
              <button type="submit" class="btn-primary">Guardar nombre</button>
              <button type="button" class="btn-secondary" data-action="restore-name">
                Restaurar nombre original
              </button>
            </div>

            <p class="inline-note" data-role="profile-feedback" aria-live="polite"></p>
          </form>
        </article>
      `;

      bindBrokenImageFallback(rightPanel, '.profile-avatar-img-lg');
      bindProfileForm(rightPanel);
    }
  }

  function bindProfileForm(panel) {
    const form = panel.querySelector('.profile-form');
    const input = panel.querySelector('#profile-name-input');
    const restoreBtn = panel.querySelector('[data-action="restore-name"]');
    const feedback = panel.querySelector('[data-role="profile-feedback"]');
    if (!form || !input || !restoreBtn || !feedback) return;

    form.addEventListener('submit', (ev) => {
      ev.preventDefault();
      const next = input.value.replace(/\s+/g, ' ').trim();
      if (!next) {
        feedback.textContent = 'Escribe un nombre visible para guardar.';
        feedback.className = 'inline-note is-error';
        input.focus();
        return;
      }
      displayName = saveProfileName(user.usuario, next);
      input.value = displayName;
      syncDisplayedName();
      feedback.textContent = 'Nombre visible guardado en este navegador.';
      feedback.className = 'inline-note';
    });

    restoreBtn.addEventListener('click', () => {
      clearProfileName(user.usuario);
      displayName = user.nombreVisible;
      input.value = displayName;
      syncDisplayedName();
      feedback.textContent = 'Se restauró el nombre original.';
      feedback.className = 'inline-note';
    });
  }

  function bindEvents() {
    bindBrokenImageFallback(root, '.profile-avatar-img');

    root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        localState.activeTab = btn.dataset.tab;
        selectedItemId = null;
        persistLocal();
        render();
      });
    });

    bindIndexClicks();
    if (user.rol === 'staff') {
      bindStaffPasswords();
    }

    const logoutBtn = root.querySelector('[data-action="logout"]');
    logoutBtn.addEventListener('click', async () => {
      await api.logout();
    });
  }

  function bindStaffPasswords() {
    const details = root.querySelector('[data-role="staff-passwords"]');
    if (!details) return;

    const countEl = details.querySelector('[data-role="staff-passwords-count"]');
    const filterInput = details.querySelector('[data-role="staff-passwords-filter"]');
    const refreshBtn = details.querySelector('[data-action="refresh-passwords"]');
    const feedbackEl = details.querySelector('[data-role="staff-passwords-feedback"]');
    const listEl = details.querySelector('[data-role="staff-passwords-list"]');

    details.open = staffPasswordsOpen;
    filterInput.value = staffPasswordsFilter;

    function setFeedback(text, isError = false) {
      staffPasswordsFeedback = { text, isError };
      feedbackEl.textContent = text;
      feedbackEl.className = isError ? 'inline-note small is-error' : 'inline-note small';
    }

    function renderAccountsList() {
      if (staffAccountsLoading) {
        listEl.innerHTML = '<li class="staff-passwords-empty muted small">Cargando cuentas…</li>';
        return;
      }
      if (!staffAccounts) {
        countEl.textContent = '';
        listEl.innerHTML = '';
        return;
      }

      const activeCount = staffAccounts.filter((a) => a.hasPassword).length;
      countEl.textContent = `${activeCount} / ${staffAccounts.length}`;

      const query = staffPasswordsFilter.trim().toLowerCase();
      const filtered = query
        ? staffAccounts.filter(
            (a) =>
              a.usuario.toLowerCase().includes(query) ||
              a.nombreVisible.toLowerCase().includes(query) ||
              a.faccion.toLowerCase().includes(query),
          )
        : staffAccounts;

      if (!filtered.length) {
        listEl.innerHTML = '<li class="staff-passwords-empty muted small">Sin coincidencias.</li>';
        return;
      }

      listEl.innerHTML = filtered
        .map(
          (acc) => `
            <li class="staff-password-row">
              <div class="staff-password-info">
                <strong translate="no">${escapeHtml(acc.nombreVisible)}</strong>
                <span class="mono staff-password-user" translate="no">${escapeHtml(acc.usuario)}</span>
                <span class="muted staff-password-meta">${escapeHtml(acc.faccion)}${acc.rol === 'staff' ? ' · staff' : ''}</span>
              </div>
              <div class="staff-password-actions">
                <span class="password-status ${acc.hasPassword ? 'is-active' : 'is-pending'}">
                  ${acc.hasPassword ? 'Activa' : 'Sin registrar'}
                </span>
                ${
                  acc.hasPassword
                    ? `<button
                        type="button"
                        class="btn-link is-danger staff-reset-btn"
                        data-action="reset-password"
                        data-usuario="${escapeAttr(acc.usuario)}"
                      >Restablecer</button>`
                    : ''
                }
              </div>
            </li>
          `,
        )
        .join('');
    }

    async function loadAccounts(force = false) {
      if (staffAccountsLoading || (!force && staffAccounts)) return;
      staffAccountsLoading = true;
      refreshBtn.disabled = true;
      setFeedback('');
      renderAccountsList();

      const res = await api.getAccountsStatus();
      staffAccountsLoading = false;
      refreshBtn.disabled = false;

      if (!res.ok || !Array.isArray(res.accounts)) {
        setFeedback(res.error || 'No se pudo cargar el estado de las contraseñas.', true);
        renderAccountsList();
        return;
      }

      staffAccounts = res.accounts;
      renderAccountsList();
    }

    setFeedback(staffPasswordsFeedback.text, staffPasswordsFeedback.isError);
    renderAccountsList();

    details.addEventListener('toggle', () => {
      staffPasswordsOpen = details.open;
      if (details.open && !staffAccounts) {
        loadAccounts(false);
      }
    });

    filterInput.addEventListener('input', () => {
      staffPasswordsFilter = filterInput.value;
      renderAccountsList();
    });

    refreshBtn.addEventListener('click', () => {
      loadAccounts(true);
    });

    listEl.addEventListener('click', async (ev) => {
      const btn = ev.target.closest('[data-action="reset-password"]');
      if (!btn || btn.disabled) return;
      const targetUser = btn.dataset.usuario;
      if (!targetUser) return;

      const confirmed = window.confirm(
        `¿Restablecer la contraseña de ${targetUser}? Deberá crear una nueva en su próximo ingreso.`,
      );
      if (!confirmed) return;

      btn.disabled = true;
      btn.textContent = 'Restableciendo…';
      setFeedback('');

      const res = await api.resetUserPassword(targetUser);
      if (!res.ok) {
        setFeedback(res.error || 'No se pudo restablecer la contraseña.', true);
        btn.disabled = false;
        btn.textContent = 'Restablecer';
        return;
      }

      if (staffAccounts) {
        const entry = staffAccounts.find((a) => a.usuario === targetUser);
        if (entry) entry.hasPassword = false;
      }
      setFeedback(`Contraseña de ${targetUser} restablecida.`);
      renderAccountsList();
    });
  }

  function bindIndexClicks() {
    root.querySelectorAll('[data-select-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedItemId = btn.dataset.selectItem;
        mountActiveTab();
        bindIndexClicks();
      });
    });
  }

  render();
}

function bindBrokenImageFallback(container, selector) {
  container.querySelectorAll(selector).forEach((img) => {
    const hideBroken = () => {
      img.parentElement?.classList.remove('has-avatar');
      img.remove();
    };
    img.addEventListener('error', hideBroken, { once: true });
    if (img.complete && img.naturalWidth === 0) hideBroken();
  });
}

function renderIndexList(heading, items, activeId, titleField, metaField) {
  if (!items.length) return '';
  return `
    <div class="index-section">
      <h3>${escapeHtml(heading)}</h3>
      <ul class="index-list">
        ${items
          .map(
            (item) => `
              <li>
                <button
                  type="button"
                  class="index-item ${item.id === activeId ? 'is-active' : ''}"
                  data-select-item="${escapeAttr(item.id)}"
                  aria-current="${item.id === activeId ? 'true' : 'false'}"
                >
                  <span class="index-item-title">${escapeHtml(item[titleField] || '')}</span>
                  ${item[metaField] ? `<span class="index-item-meta">${escapeHtml(item[metaField])}</span>` : ''}
                </button>
              </li>
            `,
          )
          .join('')}
      </ul>
    </div>
  `;
}

function renderStaffArchiveBoxHtml(user, caseState) {
  if (user.rol !== 'staff') return '';
  const unlockedCount = caseState.unlockedSubphases.length;
  const totalCount = caseState.totalSubphases;
  return `
    <div class="subphase-box">
      <div class="subphase-head">
        <span>Archivo disponible</span>
        <strong class="mono">${unlockedCount} / ${totalCount}</strong>
      </div>
      <ul class="subphase-list">
        ${caseState.unlockedSubphases
          .map((sp) => `<li class="is-open">${escapeHtml(sp.titulo)}</li>`)
          .join('')}
      </ul>
      ${renderStaffNoticeHtml(user, caseState)}
      <details class="staff-passwords" data-role="staff-passwords">
        <summary class="staff-passwords-summary">
          <span>Control de contraseñas</span>
          <span class="mono small" data-role="staff-passwords-count"></span>
        </summary>
        <div class="staff-passwords-body">
          <div class="staff-passwords-toolbar">
            <input
              type="search"
              class="staff-passwords-filter"
              data-role="staff-passwords-filter"
              aria-label="Filtrar cuentas"
              placeholder="Buscar usuario, nombre o área…"
            />
            <button type="button" class="btn-secondary btn-compact" data-action="refresh-passwords">
              Actualizar
            </button>
          </div>
          <p class="inline-note small" data-role="staff-passwords-feedback" aria-live="polite"></p>
          <ul class="staff-passwords-list" data-role="staff-passwords-list"></ul>
        </div>
      </details>
    </div>
  `;
}

function renderStaffNoticeHtml(user, caseState) {
  if (user.rol !== 'staff') return '';
  const ahead = caseState.staffAheadSubphases || [];
  if (!ahead.length) return '';
  const titles = ahead.map((sp) => sp.titulo).join(', ');
  return `<p class="muted small">Vista de staff: subfases adelantadas respecto al calendario (${escapeHtml(titles)}).</p>`;
}

function getInitials(name) {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length >= 2) return (parts[0][0] + parts[1][0]).toUpperCase();
  return (parts[0] || 'AK').slice(0, 2).toUpperCase();
}

function escapeHtml(str) {
  return String(str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function escapeAttr(str) {
  return escapeHtml(str).replace(/"/g, '&quot;');
}
