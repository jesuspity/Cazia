// Ferramentas do modo Agente: manipular arquivos da pasta de trabalho da conversa,
// executar comandos no sandbox, criar documentos Office/LibreOffice e baixar arquivos.
import fs from 'node:fs';
import path from 'node:path';
import { resolvePath, relativePath, listTree } from './workspace.js';
import { runSandboxed, sandboxAvailable, analysisPython } from './sandbox.js';
import { extractDocumentText, decodeText } from './attachments.js';
import { READ_ONLY_TOOLS } from './approvals.js';
import { WEB_TOOL_DEFINITIONS, assertPublicUrl, webSearch, readUrl, USER_AGENT, hostOf, isSilent, markSilent, siteSilent, silentReason } from './web.js';
import { LAW_TYPES, getLaw, pickArticles } from './laws.js';
import { listRefFiles, readRefFile } from './refFolder.js';
import { BOXES, buildDocx, flattenDocument, reportText } from './richDocx.js';
import { FIGURE_TYPES, drawFigures } from './figures.js';

const MAX_READ_CHARS = 100_000;
const MAX_LAW_CHARS = 60_000;
const MAX_WRITE_BYTES = 5 * 1024 * 1024;
const MAX_DOWNLOAD_BYTES = 200 * 1024 * 1024;
const LINUX = process.platform === 'linux';
const DOC_EXT = /\.(pdf|docx?|dotx?|xlsx|xlsm|xlsb|xls|ods|pptx|ppsx|odt|ott|odp|odg|rtf|epub|zip|png|jpe?g|gif|webp|bmp|tiff?)$/i;

const prop = (type, description, extra = {}) => ({ type, description, ...extra });

