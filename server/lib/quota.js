// Quanto ainda resta de cada modelo: limites que os provedores mandam nos cabeçalhos x-ratelimit-*
// (Groq, Cerebras, Mistral…), a cota diária dos modelos :free do OpenRouter, o uso da assinatura
// do ChatGPT (janela de 5 horas e semanal) e, quando não há nada disso, os pedidos feitos hoje.
import path from 'node:path';
import { DATA_DIR, readJSON, writeJSON } from './storage.js';
import { resolveKey } from './settings.js';
import { readRateLimits } from './chatgpt.js';

const FILE = path.join(DATA_DIR, 'quota.json');
const state = readJSON(FILE, { headers: {}, counts: {}, blocked: {} });
state.headers ||= {}; state.counts ||= {}; state.blocked ||= {};
let saveTimer = null;
const save = () => { clearTimeout(saveTimer); saveTimer = setTimeout(() => writeJSON(FILE, state), 2000); saveTimer.unref?.(); };
const isFreeRoute = id => /:free$|^openrouter\/free$/.test(String(id || ''));
const today = () => new Date().toISOString().slice(0, 10); // dia em UTC, como contam os provedores

// "2m59.56s", "7.66s", "120ms", "30", data ISO ou época → milissegundos até renovar.
export function parseReset(value) {
  const text = String(value ?? '').trim();
  if (!text) return null;
  if (/^\d+(\.\d+)?$/.test(text)) {
    const n = Number(text);
    if (n > 1e12) return Math.max(0, n - Date.now()); // época em ms
    if (n > 1e9) return Math.max(0, n * 1000 - Date.now()); // época em s
    return n * 1000; // segundos
  }
  const parts = [...text.matchAll(/(\d+(?:\.\d+)?)(ms|h|m|s|d)/g)];
  if (parts.length) return parts.reduce((t, [, n, u]) => t + Number(n) * ({ ms: 1, s: 1000, m: 60000, h: 3600000, d: 86400000 })[u], 0);
  const date = Date.parse(text);
  return Number.isFinite(date) ? Math.max(0, date - Date.now()) : null;
}

/** Lê os cabeçalhos x-ratelimit-* de uma resposta. Devolve null quando não há nenhum. */
export function parseRateHeaders(headers) {
  const windows = {};
  for (const [rawName, value] of headers) {
    const m = rawName.toLowerCase().match(/^x-ratelimit-(limit|remaining|reset)(?:-(requests|tokens))?(?:-(day|hour|minute|second))?$/);
    if (!m) continue;
    const [, field, kind = 'requests', period = ''] = m;
    const id = `${kind}${period ? `-${period}` : ''}`;
    windows[id] ||= { kind, period };
    if (field === 'reset') windows[id].resetMs = parseReset(value);
    else if (Number.isFinite(Number(value))) windows[id][field] = Number(value);
  }
  const list = Object.values(windows).filter(w => w.limit > 0 && Number.isFinite(w.remaining));
  return list.length ? list : null;
}

/** Chamado a cada resposta de um provedor de API (inclusive erros 429). */
export function recordResponse(provider, model, response) {
  if (!provider?.id || !model || !response?.headers) return;
  const key = `${provider.id}::${model}`;
  const day = today();
  const counts = state.counts[day] ||= {};
  counts[key] = (counts[key] || 0) + 1;
  counts[`@${provider.id}`] = (counts[`@${provider.id}`] || 0) + 1;
  if (isFreeRoute(model)) counts[`@${provider.id}:free`] = (counts[`@${provider.id}:free`] || 0) + 1;
  for (const old of Object.keys(state.counts)) if (old < new Date(Date.now() - 3 * 86400000).toISOString().slice(0, 10)) delete state.counts[old];
  let windows = parseRateHeaders(response.headers);
  // A Groq manda o limite de pedidos por dia e o de tokens por minuto sem dizer o período no nome.
  if (windows && /groq\.com/.test(provider.baseURL || '')) windows = windows.map(w => (w.period ? w : { ...w, period: w.kind === 'requests' ? 'day' : 'minute' }));
  if (windows) state.headers[key] = { at: Date.now(), windows: windows.map(w => ({ ...w, resetAt: w.resetMs != null ? Date.now() + w.resetMs : null, resetMs: undefined })) };
  if (response.status === 429) {
    const retry = parseReset(response.headers.get('retry-after')) ?? 60000;
    state.blocked[key] = { until: Date.now() + Math.max(retry, 30000), at: Date.now() };
  } else if (response.ok) delete state.blocked[key];
  save();
}

