import { openFile } from './openFile.js';
import React from 'react';
import ReactMarkdown, { defaultUrlTransform } from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import rehypeHighlight from 'rehype-highlight';
import { Check, Copy, Download, Play, Square, FileText } from 'lucide-react';
import { api } from './api.js';
import { canRunCode, onCanRunCode, RUN_LANGS } from './codeRun.js';
import 'katex/contrib/mhchem';
import { extractCodeBlocks } from './codefiles.js';
import { normalizeMath, isMathOnlyLatex, KATEX_OPTIONS } from './mathText.js';
import { ChartBlock, MermaidBlock, SvgBlock, MathBlock, ImageView } from './RichBlocks.jsx';
import { fileUrl } from './api.js';
import { ArtifactContext } from './ArtifactContext.js';
import { parseArtifactSource, ARTIFACT_TYPES } from './artifacts.js';
import { TYPE_ICONS } from './artifactIcons.js';
import { LoaderCircle, PanelRightOpen } from 'lucide-react';

const CHART_LANGS = new Set(['grafico', 'gráfico', 'graficos', 'gráficos', 'chart', 'chartjs', 'graph', 'plot', 'funcao', 'função', 'grafico-json']);

// Imagens embutidas (data:image/…) são permitidas; o resto segue a proteção padrão de links.
const urlTransform = (url, key) => (key === 'src' && /^data:image\/(png|jpe?g|gif|webp|svg\+xml);base64,/i.test(url) ? url : defaultUrlTransform(url));

const safeDecode = value => { try { return decodeURIComponent(value); } catch { return value; } };

