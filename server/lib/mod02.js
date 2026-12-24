import {
  appendSetCookie,
  parseCookies,
  readServerData,
  serializeCookie,
  signToken,
  verifyToken,
} from '../lib.js';

export const M2P2_COOKIE = 'akasha_m2p2';
export const M2P3_COOKIE = 'akasha_m2p3';
const ROUND_MAX_AGE_SECONDS = 3600;
const MANUAL_TOKEN_TTL_SECONDS = 7200;

export function readMod02Data() {
  return readServerData('mod_02.json');
}

export function circularPhaseDiff(a, b) {
  const diff = Math.abs((((Number(a) - Number(b)) % 360) + 360) % 360);
  return Math.min(diff, 360 - diff);
}

export function buildOscilloscopeGuideSamples(puzzle, count = 72) {
  const t = puzzle?.target || { frequency: 2.8, amplitude: 68, phase: 135 };
  const phaseRad = (t.phase * Math.PI) / 180;
  const out = [];
  for (let i = 0; i < count; i += 1) {
    const u = i / (count - 1);
    const val = (t.amplitude / 100) * Math.sin(2 * Math.PI * t.frequency * u + phaseRad);
    out.push(Number(val.toFixed(4)));
  }
  return out;
}

export function validateOscilloscopeSubmission(puzzle, { frequency, amplitude, phase }) {
  const f = Number(frequency);
  const a = Number(amplitude);
  const p = Number(phase);
  if (!Number.isFinite(f) || !Number.isFinite(a) || !Number.isFinite(p)) {
    return { ok: false, reason: 'Parámetros de señal inválidos.' };
  }
  const t = puzzle.target;
  const tol = puzzle.tolerance;
  const fOk = Math.abs(f - t.frequency) <= tol.frequency;
  const aOk = Math.abs(a - t.amplitude) <= tol.amplitude;
  const pOk = circularPhaseDiff(p, t.phase) <= tol.phase;
  if (!fOk || !aOk || !pOk) {
    return { ok: false, reason: 'La señal aún no coincide con la onda guía. Ajusta los controles.' };
  }
  return { ok: true };
}

function readM2P2Guessed(req, session) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[M2P2_COOKIE]);
  if (!payload || payload.u !== session?.usuario || !Array.isArray(payload.g)) {
    return [];
  }
  return [...new Set(payload.g.map((ch) => String(ch).toUpperCase()).filter((ch) => /^[A-Z]$/.test(ch)))];
}

function writeM2P2Guessed(res, req, session, guessed) {
  if (!guessed || guessed.length === 0) {
    appendSetCookie(
      res,
      serializeCookie(M2P2_COOKIE, '', { maxAge: 0, httpOnly: true, sameSite: 'Lax', path: '/', req }),
    );
    return;
  }
  const token = signToken({ u: session.usuario, g: guessed }, ROUND_MAX_AGE_SECONDS);
  appendSetCookie(
    res,
    serializeCookie(M2P2_COOKIE, token, {
      maxAge: ROUND_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );
}

export function evaluateHangmanState(secretWord, guessed, maxErrors = 6) {
  const word = String(secretWord || '').toUpperCase();
  const guessedSet = new Set((guessed || []).map((c) => String(c).toUpperCase()));
  const wordChars = [...word];
  const masked = wordChars.map((ch) => (guessedSet.has(ch) ? ch : null));
  const wrongLetters = [...guessedSet].filter((ch) => !wordChars.includes(ch));
  const errors = wrongLetters.length;
  const solved = wordChars.length > 0 && masked.every((ch) => ch !== null) && errors < maxErrors;
  const gameOver = errors >= maxErrors && !solved;
  return {
    length: wordChars.length,
    masked,
    guessed: [...guessedSet],
    wrongLetters,
    errors,
    maxErrors,
    solved,
    gameOver,
  };
}

function readM2P3State(req, session) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[M2P3_COOKIE]);
  if (!payload || payload.u !== session?.usuario) {
    return { strikes: 0, panels: [] };
  }
  const validPanels = new Set(['cables', 'switches', 'sequence']);
  const panels = Array.isArray(payload.p)
    ? [...new Set(payload.p.map(String).filter((id) => validPanels.has(id)))]
    : [];
  const strikes = Math.max(0, Math.min(10, Number(payload.s) || 0));
  return { strikes, panels };
}

