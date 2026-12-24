#!/usr/bin/env node
// Codex de mentira para os testes: obedece ao que estiver escrito na mensagem do usuário.
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
if (args[0] === 'login') { console.log('Logged in using ChatGPT'); process.exit(0); }
if (args[0] !== 'exec') process.exit(1);
const dir = args[args.indexOf('-C') + 1];
const prompt = fs.readFileSync(0, 'utf8');
const say = event => process.stdout.write(`${JSON.stringify(event)}\n`);
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
const text = t => say({ type: 'item.completed', item: { id: 'item_0', type: 'agent_message', text: t } });
const tool = (id, name, a, structured) => say({ type: 'item.completed', item: { id, type: 'mcp_tool_call', server: 'casa', tool: name, arguments: a, status: 'completed', result: { content: [{ type: 'text', text: 'ok' }], structured_content: { summary: `${name} feito`, ...structured } } } });
const count = path.join(dir, '.vezes');
const time = (fs.existsSync(count) ? Number(fs.readFileSync(count, 'utf8')) : 0) + 1;
fs.writeFileSync(count, String(time));
fs.writeFileSync(path.join(dir, `.pedido-${time}`), prompt);
const task = /<mensagem_atual_do_usuario>\s*([\s\S]*?)\s*<\/mensagem_atual_do_usuario>/.exec(prompt)[1];

say({ type: 'turn.started' });
if (prompt.includes('CAI-NO-MEIO') && time === 1) {
  text('Escrevi o capítulo 1.');
  tool('item_1', 'write_file', { path: '01.md' }, { changed: ['01.md'] });
  tool('item_2', 'update_todos', { todos: [{ content: 'Capítulo 1', status: 'completed' }, { content: 'Capítulo 2', status: 'in_progress' }] });
  await sleep(50);
  process.stderr.write('stream disconnected before completion\n');
  process.exit(1);
}
if (prompt.includes('PARA-CEDO') && time === 1) {
  text('Fiz a primeira parte.');
  tool('item_1', 'update_todos', { todos: [{ content: 'Parte 1', status: 'completed' }, { content: 'Parte 2', status: 'pending' }] });
  say({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } });
  process.exit(0);
}
if (prompt.includes('DEMORA')) {
  text('Começo.');
  tool('item_1', 'write_file', { path: 'longo.md' }, { changed: ['longo.md'] });
  for (let i = 1; i <= Number(/DEMORA-(\d+)/.exec(prompt)?.[1] || 6); i += 1) { await sleep(250); text(`Parte ${i}.`); }
}
if (prompt.includes('FAZ-WORD')) { fs.mkdirSync(path.join(dir, 'pronto'), { recursive: true }); fs.writeFileSync(path.join(dir, 'pronto', 'Apostila.docx'), 'PK-teste'); fs.writeFileSync(path.join(dir, '01.md'), '# Capítulo\n\n:::atencao Prazo\nNão é **15**.\n:::\n'); }
tool('item_1', 'update_todos', { todos: [{ content: 'Tudo', status: 'completed' }] });
text(`Terminei (${time}): ${task.slice(0, 60)}`);
say({ type: 'turn.completed', usage: { input_tokens: 1, output_tokens: 1 } });
