import crypto from 'node:crypto';
import {
  appendSetCookie,
  parseCookies,
  readServerData,
  serializeCookie,
  signToken,
  verifyToken,
} from '../lib.js';

export const M1P4_COOKIE = 'akasha_m1p4';
const M1P4_MAX_AGE_SECONDS = 3600;

const DIRS = ['N', 'E', 'S', 'W'];
const OPPOSITE = { N: 'S', E: 'W', S: 'N', W: 'E' };
const DELTA = {
  N: [-1, 0],
  E: [0, 1],
  S: [1, 0],
  W: [0, -1],
};

const BASE_PORTS = {
  I: ['N', 'S'],
  L: ['N', 'E'],
  T: ['N', 'E', 'W'],
};

function rotateDir(dir, steps) {
  const idx = DIRS.indexOf(dir);
  if (idx === -1) return dir;
  return DIRS[(idx + ((steps % 4) + 4)) % 4];
}

export function getTilePorts(type, rotation) {
  const base = BASE_PORTS[type] || [];
  return base.map((d) => rotateDir(d, rotation));
}

export function evaluatePipeCircuit(puzzle, rotations) {
  const size = Number(puzzle?.gridSize) || 5;
  const types = Array.isArray(puzzle?.types) ? puzzle.types : [];
  if (!Array.isArray(rotations) || rotations.length !== size * size || types.length !== size * size) {
    return { valid: false, energized: [], reachedSink: false };
  }

  const cleanRots = rotations.map((r) => {
    const n = Number(r);
    if (!Number.isInteger(n)) return null;
    return ((n % 4) + 4) % 4;
  });
  if (cleanRots.some((r) => r === null)) {
    return { valid: false, energized: [], reachedSink: false };
  }

  const src = puzzle.source || { row: 0, col: 0, side: 'W' };
  const sink = puzzle.sink || { row: size - 1, col: size - 1, side: 'E' };
  const startIdx = src.row * size + src.col;
  const endIdx = sink.row * size + sink.col;

  const startPorts = getTilePorts(types[startIdx], cleanRots[startIdx]);
  if (!startPorts.includes(src.side)) {
    return { valid: true, energized: [], reachedSink: false };
  }

  const visited = new Set([startIdx]);
  const queue = [startIdx];

  while (queue.length > 0) {
    const cur = queue.shift();
    const r = Math.floor(cur / size);
    const c = cur % size;
    const ports = getTilePorts(types[cur], cleanRots[cur]);
    for (const dir of ports) {
      const [dr, dc] = DELTA[dir];
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= size || nc < 0 || nc >= size) continue;
      const nextIdx = nr * size + nc;
      if (visited.has(nextIdx)) continue;
      const nextPorts = getTilePorts(types[nextIdx], cleanRots[nextIdx]);
      if (nextPorts.includes(OPPOSITE[dir])) {
        visited.add(nextIdx);
        queue.push(nextIdx);
      }
    }
  }

  const endPorts = getTilePorts(types[endIdx], cleanRots[endIdx]);
  const reachedSink = visited.has(endIdx) && endPorts.includes(sink.side);
  return { valid: true, energized: [...visited], reachedSink };
}

export function countMatrixSolutions(grid, size = 6, boxRows = 2, boxCols = 3, limit = 2) {
  const work = [...grid];
  function solve() {
    const idx = work.indexOf(0);
    if (idx === -1) return 1;
    const r = Math.floor(idx / size);
    const c = idx % size;
    const br = Math.floor(r / boxRows) * boxRows;
    const bc = Math.floor(c / boxCols) * boxCols;
    const used = new Set();
    for (let k = 0; k < size; k += 1) {
      if (work[r * size + k]) used.add(work[r * size + k]);
      if (work[k * size + c]) used.add(work[k * size + c]);
    }
    for (let dr = 0; dr < boxRows; dr += 1) {
      for (let dc = 0; dc < boxCols; dc += 1) {
        const v = work[(br + dr) * size + (bc + dc)];
        if (v) used.add(v);
      }
    }
    let total = 0;
    for (let v = 1; v <= size; v += 1) {
      if (used.has(v)) continue;
      work[idx] = v;
      total += solve();
      work[idx] = 0;
      if (total >= limit) return total;
    }
    return total;
  }
  return solve();
}

