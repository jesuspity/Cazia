import test from 'node:test';
import assert from 'node:assert/strict';
import { tempEnv } from './helpers.js';

tempEnv('tokensaver');
const { relevantExcerpt, compactOld, getTokenSaver, setTokenSaver, SHORT_FORMAT_PROMPT } = await import('../server/lib/tokenSaver.js');
const { FORMAT_PROMPT } = await import('../server/lib/formatPrompt.js');

test('trechos relevantes de um anexo grande', () => {
  const filler = 'texto qualquer sem relação nenhuma. '.repeat(60);
  const doc = `${filler}${'Capítulo sobre fotossíntese e clorofila nas plantas. '.repeat(20)}${filler.repeat(20)}`;
  const out = relevantExcerpt(doc, 'Explique a fotossíntese', 4000);
  assert.ok(out.length < doc.length / 4);
  assert.match(out, /fotossíntese/);
  assert.match(out, /omitido/);
  assert.equal(relevantExcerpt('curto', 'x', 4000), 'curto');
});

test('compacta mensagens antigas e mantém as recentes', () => {
  const long = 'a'.repeat(5000);
  const msgs = Array.from({ length: 6 }, (_, i) => ({ role: i % 2 ? 'assistant' : 'user', content: long }));
  const out = compactOld(msgs);
  assert.ok(out[0].content.length < 1700 && out[1].content.length < 900);
  assert.equal(out[5].content.length, 5000);
});

test('opções por usuário e prompt enxuto', () => {
  assert.equal(getTokenSaver('ana').concise, false);
  setTokenSaver('ana', { concise: true, inventada: true });
  assert.deepEqual(Object.keys(getTokenSaver('ana')).includes('inventada'), false);
  assert.equal(getTokenSaver('ana').concise, true);
  assert.equal(getTokenSaver('bia').concise, false);
  assert.ok(SHORT_FORMAT_PROMPT().length * 4 < FORMAT_PROMPT({ agent: false }).length);
});
