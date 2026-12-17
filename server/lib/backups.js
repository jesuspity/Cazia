// Modelos de reserva: quando o modelo escolhido não responde (limite de uso, sem saldo, fora do ar, resposta vazia),
// a Cazia passa para o próximo. Cada usuário define até 3 reservas; o administrador define o padrão de todos.
// No modo Automático, a própria lista ordenada já serve de reserva.

export const MAX_BACKUPS = 3;

const VALID_KEY = /^[^:]+::.+/;

/** Lista de chaves "provedor::modelo" sem repetidas, sem o Automático e com no máximo 3. */
export function cleanBackups(list) {
  if (!Array.isArray(list)) return [];
  return [...new Set(list.map(String).filter(key => VALID_KEY.test(key) && !key.startsWith('auto::')))].slice(0, MAX_BACKUPS);
}

/** Reservas que valem para o usuário: as dele, ou (se não escolheu nenhuma) o padrão do administrador. */
export function effectiveBackups({ mine = [], defaults = [] } = {}) {
  const own = cleanBackups(mine);
  if (own.length) return { keys: own, source: 'user' };
  const admin = cleanBackups(defaults);
  return admin.length ? { keys: admin, source: 'admin' } : { keys: [], source: 'none' };
}

/**
 * Sequência de tentativas para um modelo fixo: ele mesmo e depois as reservas, sem repetir.
 * `allowed(key)` diz se o usuário pode usar aquele modelo agora (provedor ativo, sem limite atingido…).
 */
export function backupChain(primaryKey, backups, allowed = () => true) {
  const out = [primaryKey];
  for (const key of backups) {
    if (!out.includes(key) && allowed(key)) out.push(key);
  }
  return out;
}

/** Erros que não adianta tentar de novo no mesmo modelo: limite do dia ou sem saldo. */
export const NO_RETRY_RE = /(per[- ]day|daily|insufficient (balance|funds)|payment required|out of credits|exceeded your (current )?quota|billing)/i;
