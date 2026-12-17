import test from 'node:test';
import assert from 'node:assert/strict';
import { parseTextToolCalls, flattenForText, textToolsPrompt } from '../server/lib/browserAgent.js';

test('lê a chamada de ferramenta escrita em texto', () => {
  const r = parseTextToolCalls('Vou clicar.\n<tool_call>{"name":"click","arguments":{"ref":"e3"}}</tool_call>');
  assert.equal(r.text, 'Vou clicar.');
  assert.equal(r.calls.length, 1);
  assert.equal(r.calls[0].name, 'click');
  assert.deepEqual(JSON.parse(r.calls[0].arguments), { ref: 'e3' });
});

test('ignora ferramenta desconhecida, bloco quebrado e bloco cortado', () => {
  assert.equal(parseTextToolCalls('<tool_call>{"name":"rm","arguments":{}}</tool_call>ok').calls.length, 0);
  assert.equal(parseTextToolCalls('<tool_call>{quebrado</tool_call>fim').text, 'fim');
  assert.equal(parseTextToolCalls('texto <tool_call>{"name":"cl').text, 'texto');
});

test('transforma o histórico com ferramentas em mensagens de texto', () => {
  const flat = flattenForText([
    { role: 'user', content: 'abra' },
    { role: 'assistant', content: 'ok', tool_calls: [{ id: 'a1', type: 'function', function: { name: 'tabs_list', arguments: '{}' } }] },
    { role: 'tool', tool_call_id: 'a1', content: '[]' }
  ]);
  assert.equal(flat.length, 3);
  assert.match(flat[1].content, /<tool_call>\{"name":"tabs_list"/);
  assert.match(flat[2].content, /^Resultado de tabs_list:\n\[\]/);
  assert.match(textToolsPrompt(), /read_page/);
});

test('o prompt do ChatGPT no navegador não manda "só texto"', async () => {
  const { buildPrompt } = await import('../server/lib/chatgpt.js');
  const text = buildPrompt([{ role: 'system', content: 'S' }, { role: 'user', content: 'oi' }], { browser: true });
  assert.match(text, /<tool_call>/);
  assert.doesNotMatch(text, /não tente usar ferramentas/);
  assert.match(buildPrompt([{ role: 'user', content: 'oi' }]), /não tente usar ferramentas/);
});
