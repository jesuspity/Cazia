// Interface do modo Agente: lista de ações de cada resposta e painel da pasta de trabalho.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle, Check, ChevronDown, ChevronRight, Download, Eye, File, FileArchive, FilePlus, FileText, Folder,
  FolderOpen, FolderPlus, Globe, Link2, Loader2, Pencil, RefreshCw, Search, Terminal, Trash2, Upload, X, ArrowRightLeft, Square,
  ShieldAlert, ShieldCheck, ShieldX, ClipboardList, Hand, Zap, BookOpen, Users, Plug, FileImage, FileSpreadsheet, Presentation, FileCode2, Globe2, LayoutGrid, List as ListIcon, Music, Landmark
} from 'lucide-react';
import { api, fileUrl, prettySize } from './api.js';
import { AgentsMdEditor, FolderPicker } from './AgentExtras.jsx';
import { openFile } from './openFile.js';

const TOOL_ICONS = {
  list_files: FolderOpen, read_file: Eye, write_file: FilePlus, edit_file: Pencil, delete_path: Trash2,
  move_path: ArrowRightLeft, make_dir: FolderPlus, search_files: Search, run_command: Terminal,
  create_document: FileText, get_law: Landmark, download_url: Download, web_search: Globe, read_url: Link2,
  load_skill: BookOpen, delegate: Users
};

// O que aparece enquanto a ação está em andamento (depois vale o resumo que o servidor manda).
const TOOL_DOING = {
  list_files: 'Vendo os arquivos', read_file: 'Lendo o arquivo', write_file: 'Escrevendo o arquivo', edit_file: 'Editando o arquivo', delete_path: 'Apagando',
  move_path: 'Movendo', make_dir: 'Criando a pasta', search_files: 'Procurando nos arquivos', run_command: 'Executando o comando', create_document: 'Montando o documento',
  get_law: 'Buscando a lei', download_url: 'Baixando', web_search: 'Pesquisando na internet', read_url: 'Lendo a página', load_skill: 'Abrindo a skill', delegate: 'Trabalhando em paralelo'
};
const doing = step => TOOL_DOING[step.name] || actionName(step.name);
/** Alvo da ação em andamento: arquivo, comando, endereço, pesquisa ou lei. */
const target = ({ args = {} }) => (args.type && (args.number || /constitui/i.test(args.type)) ? [args.type, args.number, args.year].filter(Boolean).join(' ') : args.path || args.command || args.url || args.query || '');

function StepDetails({ step }) {
  const args = step.args || {};
  return (
    <div className="step-details">
      {step.name === 'run_command' && args.command && <pre className="step-command">$ {args.command}</pre>}
      {step.name !== 'run_command' && Object.keys(args).length > 0 && (
        <div className="step-args">{Object.entries(args).map(([k, v]) => <div key={k}><span>{k}</span><code>{typeof v === 'string' ? v : JSON.stringify(v)}</code></div>)}</div>
      )}
      {step.stdout && <pre className="step-output">{step.stdout}</pre>}
      {step.stderr && <pre className="step-output err">{step.stderr}</pre>}
      {!step.stdout && !step.stderr && step.preview && <pre className="step-output">{step.preview}</pre>}
      {step.error && <div className="step-error"><AlertCircle size={12} /> {step.error}</div>}
      {step.ms !== undefined && <div className="step-time">{(step.ms / 1000).toFixed(1)} s{step.exitCode !== undefined && step.exitCode !== null ? ` · código de saída ${step.exitCode}` : ''}</div>}
    </div>
  );
}

// ---------- Autonomia (Plano / Perguntar / Automático) ----------
export const AUTONOMY = [
  { id: 'plan', label: 'Planejar', icon: ClipboardList, hint: 'Só lê e investiga; entrega um plano para você aprovar antes de mexer em qualquer coisa.' },
  { id: 'ask', label: 'Perguntar', icon: Hand, hint: 'Cria e edita arquivos sozinho, mas pede sua permissão antes de executar comandos, apagar ou baixar.' },
  { id: 'auto', label: 'Automático', icon: Zap, hint: 'Faz tudo sem perguntar (dentro do sandbox). Use quando confiar na tarefa.' }
];

