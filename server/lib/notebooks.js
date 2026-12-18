// Notebook (no estilo do NotebookLM): fontes do usuário, conversa que responde só com base nelas
// (com citações [n]) e Estúdio que gera relatórios, mapa mental, infográfico, slides, questionário
// e resumo em áudio com dois apresentadores.
import fs from 'node:fs';
import path from 'node:path';
import { db, DATA_DIR } from './db.js';
import { newId, safeId } from './storage.js';
import { extractDocumentText } from './attachments.js';
import { fetchPageText } from './web.js';
import { SLIDES_GUIDE, INFOGRAPHIC_GUIDE } from './formatPrompt.js';
import { synthesize, voiceCatalog, macVoices } from './tts.js';

export const NOTEBOOKS_DIR = path.join(DATA_DIR, 'notebooks');
const MAX_SOURCES = 50;
const MAX_SOURCE_CHARS = 400_000;
const CHUNK = 1400;
// Quanto das fontes vai em cada pedido (~12 mil tokens): cabe na maioria dos modelos.
export const CONTEXT_CHARS = 48_000;

db.exec(`CREATE TABLE IF NOT EXISTS notebooks (
  id TEXT PRIMARY KEY,
  owner TEXT NOT NULL,
  title TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL,
  doc TEXT NOT NULL DEFAULT '{}'
)`);
db.exec('CREATE INDEX IF NOT EXISTS notebooks_owner ON notebooks(owner, updated_at DESC)');

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const parse = (value, fallback) => { try { return JSON.parse(value); } catch { return fallback; } };
const dirOf = id => path.join(NOTEBOOKS_DIR, id);
const blankDoc = () => ({ sources: [], chat: [], outputs: [], overview: null });

function load(owner, id) {
  if (!safeId(id)) return null;
  const row = db.prepare('SELECT * FROM notebooks WHERE id = ? AND owner = ?').get(id, owner);
  if (!row) return null;
  return { id: row.id, owner: row.owner, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at, ...blankDoc(), ...parse(row.doc, {}) };
}
function save(nb) {
  const { id, owner, title, createdAt, updatedAt, ...doc } = nb;
  nb.updatedAt = Date.now();
  db.prepare('UPDATE notebooks SET title = ?, updated_at = ?, doc = ? WHERE id = ? AND owner = ?').run(title, nb.updatedAt, JSON.stringify(doc), id, owner);
  return nb;
}
/** O que vai para o navegador (sem o texto das fontes). */
export function publicNotebook(nb) {
  return {
    id: nb.id, title: nb.title, createdAt: nb.createdAt, updatedAt: nb.updatedAt,
    sources: nb.sources.map(({ id, kind, name, url, chars, enabled, addedAt, note }) => ({ id, kind, name, url, chars, enabled: enabled !== false, addedAt, note })),
    chat: nb.chat, outputs: nb.outputs.map(o => ({ ...o, audio: o.audio ? { ...o.audio, segments: (o.audio.segments || []).map(({ speaker, text, file }) => ({ speaker, text, hasAudio: Boolean(file) })) } : undefined })),
    overview: nb.overview
  };
}

export function listNotebooks(owner) {
  return db.prepare('SELECT id, title, created_at, updated_at, doc FROM notebooks WHERE owner = ? ORDER BY updated_at DESC').all(owner).map(row => {
    const doc = parse(row.doc, {});
    return { id: row.id, title: row.title, createdAt: row.created_at, updatedAt: row.updated_at, sourceCount: (doc.sources || []).length, outputCount: (doc.outputs || []).length };
  });
}
export function getNotebook(owner, id) { return load(owner, id); }
export function createNotebook(owner, { title = '' } = {}) {
  const id = newId('nb');
  const now = Date.now();
  db.prepare('INSERT INTO notebooks (id, owner, title, created_at, updated_at, doc) VALUES (?, ?, ?, ?, ?, ?)').run(id, owner, String(title || 'Notebook sem título').trim().slice(0, 100) || 'Notebook sem título', now, now, JSON.stringify(blankDoc()));
  return load(owner, id);
}
export function renameNotebook(owner, id, title) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  nb.title = String(title || '').trim().slice(0, 100) || nb.title;
  return save(nb);
}
export function deleteNotebook(owner, id) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  db.prepare('DELETE FROM notebooks WHERE id = ? AND owner = ?').run(id, owner);
  fs.rmSync(dirOf(id), { recursive: true, force: true });
  return true;
}

