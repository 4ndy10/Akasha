const SCHEMA_VERSION = 1;
const VALID_TABS = new Set(['boletin', 'evidencias', 'sospechosos', 'tickets', 'decodificador', 'perfil']);
const MAX_DISPLAY_NAME_LENGTH = 60;

function storageKey(usuario) {
  return `akasha:v${SCHEMA_VERSION}:${usuario}`;
}

export function profileStorageKey(usuario) {
  return `akasha:profile:${usuario}`;
}

export function defaultLocalState() {
  return {
    schemaVersion: SCHEMA_VERSION,
    activeTab: 'boletin',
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

export function loadProfileName(usuario, fallbackName = '') {
  if (!usuario) return fallbackName;
  try {
    const raw = localStorage.getItem(profileStorageKey(usuario));
    if (!raw) return fallbackName;
    const parsed = JSON.parse(raw);
    const clean = normalizeDisplayName(parsed?.nombreVisible);
    return clean || fallbackName;
  } catch {
    return fallbackName;
  }
}

export function saveProfileName(usuario, nombreVisible) {
  const clean = normalizeDisplayName(nombreVisible);
  if (!usuario || !clean) return clean;
  try {
    localStorage.setItem(profileStorageKey(usuario), JSON.stringify({ nombreVisible: clean }));
  } catch {
    // Ignore quota errors cleanly without crashing UI
  }
  return clean;
}

export function clearProfileName(usuario) {
  if (!usuario) return;
  try {
    localStorage.removeItem(profileStorageKey(usuario));
  } catch {
    // Ignore storage errors cleanly
  }
}

function normalizeDisplayName(value) {
  return String(value || '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, MAX_DISPLAY_NAME_LENGTH);
}

function sanitizeState(raw) {
  const base = defaultLocalState();
  if (!raw || typeof raw !== 'object') return base;
  if (VALID_TABS.has(raw.activeTab)) base.activeTab = raw.activeTab;
  return base;
}
