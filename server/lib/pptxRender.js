// PowerPoint (.pptx) → descrição visual dos slides (caixas posicionadas, cores, textos, tabelas e imagens),
// para a interface desenhar cada slide como no original. Os textos podem ser editados e gravados de volta
// no próprio .pptx (savePptxEdits), mantendo a formatação de cada parágrafo.
const EMU_PT = 12700;
const ENT = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
const decode = t => String(t || '').replace(/&(amp|lt|gt|quot|apos);/g, (_, e) => ENT[e])
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)));
const escapeXml = t => String(t).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const attr = (xml, name) => new RegExp(`\\b${name}="([^"]*)"`).exec(xml || '')?.[1];
const num = (xml, name, fallback = 0) => { const v = attr(xml, name); return v == null ? fallback : Number(v); };

const posix = (base, target) => {
  const parts = `${base}/${target}`.split('/');
  const out = [];
  for (const p of parts) { if (p === '..') out.pop(); else if (p && p !== '.') out.push(p); }
  return out.join('/');
};
const relsPath = file => file.replace(/([^/]+)$/, '_rels/$1.rels');
const relsOf = xml => Object.fromEntries([...String(xml || '').matchAll(/<Relationship\b[^>]*?\bId="([^"]+)"[^>]*?\bTarget="([^"]+)"/g)].map(m => [m[1], m[2]]));

/** Elementos de primeiro nível com abertura <tag> ou <tag ...> e fechamento correspondente (sem aninhamento do mesmo nome). */
const blocks = (xml, tag) => [...String(xml || '').matchAll(new RegExp(`<${tag}(?:\\s[^>]*)?>[\\s\\S]*?<\\/${tag}>`, 'g'))].map(m => ({ xml: m[0], at: m.index }));

function colorOf(xml, scheme) {
  if (!xml) return null;
  const srgb = /<a:srgbClr\b[^>]*\bval="([0-9A-Fa-f]{6})"/.exec(xml)?.[1];
  const sch = /<a:schemeClr\b[^>]*\bval="(\w+)"/.exec(xml)?.[1];
  const sys = /<a:sysClr\b[^>]*\blastClr="([0-9A-Fa-f]{6})"/.exec(xml)?.[1];
  const hex = srgb || (sch && scheme[sch]) || sys;
  if (!hex) return null;
  const alpha = /<a:alpha\b[^>]*\bval="(\d+)"/.exec(xml)?.[1];
  return alpha ? `#${hex}${Math.round(Number(alpha) / 100000 * 255).toString(16).padStart(2, '0')}` : `#${hex}`;
}
const fillOf = (spPr, scheme) => {
  if (!spPr || /<a:noFill\/>/.test(spPr.replace(/<a:ln\b[\s\S]*?<\/a:ln>/g, ''))) return null;
  const solid = /<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(spPr.replace(/<a:ln\b[\s\S]*?<\/a:ln>/g, ''))?.[1];
  if (solid) return colorOf(solid, scheme);
  const grad = /<a:gradFill\b[\s\S]*?<\/a:gradFill>/.exec(spPr)?.[0];
  return grad ? colorOf(grad, scheme) : null;
};
const lineOf = (spPr, scheme) => {
  const ln = /<a:ln\b[^>]*>[\s\S]*?<\/a:ln>|<a:ln\b[^>]*\/>/.exec(spPr || '')?.[0];
  if (!ln || /<a:noFill\/>/.test(ln)) return null;
  const color = colorOf(/<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(ln)?.[1], scheme);
  return color ? { color, width: num(ln, 'w', 12700) / EMU_PT } : null;
};
const xfrmOf = xml => {
  const x = /<a:xfrm\b[^>]*>[\s\S]*?<\/a:xfrm>/.exec(xml || '')?.[0];
  if (!x) return null;
  const off = /<a:off\b[^>]*\/>/.exec(x)?.[0];
  const ext = /<a:ext\b[^>]*\/>/.exec(x)?.[0];
  return { x: num(off, 'x'), y: num(off, 'y'), w: num(ext, 'cx'), h: num(ext, 'cy'), rot: num(x, 'rot') / 60000, flipH: attr(x, 'flipH') === '1' };
};

