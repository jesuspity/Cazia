// PowerPoint (.pptx) → apresentação da Cazia (Markdown com um slide por bloco, separados por ---).
// Assim uma apresentação criada na pasta (pelo Agente, pelo modo Trabalho ou enviada pelo usuário)
// abre como artefato: dá para ver, editar no painel e baixar de novo em PowerPoint, PDF ou imagem.
import path from 'node:path';

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = text => String(text || '')
  .replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENTITIES[e])
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));

/** Texto de um parágrafo <a:p>: junta os <a:t> e troca quebras <a:br/> por espaço. */
const paragraphText = xml => decode((xml.match(/<a:t>([\s\S]*?)<\/a:t>|<a:t\s[^>]*>([\s\S]*?)<\/a:t>|<a:br\/>/g) || [])
  .map(part => (part === '<a:br/>' ? ' ' : part.replace(/<\/?a:t[^>]*>/g, ''))).join('')).replace(/\s+/g, ' ').trim();

const paragraphs = xml => (xml.match(/<a:p>[\s\S]*?<\/a:p>|<a:p\s[^>]*>[\s\S]*?<\/a:p>/g) || []).map(p => ({
  text: paragraphText(p),
  level: Number(/<a:pPr[^>]*\blvl="(\d)"/.exec(p)?.[1] || 0),
  numbered: /<a:buAutoNum\b/.test(p),
  bold: /<a:rPr[^>]*\bb="1"/.test(p)
})).filter(p => p.text);

/** Escapa o que quebraria o Markdown da apresentação (linha só com --- vira separador de slide). */
const safe = text => (text.trim() === '---' ? '—' : text.replace(/\|/g, '\\|'));

function tableMarkdown(xml) {
  const rows = (xml.match(/<a:tr\b[\s\S]*?<\/a:tr>/g) || []).map(row => (row.match(/<a:tc\b[\s\S]*?<\/a:tc>/g) || []).map(cell => safe(paragraphs(cell).map(p => p.text).join(' '))));
  if (!rows.length || !rows[0].length) return '';
  const width = Math.max(...rows.map(r => r.length));
  const pad = r => [...r, ...Array(width - r.length).fill('')];
  return [`| ${pad(rows[0]).join(' | ')} |`, `| ${Array(width).fill('---').join(' | ')} |`, ...rows.slice(1).map(r => `| ${pad(r).join(' | ')} |`)].join('\n');
}

const relsOf = xml => Object.fromEntries([...String(xml || '').matchAll(/<Relationship\b[^>]*\bId="([^"]+)"[^>]*\bTarget="([^"]+)"/g)].map(m => [m[1], m[2]]));

const IMAGE_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp' };

/**
 * Converte o .pptx. Devolve { title, content, slides } ou lança erro se o arquivo não for uma apresentação.
 * Imagens pequenas entram como data URL (até `imageBudget` bytes no total); gráficos e SmartArt viram uma nota.
 */