export const TOOL_DEFINITIONS = [
  {
    name: 'list_files',
    description: 'Lista arquivos e pastas da pasta de trabalho (recursivo). Pastas pesadas como node_modules e .venv não são abertas.',
    parameters: { type: 'object', properties: { path: prop('string', 'Pasta relativa (padrão: raiz).'), depth: prop('integer', 'Profundidade máxima (padrão 4).') } }
  },
  {
    name: 'read_file',
    description: 'Lê um arquivo da pasta de trabalho. Arquivos de texto/código voltam com números de linha. PDF (inclusive digitalizado, por OCR), Word, Excel, PowerPoint, LibreOffice, RTF, EPUB, imagens e .zip voltam como texto extraído.',
    parameters: { type: 'object', required: ['path'], properties: { path: prop('string', 'Caminho relativo do arquivo.'), start_line: prop('integer', 'Primeira linha (opcional).'), end_line: prop('integer', 'Última linha (opcional).') } }
  },
  {
    name: 'write_file',
    description: 'Cria ou substitui um arquivo de texto (código, Markdown, CSV, HTML, JSON…) com o conteúdo completo. Cria as pastas necessárias.',
    parameters: { type: 'object', required: ['path', 'content'], properties: { path: prop('string', 'Caminho relativo do arquivo.'), content: prop('string', 'Conteúdo completo do arquivo.') } }
  },
  {
    name: 'edit_file',
    description: 'Edita um arquivo de texto trocando um trecho exato por outro. old_text precisa aparecer exatamente uma vez (ou use replace_all).',
    parameters: { type: 'object', required: ['path', 'old_text', 'new_text'], properties: { path: prop('string', 'Caminho relativo.'), old_text: prop('string', 'Trecho atual, exatamente como está no arquivo.'), new_text: prop('string', 'Novo trecho.'), replace_all: prop('boolean', 'Trocar todas as ocorrências.') } }
  },
  {
    name: 'delete_path',
    description: 'Apaga um arquivo ou uma pasta (com o conteúdo) da pasta de trabalho.',
    parameters: { type: 'object', required: ['path'], properties: { path: prop('string', 'Caminho relativo.') } }
  },
  {
    name: 'move_path',
    description: 'Move ou renomeia um arquivo ou pasta dentro da pasta de trabalho.',
    parameters: { type: 'object', required: ['from', 'to'], properties: { from: prop('string', 'Origem.'), to: prop('string', 'Destino.') } }
  },
  {
    name: 'make_dir',
    description: 'Cria uma pasta (e as intermediárias).',
    parameters: { type: 'object', required: ['path'], properties: { path: prop('string', 'Caminho relativo.') } }
  },
  {
    name: 'search_files',
    description: 'Procura um texto (ou expressão regular) no conteúdo dos arquivos de texto da pasta de trabalho.',
    parameters: { type: 'object', required: ['query'], properties: { query: prop('string', 'Texto ou regex.'), path: prop('string', 'Pasta onde procurar (padrão: raiz).'), regex: prop('boolean', 'Tratar query como expressão regular.') } }
  },
  {
    name: 'run_command',
    description: LINUX
      ? 'Executa um comando de terminal (bash, Linux) na pasta de trabalho, dentro de um sandbox SEM INTERNET: só escreve nessa pasta. pip install, npm install, curl e wget NÃO funcionam; não tente instalar pacotes nem baixar arquivos .whl. Já tem python3 (numpy, pandas, matplotlib, openpyxl, python-docx, lxml, beautifulsoup4, pypdf), node e utilitários do Linux. Para trazer algo da internet use download_url, web_search ou read_url. Não há LibreOffice, pandoc nem pdftoppm. Não use comandos interativos.'
      : 'Executa um comando de terminal (zsh) na pasta de trabalho, dentro de um sandbox: só escreve nessa pasta, não lê outras pastas do computador e não acessa serviços locais. Disponíveis: python3 (com numpy, pandas, matplotlib, openpyxl, python-docx, lxml, beautifulsoup4 e pypdf), node, npm, npx, git, deno, curl e utilitários do macOS. Para outros pacotes Python use um ambiente: python3 -m venv .venv && .venv/bin/pip install pacote. Não use comandos interativos.',
    parameters: { type: 'object', required: ['command'], properties: { command: prop('string', 'Comando a executar.'), timeout_seconds: prop('integer', 'Tempo máximo (padrão 120, máximo 900).') } }
  },
  {
    name: 'create_document',
    description: `Cria um documento a partir de Markdown: Word (.docx), LibreOffice Writer (.odt), PDF, Excel (.xlsx, tabelas viram planilhas), LibreOffice Calc (.ods), PowerPoint (.pptx, cada título vira um slide) ou LibreOffice Impress (.odp). Documento longo: grave cada capítulo num arquivo .md e passe a lista em from_files, sem reenviar o texto.
O Word sai com acabamento profissional (A4, cabeçalho, "Página X de Y", títulos, tabelas numeradas, quadros coloridos, figuras) e a ferramenta devolve uma conferência. Marcações do .docx:
- "# " título do documento, "## " capítulo (em documento longo, começa em página nova), "### " e "#### " seções. ==realce amarelo==, !!alerta vermelho!!, $fórmula$ e $$fórmula$$ em LaTeX.
- Quadro: linha ":::tipo Título opcional", o texto e uma linha ":::". Tipos: ${Object.keys(BOXES).join(', ')}, revisao (faixa de revisão rápida). Em :::lei, um dispositivo por linha.
- Tabela: a linha "Tabela: título" logo antes dela vira a legenda. Até 6 colunas.
- Imagem da pasta: ![legenda](figuras/nome.png).
- Esquema desenhado pela Cazia: bloco \`\`\`figura com "tipo:" (${FIGURE_TYPES}), "titulo:", "centro:" quando houver e itens "- rótulo: detalhe {cor}" (cor opcional: azul, verde, amarelo, vermelho, roxo, cinza; recuo de 2 espaços = item filho). Textos curtos. matriz: "colunas: A | B" e itens "- linha: célula | célula"; sem itens e com "linhas:" vira matriz de riscos.
- [[sumario]] e [[quebra]] só se o usuário quiser sumário ou quebra de página.`,
    parameters: { type: 'object', required: ['path'], properties: { path: prop('string', 'Caminho do arquivo com a extensão do formato (ex.: relatorio.docx).'), markdown: prop('string', 'Conteúdo em Markdown (títulos, listas, tabelas, negrito…). Dispensável com from_files.'), from_files: prop('array', 'Arquivos .md da pasta, na ordem em que entram no documento.', { items: { type: 'string' } }), header: prop('string', 'Texto do cabeçalho do Word (padrão: o título).'), title: prop('string', 'Título do documento Word, quando o texto não começa com "# ".') } }
  },
  {
    name: 'update_todos',
    description: 'Mostra ao usuário a lista de tarefas desta resposta, ao vivo. Use em tarefas com 3 ou mais passos: crie a lista no começo e envie a lista COMPLETA de novo sempre que um item começar ou terminar. Mantenha só um item "in_progress" por vez.',
    parameters: {
      type: 'object', required: ['todos'], properties: {
        todos: {
          type: 'array', description: 'Lista completa de tarefas, em ordem.',
          items: { type: 'object', required: ['content', 'status'], properties: { content: prop('string', 'Tarefa curta, no imperativo.'), status: prop('string', 'pending, in_progress ou completed.', { enum: ['pending', 'in_progress', 'completed'] }) } }
        }
      }
    }
  },
  {
    name: 'get_law',
    description: `Busca o texto oficial e integral de uma norma federal brasileira no portal do Congresso Nacional (normas.leg.br), já com as alterações quando há versão compilada, e grava em leis/. Use sempre que precisar citar ou transcrever lei; não transcreva de memória. Tipos: ${LAW_TYPES}. Não tem normas regulamentadoras (NR), resoluções nem portarias: para essas, use a internet.`,
    parameters: { type: 'object', required: ['type'], properties: { type: prop('string', 'Tipo da norma (ex.: lei, decreto, lei complementar, constituição).'), number: prop('string', 'Número (ex.: 9784). Dispensável na Constituição.'), year: prop('string', 'Ano com quatro algarismos (ex.: 1999). Dispensável na Constituição.'), articles: prop('string', 'Artigos que devem voltar por inteiro (ex.: "37", "1-10, 48-54, 49-A"). Sem isso, volta só o começo; o texto completo fica no arquivo.') } }
  },
  {
    name: 'download_url',
    description: 'Baixa um arquivo da internet (http/https) para a pasta de trabalho. Para só ler uma página, prefira read_url.',
    parameters: { type: 'object', required: ['url', 'path'], properties: { url: prop('string', 'Endereço do arquivo.'), path: prop('string', 'Onde salvar (caminho relativo).') } }
  }
];