// ---------- Fontes ----------
const sourceFile = (nbId, srcId) => path.join(dirOf(nbId), `${srcId}.txt`);
export function sourceText(nb, src) { try { return fs.readFileSync(sourceFile(nb.id, src.id), 'utf8'); } catch { return ''; } }

function addSource(nb, { kind, name, url = '', text, note = '' }) {
  if (nb.sources.length >= MAX_SOURCES) throw fail(`Cada notebook aceita até ${MAX_SOURCES} fontes.`);
  const clean = String(text || '').replace(/\r\n/g, '\n').replace(/\n{4,}/g, '\n\n\n').trim().slice(0, MAX_SOURCE_CHARS);
  if (clean.length < 20) throw fail(`“${name}” não tem texto legível suficiente.`);
  const src = { id: newId('s'), kind, name: String(name || 'Fonte').slice(0, 160), url, chars: clean.length, enabled: true, addedAt: Date.now(), note };
  fs.mkdirSync(dirOf(nb.id), { recursive: true });
  fs.writeFileSync(sourceFile(nb.id, src.id), clean);
  nb.sources.push(src);
  nb.overview = null; // a visão geral muda com as fontes
  return src;
}

export async function addFileSources(owner, id, files, { onStatus } = {}) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  const added = [];
  const errors = [];
  for (const file of files) {
    const name = file.originalname || 'arquivo';
    try {
      const doc = await extractDocumentText(file.buffer, name, file.mimetype, { onStatus, maxChars: MAX_SOURCE_CHARS });
      if (!doc.text) throw fail(doc.note || 'Sem texto legível.');
      added.push(addSource(nb, { kind: 'file', name, text: doc.text, note: doc.ocr ? 'lido por OCR' : '' }));
    } catch (error) { errors.push(`${name}: ${error.message}`); }
  }
  save(nb);
  return { added, errors };
}
export async function addUrlSource(owner, id, url, { signal } = {}) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  const page = await fetchPageText(String(url || '').trim(), { signal, maxChars: MAX_SOURCE_CHARS });
  const src = addSource(nb, { kind: 'url', name: page.title, url: page.url, text: page.text });
  save(nb);
  return src;
}
export function addTextSource(owner, id, { name, text }) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  const src = addSource(nb, { kind: 'text', name: String(name || '').trim() || `Texto colado ${nb.sources.length + 1}`, text });
  save(nb);
  return src;
}
export function updateSource(owner, id, srcId, patch) {
  const nb = load(owner, id);
  const src = nb?.sources.find(s => s.id === srcId);
  if (!src) throw fail('Fonte não encontrada.', 404);
  if (patch.enabled !== undefined) src.enabled = Boolean(patch.enabled);
  if (typeof patch.name === 'string' && patch.name.trim()) src.name = patch.name.trim().slice(0, 160);
  nb.overview = null;
  save(nb);
  return src;
}
export function removeSource(owner, id, srcId) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  const before = nb.sources.length;
  nb.sources = nb.sources.filter(s => s.id !== srcId);
  if (nb.sources.length === before) throw fail('Fonte não encontrada.', 404);
  fs.rmSync(sourceFile(id, srcId), { force: true });
  nb.overview = null;
  save(nb);
  return true;
}

