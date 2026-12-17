// Painel do administrador (Configurações → Uso): consumo de cada usuário por hora ou por dia, num período
// escolhido, com comparação com o período anterior, divisão por usuário e modelo e mapa de atividade.
// Lê as respostas guardadas nas conversas (tokens do provedor, ou ≈ 4 caracteres por token quando faltam).
// Dia e hora seguem o relógio deste computador. Nada sai do servidor além de números agregados.
import { db } from './db.js';
import { getSettings } from './settings.js';
import { loadUsers } from './auth.js';
import { usageOf } from './limits.js';

const num = v => (Number.isFinite(Number(v)) ? Number(v) : 0);
const pad = n => String(n).padStart(2, '0');
const dayStr = d => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const hourKey = d => `${dayStr(d)}T${pad(d.getHours())}`;
const startOfDay = d => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const parseDay = s => { const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(s || '')); return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null; };

export const MAX_DAYS = 366;
export const MAX_HOURLY_DAYS = 14;

/** Período pedido → início (meia-noite do 1º dia), fim (meia-noite depois do último) e tamanho do balde. */
export function resolveRange({ from, to, bucket } = {}, now = Date.now()) {
  const today = startOfDay(new Date(now));
  let end = parseDay(to) || today;
  let start = parseDay(from) || end;
  if (start > end) [start, end] = [end, start];
  const days = Math.min(MAX_DAYS, Math.round((end - start) / 86400000) + 1);
  start = new Date(end.getFullYear(), end.getMonth(), end.getDate() - days + 1);
  const wanted = bucket === 'day' || bucket === 'hour' ? bucket : (days <= 3 ? 'hour' : 'day');
  const kind = wanted === 'hour' && days > MAX_HOURLY_DAYS ? 'day' : wanted;
  const endExclusive = new Date(end.getFullYear(), end.getMonth(), end.getDate() + 1);
  return { start, endExclusive, days, bucket: kind, from: dayStr(start), to: dayStr(end) };
}

function makeBuckets(range) {
  const list = [];
  const index = new Map();
  for (let d = new Date(range.start); d < range.endExclusive;) {
    const key = range.bucket === 'hour' ? hourKey(d) : dayStr(d);
    index.set(key, list.length);
    list.push({ key, ts: d.getTime(), day: dayStr(d), hour: range.bucket === 'hour' ? d.getHours() : null, users: {}, tokens: 0, messages: 0, cost: 0 });
    d = range.bucket === 'hour' ? new Date(d.getFullYear(), d.getMonth(), d.getDate(), d.getHours() + 1) : new Date(d.getFullYear(), d.getMonth(), d.getDate() + 1);
  }
  return { list, index };
}

/**
 * Função pura (testável): rows = [{ owner, doc }] de conversas, users = [{ username, name, admin, limits }].
 */