export async function pptxToSlides(buffer, { name = 'apresentacao.pptx', imageBudget = 220_000, maxSlides = 80 } = {}) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const read = async file => (zip.file(file) ? zip.file(file).async('string') : '');
  const presentation = await read('ppt/presentation.xml');
  if (!presentation) throw new Error('O arquivo não parece ser uma apresentação PowerPoint (.pptx).');
  const presRels = relsOf(await read('ppt/_rels/presentation.xml.rels'));
  const order = [...presentation.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)].map(m => presRels[m[1]]).filter(Boolean)
    .map(target => path.posix.normalize(path.posix.join('ppt', target)));
  const core = await read('docProps/core.xml');
  const docTitle = decode(/<dc:title>([^<]*)<\/dc:title>/.exec(core)?.[1] || '').trim();

  let budget = imageBudget;
  const slides = [];
  for (const file of order.slice(0, maxSlides)) {
    const xml = await read(file);
    if (!xml) continue;
    const rels = relsOf(await read(file.replace(/slides\/(slide\d+\.xml)$/, 'slides/_rels/$1.rels')));
    let title = '';
    let subtitle = '';
    const body = [];
    // Caixas de texto (inclusive dentro de grupos), na ordem em que aparecem no slide.
    for (const shape of xml.match(/<p:sp>[\s\S]*?<\/p:sp>|<p:sp\s[^>]*>[\s\S]*?<\/p:sp>/g) || []) {
      const ph = /<p:ph\b[^>]*>/.exec(shape)?.[0];
      const kind = ph ? (/\btype="([^"]+)"/.exec(ph)?.[1] || 'body') : 'text';
      const paras = paragraphs(shape);
      if (!paras.length) continue;
      if ((kind === 'title' || kind === 'ctrTitle') && !title) { title = paras.map(p => p.text).join(' '); continue; }
      if (kind === 'subTitle' && !subtitle) { subtitle = paras.map(p => p.text).join(' '); continue; }
      if (['dt', 'ftr', 'sldNum', 'hdr'].includes(kind)) continue; // data, rodapé e número do slide
      if (paras.length === 1 && paras[0].level === 0) body.push(safe(paras[0].bold ? `**${paras[0].text}**` : paras[0].text));
      else body.push(paras.map(p => `${'  '.repeat(Math.min(p.level, 3))}${p.numbered ? '1.' : '-'} ${safe(p.text)}`).join('\n'));
    }
    for (const frame of xml.match(/<p:graphicFrame\b[\s\S]*?<\/p:graphicFrame>/g) || []) {
      if (/<a:tbl>/.test(frame)) { const table = tableMarkdown(frame); if (table) body.push(table); }
      else if (/chart/.test(frame)) body.push('> (Gráfico do arquivo original: refaça com um bloco de barras ou um gráfico, se quiser editá-lo aqui.)');
    }
    for (const pic of xml.match(/<p:pic>[\s\S]*?<\/p:pic>/g) || []) {
      const target = rels[/<a:blip\b[^>]*\br:embed="([^"]+)"/.exec(pic)?.[1]];
      if (!target) continue;
      const media = path.posix.normalize(path.posix.join(path.posix.dirname(file), target));
      const ext = (/\.([a-z0-9]+)$/i.exec(media)?.[1] || '').toLowerCase();
      const entry = zip.file(media);
      if (!entry || !IMAGE_MIME[ext]) continue;
      const data = await entry.async('nodebuffer');
      if (data.length > budget) continue;
      budget -= data.length;
      const alt = decode(/<p:cNvPr\b[^>]*\bdescr="([^"]*)"/.exec(pic)?.[1] || /<p:cNvPr\b[^>]*\bname="([^"]*)"/.exec(pic)?.[1] || 'imagem').replace(/[[\]]/g, '');
      body.push(`![${alt}](data:${IMAGE_MIME[ext]};base64,${data.toString('base64')})`);
    }
    // Sem caixa de título (comum em arquivos gerados por programas): a primeira linha solta vira o título.
    if (!title && body.length && !/^(\s*[-|!>]|\s*1\.)/.test(body[0]) && !body[0].includes('\n')) title = body.shift().replace(/^\*\*(.*)\*\*$/, '$1');
    slides.push({ title, subtitle, body });
  }
  if (!slides.length) throw new Error('A apresentação não tem slides.');

  const fallbackTitle = docTitle || path.basename(name).replace(/\.pptx$/i, '').replace(/[_-]+/g, ' ');
  const parts = slides.map((slide, i) => {
    if (i === 0) {
      const head = `# ${safe(slide.title || fallbackTitle)}`;
      const sub = slide.subtitle || (slide.body.length && !slide.body[0].startsWith('!') ? slide.body.shift() : '');
      return [head, sub, ...slide.body].filter(Boolean).join('\n\n');
    }
    const head = slide.title ? `## ${safe(slide.title)}` : `## Slide ${i + 1}`;
    return [head, ...slide.body].join('\n\n');
  });
  return { title: slides[0].title || fallbackTitle, content: parts.join('\n\n---\n\n'), slides: slides.length };
}