function runsOf(p, scheme, defaults) {
  const runs = [];
  for (const m of p.matchAll(/<a:r>([\s\S]*?)<\/a:r>|<a:br\b[^>]*\/>|<a:fld\b[^>]*>([\s\S]*?)<\/a:fld>/g)) {
    if (m[0].startsWith('<a:br')) { runs.push({ text: '\n' }); continue; }
    const body = m[1] ?? m[2] ?? '';
    const rPr = /<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/.exec(body)?.[0] || '';
    const text = decode(/<a:t(?:\s[^>]*)?>([\s\S]*?)<\/a:t>/.exec(body)?.[1] || '');
    if (!text) continue;
    runs.push({
      text,
      size: num(rPr, 'sz', defaults.size) / 100,
      bold: attr(rPr, 'b') === '1' || (attr(rPr, 'b') == null && defaults.bold),
      italic: attr(rPr, 'i') === '1',
      underline: Boolean(attr(rPr, 'u')) && attr(rPr, 'u') !== 'none',
      color: colorOf(/<a:solidFill>([\s\S]*?)<\/a:solidFill>/.exec(rPr)?.[1], scheme) || defaults.color,
      font: attr(/<a:latin\b[^>]*\/>/.exec(rPr)?.[0], 'typeface') || defaults.font
    });
  }
  return runs;
}

function textOf(txBody, scheme, defaults) {
  if (!txBody) return null;
  const bodyPr = /<a:bodyPr\b[^>]*\/?>/.exec(txBody)?.[0] || '';
  const paras = blocks(txBody, 'a:p').map(({ xml }) => {
    const pPr = /<a:pPr\b[^>]*\/?>/.exec(xml)?.[0] || '';
    const end = /<a:endParaRPr\b[^>]*\/?>/.exec(xml)?.[0] || '';
    const runs = runsOf(xml, scheme, defaults);
    return {
      align: { ctr: 'center', r: 'right', just: 'justify' }[attr(pPr, 'algn')] || 'left',
      level: num(pPr, 'lvl'),
      bullet: /<a:buChar\b/.test(xml) ? (attr(/<a:buChar\b[^>]*\/>/.exec(xml)?.[0], 'char') || '•') : /<a:buAutoNum\b/.test(xml) ? '1.' : '',
      size: num(end, 'sz', runs[0]?.size ? runs[0].size * 100 : defaults.size) / 100,
      runs
    };
  });
  return {
    anchor: { ctr: 'center', b: 'bottom' }[attr(bodyPr, 'anchor')] || 'top',
    pad: [num(bodyPr, 'tIns', 45720), num(bodyPr, 'rIns', 91440), num(bodyPr, 'bIns', 45720), num(bodyPr, 'lIns', 91440)].map(v => v / EMU_PT),
    wrap: attr(bodyPr, 'wrap') !== 'none',
    vertical: /vert/.test(attr(bodyPr, 'vert') || '') && attr(bodyPr, 'vert') !== 'horz',
    paras
  };
}

const IMAGE_MIME = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml', bmp: 'image/bmp' };

