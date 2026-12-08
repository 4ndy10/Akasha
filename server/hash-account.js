import { hashScryptPassword } from './lib.js';

const [, , usuario, digitos] = process.argv;

if (!usuario || !/^\d{3}$/.test(digitos || '')) {
  console.error('Uso: node server/hash-account.js <Usuario> <3digitos>');
  console.error('Ejemplo: node server/hash-account.js FirefliesGaming2032 104');
  process.exit(1);
}

const password = `${usuario}_${digitos}`;
console.log(hashScryptPassword(password));
