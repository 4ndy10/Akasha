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

function normalizeTicket(raw, fallback = {}) {
  const src = raw && typeof raw === 'object' ? raw : {};
  return {
    id: String(src.id || src.folio || src.ticketId || fallback.id || generateTicketId()),
    fecha: String(src.fecha || src.timestamp || src.createdAt || fallback.fecha || new Date().toISOString()),
    usuario: String(src.usuario || fallback.usuario || ''),
    faccion: String(src.faccion || fallback.faccion || ''),
    sospechoso: String(src.sospechoso || fallback.sospechoso || ''),
    motivo: String(src.motivo || fallback.motivo || ''),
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
  if (!Array.isArray(parsed)) return [];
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
}) {
  if (isGasConfigured()) {
    const data = await callGas('submit_ticket', {
      usuario,
      faccion,
      sospechoso,
      motivo,
      singlePerUser: Boolean(singlePerUser),
    });
    const raw = data?.ticket && typeof data.ticket === 'object' ? data.ticket : data;
    return normalizeTicket(raw, {
      usuario,
      faccion,
      sospechoso,
      motivo,
      fecha: new Date().toISOString(),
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
    fecha: new Date().toISOString(),
    usuario,
    faccion,
    sospechoso,
    motivo,
  });
  tickets.push(created);
  writeLocalTickets(tickets);
  return created;
}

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
    const list = Array.isArray(data?.tickets) ? data.tickets : [];
    return sortTicketsDesc(list.map((t) => normalizeTicket(t)));
  }

  return sortTicketsDesc(readLocalTickets());
}
