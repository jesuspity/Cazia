import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-selfdev-'));
process.env.CASA_DATA_DIR = path.join(tmp, 'data');
process.env.CASA_WORKSPACES_DIR = path.join(tmp, 'ws');
const { forbiddenFile, parseChanged, bumpVersion, addChangelog, fixPrompt, improvePrompt } = await import('../server/lib/selfdev.js');
const { dissatisfied, logError, readErrors, errorsByIds } = await import('../server/lib/errorlog.js');
const { cleanStudioText, parseImageBrief } = await import('../server/lib/notebooks.js');

test('arquivos protegidos nunca entram numa versão feita pela IA', () => {
  for (const f of ['data/chats.db', 'users.json', 'apis.json', '.env', 'config/.env.local', 'por.traineddata', 'node_modules/x/index.js', '../fora.txt', '/etc/passwd', '.git/config'])
    assert.ok(forbiddenFile(f), f);
  for (const f of ['server/index.js', 'src/App.jsx', 'CHANGELOG.md', 'tests/novo.test.js', 'AGENTS.md']) assert.ok(!forbiddenFile(f), f);
});

test('lista de mudados ignora as pastas da conversa', () => {
  const out = parseChanged(' M src/App.jsx\n?? .home/x\n?? .tmp/dist/a.js\n?? node_modules\nR  a.js -> b.js\n?? tests/novo.test.js\n');
  assert.deepEqual(out, ['src/App.jsx', 'b.js', 'tests/novo.test.js']);
});

test('sobe a versão conforme o tipo', () => {
  assert.equal(bumpVersion('6.9.1', 'correcao'), '6.9.2');
  assert.equal(bumpVersion('6.9.1', 'aprimoramento'), '6.10.0');
});

test('histórico ganha a seção nova no topo e não duplica', () => {
  const src = '# Histórico de versões\n\n## 6.9.1 — Antes\n\n- item\n';
  const out = addChangelog(src, '6.9.2', 'Correção', ['Feita pela Cazia.']);
  assert.ok(out.indexOf('## 6.9.2') < out.indexOf('## 6.9.1'));
  assert.equal(addChangelog(out, '6.9.2', 'De novo', ['x']), out);
});

test('pedidos para a IA levam o contexto dos erros e as diretrizes', () => {
  const p = fixPrompt([{ kind: 'insatisfacao', category: 'reclamacao', message: 'as cores estão erradas', hint: 'Resposta anterior: …', model: 'm1', provider: 'P', mode: 'chat', at: '2026-12-18' }], 'foque no tema azul');
  assert.match(p, /as cores estão erradas/);
  assert.match(p, /AGENTS\.md/);
  assert.match(p, /foque no tema azul/);
  assert.match(improvePrompt('deixar o botão maior'), /deixar o botão maior/);
});

test('reconhece reclamações e ignora pedidos normais', () => {
  for (const t of ['as cores estão erradas', 'não era isso que eu pedi', 'não funcionou', 'continua com o mesmo erro', 'você inventou esse número', 'os gráficos vieram cortados'])
    assert.ok(dissatisfied(t), t);
  for (const t of ['obrigado, ficou ótimo', 'pode resumir o texto?', 'faça uma apresentação sobre energia', ''])
    assert.ok(!dissatisfied(t), t);
});

test('erros ganham identificador para escolher vários', () => {
  logError({ kind: 'insatisfacao', message: 'não era isso', user: 'ana' });
  logError({ kind: 'servidor', message: 'falhou' });
  const { errors } = readErrors();
  assert.equal(errors.length, 2);
  assert.ok(errors.every(e => /^[0-9a-f]{12}$/.test(e.id)));
  assert.equal(errors[1].kind, 'insatisfacao');
  assert.deepEqual(errorsByIds([errors[1].id]).map(e => e.message), ['não era isso']);
});

test('limpeza do Estúdio não quebra scripts de páginas HTML', () => {
  const html = '<!doctype html><html><body><p>Fato [3].</p><script>new Chart(c,{data:{datasets:[{data:[45, 30, 25]}]}});x.datasets[0]</script></body></html>';
  const out = cleanStudioText(html);
  assert.match(out, /data:\[45, 30, 25\]/);
  assert.match(out, /datasets\[0\]/);
  assert.match(out, /<p>Fato\.<\/p>/);
});

test('roteiro de imagem aceita quebra de linha dentro do texto', () => {
  const brief = parseImageBrief(`{"titulo":"T","prompt":"${'a'.repeat(90)}\nsegunda linha"}`);
  assert.equal(brief.title, 'T');
  assert.match(brief.prompt, /segunda linha/);
});

test('resumo de falha dos testes mostra o nome do teste e corta linhas enormes', async () => {
  const { failureTail } = await import('../server/lib/updater.js');
  const huge = 'x'.repeat(5000);
  const out = ['✔ ok (1ms)', `✖ prompt do kit (3ms)`, 'ℹ tests 2', 'ℹ fail 1', '', '✖ failing tests:', '', 'test at tests/a.test.js:1:1', '✖ prompt do kit (3ms)', `  AssertionError: ${huge}`].join('\n');
  const t = failureTail(out);
  assert.match(t, /✖ failing tests:/);
  assert.match(t, /✖ prompt do kit/);
  assert.ok(t.length < 700);
  assert.match(failureTail('a\nb\n✖ um teste (1ms)\nc'), /✖ um teste/);
});