export function buildAdminUsage(rows, users, prices, params = {}, now = Date.now()) {
  const range = resolveRange(params, now);
  const span = range.endExclusive - range.start;
  const prevStart = new Date(range.start.getTime() - span).getTime();
  const { list: buckets, index } = makeBuckets(range);
  const only = params.user || '';
  const names = new Map(users.map(u => [u.username, u]));
  const perUser = new Map();
  const perModel = new Map();
  const heat = Array.from({ length: 7 }, () => new Array(24).fill(0));
  const hourOfDay = new Array(24).fill(0);
  const totals = { messages: 0, tokens: 0, input: 0, output: 0, cost: 0, estimated: 0 };
  const previous = { messages: 0, tokens: 0, cost: 0 };

  const userEntry = name => {
    let entry = perUser.get(name);
    if (!entry) {
      const known = names.get(name);
      entry = { username: name, name: known?.name || name, admin: Boolean(known?.admin), removed: !known, messages: 0, tokens: 0, input: 0, output: 0, cost: 0, lastAt: 0, spark: new Array(buckets.length).fill(0), models: new Map() };
      perUser.set(name, entry);
    }
    return entry;
  };

  const count = (owner, message) => {
    if (message.role !== 'assistant' || !message.model) return;
    const at = num(message.createdAt);
    if (at < prevStart || at >= range.endExclusive.getTime()) return;
    if (only && owner !== only) return;
    const u = message.usage || {};
    let input = num(u.prompt_tokens ?? u.input_tokens);
    let output = num(u.completion_tokens ?? u.output_tokens);
    const estimated = !(input || output);
    if (estimated) output = Math.ceil(String(message.text || '').length / 4);
    const key = `${message.providerID || ''}::${message.model}`;
    const price = prices[key];
    const cost = price ? (input * num(price.in) + output * num(price.out)) / 1e6 : 0;
    const tokens = input + output;
    if (at < range.start.getTime()) { previous.messages += 1; previous.tokens += tokens; previous.cost += cost; return; }
    const date = new Date(at);
    const slot = buckets[index.get(range.bucket === 'hour' ? hourKey(date) : dayStr(date))];
    if (!slot) return;
    const mine = slot.users[owner] || (slot.users[owner] = { tokens: 0, messages: 0, cost: 0 });
    mine.tokens += tokens; mine.messages += 1; mine.cost += cost;
    slot.tokens += tokens; slot.messages += 1; slot.cost += cost;
    heat[date.getDay()][date.getHours()] += 1;
    hourOfDay[date.getHours()] += 1;
    totals.messages += 1; totals.tokens += tokens; totals.input += input; totals.output += output; totals.cost += cost; if (estimated) totals.estimated += 1;
    const entry = userEntry(owner);
    entry.messages += 1; entry.tokens += tokens; entry.input += input; entry.output += output; entry.cost += cost; entry.lastAt = Math.max(entry.lastAt, at);
    entry.spark[index.get(slot.key)] += tokens;
    entry.models.set(key, (entry.models.get(key) || 0) + tokens);
    const model = perModel.get(key) || { key, provider: message.providerName || message.providerID || '', model: message.model, messages: 0, tokens: 0, cost: 0, subscription: /^chatgpt/i.test(key), priced: Boolean(price), users: new Set() };
    model.messages += 1; model.tokens += tokens; model.cost += cost; model.users.add(owner);
    perModel.set(key, model);
  };

  for (const { owner, doc } of rows) {
    let chat; try { chat = JSON.parse(doc); } catch { continue; }
    for (const message of chat.messages || []) {
      count(owner, message);
      for (const older of message.versions || []) count(owner, { ...older, role: 'assistant' });
    }
  }
  // Todos os usuários aparecem, mesmo sem uso (para ver quem não usou).
  for (const u of users) if (!only || u.username === only) userEntry(u.username);

  const usersOut = [...perUser.values()].map(e => {
    const top = [...e.models.entries()].sort((a, b) => b[1] - a[1])[0];
    const activeBuckets = e.spark.filter(v => v > 0).length;
    const { models, ...rest } = e;
    const lim = names.get(e.username);
    return { ...rest, share: totals.tokens ? e.tokens / totals.tokens : 0, topModel: top ? top[0].split('::').slice(1).join('::') : '', activeBuckets, limits: lim?.admin ? null : lim?.limits || null, today: names.has(e.username) ? usageOf(e.username, now) : null };
  }).sort((a, b) => b.tokens - a.tokens || a.name.localeCompare(b.name));

  const peak = buckets.reduce((best, b) => (b.tokens > (best?.tokens || 0) ? b : best), null);
  return {
    range: { from: range.from, to: range.to, days: range.days, bucket: range.bucket, hourlyMax: MAX_HOURLY_DAYS },
    totals: { ...totals, users: usersOut.filter(u => u.messages > 0).length },
    previous,
    buckets: buckets.map(({ key, ts, day, hour, users: byUser, tokens, messages, cost }) => ({ key, ts, day, hour, users: byUser, tokens, messages, cost })),
    users: usersOut,
    models: [...perModel.values()].map(m => ({ ...m, users: m.users.size })).sort((a, b) => b.tokens - a.tokens),
    heat, hourOfDay,
    peak: peak && peak.tokens ? { key: peak.key, tokens: peak.tokens, messages: peak.messages } : null,
    generatedAt: now
  };
}

/** Lê as conversas de todos os usuários (ou de um) no período, com um dia de folga para o período anterior. */
export function adminUsageReport(params = {}, now = Date.now()) {
  const range = resolveRange(params, now);
  const since = range.start.getTime() - (range.endExclusive - range.start) - 86400000;
  const rows = db.prepare('SELECT owner, doc FROM chats WHERE updated_at >= ?').all(since);
  const users = loadUsers().map(u => ({ username: u.username, name: u.name || u.username, admin: Boolean(u.admin), limits: u.limits || null }));
  return buildAdminUsage(rows, users, getSettings().modelPrices || {}, params, now);
}
