import test from 'node:test';
import assert from 'node:assert/strict';
import { buildAdminUsage, resolveRange } from '../server/lib/usageAdmin.js';

const at = (d, h, m = 0) => new Date(2026, 11, d, h, m).getTime();
const msg = (when, tokens, model = 'm1') => ({ role: 'assistant', model, providerID: 'p', createdAt: when, usage: { prompt_tokens: tokens - 10, completion_tokens: 10 }, text: 'x' });
const chat = (owner, messages) => ({ owner, doc: JSON.stringify({ messages }) });
const users = [{ username: 'ana', name: 'Ana', admin: false }, { username: 'bia', name: 'Bia', admin: false }, { username: 'zed', name: 'Zed', admin: false }];
const NOW = at(17, 18);

test('uso admin: um dia vira 24 baldes de hora e soma por usuário', () => {
  const rows = [chat('ana', [msg(at(17, 9, 5), 100), msg(at(17, 9, 40), 50), msg(at(17, 14), 200)]), chat('bia', [msg(at(17, 14, 30), 300)])];
  const r = buildAdminUsage(rows, users, {}, { from: '2026-12-17', to: '2026-12-17' }, NOW);
  assert.equal(r.range.bucket, 'hour');
  assert.equal(r.buckets.length, 24);
  assert.equal(r.buckets[9].tokens, 150);
  assert.equal(r.buckets[14].users.ana.tokens, 200);
  assert.equal(r.buckets[14].users.bia.tokens, 300);
  assert.equal(r.totals.tokens, 650);
  assert.equal(r.totals.messages, 4);
  assert.equal(r.users[0].username, 'ana');
  assert.equal(r.users.find(u => u.username === 'zed').messages, 0);
  assert.equal(r.peak.key.endsWith('T14'), true);
});

test('uso admin: vários dias, filtro por usuário, período anterior e custo', () => {
  const rows = [chat('ana', [msg(at(10, 8), 100), msg(at(16, 8), 1000000), msg(at(17, 8), 500)]), chat('bia', [msg(at(16, 9), 40)])];
  const prices = { 'p::m1': { in: 1, out: 1 } };
  const r = buildAdminUsage(rows, users, prices, { from: '2026-12-16', to: '2026-12-17', user: 'ana' }, NOW);
  assert.equal(r.range.days, 2);
  assert.equal(r.users.length, 1);
  assert.equal(r.totals.tokens, 1000500);
  assert.ok(Math.abs(r.totals.cost - 1.0005) < 1e-9);
  assert.equal(r.previous.messages, 0);
  const wide = buildAdminUsage(rows, users, prices, { from: '2026-12-16', to: '2026-12-17', bucket: 'day' }, NOW);
  assert.equal(wide.buckets.length, 2);
  assert.equal(wide.users.find(u => u.username === 'bia').tokens, 40);
});

test('uso admin: período longo usa dias e o limite de horas é respeitado', () => {
  assert.equal(resolveRange({ from: '2026-11-01', to: '2026-12-17' }, NOW).bucket, 'day');
  assert.equal(resolveRange({ from: '2026-11-01', to: '2026-12-17', bucket: 'hour' }, NOW).bucket, 'day');
  assert.equal(resolveRange({ from: '2026-12-10', to: '2026-12-17', bucket: 'hour' }, NOW).bucket, 'hour');
  assert.equal(resolveRange({}, NOW).days, 1);
});

test('uso admin: horas seguem o fuso pedido, não o do servidor', () => {
  const utc13 = Date.UTC(2026, 11, 17, 13, 8);
  const rows = [chat('ana', [msg(utc13, 100)])];
  const now = Date.UTC(2026, 11, 17, 13, 30);
  const sp = buildAdminUsage(rows, users, {}, { from: '2026-12-17', to: '2026-12-17', tz: 'America/Sao_Paulo' }, now);
  assert.equal(sp.range.tz, 'America/Sao_Paulo');
  assert.equal(sp.buckets.length, 24);
  assert.equal(sp.buckets[10].tokens, 100); // 13h UTC = 10h em Brasília
  assert.equal(sp.peak.key.endsWith('T10'), true);
  const utc = buildAdminUsage(rows, users, {}, { from: '2026-12-17', to: '2026-12-17', tz: 'UTC' }, now);
  assert.equal(utc.buckets[13].tokens, 100);
  const bad = buildAdminUsage(rows, users, {}, { tz: 'Nao/Existe' }, now);
  assert.ok(bad.range.tz);
  // Mensagem de 02h UTC ainda é "ontem" em Brasília.
  const late = buildAdminUsage([chat('ana', [msg(Date.UTC(2026, 11, 17, 2, 0), 50)])], users, {}, { from: '2026-12-16', to: '2026-12-16', tz: 'America/Sao_Paulo' }, now);
  assert.equal(late.buckets[23].tokens, 50);
});
