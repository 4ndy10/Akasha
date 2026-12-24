import {
  appendSetCookie,
  parseCookies,
  readServerData,
  serializeCookie,
  signToken,
  verifyToken,
} from '../lib.js';

export const M3P4_COOKIE = 'akasha_m3p4';
const M3P4_MAX_AGE_SECONDS = 3600;

export function readMod03Data() {
  return readServerData('mod_03.json');
}

export function computeLineRuns(line) {
  const out = [];
  let run = 0;
  for (const cell of line) {
    if (Number(cell) === 1) {
      run += 1;
    } else if (run > 0) {
      out.push(run);
      run = 0;
    }
  }
  if (run > 0) out.push(run);
  return out.length ? out : [0];
}

export function computeNonogramClues(matrix) {
  const size = matrix.length;
  const rowClues = matrix.map((row) => computeLineRuns(row));
  const colClues = Array.from({ length: size }, (_, c) =>
    computeLineRuns(matrix.map((row) => row[c])),
  );
  return { rowClues, colClues };
}

export function validateNonogramSubmission(puzzle, flatGrid) {
  const size = Number(puzzle?.size) || 8;
  if (!Array.isArray(flatGrid) || flatGrid.length !== size * size) {
    return { ok: false, reason: 'El mapa enviado está incompleto.' };
  }
  const submitted = Array.from({ length: size }, (_, r) =>
    flatGrid.slice(r * size, (r + 1) * size).map((v) => (Number(v) === 1 ? 1 : 0)),
  );
  const expected = computeNonogramClues(puzzle.matrix);
  const actual = computeNonogramClues(submitted);
  const rowsMatch = JSON.stringify(actual.rowClues) === JSON.stringify(expected.rowClues);
  const colsMatch = JSON.stringify(actual.colClues) === JSON.stringify(expected.colClues);
  if (!rowsMatch || !colsMatch) {
    return { ok: false, reason: 'Las filas o columnas aún no coinciden con las pistas numéricas.' };
  }
  return { ok: true };
}

export function validateLogicSubmission(puzzle, assignments) {
  const expected = Array.isArray(puzzle?.solution) ? puzzle.solution : [];
  if (!Array.isArray(assignments) || assignments.length !== expected.length) {
    return { ok: false, reason: 'Marca exactamente una relación ✓ por cada fila y columna.' };
  }
  const clean = assignments.map((v) => Number(v));
  if (clean.some((v) => !Number.isInteger(v) || v < 0 || v >= expected.length)) {
    return { ok: false, reason: 'Cada persona debe quedar asignada exactamente a un sector.' };
  }
  if (new Set(clean).size !== expected.length) {
    return { ok: false, reason: 'No puede haber dos personas en el mismo sector.' };
  }
  const exact = clean.every((v, idx) => v === expected[idx]);
  if (!exact) {
    return { ok: false, reason: 'Alguna asignación contradice las pistas registradas.' };
  }
  return { ok: true };
}

export function validateBeaconsPlacement(puzzle, positions) {
  const size = Number(puzzle?.size) || 6;
  const targetCount = Number(puzzle?.targetCount) || size;
  if (!Array.isArray(positions) || positions.length !== targetCount) {
    return { ok: false, reason: `Coloca exactamente ${targetCount} balizas antes de desplegar.` };
  }

  const obstacleSet = new Set((puzzle.obstacles || []).map(([r, c]) => `${r},${c}`));
  const rows = new Set();
  const cols = new Set();
  const diag1 = new Set();
  const diag2 = new Set();

  for (const item of positions) {
    const r = Number(Array.isArray(item) ? item[0] : item?.row);
    const c = Number(Array.isArray(item) ? item[1] : item?.col);
    if (!Number.isInteger(r) || !Number.isInteger(c) || r < 0 || r >= size || c < 0 || c >= size) {
      return { ok: false, reason: 'Coordenada de baliza fuera de rango.' };
    }
    if (obstacleSet.has(`${r},${c}`)) {
      return { ok: false, reason: 'No puedes colocar balizas en sectores bloqueados.' };
    }
    if (rows.has(r) || cols.has(c) || diag1.has(r - c) || diag2.has(r + c)) {
      return {
        ok: false,
        reason: 'Hay balizas interfiriendo en la misma fila, columna o diagonal.',
      };
    }
    rows.add(r);
    cols.add(c);
    diag1.add(r - c);
    diag2.add(r + c);
  }

  return { ok: true };
}