export function validateMatrixSubmission(puzzle, grid) {
  const size = Number(puzzle?.size) || 6;
  const boxRows = Number(puzzle?.boxRows) || 2;
  const boxCols = Number(puzzle?.boxCols) || 3;
  const givens = Array.isArray(puzzle?.givens) ? puzzle.givens : [];

  if (!Array.isArray(grid) || grid.length !== size * size) {
    return { ok: false, reason: 'La matriz enviada está incompleta.' };
  }

  const values = grid.map((v) => Number(v));
  if (values.some((v) => !Number.isInteger(v) || v < 1 || v > size)) {
    return { ok: false, reason: 'Completa todas las celdas de la matriz antes de verificar.' };
  }

  for (let i = 0; i < givens.length; i += 1) {
    if (givens[i] !== 0 && values[i] !== givens[i]) {
      return { ok: false, reason: 'Las celdas fijas de la matriz no pueden modificarse.' };
    }
  }

  for (let r = 0; r < size; r += 1) {
    const rowSet = new Set();
    const colSet = new Set();
    for (let c = 0; c < size; c += 1) {
      rowSet.add(values[r * size + c]);
      colSet.add(values[c * size + r]);
    }
    if (rowSet.size !== size || colSet.size !== size) {
      return { ok: false, reason: 'Hay emblemas repetidos en alguna fila o columna.' };
    }
  }

  for (let br = 0; br < size; br += boxRows) {
    for (let bc = 0; bc < size; bc += boxCols) {
      const boxSet = new Set();
      for (let dr = 0; dr < boxRows; dr += 1) {
        for (let dc = 0; dc < boxCols; dc += 1) {
          boxSet.add(values[(br + dr) * size + (bc + dc)]);
        }
      }
      if (boxSet.size !== size) {
        return { ok: false, reason: 'Hay emblemas repetidos dentro de algún bloque 2×3.' };
      }
    }
  }

  return { ok: true };
}

export function piShiftCipher(text, piDigits, { mode = '+', decrypt = false } = {}) {
  const clean = String(text || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z]/g, '');
  const digits = String(piDigits || '').replace(/[^0-9]/g, '');
  let out = '';
  for (let i = 0; i < clean.length; i += 1) {
    const code = clean.charCodeAt(i) - 65;
    const d = Number(digits[i % digits.length] || 0);
    let sign = mode === '-' ? -1 : mode === 'alt' ? (i % 2 === 0 ? 1 : -1) : 1;
    if (decrypt) sign = -sign;
    const shifted = ((code + sign * d) % 26 + 26) % 26;
    out += String.fromCharCode(65 + shifted);
  }
  return out;
}

function sha256Buf(str) {
  return crypto.createHash('sha256').update(str, 'utf8').digest();
}

function constantTimeEquals(a, b) {
  return crypto.timingSafeEqual(sha256Buf(a), sha256Buf(b));
}

export function scoreMastermindGuess(secret, guess) {
  const len = secret.length;
  const states = new Array(len).fill('absent');
  const remaining = new Map();

  for (let i = 0; i < len; i += 1) {
    remaining.set(secret[i], (remaining.get(secret[i]) || 0) + 1);
  }

  let exact = 0;
  for (let i = 0; i < len; i += 1) {
    if (guess[i] === secret[i]) {
      states[i] = 'exact';
      exact += 1;
      remaining.set(secret[i], remaining.get(secret[i]) - 1);
    }
  }

  let present = 0;
  for (let i = 0; i < len; i += 1) {
    if (states[i] === 'exact') continue;
    const avail = remaining.get(guess[i]) || 0;
    if (avail > 0) {
      states[i] = 'present';
      present += 1;
      remaining.set(guess[i], avail - 1);
    }
  }

  return {
    states,
    exact,
    present,
    misplaced: present,
    absent: len - exact - present,
  };
}

