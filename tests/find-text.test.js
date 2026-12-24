import test from 'node:test';
import assert from 'node:assert/strict';
import { fold, findAll } from '../src/findText.js';

test('busca na conversa: ignora acentos e maiúsculas e devolve a posição no texto original', () => {
  const text = 'A AÇÃO do sol. ação';
  assert.deepEqual(findAll(text, 'acao').map(([a, b]) => text.slice(a, b)), ['AÇÃO', 'ação']);
  assert.deepEqual(findAll(text, 'ação').length, 2);
});
test('busca na conversa: acento separado, símbolos e quebra de linha', () => {
  const text = 'ac\u0327a\u0303o\nfinal (x+1)';
  assert.equal(text.slice(...findAll(text, 'acao final')[0]), 'ac\u0327a\u0303o\nfinal');
  assert.equal(findAll(text, '(x+1)').length, 1);
  assert.equal(findAll('emoji 😀 fim', 'fim')[0][0], 9);
});
test('busca na conversa: vazia, sem sobreposição e com limite', () => {
  assert.deepEqual(findAll('abc', '   '), []);
  assert.equal(findAll('aaaa', 'aa').length, 2);
  assert.equal(findAll('a'.repeat(50), 'a', 10).length, 10);
  assert.equal(fold('ÀÉ').out, 'ae');
});