export function AutonomyPicker({ value, onChange, disabled }) {
  const [open, setOpen] = useState(false);
  const wrapRef = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = event => { if (!wrapRef.current?.contains(event.target)) setOpen(false); };
    const esc = event => { if (event.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('keydown', esc); };
  }, [open]);
  const current = AUTONOMY.find(a => a.id === value) || AUTONOMY[1];
  const Icon = current.icon;
  return (
    <div className="effort-wrap" ref={wrapRef}>
      <button className={`effort-button autonomy-button ${current.id}`} onClick={() => setOpen(o => !o)} disabled={disabled} title={`Autonomia do Agente: ${current.label}. ${current.hint}`}>
        <Icon size={14} /><span>{current.label}</span><ChevronDown size={12} />
      </button>
      {open && (
        <div className="effort-menu" role="menu">
          <div className="effort-title">Autonomia do Agente</div>
          {AUTONOMY.map(a => (
            <button key={a.id} role="menuitemradio" aria-checked={a.id === current.id} className={a.id === current.id ? 'selected' : ''} onClick={() => { onChange(a.id); setOpen(false); }}>
              <span><strong><a.icon size={13} /> {a.label}</strong><small>{a.hint}</small></span>
              {a.id === current.id && <Check size={14} />}
            </button>
          ))}
          <div className="effort-foot">Escritas na pasta podem ser desfeitas com “Desfazer alterações”.</div>
        </div>
      )}
    </div>
  );
}

/** "create_page" → "create page": nome da ação do serviço, legível. */
export const actionName = name => String(name || '').replace(/[_-]+/g, ' ').trim();
const APPROVAL_TEXT = {
  run_command: 'executar um comando',
  delete_path: 'apagar',
  download_url: 'baixar um arquivo da internet'
};

/** Cartão "O agente quer…" com Permitir / Sempre nesta resposta / Negar. */
export function ApprovalCard({ approval, onDecide }) {
  const [busy, setBusy] = useState(false);
  const args = approval.args || {};
  // Serviço conectado (Notion, GitHub…): mostra a ação e os dados que vão para lá.
  const action = approval.service ? `usar ${approval.service}: ${actionName(approval.tool)}` : APPROVAL_TEXT[approval.tool] || approval.tool;
  const detail = approval.service ? Object.entries(args).map(([k, v]) => `${k}: ${typeof v === 'string' ? v : JSON.stringify(v)}`).join('\n') : approval.tool === 'run_command' ? args.command : approval.tool === 'download_url' ? `${args.url} → ${args.path}` : args.path;
  const pending = approval.status === 'pending';
  const decide = async decision => { setBusy(true); try { await onDecide(approval, decision); } finally { setBusy(false); } };
  return (
    <div className={`approval-card ${approval.status}`} role={pending ? 'alertdialog' : undefined} aria-label="Pedido de permissão do agente">
      <div className="approval-head">
        {pending ? <ShieldAlert size={15} /> : approval.status === 'allowed' ? <ShieldCheck size={15} /> : <ShieldX size={15} />}
        <span>{pending ? `${approval.service ? 'A Cazia' : 'O agente'} quer ${action}` : `${approval.status === 'allowed' ? 'Permitido' : 'Negado'}: ${action}`}</span>
      </div>
      {detail && <pre className="approval-detail">{approval.tool === 'run_command' ? `$ ${detail}` : detail}</pre>}
      {pending && (
        <div className="approval-actions">
          <button className="primary-button small" disabled={busy} onClick={() => decide('allow')} autoFocus>Permitir</button>
          <button className="secondary-button small" disabled={busy} onClick={() => decide('always')} title={approval.service ? 'Libera esta mesma ação neste serviço até o fim desta resposta' : 'Libera este tipo de ação até o fim desta resposta'}>Permitir sempre nesta resposta</button>
          <button className="secondary-button small danger" disabled={busy} onClick={() => decide('deny')}>Negar</button>
        </div>
      )}
    </div>
  );
}

