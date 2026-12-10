import { renderDecoder } from '../../modules/decodificador/view.js';
import {
  clearProfileName,
  loadLocalProgress,
  loadProfileName,
  saveLocalProgress,
  saveProfileName,
} from '../../modules/progreso/storage.js';

const TABS = [
  { id: 'boletin', label: 'Boletín', color: 'rose' },
  { id: 'evidencias', label: 'Evidencias', color: 'sage' },
  { id: 'sospechosos', label: 'Sospechosos', color: 'peach' },
  { id: 'decodificador', label: 'Decodificador', color: 'sky' },
  { id: 'perfil', label: 'Perfil', color: 'lavender' },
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
    const unlockedCount = caseState.unlockedSubphases.length;
    const totalCount = caseState.totalSubphases;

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
                  <div class="profile-oval">
                    <span class="profile-initials" data-role="user-initials" aria-hidden="true">${escapeHtml(getInitials(displayName || user.faccion))}</span>
                    ${
                      user.avatar
                        ? `<img
                            src="${escapeAttr(user.avatar)}"
                            alt="Retrato de ${escapeAttr(displayName)}"
                            width="58"
                            height="58"
                            class="profile-avatar-img"
                          />`
                        : ''
                    }
                    <img
                      src="/assets/retratos/frame-profile-picture.webp"
                      alt=""
                      width="76"
                      height="76"
                      class="profile-frame-img"
                    />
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
                  ${renderScheduleNoticeHtml(caseState.nextScheduled)}
                  ${renderStaffNoticeHtml(user, caseState)}
                </div>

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
                    class="binder-tab is-${t.color}"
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
            <div class="suspect-portrait">
              <span class="suspect-monogram" aria-hidden="true">${escapeHtml(active.area.slice(0, 2).toUpperCase())}</span>
              ${
                active.avatar
                  ? `<img
                      src="${escapeAttr(active.avatar)}"
                      alt="Retrato de ${escapeAttr(active.nombre)}"
                      width="80"
                      height="80"
                      loading="lazy"
                      class="suspect-avatar-img"
                    />`
                  : ''
              }
              <img
                src="/assets/retratos/frame-profile-picture.webp"
                alt=""
                width="104"
                height="104"
                loading="lazy"
                class="suspect-frame"
              />
            </div>
            <p>${escapeHtml(active.resumen)}</p>
          </article>
        `
        : '<p class="muted">Aún no hay fichas de sospechosos disponibles.</p>';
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
            <div class="profile-portrait-lg">
              <span class="profile-initials-lg" data-role="user-initials" aria-hidden="true">${escapeHtml(getInitials(displayName || user.faccion))}</span>
              ${
                user.avatar
                  ? `<img
                      src="${escapeAttr(user.avatar)}"
                      alt="Retrato de ${escapeAttr(displayName)}"
                      width="94"
                      height="94"
                      class="profile-avatar-img-lg"
                    />`
                  : ''
              }
              <img
                src="/assets/retratos/frame-profile-picture.webp"
                alt=""
                width="120"
                height="120"
                class="profile-frame-img-lg"
              />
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

    const logoutBtn = root.querySelector('[data-action="logout"]');
    logoutBtn.addEventListener('click', async () => {
      await api.logout();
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
    const hideBroken = () => img.remove();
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

function renderScheduleNoticeHtml(nextScheduled) {
  if (!nextScheduled?.releaseAt) return '';
  const formatted = new Intl.DateTimeFormat('es-MX', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(new Date(nextScheduled.releaseAt));
  return `<p class="muted small">Próxima entrega automática: ${escapeHtml(formatted)}.</p>`;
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