export function countBeaconSolutions(size, obstacles) {
  const obs = new Set((obstacles || []).map(([r, c]) => `${r},${c}`));
  const cols = new Set();
  const d1 = new Set();
  const d2 = new Set();
  let count = 0;

  function place(r) {
    if (r === size) {
      count += 1;
      return;
    }
    for (let c = 0; c < size; c += 1) {
      if (obs.has(`${r},${c}`) || cols.has(c) || d1.has(r - c) || d2.has(r + c)) continue;
      cols.add(c);
      d1.add(r - c);
      d2.add(r + c);
      place(r + 1);
      cols.delete(c);
      d1.delete(r - c);
      d2.delete(r + c);
    }
  }
  place(0);
  return count;
}

function readM3P4Pings(req, session, gridSize, maxPings) {
  const cookies = parseCookies(req);
  const payload = verifyToken(cookies[M3P4_COOKIE]);
  if (!payload || payload.u !== session?.usuario || !Array.isArray(payload.p)) {
    return [];
  }
  return payload.p
    .filter(
      (pt) =>
        Array.isArray(pt) &&
        pt.length === 2 &&
        Number.isInteger(pt[0]) &&
        Number.isInteger(pt[1]) &&
        pt[0] >= 0 &&
        pt[0] < gridSize &&
        pt[1] >= 0 &&
        pt[1] < gridSize,
    )
    .slice(0, maxPings);
}

function writeM3P4Pings(res, req, session, pings) {
  if (!pings || pings.length === 0) {
    appendSetCookie(
      res,
      serializeCookie(M3P4_COOKIE, '', { maxAge: 0, httpOnly: true, sameSite: 'Lax', path: '/', req }),
    );
    return;
  }
  const token = signToken({ u: session.usuario, p: pings }, M3P4_MAX_AGE_SECONDS);
  appendSetCookie(
    res,
    serializeCookie(M3P4_COOKIE, token, {
      maxAge: M3P4_MAX_AGE_SECONDS,
      httpOnly: true,
      sameSite: 'Lax',
      path: '/',
      req,
    }),
  );
}

function enrichRadarPings(rawPings, target) {
  return rawPings.map(([row, col]) => ({
    row,
    col,
    distance: Number(Math.hypot(row - target.row, col - target.col).toFixed(2)),
  }));
}

export function getMod03PublicPhase(phaseId, req, session) {
  const data = readMod03Data();

  if (phaseId === 'm3-p1') {
    const p = data['m3-p1'];
    const { accounts = [] } = readServerData('accounts.json');
    const avatarByName = new Map(accounts.map((acc) => [acc.nombreVisible, acc.avatar || null]));
    const people = (p.people || []).map((person) => ({
      id: person.id,
      name: person.name,
      avatar: person.accountName
        ? avatarByName.get(person.accountName) || null
        : person.avatar || null,
    }));
    return {
      kind: 'logic',
      instruction: p.instruction,
      people,
      sectors: p.sectors,
      clues: p.clues,
    };
  }

  if (phaseId === 'm3-p2') {
    const p = data['m3-p2'];
    const { rowClues, colClues } = computeNonogramClues(p.matrix);
    return {
      kind: 'nonogram',
      size: p.size,
      instruction: p.instruction,
      rowClues,
      colClues,
    };
  }

  if (phaseId === 'm3-p3') {
    const p = data['m3-p3'];
    return {
      kind: 'beacons',
      size: p.size,
      targetCount: p.targetCount,
      beaconSrc: p.beaconSrc,
      instruction: p.instruction,
      obstacles: p.obstacles,
    };
  }

  if (phaseId === 'm3-p4') {
    const p = data['m3-p4'];
    const raw = readM3P4Pings(req, session, p.gridSize, p.maxPings);
    const pings = enrichRadarPings(raw, p.target);
    return {
      kind: 'sonar',
      gridSize: p.gridSize,
      maxPings: p.maxPings,
      instruction: p.instruction,
      pings,
      pingsRemaining: Math.max(0, p.maxPings - pings.length),
    };
  }

  return null;
}

