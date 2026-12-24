import {
  SESSION_MAX_AGE_SECONDS,
  appendSetCookie,
  parseCookies,
  readServerData,
  serializeCookie,
  signToken,
  verifyToken,
} from '../lib.js';

export const CONSOLA_PROGRESS_COOKIE = 'akasha_consola_prog';

export function getValidPhaseIds(meta) {
  const ids = new Set();
  const modules = Array.isArray(meta?.consoleConfig?.modules) ? meta.consoleConfig.modules : [];
  for (const mod of modules) {
    for (const ph of Array.isArray(mod?.phases) ? mod.phases : []) {
      if (ph?.id) ids.add(String(ph.id));
    }
  }
  return ids;
}

export function signConsolaProgress(usuario, doneIds = []) {
  const cleanDone = [...new Set((Array.isArray(doneIds) ? doneIds : []).map(String).filter(Boolean))];
  return signToken({ u: String(usuario), done: cleanDone }, SESSION_MAX_AGE_SECONDS);
}

export function readConsolaProgress(req, session, meta = null) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[CONSOLA_PROGRESS_COOKIE]);
  if (!payload || payload.u !== session?.usuario || !Array.isArray(payload.done)) {
    return new Set();
  }
  const validIds = meta ? getValidPhaseIds(meta) : null;
  const out = new Set();
  for (const rawId of payload.done) {
    const id = String(rawId || '').trim();
    if (!id) continue;
    if (validIds && !validIds.has(id)) continue;
    out.add(id);
  }
  return out;
}

export function writeConsolaProgress(res, req, session, doneIds) {
  const token = signConsolaProgress(session.usuario, doneIds);
  appendSetCookie(
    res,
    serializeCookie(CONSOLA_PROGRESS_COOKIE, token, {
      maxAge: SESSION_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );
}

function resolveDisplayName(session) {
  try {
    const { accounts = [] } = readServerData('accounts.json');
    const acc = accounts.find((a) => a.usuario === session?.usuario);
    if (acc?.nombreVisible) return String(acc.nombreVisible);
  } catch {
    // Fallback to session display name below
  }
  return String(session?.nombreVisible || 'Agente');
}

export function evaluateConsolaModules(meta, doneSet) {
  const rawModules = Array.isArray(meta?.consoleConfig?.modules) ? meta.consoleConfig.modules : [];
  let prevModuleCompleted = true;
  let prevModuleCode = '';

  return rawModules.map((mod) => {
    const rawPhases = Array.isArray(mod.phases) ? mod.phases : [];
    const moduleUnlocked = prevModuleCompleted;
    let prevPhaseCompleted = moduleUnlocked;
    let completedPhases = 0;

    const phases = rawPhases.map((ph, idx) => {
      let status = 'locked';
      if (moduleUnlocked && prevPhaseCompleted) {
        if (doneSet.has(ph.id)) {
          status = 'completed';
          completedPhases += 1;
        } else {
          status = 'available';
          prevPhaseCompleted = false;
        }
      } else {
        prevPhaseCompleted = false;
      }

      const entry = {
        id: ph.id,
        index: idx + 1,
        title: ph.title,
        status,
      };
      if (ph.cooperative === true) {
        entry.cooperative = true;
        entry.roles = Array.isArray(ph.roles)
          ? ph.roles.map((r) => ({ id: String(r.id), label: String(r.label) }))
          : [];
      }
      return entry;
    });

    let status = 'locked';
    if (moduleUnlocked) {
      status = rawPhases.length > 0 && completedPhases === rawPhases.length ? 'completed' : 'available';
    }

    const out = {
      id: mod.id,
      code: mod.code,
      title: mod.title,
      status,
      completedPhases,
      totalPhases: rawPhases.length,
      requiresCode: !moduleUnlocked && prevModuleCode ? prevModuleCode : null,
      phases,
    };

    if (status === 'completed' && typeof mod.fragment === 'string' && mod.fragment) {
      out.fragment = mod.fragment;
    }

    prevModuleCompleted = status === 'completed';
    prevModuleCode = mod.code || '';
    return out;
  });
}

export function buildConsolaPayload(meta, session, doneSet) {
  const cfg = meta?.consoleConfig || {};
  const modules = evaluateConsolaModules(meta, doneSet);
  const unlockedFragments = modules.filter((m) => m.status === 'completed').length;
  const totalFragments = modules.length;
  const allCompleted = totalFragments > 0 && unlockedFragments === totalFragments;

  const boot = meta?.boot || {};
  const msgs = boot.messages || {};

  return {
    displayName: resolveDisplayName(session),
    boot: {
      durationMs: Math.max(1000, Number(boot.durationMs) || 10000),
      messages: {
        loading: Array.isArray(msgs.loading) ? msgs.loading : [],
        assembly: Array.isArray(msgs.assembly) ? msgs.assembly : [],
        completion: Array.isArray(msgs.completion) ? msgs.completion : [],
      },
    },
    console: {
      title: cfg.title || 'CONSOLA DE ACCESO · TALLER',
      statusLine: cfg.statusLine || 'MODO DE EMERGENCIA · ENLACE RESTRINGIDO',
      hardwareTag: String(cfg.hardwareTag || ''),
      ui: {
        accessButton: cfg.ui?.accessButton || 'ACCEDER',
        greetingPrefix: cfg.ui?.greetingPrefix || 'BIENVENIDO',
        bannerText: cfg.ui?.bannerText || 'COMPLETA LOS MÓDULOS PARA OBTENER LA LLAVE',
        footerNote: cfg.ui?.footerNote || 'Progreso local vinculado a esta sesión.',
      },
      modules,
    },
    keyStatus: {
      unlockedFragments,
      totalFragments,
      allCompleted,
      finalKey: allCompleted ? String(meta?.keyConfig?.finalKey || '') || null : null,
    },
  };
}

export function resolvePhaseAccess(meta, doneSet, moduleId, phaseId) {
  const modules = evaluateConsolaModules(meta, doneSet);
  const mod = modules.find((m) => m.id === moduleId);
  if (!mod) return { found: false, unlocked: false };
  const phase = mod.phases.find((p) => p.id === phaseId);
  if (!phase) return { found: false, unlocked: false };
  const unlocked = mod.status !== 'locked' && phase.status !== 'locked';
  return { found: true, unlocked, module: mod, phase };
}
