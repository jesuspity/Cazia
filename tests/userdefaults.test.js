import { test } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeUserDefaults } from '../server/lib/userDefaults.js';

const ctx = { tokenIds: ['concise', 'shortHistory'], strategies: ['value', 'smart'] };

test('padrões: valores inválidos voltam ao padrão (Automático, tema claro, custo-benefício)', () => {
  assert.deepEqual(normalizeUserDefaults({}, ctx), { autonomy: 'auto', theme: 'light', autoStrategy: 'value', tokenSaver: { concise: false, shortHistory: false }, order: [], backups: [] });
  assert.deepEqual(normalizeUserDefaults({ autonomy: 'xx', theme: 'neon', autoStrategy: 'zzz', tokenSaver: 5 }, ctx).autonomy, 'auto');
});

test('padrões: aceita valores válidos e ignora opções desconhecidas', () => {
  const out = normalizeUserDefaults({ autonomy: 'plan', theme: 'dark', autoStrategy: 'smart', tokenSaver: { concise: true, outra: true } }, ctx);
  assert.equal(out.autonomy, 'plan');
  assert.equal(out.theme, 'dark');
  assert.equal(out.autoStrategy, 'smart');
  assert.deepEqual(out.tokenSaver, { concise: true, shortHistory: false });
});
