const SCHEMA_VERSION = 1;

function storageKey(usuario) {
  return `akasha:v${SCHEMA_VERSION}:${usuario}`;
}

export function defaultLocalState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    activeTab: 'boletin',
    graph: {
      positions: {},
      edges: [],
    },
    ticket: null,
  };
}

export function loadLocalProgress(usuario) {
  if (!usuario) return defaultLocalState();
  try {
    const raw = localStorage.getItem(storageKey(usuario));
    if (!raw) return defaultLocalState();
    return sanitizeState(JSON.parse(raw));
  } catch {
    return defaultLocalState();
  }
}

export function saveLocalProgress(usuario, state) {
  if (!usuario) return;
  try {
    const clean = sanitizeState(state);
    localStorage.setItem(storageKey(usuario), JSON.stringify(clean));
  } catch {
    // Ignore quota errors cleanly without crashing UI
  }
}

export function exportCompactBackup(usuario, state) {
  const clean = sanitizeState(state);
  return JSON.stringify({
    schemaVersion: SCHEMA_VERSION,
    usuario,
    exportedAt: new Date().toISOString(),
    data: clean,
  });
}

export function parseImportedBackup(rawText, expectedUsuario) {
  let parsed;
  try {
    parsed = JSON.parse(String(rawText || '').trim());
  } catch {
    return { ok: false, error: 'El bloque pegado no es un JSON válido.' };
  }
  if (!parsed || parsed.schemaVersion !== SCHEMA_VERSION || typeof parsed.data !== 'object') {
    return {
      ok: false,
      error: `Versión de respaldo no compatible (se esperaba esquema v${SCHEMA_VERSION}).`,
    };
  }
  if (parsed.usuario && expectedUsuario && parsed.usuario !== expectedUsuario) {
    return {
      ok: false,
      error: `Este respaldo pertenece a ${parsed.usuario} y la sesión activa es ${expectedUsuario}.`,
    };
  }
  return { ok: true, state: sanitizeState(parsed.data) };
}

function sanitizeState(raw) {
  const base = defaultLocalState();
  if (!raw || typeof raw !== 'object') return base;

  const validTabs = new Set(['boletin', 'evidencias', 'sospechosos', 'nubes', 'decodificador']);
  if (validTabs.has(raw.activeTab)) base.activeTab = raw.activeTab;

  if (raw.graph && typeof raw.graph === 'object') {
    if (raw.graph.positions && typeof raw.graph.positions === 'object') {
      for (const [id, pos] of Object.entries(raw.graph.positions)) {
        if (pos && Number.isFinite(pos.x) && Number.isFinite(pos.y)) {
          base.graph.positions[id] = { x: Math.round(pos.x), y: Math.round(pos.y) };
        }
      }
    }
    if (Array.isArray(raw.graph.edges)) {
      base.graph.edges = raw.graph.edges
        .filter((e) => e && typeof e.id === 'string' && typeof e.from === 'string' && typeof e.to === 'string')
        .slice(0, 200)
        .map((e) => ({
          id: e.id,
          from: e.from,
          to: e.to,
          label: typeof e.label === 'string' ? e.label.slice(0, 40) : '',
        }));
    }
  }

  if (raw.ticket && typeof raw.ticket === 'object' && typeof raw.ticket.code === 'string') {
    base.ticket = raw.ticket;
  }

  return base;
}