/** Lista recolhível "Ações (N)" com o que o agente fez. */
export function ToolSteps({ steps: allSteps, live, waiting = false }) {
  const steps = (allSteps || []).filter(s => s.name !== 'update_todos');
  const [open, setOpen] = useState(Boolean(live));
  const [expanded, setExpanded] = useState({});
  const endRef = useRef(null);
  useEffect(() => { if (live) setOpen(true); }, [live]);
  if (!steps?.length) return null;
  const errors = steps.filter(s => s.status === 'error').length;
  const running = steps.find(s => s.status === 'running');
  return (
    <div className={`tool-steps ${open ? 'open' : ''}`}>
      <button className="tool-steps-head" onClick={() => setOpen(o => !o)}>
        {running ? <Loader2 size={13} className="spin" /> : <Terminal size={13} />}
        <span>{waiting ? 'Aguardando sua permissão…' : running ? (running.summary && running.status !== 'running' ? running.summary : running.service ? `Usando ${running.service}…` : `${doing(running)}…`) : `Ações (${steps.length})`}</span>
        {!running && errors > 0 && <span className="tool-steps-badge">{errors} com erro</span>}
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      {open && (
        <ol className="tool-step-list">
          {steps.map(step => {
            const Icon = step.service ? Plug : TOOL_ICONS[step.name] || File;
            const isOpen = expanded[step.id];
            return (
              <li key={step.id} className={`tool-step ${step.status}`}>
                <button onClick={() => setExpanded(e => ({ ...e, [step.id]: !e[step.id] }))}>
                  <span className="step-status">
                    {step.status === 'running' ? <Loader2 size={12} className="spin" /> : step.status === 'error' ? <X size={12} /> : step.status === 'denied' ? <ShieldX size={12} /> : step.status === 'stopped' ? <Square size={10} /> : <Check size={12} />}
                  </span>
                  <Icon size={13} className="step-icon" />
                  <span className="step-summary">{step.service ? step.summary || `${step.service}: ${actionName(step.name)}` : step.status === 'running' ? `${doing(step)}${target(step) ? `: ${target(step)}` : ''}` : step.summary || step.name}</span>
                  {isOpen ? <ChevronDown size={12} /> : <ChevronRight size={12} />}
                </button>
                {isOpen && <StepDetails step={step} />}
              </li>
            );
          })}
          <span ref={endRef} />
        </ol>
      )}
    </div>
  );
}

const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonc|ya?ml|toml|ini|cfg|conf|env\.example|xml|html?|css|scss|js|jsx|mjs|cjs|ts|tsx|py|rb|php|java|kt|c|h|cpp|hpp|cs|go|rs|swift|sh|bash|zsh|sql|r|lua|pl|vue|svelte|log|gitignore|dockerfile|makefile)$/i;
const IMAGE_EXT = /\.(png|jpe?g|gif|webp|bmp|svg)$/i;

