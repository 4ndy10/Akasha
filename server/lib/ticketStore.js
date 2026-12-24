import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { isGasConfigured } from './passwordStore.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = path.resolve(__dirname, '..', 'data');

export function getLocalTicketsPath() {
  const baseDir = process.env.AKASHA_DATA_DIR || DEFAULT_DATA_DIR;
  return path.join(baseDir, 'tickets.local.json');
}

function generateTicketId(existingIds = null) {
  for (let i = 0; i < 16; i += 1) {
    const candidate = `TK-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
    if (!existingIds || !existingIds.has(candidate)) return candidate;
  }
  return `TK-${crypto.randomBytes(4).toString('hex').toUpperCase().slice(0, 6)}`;
}

function pickField(obj, names) {
  for (const key of names) {
    if (obj[key] !== undefined && obj[key] !== null && obj[key] !== '') return obj[key];
  }
  const lowerMap = new Map(Object.entries(obj).map(([k, v]) => [k.trim().toLowerCase(), v]));
  for (const key of names) {
    const val = lowerMap.get(key.toLowerCase());
    if (val !== undefined && val !== null && val !== '') return val;
  }
  return '';
}

export function isHiddenTicket(ticket) {
  return String(ticket?.estado || '').trim().toLowerCase() === 'oculto';
}

function normalizeTicket(raw, fallback = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  const estadoRaw = pickField(src, ['estado', 'status']) || fallback.estado || 'Abierto';
  return {
    id: String(
      pickField(src, ['id', 'id_ticket', 'folio', 'ticketId']) || fallback.id || generateTicketId(),
    ),
    fecha: String(
      pickField(src, ['fecha', 'timestamp', 'createdAt']) || fallback.fecha || new Date().toISOString(),
    ),
    usuario: String(pickField(src, ['usuario']) || fallback.usuario || ''),
    faccion: String(pickField(src, ['faccion', 'facción']) || fallback.faccion || ''),
    sospechoso: String(pickField(src, ['sospechoso', 'suspect']) || fallback.sospechoso || ''),
    motivo: String(pickField(src, ['motivo', 'reason']) || fallback.motivo || ''),
    estado: String(estadoRaw).trim() || 'Abierto',
  };
}

function sortTicketsDesc(tickets) {
  return [...tickets].sort((a, b) => {
    const tb = Date.parse(b.fecha) || 0;
    const ta = Date.parse(a.fecha) || 0;
    return tb - ta;
  });
}

function readLocalTickets() {
  const filePath = getLocalTicketsPath();
  if (!fs.existsSync(filePath)) return [];
  const raw = fs.readFileSync(filePath, 'utf8').trim();
  if (!raw) return [];
  const parsed = JSON.parse(raw);
  if (!Array.isArray(parsed)) {
    throw new Error('Formato inválido en el archivo local de tickets.');
  }
  return parsed.map((item) => normalizeTicket(item));
}

// ponytail: local JSON store is single-process dev-only without file locks;
// production persists via Google Apps Script (AKASHA_GAS_URL + AKASHA_GAS_SECRET).
function writeLocalTickets(tickets) {
  const filePath = getLocalTicketsPath();
  fs.mkdirSync(path.dirname(filePath), { recursive: true });
  fs.writeFileSync(filePath, `${JSON.stringify(tickets, null, 2)}\n`, 'utf8');
}

async function callGas(action, payload = {}) {
  const url = String(process.env.AKASHA_GAS_URL || '').trim();
  const secret = String(process.env.AKASHA_GAS_SECRET || '').trim();
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'follow',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ secret, action, ...payload }),
  });

  const text = await res.text();
  let data = {};
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Respuesta inválida del servicio de tickets.');
    }
  }

  if (!res.ok || data?.ok === false) {
    const err = new Error(
      typeof data?.error === 'string' && data.error
        ? data.error
        : 'Error al comunicarse con el servicio de tickets.',
    );
    if (typeof data?.code === 'string') err.code = data.code;
    throw err;
  }

  return data;
}

export async function submitTicket({
  usuario,
  faccion,
  sospechoso,
  motivo,
  singlePerUser = false,
  estado,
  fecha,
}) {
  const customEstado = typeof estado === 'string' && estado.trim() ? estado.trim() : undefined;
  const timestamp =
    typeof fecha === 'string' && fecha.trim() ? fecha.trim() : new Date().toISOString();

  if (isGasConfigured()) {
    const gasPayload = {
      usuario,
      faccion,
      sospechoso,
      motivo,
      singlePerUser: Boolean(singlePerUser),
      ...(customEstado ? { estado: customEstado } : {}),
      ...(fecha ? { fecha: timestamp } : {}),
    };
    const data = await callGas('submit_ticket', gasPayload);
    const raw = data?.ticket && typeof data.ticket === 'object' ? data.ticket : data;
    return normalizeTicket(raw, {
      usuario,
      faccion,
      sospechoso,
      motivo,
      fecha: timestamp,
      ...(customEstado ? { estado: customEstado } : {}),
    });
  }

  const tickets = readLocalTickets();
  if (singlePerUser && tickets.some((t) => t.usuario === usuario)) {
    const err = new Error('Ya registraste un ticket con esta cuenta.');
    err.code = 'ALREADY_SUBMITTED';
    throw err;
  }

  const existingIds = new Set(tickets.map((t) => t.id));
  const created = normalizeTicket({
    id: generateTicketId(existingIds),
    fecha: timestamp,
    usuario,
    faccion,
    sospechoso,
    motivo,
    estado: customEstado || 'Abierto',
  });
  tickets.push(created);
  writeLocalTickets(tickets);
  return created;
}

export const createTicket = submitTicket;

export async function getMyTickets(usuario) {
  if (isGasConfigured()) {
    const data = await callGas('my_tickets', { usuario });
    const list = Array.isArray(data?.tickets) ? data.tickets : [];
    return sortTicketsDesc(list.map((t) => normalizeTicket(t, { usuario })));
  }

  const tickets = readLocalTickets().filter((t) => t.usuario === usuario);
  return sortTicketsDesc(tickets);
}

export async function listTickets() {
  if (isGasConfigured()) {
    const data = await callGas('list_tickets');
    const list = Array.isArray(data?.tickets)
      ? data.tickets
      : Array.isArray(data?.rows)
        ? data.rows
        : null;
    if (!list) {
      const err = new Error('Respuesta inválida al listar los tickets.');
      err.code = 'GAS_INVALID_RESPONSE';
      throw err;
    }
    return sortTicketsDesc(list.map((t) => normalizeTicket(t)));
  }

  return sortTicketsDesc(readLocalTickets());
}
