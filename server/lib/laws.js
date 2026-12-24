// Texto oficial das normas federais brasileiras, direto do portal de dados abertos do Congresso Nacional
// (normas.leg.br, licença CC BY 4.0). Prefere a versão compilada (com as alterações); quando o portal só
// tem a publicação original, avisa. O site do Planalto não responde a alguns servidores (como o da VPS); este portal sim.
import { fetchPublic, htmlToText } from './web.js';

const API = 'https://normas.leg.br/api/public';
const fold = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z]+/g, ' ').trim();
const TYPES = {
  lei: ['lei', 'Lei'], 'lei ordinaria': ['lei', 'Lei'], 'lei complementar': ['lei.complementar', 'Lei Complementar'], decreto: ['decreto', 'Decreto'], 'decreto lei': ['decreto.lei', 'Decreto-Lei'],
  'decreto legislativo': ['decreto.legislativo', 'Decreto Legislativo'], 'medida provisoria': ['medida.provisoria', 'Medida Provisória'], 'emenda constitucional': ['emenda.constitucional', 'Emenda Constitucional'],
  constituicao: ['constituicao', 'Constituição'], 'constituicao federal': ['constituicao', 'Constituição']
};
export const LAW_TYPES = 'lei, lei complementar, decreto, decreto-lei, decreto legislativo, medida provisória, emenda constitucional, constituição';

/** Identificador da norma (URN Lex) a partir de tipo, número e ano. */
export function lawUrn({ type, number, year }) {
  const kind = TYPES[fold(type)];
  if (!kind) throw new Error(`Tipo de norma não atendido: ${type || '(vazio)'}. Use: ${LAW_TYPES}. Normas regulamentadoras, resoluções e portarias não estão neste portal.`);
  if (kind[0] === 'constituicao') return 'urn:lex:br:federal:constituicao:1988;1988';
  const n = String(number || '').replace(/\D/g, '');
  let y = String(year || '').replace(/\D/g, '');
  if (y.length === 2) y = `${Number(y) > 40 ? 19 : 20}${y}`;
  if (!n || y.length !== 4) throw new Error('Informe o número e o ano da norma com quatro algarismos (ex.: number "9784", year "1999").');
  return `urn:lex:br:federal:${kind[0]}:${y};${n}`;
}

/** Separa o texto em artigos: [{ id: '49-A', text }], com o que vem antes do art. 1º em `head` (sem os títulos de capítulo). */
export function splitArticles(text) {
  const articles = [];
  const head = [];
  let title = false; // dentro do título de um capítulo ou seção: não é texto do artigo anterior
  for (const line of String(text).split('\n')) {
    const m = /^\s*Art\.?\s*(\d{1,3}(?:\.\d{3})*)\s*(?:º|°|o(?=[\s.-]))?\s*((?:-\s?[A-Z]{1,2})*)(?=[\s.–-]|$)/.exec(line);
    if (/^\s*(?:LIVRO|T[ÍI]TULO|CAP[ÍI]TULO|SUBSE[ÇC][ÃA]O|SE[ÇC][ÃA]O|ANEXO)(?:\s+(?:[IVXLC]+|[ÚU]NIC[OA]|\d+)\b|\s*$)/i.test(line)) title = true;
    if (m) { title = false; articles.push({ id: `${m[1].replace(/\./g, '')}${m[2].replace(/\s/g, '')}`, lines: [line] }); } else if (!title) (articles.at(-1)?.lines || head).push(line);
  }
  return { head: head.join('\n').trim(), articles: articles.map(a => ({ id: a.id, text: a.lines.join('\n').trim() })) };
}

/** Escolhe artigos: "5, 37, 48-54, 49-A". Devolve os achados e os que não existem. */
export function pickArticles(articles, wanted) {
  const out = [];
  const missing = [];
  for (const raw of String(wanted).replace(/arts?\.?/gi, '').split(/[,;]|\se\s/)) {
    const item = raw.replace(/[º°\s.]/g, '').replace(/–/g, '-').toUpperCase();
    if (!item) continue;
    const range = /^(\d+)(?:-|A(?=\d))(\d+)$/.exec(item);
    // Sem repetir a numeração do ADCT, que recomeça do art. 1º: vale a primeira ocorrência.
    const seen = new Set();
    const hits = articles.filter(a => {
      const n = Number.parseInt(a.id, 10);
      // "48-49" não inclui o 49-A; "48-50" inclui.
      const fits = range ? n >= Number(range[1]) && (n < Number(range[2]) || a.id === range[2]) : a.id === item;
      if (!fits || seen.has(a.id)) return false;
      seen.add(a.id);
      return true;
    });
    if (hits.length) out.push(...hits); else missing.push(raw.trim());
  }
  return { found: [...new Set(out)], missing };
}

const cache = new Map(); // URN -> norma já buscada nesta tarefa
export async function getLaw(query, { signal } = {}) {
  const urn = lawUrn(query);
  if (cache.has(urn)) return cache.get(urn);
  const load = async (url, accept) => {
    let result;
    try { result = await fetchPublic(url, { signal, timeout: 60_000, headers: { Accept: accept } }); } catch (error) { if (signal?.aborted) throw error; throw new Error('O portal normas.leg.br não respondeu agora. Tente de novo em instantes ou use outra fonte oficial (www2.camara.leg.br/legin).'); }
    if (!result.response.ok) throw new Error(result.response.status === 404 ? `Norma não encontrada no normas.leg.br: ${urn}. Confira o tipo, o número e o ano.` : `O normas.leg.br respondeu HTTP ${result.response.status}.`);
    return result.response;
  };
  let meta;
  try { meta = await (await load(`${API}/normas?urn=${encodeURIComponent(urn)}&tipo_documento=maior-detalhe`, 'application/json')).json(); } catch (error) { if (error instanceof SyntaxError) throw new Error(`Norma não encontrada no normas.leg.br: ${urn}. Confira o tipo, o número e o ano.`); throw error; }
  const versions = (Array.isArray(meta?.encoding) ? meta.encoding : meta?.encoding ? [meta.encoding] : []).filter(e => /html/.test(e.encodingFormat || '') && e.contentUrl);
  const current = versions.find(e => e.version === 'Current' && !/Traduzida/i.test(e.name || ''));
  const chosen = current || versions.find(e => e.version === 'Original') || versions[0];
  if (!chosen) throw new Error(`Norma não encontrada no normas.leg.br: ${urn}. Confira o tipo, o número e o ano.`);
  const id = /binario\/([\w-]+)/.exec(chosen.contentUrl)?.[1] || '';
  const html = await (await load(`${API}/binario/${id}/texto`, 'text/html')).text();
  const text = htmlToText(html, new URL('https://normas.leg.br/')).text.replace(/[ \t]?\((?:https?:\/\/|\/)[^)\s]{1,400}\)/g, '').replace(/[ \t]+([.,;:])/g, '$1').trim();
  const [, y, n] = /:(\d{4});(\d+)$/.exec(urn);
  const slug = fold(TYPES[fold(query.type)][1]).replace(/ /g, '-');
  const law = {
    urn, name: String(meta.headline || meta.name || urn), compiled: Boolean(current), text, ...splitArticles(text),
    source: `https://normas.leg.br/?urn=${meta.legislationIdentifier || urn}`, file: slug === 'constituicao' ? 'constituicao-1988.txt' : `${slug}-${n}-${y}.txt`
  };
  cache.set(urn, law);
  return law;
}