// Cor e ícone de cada tipo de arquivo (o mesmo padrão em lista e em grade).
const KINDS = [
  [/\.pdf$/i, 'pdf', FileText, 'PDF'], [/\.(docx?|odt|rtf)$/i, 'doc', FileText, 'Word'], [/\.(xlsx?|xlsm|ods|csv|tsv)$/i, 'sheet', FileSpreadsheet, 'Planilha'],
  [/\.(pptx?|odp|key)$/i, 'slides', Presentation, 'Slides'], [/\.(png|jpe?g|gif|webp|bmp|svg)$/i, 'image', FileImage, 'Imagem'], [/\.html?$/i, 'web', Globe2, 'Página'],
  [/\.(md|markdown|txt|log)$/i, 'text', FileText, 'Texto'], [/\.(zip|tar|gz|7z|rar)$/i, 'zip', FileArchive, 'Compactado'], [/\.(mp3|wav|m4a|ogg|flac)$/i, 'audio', Music, 'Áudio'],
  [/\.(py|js|jsx|mjs|cjs|ts|tsx|json|ya?ml|toml|sh|sql|css|scss|c|cpp|h|java|go|rs|rb|php|r|ipynb)$/i, 'code', FileCode2, 'Código']
];
export const fileKind = name => { const k = KINDS.find(([re]) => re.test(name || '')); return k ? { id: k[1], Icon: k[2], label: k[3] } : { id: 'other', Icon: File, label: 'Arquivo' }; };
const ago = ms => {
  if (!ms) return '';
  const s = (Date.now() - ms) / 1000;
  if (s < 60) return 'agora';
  if (s < 3600) return `há ${Math.floor(s / 60)} min`;
  if (s < 86400) return `há ${Math.floor(s / 3600)} h`;
  return new Date(ms).toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
};
function FileBadge({ name, thumb, big = false }) {
  const kind = fileKind(name);
  const [broken, setBroken] = useState(false);
  if (thumb && kind.id === 'image' && !broken) return <span className={`ws-badge thumb ${big ? 'big' : ''}`}><img src={thumb} alt="" loading="lazy" onError={() => setBroken(true)} /></span>;
  return <span className={`ws-badge k-${kind.id} ${big ? 'big' : ''}`}><kind.Icon size={big ? 26 : 14} /></span>;
}

function buildTree(files) {
  const root = { name: '', path: '', type: 'dir', children: [] };
  const index = { '': root };
  const ensureDir = dirPath => {
    if (index[dirPath]) return index[dirPath];
    const parentPath = dirPath.includes('/') ? dirPath.slice(0, dirPath.lastIndexOf('/')) : '';
    const node = { name: dirPath.split('/').pop(), path: dirPath, type: 'dir', children: [] };
    ensureDir(parentPath).children.push(node);
    index[dirPath] = node;
    return node;
  };
  for (const f of files) {
    if (f.type === 'dir') ensureDir(f.path);
    else {
      const parentPath = f.path.includes('/') ? f.path.slice(0, f.path.lastIndexOf('/')) : '';
      ensureDir(parentPath).children.push({ ...f, name: f.path.split('/').pop() });
    }
  }
  const sort = node => {
    node.children.sort((a, b) => (a.type === 'dir') !== (b.type === 'dir') ? (a.type === 'dir' ? -1 : 1) : a.name.localeCompare(b.name, 'pt-BR'));
    node.children.forEach(c => c.children && sort(c));
  };
  sort(root);
  return root;
}

