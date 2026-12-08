import { hashScryptPassword, normalizeRole } from './lib.js';

const [, , usuario, digitos, rolArg] = process.argv;
const validRoles = new Set(['participante', 'staff']);

if (!usuario || !/^\d{3}$/.test(digitos || '') || (rolArg && !validRoles.has(rolArg))) {
  console.error('Uso: node server/hash-account.js <Usuario> <3digitos> [participante|staff]');
  console.error('Ejemplo: node server/hash-account.js FirefliesGaming2032 010 staff');
  process.exit(1);
}

const hash = hashScryptPassword(`${usuario}_${digitos}`);

if (rolArg) {
  console.log(JSON.stringify({ usuario, rol: normalizeRole(rolArg), hash }, null, 2));
} else {
  console.log(hash);
}
