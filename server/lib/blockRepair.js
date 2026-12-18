// Conserto automático de blocos visuais que não abriram (diagrama Mermaid ou gráfico JSON):
// a interface manda o código e o erro; um modelo devolve só o código corrigido.
export const REPAIR_KINDS = new Set(['mermaid', 'grafico']);
const MAX_CODE = 20_000;

const GUIDE = {
  mermaid: `Regras do Mermaid 11: a primeira linha diz o tipo (flowchart TD, sequenceDiagram, timeline, quadrantChart, sankey-beta, xychart-beta, gantt, stateDiagram-v2, erDiagram, classDiagram, journey, block-beta…). Rótulos com parênteses, dois-pontos, vírgulas, aspas, acentos ou barras ficam entre aspas duplas: A["Texto (detalhe)"]; decisões: B{"Pergunta?"}. Quebra de linha no rótulo: <br/>. Ids de nó simples, sem espaço nem acento, e nunca "end" sozinho. Não use ponto e vírgula no fim de rótulos, nem markdown.`,
  grafico: `Formato do JSON do gráfico da Cazia: {"tipo":"linha|barra|barra-horizontal|area|pizza|rosca|dispersao|radar|funcao|sankey|treemap|mapa-de-calor|funil|cascata|velocimetro|histograma","titulo":"…","rotulos":[…],"series":[{"nome":"…","dados":[…]}]}. Sankey: "fluxos":[{"de":"A","para":"B","valor":10}]. Treemap: "itens":[{"nome":"A","valor":10,"grupo":"opcional"}]. Mapa de calor: "linhas":[…],"colunas":[…],"valores":[[…],[…]]. Funil e cascata: "rotulos" e "dados". Velocímetro: "valor","min","max". Histograma: "valores" (medidas soltas). JSON puro: aspas duplas, sem comentários, sem vírgula sobrando, números com ponto decimal.`
};

/** Mensagens para o modelo consertar o bloco. */
export function repairMessages(kind, code, error) {
  if (!REPAIR_KINDS.has(kind)) throw Object.assign(new Error('Tipo de bloco não suportado.'), { status: 400 });
  const source = String(code || '').slice(0, MAX_CODE);
  if (!source.trim()) throw Object.assign(new Error('Bloco vazio.'), { status: 400 });
  const name = kind === 'mermaid' ? 'diagrama Mermaid' : 'gráfico (JSON)';
  return [
    { role: 'system', content: `Você conserta um bloco de ${name} que não abriu na interface. Devolva SOMENTE o código corrigido, completo, sem cercas de código, sem explicação. Mantenha o mesmo conteúdo, textos, dados e tipo de diagrama ou gráfico; mude só o necessário para funcionar.\n${GUIDE[kind]}` },
    { role: 'user', content: `Erro mostrado: ${String(error || 'desconhecido').slice(0, 600)}\n\nCódigo:\n${source}` }
  ];
}

/** Tira cercas e comentários que o modelo às vezes coloca em volta do código. */
export function cleanRepair(text, kind) {
  let out = String(text || '').trim();
  const fence = /^(`{3,}|~{3,})[^\n]*\n([\s\S]*?)\n\1\s*$/m.exec(out);
  if (fence) out = fence[2];
  out = out.replace(/^(?:`{3,}|~{3,})[^\n]*\n?/, '').replace(/\n?(?:`{3,}|~{3,})\s*$/, '').trim();
  if (kind === 'grafico') {
    const start = out.indexOf('{');
    const end = out.lastIndexOf('}');
    if (start >= 0 && end > start) out = out.slice(start, end + 1);
  }
  return out.slice(0, MAX_CODE);
}