function writeM2P3State(res, req, session, state) {
  if (!state || (state.strikes === 0 && (!state.panels || state.panels.length === 0))) {
    appendSetCookie(
      res,
      serializeCookie(M2P3_COOKIE, '', { maxAge: 0, httpOnly: true, sameSite: 'Lax', path: '/', req }),
    );
    return;
  }
  const token = signToken(
    { u: session.usuario, s: state.strikes, p: state.panels },
    ROUND_MAX_AGE_SECONDS,
  );
  appendSetCookie(
    res,
    serializeCookie(M2P3_COOKIE, token, {
      maxAge: ROUND_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );
}

export function signManualShareToken(usuario) {
  return signToken({ manual: 'm2-p3', by: String(usuario || '') }, MANUAL_TOKEN_TTL_SECONDS);
}

export function verifyManualShareToken(token) {
  const payload = verifyToken(token);
  return Boolean(payload && payload.manual === 'm2-p3');
}

export function getMod02Manual() {
  const data = readMod02Data();
  return data['m2-p3'].manual;
}

export function getMod02PublicPhase(phaseId, req, session, role = '') {
  const data = readMod02Data();

  if (phaseId === 'm2-p1') {
    const p = data['m2-p1'];
    return {
      kind: 'oscilloscope',
      instruction: p.instruction,
      holdDurationMs: p.holdDurationMs,
      ranges: p.ranges,
      guideSamples: buildOscilloscopeGuideSamples(p),
    };
  }

  if (phaseId === 'm2-p2') {
    const p = data['m2-p2'];
    const guessed = readM2P2Guessed(req, session);
    const st = evaluateHangmanState(p.secretWord, guessed, p.maxErrors);
    return {
      kind: 'hangman',
      instruction: p.instruction,
      ...st,
    };
  }

  if (phaseId === 'm2-p3') {
    const p = data['m2-p3'];
    if (role === 'investigador') {
      return {
        kind: 'coop-manual',
        manual: p.manual,
      };
    }
    const st = readM2P3State(req, session);
    return {
      kind: 'coop-defuser',
      instruction: p.instruction,
      serialCode: p.serialCode,
      maxStrikes: p.maxStrikes,
      strikes: st.strikes,
      completedPanels: st.panels,
      gameOver: st.strikes >= p.maxStrikes && st.panels.length < 3,
      cables: p.cables,
      switches: p.switches,
      sequenceButtons: p.sequenceButtons,
    };
  }

  return null;
}

export function handleMod02Action({ phaseId, body, req, res, session }) {
  const data = readMod02Data();

  if (phaseId === 'm2-p1') {
    const p = data['m2-p1'];
    const check = validateOscilloscopeSubmission(p, {
      frequency: body?.frequency,
      amplitude: body?.amplitude,
      phase: body?.phase,
    });
    if (!check.ok) {
      return {
        status: 200,
        solved: false,
        payload: { ok: true, solved: false, message: check.reason },
      };
    }
    return {
      status: 200,
      solved: true,
      payload: { ok: true, solved: true, message: 'Frecuencias alineadas. Fase completada.' },
    };
  }

  if (phaseId === 'm2-p2') {
    const p = data['m2-p2'];
    if (body?.action === 'reset') {
      writeM2P2Guessed(res, req, session, []);
      const st = evaluateHangmanState(p.secretWord, [], p.maxErrors);
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          ...st,
          message: 'Protocolo reiniciado. Puedes volver a intentarlo.',
        },
      };
    }

    const letter = String(body?.letter || '').trim().toUpperCase();
    if (!/^[A-Z]$/.test(letter)) {
      return { status: 400, payload: { error: 'Selecciona una letra válida (A–Z).' } };
    }

    const prev = readM2P2Guessed(req, session);
    const prevState = evaluateHangmanState(p.secretWord, prev, p.maxErrors);
    if (prevState.gameOver) {
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          ...prevState,
          message: 'Límite de fallos alcanzado. Reinicia el intento.',
        },
      };
    }

    const next = prev.includes(letter) ? prev : [...prev, letter];
    const st = evaluateHangmanState(p.secretWord, next, p.maxErrors);

    if (st.solved) {
      writeM2P2Guessed(res, req, session, []);
      return {
        status: 200,
        solved: true,
        payload: {
          ok: true,
          ...st,
          message: 'Protocolo reconstruido. Fase completada.',
        },
      };
    }

    writeM2P2Guessed(res, req, session, next);
    const hit = String(p.secretWord).toUpperCase().includes(letter);
    return {
      status: 200,
      solved: false,
      payload: {
        ok: true,
        ...st,
        message: st.gameOver
          ? 'Se alcanzó el máximo de 6 fallos. Reinicia para intentar de nuevo.'
          : hit
            ? `Letra ${letter} confirmada.`
            : `Letra ${letter} ausente (${st.errors}/${st.maxErrors} fallos).`,
      },
    };
  }

  if (phaseId === 'm2-p3') {
    const p = data['m2-p3'];
    if (body?.action === 'share-manual') {
      const token = signManualShareToken(session.usuario);
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          manualPath: `/consola-acceso?manual=${encodeURIComponent(token)}`,
        },
      };
    }

    if (body?.action === 'reset') {
      writeM2P3State(res, req, session, { strikes: 0, panels: [] });
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          strikes: 0,
          maxStrikes: p.maxStrikes,
          completedPanels: [],
          gameOver: false,
          message: 'Protocolo reiniciado.',
        },
      };
    }

    const cur = readM2P3State(req, session);
    if (cur.strikes >= p.maxStrikes) {
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          strikes: cur.strikes,
          maxStrikes: p.maxStrikes,
          completedPanels: cur.panels,
          gameOver: true,
          message: 'Bloqueo de seguridad por 3 fallos. Reinicia el protocolo.',
        },
      };
    }

    const panel = String(body?.panel || '').trim();
    if (!['cables', 'switches', 'sequence'].includes(panel)) {
      return { status: 400, payload: { error: 'Subpanel inválido.' } };
    }

    let ok = false;
    if (panel === 'cables') {
      ok = Number(body?.choice) === p.solutions.cableId;
    } else if (panel === 'switches') {
      const arr = Array.isArray(body?.switches) ? body.switches.map(Boolean) : [];
      ok =
        arr.length === p.solutions.switches.length &&
        arr.every((v, idx) => v === p.solutions.switches[idx]);
    } else if (panel === 'sequence') {
      const ord = Array.isArray(body?.order) ? body.order.map((x) => String(x).toLowerCase()) : [];
      ok =
        ord.length === p.solutions.sequence.length &&
        ord.every((v, idx) => v === p.solutions.sequence[idx]);
    }

    if (ok) {
      const nextPanels = cur.panels.includes(panel) ? cur.panels : [...cur.panels, panel];
      const allDone = nextPanels.length === 3;
      if (allDone) {
        writeM2P3State(res, req, session, { strikes: 0, panels: [] });
        return {
          status: 200,
          solved: true,
          payload: {
            ok: true,
            solved: true,
            strikes: cur.strikes,
            maxStrikes: p.maxStrikes,
            completedPanels: nextPanels,
            gameOver: false,
            message: 'Protocolo desactivado. MOD-02 completado.',
          },
        };
      }
      writeM2P3State(res, req, session, { strikes: cur.strikes, panels: nextPanels });
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          strikes: cur.strikes,
          maxStrikes: p.maxStrikes,
          completedPanels: nextPanels,
          gameOver: false,
          message: `Subpanel verificado (${nextPanels.length}/3).`,
        },
      };
    }

    const nextStrikes = cur.strikes + 1;
    const gameOver = nextStrikes >= p.maxStrikes;
    writeM2P3State(res, req, session, { strikes: nextStrikes, panels: cur.panels });
    return {
      status: 200,
      solved: false,
      payload: {
        ok: true,
        solved: false,
        strikes: nextStrikes,
        maxStrikes: p.maxStrikes,
        completedPanels: cur.panels,
        gameOver,
        message: gameOver
          ? '3 fallos alcanzados. El protocolo entró en bloqueo; reinicia para intentar de nuevo.'
          : `Fallo registrado (${nextStrikes}/${p.maxStrikes}). Revisa el manual con tu compañero.`,
      },
    };
  }

  return null;
}