function readM1P4Attempts(req, session, codeLength, maxAttempts) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[M1P4_COOKIE]);
  if (!payload || payload.u !== session?.usuario || !Array.isArray(payload.a)) {
    return [];
  }
  return payload.a
    .filter((row) => Array.isArray(row) && row.length === codeLength)
    .slice(0, maxAttempts)
    .map((row) => row.map((v) => Number(v)));
}

function writeM1P4Attempts(res, req, session, attempts) {
  if (!attempts || attempts.length === 0) {
    appendSetCookie(
      res,
      serializeCookie(M1P4_COOKIE, '', {
        maxAge: 0,
        httpOnly: true,
        sameSite: 'Lax',
        path: '/',
        req,
      }),
    );
    return;
  }
  const token = signToken({ u: session.usuario, a: attempts }, M1P4_MAX_AGE_SECONDS);
  appendSetCookie(
    res,
    serializeCookie(M1P4_COOKIE, token, {
      maxAge: M1P4_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );
}

export function readMod01Data() {
  return readServerData('mod_01.json');
}

export function getMod01PublicPhase(phaseId, req, session) {
  const data = readMod01Data();
  const emblems = Array.isArray(data.emblems) ? data.emblems : [];

  if (phaseId === 'm1-p1') {
    const p = data['m1-p1'];
    return {
      kind: 'pipes',
      gridSize: p.gridSize,
      source: p.source,
      sink: p.sink,
      instruction: p.instruction,
      types: p.types,
      initialRotations: p.initialRotations,
    };
  }

  if (phaseId === 'm1-p2') {
    const p = data['m1-p2'];
    return {
      kind: 'matrix',
      size: p.size,
      boxRows: p.boxRows,
      boxCols: p.boxCols,
      instruction: p.instruction,
      emblems,
      givens: p.givens,
    };
  }

  if (phaseId === 'm1-p3') {
    const p = data['m1-p3'];
    return {
      kind: 'pi-cipher',
      piDigits: p.piDigits,
      alphabet: p.alphabet,
      mode: p.mode,
      instruction: p.instruction,
      ciphertext: p.ciphertext,
      length: String(p.ciphertext || '').length,
    };
  }

  if (phaseId === 'm1-p4') {
    const p = data['m1-p4'];
    const rawAttempts = readM1P4Attempts(req, session, p.codeLength, p.maxAttempts);
    const attempts = rawAttempts.map((guess) => {
      const fb = scoreMastermindGuess(p.secretCode, guess);
      return {
        guess,
        states: fb.states,
        feedback: fb,
      };
    });
    const gameOver =
      attempts.length >= p.maxAttempts &&
      !attempts.some((a) => a.feedback.exact === p.codeLength);
    return {
      kind: 'code-lock',
      codeLength: p.codeLength,
      maxAttempts: p.maxAttempts,
      instruction: p.instruction,
      emblems,
      attempts,
      attemptsRemaining: Math.max(0, p.maxAttempts - attempts.length),
      gameOver,
    };
  }

  return null;
}

export function handleMod01Action({ phaseId, body, req, res, session }) {
  const data = readMod01Data();

  if (phaseId === 'm1-p1') {
    const p = data['m1-p1'];
    const result = evaluatePipeCircuit(p, body?.rotations);
    if (!result.valid) {
      return { status: 400, payload: { error: 'Configuración de conductos inválida.' } };
    }
    if (!result.reachedSink) {
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          message: 'El flujo eléctrico no llega todavía a la salida OUT.',
        },
      };
    }
    return {
      status: 200,
      solved: true,
      payload: {
        ok: true,
        solved: true,
        message: 'Circuito energizado. Fase completada.',
      },
    };
  }

  if (phaseId === 'm1-p2') {
    const p = data['m1-p2'];
    const check = validateMatrixSubmission(p, body?.grid);
    if (!check.ok) {
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          message: check.reason,
        },
      };
    }
    return {
      status: 200,
      solved: true,
      payload: {
        ok: true,
        solved: true,
        message: 'Matriz principal calibrada. Fase completada.',
      },
    };
  }

  if (phaseId === 'm1-p3') {
    const p = data['m1-p3'];
    const input = String(body?.answer || '')
      .trim()
      .toUpperCase()
      .replace(/\s+/g, '');
    const expected = String(p.expectedAnswer || '')
      .trim()
      .toUpperCase();
    if (!input) {
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          message: 'Introduce la palabra descifrada.',
        },
      };
    }
    if (!constantTimeEquals(input, expected)) {
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          message: 'Autorización incorrecta. Revisa el desplazamiento con los dígitos de π.',
        },
      };
    }
    return {
      status: 200,
      solved: true,
      payload: {
        ok: true,
        solved: true,
        message: 'Autorización verificada. Fase completada.',
      },
    };
  }

  if (phaseId === 'm1-p4') {
    const p = data['m1-p4'];
    if (body?.action === 'reset') {
      writeM1P4Attempts(res, req, session, []);
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          reset: true,
          attempts: [],
          attemptsRemaining: p.maxAttempts,
          gameOver: false,
          message: 'Intento reiniciado. Tienes 6 intentos disponibles.',
        },
      };
    }

    const rawGuess = body?.guess;
    if (!Array.isArray(rawGuess) || rawGuess.length !== p.codeLength) {
      return {
        status: 400,
        payload: { error: `Selecciona exactamente ${p.codeLength} emblemas.` },
      };
    }
    const guess = rawGuess.map((v) => Number(v));
    const maxEmblemId = (data.emblems || []).length;
    if (guess.some((v) => !Number.isInteger(v) || v < 1 || v > maxEmblemId)) {
      return { status: 400, payload: { error: 'Secuencia de emblemas inválida.' } };
    }

    const prevAttempts = readM1P4Attempts(req, session, p.codeLength, p.maxAttempts);
    if (prevAttempts.length >= p.maxAttempts) {
      const scored = prevAttempts.map((g) => {
        const fb = scoreMastermindGuess(p.secretCode, g);
        return { guess: g, states: fb.states, feedback: fb };
      });
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          gameOver: true,
          attempts: scored,
          attemptsRemaining: 0,
          message: 'Sin intentos restantes. Reinicia los cerrojos para volver a intentarlo.',
        },
      };
    }

    const nextAttempts = [...prevAttempts, guess];
    const feedback = scoreMastermindGuess(p.secretCode, guess);
    const scoredAll = nextAttempts.map((g) => {
      const fb = scoreMastermindGuess(p.secretCode, g);
      return { guess: g, states: fb.states, feedback: fb };
    });

    if (feedback.exact === p.codeLength) {
      writeM1P4Attempts(res, req, session, []);
      return {
        status: 200,
        solved: true,
        payload: {
          ok: true,
          solved: true,
          gameOver: false,
          states: feedback.states,
          attempts: scoredAll,
          attemptsRemaining: p.maxAttempts - nextAttempts.length,
          message: 'Cerrojos desbloqueados. MOD-01 completado.',
        },
      };
    }

    writeM1P4Attempts(res, req, session, nextAttempts);
    const remaining = p.maxAttempts - nextAttempts.length;
    const gameOver = remaining <= 0;
    return {
      status: 200,
      solved: false,
      payload: {
        ok: true,
        solved: false,
        gameOver,
        states: feedback.states,
        attempts: scoredAll,
        attemptsRemaining: remaining,
        message: gameOver
          ? 'Se agotaron los 6 intentos. Reinicia para intentar una nueva ronda.'
          : `Intento ${nextAttempts.length} de ${p.maxAttempts} evaluado. Te quedan ${remaining}.`,
      },
    };
  }

  return null;
}