// ---------- Trechos e contexto ----------
/** Divide o texto em trechos de ~1.400 caracteres, cortando em parágrafos ou frases. */
export function chunkText(text, size = CHUNK) {
  const out = [];
  let rest = String(text || '').trim();
  while (rest.length > size) {
    let cut = rest.lastIndexOf('\n\n', size);
    if (cut < size * 0.5) cut = rest.lastIndexOf('. ', size) + 1;
    if (cut < size * 0.5) cut = size;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}
const words = text => String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(/[a-z0-9]{3,}/g) || [];
const STOP = new Set('que para com uma por mais como dos das nos nas sobre entre isso esta este essa esse qual quais quando onde pelo pela pelos pelas tem ser sao foi seu sua seus suas ele ela eles elas voce voces muito tambem mas porque ate apos sem sob the and for with from this that what'.split(' '));

/**
 * Monta os trechos que vão para o modelo, numerados [1], [2]…
 * Com pergunta: os mais parecidos com ela (na ordem das fontes). Sem pergunta (Estúdio): amostra
 * equilibrada de todas as fontes, do começo ao fim de cada uma.
 */
export function buildContext(nb, { query = '', budget = CONTEXT_CHARS, sourceIds = null } = {}) {
  const sources = nb.sources.filter(s => s.enabled !== false && (!sourceIds || sourceIds.includes(s.id)));
  const all = [];
  for (const src of sources) chunkText(sourceText(nb, src)).forEach((text, i) => all.push({ src, i, text }));
  let picked;
  const total = all.reduce((n, c) => n + c.text.length, 0);
  if (total <= budget) picked = all;
  else if (query.trim()) {
    const q = [...new Set(words(query).filter(w => !STOP.has(w)))];
    const df = new Map(q.map(w => [w, all.filter(c => c.text.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').includes(w)).length]));
    const scored = all.map((c, idx) => {
      const ws = words(c.text);
      let score = 0;
      for (const w of q) { const tf = ws.filter(x => x === w || x.startsWith(w)).length; if (tf) score += (1 + Math.log(tf)) * Math.log(1 + all.length / (df.get(w) || 1)); }
      return { c, idx, score: score + (c.i === 0 ? 0.3 : 0) }; // o começo de cada fonte ajuda a situar
    }).sort((a, b) => b.score - a.score);
    const chosen = [];
    let used = 0;
    for (const s of scored) { if (used + s.c.text.length > budget) continue; chosen.push(s); used += s.c.text.length; }
    picked = chosen.sort((a, b) => a.idx - b.idx).map(s => s.c);
  } else {
    // Rodízio entre as fontes, com trechos espalhados ao longo de cada uma.
    const per = new Map(sources.map(s => [s.id, all.filter(c => c.src.id === s.id)]));
    const share = Math.floor(budget / Math.max(1, sources.length));
    picked = [];
    for (const list of per.values()) {
      const size = list.reduce((n, c) => n + c.text.length, 0);
      if (size <= share) { picked.push(...list); continue; }
      const take = Math.max(1, Math.floor(share / CHUNK));
      const step = list.length / take;
      for (let k = 0; k < take; k += 1) picked.push(list[Math.floor(k * step)]);
    }
  }
  const citations = {};
  const text = picked.map((c, k) => {
    const n = k + 1;
    citations[n] = { sourceId: c.src.id, name: c.src.name, excerpt: c.text.slice(0, 420) };
    return `[${n}] (fonte: ${c.src.name})\n${c.text}`;
  }).join('\n\n');
  return { text, citations, sources: sources.length, chunks: picked.length, truncated: picked.length < all.length };
}

// ---------- Conversa ----------
const CHAT_SYSTEM = `Você é o assistente de um Notebook da Cazia (como o NotebookLM). Responda SOMENTE com base nos trechos das fontes do usuário, numerados [1], [2]…
Regras:
- Depois de cada afirmação, cite o(s) trecho(s) de onde ela veio, no formato [3] ou [2][5]. Não invente números de trecho.
- Se a resposta não estiver nas fontes, diga claramente que as fontes não tratam disso (você pode, em seguida, dar uma orientação geral, avisando que não vem das fontes).
- Responda em português do Brasil, em Markdown bem organizado (títulos curtos, listas, tabelas quando ajudarem, **negrito** nos pontos-chave).
- Seja completo e preciso; preserve números, datas, nomes e dispositivos legais exatamente como nas fontes.`;

export function chatMessages(nb, question, budget = CONTEXT_CHARS) {
  const ctx = buildContext(nb, { budget, query: `${question}\n${nb.chat.slice(-2).map(m => m.text).join('\n')}` });
  const history = nb.chat.slice(-8).map(m => ({ role: m.role, content: m.text.replace(/\[\d+\]/g, '') }));
  return {
    ctx,
    messages: [
      { role: 'system', content: `${CHAT_SYSTEM}\n\nTRECHOS DAS FONTES:\n${ctx.text || '(nenhuma fonte ativa)'}` },
      ...history,
      { role: 'user', content: question }
    ]
  };
}
export function appendChat(owner, id, entries) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  nb.chat.push(...entries);
  nb.chat = nb.chat.slice(-200);
  save(nb);
  return nb;
}
export function clearChat(owner, id) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  nb.chat = [];
  save(nb);
  return true;
}

// ---------- Visão geral (resumo + perguntas sugeridas) ----------
export function overviewMessages(nb, budget = 30_000) {
  const ctx = buildContext(nb, { budget });
  return [
    { role: 'system', content: 'Você resume as fontes de um notebook. Responda SÓ com JSON válido, sem cercas: {"titulo":"título curto e descritivo do conjunto (até 8 palavras)","resumo":"um parágrafo de 3 a 5 frases com os temas principais, com **negrito** nos termos-chave","perguntas":["3 perguntas úteis e específicas que as fontes respondem"]}' },
    { role: 'user', content: ctx.text }
  ];
}
export function parseJsonLoose(text) {
  const raw = String(text || '').replace(/^[\s\S]*?(\{)/, '$1').replace(/\}[^}]*$/, '}');
  try { return JSON.parse(raw); } catch { return null; }
}
export function setOverview(owner, id, overview, { retitle = false } = {}) {
  const nb = load(owner, id);
  if (!nb) return null;
  nb.overview = overview;
  if (retitle && overview?.titulo && /^Notebook sem título/.test(nb.title)) nb.title = String(overview.titulo).slice(0, 100);
  save(nb);
  return nb;
}

// ---------- Estúdio ----------
export const STUDIO = {
  resumo: { label: 'Resumo executivo', artifact: 'documento', prompt: 'um RESUMO EXECUTIVO (briefing) das fontes, pronto para entregar a uma chefia: "# Título" e, logo abaixo, uma linha de subtítulo (tema · escopo · data das fontes); "> **Em uma frase:** a conclusão principal"; ## Números-chave (tabela Indicador | Valor | Observação, só com números reais das fontes); ## Situação atual (subtítulos "###" que já são conclusões, cada um com 2 a 4 linhas e **negrito** nas ideias-chave); ## Riscos e pontos de atenção (tabela Ponto | Por que importa | Ação sugerida); ## Próximos passos (lista numerada com responsável e prazo quando as fontes trouxerem); ## Fontes consultadas. Escreva frases curtas e diretas, sem repetir o mesmo fato em duas seções.' },
  estudo: { label: 'Guia de estudo', artifact: 'documento', prompt: 'um GUIA DE ESTUDO: # título; ## Conceitos-chave (explicação curta de cada um); ## Glossário (tabela Termo | Definição); ## Questões de revisão (10 perguntas abertas); ## Gabarito comentado (resposta de cada questão, com a fonte); ## Pegadinhas e pontos de atenção.' },
  faq: { label: 'Perguntas frequentes', artifact: 'documento', prompt: 'um FAQ: # título; de 10 a 15 perguntas como "## Pergunta?" seguidas da resposta completa e objetiva, na ordem lógica do assunto.' },
  linha: { label: 'Linha do tempo', artifact: 'documento', prompt: 'uma LINHA DO TEMPO: # título; ## Cronologia (tabela Data | Acontecimento | Importância, em ordem cronológica, com todas as datas das fontes); ## Personagens e instituições (tabela Nome | Papel); ## Leitura da sequência (2 parágrafos). Se as fontes não tiverem datas, organize por etapas na ordem em que acontecem.' },
  mapa: { label: 'Mapa mental', artifact: 'arvore', prompt: 'um MAPA MENTAL interativo no formato "arvore" da Cazia: "# Tema central" (até 8 palavras) e, abaixo, uma lista Markdown com recuo de 2 espaços em 3 níveis: de 5 a 8 ramos principais ("- Ramo", nome curto de até 5 palavras, na ordem lógica do assunto), cada um com 2 a 5 itens ("  - Item") e, quando houver detalhe importante, subitens ("    - Detalhe") com número, prazo, nome ou dispositivo reais das fontes. Cada nó é uma frase curta (até 12 palavras), sem ponto final, sem negrito e sem repetir o ramo. Nenhum texto fora do título e da lista.' },
  infografico: { label: 'Infográfico', artifact: 'html', prompt: INFOGRAPHIC_GUIDE },
  apresentacao: { label: 'Apresentação', artifact: 'apresentacao', prompt: SLIDES_GUIDE },
  quiz: { label: 'Questionário', artifact: 'documento', prompt: 'um QUESTIONÁRIO de 10 questões de múltipla escolha: # título; cada questão como "## 1. Enunciado" seguido das alternativas "- a) …" a "- e) …"; no fim, ## Gabarito com a letra certa e uma explicação curta citando a fonte.' },
  cartoes: { label: 'Cartões de estudo', artifact: 'documento', prompt: 'CARTÕES DE ESTUDO (flashcards): # título; de 15 a 25 cartões, cada um como "## Frente: pergunta curta" seguido de "**Verso:** resposta curta e exata".' },
  infoimg: { label: 'Infográfico em imagem', artifact: 'imagem' },
  audio: { label: 'Resumo em áudio', artifact: 'audio' }
};
export const AUDIO_FORMATS = {
  conversa: { label: 'Conversa aprofundada', prompt: 'uma conversa animada e aprofundada entre dois apresentadores que exploram as fontes, conectam ideias e explicam com exemplos' },
  breve: { label: 'Resumo rápido', prompt: 'um resumo rápido e direto em forma de conversa entre dois apresentadores, só com o essencial' },
  debate: { label: 'Debate', prompt: 'um debate respeitoso entre dois apresentadores com pontos de vista diferentes sobre as fontes, que no fim resumem os consensos' },
  critica: { label: 'Análise crítica', prompt: 'uma análise crítica em que os dois apresentadores avaliam pontos fortes, lacunas e implicações das fontes' }
};
const AUDIO_LENGTH = { curto: [10, 14], medio: [18, 26], longo: [30, 42] };

export function studioMessages(nb, type, { focus = '', format = 'conversa', length = 'medio', theme = '', budget = CONTEXT_CHARS } = {}) {
  const spec = STUDIO[type];
  if (!spec) throw fail('Tipo de material desconhecido.');
  const ctx = buildContext(nb, { budget });
  if (!ctx.chunks) throw fail('Adicione ou ative pelo menos uma fonte.');
  const extra = String(focus || '').trim().slice(0, 1000);
  if (type === 'audio') {
    const [min, max] = AUDIO_LENGTH[length] || AUDIO_LENGTH.medio;
    const fmt = AUDIO_FORMATS[format] || AUDIO_FORMATS.conversa;
    return {
      ctx,
      messages: [
        { role: 'system', content: `Você escreve roteiros de podcast em português do Brasil a partir das fontes do usuário (como o Resumo em Áudio do NotebookLM). Crie ${fmt.prompt}. Apresentadores: Ana (A) e Bruno (B). Regras:
- De ${min} a ${max} falas alternadas, naturais e envolventes: abertura com o tema, desenvolvimento com fatos concretos das fontes (números, nomes, datas), perguntas de um para o outro, analogias, e fechamento com as lições principais.
- Cada fala com 1 a 4 frases (até 70 palavras), sem marcações de cena, sem emojis, sem citar [n], sem ler títulos de arquivo; números por extenso quando curtos.
- Use só o conteúdo das fontes.
Responda SÓ com JSON válido, sem cercas: {"titulo":"título do episódio","falas":[{"quem":"A","texto":"…"},{"quem":"B","texto":"…"}]}${extra ? `\nFoco pedido pelo usuário: ${extra}` : ''}` },
        { role: 'user', content: ctx.text }
      ]
    };
  }
  if (type === 'infoimg') {
    const cor = { azul: 'azul', verde: 'verde', roxo: 'roxo', laranja: 'laranja', vinho: 'vinho', grafite: 'cinza-grafite', oceano: 'verde-água' }[theme] || 'azul';
    return {
      ctx,
      messages: [
        { role: 'system', content: `Você cria o roteiro visual de um INFOGRÁFICO completo, que um gerador de imagens vai desenhar de uma vez (como o infográfico do NotebookLM), a partir das fontes do usuário. Escreva o pedido de imagem em português do Brasil, em até 2800 caracteres, descrevendo: formato horizontal 16:9; título grande no topo (a conclusão principal, até 12 palavras) e uma linha de subtítulo; 3 colunas (ou fluxo em etapas com setas) com um título curto cada; em cada coluna de 2 a 4 blocos com ilustração vetorial limpa e colorida (ícones e objetos do assunto) e um texto curto de até 14 palavras; um gráfico simples ou números grandes com dados reais das fontes; paleta ${cor} com fundo claro e bom contraste; estilo infográfico profissional, tipografia sem serifa grande e legível. Escreva TODOS os textos que devem aparecer na imagem entre aspas, já revisados e sem erros de português, curtos e fiéis às fontes (use só dados das fontes). Peça: sem texto minúsculo, sem sobreposição, sem marcas d'água.
Responda SÓ com JSON válido, sem cercas: {"titulo":"título do infográfico","prompt":"o pedido de imagem completo"}${extra ? `\nFoco pedido pelo usuário: ${extra}` : ''}` },
        { role: 'user', content: ctx.text }
      ]
    };
  }
  return {
    ctx,
    messages: [
      { role: 'system', content: `Você cria materiais profissionais a partir das fontes do usuário (como o Estúdio do NotebookLM). Crie ${spec.prompt}
Regras: use só o conteúdo das fontes (não invente dados; não escreva números de trecho como [3]; se faltar algo, diga que as fontes não trazem); português do Brasil; preserve números, datas, nomes e dispositivos legais; nível de especialista, completo e bem organizado.
${spec.artifact === 'html' ? `Responda SÓ com a página HTML completa (começa em <!doctype html>), sem cerca de código e sem comentários antes ou depois. Tema de cores: data-cz-tema="${/^[a-z]{3,10}$/.test(theme) ? theme : 'azul'}".` : 'Responda SÓ com o conteúdo pronto (Markdown no formato pedido), sem cerca de código em volta do material, sem bloco artefato e sem comentários antes ou depois (os blocos kpis, barras, passos e roteiro, quando o formato pedir, fazem parte do conteúdo).'}${extra ? `\nFoco ou instruções do usuário: ${extra}` : ''}` },
      { role: 'user', content: ctx.text }
    ]
  };
}

/** Limpa a resposta do modelo: tira cercas e um eventual cabeçalho de artefato. */
export function cleanStudioText(text) {
  let t = String(text || '').trim();
  const fence = /^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1\s*$/.exec(t);
  if (fence) t = fence[2].trim();
  // Cabeçalho "tipo: …/id: …/---" que alguns modelos repetem.
  const header = /^(?:(?:tipo|id|titulo|título|tema)\s*:.*\n){1,5}---\n/i.exec(t);
  if (header) t = t.slice(header[0].length).trim();
  // Números de trecho [3] não fazem sentido fora da conversa (não há onde clicar).
  const strip = s => s.replace(/[ \t]?(?:\[\d{1,3}(?:[,–-]\s?\d{1,3})*\])+/g, '');
  // Em páginas HTML, scripts e estilos ficam intactos ([45, 30], data[0] são código, não citações).
  if (/^<(?:!doctype|html)/i.test(t)) return t.split(/(<(script|style)\b[\s\S]*?<\/\2>)/i).map((part, i) => (i % 3 === 0 ? strip(part) : i % 3 === 1 ? part : '')).join('');
  return strip(t);
}
const titleFrom = (content, fallback) => (/^#\s+(.+)$/m.exec(content)?.[1] || /<h1[^>]*>([\s\S]*?)<\/h1>/i.exec(content)?.[1]?.replace(/<[^>]+>/g, '') || fallback).replace(/[*_`]/g, '').trim().slice(0, 120);

export function startOutput(owner, id, type, options = {}) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  if (nb.outputs.filter(o => o.status === 'gerando').length >= 3) throw fail('Já há 3 materiais sendo gerados. Aguarde terminar.', 429);
  const spec = STUDIO[type];
  if (!spec) throw fail('Tipo de material desconhecido.');
  const out = { id: newId('o'), type, artifact: spec.artifact, title: spec.label, status: 'gerando', progress: 'Lendo as fontes…', createdAt: Date.now(), theme: options.theme || '', focus: String(options.focus || '').slice(0, 1000), format: options.format || '', length: options.length || '' };
  nb.outputs.unshift(out);
  save(nb);
  return out;
}
export function patchOutput(owner, id, outId, patch) {
  const nb = load(owner, id);
  const out = nb?.outputs.find(o => o.id === outId);
  if (!out) return null;
  Object.assign(out, patch);
  save(nb);
  return out;
}
export function finishOutput(owner, id, outId, text, { model = '' } = {}) {
  const content = cleanStudioText(text);
  if (content.length < 40) throw fail('O modelo devolveu um conteúdo vazio. Tente outro modelo.');
  const nb = load(owner, id);
  const out = nb?.outputs.find(o => o.id === outId);
  if (!out) return null;
  Object.assign(out, { status: 'pronto', progress: '', content, title: titleFrom(content, out.title), model, finishedAt: Date.now() });
  save(nb);
  return out;
}
export function removeOutput(owner, id, outId) {
  const nb = load(owner, id);
  if (!nb) throw fail('Notebook não encontrado.', 404);
  nb.outputs = nb.outputs.filter(o => o.id !== outId);
  fs.rmSync(path.join(dirOf(id), 'audio', outId), { recursive: true, force: true });
  fs.rmSync(path.join(dirOf(id), 'img', outId), { recursive: true, force: true });
  save(nb);
  return true;
}
export function editOutput(owner, id, outId, { content, title, theme }) {
  const nb = load(owner, id);
  const out = nb?.outputs.find(o => o.id === outId);
  if (!out) throw fail('Material não encontrado.', 404);
  if (typeof content === 'string' && out.type !== 'audio') { out.content = content.slice(0, 400_000); out.edited = Date.now(); }
  if (typeof title === 'string' && title.trim()) out.title = title.trim().slice(0, 120);
  if (typeof theme === 'string') out.theme = theme.slice(0, 20);
  save(nb);
  return out;
}

// ---------- Áudio ----------
/** Lê o cabeçalho de um WAV PCM: formato e onde estão os dados. */
export function parseWav(buffer) {
  if (buffer.length < 44 || buffer.toString('ascii', 0, 4) !== 'RIFF' || buffer.toString('ascii', 8, 12) !== 'WAVE') return null;
  let pos = 12;
  let fmt = null;
  while (pos + 8 <= buffer.length) {
    const tag = buffer.toString('ascii', pos, pos + 4);
    const size = buffer.readUInt32LE(pos + 4);
    if (tag === 'fmt ') fmt = { format: buffer.readUInt16LE(pos + 8), channels: buffer.readUInt16LE(pos + 10), rate: buffer.readUInt32LE(pos + 12), bits: buffer.readUInt16LE(pos + 22) };
    if (tag === 'data') return fmt && fmt.format === 1 ? { ...fmt, data: buffer.subarray(pos + 8, Math.min(buffer.length, pos + 8 + size)) } : null;
    pos += 8 + size + (size % 2);
  }
  return null;
}
/** Junta WAVs do mesmo formato num só, com uma pausa curta entre as falas. */
export function joinWavs(buffers, { gap = 0.35 } = {}) {
  const parts = buffers.map(parseWav);
  if (!parts.length || parts.some(p => !p)) return null;
  const { channels, rate, bits } = parts[0];
  if (parts.some(p => p.channels !== channels || p.rate !== rate || p.bits !== bits)) return null;
  const silence = Buffer.alloc(Math.round(rate * gap) * channels * (bits / 8));
  const data = Buffer.concat(parts.flatMap((p, i) => (i ? [silence, p.data] : [p.data])));
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + data.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * channels * (bits / 8), 28); header.writeUInt16LE(channels * (bits / 8), 32); header.writeUInt16LE(bits, 34);
  header.write('data', 36); header.writeUInt32LE(data.length, 40);
  return Buffer.concat([header, data]);
}

/** Motores de voz disponíveis, na ordem de preferência, cada um com duas vozes (Ana e Bruno). */
export async function podcastVoices() {
  const catalog = await voiceCatalog();
  const ready = id => catalog.engines.find(e => e.id === id && e.ready);
  const list = [];
  if (ready('gemini')) list.push({ engine: 'gemini', A: 'Kore', B: 'Puck' });
  if (ready('api')) list.push({ engine: 'api', A: 'nova', B: 'onyx' });
  const mac = await macVoices();
  if (mac.length) {
    const br = mac.filter(v => v.lang === 'pt_BR');
    const a = br.find(v => /luciana/i.test(v.id)) || br[0] || mac[0];
    const b = br.find(v => v.id !== a.id && /felipe|eddy|reed|rocko/i.test(v.id)) || br.find(v => v.id !== a.id) || mac.find(v => v.id !== a.id) || a;
    list.push({ engine: 'mac', A: a.id, B: b.id });
  }
  return list;
}

export function parseScript(text) {
  const json = parseJsonLoose(text);
  let lines = Array.isArray(json?.falas) ? json.falas : [];
  if (!lines.length) {
    // Plano B: linhas "Ana: …" / "Bruno: …".
    lines = String(text || '').split('\n').map(l => /^\s*\**(Ana|Bruno|A|B)\**\s*[:—-]\s*(.+)$/i.exec(l)).filter(Boolean).map(m => ({ quem: /^(ana|a)$/i.test(m[1]) ? 'A' : 'B', texto: m[2] }));
  }
  const falas = lines.map(l => ({ speaker: String(l.quem || l.speaker || 'A').toUpperCase().startsWith('B') ? 'B' : 'A', text: String(l.texto || l.text || '').replace(/\[\d+\]/g, '').trim().slice(0, 900) })).filter(l => l.text);
  return { title: String(json?.titulo || '').trim().slice(0, 120), lines: falas.slice(0, 60) };
}

/**
 * Gera a voz de cada fala com um motor só (as vozes não mudam no meio do episódio): se um motor
 * falhar (limite de uso, sem chave…), recomeça com o próximo. Junta tudo num WAV quando dá.
 */
export async function renderAudio(owner, id, outId, script, { signal, onProgress } = {}) {
  const engines = await podcastVoices();
  const dir = path.join(dirOf(id), 'audio', outId);
  const failures = [];
  for (const voices of engines) {
    fs.rmSync(dir, { recursive: true, force: true });
    fs.mkdirSync(dir, { recursive: true });
    const segments = [];
    const buffers = [];
    let ext = 'wav';
    try {
      for (let i = 0; i < script.lines.length; i += 1) {
        const line = script.lines[i];
        onProgress?.(`Gravando as vozes… ${i + 1}/${script.lines.length}`);
        const { buffer, mime } = await synthesize(line.text, { engine: voices.engine, voice: voices[line.speaker], style: 'amigo', signal });
        ext = /mpeg|mp3/.test(mime) ? 'mp3' : /ogg/.test(mime) ? 'ogg' : 'wav';
        const file = `${String(i).padStart(3, '0')}.${ext}`;
        fs.writeFileSync(path.join(dir, file), buffer);
        buffers.push(buffer);
        segments.push({ speaker: line.speaker, text: line.text, file });
      }
    } catch (e) {
      if (signal?.aborted) throw e;
      failures.push(e.message);
      continue;
    }
    let merged = '';
    if (ext === 'wav') {
      const joined = joinWavs(buffers);
      if (joined) { merged = 'episodio.wav'; fs.writeFileSync(path.join(dir, merged), joined); }
    }
    return { engine: voices.engine, segments, merged, error: '' };
  }
  fs.rmSync(dir, { recursive: true, force: true });
  return {
    engine: 'navegador',
    segments: script.lines.map(l => ({ speaker: l.speaker, text: l.text, file: '' })),
    merged: '',
    error: failures.length ? `As vozes neurais falharam (${failures[failures.length - 1].slice(0, 160)}); o navegador lê o roteiro.` : 'Nenhuma voz neural configurada: o navegador lê o roteiro. Configure a voz em Configurações → Personalização (Google Gemini) para gravar o áudio.'
  };
}
export function audioFile(owner, id, outId, file) {
  const nb = load(owner, id);
  const out = nb?.outputs.find(o => o.id === outId);
  if (!out?.audio) return null;
  const allowed = new Set([out.audio.merged, ...(out.audio.segments || []).map(s => s.file)].filter(Boolean));
  const name = file === 'episodio' ? out.audio.merged : file;
  if (!name || !allowed.has(name)) return null;
  const full = path.resolve(dirOf(id), 'audio', outId, name);
  return fs.existsSync(full) ? full : null;
}
export function audioSegmentName(owner, id, outId, index) {
  const nb = load(owner, id);
  const seg = nb?.outputs.find(o => o.id === outId)?.audio?.segments?.[Number(index)];
  return seg?.file || '';
}

/** Saídas que ficaram "gerando" quando o programa caiu: marca como erro. */
export function recoverStuckOutputs() {
  for (const row of db.prepare('SELECT id, owner FROM notebooks').all()) {
    const nb = load(row.owner, row.id);
    let changed = false;
    for (const o of nb.outputs) if (o.status === 'gerando') { o.status = 'erro'; o.error = 'A geração foi interrompida (o programa reiniciou). Gere de novo.'; changed = true; }
    if (changed) save(nb);
  }
}

/** Imagem do Infográfico em imagem: guarda o arquivo e devolve { file, mime }. */
export function saveOutputImage(owner, id, outId, buffer, mime = 'image/png') {
  if (!load(owner, id)?.outputs.some(o => o.id === outId)) return null; // apagado durante a geração
  const ext = /jpe?g/.test(mime) ? 'jpg' : /webp/.test(mime) ? 'webp' : 'png';
  const dir = path.join(dirOf(id), 'img', outId);
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  const file = `infografico.${ext}`;
  fs.writeFileSync(path.join(dir, file), buffer);
  return { file, mime: ext === 'jpg' ? 'image/jpeg' : `image/${ext}` };
}
export function outputImageFile(owner, id, outId) {
  const out = load(owner, id)?.outputs.find(o => o.id === outId);
  if (!out?.image?.file) return null;
  const full = path.resolve(dirOf(id), 'img', outId, path.basename(out.image.file));
  return fs.existsSync(full) ? full : null;
}
/** Extrai {titulo, prompt} da resposta do modelo. */
export function parseImageBrief(text) {
  let t = String(text || '').trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
  const start = t.indexOf('{'); const end = t.lastIndexOf('}');
  if (start >= 0 && end > start) t = t.slice(start, end + 1);
  let json = null;
  try { json = JSON.parse(t); } catch {
    // Alguns modelos quebram a linha dentro do texto: pega os campos direto.
    const field = key => new RegExp(`"${key}"\\s*:\\s*"([\\s\\S]*?)"\\s*(?:,\\s*"\\w+"\\s*:|}\\s*$)`).exec(t)?.[1]?.replace(/\\"/g, '"');
    json = { titulo: field('titulo'), prompt: field('prompt') };
  }
  const prompt = String(json?.prompt || '').trim();
  return { title: String(json?.titulo || '').trim().slice(0, 120), prompt: prompt.length >= 80 ? prompt.slice(0, 3800) : '' };
}