export function handleMod03Action({ phaseId, body, req, res, session }) {
  const data = readMod03Data();

  if (phaseId === 'm3-p1') {
    const p = data['m3-p1'];
    const check = validateLogicSubmission(p, body?.assignments);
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
      payload: { ok: true, solved: true, message: 'Sectores identificados. Fase completada.' },
    };
  }

  if (phaseId === 'm3-p2') {
    const p = data['m3-p2'];
    const check = validateNonogramSubmission(p, body?.grid);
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
      payload: {
        ok: true,
        solved: true,
        silhouetteLabel: p.silhouetteLabel,
        message: `Mapa reconstruido (${p.silhouetteLabel}). Fase completada.`,
      },
    };
  }

  if (phaseId === 'm3-p3') {
    const p = data['m3-p3'];
    const check = validateBeaconsPlacement(p, body?.positions);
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
      payload: { ok: true, solved: true, message: 'Red de búsqueda desplegada. Fase completada.' },
    };
  }

  if (phaseId === 'm3-p4') {
    const p = data['m3-p4'];
    if (body?.action === 'reset') {
      writeM3P4Pings(res, req, session, []);
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          pings: [],
          pingsRemaining: p.maxPings,
          message: 'Barrido de sonar reiniciado.',
        },
      };
    }

    const row = Number(body?.row);
    const col = Number(body?.col);
    if (
      !Number.isInteger(row) ||
      !Number.isInteger(col) ||
      row < 0 ||
      row >= p.gridSize ||
      col < 0 ||
      col >= p.gridSize
    ) {
      return { status: 400, payload: { error: 'Selecciona una coordenada válida del radar.' } };
    }

    const prevRaw = readM3P4Pings(req, session, p.gridSize, p.maxPings);

    if (body?.action === 'ping') {
      if (prevRaw.length >= p.maxPings) {
        return {
          status: 200,
          solved: false,
          payload: {
            ok: true,
            solved: false,
            pings: enrichRadarPings(prevRaw, p.target),
            pingsRemaining: 0,
            message: 'Sin pings disponibles. Confirma un punto o reinicia el barrido.',
          },
        };
      }
      const nextRaw = [...prevRaw, [row, col]];
      writeM3P4Pings(res, req, session, nextRaw);
      const pings = enrichRadarPings(nextRaw, p.target);
      const latest = pings[pings.length - 1];
      const remaining = Math.max(0, p.maxPings - pings.length);
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          pings,
          pingsRemaining: remaining,
          message: `Ping (${String.fromCharCode(65 + col)}${row + 1}): distancia ${latest.distance.toFixed(2)} u.`,
        },
      };
    }

    if (body?.action === 'confirm') {
      if (row === p.target.row && col === p.target.col) {
        writeM3P4Pings(res, req, session, []);
        return {
          status: 200,
          solved: true,
          payload: {
            ok: true,
            solved: true,
            pings: enrichRadarPings(prevRaw, p.target),
            pingsRemaining: Math.max(0, p.maxPings - prevRaw.length),
            message: 'Elemento protegido localizado. MOD-03 completado.',
          },
        };
      }
      const dist = Number(Math.hypot(row - p.target.row, col - p.target.col).toFixed(2));
      return {
        status: 200,
        solved: false,
        payload: {
          ok: true,
          solved: false,
          pings: enrichRadarPings(prevRaw, p.target),
          pingsRemaining: Math.max(0, p.maxPings - prevRaw.length),
          message:
            dist <= 1.5
              ? 'Coordenada muy cercana, pero no exacta. Ajusta la triangulación.'
              : 'La coordenada confirmada no coincide con el objetivo.',
        },
      };
    }

    return { status: 400, payload: { error: 'Acción de sonar no reconocida.' } };
  }

  return null;
}