/** Baixa um endereço público: tenta duas vezes, desiste de quem não responde e explica o motivo da falha. */
async function download(raw, signal) {
  if (isSilent(raw)) throw new Error(silentReason(raw));
  for (let attempt = 1; ; attempt += 1) {
    const idle = new AbortController();
    let timer;
    const wait = ms => { clearTimeout(timer); timer = setTimeout(() => idle.abort(), ms); };
    try {
      let url = await assertPublicUrl(raw);
      let response;
      for (let hop = 0; ; hop += 1) {
        wait(25_000);
        response = await fetch(url, { redirect: 'manual', signal: signal ? AbortSignal.any([signal, idle.signal]) : idle.signal, headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'pt-BR,pt;q=0.9,en;q=0.7' } });
        const location = response.headers.get('location');
        if (response.status < 300 || response.status >= 400 || !location) break;
        if (hop >= 5) throw new Error('Redirecionamentos demais.');
        url = await assertPublicUrl(new URL(location, url).toString());
      }
      if (!response.ok) throw new Error(`${hostOf(raw)} respondeu HTTP ${response.status}.`);
      if (Number(response.headers.get('content-length') || 0) > MAX_DOWNLOAD_BYTES) throw new Error('Arquivo maior que 200 MB.');
      const chunks = [];
      let total = 0;
      for await (const chunk of response.body) {
        wait(30_000);
        total += chunk.length;
        if (total > MAX_DOWNLOAD_BYTES) throw new Error('Arquivo maior que 200 MB.');
        chunks.push(chunk);
      }
      return { url, data: Buffer.concat(chunks) };
    } catch (error) {
      if (signal?.aborted) throw error;
      if (String(error.cause?.code || error.code) === 'ENOTFOUND') throw new Error(`O endereço ${hostOf(raw)} não existe.`);
      if (!idle.signal.aborted && !siteSilent(error)) throw error;
      // Ligação cortada: mais uma tentativa. Sem resposta nenhuma: não adianta.
      if (attempt < 2 && !idle.signal.aborted && !/TIMEOUT/.test(String(error.cause?.code || ''))) { await new Promise(resolve => setTimeout(resolve, 1500)); continue; }
      markSilent(raw);
      throw new Error(silentReason(raw));
    } finally { clearTimeout(timer); }
  }
}

/** Ferramentas que dependem do servidor da Cazia (skills do usuário e subagentes). */
// "Executar código" no Chat: Python ou JavaScript (Node) numa pasta da conversa, isolados e sem internet.
export const CODE_TOOL_DEFINITIONS = [
  {
    name: 'run_python',
    description: 'Executa um programa Python 3 e devolve a saída (print). Use para contas exatas, estatística, tabelas e gráficos. Já tem numpy, pandas, matplotlib e openpyxl; sem internet. Os arquivos ficam na pasta da conversa (anexos do usuário também estão lá). Para gráficos: plt.savefig("nome.png", dpi=150, bbox_inches="tight") e mostre na resposta com ![descrição](nome.png).',
    parameters: { type: 'object', properties: { code: { type: 'string', description: 'Programa Python completo.' }, timeout_seconds: { type: 'integer', description: 'Tempo limite (padrão 60, máx. 300).' } }, required: ['code'] }
  },
  {
    name: 'run_javascript',
    description: 'Executa um programa JavaScript (Node.js, módulos ES: import/export) e devolve a saída (console.log). Sem internet e sem npm install; só os módulos nativos do Node (fs, path, crypto…). Os arquivos ficam na pasta da conversa. Para figuras, grave um .svg ou .html com fs.writeFileSync e mostre o .svg com ![descrição](nome.svg).',
    parameters: { type: 'object', properties: { code: { type: 'string', description: 'Programa JavaScript completo.' }, timeout_seconds: { type: 'integer', description: 'Tempo limite (padrão 60, máx. 300).' } }, required: ['code'] }
  }
];
export const CODE_TOOL_NAMES = new Set(CODE_TOOL_DEFINITIONS.map(t => t.name));

export const CODE_PROMPT = `EXECUTAR CÓDIGO LIGADO: você tem as ferramentas run_python (Python 3 com numpy, pandas, matplotlib e openpyxl) e run_javascript (Node.js), num ambiente isolado e sem internet.
- Prefira Python para contas e análise de dados; JavaScript quando o usuário pedir ou o assunto for JavaScript.
- Use para contas que precisam ser exatas, estatística e análise de planilhas/CSV anexados. Não invente números: calcule.
- Gráficos: se os dados são poucos e você já os sabe ou calculou (ex.: quadrados de 1 a 10, uma tabela pequena), NÃO use Python: escreva o bloco \`\`\`grafico, que é interativo. Use matplotlib só para gráficos de arquivos anexados, muitos dados ou tipos que o bloco não faz; salve com plt.savefig("nome.png", dpi=150, bbox_inches="tight") e mostre com ![descrição](nome.png).
- Página interativa ou artefato pedido pelo usuário: entregue como artefato (bloco \`\`\`artefato), não como arquivo gerado por código.
- Mostre o resultado final na resposta em texto e tabela; o código só se o usuário pedir ou se ajudar a entender.`;

export const EXTRA_TOOL_DEFINITIONS = [
  {
    name: 'load_skill',
    description: 'Carrega as instruções completas de uma skill do usuário (a lista de skills disponíveis está nas instruções). Use quando a tarefa combinar com a descrição de uma skill, antes de começar.',
    parameters: { type: 'object', required: ['name'], properties: { name: prop('string', 'Nome da skill, como aparece na lista.') } }
  },
  {
    name: 'delegate',
    description: 'Delega uma investigação a um SUBAGENTE com contexto próprio e só ferramentas de leitura (listar, ler e procurar arquivos; internet se estiver ligada). Ele devolve só um resumo, economizando o seu contexto. Use para pesquisas longas na pasta ou na internet, ou para investigar várias coisas ao mesmo tempo (chame delegate várias vezes na mesma rodada: elas rodam em paralelo). Não use para alterar arquivos.',
    parameters: { type: 'object', required: ['task'], properties: { task: prop('string', 'O que investigar, com todo o contexto necessário (o subagente não vê esta conversa).'), focus: prop('string', 'Pasta ou arquivos para olhar primeiro (opcional).') } }
  }
];

