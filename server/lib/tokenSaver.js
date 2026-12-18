// Economia de tokens: técnicas que cada usuário liga em Configurações → Economia de tokens.
// Tudo é feito aqui, sem chamar outro modelo (não gasta tokens para economizar tokens).
import { getMeta, setMeta } from './db.js';
import { getSettings } from './settings.js';

export const TOKEN_OPTIONS = [
  { id: 'shortHistory', label: 'Histórico curto', text: 'Envia só as 8 últimas mensagens da conversa ao modelo (em vez de até 40).' },
  { id: 'compactOld', label: 'Compactar mensagens antigas', text: 'Mensagens antigas vão resumidas (só o começo de cada uma); as 4 mais recentes vão inteiras.' },
  { id: 'attachExcerpts', label: 'Trechos relevantes dos anexos', text: 'De anexos grandes, manda só os trechos que têm a ver com a pergunta, em vez do arquivo inteiro.' },
  { id: 'shortPrompt', label: 'Instruções de sistema enxutas', text: 'Usa uma versão curta das instruções de formatação (gráficos, artefatos), cerca de 4 vezes menor.' },
  { id: 'concise', label: 'Respostas concisas', text: 'Pede ao modelo respostas diretas e curtas, sem introduções nem repetições.' },
  { id: 'compactTools', label: 'Saídas de ferramentas curtas', text: 'No Agente e com Internet ou Código, corta as saídas longas de ferramentas (páginas, comandos) para 4 mil caracteres.' },
  { id: 'estimate', label: 'Mostrar estimativa de tokens', text: 'Mostra no campo de mensagem quantos tokens, aproximadamente, a próxima mensagem vai usar.' }
];
const IDS = new Set(TOKEN_OPTIONS.map(o => o.id));
const metaKey = owner => `token-saver:${owner}`;

// O que o próprio usuário escolheu (só as opções que ele mexeu); o resto segue o padrão do administrador.
function savedOf(owner) {
  try { const saved = JSON.parse(getMeta(metaKey(owner)) || '{}'); return saved && typeof saved === 'object' ? saved : {}; } catch { return {}; }
}
export function getTokenSaver(owner) {
  const saved = savedOf(owner);
  const defaults = getSettings().userDefaults?.tokenSaver || {};
  return Object.fromEntries([...IDS].map(id => [id, id in saved ? saved[id] === true : defaults[id] === true]));
}
/** Opções que o usuário mudou por conta própria. */
export function tokenSaverOwn(owner) { const saved = savedOf(owner); return [...IDS].filter(id => id in saved); }
export function setTokenSaver(owner, patch = {}) {
  const saved = patch?.reset === true ? {} : savedOf(owner);
  for (const [id, value] of Object.entries(patch || {})) if (IDS.has(id)) saved[id] = Boolean(value);
  setMeta(metaKey(owner), JSON.stringify(saved));
  return getTokenSaver(owner);
}

export const SHORT_HISTORY = 8;
export const TOOL_OUTPUT_SHORT = 4000;
export const CONCISE_PROMPT = 'ECONOMIA: responda de forma direta e concisa. Sem introduções, sem repetir a pergunta, sem resumo no final. Use listas curtas. Só se estenda se o usuário pedir detalhes.';

export const estimateTokens = text => Math.ceil(String(text || '').length / 3.8);

const WORD = /[\p{L}\p{N}]{4,}/gu;
const words = text => new Set((String(text || '').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').match(WORD) || []));

/** Trechos de um texto longo mais ligados à pergunta (por palavras em comum), na ordem original. */
export function relevantExcerpt(text, query, max = 12000) {
  const source = String(text || '');
  if (source.length <= max) return source;
  const chunks = [];
  const size = 1500;
  for (let i = 0; i < source.length; i += size) chunks.push({ i: chunks.length, text: source.slice(i, i + size) });
  const q = words(query);
  const scored = chunks.map(c => {
    const w = words(c.text);
    let hits = 0;
    for (const x of q) if (w.has(x)) hits += 1;
    return { ...c, score: hits + (c.i === 0 ? 0.5 : 0) };
  });
  const keep = new Set([0]);
  let used = chunks[0].text.length;
  for (const c of [...scored].sort((a, b) => b.score - a.score)) {
    if (used + c.text.length > max) continue;
    if (!c.score && keep.size > 1) break;
    keep.add(c.i); used += c.text.length;
  }
  const out = [];
  let last = -1;
  for (const c of chunks) {
    if (!keep.has(c.i)) continue;
    if (c.i !== last + 1) out.push('\n[… trechos sem relação com a pergunta omitidos para economizar tokens …]\n');
    out.push(c.text); last = c.i;
  }
  if (last !== chunks.length - 1) out.push('\n[… restante omitido …]');
  return `[Arquivo grande: ${Math.round(source.length / 1000)} mil caracteres; enviados só os trechos relevantes.]\n${out.join('')}`;
}

/** Encurta mensagens antigas (todas menos as `keep` últimas). */
export function compactOld(messages, keep = 4) {
  const cut = (text, max) => (text.length > max ? `${text.slice(0, max)}\n[… resto desta mensagem antiga omitido para economizar tokens …]` : text);
  return messages.map((m, i) => {
    if (i >= messages.length - keep || m.role === 'system') return m;
    const max = m.role === 'assistant' ? 700 : 1500;
    if (typeof m.content === 'string') return { ...m, content: cut(m.content, max) };
    if (Array.isArray(m.content)) return { ...m, content: m.content.map(p => (p.type === 'text' ? { ...p, text: cut(p.text, max) } : p)) };
    return m;
  });
}

export const SHORT_FORMAT_PROMPT = ({ agent = false } = {}) => `FORMATO (data de hoje: ${new Date().toLocaleDateString('pt-BR')}):
- Resposta completa e correta; não invente dados.
- Matemática: LaTeX com $...$ e $$...$$.
- Gráfico: bloco \`\`\`grafico com JSON {"tipo":"linha|barra|pizza|dispersao|sankey|treemap|funil|cascata|velocimetro","titulo":"…","rotulos":[…],"series":[{"nome":"…","dados":[…]}],"resumo":true} (interativo; prefira-o a imagem gerada por código).
- Diagrama: bloco \`\`\`mermaid do tipo certo (flowchart, sequenceDiagram, timeline, gantt, quadrantChart), rótulos curtos, com aspas se tiverem parênteses ou dois-pontos.
- Página html: use o kit da Cazia (<body class="cz">, main.cz-page, cz-hero, cz-grid, cz-card, cz-kpi-value, cz-steps, cz-timeline, ícones <i data-icon="nome">) em vez de CSS próprio.
- Conteúdo grande para abrir/baixar (documento, apresentação, planilha CSV, página html, mapa mental, código completo): bloco \`\`\`artefato com linhas "tipo: documento|apresentacao|planilha|html|mapa|infografico|codigo", "id: curto", "titulo: …", depois uma linha --- e o conteúdo completo em Markdown (apresentação: slides separados por ---).${agent ? '\n- Arquivos do usuário ficam na pasta de trabalho; use as ferramentas. Apresentações, infográficos, documentos e mapas mentais vão em bloco ```artefato (abre editável e baixa em PowerPoint, Word ou PDF); crie o arquivo na pasta só se o usuário pedir.' : ''}`;
