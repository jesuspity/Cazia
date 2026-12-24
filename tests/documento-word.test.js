// Word com acabamento de apostila (create_document), esquemas e texto oficial das leis.
import test, { mock } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import dns from 'node:dns/promises';
import { tempEnv } from './helpers.js';

const dir = tempEnv('word');
process.env.CASA_PYTHON_DIR = path.join(dir, 'sem-python'); // os testes não dependem do Python do computador
const { buildDocx, splitDocument, alignHeadings, boxKind, flattenDocument, reportText, imageSize } = await import('../server/lib/richDocx.js');
const { parseFigure, figureFallback } = await import('../server/lib/figures.js');
const { lawUrn, splitArticles, pickArticles } = await import('../server/lib/laws.js');
const { runTool, TOOL_DEFINITIONS, AGENT_PROMPT, WORK_PROMPT } = await import('../server/lib/agentTools.js');
const { extractDocumentText } = await import('../server/lib/attachments.js');
const { OfficeParser } = await import('officeparser');
const root = path.join(fs.realpathSync(dir), 'pasta');
fs.mkdirSync(path.join(root, 'capitulos', 'figuras'), { recursive: true });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const { default: JSZip } = await import('jszip').catch(() => ({ default: null }));
const xmlOf = async buffer => (JSZip ? (await (await JSZip.loadAsync(buffer)).file('word/document.xml').async('string')) : '');

test('quadros, figuras e comandos são separados do texto, sem tocar em blocos de código', () => {
  const parts = splitDocument('Texto\n\n:::pegadinha Prazo\nNão é **15**.\n:::\n\n```figura\ntipo: ciclo\n- A\n- B\n```\n\n```js\n:::lei\n```\n\n[[quebra]]\nFim');
  assert.deepEqual(parts.map(p => p.type), ['md', 'box', 'figure', 'md', 'break', 'md']);
  assert.deepEqual([parts[1].kind, parts[1].title], ['pegadinha', 'Prazo']);
  assert.match(parts[3].text, /```js\n:::lei\n```/);
  assert.equal(boxKind('ATENÇÃO – PEGADINHA FGV'), 'pegadinha');
  assert.equal(boxKind('Memorização rápida'), 'memorizacao');
  assert.equal(boxKind('Art. 37'), '');
});

test('texto dentro da fórmula sai em pé e com os acentos na letra', async () => {
  const docx = await import('docx');
  const { mathToDocx } = await import('../server/lib/richDocx.js');
  const doc = new docx.Document({ sections: [{ children: [new docx.Paragraph({ children: [new docx.Math({ children: mathToDocx('x_{\\text{último à ação}}=\\dot{m}', docx) })] })] }] });
  const xml = await xmlOf(await docx.Packer.toBuffer(doc));
  assert.equal([...xml.matchAll(/<m:nor\/><\/m:rPr><m:t[^>]*>([^<]*)/g)].map(m => m[1]).join('').replace(/\u00a0/g, ' '), 'último à ação');
  assert.doesNotMatch(xml, /limUpp/);
  assert.match(xml, /<m:r><m:t>ṁ<\/m:t>/);
});

