// Índice de inteligência e custo de cada modelo, e a ordem do modelo "Automático".
//
// Fonte do índice: API gratuita da Artificial Analysis (https://artificialanalysis.ai/api-reference),
// com a chave do administrador (Configurações → Modelos ou "artificial_analysis.api_key" no apis.json).
// Os dados ficam só neste computador (data/intelligence.json): a licença é de uso interno, sem redistribuição.
// Sem chave, ou para modelos que não estão na lista, o índice é estimado pelo nome (marcado com ≈).
import path from 'node:path';
import { DATA_DIR, readJSON, writeJSON } from './storage.js';
import { getSettings, resolveKey } from './settings.js';
import { getMeta, setMeta } from './db.js';
import { cleanBackups } from './backups.js';
import { tierOf } from '../../src/modelTiers.js';
import { sortModels, valueScore, DEFAULT_SUBSCRIPTION_COST } from '../../src/ranking.js';

const FILE = path.join(DATA_DIR, 'intelligence.json');
const AA_URL = process.env.CASA_AA_URL || 'https://artificialanalysis.ai/api/v2/language/models/free';
const REFRESH_MS = 24 * 60 * 60 * 1000;
const ESTIMATE = { top: 55, balanced: 40, fast: 27 };
export const STRATEGIES = {
  value: { label: 'Custo-benefício', hint: 'Inteligência dividida pelo custo (grátis conta como 0,0001)' },
  smart: { label: 'Maior inteligência', hint: 'Os mais inteligentes primeiro' },
  cheap: { label: 'Econômico', hint: 'Os mais baratos primeiro; entre eles, o mais inteligente' },
  custom: { label: 'Minha ordem', hint: 'A ordem que você definiu' }
};
/** Custo considerado para assinaturas (ChatGPT) no ranking, em US$ por milhão de tokens. */
export function subscriptionCost(settings = getSettings()) {
  const v = Number(settings.rankingSubscriptionCost);
  return Number.isFinite(v) && v >= 0 && v <= 10 ? v : DEFAULT_SUBSCRIPTION_COST;
}

let cache = null;
let refreshing = null;
const load = () => (cache ||= readJSON(FILE, { at: 0, models: [], error: '' }));

export function intelKey(settings = getSettings()) {
  const conf = settings.intel || {};
  return resolveKey({ apiKey: conf.apiKey || '', keyRef: conf.keyRef || 'artificial_analysis.api_key' }, settings);
}

const num = v => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);

/** Lê o formato da API (campos podem variar entre versões). */
export function parseAA(payload) {
  const list = Array.isArray(payload) ? payload : (payload?.data || payload?.models || []);
  return list.map(m => {
    const ev = m.evaluations || {};
    const pr = m.pricing || {};
    const index = num(ev.artificial_analysis_intelligence_index ?? m.intelligence_index ?? m.artificial_analysis_intelligence_index);
    const priceIn = num(pr.price_1m_input_tokens ?? pr.input);
    const priceOut = num(pr.price_1m_output_tokens ?? pr.output);
    const blended = num(pr.price_1m_blended_3_to_1) ?? (priceIn !== null && priceOut !== null ? (3 * priceIn + priceOut) / 4 : null);
    // Velocidade de saída (tokens por segundo, mediana medida pela Artificial Analysis).
    const speed = num(m.median_output_tokens_per_second ?? m.output_speed ?? m.speed);
    return { slug: String(m.slug || m.id || ''), name: String(m.name || m.slug || ''), creator: String(m.model_creator?.name || m.creator || ''), index, priceIn, priceOut, blended, speed: speed && speed > 0 ? Math.round(speed) : null };
  }).filter(m => m.slug && m.index !== null);
}

export function intelStatus() {
  const data = load();
  return { hasKey: Boolean(intelKey()), at: data.at, count: data.models.length, error: data.error || '', refreshing: Boolean(refreshing) };
}

export async function refreshIntel({ force = false } = {}) {
  const data = load();
  const key = intelKey();
  if (!key) return intelStatus();
  if (!force && Date.now() - data.at < REFRESH_MS && data.models.length) return intelStatus();
  if (refreshing) { await refreshing; return intelStatus(); }
  refreshing = (async () => {
    try {
      const response = await fetch(AA_URL, { headers: { 'x-api-key': key, Accept: 'application/json', 'User-Agent': 'Cazia' }, signal: AbortSignal.timeout(20000) });
      if (response.status === 401) throw new Error('Chave da Artificial Analysis inválida.');
      if (response.status === 429) throw new Error('Limite de consultas da Artificial Analysis atingido; tento de novo mais tarde.');
      if (!response.ok) throw new Error(`Artificial Analysis respondeu HTTP ${response.status}.`);
      const models = parseAA(await response.json());
      if (!models.length) throw new Error('A Artificial Analysis não devolveu modelos.');
      cache = { at: Date.now(), models, error: '' };
    } catch (error) {
      cache = { ...load(), error: error.message, at: load().models.length ? load().at : 0 };
    }
    writeJSON(FILE, cache);
  })();
  try { await refreshing; } finally { refreshing = null; }
  return intelStatus();
}

