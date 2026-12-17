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

// Hora e dia no fuso de quem olha o painel (o navegador envia o fuso). Na VPS o relógio costuma estar em UTC,
// então usar o fuso do servidor deslocava as horas.
const WEEKDAY = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
const formatters = new Map();
export const validZone = tz => {
  if (!tz || typeof tz !== 'string' || tz.length > 64) return '';
  try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return tz; } catch { return ''; }
};
const systemZone = () => Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
function formatter(tz) {
  let f = formatters.get(tz);
  if (!f) {
    f = new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', weekday: 'short' });
    formatters.set(tz, f);
  }
  return f;
}
/** Partes da data de um instante no fuso tz. */
export function zonedParts(ms, tz) {
  const o = {};
  for (const p of formatter(tz).formatToParts(ms)) o[p.type] = p.value;
  const h = Number(o.hour) % 24;
  return { y: Number(o.year), m: Number(o.month), d: Number(o.day), h, min: Number(o.minute), dow: WEEKDAY[o.weekday] ?? 0, day: `${o.year}-${o.month}-${o.day}` };
}
/** Instante (ms) da meia-noite do dia "AAAA-MM-DD" no fuso tz. */
function dayStartMs(day, tz) {
  const [y, m, d] = day.split('-').map(Number);
  const target = Date.UTC(y, m - 1, d);
  let guess = target;
  for (let i = 0; i < 3; i += 1) {
    const p = zonedParts(guess, tz);
    const diff = Date.UTC(p.y, p.m - 1, p.d, p.h, p.min) - target;
    if (!diff) break;
    guess -= diff;
  }
  return guess;
}
const shiftDay = (day, n) => { const [y, m, d] = day.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return `${t.getUTCFullYear()}-${pad(t.getUTCMonth() + 1)}-${pad(t.getUTCDate())}`; };
const isDay = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
const dayNumber = day => { const [y, m, d] = day.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };

export const MAX_DAYS = 366;
export const MAX_HOURLY_DAYS = 14;

/** Período pedido → início (meia-noite do 1º dia), fim (meia-noite depois do último) e tamanho do balde. */
export function resolveRange({ from, to, bucket, tz } = {}, now = Date.now()) {
  const zone = validZone(tz) || systemZone();
  const today = zonedParts(now, zone).day;
  let end = isDay(to) ? to : today;
  let start = isDay(from) ? from : end;
  if (start > end) [start, end] = [end, start];
  const days = Math.min(MAX_DAYS, dayNumber(end) - dayNumber(start) + 1);
  start = shiftDay(end, -(days - 1));
  const wanted = bucket === 'day' || bucket === 'hour' ? bucket : (days <= 3 ? 'hour' : 'day');
  const kind = wanted === 'hour' && days > MAX_HOURLY_DAYS ? 'day' : wanted;
  return { startMs: dayStartMs(start, zone), endMs: dayStartMs(shiftDay(end, 1), zone), days, bucket: kind, from: start, to: end, tz: zone };
}

function makeBuckets(range) {
  const list = [];
  const index = new Map();
  for (let t = range.startMs; t < range.endMs; t += 3600000) {
    const p = zonedParts(t, range.tz);
    const key = range.bucket === 'hour' ? `${p.day}T${pad(p.h)}` : p.day;
    if (index.has(key)) continue;
    index.set(key, list.length);
    list.push({ key, ts: t, day: p.day, hour: range.bucket === 'hour' ? p.h : null, users: {}, tokens: 0, messages: 0, cost: 0 });
  }
  return { list, index };
}

/**
 * Função pura (testável): rows = [{ owner, doc }] de conversas, users = [{ username, name, admin, limits }].
 */
export function buildAdminUsage(rows, users, prices, params = {}, now = Date.now()) {
  const range = resolveRange(params, now);
  const span = range.endMs - range.startMs;
  const prevStart = range.startMs - span;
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
    if (at < prevStart || at >= range.endMs) return;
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
    if (at < range.startMs) { previous.messages += 1; previous.tokens += tokens; previous.cost += cost; return; }
    const zp = zonedParts(at, range.tz);
    const slot = buckets[index.get(range.bucket === 'hour' ? `${zp.day}T${pad(zp.h)}` : zp.day)];
    if (!slot) return;
    const mine = slot.users[owner] || (slot.users[owner] = { tokens: 0, messages: 0, cost: 0 });
    mine.tokens += tokens; mine.messages += 1; mine.cost += cost;
    slot.tokens += tokens; slot.messages += 1; slot.cost += cost;
    heat[zp.dow][zp.h] += 1;
    hourOfDay[zp.h] += 1;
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
    range: { from: range.from, to: range.to, days: range.days, bucket: range.bucket, hourlyMax: MAX_HOURLY_DAYS, tz: range.tz },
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
  const since = range.startMs - (range.endMs - range.startMs) - 86400000;
  const rows = db.prepare('SELECT owner, doc FROM chats WHERE updated_at >= ?').all(since);
  const users = loadUsers().map(u => ({ username: u.username, name: u.name || u.username, admin: Boolean(u.admin), limits: u.limits || null }));
  return buildAdminUsage(rows, users, getSettings().modelPrices || {}, params, now);
}