/** O bloco de código terminou de chegar (tem a cerca de fechamento)? */
function isClosed(node, source) {
  const start = node?.position?.start?.offset;
  const end = node?.position?.end?.offset;
  if (start === undefined || end === undefined) return true;
  return /(^|\n)[ \t]*(`{3,}|~{3,})[ \t]*$/.test(source.slice(start, end)) && source.slice(start, end).split('\n').length > 1;
}

// Texto puro de um nó HAST (o realce de sintaxe transforma o código em vários <span>).
function textOf(node) {
  if (!node) return '';
  if (node.type === 'text') return node.value || '';
  return (node.children || []).map(textOf).join('');
}

/** Baixa um arquivo da pasta de trabalho da conversa (com a sessão, sem abrir outra aba). */
export async function downloadWorkspaceFile(chatId, rel) {
  const response = await fetch(fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(rel)}&download=1`));
  if (!response.ok) throw new Error(`Erro HTTP ${response.status}`);
  const blob = await response.blob();
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = rel.split('/').pop();
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function downloadText(filename, text) {
  const blob = new Blob([text.endsWith('\n') ? text : `${text}\n`], { type: 'text/plain;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename.split('/').pop();
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

/** Cartão que aparece na mensagem no lugar do bloco ```artefato e abre o painel lateral. */
export function ArtifactCard({ source, closed }) {
  const ctx = React.useContext(ArtifactContext);
  const item = React.useMemo(() => parseArtifactSource(source, { closed }), [source, closed]);
  const known = ctx?.byId?.[item.id];
  const Icon = TYPE_ICONS[item.type] || PanelRightOpen;
  const lines = item.content ? item.content.split('\n').length : 0;
  return (
    <button type="button" className={`artifact-card ${ctx?.activeId === item.id ? 'active' : ''}`} disabled={!closed || !ctx}
      onClick={() => ctx?.open(item.id)} title={closed ? 'Abrir no painel' : 'Escrevendo…'}>
      <span className="artifact-badge"><Icon size={17} /></span>
      <span className="artifact-card-text">
        <strong>{item.title}</strong>
        <small>{ARTIFACT_TYPES[item.type]?.label}{closed ? (known?.versions.length > 1 ? ` · ${known.versions.length} versões` : '') : ` · escrevendo… ${lines} linhas`}</small>
      </span>
      {closed ? <PanelRightOpen size={16} className="artifact-card-open" /> : <LoaderCircle size={16} className="spin" />}
    </button>
  );
}

const IMAGE_FILE = /\.(png|jpe?g|gif|webp|svg)$/i;

/** Resultado do botão Executar: saída, erros, gráficos e arquivos criados. */
function RunOutput({ result, chatId }) {
  if (result.error) return <div className="run-output error"><div className="run-head">Não foi possível executar</div><pre>{result.error}</pre></div>;
  const ok = result.exitCode === 0 && !result.timedOut;
  const images = result.files.filter(f => IMAGE_FILE.test(f));
  const others = result.files.filter(f => !IMAGE_FILE.test(f));
  return (
    <div className={`run-output ${ok ? '' : 'error'}`}>
      <div className="run-head">
        <span>{ok ? 'Resultado' : result.timedOut ? 'Tempo esgotado (60 s)' : `Terminou com erro (código ${result.exitCode})`}</span>
        <small>{(result.ms / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} s · isolado, sem internet</small>
      </div>
      {result.stdout.trim() && <pre>{result.stdout.trimEnd()}</pre>}
      {result.stderr.trim() && <pre className="run-stderr">{result.stderr.trimEnd()}</pre>}
      {!result.stdout.trim() && !result.stderr.trim() && !result.files.length && <p className="run-empty">Sem saída. Use print() (Python) ou console.log() (JavaScript) para ver resultados.</p>}
      {images.length > 0 && <div className="run-images">{images.map(f => <ImageView key={`${f}-${result.ms}`} src={f} alt={f} chatId={chatId} />)}</div>}
      {others.length > 0 && (
        <div className="run-files">
          {others.map(f => <button key={f} type="button" onClick={() => openFile({ chatId, src: 'out', path: f })}><FileText size={13} /> {f}</button>)}
        </div>
      )}
    </div>
  );
}

function CodeBlock({ className = '', node, block, chatId, children, ...props }) {
  const [copied, setCopied] = React.useState(false);
  const language = /language-([\w+#-]+)/.exec(className)?.[1] || block?.lang || 'código';
  const code = (node ? textOf(node) : String(children)).replace(/\n$/, '');
  const runLang = RUN_LANGS[String(language).toLowerCase()];
  const [canRun, setCanRun] = React.useState(canRunCode);
  React.useEffect(() => { setCanRun(canRunCode()); return onCanRunCode(setCanRun); }, []);
  const [running, setRunning] = React.useState(null);
  const [result, setResult] = React.useState(null);

  async function run() {
    if (running) { running.abort(); return; }
    const controller = new AbortController();
    setRunning(controller);
    try {
      setResult(await api(`/chats/${chatId}/run`, { method: 'POST', json: { language: runLang, code }, signal: controller.signal }));
    } catch (error) {
      if (!controller.signal.aborted) setResult({ error: error.message });
    } finally { setRunning(null); }
  }

  async function copyCode() {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1500);
    } catch {
      setCopied(false);
    }
  }

  return (
    <div className="code-frame">
      <div className="code-toolbar">
        <span className="code-label">{language}{block && !block.guessed && <em title={block.filename}> · {block.filename}</em>}</span>
        <span className="code-buttons">
          {runLang && chatId && canRun && (
            <button type="button" onClick={run} className={`code-copy code-run ${running ? 'on' : ''}`} title={running ? 'Parar' : `Executar este ${runLang === 'python' ? 'Python' : 'JavaScript'} no servidor (isolado, sem internet)`}>
              {running ? <><Square size={12} /> Parar</> : <><Play size={13} /> {result ? 'Executar de novo' : 'Executar'}</>}
            </button>
          )}
          {block && (
            <button type="button" onClick={() => downloadText(block.filename, code)} className="code-copy" title={`Baixar ${block.filename}`}>
              <Download size={14} /> Baixar
            </button>
          )}
          <button type="button" onClick={copyCode} className="code-copy" aria-label="Copiar código">
            {copied ? <Check size={14} /> : <Copy size={14} />}
            {copied ? 'Copiado' : 'Copiar'}
          </button>
        </span>
      </div>
      <pre><code className={className} {...props}>{children}</code></pre>
      {running && <div className="run-output running"><div className="run-head"><span>Executando…</span></div></div>}
      {result && !running && <RunOutput result={result} chatId={chatId} />}
    </div>
  );
}

export default function MarkdownMessage({ content, chatId = null, streaming = false }) {
  const text = React.useMemo(() => normalizeMath(content || ''), [content]);
  const blocks = React.useMemo(() => extractCodeBlocks(text), [text]);
  const findBlock = node => {
    const offset = node?.position?.start?.offset;
    if (offset === undefined) return null;
    return blocks.find(b => offset >= b.start && offset <= b.end) || null;
  };

  return (
    <div className="markdown-body">
      <ReactMarkdown
        remarkPlugins={[remarkGfm, remarkMath]}
        rehypePlugins={[[rehypeKatex, KATEX_OPTIONS], rehypeHighlight]}
        urlTransform={urlTransform}
        components={{
          code({ className, children, node, ...props }) {
            const isBlock = Boolean(className) || String(textOf(node) || children).includes('\n');
            const lang = (/language-(\S+)/.exec(className || '')?.[1] || '').toLowerCase();
            if (isBlock && lang) {
              const source = textOf(node).replace(/\n$/, '');
              const closed = !streaming || isClosed(node, text);
              if (lang === 'artefato' || lang === 'artifact') return <ArtifactCard source={source} closed={closed} />;
              if (CHART_LANGS.has(lang)) return <ChartBlock code={source} closed={closed} />;
              if (lang === 'mermaid') return <MermaidBlock code={source} closed={closed} />;
              if (lang === 'svg' || (['xml', 'html'].includes(lang) && /^\s*<svg[\s>]/i.test(source) && /<\/svg>\s*$/i.test(source))) return <SvgBlock code={source} closed={closed} />;
              if (['math', 'katex'].includes(lang) || (['latex', 'tex'].includes(lang) && isMathOnlyLatex(source))) return <MathBlock code={source} />;
            }
            return isBlock
              ? <CodeBlock className={className} node={node} block={findBlock(node)} chatId={streaming ? null : chatId} {...props}>{children}</CodeBlock>
              : <code className="inline-code" {...props}>{children}</code>;
          },
          a({ href, children, node, ...props }) {
            // No modo Agente, links relativos apontam para arquivos da pasta de trabalho.
            const relative = chatId && href && !/^([a-z][a-z0-9+.-]*:|\/\/|#|\/)/i.test(href);
            const target = relative ? fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(safeDecode(href.replace(/^\.\//, '')))}&download=1`) : href;
            // Clique baixa o arquivo; Ctrl/⌘ + clique abre no visualizador da Cazia (e, se o download falhar, também abre nele).
            const open = relative ? e => {
              e.preventDefault();
              const rel = safeDecode(href.replace(/^\.\//, ''));
              if (e.metaKey || e.ctrlKey) { openFile({ chatId, src: 'out', path: rel }); return; }
              downloadWorkspaceFile(chatId, rel).catch(() => openFile({ chatId, src: 'out', path: rel }));
            } : undefined;
            return <a href={target} target="_blank" rel="noreferrer noopener" onClick={open} {...props}>{children}</a>;
          },
          img({ src, alt, title }) {
            return <ImageView src={src} alt={alt} title={title} chatId={chatId} />;
          },
          table({ children, node, ...props }) {
            return <div className="table-wrap"><table {...props}>{children}</table></div>;
          },
          pre({ children }) {
            return <>{children}</>;
          }
        }}
      >
        {text}
      </ReactMarkdown>
    </div>
  );
}
