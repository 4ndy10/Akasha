import { normalizeRole } from './lib.js';

const [, , usuarioArg, faccionArg = 'Taller', nombreArg, rolArg = 'participante', avatarArg = null] = process.argv;
const validRoles = new Set(['participante', 'staff']);
const usuario = String(usuarioArg || '').trim();

if (!usuario || /\s/.test(usuario) || !validRoles.has(rolArg)) {
  console.error('Uso: node server/hash-account.js <Usuario> [faccion] [nombreVisible] [participante|staff] [avatar]');
  console.error('Ejemplo: node server/hash-account.js PruebaPiloto2032 Fireflies Piloto participante');
  process.exit(1);
}

const entry = {
  usuario,
  faccion: String(faccionArg || 'Taller').trim() || 'Taller',
  nombreVisible: String(nombreArg || usuario).trim() || usuario,
  rol: normalizeRole(rolArg),
  avatar: avatarArg && avatarArg !== 'null' ? avatarArg : null,
};

console.log(JSON.stringify(entry, null, 2));
