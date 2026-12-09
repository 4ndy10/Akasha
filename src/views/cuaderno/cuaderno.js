import { renderDecoder } from '../../modules/decodificador/view.js';
import { renderNubes } from '../../modules/nubes/view.js';
import {
  exportCompactBackup,
  loadLocalProgress,
  parseImportedBackup,
  saveLocalProgress,
} from '../../modules/progreso/storage.js';
import { renderTicketPanel } from '../../modules/ticket/view.js';

const TABS = [
  { id: 'boletin', label: 'Boletín', color: 'rose' },
  { id: 'evidencias', label: 'Evidencias', color: 'sage' },
  { id: 'sospechosos', label: 'Sospechosos', color: 'peach' },
  { id: 'nubes', label: 'Nubes de decisión', color: 'lavender' },
  { id: 'decodificador', label: 'Decodificador', color: 'sky' },
];

const FACTION_NOTES = {
  Fireflies: 'Área de manufactura y piezas base del taller.',
  Lumoni: 'Área de ensamblaje y revisión de lotes.',
  Lostwings: 'Área de traslado, rutas exteriores y entrega.',
};

export function renderCuaderno(root, { user, initialCaseState, api }) {
  let caseState = initialCaseState;
  let localState = loadLocalProgress(user.usuario);
  let selectedItemId = null;
  let cleanupTicket = null;

  function persistLocal() {
    saveLocalProgress(user.usuario, localState);
  }

  function render() {
    if (cleanupTicket) {
      cleanupTicket();
      cleanupTicket = null;
    }

    const activeTab = localState.activeTab;
    const isWideSpread = activeTab === 'nubes';
    const unlockedCount = caseState.unlockedSubphases.length;
    const totalCount = caseState.totalSubphases;

    root.innerHTML = `
      <div class="desk-shell is-notebook" data-faccion="${escapeAttr(user.faccion)}">
        <header class="top-utility" aria-label="Barra de sesión y herramientas">
          <div class="utility-identity">
            <span class="faction-dot" aria-hidden="true"></span>
            <strong translate="no">${escapeHtml(user.nombreVisible)}</strong>
            <span class="muted" translate="no">${escapeHtml(user.faccion)} · ${escapeHtml(user.usuario)}</span>
          </div>
          <div class="utility-actions">
            <button type="button" class="btn-ghost" data-modal-open="closure">
              ${localState.ticket ? 'Ver ticket emitido' : caseState.allUnlocked ? 'Cerrar caso y emitir ticket' : `Cierre (${unlockedCount}/${totalCount})`}
            </button>
            <button type="button" class="btn-ghost" data-modal-open="backup">Respaldo local</button>
            <button type="button" class="btn-ghost" data-action="logout">Cerrar sesión</button>
          </div>
        </header>

        <main id="main-content" class="binder-frame ${isWideSpread ? 'is-wide-spread' : ''}">
          <div class="binder-leather">
            <div class="binder-pages">
              <!-- Left page (or compact header strip when Nubes uses full spread) -->
              <section class="page page-left" aria-label="Índice y perfil del cuaderno">
                <div class="profile-strip">
                  <div class="profile-oval">
                    <span class="profile-initials" aria-hidden="true">${escapeHtml(getInitials(user.nombreVisible || user.faccion))}</span>
                    ${
                      user.avatar
                        ? `<img
                            src="${escapeAttr(user.avatar)}"
                            alt="Retrato de ${escapeAttr(user.nombreVisible)}"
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
                    <span>Progreso del archivo</span>
                    <strong class="mono">${unlockedCount} / ${totalCount}</strong>
                  </div>
                  <ul class="subphase-list">
                    ${caseState.unlockedSubphases
                      .map((sp) => `<li class="is-open">${escapeHtml(sp.titulo)}</li>`)
                      .join('')}
                    ${
                      caseState.nextLocked
                        ? `<li class="is-locked">${escapeHtml(caseState.nextLocked.titulo)}</li>`
                        : ''
                    }
                  </ul>
                  ${renderUnlockFormHtml(caseState.nextLocked)}
                  ${renderStaffNoticeHtml(user, caseState)}
                </div>

                <div class="left-index" data-role="left-index"></div>
              </section>

              <div class="binder-rings" aria-hidden="true">
                <span></span><span></span><span></span>
                <span></span><span></span><span></span>
              </div>

              <!-- Right page (main detail / tool view) -->
              <section
                class="page page-right"
                role="tabpanel"
                id="panel-${activeTab}"
                aria-labelledby="tab-${activeTab}"
                data-role="right-panel"
              ></section>
            </div>

            <!-- 5 fixed notebook tabs -->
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

        <!-- Closure & Ticket modal -->
        <dialog class="akasha-dialog" data-dialog="closure" aria-label="Cierre del caso y ticket">
          <div class="dialog-inner">
            <div class="dialog-head">
              <h2>Cierre del caso</h2>
              <button type="button" class="btn-link" data-dialog-close>Cerrar ventana</button>
            </div>
            <div data-role="ticket-mount"></div>
          </div>
        </dialog>

        <!-- Local progress export/import modal -->
        <dialog class="akasha-dialog" data-dialog="backup" aria-label="Respaldo de progreso local">
          <div class="dialog-inner">
            <div class="dialog-head">
              <h2>Respaldo de progreso local</h2>
              <button type="button" class="btn-link" data-dialog-close>Cerrar ventana</button>
            </div>
            <p class="muted">
              Copia este bloque JSON compacto para conservar tu tablero de nubes y notas locales en otro navegador. No sustituye la validación de subfases ni del cierre en servidor.
            </p>
            <div class="field">
              <label for="backup-json">Bloque de respaldo (esquema v1)</label>
              <textarea id="backup-json" rows="5" class="mono" spellcheck="false"></textarea>
            </div>
            <div class="dialog-actions">
              <button type="button" class="btn-secondary" data-backup="copy">Copiar respaldo</button>
              <button type="button" class="btn-primary" data-backup="import">Importar bloque pegado</button>
            </div>
            <p class="inline-note" data-role="backup-status" aria-live="polite"></p>
          </div>
        </dialog>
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
                    ${
                      active.descargaOriginal
                        ? `<figcaption>
                            <span>${escapeHtml(active.nota || '')}</span>
                            <a href="${escapeAttr(active.imagen)}" download class="btn-link">Descargar archivo PNG original</a>
                          </figcaption>`
                        : ''
                    }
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
                  </figure>
                `
                : ''
            }
          </article>
        `
        : '<p class="muted">Aún no hay evidencias desbloqueadas.</p>';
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
              <img
                src="/assets/retratos/frame-profile-picture.webp"
                alt=""
                width="104"
                height="104"
                loading="lazy"
                class="suspect-frame"
              />
              <span class="suspect-monogram" aria-hidden="true">${escapeHtml(active.area.slice(0, 2).toUpperCase())}</span>
            </div>
            <p>${escapeHtml(active.resumen)}</p>
          </article>
        `
        : '<p class="muted">Aún no hay fichas de sospechosos disponibles.</p>';
      return;
    }

    if (tab === 'nubes') {
      leftIndex.innerHTML = '';
      renderNubes(rightPanel, {
        caseState,
        graphState: localState.graph,
        onChange(nextGraph) {
          localState.graph = nextGraph;
          persistLocal();
        },
      });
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
    }
  }

  function bindEvents() {
    const avatarImg = root.querySelector('.profile-avatar-img');
    if (avatarImg) {
      const hideBroken = () => avatarImg.remove();
      avatarImg.addEventListener('error', hideBroken, { once: true });
      if (avatarImg.complete && avatarImg.naturalWidth === 0) hideBroken();
    }

    root.querySelectorAll('[data-tab]').forEach((btn) => {
      btn.addEventListener('click', () => {
        localState.activeTab = btn.dataset.tab;
        selectedItemId = null;
        persistLocal();
        render();
      });
    });

    root.querySelectorAll('[data-select-item]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedItemId = btn.dataset.selectItem;
        mountActiveTab();
        bindIndexClicks();
      });
    });

    const unlockForm = root.querySelector('.unlock-form');
    if (unlockForm) {
      unlockForm.addEventListener('submit', async (ev) => {
        ev.preventDefault();
        const input = unlockForm.elements.unlockKey;
        const msg = unlockForm.querySelector('[data-role="unlock-feedback"]');
        const btn = unlockForm.querySelector('button[type="submit"]');
        const key = input.value.trim();
        if (!key) {
          msg.textContent = 'Escribe una clave para probar el desbloqueo.';
          msg.className = 'inline-note is-error';
          input.focus();
          return;
        }
        btn.disabled = true;
        btn.textContent = 'Verificando…';
        msg.textContent = '';

        const res = await api.unlockSubphase(key);
        if (res.ok && res.state) {
          caseState = res.state;
          selectedItemId = null;
          render();
        } else {
          msg.textContent = res.error || 'No se pudo desbloquear la subfase.';
          msg.className = 'inline-note is-error';
          btn.disabled = false;
          btn.textContent = 'Desbloquear subfase';
        }
      });
    }

    const logoutBtn = root.querySelector('[data-action="logout"]');
    logoutBtn.addEventListener('click', async () => {
      await api.logout();
    });

    const closureDialog = root.querySelector('[data-dialog="closure"]');
    const backupDialog = root.querySelector('[data-dialog="backup"]');
    const ticketMount = root.querySelector('[data-role="ticket-mount"]');
    const backupTextarea = root.querySelector('#backup-json');
    const backupStatus = root.querySelector('[data-role="backup-status"]');

    root.querySelectorAll('[data-modal-open]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const which = btn.dataset.modalOpen;
        if (which === 'closure') {
          if (cleanupTicket) cleanupTicket();
          cleanupTicket = renderTicketPanel(ticketMount, {
            caseState,
            savedTicket: localState.ticket,
            onSubmitClose: (payload) => api.submitClose(payload),
            onTicketIssued(ticket) {
              localState.ticket = ticket;
              persistLocal();
              const openBtn = root.querySelector('[data-modal-open="closure"]');
              if (openBtn) openBtn.textContent = 'Ver ticket emitido';
            },
          });
          closureDialog.showModal();
        } else if (which === 'backup') {
          backupTextarea.value = exportCompactBackup(user.usuario, localState);
          backupStatus.textContent = '';
          backupDialog.showModal();
        }
      });
    });

    closureDialog.addEventListener('close', () => {
      if (cleanupTicket) {
        cleanupTicket();
        cleanupTicket = null;
      }
    });

    root.querySelectorAll('[data-dialog-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        btn.closest('dialog')?.close();
      });
    });

    root.querySelector('[data-backup="copy"]').addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(backupTextarea.value);
        backupStatus.textContent = 'Respaldo copiado al portapapeles.';
        backupStatus.className = 'inline-note';
      } catch {
        backupStatus.textContent = 'Selecciona y copia el texto manualmente.';
        backupStatus.className = 'inline-note is-warn';
      }
    });

    root.querySelector('[data-backup="import"]').addEventListener('click', () => {
      const parsed = parseImportedBackup(backupTextarea.value, user.usuario);
      if (!parsed.ok) {
        backupStatus.textContent = parsed.error;
        backupStatus.className = 'inline-note is-error';
        return;
      }
      localState = parsed.state;
      persistLocal();
      backupDialog.close();
      render();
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

function renderUnlockFormHtml(nextLocked) {
  if (!nextLocked) {
    return '<p class="inline-note">Todas las subfases están abiertas. Ya puedes emitir el ticket de cierre.</p>';
  }
  if (!nextLocked.releasedNow && nextLocked.releaseAt) {
    const formatted = new Intl.DateTimeFormat('es-MX', {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(nextLocked.releaseAt));
    return `<p class="inline-note">Disponible a partir del ${escapeHtml(formatted)}.</p>`;
  }
  return `
    <form class="unlock-form" novalidate>
      <label for="unlock-key-input">Clave para abrir la siguiente subfase</label>
      ${nextLocked.hint ? `<p class="muted small">${escapeHtml(nextLocked.hint)}</p>` : ''}
      <div class="unlock-row">
        <input id="unlock-key-input" name="unlockKey" type="text" autocomplete="off" spellcheck="false" placeholder="Escribe la clave…" />
        <button type="submit" class="btn-primary">Desbloquear subfase</button>
      </div>
      <p class="inline-note" data-role="unlock-feedback" aria-live="polite"></p>
    </form>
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