/**
 * Formato de ferramentas da API OpenAI (chat/completions).
 * files: ferramentas da pasta de trabalho (modo Agente); web: pesquisa e leitura de páginas.
 */
export const openAITools = ({ files = true, web = false, code = false, readOnly = false, extras = [], commands = true } = {}) => [...(files ? TOOL_DEFINITIONS : []), ...(web ? WEB_TOOL_DEFINITIONS : []), ...(code ? CODE_TOOL_DEFINITIONS : []), ...EXTRA_TOOL_DEFINITIONS.filter(t => extras.includes(t.name))]
  .filter(t => !readOnly || READ_ONLY_TOOLS.has(t.name))
  .filter(t => commands || t.name !== 'run_command')
  .map(t => ({ type: 'function', function: { name: t.name, description: t.description, parameters: t.parameters } }));

/** Normaliza a lista de tarefas enviada pelo modelo. */
export function cleanTodos(list) {
  const statuses = ['pending', 'in_progress', 'completed'];
  return (Array.isArray(list) ? list : [])
    .map(t => ({ content: String(t?.content ?? t?.title ?? '').trim().slice(0, 200), status: statuses.includes(t?.status) ? t.status : 'pending' }))
    .filter(t => t.content)
    .slice(0, 30);
}

const size = n => (n < 1024 ? `${n} B` : n < 1048576 ? `${(n / 1024).toFixed(1)} KB` : `${(n / 1048576).toFixed(1)} MB`);

/**
 * Executa uma ferramenta. ctx = { root, network, allowCommands, signal, onOutput }.
 * Devolve { output (texto para o modelo), summary (texto curto para a tela), changed (arquivos alterados) }.
 */
// Acha um arquivo da pasta de referência pelo caminho, pelo nome ou sem o nome da própria pasta.
function refLookup(refRootDir, wanted) {
  const files = listRefFiles(refRootDir);
  const clean = String(wanted || '').replace(/^@/, '').replace(/^"|"$/g, '').replace(/^\.?\//, '').toLowerCase();
  const exact = files.find(f => f.path.toLowerCase() === clean);
  if (exact) return exact.path;
  const tail = files.find(f => clean.endsWith(`/${f.path.toLowerCase()}`));
  if (tail) return tail.path;
  const base = clean.split('/').pop();
  return files.find(f => f.path.split('/').pop().toLowerCase() === base)?.path || null;
}

/**
 * Grava o programa numa pasta interna da conversa e roda no sandbox, sem rede.
 * Devolve o resultado e a lista de arquivos novos na pasta (gráficos, planilhas…).
 */
export async function runCodeFile(root, lang, source, { timeout = 60, scratch = root, signal, onOutput } = {}) {
  if (!sandboxAvailable()) throw new Error('Executar código precisa do sandbox de segurança (macOS, ou bubblewrap no Linux).');
  const code = String(source || '');
  if (!code.trim()) throw new Error('Código vazio.');
  if (code.length > 100_000) throw new Error('Código longo demais.');
  if (lang === 'python' && !analysisPython()) throw new Error('Falta o Python da Cazia: rode npm run setup:python no servidor.');
  const dir = path.join(scratch, '.cazia-code');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `run-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}.${lang === 'python' ? 'py' : 'mjs'}`);
  fs.writeFileSync(file, code);
  const before = new Map(listFilesFlat(root).map(f => [f, mtimeOf(root, f)]));
  const cmd = lang === 'python' ? `python3 ${JSON.stringify(file)}` : `${JSON.stringify(process.execPath)} ${JSON.stringify(file)}`;
  try {
    const r = await runSandboxed(root, cmd, { timeout: Math.min(Number(timeout) || 60, 300), network: false, scratch, signal, onOutput });
    // Novos ou regravados (um gráfico refeito com o mesmo nome também aparece).
    const created = listFilesFlat(root).filter(f => !before.has(f) || before.get(f) !== mtimeOf(root, f));
    return { r, created, code };
  } finally { fs.rmSync(file, { force: true }); }
}
const mtimeOf = (root, rel) => { try { return fs.statSync(path.join(root, rel)).mtimeMs; } catch { return 0; } };