function TreeNode({ node, depth, chatId, collapsed, toggle, onPreview, onDelete, selected, skipped, fileHref, thumbSrc }) {
  const href = fileHref || (p => fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(p)}&download=1`));
  const thumb = thumbSrc || (p => fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(p)}`));
  if (node.type === 'dir') {
    const heavy = skipped?.includes(node.path);
    const isCollapsed = heavy || collapsed[node.path];
    return (
      <>
        <div className="ws-row ws-dir" style={{ paddingLeft: 8 + depth * 14 }}>
          <button className="ws-name" onClick={() => toggle(node.path)}>
            {isCollapsed ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
            {isCollapsed ? <Folder size={14} /> : <FolderOpen size={14} />}<span>{node.name}</span>{heavy && <small>não listada</small>}
          </button>
          <span className="ws-actions">
            {!fileHref && <a href={fileUrl(`/chats/${chatId}/workspace/zip?path=${encodeURIComponent(node.path)}`)} title="Baixar a pasta (.zip)"><FileArchive size={13} /></a>}
            {onDelete && <button onClick={() => onDelete(node.path, true)} title="Apagar pasta"><Trash2 size={13} /></button>}
          </span>
        </div>
        {!isCollapsed && node.children.map(child => (
          <TreeNode key={child.path} node={child} depth={depth + 1} chatId={chatId} collapsed={collapsed} toggle={toggle} onPreview={onPreview} onDelete={onDelete} selected={selected} skipped={skipped} fileHref={fileHref} thumbSrc={thumbSrc} />
        ))}
      </>
    );
  }
  return (
    <div className={`ws-row ws-file ${selected === node.path ? 'selected' : ''}`} style={{ paddingLeft: 10 + depth * 14 }}>
      <button className="ws-name" onClick={() => onPreview(node)} title={node.path}>
        <FileBadge name={node.name} thumb={thumb(node.path)} />
        <span className="ws-file-text"><span>{node.name}</span><small>{node.type === 'link' ? 'link' : [fileKind(node.name).label, node.size ? prettySize(node.size) : '', ago(node.modified)].filter(Boolean).join(' · ')}</small></span>
      </button>
      <span className="ws-actions">
        <a href={href(node.path)} title="Baixar"><Download size={13} /></a>
        {onDelete && <button onClick={() => onDelete(node.path, false)} title="Apagar"><Trash2 size={13} /></button>}
      </span>
    </div>
  );
}

function FileGrid({ files, onOpen, href, thumb }) {
  return (
    <div className="ws-grid">
      {files.map(f => (
        <div key={f.path} className="ws-tile">
          <button className="ws-tile-main" onClick={() => onOpen(f)} title={f.path}>
            <FileBadge name={f.name} thumb={thumb(f.path)} big />
            <strong>{f.name}</strong>
            <small>{[f.size ? prettySize(f.size) : '', ago(f.modified)].filter(Boolean).join(' · ')}</small>
          </button>
          <a className="ws-tile-dl" href={href(f.path)} title="Baixar" aria-label={`Baixar ${f.name}`}><Download size={12} /></a>
        </div>
      ))}
    </div>
  );
}