/** Lê o .pptx e devolve { width, height, title, slides: [{ bg, items: [...] }] } (medidas em pontos). */
export async function renderPptx(buffer, { imageBudget = 8 * 1024 * 1024, maxSlides = 120 } = {}) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const read = async f => (zip.file(f) ? zip.file(f).async('string') : '');
  const pres = await read('ppt/presentation.xml');
  if (!pres) throw new Error('O arquivo não parece ser uma apresentação PowerPoint (.pptx).');
  const size = /<p:sldSz\b[^>]*\/>/.exec(pres)?.[0];
  const width = num(size, 'cx', 12192000) / EMU_PT;
  const height = num(size, 'cy', 6858000) / EMU_PT;
  const presRels = relsOf(await read('ppt/_rels/presentation.xml.rels'));
  const files = [...pres.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)].map(m => presRels[m[1]]).filter(Boolean).map(t => posix('ppt', t));
  const themeFile = Object.values(presRels).find(t => /theme/.test(t));
  const theme = themeFile ? await read(posix('ppt', themeFile)) : '';
  const scheme = {};
  for (const m of (/<a:clrScheme\b[\s\S]*?<\/a:clrScheme>/.exec(theme)?.[0] || '').matchAll(/<a:(\w+)>\s*<a:(?:srgbClr val="([0-9A-Fa-f]{6})"|sysClr\b[^>]*lastClr="([0-9A-Fa-f]{6})")/g)) scheme[m[1]] = m[2] || m[3];
  Object.assign(scheme, { tx1: scheme.tx1 || scheme.dk1, bg1: scheme.bg1 || scheme.lt1, tx2: scheme.tx2 || scheme.dk2, bg2: scheme.bg2 || scheme.lt2 });
  const fontMajor = attr(/<a:majorFont>[\s\S]*?<a:latin\b[^>]*\/>/.exec(theme)?.[0]?.match(/<a:latin\b[^>]*\/>/)?.[0], 'typeface') || '';
  const fontMinor = attr(/<a:minorFont>[\s\S]*?<a:latin\b[^>]*\/>/.exec(theme)?.[0]?.match(/<a:latin\b[^>]*\/>/)?.[0], 'typeface') || '';
  const core = await read('docProps/core.xml');
  let budget = imageBudget;
  const layoutCache = new Map();

  // Posição herdada do layout/mestre para espaços reservados (título, corpo) sem medida própria.
  async function placeholders(file) {
    if (layoutCache.has(file)) return layoutCache.get(file);
    const xml = await read(file);
    const rels = relsOf(await read(relsPath(file)));
    const map = {};
    for (const { xml: sp } of blocks(xml, 'p:sp')) {
      const ph = /<p:ph\b[^>]*\/?>/.exec(sp)?.[0];
      if (!ph) continue;
      const pos = xfrmOf(/<p:spPr\b[\s\S]*?<\/p:spPr>/.exec(sp)?.[0]);
      if (pos) { map[`type:${attr(ph, 'type') || 'body'}`] ??= pos; if (attr(ph, 'idx')) map[`idx:${attr(ph, 'idx')}`] ??= pos; }
    }
    const parent = Object.values(rels).find(t => /slide(Layout|Master)/.test(t));
    const bgXml = /<p:bg>[\s\S]*?<\/p:bg>/.exec(xml)?.[0];
    const result = { map, bg: bgXml ? colorOf(bgXml, scheme) : null, parent: parent && !/slideMaster/.test(file) ? posix(file.replace(/\/[^/]+$/, ''), parent) : null };
    if (result.parent) { const up = await placeholders(result.parent); result.map = { ...up.map, ...result.map }; result.bg ||= up.bg; }
    layoutCache.set(file, result);
    return result;
  }

  const slides = [];
  for (const file of files.slice(0, maxSlides)) {
    const xml = await read(file);
    if (!xml) continue;
    const rels = relsOf(await read(relsPath(file)));
    const layoutFile = Object.values(rels).find(t => /slideLayout/.test(t));
    const layout = layoutFile ? await placeholders(posix(file.replace(/\/[^/]+$/, ''), layoutFile)) : { map: {}, bg: null };
    const bgXml = /<p:bg>[\s\S]*?<\/p:bg>/.exec(xml)?.[0];
    const groups = blocks(xml, 'p:grpSp').map(g => {
      const x = /<p:grpSpPr\b[\s\S]*?<\/p:grpSpPr>/.exec(g.xml)?.[0] || '';
      const off = /<a:off\b[^>]*\/>/.exec(x)?.[0]; const ext = /<a:ext\b[^>]*\/>/.exec(x)?.[0];
      const chOff = /<a:chOff\b[^>]*\/>/.exec(x)?.[0]; const chExt = /<a:chExt\b[^>]*\/>/.exec(x)?.[0];
      return { from: g.at, to: g.at + g.xml.length, ox: num(off, 'x'), oy: num(off, 'y'), sx: num(ext, 'cx', 1) / Math.max(1, num(chExt, 'cx', num(ext, 'cx', 1))), sy: num(ext, 'cy', 1) / Math.max(1, num(chExt, 'cy', num(ext, 'cy', 1))), cx: num(chOff, 'x'), cy: num(chOff, 'y') };
    });
    const place = (pos, at) => {
      if (!pos) return null;
      let { x, y, w, h } = pos;
      for (const g of groups.filter(gr => at > gr.from && at < gr.to)) { x = g.ox + (x - g.cx) * g.sx; y = g.oy + (y - g.cy) * g.sy; w *= g.sx; h *= g.sy; }
      return { x: x / EMU_PT, y: y / EMU_PT, w: w / EMU_PT, h: h / EMU_PT, rot: pos.rot || 0 };
    };
    const items = [];
    blocks(xml, 'p:sp').forEach(({ xml: sp, at }, spIndex) => {
      const ph = /<p:ph\b[^>]*\/?>/.exec(sp)?.[0];
      const phType = ph ? attr(ph, 'type') || 'body' : '';
      if (['dt', 'sldNum', 'ftr', 'hdr'].includes(phType) && !/<a:t[\s>]/.test(sp)) return;
      const spPr = /<p:spPr\b[\s\S]*?<\/p:spPr>|<p:spPr\/>/.exec(sp)?.[0] || '';
      const pos = place(xfrmOf(spPr) || (ph && (layout.map[`idx:${attr(ph, 'idx')}`] || layout.map[`type:${phType}`])), at);
      if (!pos) return;
      const isTitle = ['title', 'ctrTitle'].includes(phType);
      const styleColor = colorOf(/<p:style>[\s\S]*?<a:fontRef\b[\s\S]*?<\/a:fontRef>/.exec(sp)?.[0], scheme);
      const text = textOf(/<p:txBody>[\s\S]*?<\/p:txBody>/.exec(sp)?.[0], scheme, {
        size: isTitle ? 3200 : phType === 'subTitle' ? 2000 : ph ? 2000 : 1800, bold: false,
        color: styleColor || (scheme.tx1 ? `#${scheme.tx1}` : '#000000'), font: isTitle ? fontMajor : fontMinor
      });
      const geom = attr(/<a:prstGeom\b[^>]*>/.exec(spPr)?.[0], 'prst') || 'rect';
      const fill = fillOf(spPr, scheme) || (/<p:style>[\s\S]*?<a:fillRef\b[^>]*idx="[1-9]"/.test(sp) && !/<a:noFill\/>/.test(spPr) ? colorOf(/<a:fillRef\b[\s\S]*?<\/a:fillRef>/.exec(sp)?.[0], scheme) : null);
      const line = lineOf(spPr, scheme);
      if (!fill && !line && !text?.paras.some(p => p.runs.length)) return;
      items.push({ kind: 'shape', sp: spIndex, ...pos, geom, fill, line, text: text?.paras.some(p => p.runs.length) || ph ? text : null, placeholder: phType || undefined });
    });
    for (const { xml: pic, at } of blocks(xml, 'p:pic')) {
      const pos = place(xfrmOf(/<p:spPr\b[\s\S]*?<\/p:spPr>/.exec(pic)?.[0]), at);
      const target = rels[attr(/<a:blip\b[^>]*>/.exec(pic)?.[0], 'r:embed')];
      if (!pos || !target) continue;
      const media = posix(file.replace(/\/[^/]+$/, ''), target);
      const ext = (/\.([a-z0-9]+)$/i.exec(media)?.[1] || '').toLowerCase();
      const entry = zip.file(media);
      if (!entry || !IMAGE_MIME[ext]) continue;
      const data = await entry.async('nodebuffer');
      if (data.length > budget) { items.push({ kind: 'image', ...pos, src: '', alt: 'imagem grande demais para mostrar aqui', at }); continue; }
      budget -= data.length;
      items.push({ kind: 'image', ...pos, src: `data:${IMAGE_MIME[ext]};base64,${data.toString('base64')}`, alt: decode(attr(/<p:cNvPr\b[^>]*>/.exec(pic)?.[0], 'descr') || ''), at });
    }
    for (const { xml: frame, at } of blocks(xml, 'p:graphicFrame')) {
      const x = /<p:xfrm\b[^>]*>[\s\S]*?<\/p:xfrm>/.exec(frame)?.[0];
      const pos = place(x && xfrmOf(x.replace(/p:xfrm/g, 'a:xfrm')), at);
      if (!pos) continue;
      if (/<a:tbl>/.test(frame)) {
        const cols = [...frame.matchAll(/<a:gridCol\b[^>]*\bw="(\d+)"/g)].map(m => Number(m[1]) / EMU_PT);
        const rows = blocks(frame, 'a:tr').map(({ xml: tr }) => ({
          h: num(/<a:tr\b[^>]*>/.exec(tr)?.[0], 'h') / EMU_PT,
          cells: blocks(tr, 'a:tc').map(({ xml: tc }) => ({ fill: fillOf(/<a:tcPr\b[\s\S]*?<\/a:tcPr>/.exec(tc)?.[0] || '', scheme), text: textOf(/<a:txBody>[\s\S]*?<\/a:txBody>/.exec(tc)?.[0], scheme, { size: 1400, bold: false, color: scheme.tx1 ? `#${scheme.tx1}` : '#000000', font: fontMinor }) }))
        }));
        items.push({ kind: 'table', ...pos, cols, rows, at });
      } else if (/chart/.test(frame)) items.push({ kind: 'note', ...pos, text: 'Gráfico do PowerPoint (aparece no arquivo baixado)', at });
    }
    // Ordem de desenho: a ordem em que aparecem no slide.
    const order = new Map(blocks(xml, 'p:sp').map((b, i) => [i, b.at]));
    items.sort((a, b) => (a.at ?? order.get(a.sp)) - (b.at ?? order.get(b.sp)));
    items.forEach(i => delete i.at);
    slides.push({ bg: (bgXml ? colorOf(bgXml, scheme) : null) || layout.bg || (scheme.bg1 ? `#${scheme.bg1}` : '#ffffff'), items });
  }
  if (!slides.length) throw new Error('A apresentação não tem slides.');
  return { width, height, title: decode(/<dc:title>([^<]*)<\/dc:title>/.exec(core)?.[1] || ''), slides };
}

