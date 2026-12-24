import { readServerData } from '../lib.js';

export function isTestBypassAllowed(session, _req = null) {
  if (!session?.usuario) return false;

  const isProdEnv = process.env.VERCEL === '1' || process.env.NODE_ENV === 'production';
  const envFlag = String(process.env.AKASHA_ALLOW_TEST_BYPASS ?? '').trim();

  if (isProdEnv) {
    if (envFlag !== '1') return false;
  } else if (envFlag === '0') {
    return false;
  }

  try {
    const { accounts = [] } = readServerData('accounts.json');
    const acc = accounts.find((a) => a.usuario === session.usuario);
    if (!acc) return false;
    return acc.rol === 'staff' || acc.excludeFromTickets === true;
  } catch {
    return false;
  }
}
