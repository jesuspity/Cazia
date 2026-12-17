// Padrões do administrador para todos os usuários (autonomia do Agente, tema, estratégia do Automático e
// economia de tokens). Cada usuário pode mudar o que quiser: a escolha dele vale sobre o padrão.

import { cleanBackups } from './backups.js';

export const AUTONOMIES = ['plan', 'ask', 'auto'];
export const THEMES = ['light', 'dark'];

/** Valores seguros a partir do que veio do arquivo ou do formulário. `tokenIds` e `strategies` vêm de quem os conhece. */
export function normalizeUserDefaults(raw = {}, { tokenIds = [], strategies = [] } = {}) {
  const source = raw && typeof raw === 'object' ? raw : {};
  const saver = source.tokenSaver && typeof source.tokenSaver === 'object' ? source.tokenSaver : {};
  return {
    autonomy: AUTONOMIES.includes(source.autonomy) ? source.autonomy : 'auto',
    theme: THEMES.includes(source.theme) ? source.theme : 'light',
    autoStrategy: strategies.includes(source.autoStrategy) ? source.autoStrategy : 'value',
    tokenSaver: Object.fromEntries(tokenIds.map(id => [id, saver[id] === true])),
    // Lista do “Minha ordem” e modelos de reserva para quem não montou a própria.
    order: Array.isArray(source.order) ? [...new Set(source.order.map(String).filter(k => /^[^:]+::.+/.test(k) && !k.startsWith('auto::')))].slice(0, 50) : [],
    backups: cleanBackups(source.backups)
  };
}
