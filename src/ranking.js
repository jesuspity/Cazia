// Pontuação e ordem dos modelos: a mesma conta no servidor (modelo Automático) e na interface (seletor
// e prévia em Configurações → Automático e inteligência). JavaScript puro, sem React.
//
// Custo efetivo (US$ por milhão de tokens, mistura 3:1 entrada:saída):
//   grátis → 0,0001 · assinatura (ChatGPT) → 0,05 (ajustável) · pago → preço · pago sem preço → desconhecido.
// Custo-benefício = inteligência ÷ custo efetivo. Notas estimadas pelo nome (≈) valem 10% menos.
// Modelos com falha permanente saem; instáveis ou com cota esgotada vão para o fim.

export const FREE_COST = 0.0001;
export const DEFAULT_SUBSCRIPTION_COST = 0.05;
export const ESTIMATE_PENALTY = 0.9;

const finite = v => typeof v === 'number' && Number.isFinite(v);

/** Custo efetivo do modelo, ou null quando é pago e o preço é desconhecido. */
export function effectiveCost(intel, opts = {}) {
  if (!intel) return null;
  if (intel.billing === 'subscription') return finite(opts.subscriptionCost) && opts.subscriptionCost >= 0 ? Math.max(opts.subscriptionCost, FREE_COST) : DEFAULT_SUBSCRIPTION_COST;
  if (intel.billing === 'free' || intel.cost === 0) return FREE_COST;
  return finite(intel.cost) ? intel.cost : null;
}

/** Nota usada nas contas: a estimada pelo nome vale 10% menos que a real. */
export function effectiveIndex(intel) {
  const index = finite(intel?.index) ? intel.index : 0;
  return intel?.source === 'estimate' ? index * ESTIMATE_PENALTY : index;
}

/** Inteligência ÷ custo (null quando o custo é desconhecido). */
export function valueScore(intel, opts = {}) {
  const cost = effectiveCost(intel, opts);
  return cost === null ? null : effectiveIndex(intel) / cost;
}

const realFirst = (a, b) => (a.intel?.source === 'estimate' ? 1 : 0) - (b.intel?.source === 'estimate' ? 1 : 0);

/** 1 quando o modelo deve ir para o fim (instável ou sem cota). */
export function penaltyOf(model, { health = {}, quota = {} } = {}) {
  const status = health[model.key]?.status || model.health?.status;
  return status === 'limited' || quota[model.key]?.percent === 0 ? 1 : 0;
}

export const isBroken = (model, { health = {} } = {}) => (health[model.key]?.status || model.health?.status) === 'broken';

/**
 * Compara dois modelos para a estratégia (value, cheap, smart). Negativo: "a" vem antes.
 * ctx = { health, quota, opts: { subscriptionCost } }.
 */
export function compareModels(a, b, strategy, ctx = {}) {
  const opts = ctx.opts || {};
  const p = penaltyOf(a, ctx) - penaltyOf(b, ctx);
  if (p) return p;
  const ia = effectiveIndex(a.intel);
  const ib = effectiveIndex(b.intel);
  const ca = effectiveCost(a.intel, opts);
  const cb = effectiveCost(b.intel, opts);
  if (strategy === 'smart') {
    if (ib !== ia) return ib - ia;
    if (ca === null || cb === null) return (ca === null) - (cb === null);
    return ca - cb || realFirst(a, b);
  }
  // Custo desconhecido vai para o fim nas estratégias que dependem do preço; entre eles, o mais inteligente.
  if (ca === null || cb === null) {
    if (ca === null && cb === null) return ib - ia || realFirst(a, b);
    return ca === null ? 1 : -1;
  }
  if (strategy === 'cheap') return ca - cb || ib - ia || realFirst(a, b);
  // value (padrão)
  const va = ia / ca;
  const vb = ib / cb;
  return vb - va || realFirst(a, b) || ib - ia;
}

/** Ordena uma lista (sem alterar a original), tirando os com falha permanente. */
export function sortModels(models, strategy, ctx = {}) {
  return models.filter(m => m.intel && !isBroken(m, ctx)).sort((a, b) => compareModels(a, b, strategy, ctx));
}

const fmt = (n, digits) => Number(n).toLocaleString('pt-BR', { maximumFractionDigits: digits });
/** A conta mostrada na interface: "57 ÷ 0,0001" ou "61 ÷ 0,52 = 117". */
export function valueExplain(intel, opts = {}) {
  const cost = effectiveCost(intel, opts);
  const index = effectiveIndex(intel);
  const shown = fmt(index, 1);
  if (cost === null) return `${shown} ÷ ? (sem preço)`;
  if (cost === FREE_COST) return `${shown} ÷ 0,0001 (grátis)`;
  return `${shown} ÷ ${fmt(cost, 4)} = ${fmt(index / cost, 0)}`;
}
