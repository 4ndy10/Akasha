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
  { id: 'tickets', label: 'Tickets' },
  { id: 'decodificador', label: 'Decodificador' },
  { id: 'perfil', label: 'Perfil' },
];

const FACTION_ORDER = ['Fireflies', 'Lumoni', 'Lostwings'];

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
  let staffTicketsOpen = false;
  let staffTicketsFaction = '';
  let staffTicketsQuery = '';
  let staffTickets = null;
  let staffTicketsLoading = false;
  let staffTicketsFeedback = { text: '', isError: false };
  let reloadStaffTicketsUi = null;
  let ticketCandidates = null;
  let myTickets = null;
  let ticketsLoading = false;
  let ticketsLoadError = '';
  let selectedSuspectId = '';
  let ticketMotivoDraft = '';
  let ticketSubmitFeedback = { text: '', isError: false };
  let openFactionPickers = new Set();
  let publicSuspects = null;
  let publicSuspectsLoading = false;
  let publicSuspectsError = '';
  let boletinClickCount = 0;
  let boletinLastClickAt = 0;
  let boletinCodeLoading = false;
  let perfilMuestraLoading = false;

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
                      <a
                        href="/registro-akasha"
                        class="binder-emblem-link"
                        aria-label="Terminal Akasha"
                      >
                        <img
                          src="/assets/texturas/emblema-akasha.webp"
                          alt=""
                          width="30"
                          height="30"
                          class="binder-emblem"
                          aria-hidden="true"
                        />
                      </a>
                      <h1 class="binder-title">Terminal Akasha</h1>
                    </div>
                    <p class="faction-badge-wrap">
                      <a href="/consola-acceso" class="faction-badge faction-badge-link">${escapeHtml(user.faccion)}</a>
                    </p>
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
              <div class="detail-pills">
                <span class="node-pill is-${active.tipoNodo === 'objeto' ? 'objeto' : 'pista'}">
                  ${active.tipoNodo === 'objeto' ? 'Objeto' : 'Pista'}
                </span>
              </div>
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
      leftIndex.replaceChildren();
      const sideNote = document.createElement('div');
      sideNote.className = 'profile-side-note';
      const sideTitle = document.createElement('h3');
      sideTitle.textContent = 'Registro de sospechosos';
      const sideP1 = document.createElement('p');
      sideP1.className = 'muted small';
      sideP1.textContent =
        'En esta sección aparecen únicamente las personas mencionadas en los tickets de investigación.';
      const sideP2 = document.createElement('p');
      sideP2.className = 'muted small';
      sideP2.textContent =
        'Todos los señalamientos se muestran de forma estrictamente anónima.';
      sideNote.append(sideTitle, sideP1, sideP2);
      leftIndex.appendChild(sideNote);

      mountPublicSuspects(rightPanel);
      return;
    }

    if (tab === 'tickets') {
      leftIndex.innerHTML = `
        <div class="profile-side-note">
          <h3>Tickets de investigación</h3>
          <p class="muted small">
            Selecciona el retrato de la persona que consideres sospechosa dentro de su facción y registra los indicios encontrados.
          </p>
          <p class="muted small">
            Puedes enviar nuevos tickets conforme avances en la investigación.
          </p>
        </div>
      `;
      rightPanel.innerHTML = `
        <section class="ticket-composer is-standalone" aria-labelledby="ticket-composer-title">
          <header class="detail-head ticket-head">
            <h2 id="ticket-composer-title">Tickets</h2>
            <p class="muted small">Enviar ticket de sospechoso: elige un retrato dentro de su facción y describe los indicios o pruebas encontradas.</p>
          </header>

          <form class="ticket-form" data-role="ticket-form" novalidate>
            <div class="faction-pickers" data-role="faction-pickers"></div>

            <div class="ticket-selected-bar" data-role="ticket-selected-bar" aria-live="polite"></div>

            <div class="field">
              <div class="field-row">
                <label for="ticket-motivo">Indicios o pruebas encontradas</label>
                <span class="mono small muted" data-role="ticket-char-count">0 / 600</span>
              </div>
              <textarea
                id="ticket-motivo"
                name="motivo"
                rows="4"
                minlength="10"
                maxlength="600"
                placeholder="Describe las pistas, inconsistencias o pruebas que respaldan tu sospecha…"
                required
              >${escapeHtml(ticketMotivoDraft)}</textarea>
            </div>

            <div class="ticket-form-actions">
              <button type="submit" class="btn-primary" data-role="ticket-submit">
                Enviar ticket
              </button>
            </div>

            <p class="inline-note" data-role="ticket-feedback" aria-live="polite"></p>
          </form>
        </section>

        <section class="my-tickets-section" aria-labelledby="my-tickets-title">
          <header class="my-tickets-head">
            <h3 id="my-tickets-title">Tus tickets enviados</h3>
            <span class="mono small muted" data-role="my-tickets-count"></span>
          </header>
          <ul class="my-tickets-list" data-role="my-tickets-list"></ul>
        </section>
      `;
      bindSuspectTickets(rightPanel);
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
            <button
              type="button"
              class="profile-portrait-lg${user.avatar ? ' has-avatar' : ''} profile-portrait-trigger"
              data-action="perfil-muestra"
              aria-label="Retrato de ${escapeAttr(displayName)}"
            >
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
            </button>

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

            <p class="inline-note" data-role="profile-feedback" role="status" aria-live="polite"></p>
          </form>
        </article>
      `;

      bindBrokenImageFallback(rightPanel, '.profile-avatar-img-lg');
      bindProfileForm(rightPanel);
      const portraitTrigger = rightPanel.querySelector('[data-action="perfil-muestra"]');
      if (portraitTrigger) {
        portraitTrigger.addEventListener('click', () => {
          openPerfilMuestraModal();
        });
      }
    }
  }

  function mountPublicSuspects(panel) {
    panel.replaceChildren();

    const section = document.createElement('section');
    section.className = 'public-suspects-section';
    section.setAttribute('aria-labelledby', 'public-suspects-title');

    const head = document.createElement('header');
    head.className = 'detail-head';

    const title = document.createElement('h2');
    title.id = 'public-suspects-title';
    title.textContent = 'Sospechosos';

    const sub = document.createElement('p');
    sub.className = 'muted small';
    sub.textContent = 'Menciones anónimas registradas a partir de los reportes recibidos.';

    head.append(title, sub);

    const body = document.createElement('div');
    body.className = 'public-suspects-body';
    body.setAttribute('aria-live', 'polite');

    section.append(head, body);
    panel.appendChild(section);

    function renderBody() {
      body.replaceChildren();

      if (publicSuspectsLoading && !publicSuspects) {
        const p = document.createElement('p');
        p.className = 'muted small public-suspects-state';
        p.textContent = 'Cargando sospechosos…';
        body.appendChild(p);
        return;
      }

      if (publicSuspectsError && !publicSuspects) {
        const errWrap = document.createElement('div');
        errWrap.className = 'public-suspects-error';

        const p = document.createElement('p');
        p.className = 'inline-note is-error';
        p.textContent = publicSuspectsError;

        const retryBtn = document.createElement('button');
        retryBtn.type = 'button';
        retryBtn.className = 'btn-secondary btn-compact';
        retryBtn.textContent = 'Reintentar';
        retryBtn.addEventListener('click', () => {
          loadPublicSuspects(true);
        });

        errWrap.append(p, retryBtn);
        body.appendChild(errWrap);
        return;
      }

      const list = Array.isArray(publicSuspects) ? publicSuspects : [];
      if (!list.length) {
        const p = document.createElement('p');
        p.className = 'muted public-suspects-state';
        p.textContent = 'Aún no hay sospechosos registrados.';
        body.appendChild(p);
        return;
      }

      const grid = document.createElement('div');
      grid.className = 'public-suspects-grid';

      for (const suspect of list) {
        const card = document.createElement('article');
        card.className = 'public-suspect-card';

        const cardHead = document.createElement('div');
        cardHead.className = 'public-suspect-head';

        const avatarWrap = document.createElement('div');
        avatarWrap.className = suspect.avatar
          ? 'public-suspect-avatar has-avatar'
          : 'public-suspect-avatar';

        const initialsSpan = document.createElement('span');
        initialsSpan.className = 'public-suspect-initials';
        initialsSpan.setAttribute('aria-hidden', 'true');
        initialsSpan.textContent = getInitials(suspect.nombre);
        avatarWrap.appendChild(initialsSpan);

        if (suspect.avatar) {
          const img = document.createElement('img');
          img.src = suspect.avatar;
          img.alt = `Retrato de ${suspect.nombre}`;
          img.width = 64;
          img.height = 64;
          img.loading = 'lazy';
          img.className = 'public-suspect-avatar-img';
          avatarWrap.appendChild(img);
        }

        const nameEl = document.createElement('h3');
        nameEl.className = 'public-suspect-name';
        nameEl.setAttribute('translate', 'no');
        nameEl.textContent = suspect.nombre;

        cardHead.append(avatarWrap, nameEl);

        const notesList = document.createElement('ul');
        notesList.className = 'public-suspect-notes';

        for (const motivo of suspect.motivos || []) {
          const li = document.createElement('li');
          li.className = 'public-suspect-note';
          li.textContent = motivo;
          notesList.appendChild(li);
        }

        card.append(cardHead, notesList);
        grid.appendChild(card);
      }

      body.appendChild(grid);
      bindBrokenImageFallback(body, '.public-suspect-avatar-img');
    }

    async function loadPublicSuspects(force = false) {
      if (publicSuspectsLoading) return;
      if (!force && publicSuspects) {
        renderBody();
      }
      publicSuspectsLoading = true;
      publicSuspectsError = '';
      renderBody();

      const res = await api.getPublicSuspects();
      publicSuspectsLoading = false;

      if (!res?.ok || !Array.isArray(res.suspects)) {
        publicSuspectsError = res?.error || 'No se pudo cargar la lista de sospechosos.';
        if (localState.activeTab === 'sospechosos' && panel.contains(body)) {
          renderBody();
        }
        return;
      }

      publicSuspects = res.suspects;
      if (localState.activeTab === 'sospechosos' && panel.contains(body)) {
        renderBody();
      }
    }

    renderBody();
    loadPublicSuspects(true);
  }

  function bindSuspectTickets(panel) {
    const pickersEl = panel.querySelector('[data-role="faction-pickers"]');
    const selectedBarEl = panel.querySelector('[data-role="ticket-selected-bar"]');
    const form = panel.querySelector('[data-role="ticket-form"]');
    const motivoInput = panel.querySelector('#ticket-motivo');
    const charCountEl = panel.querySelector('[data-role="ticket-char-count"]');
    const submitBtn = panel.querySelector('[data-role="ticket-submit"]');
    const feedbackEl = panel.querySelector('[data-role="ticket-feedback"]');
    const myCountEl = panel.querySelector('[data-role="my-tickets-count"]');
    const myListEl = panel.querySelector('[data-role="my-tickets-list"]');
    if (!pickersEl || !form || !motivoInput || !myListEl) return;

    function updateCharCount() {
      const len = motivoInput.value.trim().length;
      charCountEl.textContent = `${len} / 600`;
    }

    function setSubmitFeedback(text, isError = false) {
      ticketSubmitFeedback = { text, isError };
      feedbackEl.textContent = text;
      feedbackEl.className = isError ? 'inline-note is-error' : 'inline-note';
    }

    function renderSelectedBar() {
      const selected = ticketCandidates?.find((c) => c.id === selectedSuspectId) || null;
      if (!selected) {
        selectedBarEl.innerHTML =
          '<span class="muted small">Ningún sospechoso seleccionado todavía.</span>';
        return;
      }
      selectedBarEl.innerHTML = `
        <div class="ticket-selected-chip">
          ${renderAvatarTokenHtml(selected.avatar, selected.nombreVisible, 'ticket-mini-avatar')}
          <div class="ticket-selected-meta">
            <span class="muted small">Sospechoso seleccionado</span>
            <strong translate="no">${escapeHtml(selected.nombreVisible)}</strong>
          </div>
          <span class="faction-pill is-${escapeAttr(selected.faccion.toLowerCase())}">${escapeHtml(selected.faccion)}</span>
        </div>
      `;
      bindBrokenImageFallback(selectedBarEl, '.ticket-mini-avatar-img');
    }

    function renderPickers() {
      if (ticketsLoading && !ticketCandidates) {
        pickersEl.innerHTML = '<p class="muted small">Cargando retratos…</p>';
        return;
      }
      if (ticketsLoadError && !ticketCandidates) {
        pickersEl.innerHTML = `<p class="inline-note is-error">${escapeHtml(ticketsLoadError)}</p>`;
        return;
      }
      if (!ticketCandidates) {
        pickersEl.innerHTML = '';
        return;
      }

      pickersEl.innerHTML = FACTION_ORDER.map((faction) => {
        const members = ticketCandidates.filter((c) => c.faccion === faction);
        const isOpen = openFactionPickers.has(faction);
        return `
          <details class="faction-picker is-${escapeAttr(faction.toLowerCase())}" data-faction-picker="${escapeAttr(faction)}"${isOpen ? ' open' : ''}>
            <summary class="faction-picker-summary">
              <span>${escapeHtml(faction)}</span>
              <span class="mono small muted">${members.length}</span>
            </summary>
            <div class="portrait-picker-grid">
              ${members
                .map((member) => {
                  const selected = member.id === selectedSuspectId;
                  return `
                    <button
                      type="button"
                      class="portrait-pick-btn${selected ? ' is-selected' : ''}"
                      data-pick-suspect="${escapeAttr(member.id)}"
                      aria-pressed="${selected ? 'true' : 'false'}"
                      aria-label="Seleccionar a ${escapeAttr(member.nombreVisible)}"
                      title="${escapeAttr(member.nombreVisible)}"
                    >
                      ${renderAvatarTokenHtml(member.avatar, member.nombreVisible, 'portrait-pick-avatar')}
                    </button>
                  `;
                })
                .join('')}
            </div>
          </details>
        `;
      }).join('');

      bindBrokenImageFallback(pickersEl, '.portrait-pick-avatar-img');

      pickersEl.querySelectorAll('[data-faction-picker]').forEach((det) => {
        det.addEventListener('toggle', () => {
          const faction = det.dataset.factionPicker;
          if (det.open) openFactionPickers.add(faction);
          else openFactionPickers.delete(faction);
        });
      });
    }

    function renderMyTickets() {
      if (ticketsLoading && !myTickets) {
        myCountEl.textContent = '';
        myListEl.innerHTML = '<li class="muted small">Cargando tus tickets…</li>';
        return;
      }
      if (!myTickets) {
        myCountEl.textContent = '';
        myListEl.innerHTML = '';
        return;
      }

      myCountEl.textContent = `${myTickets.length}`;
      if (!myTickets.length) {
        myListEl.innerHTML =
          '<li class="ticket-empty muted small">Todavía no has enviado ningún ticket.</li>';
        return;
      }

      myListEl.innerHTML = myTickets
        .map(
          (t) => `
            <li class="ticket-card">
              <div class="ticket-card-head">
                <span class="ticket-folio mono">${escapeHtml(t.id)}</span>
                <time class="muted small mono" datetime="${escapeAttr(t.fecha)}">${escapeHtml(formatTicketDate(t.fecha))}</time>
              </div>
              <div class="ticket-card-suspect">
                ${renderAvatarTokenHtml(t.sospechosoAvatar, t.sospechosoNombre, 'ticket-mini-avatar')}
                <div class="ticket-card-suspect-meta">
                  <strong translate="no">${escapeHtml(t.sospechosoNombre)}</strong>
                  ${t.sospechosoFaccion ? `<span class="faction-pill is-${escapeAttr(t.sospechosoFaccion.toLowerCase())}">${escapeHtml(t.sospechosoFaccion)}</span>` : ''}
                </div>
              </div>
              <p class="ticket-card-reason">${escapeHtml(t.motivo)}</p>
            </li>
          `,
        )
        .join('');

      bindBrokenImageFallback(myListEl, '.ticket-mini-avatar-img');
    }

    async function loadTicketData() {
      if (ticketsLoading || (ticketCandidates && myTickets)) return;
      ticketsLoading = true;
      ticketsLoadError = '';
      renderPickers();
      renderMyTickets();

      const res = await api.getMyTickets();
      ticketsLoading = false;

      if (!res.ok) {
        ticketsLoadError = res.error || 'No se pudieron cargar los datos de tickets.';
        renderPickers();
        renderMyTickets();
        return;
      }

      ticketCandidates = Array.isArray(res.candidates) ? res.candidates : [];
      myTickets = Array.isArray(res.tickets) ? res.tickets : [];
      renderPickers();
      renderSelectedBar();
      renderMyTickets();
    }

    updateCharCount();
    setSubmitFeedback(ticketSubmitFeedback.text, ticketSubmitFeedback.isError);
    renderPickers();
    renderSelectedBar();
    renderMyTickets();
    loadTicketData();

    pickersEl.addEventListener('click', (ev) => {
      const btn = ev.target.closest('[data-pick-suspect]');
      if (!btn) return;
      const suspectId = btn.dataset.pickSuspect;
      if (!suspectId) return;
      selectedSuspectId = suspectId;
      pickersEl.querySelectorAll('[data-pick-suspect]').forEach((el) => {
        const isSelected = el.dataset.pickSuspect === selectedSuspectId;
        el.classList.toggle('is-selected', isSelected);
        el.setAttribute('aria-pressed', isSelected ? 'true' : 'false');
      });
      renderSelectedBar();
      if (ticketSubmitFeedback.isError) setSubmitFeedback('');
    });

    motivoInput.addEventListener('input', () => {
      ticketMotivoDraft = motivoInput.value;
      updateCharCount();
    });

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const motivo = motivoInput.value.trim();

      if (!selectedSuspectId) {
        setSubmitFeedback('Selecciona el retrato de un sospechoso antes de enviar.', true);
        return;
      }
      if (motivo.length < 10) {
        setSubmitFeedback('Describe los indicios con al menos 10 caracteres.', true);
        motivoInput.focus();
        return;
      }
      if (motivo.length > 600) {
        setSubmitFeedback('El motivo no puede superar los 600 caracteres.', true);
        motivoInput.focus();
        return;
      }

      setSubmitFeedback('');
      submitBtn.disabled = true;
      submitBtn.textContent = 'Enviando ticket…';

      const res = await api.submitTicket({ sospechoso: selectedSuspectId, motivo });
      submitBtn.disabled = false;
      submitBtn.textContent = 'Enviar ticket';

      if (!res.ok || !res.ticket) {
        setSubmitFeedback(res.error || 'No se pudo enviar el ticket.', true);
        return;
      }

      myTickets = [res.ticket, ...(myTickets || [])];
      publicSuspects = null;
      selectedSuspectId = '';
      ticketMotivoDraft = '';
      motivoInput.value = '';
      updateCharCount();
      renderPickers();
      renderSelectedBar();
      renderMyTickets();
      setSubmitFeedback(`Ticket registrado con folio ${res.ticket.id}.`);

      if (user.rol === 'staff' && staffTickets) {
        staffTickets = null;
        if (staffTicketsOpen) {
          reloadStaffTicketsUi?.();
        }
      }
    });
  }

  function bindProfileForm(panel) {
    const form = panel.querySelector('.profile-form');
    const input = panel.querySelector('#profile-name-input');
    const restoreBtn = panel.querySelector('[data-action="restore-name"]');
    const feedback = panel.querySelector('[data-role="profile-feedback"]');
    if (!form || !input || !restoreBtn || !feedback) return;

    let submitting = false;

    form.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      if (submitting) return;
      const rawValue = input.value;
      const next = rawValue.replace(/\s+/g, ' ').trim();
      if (!next) {
        feedback.textContent = 'Escribe un nombre visible para guardar.';
        feedback.className = 'inline-note is-error';
        input.focus();
        return;
      }

      submitting = true;
      let secretRes = null;
      try {
        if (typeof api.checkPerfilRegistro === 'function') {
          secretRes = await api.checkPerfilRegistro(rawValue);
        }
      } catch {
        secretRes = null;
      } finally {
        submitting = false;
      }

      if (secretRes?.ok && secretRes.unlocked === true) {
        input.value = displayName;
        feedback.textContent = typeof secretRes.message === 'string' ? secretRes.message : '';
        feedback.className = 'inline-note';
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
        const nextTab = btn.dataset.tab;
        if (nextTab === 'boletin') {
          const now = Date.now();
          if (boletinLastClickAt && now - boletinLastClickAt > 3000) {
            boletinClickCount = 0;
          }
          boletinClickCount += 1;
          boletinLastClickAt = now;
          if (boletinClickCount === 5) {
            boletinClickCount = 0;
            boletinLastClickAt = 0;
            if (localState.activeTab !== 'boletin') {
              localState.activeTab = 'boletin';
              selectedItemId = null;
              persistLocal();
              render();
            }
            openBoletinCodeModal();
            return;
          }
        } else {
          boletinClickCount = 0;
          boletinLastClickAt = 0;
        }

        if (localState.activeTab === nextTab) return;
        localState.activeTab = nextTab;
        selectedItemId = null;
        persistLocal();
        render();
      });
    });

    bindIndexClicks();
    if (user.rol === 'staff') {
      bindStaffPasswords();
      bindStaffTickets();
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
                <span class="muted staff-password-meta">${escapeHtml(acc.faccion)}${acc.rol === 'staff' ? ' · staff' : ''}${acc.excludeFromTickets ? ' · <span class="password-status is-pending">Pruebas</span>' : ''}</span>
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

  function bindStaffTickets() {
    const details = root.querySelector('[data-role="staff-tickets"]');
    if (!details) return;

    const countEl = details.querySelector('[data-role="staff-tickets-count"]');
    const factionSelect = details.querySelector('[data-role="staff-tickets-faction"]');
    const filterInput = details.querySelector('[data-role="staff-tickets-filter"]');
    const refreshBtn = details.querySelector('[data-action="refresh-staff-tickets"]');
    const feedbackEl = details.querySelector('[data-role="staff-tickets-feedback"]');
    const listEl = details.querySelector('[data-role="staff-tickets-list"]');

    details.open = staffTicketsOpen;
    factionSelect.value = staffTicketsFaction;
    filterInput.value = staffTicketsQuery;

    function setFeedback(text, isError = false) {
      staffTicketsFeedback = { text, isError };
      feedbackEl.textContent = text;
      feedbackEl.className = isError ? 'inline-note small is-error' : 'inline-note small';
    }

    function renderStaffTicketsList() {
      if (staffTicketsLoading) {
        listEl.innerHTML = '<li class="staff-passwords-empty muted small">Cargando tickets…</li>';
        return;
      }
      if (!staffTickets) {
        countEl.textContent = '';
        listEl.innerHTML = '';
        return;
      }

      countEl.textContent = `${staffTickets.length}`;

      const query = staffTicketsQuery.trim().toLowerCase();
      const filtered = staffTickets.filter((t) => {
        if (
          staffTicketsFaction &&
          t.sospechosoFaccion !== staffTicketsFaction &&
          t.faccion !== staffTicketsFaction
        ) {
          return false;
        }
        if (!query) return true;
        return (
          t.id.toLowerCase().includes(query) ||
          t.usuario.toLowerCase().includes(query) ||
          t.remitenteNombre.toLowerCase().includes(query) ||
          t.sospechosoNombre.toLowerCase().includes(query) ||
          t.sospechoso.toLowerCase().includes(query) ||
          t.motivo.toLowerCase().includes(query)
        );
      });

      if (!filtered.length) {
        listEl.innerHTML =
          '<li class="staff-passwords-empty muted small">No hay tickets que coincidan con el filtro.</li>';
        return;
      }

      listEl.innerHTML = filtered
        .map(
          (t) => `
            <li class="staff-ticket-row">
              <div class="staff-ticket-head">
                <span class="ticket-folio mono">${escapeHtml(t.id)}</span>
                <time class="muted mono staff-ticket-date" datetime="${escapeAttr(t.fecha)}">${escapeHtml(formatTicketDate(t.fecha))}</time>
              </div>
              <div class="staff-ticket-sender">
                <span class="muted">Remitente:</span>
                <span class="mono" translate="no">${escapeHtml(t.usuario)}</span>
                ${t.faccion ? `<span class="faction-pill is-${escapeAttr(t.faccion.toLowerCase())}">${escapeHtml(t.faccion)}</span>` : ''}
              </div>
              <div class="staff-ticket-suspect">
                ${renderAvatarTokenHtml(t.sospechosoAvatar, t.sospechosoNombre, 'ticket-mini-avatar')}
                <div class="staff-ticket-suspect-meta">
                  <span class="muted">Sospechoso:</span>
                  <strong translate="no">${escapeHtml(t.sospechosoNombre)}</strong>
                  ${t.sospechosoFaccion ? `<span class="muted">(${escapeHtml(t.sospechosoFaccion)})</span>` : ''}
                </div>
              </div>
              <p class="staff-ticket-reason">${escapeHtml(t.motivo)}</p>
            </li>
          `,
        )
        .join('');

      bindBrokenImageFallback(listEl, '.ticket-mini-avatar-img');
    }

    async function loadStaffTickets(force = false) {
      if (staffTicketsLoading || (!force && staffTickets)) return;
      staffTicketsLoading = true;
      refreshBtn.disabled = true;
      setFeedback('');
      renderStaffTicketsList();

      const res = await api.getStaffTickets();
      staffTicketsLoading = false;
      refreshBtn.disabled = false;

      if (!res.ok || !Array.isArray(res.tickets)) {
        setFeedback(res.error || 'No se pudo cargar la bandeja de tickets.', true);
        renderStaffTicketsList();
        return;
      }

      staffTickets = res.tickets;
      renderStaffTicketsList();
    }

    setFeedback(staffTicketsFeedback.text, staffTicketsFeedback.isError);
    renderStaffTicketsList();
    reloadStaffTicketsUi = () => loadStaffTickets(true);

    details.addEventListener('toggle', () => {
      staffTicketsOpen = details.open;
      if (details.open && !staffTickets) {
        loadStaffTickets(false);
      }
    });

    factionSelect.addEventListener('change', () => {
      staffTicketsFaction = factionSelect.value;
      renderStaffTicketsList();
    });

    filterInput.addEventListener('input', () => {
      staffTicketsQuery = filterInput.value;
      renderStaffTicketsList();
    });

    refreshBtn.addEventListener('click', () => {
      loadStaffTickets(true);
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

  async function openBoletinCodeModal() {
    if (boletinCodeLoading || document.querySelector('[data-role="boletin-code-modal"]')) return;
    boletinCodeLoading = true;
    const res = await api.getBoletinCode();
    boletinCodeLoading = false;
    if (!res?.ok || !res.code) return;

    const prevFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'akasha-modal-backdrop';
    backdrop.dataset.role = 'boletin-code-modal';

    const card = document.createElement('div');
    card.className = 'akasha-modal-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'boletin-code-title');

    const title = document.createElement('h2');
    title.id = 'boletin-code-title';
    title.className = 'akasha-modal-title';
    title.textContent = res.message || '';

    const codeBlock = document.createElement('pre');
    codeBlock.className = 'boletin-code-block';
    codeBlock.tabIndex = 0;
    codeBlock.textContent = res.code;

    const actions = document.createElement('div');
    actions.className = 'akasha-modal-actions';

    const copyBtn = document.createElement('button');
    copyBtn.type = 'button';
    copyBtn.className = 'btn-secondary btn-compact';
    copyBtn.textContent = 'Copiar código';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-primary btn-compact';
    closeBtn.textContent = 'Cerrar';

    function closeModal() {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      if (prevFocus && typeof prevFocus.focus === 'function') {
        prevFocus.focus();
      }
    }

    function onKeyDown(ev) {
      if (ev.key === 'Escape') closeModal();
    }

    copyBtn.addEventListener('click', async () => {
      let copied = false;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(res.code);
          copied = true;
        }
      } catch {
        copied = false;
      }
      if (!copied) {
        const ta = document.createElement('textarea');
        ta.value = res.code;
        ta.setAttribute('readonly', '');
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        try {
          copied = document.execCommand('copy');
        } catch {
          copied = false;
        }
        ta.remove();
      }
      copyBtn.textContent = copied ? 'Copiado' : 'No se pudo copiar';
      window.setTimeout(() => {
        if (document.body.contains(copyBtn)) copyBtn.textContent = 'Copiar código';
      }, 1800);
    });

    closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', onKeyDown);

    actions.append(copyBtn, closeBtn);
    card.append(title, codeBlock, actions);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
    closeBtn.focus();
  }

  async function openPerfilMuestraModal() {
    if (perfilMuestraLoading || document.querySelector('[data-role="perfil-muestra-modal"]')) return;
    perfilMuestraLoading = true;
    const res = await api.getPerfilMuestra();
    perfilMuestraLoading = false;
    if (!res?.ok || !Array.isArray(res.swatches) || res.swatches.length < 2) return;

    const prevFocus = document.activeElement;
    const backdrop = document.createElement('div');
    backdrop.className = 'akasha-modal-backdrop';
    backdrop.dataset.role = 'perfil-muestra-modal';

    const card = document.createElement('div');
    card.className = 'akasha-modal-card';
    card.setAttribute('role', 'dialog');
    card.setAttribute('aria-modal', 'true');
    card.setAttribute('aria-labelledby', 'perfil-muestra-title');

    const title = document.createElement('h2');
    title.id = 'perfil-muestra-title';
    title.className = 'akasha-modal-title';
    title.textContent = res.message || '';

    const stage = document.createElement('div');
    stage.className = 'perfil-swatch-stage';

    res.swatches.slice(0, 2).forEach((src, idx) => {
      const img = document.createElement('img');
      img.className = 'perfil-swatch-img';
      img.src = src;
      img.alt = `Muestra ${idx + 1}`;
      img.width = 120;
      img.height = 120;
      stage.appendChild(img);
    });

    const actions = document.createElement('div');
    actions.className = 'akasha-modal-actions';

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'btn-primary btn-compact';
    closeBtn.textContent = 'Cerrar';

    function closeModal() {
      document.removeEventListener('keydown', onKeyDown);
      backdrop.remove();
      if (prevFocus && typeof prevFocus.focus === 'function') {
        prevFocus.focus();
      }
    }

    function onKeyDown(ev) {
      if (ev.key === 'Escape') closeModal();
    }

    closeBtn.addEventListener('click', closeModal);
    backdrop.addEventListener('click', (ev) => {
      if (ev.target === backdrop) closeModal();
    });
    document.addEventListener('keydown', onKeyDown);

    actions.append(closeBtn);
    card.append(title, stage, actions);
    backdrop.appendChild(card);
    document.body.appendChild(backdrop);
    closeBtn.focus();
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
      <details class="staff-tickets" data-role="staff-tickets">
        <summary class="staff-passwords-summary">
          <span>Bandeja de tickets</span>
          <span class="mono small" data-role="staff-tickets-count"></span>
        </summary>
        <div class="staff-passwords-body">
          <div class="staff-tickets-filters">
            <select
              class="staff-tickets-select"
              data-role="staff-tickets-faction"
              aria-label="Filtrar por facción"
            >
              <option value="">Todas las facciones</option>
              <option value="Fireflies">Fireflies</option>
              <option value="Lumoni">Lumoni</option>
              <option value="Lostwings">Lostwings</option>
            </select>
            <input
              type="search"
              class="staff-passwords-filter"
              data-role="staff-tickets-filter"
              aria-label="Filtrar por sospechoso o remitente"
              placeholder="Buscar sospechoso o remitente…"
            />
            <button type="button" class="btn-secondary btn-compact" data-action="refresh-staff-tickets">
              Actualizar
            </button>
          </div>
          <p class="inline-note small" data-role="staff-tickets-feedback" aria-live="polite"></p>
          <ul class="staff-tickets-list" data-role="staff-tickets-list"></ul>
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

function renderAvatarTokenHtml(avatar, displayName, baseClass) {
  return `
    <span class="${baseClass}${avatar ? ' has-avatar' : ''}">
      <span class="${baseClass}-initials" aria-hidden="true">${escapeHtml(getInitials(displayName))}</span>
      ${
        avatar
          ? `<img
              src="${escapeAttr(avatar)}"
              alt="${escapeAttr(displayName)}"
              loading="lazy"
              class="${baseClass}-img"
            />`
          : ''
      }
    </span>
  `;
}

function formatTicketDate(iso) {
  const ts = Date.parse(iso);
  if (!Number.isFinite(ts)) return iso || '';
  try {
    return new Intl.DateTimeFormat('es-MX', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    }).format(new Date(ts));
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  }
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
