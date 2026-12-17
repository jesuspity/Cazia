import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanBackups, effectiveBackups, backupChain, NO_RETRY_RE } from '../server/lib/backups.js';

test('reservas: limpa, remove repetidas e o Automático, no máximo 3', () => {
  assert.deepEqual(cleanBackups(['a::1', 'a::1', 'auto::value', 'semdoispontos', 'b::2', 'c::3', 'd::4']), ['a::1', 'b::2', 'c::3']);
  assert.deepEqual(cleanBackups('x'), []);
});

test('reservas: as do usuário vencem; sem elas vale o padrão do administrador', () => {
  assert.deepEqual(effectiveBackups({ mine: ['a::1'], defaults: ['b::2'] }), { keys: ['a::1'], source: 'user' });
  assert.deepEqual(effectiveBackups({ mine: [], defaults: ['b::2'] }), { keys: ['b::2'], source: 'admin' });
  assert.deepEqual(effectiveBackups({}), { keys: [], source: 'none' });
});

test('sequência: o modelo escolhido primeiro, sem repetir e só com o que o usuário pode usar', () => {
  assert.deepEqual(backupChain('a::1', ['a::1', 'b::2', 'c::3'], k => k !== 'b::2'), ['a::1', 'c::3']);
});

test('limite do dia e falta de saldo não esperam para tentar de novo', () => {
  assert.ok(NO_RETRY_RE.test('Rate limit exceeded: free-models-per-day'));
  assert.ok(NO_RETRY_RE.test('Insufficient balance'));
  assert.ok(!NO_RETRY_RE.test('Provider temporarily rate-limited, retry shortly'));
});