// ---------- OpenRouter ----------
const orCache = new Map();
async function openRouterKey(provider, settings) {
  const cached = orCache.get(provider.id);
  if (cached && Date.now() - cached.at < 5 * 60 * 1000) return cached.value;
  let value = null;
  try {
    const key = resolveKey(provider, settings);
    if (key) {
      const response = await fetch(`${provider.baseURL}/key`, { headers: { Authorization: `Bearer ${key}` }, signal: AbortSignal.timeout(8000) });
      if (response.ok) value = (await response.json())?.data || null;
    }
  } catch { /* sem rede: fica sem o dado */ }
  orCache.set(provider.id, { at: Date.now(), value });
  return value;
}

const pct = (remaining, limit) => Math.max(0, Math.min(100, Math.round((remaining / limit) * 100)));
const PERIOD = { day: 'dia', hour: 'hora', minute: 'minuto', second: 'segundo' };
const when = ms => {
  if (!ms) return '';
  const date = new Date(ms);
  const sameDay = date.toDateString() === new Date().toDateString();
  return sameDay ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
};
const fmt = n => (n >= 1e6 ? `${(n / 1e6).toFixed(1)} mi` : n >= 1e4 ? `${Math.round(n / 1000)} mil` : String(n));

function fromHeaders(key) {
  const rec = state.headers[key];
  if (!rec) return null;
  // Janela que já renovou volta a ficar cheia.
  const windows = rec.windows.map(w => (w.resetAt && w.resetAt < Date.now() ? { ...w, remaining: w.limit } : w));
  // A que mais pesa: pedidos por dia, depois pedidos, depois tokens.
  const rank = w => (w.kind === 'requests' ? 0 : 2) + (w.period === 'day' || (!w.period && w.kind === 'requests' && w.limit >= 100) ? 0 : 1);
  const main = [...windows].sort((a, b) => rank(a) - rank(b))[0];
  const detail = windows.map(w => `${w.kind === 'requests' ? 'pedidos' : 'tokens'}${w.period ? ` por ${PERIOD[w.period]}` : ''}: ${fmt(w.remaining)} de ${fmt(w.limit)}${w.resetAt && w.resetAt > Date.now() ? ` (renova ${when(w.resetAt)})` : ''}`);
  return { percent: pct(main.remaining, main.limit), label: `${pct(main.remaining, main.limit)}%`, detail: `Limite informado pelo provedor · ${detail.join(' · ')}`, source: 'headers', at: rec.at };
}

/**
 * Situação de cada modelo pedido: { [key]: { percent|null, label, detail, source } }.
 * percent é o quanto ainda resta (0 a 100) quando dá para saber.
 */
