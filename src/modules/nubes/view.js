const TYPE_LABELS = {
  pista: 'Pista',
  objeto: 'Objeto',
  sospechoso: 'Sospechoso',
};

const QUICK_LABELS = ['', 'pertenece a', 'contradice', 'ubica en', 'confirma'];

export function buildNodesFromCase(caseState) {
  const nodes = [];
  for (const ev of caseState.evidencias || []) {
    nodes.push({
      id: ev.id,
      type: ev.tipoNodo === 'objeto' ? 'objeto' : 'pista',
      title: ev.titulo,
      subtitle: ev.etiqueta || '',
    });
  }
  for (const s of caseState.sospechosos || []) {
    nodes.push({
      id: s.id,
      type: 'sospechoso',
      title: s.nombre,
      subtitle: s.area || '',
    });
  }
  return nodes;
}

function getDefaultPosition(index, type) {
  const col = type === 'pista' ? 0 : type === 'objeto' ? 1 : 2;
  const row = Math.floor(index / 3);
  return {
    x: 40 + col * 240 + (row % 2) * 18,
    y: 36 + row * 124,
  };
}

export function renderNubes(container, { caseState, graphState, onChange }) {
  const nodes = buildNodesFromCase(caseState);
  const positions = { ...(graphState.positions || {}) };
  let edges = [...(graphState.edges || [])];

  nodes.forEach((n, idx) => {
    if (!positions[n.id]) {
      positions[n.id] = getDefaultPosition(idx, n.type);
    }
  });

  let selectedSourceId = null;
  let zoom = 1;
  let pan = { x: 0, y: 0 };
  let edgeLabelDraft = '';

  function persist() {
    onChange({ positions: { ...positions }, edges: [...edges] });
  }

  function addEdge(fromId, toId, label) {
    if (!fromId || !toId || fromId === toId) return;
    const exists = edges.some(
      (e) =>
        (e.from === fromId && e.to === toId) ||
        (e.from === toId && e.to === fromId),
    );
    if (exists) return;
    edges.push({
      id: `${fromId}__${toId}__${Date.now().toString(36)}`,
      from: fromId,
      to: toId,
      label: String(label || '').trim().slice(0, 40),
    });
    persist();
  }

  function removeEdge(edgeId) {
    edges = edges.filter((e) => e.id !== edgeId);
    persist();
  }

  container.innerHTML = `
    <div class="nubes-wrap">
      <div class="section-head nubes-head">
        <div>
          <h2>Nubes de decisión</h2>
          <p class="muted">Asocia pistas, objetos y sospechosos libremente. Los enlaces se guardan en tu navegador sin calificarse mientras exploras.</p>
        </div>
        <div class="nubes-legend" aria-label="Tipos de nodo">
          <span class="node-pill is-pista">Pista</span>
          <span class="node-pill is-objeto">Objeto</span>
          <span class="node-pill is-sospechoso">Sospechoso</span>
        </div>
      </div>

      <div class="nubes-connect-bar">
        <div class="field-inline">
          <label for="edge-label-input">Etiqueta del enlace (opcional)</label>
          <input id="edge-label-input" type="text" maxlength="40" list="akasha-edge-labels" autocomplete="off" placeholder="Ej. pertenece a, contradice…" />
          <datalist id="akasha-edge-labels">
            ${QUICK_LABELS.filter(Boolean)
              .map((l) => `<option value="${l}"></option>`)
              .join('')}
          </datalist>
        </div>
        <p class="inline-note" data-role="connect-hint" aria-live="polite">
          Selecciona un nodo origen y luego un nodo destino para crear un enlace.
        </p>
        <div class="canvas-zoom-controls">
          <button type="button" class="btn-secondary" data-zoom="out" aria-label="Alejar lienzo">Alejar</button>
          <button type="button" class="btn-secondary" data-zoom="reset">Restablecer vista</button>
          <button type="button" class="btn-secondary" data-zoom="in" aria-label="Acercar lienzo">Acercar</button>
        </div>
      </div>

      <!-- Desktop interactive canvas -->
      <div class="nubes-canvas-shell" aria-label="Lienzo interactivo de nubes de decisión">
        <div class="nubes-viewport" data-role="viewport">
          <svg class="nubes-svg" data-role="svg" aria-hidden="true"></svg>
          <div class="nubes-nodes-layer" data-role="nodes-layer"></div>
        </div>
      </div>

      <!-- Mobile touch-friendly card flow -->
      <div class="nubes-mobile-list" data-role="mobile-list" aria-label="Lista táctil de nodos y asociaciones"></div>

      <div class="nubes-edges-panel">
        <h3>Enlaces guardados (<span data-role="edge-count">0</span>)</h3>
        <ul class="edges-list" data-role="edges-list"></ul>
      </div>
    </div>
  `;

  const viewport = container.querySelector('[data-role="viewport"]');
  const svgEl = container.querySelector('[data-role="svg"]');
  const nodesLayer = container.querySelector('[data-role="nodes-layer"]');
  const mobileList = container.querySelector('[data-role="mobile-list"]');
  const edgesList = container.querySelector('[data-role="edges-list"]');
  const edgeCount = container.querySelector('[data-role="edge-count"]');
  const connectHint = container.querySelector('[data-role="connect-hint"]');
  const labelInput = container.querySelector('#edge-label-input');

  labelInput.addEventListener('input', () => {
    edgeLabelDraft = labelInput.value;
  });

  function updateTransform() {
    viewport.style.transform = `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`;
  }

  function renderSvgEdges() {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const lines = [];
    for (const edge of edges) {
      if (!nodeMap.has(edge.from) || !nodeMap.has(edge.to)) continue;
      const p1 = positions[edge.from];
      const p2 = positions[edge.to];
      if (!p1 || !p2) continue;
      const x1 = p1.x + 95;
      const y1 = p1.y + 38;
      const x2 = p2.x + 95;
      const y2 = p2.y + 38;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      lines.push(`
        <g class="edge-group" data-edge-id="${escapeAttr(edge.id)}">
          <line class="edge-hit" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />
          <line class="edge-line" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" />
          ${
            edge.label
              ? `<text class="edge-label" x="${mx}" y="${my - 6}" text-anchor="middle">${escapeHtml(edge.label)}</text>`
              : ''
          }
        </g>
      `);
    }
    svgEl.setAttribute('viewBox', '0 0 1200 760');
    svgEl.innerHTML = lines.join('');
  }

  function updateHint() {
    if (!selectedSourceId) {
      connectHint.textContent = 'Selecciona un nodo origen y luego un nodo destino para crear un enlace.';
      return;
    }
    const src = nodes.find((n) => n.id === selectedSourceId);
    connectHint.textContent = src
      ? `Origen activo: «${src.title}». Ahora selecciona un nodo destino o pulsa de nuevo para cancelar.`
      : 'Selecciona un nodo destino.';
  }

  function renderEdgesList() {
    const nodeMap = new Map(nodes.map((n) => [n.id, n]));
    const visibleEdges = edges.filter((e) => nodeMap.has(e.from) && nodeMap.has(e.to));
    edgeCount.textContent = String(visibleEdges.length);

    if (visibleEdges.length === 0) {
      edgesList.innerHTML = '<li class="muted">Todavía no has trazado enlaces en el tablero.</li>';
      return;
    }

    edgesList.innerHTML = visibleEdges
      .map((e) => {
        const a = nodeMap.get(e.from);
        const b = nodeMap.get(e.to);
        return `
          <li class="edge-row">
            <span class="edge-row-text">
              <strong>${escapeHtml(a.title)}</strong>
              ${e.label ? `<span class="edge-tag">${escapeHtml(e.label)}</span>` : '<span class="edge-tag">enlazado con</span>'}
              <strong>${escapeHtml(b.title)}</strong>
            </span>
            <button type="button" class="btn-link is-danger" data-remove-edge="${escapeAttr(e.id)}" aria-label="Quitar enlace entre ${escapeAttr(a.title)} y ${escapeAttr(b.title)}">
              Quitar
            </button>
          </li>
        `;
      })
      .join('');
  }

  function renderDesktopNodes() {
    nodesLayer.innerHTML = nodes
      .map((n) => {
        const pos = positions[n.id];
        const isSource = selectedSourceId === n.id;
        return `
          <div
            class="cloud-node is-${n.type} ${isSource ? 'is-selected' : ''}"
            data-node-id="${escapeAttr(n.id)}"
            style="transform: translate(${pos.x}px, ${pos.y}px)"
          >
            <div class="cloud-node-top">
              <span class="node-pill is-${n.type}">${TYPE_LABELS[n.type]}</span>
              <button
                type="button"
                class="node-connect-btn"
                data-pick-node="${escapeAttr(n.id)}"
                aria-pressed="${isSource}"
              >
                ${isSource ? 'Origen' : selectedSourceId ? 'Conectar aquí' : 'Enlazar'}
              </button>
            </div>
            <p class="cloud-node-title">${escapeHtml(n.title)}</p>
            ${n.subtitle ? `<p class="cloud-node-sub">${escapeHtml(n.subtitle)}</p>` : ''}
          </div>
        `;
      })
      .join('');
  }

  function renderMobileCards() {
    mobileList.innerHTML = nodes
      .map((n) => {
        const isSource = selectedSourceId === n.id;
        const count = edges.filter((e) => e.from === n.id || e.to === n.id).length;
        return `
          <article class="mobile-node-card is-${n.type} ${isSource ? 'is-selected' : ''}">
            <div class="mobile-node-meta">
              <span class="node-pill is-${n.type}">${TYPE_LABELS[n.type]}</span>
              <span class="muted">${count} ${count === 1 ? 'enlace' : 'enlaces'}</span>
            </div>
            <h4>${escapeHtml(n.title)}</h4>
            ${n.subtitle ? `<p class="muted">${escapeHtml(n.subtitle)}</p>` : ''}
            <button
              type="button"
              class="${isSource ? 'btn-primary' : 'btn-secondary'}"
              data-pick-node="${escapeAttr(n.id)}"
              aria-pressed="${isSource}"
            >
              ${
                isSource
                  ? 'Cancelar origen seleccionado'
                  : selectedSourceId
                    ? 'Conectar como destino'
                    : 'Elegir como origen'
              }
            </button>
          </article>
        `;
      })
      .join('');
  }

  function renderAll() {
    updateTransform();
    renderDesktopNodes();
    renderSvgEdges();
    renderMobileCards();
    renderEdgesList();
    updateHint();
  }

  // Pointer drag for desktop nodes
  let dragging = null;
  nodesLayer.addEventListener('pointerdown', (ev) => {
    if (ev.target.closest('button')) return;
    const card = ev.target.closest('.cloud-node');
    if (!card) return;
    const id = card.dataset.nodeId;
    const pos = positions[id];
    if (!pos) return;
    dragging = {
      id,
      card,
      startX: ev.clientX,
      startY: ev.clientY,
      origX: pos.x,
      origY: pos.y,
    };
    card.setPointerCapture(ev.pointerId);
    document.body.classList.add('is-dragging');
  });

  nodesLayer.addEventListener('pointermove', (ev) => {
    if (!dragging) return;
    const dx = (ev.clientX - dragging.startX) / zoom;
    const dy = (ev.clientY - dragging.startY) / zoom;
    const nx = Math.max(8, Math.min(960, Math.round(dragging.origX + dx)));
    const ny = Math.max(8, Math.min(640, Math.round(dragging.origY + dy)));
    positions[dragging.id] = { x: nx, y: ny };
    dragging.card.style.transform = `translate(${nx}px, ${ny}px)`;
    renderSvgEdges();
  });

  function stopDrag() {
    if (!dragging) return;
    dragging = null;
    document.body.classList.remove('is-dragging');
    persist();
  }
  nodesLayer.addEventListener('pointerup', stopDrag);
  nodesLayer.addEventListener('pointercancel', stopDrag);

  container.addEventListener('click', (ev) => {
    const pick = ev.target.closest('[data-pick-node]');
    if (pick) {
      const id = pick.dataset.pickNode;
      if (!selectedSourceId) {
        selectedSourceId = id;
      } else if (selectedSourceId === id) {
        selectedSourceId = null;
      } else {
        addEdge(selectedSourceId, id, edgeLabelDraft);
        selectedSourceId = null;
      }
      renderAll();
      return;
    }

    const rem = ev.target.closest('[data-remove-edge]');
    if (rem) {
      removeEdge(rem.dataset.removeEdge);
      renderAll();
      return;
    }

    const z = ev.target.closest('[data-zoom]');
    if (z) {
      const action = z.dataset.zoom;
      if (action === 'in') zoom = Math.min(1.5, Number((zoom + 0.15).toFixed(2)));
      else if (action === 'out') zoom = Math.max(0.65, Number((zoom - 0.15).toFixed(2)));
      else {
        zoom = 1;
        pan = { x: 0, y: 0 };
      }
      updateTransform();
    }
  });

  renderAll();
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