/**
 * Grava textos editados de volta no .pptx. edits = [{ slide, sp, para, text }] (índices a partir de 0, como em renderPptx).
 * Mantém a formatação do primeiro trecho do parágrafo; devolve o novo arquivo.
 */
export async function savePptxEdits(buffer, edits) {
  const { default: JSZip } = await import('jszip');
  const zip = await JSZip.loadAsync(buffer);
  const pres = await zip.file('ppt/presentation.xml')?.async('string');
  if (!pres) throw new Error('O arquivo não parece ser uma apresentação PowerPoint (.pptx).');
  const presRels = relsOf(await zip.file('ppt/_rels/presentation.xml.rels')?.async('string'));
  const files = [...pres.matchAll(/<p:sldId\b[^>]*\br:id="([^"]+)"/g)].map(m => presRels[m[1]]).filter(Boolean).map(t => posix('ppt', t));
  const bySlide = new Map();
  for (const e of edits || []) {
    if (!Number.isInteger(e?.slide) || !Number.isInteger(e?.sp) || !Number.isInteger(e?.para) || typeof e.text !== 'string') throw new Error('Edição inválida.');
    if (!files[e.slide]) throw new Error('Slide inexistente.');
    if (!bySlide.has(e.slide)) bySlide.set(e.slide, []);
    bySlide.get(e.slide).push(e);
  }
  for (const [slide, list] of bySlide) {
    const file = files[slide];
    let xml = await zip.file(file).async('string');
    const sps = blocks(xml, 'p:sp');
    // Do fim para o começo, para as posições continuarem válidas.
    const bySp = new Map();
    list.forEach(e => { if (!bySp.has(e.sp)) bySp.set(e.sp, []); bySp.get(e.sp).push(e); });
    for (const spIndex of [...bySp.keys()].sort((a, b) => b - a)) {
      const sp = sps[spIndex];
      if (!sp) throw new Error('Caixa de texto inexistente.');
      const body = /<p:txBody>[\s\S]*?<\/p:txBody>/.exec(sp.xml);
      if (!body) throw new Error('Caixa sem texto.');
      let tx = body[0];
      const paras = blocks(tx, 'a:p');
      for (const e of bySp.get(spIndex).sort((a, b) => b.para - a.para)) {
        const p = paras[e.para];
        if (!p) throw new Error('Parágrafo inexistente.');
        const pPr = /<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/.exec(p.xml)?.[0] || '';
        const rPr = /<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/.exec(p.xml)?.[0] || '';
        const end = /<a:endParaRPr\b[^>]*\/>|<a:endParaRPr\b[^>]*>[\s\S]*?<\/a:endParaRPr>/.exec(p.xml)?.[0] || '';
        const lines = e.text.replace(/\r/g, '').split('\n');
        const runs = e.text ? lines.map(l => `<a:r>${rPr}<a:t>${escapeXml(l)}</a:t></a:r>`).join('<a:br/>') : '';
        const open = /^<a:p\b[^>]*>/.exec(p.xml)[0];
        tx = tx.slice(0, p.at) + `${open}${pPr}${runs}${end}</a:p>` + tx.slice(p.at + p.xml.length);
      }
      const newSp = sp.xml.slice(0, body.index) + tx + sp.xml.slice(body.index + body[0].length);
      xml = xml.slice(0, sp.at) + newSp + xml.slice(sp.at + sp.xml.length);
    }
    zip.file(file, xml);
  }
  return zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' });
}