// ---------- Ligação entre o nome do modelo no provedor e o da Artificial Analysis ----------
const DROP = new Set(['instruct', 'chat', 'preview', 'latest', 'it', 'versatile', 'exp', 'experimental', 'free', 'hf', 'turbo', 'online', 'thinking', 'reasoning', 'non', 'model', 'beta', 'fp8', 'v']);
export function tokens(text) {
  return String(text || '').toLowerCase()
    .replace(/^models\//, '').replace(/^[^/]*\//, '').replace(/:[a-z]+$/, '')
    .replace(/(\d)\.(\d)/g, '$1-$2')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/([a-z])(\d)/g, '$1-$2').replace(/(\d)([a-z]{2,})/g, '$1-$2')
    .split('-').filter(t => t && !DROP.has(t) && !/^20\d{2}$|^\d{4}$|^\d{6,8}$/.test(t));
}
const VARIANTS = new Set(['lite', 'mini', 'nano', 'pro', 'max', 'plus', 'flash', 'small', 'medium', 'large', 'ultra', 'air', 'instant', 'haiku', 'sonnet', 'opus', 'coder', 'vision', 'scout', 'maverick', 'sol', 'astra', 'luna', 'terra', 'codex', 'high', 'low', 'minimal']);
const numeric = list => list.filter(t => /\d/.test(t)).sort().join(',');

export function matchAA(model, list = load().models) {
  const mine = tokens(model.id);
  if (!mine.length) return null;
  const set = new Set(mine);
  let best = null;
  for (const aa of list) {
    const theirs = tokens(aa.slug);
    if (!theirs.length || theirs[0] !== mine[0] || numeric(theirs) !== numeric(mine)) continue;
    const other = new Set(theirs);
    // Palavras que mudam o modelo (lite, mini, pro…) precisam bater dos dois lados.
    if ([...set, ...other].some(t => VARIANTS.has(t) && !(set.has(t) && other.has(t)))) continue;
    const inter = [...set].filter(t => other.has(t)).length;
    const score = inter / new Set([...set, ...other]).size;
    if (score < 0.75) continue;
    // Variantes com e sem raciocínio: modelos com nível de esforço ficam com a maior nota.
    const reasoning = /reason|thinking/.test(aa.slug);
    const prefer = model.effort?.levels?.length ? reasoning : !reasoning;
    const rank = score + (prefer ? 0.01 : 0);
    if (!best || rank > best.rank) best = { ...aa, rank };
  }
  return best;
}

// ---------- Custo ----------
/** Como o provedor cobra: grátis, assinatura ou pago (US$ por milhão de tokens). */
export function billingOf(provider, model) {
  if (provider?.billing && provider.billing !== 'auto') return provider.billing;
  if (!provider) return 'paid';
  if (provider.type === 'chatgpt') return 'subscription';
  if (model?.free) return 'free';
  const id = String(provider.id || '').toLowerCase();
  const url = String(provider.baseURL || '').toLowerCase();
  if (/^(freellmapi|freemodel|free-model|ollama|groq|google_ai_studio|google|gemini)/.test(id)) return 'free';
  if (/freemodel\.dev|freellm|api\.groq\.com|generativelanguage\.googleapis\.com|127\.0\.0\.1|localhost|\[::1\]/.test(url)) return 'free';
  const modelID = String(model?.id || '');
  if ((id.startsWith('openrouter') || /openrouter\.ai/.test(url)) && (/:free$/.test(modelID) || modelID === 'openrouter/free')) return 'free';
  return 'paid';
}

