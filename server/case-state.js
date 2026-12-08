import { isStaff, parseCookies, readServerData, verifyToken } from './lib.js';

export function getUnlockedIds(req, session, subphases) {
  const usuario = session.usuario;
  const staff = isStaff(session);
  const cookies = parseCookies(req);
  const progress = verifyToken(cookies.akasha_progress);
  const fromCookie =
    progress && progress.usuario === usuario && Array.isArray(progress.unlocked)
      ? new Set(progress.unlocked)
      : new Set();

  const now = Date.now();
  for (const sp of subphases) {
    const released = staff || !sp.releaseAt || Date.parse(sp.releaseAt) <= now;
    if (!sp.unlockKey && released) {
      fromCookie.add(sp.id);
    }
  }
  return fromCookie;
}

export function getClosureCooldownSeconds(req, usuario) {
  const cookies = parseCookies(req);
  const cd = verifyToken(cookies.akasha_close_cd);
  if (!cd || cd.usuario !== usuario || typeof cd.until !== 'number') return 0;
  const diff = cd.until - Date.now();
  return diff > 0 ? Math.ceil(diff / 1000) : 0;
}

export function buildCaseState(req, session, overrideUnlockedSet = null) {
  const { subphases } = readServerData('subphases.json');
  const closure = readServerData('closure.json');
  const staff = isStaff(session);
  const unlockedSet = overrideUnlockedSet || getUnlockedIds(req, session, subphases);
  const now = Date.now();

  const unlockedSubphases = [];
  const boletin = [];
  const evidencias = [];
  const sospechosos = [];
  const staffAheadSubphases = [];
  let nextLocked = null;

  for (const sp of subphases) {
    const isFutureByCalendar = Boolean(sp.releaseAt && Date.parse(sp.releaseAt) > now);
    if (staff && isFutureByCalendar) {
      staffAheadSubphases.push({ id: sp.id, titulo: sp.titulo, releaseAt: sp.releaseAt });
    }

    if (unlockedSet.has(sp.id)) {
      unlockedSubphases.push({ id: sp.id, titulo: sp.titulo });
      boletin.push(...(sp.boletin || []).map((b) => ({ ...b, subfaseId: sp.id })));
      evidencias.push(...(sp.evidencias || []).map((e) => ({ ...e, subfaseId: sp.id })));
      sospechosos.push(...(sp.sospechosos || []).map((s) => ({ ...s, subfaseId: sp.id })));
    } else if (!nextLocked) {
      const releasedNow = staff || !isFutureByCalendar;
      nextLocked = {
        id: sp.id,
        titulo: sp.titulo,
        hint: sp.hint || null,
        releaseAt: sp.releaseAt || null,
        releasedNow,
      };
    }
  }

  const state = {
    totalSubphases: subphases.length,
    unlockedSubphases,
    nextLocked,
    allUnlocked: unlockedSubphases.length === subphases.length,
    boletin,
    evidencias,
    sospechosos,
    closureMeta: {
      requiredNodeCount: (closure.requiredNodeIds || []).length,
      cooldownSeconds: closure.cooldownSeconds || 45,
      cooldownRemainingSeconds: getClosureCooldownSeconds(req, session.usuario),
    },
  };

  if (staff) {
    state.staffAheadSubphases = staffAheadSubphases;
  }

  return state;
}
