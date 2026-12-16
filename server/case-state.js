import { isStaff, readServerData } from './lib.js';

export function buildCaseState(session, nowMs = Date.now()) {
  const { subphases } = readServerData('subphases.json');
  const staff = isStaff(session);

  const unlockedSubphases = [];
  const boletin = [];
  const evidencias = [];
  const sospechosos = [];
  const staffAheadSubphases = [];
  let nextScheduled = null;

  for (const sp of subphases) {
    const isFutureByCalendar = Boolean(sp.releaseAt && Date.parse(sp.releaseAt) > nowMs);
    if (staff && isFutureByCalendar) {
      staffAheadSubphases.push({ id: sp.id, titulo: sp.titulo, releaseAt: sp.releaseAt });
    }

    if (staff || !isFutureByCalendar) {
      unlockedSubphases.push({ id: sp.id, titulo: sp.titulo });
      boletin.push(...(sp.boletin || []).map((b) => ({ ...b, subfaseId: sp.id })));
      const visibleEvidencias = staff
        ? sp.evidencias || []
        : (sp.evidencias || []).filter((e) => !e.hidden);
      evidencias.push(...visibleEvidencias.map((e) => ({ ...e, subfaseId: sp.id })));
      sospechosos.push(...(sp.sospechosos || []).map((s) => ({ ...s, subfaseId: sp.id })));
    } else if (!nextScheduled) {
      nextScheduled = {
        id: sp.id,
        titulo: sp.titulo,
        releaseAt: sp.releaseAt,
      };
    }
  }

  const state = {
    totalSubphases: subphases.length,
    unlockedSubphases,
    nextScheduled,
    boletin,
    evidencias,
    sospechosos,
  };

  if (staff) {
    state.staffAheadSubphases = staffAheadSubphases;
  }

  return state;
}