export function describeModel(model, provider, settings = getSettings()) {
  const manual = settings.modelIntel?.[model.key] || {};
  const aa = manual.slug ? load().models.find(m => m.slug === manual.slug) : matchAA(model);
  let index = num(manual.index) ?? aa?.index ?? null;
  const source = num(manual.index) !== null ? 'manual' : aa ? 'aa' : 'estimate';
  if (index === null) index = ESTIMATE[tierOf(model)] ?? 40;
  const billing = billingOf(provider, model);
  const price = settings.modelPrices?.[model.key];
  let cost = null;
  if (price) cost = (3 * (Number(price.in) || 0) + (Number(price.out) || 0)) / 4;
  else if (billing === 'free' || billing === 'subscription') cost = 0;
  else if (aa?.blended !== null && aa?.blended !== undefined) cost = aa.blended;
  // Preço de tabela (US$ por milhão de tokens, 3:1 entrada:saída) da Artificial Analysis, ou o informado
  // pelo administrador: é o que aparece na interface, mesmo quando o provedor é grátis ou por assinatura.
  const listPrice = price ? cost : (aa?.blended ?? null);
  const intel = { index: Math.round(index), source, aaName: aa?.name || '', aaSlug: aa?.slug || '', billing, cost, price: listPrice, speed: aa?.speed ?? null };
  intel.value = valueScore(intel, { subscriptionCost: subscriptionCost(settings) });
  return intel;
}

/** Acrescenta "intel" a cada modelo da lista (para o seletor). */
export function withIntel(models, providers, settings = getSettings()) {
  const byId = new Map(providers.map(p => [p.id, p]));
  const all = settings.providers || [];
  return models.map(m => ({ ...m, intel: describeModel(m, all.find(p => p.id === m.providerID) || byId.get(m.providerID), settings) }));
}

// ---------- Modelo Automático ----------
const cleanOrder = list => (Array.isArray(list) ? list.map(String).filter(k => /^[^:]+::.+/.test(k) && !k.startsWith('auto::')).slice(0, 50) : []);
function rawAuto(owner) {
  try { const raw = JSON.parse(getMeta(`auto-model:${owner}`) || '{}'); return raw && typeof raw === 'object' ? raw : {}; } catch { return {}; }
}
/** Configuração do Automático do usuário; a estratégia que ele não escolheu segue o padrão do administrador. */
export function getAutoConfig(owner) {
  const raw = rawAuto(owner);
  const fallback = getSettings().userDefaults?.autoStrategy;
  return {
    strategy: STRATEGIES[raw.strategy] ? raw.strategy : (STRATEGIES[fallback] ? fallback : 'value'),
    // Sem lista própria, vale a do administrador.
    order: Array.isArray(raw.order) && raw.order.length ? raw.order : cleanOrder(getSettings().userDefaults?.order),
    backups: cleanBackups(raw.backups),
    ownStrategy: Boolean(STRATEGIES[raw.strategy]),
    ownOrder: Array.isArray(raw.order) && raw.order.length > 0
  };
}
export function setAutoConfig(owner, patch) {
  const next = { ...rawAuto(owner) };
  if (STRATEGIES[patch.strategy]) next.strategy = patch.strategy;
  if (patch.strategy === '') delete next.strategy;
  if (Array.isArray(patch.order)) next.order = [...new Set(patch.order.map(String).filter(k => /^[^:]+::.+/.test(k) && !k.startsWith('auto::')))].slice(0, 50);
  if (Array.isArray(patch.backups)) next.backups = cleanBackups(patch.backups);
  setMeta(`auto-model:${owner}`, JSON.stringify(next));
  return getAutoConfig(owner);
}

/**
 * Ordena os modelos para a estratégia, com a mesma conta da interface (src/ranking.js). Ficam de fora os
 * com falha permanente; instáveis e sem cota (quota[key].percent === 0) vão para o fim.
 * Em "Minha ordem", só os escolhidos, na ordem definida.
 */
export function rankModels(models, strategy, { order = [], health = {}, quota = {}, settings = getSettings() } = {}) {
  const usable = models.filter(m => m.intel && health[m.key]?.status !== 'broken' && !m.key.startsWith('auto::'));
  if (strategy === 'custom') {
    const byKey = new Map(usable.map(m => [m.key, m]));
    const chosen = order.map(k => byKey.get(k)).filter(Boolean);
    return chosen.length ? chosen : rankModels(models, 'value', { health, quota, settings });
  }
  return sortModels(usable, STRATEGIES[strategy] ? strategy : 'value', { health, quota, opts: { subscriptionCost: subscriptionCost(settings) } });
}

export function autoModels() {
  return Object.entries(STRATEGIES).map(([id, s]) => ({ id: id, name: `Automático · ${s.label}`, key: `auto::${id}`, providerID: 'auto', providerName: 'Automático', auto: true, hint: s.hint }));
}