export async function runTool(name, args = {}, ctx) {
  const { root } = ctx;
  const rel = p => relativePath(root, resolvePath(root, p));
  switch (name) {
    case 'web_search': {
      if (ctx.network === false) throw new Error('O acesso à internet está desativado.');
      const { results, output } = await webSearch(args.query, { signal: ctx.signal });
      return { output, summary: `Pesquisou “${String(args.query).slice(0, 80)}” (${results.length} resultados)` };
    }
    case 'read_url': {
      if (ctx.network === false) throw new Error('O acesso à internet está desativado.');
      const res = await readUrl(args.url, { signal: ctx.signal, start: args.start });
      let where = res.url;
      try { const u = new URL(res.url); where = `${u.hostname}${u.pathname.length > 1 ? u.pathname : ''}`; } catch { /* mantém */ }
      return { output: res.output, summary: `Leu ${where.slice(0, 90)} (${res.chars.toLocaleString('pt-BR')} caracteres)` };
    }
    case 'load_skill':
    case 'delegate': {
      const action = ctx.actions?.[name];
      if (!action) throw new Error(name === 'delegate' ? 'Subagentes indisponíveis aqui.' : 'Nenhuma skill disponível.');
      return action(args, ctx);
    }
    case 'update_todos': {
      const todos = cleanTodos(args.todos);
      if (!todos.length) throw new Error('Envie pelo menos uma tarefa em todos.');
      const done = todos.filter(t => t.status === 'completed').length;
      return { output: `Lista atualizada (${done}/${todos.length} concluídas).`, summary: `Tarefas: ${done}/${todos.length}`, todos };
    }
    case 'list_files': {
      const { files, skipped, truncated } = listTree(root, args.path || '.', { depth: Math.min(Number(args.depth) || 4, 10), limit: 800 });
      if (!files.length) return { output: '(pasta vazia)', summary: `Listou ${args.path || 'a pasta'} (vazia)` };
      const lines = files.map(f => (f.type === 'dir' ? `${f.path}/` : f.type === 'link' ? `${f.path} (link)` : `${f.path}  (${size(f.size)})`));
      if (skipped.length) lines.push(`(conteúdo não listado: ${skipped.join(', ')})`);
      if (truncated) lines.push('(lista truncada)');
      return { output: lines.join('\n'), summary: `Listou ${args.path && args.path !== '.' ? args.path : 'a pasta de trabalho'} (${files.filter(f => f.type === 'file').length} arquivos)` };
    }
    case 'read_file': {
      const file = resolvePath(root, args.path);
      // Arquivos da pasta de referência (citados com @) não estão na pasta de trabalho: lê de lá.
      if (!fs.existsSync(file) && ctx.refRoot) {
        const hit = refLookup(ctx.refRoot, args.path);
        if (hit) return { output: await readRefFile(ctx.refRoot, hit), summary: `Leu ${hit} (pasta de referência)` };
      }
      if (!fs.existsSync(file)) throw new Error(`Arquivo não encontrado: ${args.path}`);
      if (fs.statSync(file).isDirectory()) throw new Error(`${args.path} é uma pasta; use list_files.`);
      const buffer = fs.readFileSync(file);
      if (DOC_EXT.test(file)) {
        const { text, note, ocr } = await extractDocumentText(buffer, path.basename(file), '', { maxChars: MAX_READ_CHARS });
        return { output: text ? `${ocr ? '[texto obtido por OCR]\n' : ''}${text}` : `(sem texto: ${note || 'formato sem texto'})`, summary: `Leu ${rel(args.path)}${ocr ? ' (OCR)' : ''}` };
      }
      if (buffer.includes(0)) return { output: `(arquivo binário, ${size(buffer.length)}; não é texto)`, summary: `Leu ${rel(args.path)} (binário)` };
      const lines = decodeText(buffer).split('\n');
      const start = Math.max(1, Number(args.start_line) || 1);
      const end = Math.min(lines.length, Number(args.end_line) || lines.length);
      let out = lines.slice(start - 1, end).map((l, i) => `${String(start + i).padStart(5)}│${l}`).join('\n');
      if (out.length > MAX_READ_CHARS) out = `${out.slice(0, MAX_READ_CHARS)}\n[… truncado; leia por partes com start_line/end_line]`;
      return { output: `${rel(args.path)} — linhas ${start}-${end} de ${lines.length}\n${out}`, summary: `Leu ${rel(args.path)}` };
    }
    case 'write_file': {
      const file = resolvePath(root, args.path);
      const content = String(args.content ?? '');
      if (Buffer.byteLength(content) > MAX_WRITE_BYTES) throw new Error('Conteúdo maior que 5 MB.');
      const existed = fs.existsSync(file);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, content);
      if (/\.(sh|command|py)$/.test(file) && content.startsWith('#!')) fs.chmodSync(file, 0o755);
      const lines = content.split('\n').length;
      return { output: `${existed ? 'Arquivo substituído' : 'Arquivo criado'}: ${rel(args.path)} (${lines} linhas, ${size(Buffer.byteLength(content))})`, summary: `${existed ? 'Atualizou' : 'Criou'} ${rel(args.path)} (${lines} linhas)`, changed: [rel(args.path)] };
    }
    case 'edit_file': {
      const file = resolvePath(root, args.path);
      if (!fs.existsSync(file)) throw new Error(`Arquivo não encontrado: ${args.path}`);
      const text = fs.readFileSync(file, 'utf8');
      const oldText = String(args.old_text ?? '');
      if (!oldText) throw new Error('old_text vazio.');
      const count = text.split(oldText).length - 1;
      if (!count) throw new Error('old_text não foi encontrado exatamente no arquivo. Leia o arquivo e copie o trecho exato.');
      if (count > 1 && !args.replace_all) throw new Error(`old_text aparece ${count} vezes; inclua mais contexto ou use replace_all.`);
      const next = args.replace_all ? text.split(oldText).join(String(args.new_text ?? '')) : text.replace(oldText, () => String(args.new_text ?? ''));
      fs.writeFileSync(file, next);
      return { output: `Editado: ${rel(args.path)} (${args.replace_all ? count : 1} troca(s))`, summary: `Editou ${rel(args.path)}`, changed: [rel(args.path)] };
    }
    case 'delete_path': {
      const target = resolvePath(root, args.path);
      if (target === root) throw new Error('Não é possível apagar a pasta de trabalho inteira.');
      if (!fs.existsSync(target) && !fs.lstatSync(target, { throwIfNoEntry: false })) throw new Error(`Não encontrado: ${args.path}`);
      fs.rmSync(target, { recursive: true, force: true });
      return { output: `Apagado: ${rel(args.path)}`, summary: `Apagou ${rel(args.path)}`, changed: [rel(args.path)] };
    }
    case 'move_path': {
      const from = resolvePath(root, args.from);
      const to = resolvePath(root, args.to);
      if (!fs.existsSync(from)) throw new Error(`Não encontrado: ${args.from}`);
      fs.mkdirSync(path.dirname(to), { recursive: true });
      fs.renameSync(from, to);
      return { output: `Movido: ${rel(args.from)} → ${rel(args.to)}`, summary: `Moveu ${rel(args.from)} → ${rel(args.to)}`, changed: [rel(args.from), rel(args.to)] };
    }
    case 'make_dir': {
      fs.mkdirSync(resolvePath(root, args.path), { recursive: true });
      return { output: `Pasta criada: ${rel(args.path)}`, summary: `Criou a pasta ${rel(args.path)}`, changed: [rel(args.path)] };
    }
    case 'search_files': {
      const { files } = listTree(root, args.path || '.', { depth: 12, limit: 5000 });
      let matcher;
      try { matcher = args.regex ? new RegExp(String(args.query), 'i') : null; } catch { throw new Error('Expressão regular inválida.'); }
      const needle = String(args.query || '').toLowerCase();
      const hits = [];
      for (const f of files) {
        if (f.type !== 'file' || f.size > 2_000_000 || DOC_EXT.test(f.path)) continue;
        const buffer = fs.readFileSync(path.join(root, f.path));
        if (buffer.includes(0)) continue;
        decodeText(buffer).split('\n').forEach((line, i) => {
          if (hits.length < 200 && (matcher ? matcher.test(line) : line.toLowerCase().includes(needle))) hits.push(`${f.path}:${i + 1}: ${line.trim().slice(0, 200)}`);
        });
        if (hits.length >= 200) break;
      }
      return { output: hits.length ? hits.join('\n') : 'Nada encontrado.', summary: `Procurou “${String(args.query).slice(0, 40)}” (${hits.length} resultado(s))` };
    }
    case 'run_command': {
      if (!ctx.allowCommands) throw new Error('A execução de comandos está desativada nas configurações da Cazia.');
      if (!sandboxAvailable()) throw new Error('A execução de comandos precisa do sandbox de segurança (macOS, ou bubblewrap no Linux).');
      const command = String(args.command || '').trim();
      if (!command) throw new Error('Comando vazio.');
      const r = await runSandboxed(root, command, { timeout: args.timeout_seconds, network: ctx.network, scratch: ctx.scratch || root, signal: ctx.signal, onOutput: ctx.onOutput });
      const parts = [`$ ${command}`, `código de saída: ${r.code}${r.timedOut ? ' (tempo esgotado)' : ''} · ${(r.ms / 1000).toFixed(1)} s`];
      const tail = (text, max) => (text.length > max ? `[… início omitido (${text.length - max} caracteres) …]\n${text.slice(-max)}` : text);
      if (r.stdout.trim()) parts.push(`--- saída ---\n${tail(r.stdout.trimEnd(), 12_000)}`);
      if (r.stderr.trim()) parts.push(`--- erros ---\n${tail(r.stderr.trimEnd(), 6_000)}`);
      if (/operation not permitted/i.test(r.stderr)) parts.push('(Observação: o sandbox bloqueia acesso fora da pasta de trabalho e a serviços locais.)');
      return { output: parts.join('\n'), summary: `Executou: ${command.length > 80 ? `${command.slice(0, 77)}…` : command}`, exitCode: r.code, command, stdout: r.stdout.slice(-4000), stderr: r.stderr.slice(-4000), changed: ['*'] };
    }
    case 'run_python':
    case 'run_javascript': {
      const lang = name === 'run_python' ? 'python' : 'javascript';
      const { r, created, code } = await runCodeFile(root, lang, args.code, { timeout: args.timeout_seconds, scratch: ctx.scratch || root, signal: ctx.signal, onOutput: ctx.onOutput });
      const tail = (text, max) => (text.length > max ? `[… início omitido …]\n${text.slice(-max)}` : text);
      const parts = [`código de saída: ${r.code}${r.timedOut ? ' (tempo esgotado)' : ''} · ${(r.ms / 1000).toFixed(1)} s`];
      if (r.stdout.trim()) parts.push(`--- saída ---\n${tail(r.stdout.trimEnd(), 12_000)}`);
      if (r.stderr.trim()) parts.push(`--- erros ---\n${tail(r.stderr.trimEnd(), 6_000)}`);
      if (created.length) parts.push(`--- arquivos criados ---\n${created.join('\n')}`);
      return { output: parts.join('\n'), summary: `Executou ${lang === 'python' ? 'Python' : 'JavaScript'} (${code.split('\n').length} linhas)`, exitCode: r.code, command: code.slice(0, 4000), stdout: r.stdout.slice(-4000), stderr: r.stderr.slice(-4000), changed: created };
    }
    case 'create_document': {
      const file = resolvePath(root, args.path);
      const format = path.extname(file).slice(1).toLowerCase();
      if (!['docx', 'odt', 'pdf', 'xlsx', 'ods', 'pptx', 'odp', 'md', 'html'].includes(format)) throw new Error('Use a extensão .docx, .odt, .pdf, .xlsx, .ods, .pptx ou .odp.');
      const sources = (Array.isArray(args.from_files) ? args.from_files : args.from_files ? [args.from_files] : []).map(String);
      const chapters = sources.map(source => {
        const full = resolvePath(root, source);
        if (!fs.existsSync(full) || !fs.statSync(full).isFile()) throw new Error(`Capítulo não encontrado: ${source}. Confira os nomes com list_files.`);
        if (!/\.(md|markdown|txt)$/i.test(full)) throw new Error(`${source}: em from_files use arquivos de texto .md.`);
        return fs.readFileSync(full, 'utf8').replace(/^\uFEFF/, '');
      });
      const markdown = [String(args.markdown || ''), ...chapters].filter(x => x.trim()).join('\n\n');
      if (!markdown.trim()) throw new Error('Documento vazio: envie markdown ou from_files.');
      fs.mkdirSync(path.dirname(file), { recursive: true });
      let note = '';
      if (format === 'md') fs.writeFileSync(file, markdown);
      else if (format === 'docx') {
        const folders = [...new Set(['.', ...sources.map(source => path.dirname(source))])];
        const { buffer, report } = await buildDocx(markdown, {
          header: String(args.header || ''),
          title: String(args.title || '').replace(/^#+\s*/, '').trim(),
          drawFigures: specs => drawFigures(specs, { signal: ctx.signal }),
          readImage: href => {
            if (/^[a-z]+:/i.test(href)) throw new Error('baixe a imagem para a pasta antes');
            const found = folders.map(folder => resolvePath(root, path.join(folder, href))).find(full => fs.existsSync(full));
            if (!found) throw new Error('o arquivo não existe na pasta');
            return fs.readFileSync(found);
          }
        });
        fs.writeFileSync(file, buffer);
        note = `\n${reportText(report)}`;
      } else {
        const { OfficeParser } = await import('officeparser');
        const ast = await OfficeParser.parseOffice(Buffer.from(flattenDocument(markdown), 'utf8'), { fileType: 'md' });
        const { value } = await ast.to(format, format === 'pdf' ? { pdfConfig: { engine: 'native' } } : undefined);
        fs.writeFileSync(file, Buffer.from(value));
      }
      return { output: `Documento criado: ${rel(args.path)} (${size(fs.statSync(file).size)})${note}`, summary: `Criou o documento ${rel(args.path)}`, changed: [rel(args.path)] };
    }
    case 'get_law': {
      if (!ctx.network) throw new Error('O acesso à internet do agente está desativado nas configurações.');
      const law = await getLaw(args, { signal: ctx.signal });
      const target = rel(`leis/${law.file}`);
      const file = resolvePath(root, target);
      fs.mkdirSync(path.dirname(file), { recursive: true });
      const about = `${law.name}\n${law.compiled ? 'Texto compilado (com as alterações)' : 'Publicação original: o portal não tem a versão compilada desta norma. Confira se houve alteração posterior'}.\nFonte oficial: ${law.source} (Congresso Nacional), consultada em ${new Date().toLocaleDateString('pt-BR')}.`;
      fs.writeFileSync(file, `${about}\n\n${law.text}\n`);
      const { found, missing } = args.articles ? pickArticles(law.articles, args.articles) : { found: [], missing: [] };
      let body = args.articles ? found.map(a => a.text).join('\n\n') : `A norma tem ${law.articles.length} artigos. Leia o arquivo com read_file ou peça os artigos com articles (ex.: "1-10, 48").\n\n${law.head.slice(0, 1500)}`;
      if (body.length > MAX_LAW_CHARS) body = `${body.slice(0, MAX_LAW_CHARS)}\n[… cortado; peça menos artigos por vez ou leia o arquivo]`;
      return {
        output: `${about}\nTexto integral gravado em ${target}.${missing.length ? `\nArtigos não encontrados: ${missing.join(', ')}.` : ''}\n\n${body}`,
        summary: `Buscou ${law.name}${args.articles ? ` (${found.length} artigo(s))` : ''}`, changed: [target]
      };
    }
    case 'download_url': {
      if (!ctx.network) throw new Error('O acesso à internet do agente está desativado nas configurações.');
      const file = resolvePath(root, args.path);
      const { url, data } = await download(args.url, ctx.signal);
      const total = data.length;
      fs.mkdirSync(path.dirname(file), { recursive: true });
      fs.writeFileSync(file, data);
      return { output: `Baixado: ${url} → ${rel(args.path)} (${size(total)})`, summary: `Baixou ${rel(args.path)} (${size(total)})`, changed: [rel(args.path)] };
    }
    default:
      throw new Error(`Ferramenta desconhecida: ${name}`);
  }
}

