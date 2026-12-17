// Notebook (no estilo do NotebookLM): fontes, trechos com citação, Estúdio e áudio.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempEnv } from './helpers.js';

tempEnv('notebooks');
fs.mkdirSync(process.env.CASA_DATA_DIR, { recursive: true });
const nbs = await import('../server/lib/notebooks.js');

const lorem = (word, n) => Array.from({ length: n }, (_, i) => `Parágrafo ${i} sobre ${word}. ${'Texto de apoio. '.repeat(20)}`).join('\n\n');

test('cria, lista, renomeia e isola os notebooks por dono', () => {
  const nb = nbs.createNotebook('ana');
  assert.equal(nb.title, 'Notebook sem título');
  nbs.renameNotebook('ana', nb.id, 'Direito Tributário');
  assert.equal(nbs.listNotebooks('ana')[0].title, 'Direito Tributário');
  assert.equal(nbs.getNotebook('bruno', nb.id), null, 'outro usuário não vê');
  assert.throws(() => nbs.deleteNotebook('bruno', nb.id), /não encontrado/);
  assert.ok(nbs.deleteNotebook('ana', nb.id));
  assert.equal(nbs.listNotebooks('ana').length, 0);
});

test('fontes de texto: guarda fora do banco, ativa/desativa e monta o contexto numerado', () => {
  const nb = nbs.createNotebook('ana');
  const a = nbs.addTextSource('ana', nb.id, { name: 'Impostos', text: lorem('ICMS', 60) });
  nbs.addTextSource('ana', nb.id, { name: 'Pessoas', text: lorem('férias', 60) });
  assert.throws(() => nbs.addTextSource('ana', nb.id, { text: 'curto' }), /legível/);
  let full = nbs.getNotebook('ana', nb.id);
  assert.equal(full.sources.length, 2);
  assert.ok(!JSON.stringify(nbs.publicNotebook(full)).includes('Texto de apoio'), 'o texto não vai para a lista');

  const ctx = nbs.buildContext(full, { query: 'qual a regra do ICMS?', budget: 12000 });
  assert.ok(ctx.text.startsWith('[1] (fonte: Impostos)'));
  assert.ok(ctx.truncated);
  const names = new Set(Object.values(ctx.citations).map(c => c.name));
  assert.deepEqual([...names], ['Impostos'], 'a busca prefere a fonte que fala do assunto');

  const studio = nbs.buildContext(full, { budget: 12000 });
  assert.deepEqual(new Set(Object.values(studio.citations).map(c => c.name)), new Set(['Impostos', 'Pessoas']), 'o Estúdio usa todas as fontes');

  nbs.updateSource('ana', nb.id, a.id, { enabled: false });
  full = nbs.getNotebook('ana', nb.id);
  assert.ok(!nbs.buildContext(full).text.includes('ICMS'), 'fonte desativada fica de fora');
  nbs.removeSource('ana', nb.id, a.id);
  assert.equal(nbs.getNotebook('ana', nb.id).sources.length, 1);
});

test('Estúdio: valida o tipo, limpa a resposta e pega o título do conteúdo', () => {
  const nb = nbs.createNotebook('ana');
  assert.throws(() => nbs.studioMessages(nb, 'resumo'), /fonte/);
  nbs.addTextSource('ana', nb.id, { name: 'Nota', text: lorem('orçamento', 3) });
  const full = nbs.getNotebook('ana', nb.id);
  assert.throws(() => nbs.studioMessages(full, 'xyz'), /desconhecido/);
  const { messages } = nbs.studioMessages(full, 'mapa', { focus: 'para gestores' });
  assert.match(messages[0].content, /MAPA MENTAL/);
  assert.match(messages[0].content, /para gestores/);
  const out = nbs.startOutput('ana', nb.id, 'resumo');
  const done = nbs.finishOutput('ana', nb.id, out.id, '```markdown\n# Orçamento 2027\n\nTexto do resumo com detalhes suficientes para passar.\n```');
  assert.equal(done.status, 'pronto');
  assert.equal(done.title, 'Orçamento 2027');
  assert.ok(!done.content.includes('```'));
  nbs.editOutput('ana', nb.id, out.id, { content: '# Novo\n\ntexto' });
  assert.equal(nbs.getNotebook('ana', nb.id).outputs[0].content, '# Novo\n\ntexto');
});

