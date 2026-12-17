// Limites de uso por usuário (mensagens e tokens por dia, custo estimado por mês).
// O consumo fica em data/limits-usage.json, contado a cada resposta. O dia e o mês seguem o relógio
// deste computador (renova à meia-noite). Administradores não têm limite, e o uso de contas próprias
// (Minhas contas, provider.owner === usuário) não conta: a conta é da pessoa.
import path from 'node:path';
import { DATA_DIR, readJSON, writeJSON } from './storage.js';

const FILE = path.join(DATA_DIR, 'limits-usage.json');
let state = null;
let saveTimer = null;
const load = () => (state ||= readJSON(FILE, { users: {} }));
function save() {
  clearTimeout(saveTimer);
  saveTimer = setTimeout(() => { try { writeJSON(FILE, load()); } catch { /* tenta de novo na próxima */ } }, 500);
  saveTimer.unref?.();
}
/** Grava já (usado nos testes e ao encerrar). */
export function flushLimits() { clearTimeout(saveTimer); writeJSON(FILE, load()); }

const pad = n => String(n).padStart(2, '0');
export const dayKey = (now = Date.now()) => { const d = new Date(now); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`; };
export const monthKey = (now = Date.now()) => dayKey(now).slice(0, 7);

/** Consumo atual (zera sozinho na virada do dia e do mês). */
export function usageOf(username, now = Date.now()) {
  const entry = load().users[username] || {};
  const today = entry.day === dayKey(now);
  const month = entry.month === monthKey(now);
  return { messages: today ? entry.messages || 0 : 0, tokens: today ? entry.tokens || 0 : 0, cost: month ? entry.cost || 0 : 0, day: dayKey(now), month: monthKey(now) };
}

/** Uso de conta própria (Minhas contas) não conta para o limite. */
export const isOwnAccount = (user, provider) => Boolean(provider?.owner && user && provider.owner === user.username);
const exempt = (user, provider) => !user || user.admin || !user.limits || isOwnAccount(user, provider);

const fmt = n => Number(n).toLocaleString('pt-BR');
/** Mensagem do limite atingido, ou '' quando pode enviar. */
export function limitProblem(user, provider, now = Date.now()) {
  if (exempt(user, provider)) return '';
  const l = user.limits;
  const used = usageOf(user.username, now);
  if (l.messagesPerDay && used.messages >= l.messagesPerDay) return `Você atingiu seu limite diário de ${fmt(l.messagesPerDay)} mensagens. Renova à meia-noite.`;
  if (l.tokensPerDay && used.tokens >= l.tokensPerDay) return `Você atingiu seu limite diário de ${fmt(l.tokensPerDay)} tokens. Renova à meia-noite.`;
  if (l.costPerMonth && used.cost >= l.costPerMonth) return `Você atingiu seu limite de custo do mês (US$ ${l.costPerMonth.toLocaleString('pt-BR', { minimumFractionDigits: 2 })}). Renova no dia 1º.`;
  return '';
}

/** Lança erro 429 quando o limite foi atingido. */
export function checkLimit(user, provider, now = Date.now()) {
  const problem = limitProblem(user, provider, now);
  if (problem) throw Object.assign(new Error(problem), { status: 429, limit: true });
}

/**
 * Soma o uso de uma resposta. tokens = entrada + saída; costPerM = custo efetivo do modelo em US$ por
 * milhão de tokens (preço da Artificial Analysis ou o informado em Uso), quando conhecido.
 */
export function recordUse(user, provider, { messages = 1, tokens = 0, costPerM = null } = {}, now = Date.now()) {
  if (!user || isOwnAccount(user, provider)) return;
  const all = load().users;
  const current = usageOf(user.username, now);
  const cost = Number.isFinite(costPerM) && costPerM > 0 ? (Math.max(0, tokens) * costPerM) / 1e6 : 0;
  all[user.username] = {
    day: current.day, month: current.month,
    messages: current.messages + Math.max(0, messages),
    tokens: current.tokens + Math.max(0, Math.round(tokens) || 0),
    cost: Math.round((current.cost + cost) * 1e6) / 1e6
  };
  save();
}

/** Para a tela Uso: consumo e limites (de uma pessoa, ou de todos para o administrador). */
export function limitsReport(users, now = Date.now()) {
  return users.map(u => ({ username: u.username, name: u.name, admin: Boolean(u.admin), limits: u.admin ? null : u.limits || null, used: usageOf(u.username, now) }));
}

/** Só para os testes. */
export function resetLimitsForTests() { state = { users: {} }; }