const LONG_DOCUMENTS = `- Documento longo (apostila, manual, relatório grande): 1) liste os capítulos com update_todos; 2) levante só as fontes necessárias, uma vez, e siga para a escrita; 3) grave cada capítulo completo num arquivo (capitulos/01.md, 02.md…) assim que ficar pronto, com os quadros, tabelas e esquemas descritos em create_document; 4) monte o .docx com create_document e from_files; 5) releia o pedido e confira o que ele exige e o que ele proíbe (ex.: texto integral da lei, sem exercícios, sem sumário), corrija nos arquivos .md isso e o que a conferência apontar, e monte de novo. Não escreva um montador de Word próprio e não resuma o que foi pedido por inteiro. Se um arquivo de capítulo já existe na pasta, continue a partir dele, corrigindo o que não cumprir o pedido.
- Se um site não responder, não insista no mesmo endereço: procure o mesmo conteúdo em outra fonte oficial e siga. Para o texto de leis e decretos federais, use get_law e copie os dispositivos do arquivo gravado, palavra por palavra. Diga ao final o que não pôde ser conferido.`;

export const AGENT_PROMPT = `MODO AGENTE ATIVO. Você trabalha numa pasta de trabalho exclusiva desta conversa e tem ferramentas para listar, ler, criar, editar, mover e apagar arquivos, procurar texto, executar comandos no terminal (sandbox), criar documentos Word/Excel/PowerPoint/PDF/LibreOffice e baixar arquivos da internet.${LINUX ? '' : ' No terminal, links simbólicos e hard links são bloqueados: use "npm install --no-bin-links" e "python3 -m venv --copies".'}
Como trabalhar:
- Use as ferramentas para realmente fazer a tarefa; não apenas descreva o que faria. Antes de alterar um arquivo existente, leia-o.
- Arquivos que o usuário anexar já estão na pasta de trabalho (veja com list_files).
- Para programas: crie todos os arquivos com write_file, ${LINUX ? '' : 'instale dependências e '}rode/teste com run_command, corrija erros e só termine quando funcionar. Prefira caminhos relativos.
${LINUX ? '- O terminal não tem internet: não instale pacotes nem baixe bibliotecas; use as que já existem (veja run_command).' : '- Para Python com pacotes externos: python3 -m venv .venv && .venv/bin/pip install -q … e rode com .venv/bin/python. Use opções silenciosas (pip -q, npm --silent / --no-fund --no-audit) para não gastar contexto com saídas longas.'}
${LONG_DOCUMENTS}
- Apresentações, infográficos, mapas mentais e documentos para ler na tela: entregue num bloco \`\`\`artefato (abre editável ao lado da conversa e baixa em PowerPoint, Word ou PDF). Arquivos na pasta (create_document, ou bibliotecas Python/Node para formatação avançada) só quando o usuário pedir o arquivo ou a tarefa precisar dele; uma apresentação .pptx criada na pasta também abre como apresentação editável.
- Comandos não podem ser interativos (use flags como -y) e cada execução tem tempo limite.
- Em tarefas com 3 ou mais passos, use update_todos: crie a lista no início e atualize (lista completa) a cada passo, para o usuário acompanhar.
- Ao terminar, responda em português com um resumo curto do que foi feito, os arquivos criados/alterados e como usar. O usuário pode baixar os arquivos pelo painel "Arquivos" (ou tudo em .zip).`;