export async function quotaFor(models, providers, settings) {
  const day = today();
  const counts = state.counts[day] || {};
  const byId = new Map(providers.map(p => [p.id, p]));
  const out = {};
  const chatgpt = new Map();
  const openrouter = new Map();
  for (const p of providers) {
    if (p.type === 'chatgpt' && models.some(m => m.providerID === p.id)) chatgpt.set(p.id, readRateLimits(p.id));
    if (/openrouter\.ai/.test(p.baseURL || '') && models.some(m => m.providerID === p.id)) openrouter.set(p.id, openRouterKey(p, settings));
  }
  const limits = Object.fromEntries(await Promise.all([...chatgpt].map(async ([id, promise]) => [id, await promise.catch(() => null)])));
  const orKeys = Object.fromEntries(await Promise.all([...openrouter].map(async ([id, promise]) => [id, await promise.catch(() => null)])));

  for (const m of models) {
    const provider = byId.get(m.providerID);
    if (!provider) continue;
    const used = counts[m.key] || 0;
    const blocked = state.blocked[m.key];
    if (provider.type === 'chatgpt') {
      const l = limits[provider.id];
      if (!l) { out[m.key] = { percent: null, label: '—', detail: 'Não foi possível ler o uso da assinatura (entre na conta em Configurações).', source: 'chatgpt' }; continue; }
      const parts = [[1, l.primary], [2, l.secondary]].filter(([, w]) => w);
      const left = parts.length ? Math.min(...parts.map(([, w]) => 100 - w.used)) : null;
      const label = w => (!w.minutes ? 'período' : w.minutes >= 1440 * 25 ? 'mês' : w.minutes >= 1440 * 6 ? 'semana' : w.minutes >= 1440 ? `${Math.round(w.minutes / 1440)} dias` : `${Math.round(w.minutes / 60)} horas`);
      out[m.key] = {
        percent: l.allowed === false ? 0 : left === null ? null : Math.max(0, Math.round(left)),
        label: l.allowed === false ? '0%' : left === null ? '—' : `${Math.max(0, Math.round(left))}%`,
        detail: `Assinatura ChatGPT${l.plan ? ` ${l.plan}` : ''} · ${parts.map(([, w]) => `${label(w)}: ${Math.max(0, 100 - w.used)}% livre${w.resetsAt ? ` (renova ${when(w.resetsAt)})` : ''}`).join(' · ')}. O limite vale para todos os modelos desta conta.`,
        source: 'chatgpt'
      };
      continue;
    }
    if (blocked && blocked.until > Date.now()) {
      out[m.key] = { percent: 0, label: '0%', detail: `O provedor recusou por limite de uso (erro 429). Libera por volta de ${when(blocked.until)}.`, source: 'blocked' };
      continue;
    }
    const head = fromHeaders(m.key);
    if (head) { out[m.key] = head; continue; }
    const key = orKeys[provider.id];
    if (key && (m.free || isFreeRoute(m.id))) {
      // OpenRouter: modelos :free têm cota diária por conta (50 pedidos; 1000 para quem já comprou US$ 10 em créditos).
      const limit = key.is_free_tier === false ? 1000 : 50;
      const spent = counts[`@${provider.id}:free`] || 0;
      out[m.key] = { percent: pct(limit - spent, limit), label: `${pct(limit - spent, limit)}%`, detail: `OpenRouter: cota diária dos modelos grátis, ${Math.max(0, limit - spent)} de ${limit} pedidos restantes hoje (contados pela Cazia; renova à meia-noite UTC). Vale para todos os modelos :free da conta.`, source: 'openrouter' };
      continue;
    }
    if (key && key.limit_remaining !== null && key.limit_remaining !== undefined && key.limit > 0) {
      out[m.key] = { percent: pct(key.limit_remaining, key.limit), label: `${pct(key.limit_remaining, key.limit)}%`, detail: `OpenRouter: US$ ${Number(key.limit_remaining).toFixed(2)} de US$ ${Number(key.limit).toFixed(2)} de crédito restantes.`, source: 'openrouter' };
      continue;
    }
    out[m.key] = used
      ? { percent: null, label: `${used} hoje`, detail: `O provedor não informa o limite restante. Pedidos feitos hoje (UTC) a este modelo: ${used}.`, source: 'count' }
      : { percent: null, label: '—', detail: 'O provedor não informa o limite restante, e o modelo ainda não foi usado hoje.', source: 'none' };
  }
  return out;
}