/** Painel lateral com a pasta de trabalho da conversa. */
export function WorkspacePanel({ chatId, version, onClose, notify, busy, isAdmin = false, refData = null, onRefUpload, onRefFiles, onRefLocal, onRefClear }) {
  const [tab, setTab] = useState(refData?.folder ? 'ref' : 'out');
  const [refCollapsed, setRefCollapsed] = useState({});
  const refInputRef = useRef(null);
  const refFilesRef = useRef(null);
  const lastOut = useRef(-1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [collapsed, setCollapsed] = useState({});
  const [preview, setPreview] = useState(null);
  const [dialog, setDialog] = useState(null); // 'agents' | 'mine' | 'folder'
  const uploadRef = useRef(null);
  const [view, setView] = useState(() => { try { return localStorage.getItem('casa-ws-view') || 'list'; } catch { return 'list'; } });
  const [filter, setFilter] = useState('');
  useEffect(() => { try { localStorage.setItem('casa-ws-view', view); } catch { /* ignore */ } }, [view]);

  const load = useCallback(async () => {
    if (!chatId) return;
    setLoading(true);
    try {
      setData(await api(`/chats/${chatId}/workspace`));
      setError('');
    } catch (e) {
      setError(e.message);
    } finally {
      setLoading(false);
    }
  }, [chatId]);

  useEffect(() => { setPreview(null); setData(null); }, [chatId]);
  useEffect(() => { load(); }, [load, version]);

  const refFiles = refData?.files || [];
  const attachedFiles = refData?.attachedFiles || [];
  const refTree = buildTree(refFiles.map(f => ({ ...f, type: 'file' })));
  const refHref = p => fileUrl(`/chats/${chatId}/ref/file?path=${encodeURIComponent(p)}&download=1`);
  // Pasta de referência recém-adicionada: mostra a subaba Referência.
  useEffect(() => { if (refData?.folder) setTab('ref'); }, [refData?.folder?.name]);
  // Clicar num arquivo abre o visualizador (como um artefato), em qualquer modo.
  function openRefPreview(node) { openFile({ chatId, src: 'ref', path: node.path, name: node.name }); }
  function openPreview(node) { openFile({ chatId, src: 'out', path: node.path, name: node.name }); }

  async function remove(path, isDir) {
    if (!window.confirm(`Apagar ${isDir ? 'a pasta' : 'o arquivo'} "${path}"${isDir ? ' e todo o conteúdo' : ''}? Não dá para desfazer.`)) return;
    try {
      await api(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(path)}`, { method: 'DELETE' });
      if (preview?.path === path || preview?.path?.startsWith(`${path}/`)) setPreview(null);
      load();
    } catch (e) { notify(e.message); }
  }

  async function upload(list) {
    const files = Array.from(list || []);
    if (!files.length) return;
    const form = new FormData();
    files.forEach(f => form.append('files', f));
    try {
      const result = await api(`/chats/${chatId}/workspace/upload`, { method: 'POST', body: form });
      notify(`${result.saved.length} arquivo(s) enviados para a pasta.`);
      load();
    } catch (e) { notify(e.message); }
  }

  const files = data?.files || [];
  const tree = buildTree(files);
  const fileCount = files.filter(f => f.type === 'file').length;
  const outFlat = files.filter(f => f.type !== 'dir' && (!filter.trim() || f.path.toLowerCase().includes(filter.trim().toLowerCase())))
    .map(f => ({ ...f, name: f.path.split('/').pop() })).sort((a, b) => (b.modified || 0) - (a.modified || 0));
  const agentMode = data ? data.agentMode !== false : true;
  // Arquivos novos gerados pela resposta: vai para a subaba Saída.
  useEffect(() => {
    if (!data) return;
    if (lastOut.current >= 0 && fileCount > lastOut.current) setTab('out');
    lastOut.current = fileCount;
  }, [data, fileCount]);
  const previewHref = p => (preview?.ref ? refHref(p) : fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(p)}&download=1`));
  const previewSrc = p => fileUrl(preview?.ref ? `/chats/${chatId}/ref/file?path=${encodeURIComponent(p)}` : `/chats/${chatId}/workspace/file?path=${encodeURIComponent(p)}`);

  return (
    <aside className="workspace-panel" onDragOver={e => { e.preventDefault(); e.stopPropagation(); }} onDrop={e => { e.preventDefault(); e.stopPropagation(); upload(e.dataTransfer.files); }}>
      <div className="ws-head">
        <FolderOpen size={16} />
        <div><strong>Arquivos</strong><small>{busy ? 'agente trabalhando…' : `${refFiles.length} de referência · ${fileCount} de saída`}</small></div>
        <button className="icon-button small" onClick={load} title="Atualizar"><RefreshCw size={14} className={loading ? 'spin' : ''} /></button>
        <button className="icon-button small" onClick={onClose} title="Fechar painel"><X size={15} /></button>
      </div>
      <div className="view-tabs ws-tabs">
        <button className={tab === 'ref' ? 'active' : ''} onClick={() => { setTab('ref'); setPreview(null); }}>Referência<em>{refFiles.length + attachedFiles.length}</em></button>
        <button className={tab === 'out' ? 'active' : ''} onClick={() => { setTab('out'); setPreview(null); }}>Saída<em>{fileCount}</em></button>
      </div>
      {tab === 'ref' && (
        <>
          <div className="ws-toolbar">
            <input ref={refInputRef} type="file" hidden webkitdirectory="" directory="" multiple onChange={e => { onRefUpload?.(e.target.files); e.target.value = ''; }} />
            <input ref={refFilesRef} type="file" hidden multiple onChange={e => { onRefFiles?.(e.target.files); e.target.value = ''; }} />
            <button onClick={() => refFilesRef.current?.click()} title="Envia arquivos para a referência desta conversa; depois cite com @nome"><Upload size={13} /> Adicionar arquivos</button>
            <button onClick={() => refInputRef.current?.click()}><FolderOpen size={13} /> {refData?.folder ? 'Trocar pasta' : 'Adicionar pasta'}</button>
            {isAdmin && <button onClick={onRefLocal}><FolderOpen size={13} /> Pasta do computador</button>}
            {refData?.folder && <button onClick={onRefClear}><Trash2 size={13} /> Remover</button>}
          </div>
          {refData?.folder && <div className="ws-linked" title={refData.folder.path || refData.folder.name}><Folder size={12} /> {refData.folder.path || refData.folder.name} · só leitura · cite com @</div>}
          <div className="ws-tree">
            {!refData?.folder && !attachedFiles.length && <div className="ws-empty">Nada aqui ainda. Adicione arquivos ou uma pasta e cite-os na mensagem com <strong>@nome</strong>. Os anexos da conversa também aparecem aqui.</div>}
            {refTree.children.map(node => (
              <TreeNode key={node.path} node={node} depth={0} chatId={chatId} collapsed={refCollapsed} selected={preview?.ref ? preview.path : ''} fileHref={refHref}
                thumbSrc={p => fileUrl(`/chats/${chatId}/ref/file?path=${encodeURIComponent(p)}`)}
                toggle={p => setRefCollapsed(c => ({ ...c, [p]: !c[p] }))} onPreview={openRefPreview} />
            ))}
            {attachedFiles.length > 0 && <div className="ws-section">Anexos da conversa</div>}
            {attachedFiles.map(f => (
              <div key={f.stored} className="ws-row ws-file" style={{ paddingLeft: 10 }}>
                <button className="ws-name" onClick={() => openFile({ chatId, src: 'upload', path: f.stored, name: f.name })} title={`Abrir ${f.name} · cite com @`}>
                  <FileBadge name={f.name} thumb={fileUrl(`/chats/${chatId}/files/${encodeURIComponent(f.stored)}`)} />
                  <span className="ws-file-text"><span>{f.name}</span><small>{[fileKind(f.name).label, prettySize(f.size || 0)].join(' · ')}</small></span>
                </button>
                <span className="ws-actions"><a href={fileUrl(`/chats/${chatId}/files/${encodeURIComponent(f.stored)}`)} download={f.name} title="Baixar"><Download size={13} /></a></span>
              </div>
            ))}
          </div>
        </>
      )}
      {tab === 'out' && <>
      <div className="ws-toolbar">
        <input ref={uploadRef} type="file" multiple hidden onChange={e => { upload(e.target.files); e.target.value = ''; }} />
        {agentMode && <button onClick={() => uploadRef.current?.click()}><Upload size={13} /> Enviar</button>}
        {fileCount > 0 && <a href={fileUrl(`/chats/${chatId}/workspace/zip`)}><FileArchive size={13} /> Baixar tudo (.zip)</a>}
        {agentMode && <><button onClick={() => setDialog('agents')} className={data?.hasAgentsMd ? 'has' : ''} title="Instruções do projeto que o Agente lê em toda resposta"><FileText size={13} /> AGENTS.md</button>
        <button onClick={() => setDialog('mine')} title="Suas instruções para o Agente em todas as conversas"><Pencil size={13} /> Minhas instruções</button>
        {isAdmin && <button onClick={() => setDialog('folder')} disabled={busy} title="Fazer o Agente trabalhar numa pasta do seu computador"><FolderOpen size={13} /> {data?.linked ? 'Trocar pasta' : 'Usar pasta do computador'}</button>}</>}
      </div>
      {data?.linked && <div className="ws-linked" title={data.folder}><Folder size={12} /> {data.folder}</div>}
      {dialog === 'agents' && <AgentsMdEditor chatId={chatId} notify={notify} onClose={() => setDialog(null)} onSaved={load} />}
      {dialog === 'mine' && <AgentsMdEditor notify={notify} onClose={() => setDialog(null)} />}
      {dialog === 'folder' && <FolderPicker chatId={chatId} current={data?.folder} notify={notify} onClose={() => setDialog(null)} onChanged={() => { setPreview(null); load(); }} />}
      {data && agentMode && (
        <div className="ws-flags">
          <span className={data.sandbox && data.commands ? 'on' : 'off'}><Terminal size={11} /> Comandos {data.sandbox ? (data.commands ? 'ativados' : 'desativados') : 'indisponíveis'}</span>
          <span className={data.network ? 'on' : 'off'}><Globe size={11} /> Internet {data.network ? 'ativada' : 'desativada'}</span>
        </div>
      )}
      {fileCount > 0 && (
        <div className="ws-viewbar">
          <label className="ws-search"><Search size={12} /><input value={filter} onChange={e => setFilter(e.target.value)} placeholder="Procurar arquivo" aria-label="Procurar arquivo" /></label>
          <div className="ws-viewtoggle" role="group" aria-label="Exibição">
            <button className={view === 'list' ? 'on' : ''} onClick={() => setView('list')} title="Lista (com pastas)" aria-label="Lista"><ListIcon size={13} /></button>
            <button className={view === 'grid' ? 'on' : ''} onClick={() => setView('grid')} title="Grade (mais recentes primeiro)" aria-label="Grade"><LayoutGrid size={13} /></button>
          </div>
        </div>
      )}
      <div className="ws-tree">
        {error && <div className="ws-empty err"><AlertCircle size={14} /> {error}</div>}
        {!error && data && !files.length && !agentMode && <div className="ws-empty">Os arquivos que a IA gerar nesta conversa (gráficos e arquivos do botão Código) aparecem aqui.</div>}
        {!error && data && !files.length && agentMode && (
          <div className="ws-empty">A pasta está vazia. Dica: crie um <strong>AGENTS.md</strong> com as regras do projeto. No modo <strong>Agente</strong>, peça para criar arquivos, programas ou documentos, ou arraste arquivos para cá.</div>
        )}
        {(filter.trim() || view === 'grid') ? (
          <FileGrid files={outFlat} onOpen={openPreview} href={p => fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(p)}&download=1`)} thumb={p => fileUrl(`/chats/${chatId}/workspace/file?path=${encodeURIComponent(p)}`)} />
        ) : tree.children.map(node => (
          <TreeNode key={node.path} node={node} depth={0} chatId={chatId} collapsed={collapsed} selected={preview?.path} skipped={data?.skipped}
            toggle={p => setCollapsed(c => ({ ...c, [p]: !c[p] }))} onPreview={openPreview} onDelete={agentMode ? remove : undefined} />
        ))}
        {filter.trim() && !outFlat.length && <div className="ws-empty">Nenhum arquivo com “{filter}”.</div>}
        {data?.skipped?.length > 0 && <div className="ws-note">Pastas pesadas (ambientes e dependências) não são listadas nem entram no .zip.</div>}
        {data?.truncated && <div className="ws-note">Lista parcial (muitos arquivos).</div>}
      </div>
      </>}
      {preview && (
        <div className="ws-preview">
          <div className="ws-preview-head">
            <span title={preview.path}>{preview.path}</span>
            <a href={previewHref(preview.path)} title="Baixar"><Download size={13} /></a>
            <button onClick={() => setPreview(null)} title="Fechar"><X size={13} /></button>
          </div>
          {preview.image && <div className="ws-preview-image"><img src={previewSrc(preview.path)} alt={preview.path} /></div>}
          {preview.text !== undefined && <pre className="ws-preview-text">{preview.text}{preview.truncated ? '\n\n[… arquivo grande; baixe para ver tudo]' : ''}</pre>}
          {preview.other && <div className="ws-empty">Pré-visualização indisponível para este tipo de arquivo ({prettySize(preview.size || 0)}). Use o botão de baixar.</div>}
        </div>
      )}
    </aside>
  );
}