test('roteiro do áudio: JSON ou "Ana:/Bruno:", sem citações', () => {
  const json = nbs.parseScript('Claro! {"titulo":"Ep. 1","falas":[{"quem":"A","texto":"Olá [2]"},{"quem":"B","texto":"Oi"}]}');
  assert.equal(json.title, 'Ep. 1');
  assert.deepEqual(json.lines, [{ speaker: 'A', text: 'Olá' }, { speaker: 'B', text: 'Oi' }]);
  const plain = nbs.parseScript('Ana: Bem-vindos!\n**Bruno:** Hoje falamos de impostos.');
  assert.deepEqual(plain.lines.map(l => l.speaker), ['A', 'B']);
});

test('junta WAVs do mesmo formato com pausa entre as falas', () => {
  const wav = samples => {
    const data = Buffer.alloc(samples * 2);
    const h = Buffer.alloc(44);
    h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
    h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(24000, 24); h.writeUInt32LE(48000, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
    h.write('data', 36); h.writeUInt32LE(data.length, 40);
    return Buffer.concat([h, data]);
  };
  const joined = nbs.joinWavs([wav(100), wav(50)], { gap: 0.01 });
  assert.equal(nbs.parseWav(joined).data.length, (100 + 240 + 50) * 2);
  const other = wav(10); other.writeUInt32LE(22050, 24);
  assert.equal(nbs.joinWavs([wav(10), other]), null, 'formatos diferentes não se misturam');
});

test('materiais que ficaram "gerando" viram erro ao reiniciar', () => {
  const nb = nbs.createNotebook('ana');
  nbs.addTextSource('ana', nb.id, { name: 'X', text: lorem('x', 2) });
  const out = nbs.startOutput('ana', nb.id, 'faq');
  nbs.recoverStuckOutputs();
  const after = nbs.getNotebook('ana', nb.id).outputs.find(o => o.id === out.id);
  assert.equal(after.status, 'erro');
});

test('página HTML criada na pasta durante a resposta vira artefato', async () => {
  const path = await import('node:path');
  const { htmlFileArtifacts } = await import('../server/lib/fileArtifacts.js');
  const root = fs.mkdtempSync(path.join(process.env.CASA_DATA_DIR, 'ws-'));
  fs.writeFileSync(path.join(root, 'velho.html'), '<html><body>antigo</body></html>');
  const since = Date.now() + 5000;
  const later = new Date(since + 1000);
  fs.mkdirSync(path.join(root, 'saida'));
  fs.writeFileSync(path.join(root, 'saida', 'grafico_interativo.html'), '<!doctype html><html><head><title>Explorador</title></head><body><canvas></canvas></body></html>');
  fs.utimesSync(path.join(root, 'saida', 'grafico_interativo.html'), later, later);
  fs.writeFileSync(path.join(root, 'nota.txt'), 'x');
  const arts = htmlFileArtifacts(root, since);
  assert.equal(arts.length, 1, 'só o arquivo novo, e só .html');
  assert.equal(arts[0].type, 'html');
  assert.equal(arts[0].title, 'Explorador');
  assert.equal(arts[0].path, 'saida/grafico_interativo.html');
  const { extractArtifacts } = await import('../src/artifacts.js');
  const list = extractArtifacts([{ role: 'assistant', id: 'm1', text: 'pronto', fileArtifacts: arts }]);
  assert.equal(list[0].id, arts[0].id);
  assert.match(list[0].versions[0].content, /canvas/);
});

test('instruções: gráficos conhecidos vão no bloco interativo e artefatos não viram arquivo', async () => {
  const { FORMAT_PROMPT } = await import('../server/lib/formatPrompt.js');
  const { CODE_PROMPT } = await import('../server/lib/agentTools.js');
  assert.match(CODE_PROMPT, /NÃO use Python/);
  assert.match(FORMAT_PROMPT(), /"resumo":true/);
  assert.match(FORMAT_PROMPT(), /nunca diga para salvar ou abrir um arquivo no navegador/);
  assert.match(FORMAT_PROMPT({ agent: true }), /abrem sozinhas como artefato/);
});
