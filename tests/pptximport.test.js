import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { pptxToSlides } from '../server/lib/pptxImport.js';
import { pptxFileArtifacts } from '../server/lib/fileArtifacts.js';
import { renderPptx, savePptxEdits } from '../server/lib/pptxRender.js';
import { FORMAT_PROMPT, SLIDES_GUIDE } from '../server/lib/formatPrompt.js';
import { splitSlides } from '../src/richtext.js';

async function makePptx(markdown) {
  const { OfficeParser } = await import('officeparser');
  const ast = await OfficeParser.parseOffice(Buffer.from(markdown, 'utf8'), { fileType: 'md' });
  const { value } = await ast.to('pptx');
  return Buffer.from(value);
}

const DECK = `# Consumo de energia 2026

## Loja 020 reduziu 47% do consumo

- Troca de iluminação para LED
- Ajuste do horário do ar-condicionado

## Próximos passos

| Ação | Prazo |
| --- | --- |
| Medir a loja 031 | março |
`;

test('pptxToSlides converte um .pptx em slides Markdown da Cazia', async () => {
  const deck = await pptxToSlides(await makePptx(DECK), { name: 'consumo.pptx' });
  assert.ok(deck.slides >= 3, `slides: ${deck.slides}`);
  const slides = splitSlides(deck.content);
  assert.equal(slides.length, deck.slides);
  assert.match(slides[0], /^# /);
  assert.match(deck.content, /Loja 020 reduziu 47% do consumo/);
  assert.match(deck.content, /LED/);
  assert.match(deck.content, /Medir a loja 031/);
});

test('pptxToSlides recusa arquivo que não é apresentação', async () => {
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  zip.file('word/document.xml', '<w:document/>');
  const buffer = await zip.generateAsync({ type: 'nodebuffer' });
  await assert.rejects(() => pptxToSlides(buffer), /não parece ser uma apresentação/);
});

test('apresentação .pptx criada na pasta vira cartão que abre a apresentação', async () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-pptx-'));
  try {
    const since = Date.now();
    fs.writeFileSync(path.join(dir, 'relatorio.pptx'), await makePptx(DECK));
    const items = pptxFileArtifacts(dir, since);
    assert.equal(items.length, 1);
    assert.equal(items[0].type, 'pptx');
    assert.equal(items[0].path, 'relatorio.pptx');
    assert.match(items[0].id, /^arquivo-relatorio/);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});

test('renderPptx desenha os slides e savePptxEdits grava o texto editado no arquivo', async () => {
  const buffer = await makePptx(DECK);
  const deck = await renderPptx(buffer);
  assert.ok(deck.width > 0 && deck.height > 0);
  assert.ok(deck.slides.length >= 3);
  const box = deck.slides[1].items.find(i => i.text?.paras.some(p => p.runs.some(r => /47%/.test(r.text))));
  assert.ok(box, 'caixa com o título do slide 2');
  const para = box.text.paras.findIndex(p => p.runs.some(r => /47%/.test(r.text)));
  const saved = await savePptxEdits(buffer, [{ slide: 1, sp: box.sp, para, text: 'Loja 020 & cia: <52%>' }]);
  const again = await renderPptx(saved);
  const text = again.slides[1].items.find(i => i.sp === box.sp).text.paras[para].runs.map(r => r.text).join('');
  assert.equal(text, 'Loja 020 & cia: <52%>');
  await assert.rejects(() => savePptxEdits(buffer, [{ slide: 99, sp: 0, para: 0, text: 'x' }]), /Slide inexistente/);
});

test('instruções: artefatos também no modo Agente, com as regras de design', () => {
  const agent = FORMAT_PROMPT({ agent: true });
  assert.match(agent, /ARTEFATOS:/);
  assert.match(agent, /CAPRICHO VISUAL/);
  assert.match(agent, /Gráfico certo para a pergunta/);
  assert.match(FORMAT_PROMPT(), /CAPRICHO VISUAL/);
  assert.match(SLIDES_GUIDE, /Antes de entregar, confira/);
});