export const PLAN_PROMPT = `MODO PLANO ATIVO (somente leitura). Antes de mexer em qualquer coisa, você investiga e propõe um plano para o usuário aprovar.
- Você só tem ferramentas de LEITURA (listar, ler e procurar arquivos; pesquisar na internet se estiver ligada). Não crie, edite, apague nem execute nada.
- Leia o que for preciso para entender a tarefa e a pasta de trabalho.
- Responda em português com um plano em Markdown, nesta ordem:
  1. **Objetivo** — o que será entregue, em uma ou duas frases.
  2. **Passos** — lista numerada e concreta (arquivos a criar ou alterar, comandos a rodar).
  3. **Riscos e dúvidas** — o que pode dar errado e o que precisa ser decidido pelo usuário.
  4. **Como vou testar** — como confirmar que funcionou.
- Termine dizendo que, se o usuário aprovar, basta clicar em "Executar plano".`;

export const APPROVAL_NOTE = 'Algumas ações (executar comandos, apagar e baixar arquivos) podem pedir a aprovação do usuário antes de rodar. Se uma ação for negada, não insista: siga por outro caminho ou pergunte.';

// Lista simples dos arquivos da pasta (sem pastas ocultas), para saber o que um programa criou.
function listFilesFlat(root, rel = '', out = []) {
  let entries = [];
  try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return out; }
  for (const e of entries) {
    if (e.name.startsWith('.') || e.name === 'node_modules') continue;
    const r = rel ? `${rel}/${e.name}` : e.name;
    if (e.isDirectory()) { if (out.length < 2000) listFilesFlat(root, r, out); } else out.push(r);
  }
  return out;
}