test('capítulos de arquivos diferentes ficam no mesmo nível', () => {
  const text = alignHeadings('# APOSTILA\n\n## CAPÍTULO 1\n### 1.1\n\n# 2. Meio ambiente\n## 2.1\n```\n# comentário\n```\n\n## CAPÍTULO 3\n### 3.1');
  assert.deepEqual(text.match(/^#+ .*$/gm), ['# APOSTILA', '## CAPÍTULO 1', '### 1.1', '## 2. Meio ambiente', '### 2.1', '# comentário', '## CAPÍTULO 3', '### 3.1']);
  assert.match(alignHeadings('# CAPÍTULO 1\n## 1.1'), /^## CAPÍTULO 1\n### 1\.1/, 'capítulo não vira título do documento');
});

test('monta o Word com quadros, tabela numerada, fórmula, destaque e figura, e devolve a conferência', async () => {
  const { buffer, report } = await buildDocx([
    '# Apostila', '## CAPÍTULO 1 – Normas', 'O ==prazo== é !!30 dias!!; custa R$ 10 e R$ 20.', ':::lei Lei 9.784, art. 49', 'Art. 49. Concluída a instrução…', '', 'I – inciso;', ':::',
    '**ATENÇÃO – PEGADINHA FGV** Não são 15 dias.', '', 'Tabela: Prazos', '', '| Ato | Prazo |', '|---|---|', '| Recurso | 10 dias |', '', '$$\\tau = \\mu \\frac{du}{dy}$$', '', '![Mapa](mapa.png)', '', '![Perdida](nao.png)', '', '## CAPÍTULO 2 – Fim', 'Texto.'
  ].join('\n'), { readImage: name => { if (name !== 'mapa.png') throw new Error('o arquivo não existe na pasta'); return PNG; } });
  assert.equal(buffer.subarray(0, 2).toString(), 'PK');
  assert.deepEqual([report.tables, report.figures, report.formulas], [1, 1, 1]);
  assert.deepEqual(report.boxes, { 'DISPOSITIVO LEGAL': 1, 'ATENÇÃO – PEGADINHA': 1 });
  assert.deepEqual(report.chapters.map(c => c.title), ['CAPÍTULO 1 – Normas', 'CAPÍTULO 2 – Fim']);
  assert.equal(report.warnings.length, 1);
  assert.match(reportText(report), /Corrija antes de entregar:\n- Imagem não encontrada: nao\.png/);
  const text = String((await OfficeParser.parseOffice(buffer, { fileType: 'docx' })).toText?.() ?? '');
  if (text) for (const piece of ['DISPOSITIVO LEGAL', 'ATENÇÃO – PEGADINHA FGV', 'Prazos', 'R$ 10 e R$ 20', '10 dias']) assert.ok(text.includes(piece), piece);
  const xml = await xmlOf(buffer);
  if (xml) {
    assert.match(xml, /<m:oMath>/);
    assert.match(xml, /w:highlight w:val="yellow"/);
    assert.match(xml, /w:tblHeader/);
    assert.equal(xml.match(/w:pageBreakBefore/g).length, 1, 'só o segundo capítulo começa em página nova');
    assert.ok(!/==|!!|:::/.test(xml), 'as marcações não aparecem no texto');
  }
});

test('relatório curto não troca de página a cada seção', async () => {
  const { buffer } = await buildDocx('# Relatório\n\n## Objetivo\nUm.\n\n## Resultado\nDois.');
  const xml = await xmlOf(buffer);
  if (xml) assert.doesNotMatch(xml, /pageBreakBefore/);
});

test('esquema: lê os itens, os filhos e as cores; sem o Python vira lista e avisa', async () => {
  const spec = parseFigure('tipo: fluxograma\ntitulo: PAR\n- Instauração: autoridade máxima\n  - Facultativa\n- **Defesa**: 30 dias {vermelho}');
  assert.deepEqual([spec.type, spec.title, spec.items.length], ['fluxograma', 'PAR', 2]);
  assert.deepEqual(spec.items[0].items.map(i => i.label), ['Facultativa']);
  assert.deepEqual([spec.items[1].label, spec.items[1].detail, spec.items[1].color], ['Defesa', '30 dias', 'vermelho']);
  assert.throws(() => parseFigure('tipo: pizza\n- a'), /desconhecido/);
  assert.deepEqual(parseFigure('tipo: matriz\nlinhas: Alta, Baixa\ncolunas: Leve | Grave').cols, ['Leve', 'Grave']);
  assert.match(figureFallback(spec), /- \*\*Instauração\*\*: autoridade máxima\n {2}- \*\*Facultativa\*\*/);
  const { report } = await buildDocx('```figura\ntipo: mapa\n- A: um\n- B: dois\n```', { drawFigures: async () => { throw new Error('falta o Python'); } });
  assert.equal(report.figures, 0);
  assert.match(report.warnings[0], /saíram como lista: falta o Python/);
});

test('create_document junta capítulos da pasta, acha as figuras ao lado deles e confere', async () => {
  fs.writeFileSync(path.join(root, 'capitulos', '01.md'), '## CAPÍTULO 1\nUm.\n\n![Esquema](figuras/e.png)');
  fs.writeFileSync(path.join(root, 'capitulos', '02.md'), '## CAPÍTULO 2\nDois.');
  fs.writeFileSync(path.join(root, 'capitulos', 'figuras', 'e.png'), PNG);
  const result = await runTool('create_document', { path: 'apostila.docx', title: 'APOSTILA', from_files: ['capitulos/01.md', 'capitulos/02.md'] }, { root });
  assert.match(result.output, /Documento criado: apostila\.docx[\s\S]*1 figuras[\s\S]*- CAPÍTULO 1[\s\S]*- CAPÍTULO 2[\s\S]*Nenhum problema/);
  assert.ok(fs.statSync(path.join(root, 'apostila.docx')).size > 3000);
  await assert.rejects(runTool('create_document', { path: 'x.docx', from_files: ['capitulos/03.md'] }, { root }), /Capítulo não encontrado: capitulos\/03\.md/);
  await assert.rejects(runTool('create_document', { path: 'x.docx', from_files: ['../../segredo.md'] }, { root }));
  await assert.rejects(runTool('create_document', { path: 'x.docx' }, { root }), /vazio/);
  await runTool('create_document', { path: 'antigo.odt', markdown: '# T\n\n:::conceito\nX ==y==\n:::' }, { root });
  assert.equal(flattenDocument(':::conceito Dose\nX ==y==\n:::'), '**CONCEITO – Dose**\n\nX y');
});

test('as instruções explicam o documento longo e as marcações', () => {
  const tool = TOOL_DEFINITIONS.find(t => t.name === 'create_document').description;
  for (const word of [':::tipo', 'pegadinha', 'from_files', '```figura', 'linha-do-tempo']) assert.ok(tool.includes(word), word);
  for (const prompt of [AGENT_PROMPT, WORK_PROMPT]) assert.match(prompt, /capitulos\/01\.md/);
});

test('tamanho de imagem PNG', () => assert.deepEqual(imageSize(PNG), { type: 'png', width: 1, height: 1 }));

const LAW = ['LEI Nº 9.784, DE 29 DE JANEIRO DE 1999', 'Art. 1º Esta Lei estabelece normas básicas.', '§ 1º Os preceitos…', 'Art. 49. Concluída a instrução, a Administração tem até trinta dias.', 'CAPÍTULO XI-A', 'DA DECISÃO COORDENADA', 'Art. 49-A. Decisão coordenada.', 'I - for justificável; e', 'Art. 50. Os atos deverão ser motivados.', 'Art. 1º Disposição transitória.'];

test('leis: tipo, número e ano viram o identificador oficial; artigos por número, faixa e letra', () => {
  assert.equal(lawUrn({ type: 'Lei', number: '9.784', year: 1999 }), 'urn:lex:br:federal:lei:1999;9784');
  assert.equal(lawUrn({ type: 'Decreto-Lei', number: '5452', year: '43' }), 'urn:lex:br:federal:decreto.lei:1943;5452');
  assert.equal(lawUrn({ type: 'Constituição Federal' }), 'urn:lex:br:federal:constituicao:1988;1988');
  assert.throws(() => lawUrn({ type: 'NR', number: '1', year: '2024' }), /Normas regulamentadoras/);
  assert.throws(() => lawUrn({ type: 'lei', number: '9784' }), /ano/);
  const { head, articles } = splitArticles(LAW.join('\n'));
  assert.match(head, /^LEI Nº 9\.784/);
  assert.deepEqual(articles.map(a => a.id), ['1', '49', '49-A', '50', '1']);
  const { found, missing } = pickArticles(articles, 'art. 1º, 49-A e 99');
  assert.deepEqual(found.map(a => a.text), ['Art. 1º Esta Lei estabelece normas básicas.\n§ 1º Os preceitos…', 'Art. 49-A. Decisão coordenada.\nI - for justificável; e']);
  assert.deepEqual(missing, ['99']);
  assert.deepEqual(pickArticles(articles, '49-50').found.map(a => a.id), ['49', '49-A', '50']);
  assert.deepEqual(pickArticles(articles, '1-49').found.map(a => a.id), ['1', '49']);
  assert.equal(articles[1].text, 'Art. 49. Concluída a instrução, a Administração tem até trinta dias.', 'o título do capítulo seguinte não entra no artigo');
});

test('get_law grava o texto compilado; site que não responde é avisado uma vez e não se espera de novo', async t => {
  let calls = [];
  mock.method(dns, 'lookup', async () => [{ address: '93.184.216.34', family: 4 }]);
  mock.method(globalThis, 'fetch', async url => {
    calls.push(String(url));
    if (String(url).includes('planalto') || String(url).includes('exemplo')) throw Object.assign(new TypeError('fetch failed'), { cause: { code: 'UND_ERR_CONNECT_TIMEOUT' } });
    if (String(url).includes('/binario/atual/texto')) return new Response(`<html><body>${LAW.map(l => `<p>${l}</p>`).join('')}</body></html>`, { headers: { 'content-type': 'text/html' } });
    if (String(url).includes(encodeURIComponent('lei:1999;9784'))) return Response.json({ headline: 'Lei nº 9.784, de 29 de janeiro de 1999', legislationIdentifier: 'urn:x', encoding: ['Original', 'Current'].map(version => ({ version, name: version, encodingFormat: 'text/html', contentUrl: `https://normas.leg.br/api/binario/${version === 'Current' ? 'atual' : 'antigo'}/texto` })) });
    return new Response('nada', { status: 200 });
  });
  t.after(() => mock.restoreAll());
  const ctx = { root, network: true };
  const law = await runTool('get_law', { type: 'lei', number: '9784', year: '1999', articles: '49' }, ctx);
  assert.match(law.output, /Texto compilado[\s\S]*leis\/lei-9784-1999\.txt[\s\S]*Art\. 49\. Concluída/);
  assert.doesNotMatch(law.output, /Art\. 50/);
  assert.match(fs.readFileSync(path.join(root, 'leis', 'lei-9784-1999.txt'), 'utf8'), /normas\.leg\.br[\s\S]*Art\. 50/);
  await assert.rejects(runTool('get_law', { type: 'lei', number: '1', year: '2099' }, ctx), /não encontrada/);
  await assert.rejects(runTool('get_law', { type: 'lei', number: '9784', year: '1999' }, { root, network: false }), /desativado/);
  calls = [];
  const site = 'https://www.planalto.gov.br/ccivil_03/leis/l9784.htm';
  await assert.rejects(runTool('download_url', { url: site, path: 'lei.html' }, ctx), /planalto\.gov\.br não respondeu[\s\S]*use get_law/);
  await assert.rejects(runTool('read_url', { url: site }, ctx), /use get_law/);
  assert.equal(calls.length, 1, 'a segunda tentativa nem sai do servidor');
  await assert.rejects(runTool('download_url', { url: 'https://exemplo.com/x.pdf', path: 'x.pdf' }, ctx), /exemplo\.com não respondeu[\s\S]*web_search/);
});

test('visualização do Word: sem HTML de alinhamento nem âncoras, e os quadros viram citação', async () => {
  const { buffer } = await buildDocx('# Apostila\n\n## CAPÍTULO 1 – LEIS\n\nTexto **forte** e ==marcado==.\n\n:::lei Lei nº 9.784/1999\nArt. 48. A Administração decide.\nI - no prazo;\n:::\n\n| A | B |\n|---|---|\n| um | dois |\n', {});
  const { text } = await extractDocumentText(buffer, 'apostila.docx', '');
  assert.doesNotMatch(text, /<div|<br|<mark|\{#|==/);
  assert.match(text, /^#+ CAPÍTULO 1 – LEIS$/m);
  assert.match(text, /> \*\*DISPOSITIVO LEGAL\*\*[^\n]*9\.784[\s\S]*> Art\. 48\. A Administração decide\.\n>\n> I - no prazo;/);
  assert.match(text, /\| A \| B \|\n\| --- \| --- \|\n\| \*?\*?um/);
});