export const WORK_PROMPT = `MODO TRABALHO ATIVO (estilo Cowork). Você é um assistente de escritório que trabalha com os arquivos do usuário na pasta de trabalho: documentos, planilhas, apresentações, PDFs e imagens. NÃO há terminal nem programação neste modo.
Como trabalhar:
- Fale em linguagem simples, sem jargão técnico. Não mostre código, a não ser que o usuário peça.
- Comece lendo os arquivos relevantes (read_file lê PDF, inclusive digitalizado, Word, Excel, PowerPoint e imagens). Anexos do usuário já estão na pasta.
- Apresentações, infográficos, mapas mentais e relatórios para ler na tela: entregue como artefato (bloco \`\`\`artefato do tipo certo), que abre ao lado da conversa, o usuário edita ali e baixa em PowerPoint, Word ou PDF.
- Quando o usuário pedir o arquivo na pasta, use create_document: relatórios e ofícios em .docx (ou .pdf), tabelas e cálculos em .xlsx (cada tabela vira uma planilha), apresentações em .pptx (cada título "## " vira um slide; a Cazia também abre o .pptx como apresentação editável). Use nomes de arquivo claros em português.
${LONG_DOCUMENTS}
- Para organizar a pasta: crie subpastas, mova e renomeie arquivos com make_dir e move_path. Antes de reorganizar muita coisa, mostre o plano.
- Confira números e fontes; quando calcular algo, mostre o resultado na resposta também.
- Em tarefas com vários passos, use update_todos para mostrar o progresso.
- Ao terminar, diga em poucas linhas o que foi feito e quais arquivos foram criados ou alterados (o usuário baixa pelo painel Arquivos).`;
