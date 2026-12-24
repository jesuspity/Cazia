// Notebook (no estilo do NotebookLM): fontes à esquerda, conversa com citações no meio e Estúdio à direita.
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft, ArrowUp, AudioLines, BookOpen, Brain, CalendarRange, Check, ChevronDown, Copy, FileText, Globe, HelpCircle, Layers, LayoutPanelTop,
  Link2, ListChecks, LoaderCircle, Menu, MessageSquare, MoreHorizontal, Pause, Play, Plus, Presentation, RefreshCw, Sparkles, Square, StickyNote,
  Trash2, Type, Upload, Wand2, X, Download, Pencil, NotebookPen, Image as ImageIcon
} from 'lucide-react';
import { api, fileUrl, streamPost, streamGet, untilBack, OfflineError } from './api.js';
import MarkdownMessage from './MarkdownMessage.jsx';
import ModelPicker from './ModelPicker.jsx';
import ArtifactPanel from './ArtifactPanel.jsx';
import { THEMES } from './artifactThemes.js';

const STUDIO_TILES = [
  { type: 'audio', label: 'Resumo em áudio', hint: 'Dois apresentadores conversam sobre as fontes', icon: AudioLines, tone: 'violet' },
  { type: 'mapa', label: 'Mapa mental', hint: 'Os temas e as ligações entre eles', icon: Brain, tone: 'teal' },
  { type: 'infografico', label: 'Infográfico', hint: 'Números, etapas e destaques num painel', icon: LayoutPanelTop, tone: 'amber' },
  { type: 'infoimg', label: 'Infográfico em imagem', hint: 'Desenhado por IA, como no NotebookLM (usa o provedor de imagens)', icon: ImageIcon, tone: 'rose' },
  { type: 'apresentacao', label: 'Apresentação', hint: 'Slides prontos para apresentar', icon: Presentation, tone: 'blue' },
  { type: 'resumo', label: 'Resumo executivo', hint: 'Visão geral, pontos-chave e conclusões', icon: FileText, tone: 'green' },
  { type: 'estudo', label: 'Guia de estudo', hint: 'Conceitos, glossário e questões', icon: BookOpen, tone: 'rose' },
  { type: 'faq', label: 'Perguntas frequentes', hint: 'Dúvidas comuns e respostas', icon: HelpCircle, tone: 'blue' },
  { type: 'linha', label: 'Linha do tempo', hint: 'Datas e acontecimentos em ordem', icon: CalendarRange, tone: 'teal' },
  { type: 'quiz', label: 'Questionário', hint: '10 questões com gabarito', icon: ListChecks, tone: 'violet' },
  { type: 'cartoes', label: 'Cartões de estudo', hint: 'Frente e verso para revisar', icon: Layers, tone: 'amber' }
];
const TILE = Object.fromEntries(STUDIO_TILES.map(t => [t.type, t]));
const VISUAL = new Set(['mapa', 'infografico', 'apresentacao', 'infoimg']);
const AUDIO_FORMATS = [['conversa', 'Conversa aprofundada'], ['breve', 'Resumo rápido'], ['debate', 'Debate'], ['critica', 'Análise crítica']];
const AUDIO_LENGTHS = [['curto', 'Curto'], ['medio', 'Médio'], ['longo', 'Longo']];
const MODEL_KEY = 'casa-notebook-model';

const when = ts => {
  if (!ts) return '';
  const d = new Date(ts);
  const today = new Date();
  return d.toDateString() === today.toDateString() ? d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' }) : d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short' });
};
const kChars = n => (n >= 1000 ? `${Math.round(n / 1000)} mil caracteres` : `${n} caracteres`);
const sourceIcon = kind => (kind === 'url' ? Globe : kind === 'text' ? Type : FileText);

export default function Notebooks(props) {
  const { notify, onOpenMenu } = props;
  const [list, setList] = useState(null);
  const [openId, setOpenId] = useState(() => { try { return sessionStorage.getItem('casa-notebook-open') || ''; } catch { return ''; } });
  const refresh = useCallback(() => api('/notebooks').then(d => setList(d.notebooks)).catch(e => { setList([]); notify(e.message); }), [notify]);
  useEffect(() => { refresh(); }, [refresh]);
  useEffect(() => { try { sessionStorage.setItem('casa-notebook-open', openId); } catch { /* ignore */ } }, [openId]);

  async function create() {
    try { const { notebook } = await api('/notebooks', { method: 'POST', json: {} }); setOpenId(notebook.id); refresh(); } catch (e) { notify(e.message); }
  }
  async function remove(nb) {
    if (!window.confirm(`Apagar o notebook “${nb.title}” com as fontes e os materiais? Não dá para desfazer.`)) return;
    try { await api(`/notebooks/${nb.id}`, { method: 'DELETE' }); refresh(); } catch (e) { notify(e.message); }
  }

  if (openId) return <NotebookView {...props} id={openId} onBack={() => { setOpenId(''); refresh(); }} />;
  return (
    <main className="main-panel notebook-home">
      <header className="nb-home-head">
        <button className="icon-button mobile-menu" onClick={onOpenMenu} aria-label="Abrir menu"><Menu size={19} /></button>
        <div>
          <h1><NotebookPen size={22} /> Notebook</h1>
          <p>Junte PDFs, documentos, links e textos. A Cazia responde só com base neles, com citações, e cria resumos, mapas mentais, infográficos, apresentações e áudio.</p>
        </div>
        <button className="primary-button" onClick={create}><Plus size={16} /> Novo notebook</button>
      </header>
      {list === null ? <div className="nb-empty"><LoaderCircle size={18} className="spin" /></div> : (
        <div className="nb-grid">
          <button className="nb-card nb-card-new" onClick={create}><Plus size={26} /><strong>Criar notebook</strong></button>
          {list.map(nb => (
            <div key={nb.id} className="nb-card" role="button" tabIndex={0} onClick={() => setOpenId(nb.id)} onKeyDown={e => { if (e.key === 'Enter') setOpenId(nb.id); }}>
              <span className="nb-card-icon"><BookOpen size={20} /></span>
              <strong>{nb.title}</strong>
              <small>{nb.sourceCount} fonte(s) · {nb.outputCount} material(is) · {when(nb.updatedAt)}</small>
              <button className="icon-button small nb-card-del" title="Apagar notebook" aria-label="Apagar notebook" onClick={e => { e.stopPropagation(); remove(nb); }}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}

function NotebookView({ id, onBack, status, selectedModel, favorites, onToggleFavorite, onRefresh, onOpenSettings, user, notify, onOpenMenu }) {
  const [nb, setNb] = useState(null);
  const [tab, setTab] = useState('chat'); // celular: sources | chat | studio
  const [model, setModel] = useState(() => { try { return localStorage.getItem(MODEL_KEY) || selectedModel || ''; } catch { return selectedModel || ''; } });
  const [adding, setAdding] = useState(false);
  const [viewSource, setViewSource] = useState(null);
  const [openOutput, setOpenOutput] = useState(null);
  const [title, setTitle] = useState('');
  const overviewFor = useRef('');

  const load = useCallback(async () => {
    try { const { notebook } = await api(`/notebooks/${id}`); setNb(notebook); setTitle(notebook.title); return notebook; } catch (e) { notify(e.message); if (e.status === 404) onBack(); return null; }
  }, [id, notify, onBack]);
  useEffect(() => { load(); }, [load]);
  useEffect(() => { try { localStorage.setItem(MODEL_KEY, model); } catch { /* ignore */ } }, [model]);
  // Enquanto o Estúdio gera, atualiza sozinho.
  const generating = nb?.outputs.some(o => o.status === 'gerando');
  useEffect(() => {
    if (!generating) return undefined;
    const timer = setInterval(load, 2500);
    return () => clearInterval(timer);
  }, [generating, load]);
  // Visão geral (resumo e perguntas) quando as fontes mudam.
  const activeSig = nb ? nb.sources.filter(s => s.enabled).map(s => s.id).join(',') : '';
  useEffect(() => {
    if (!nb || nb.overview || !activeSig || overviewFor.current === activeSig) return;
    overviewFor.current = activeSig;
    api(`/notebooks/${id}/overview`, { method: 'POST', json: { model } }).then(d => { setNb(d.notebook); setTitle(d.notebook.title); }).catch(() => { /* a visão geral é opcional */ });
  }, [nb, activeSig, id, model]);

  async function rename() {
    if (!nb || !title.trim() || title === nb.title) return;
    try { const d = await api(`/notebooks/${id}`, { method: 'PATCH', json: { title } }); setNb(d.notebook); } catch (e) { notify(e.message); }
  }
  async function toggleSource(src) {
    try { const d = await api(`/notebooks/${id}/sources/${src.id}`, { method: 'PATCH', json: { enabled: !src.enabled } }); setNb(d.notebook); } catch (e) { notify(e.message); }
  }
  async function deleteSource(src) {
    if (!window.confirm(`Remover a fonte “${src.name}” deste notebook?`)) return;
    try { const d = await api(`/notebooks/${id}/sources/${src.id}`, { method: 'DELETE' }); setNb(d.notebook); } catch (e) { notify(e.message); }
  }
  async function addFiles(files) {
    if (!files.length) return;
    const form = new FormData();
    for (const f of files) form.append('files', f, f.name);
    notify(`Lendo ${files.length} arquivo(s)…`);
    try {
      const d = await api(`/notebooks/${id}/sources`, { method: 'POST', body: form });
      setNb(d.notebook);
      notify(d.errors?.length ? `Não deu para ler: ${d.errors.join('; ')}` : `${d.added.length} fonte(s) adicionada(s).`);
    } catch (e) { notify(e.message); }
  }
  async function generate(type, options = {}) {
    try {
      const d = await api(`/notebooks/${id}/studio`, { method: 'POST', json: { type, model, ...options } });
      setNb(d.notebook);
      setTab('studio');
    } catch (e) { notify(e.message); }
  }
  async function deleteOutput(out) {
    if (out.status !== 'gerando' && !window.confirm(`Apagar “${out.title}”?`)) return;
    try { const d = await api(`/notebooks/${id}/outputs/${out.id}`, { method: 'DELETE' }); setNb(d.notebook); if (openOutput === out.id) setOpenOutput(null); } catch (e) { notify(e.message); }
  }
  async function saveNote(text) {
    try {
      const d = await api(`/notebooks/${id}/sources`, { method: 'POST', json: { name: `Nota: ${text.replace(/[#*>\[\]()]/g, '').trim().slice(0, 50)}…`, text: text.replace(/\[\d+\]/g, '') } });
      setNb(d.notebook);
      notify('Resposta salva como fonte do notebook.');
    } catch (e) { notify(e.message); }
  }

  if (!nb) return <main className="main-panel notebook-view"><div className="nb-empty"><LoaderCircle size={18} className="spin" /></div></main>;
  const current = nb.outputs.find(o => o.id === openOutput);
  const pickerStatus = { ...status, models: (status.models || []) };

  return (
    <main className="main-panel notebook-view">
      <header className="topbar nb-topbar">
        <div className="topbar-left">
          <button className="icon-button mobile-menu" onClick={onOpenMenu} aria-label="Abrir menu"><Menu size={19} /></button>
          <button className="icon-button" onClick={onBack} title="Todos os notebooks" aria-label="Voltar para os notebooks"><ArrowLeft size={18} /></button>
          <input className="nb-title-input" value={title} onChange={e => setTitle(e.target.value)} onBlur={rename} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }} aria-label="Nome do notebook" />
        </div>
        <div className="nb-tabs" role="tablist">
          {[['sources', 'Fontes', FileText], ['chat', 'Conversa', MessageSquare], ['studio', 'Estúdio', Wand2]].map(([key, label, Icon]) => (
            <button key={key} role="tab" aria-selected={tab === key} className={tab === key ? 'on' : ''} onClick={() => setTab(key)}><Icon size={14} /> {label}{key === 'sources' ? ` (${nb.sources.length})` : ''}</button>
          ))}
        </div>
        <div className="topbar-right">
          <ModelPicker status={pickerStatus} selected={model} onSelect={setModel} favorites={favorites} onToggleFavorite={onToggleFavorite} onRefresh={onRefresh} onOpenSettings={onOpenSettings} canTest={user.admin} />
        </div>
      </header>
      <div className={`nb-layout show-${tab}`}>
        <SourcesPanel nb={nb} onAdd={() => setAdding(true)} onToggle={toggleSource} onDelete={deleteSource} onOpen={setViewSource} onDropFiles={addFiles} />
        <ChatPanel nb={nb} model={model} setNb={setNb} notify={notify} onAdd={() => setAdding(true)} onSaveNote={saveNote} onGenerate={generate} />
        <StudioPanel nb={nb} onGenerate={generate} onOpen={o => setOpenOutput(o.id)} onDelete={deleteOutput} />
      </div>
      {adding && <AddSourceDialog id={id} onClose={() => setAdding(false)} onFiles={files => { setAdding(false); addFiles(files); }} onDone={d => { setNb(d.notebook); setAdding(false); }} notify={notify} />}
      {viewSource && <SourceViewer id={id} source={viewSource} onClose={() => setViewSource(null)} />}
      {current && current.status === 'pronto' && (current.type === 'audio'
        ? <AudioViewer nbId={id} output={current} onClose={() => setOpenOutput(null)} />
        : current.type === 'infoimg'
          ? <ImageViewer nbId={id} output={current} onClose={() => setOpenOutput(null)} />
          : <OutputArtifact nbId={id} output={current} onClose={() => setOpenOutput(null)} onSaved={setNb} notify={notify} />)}
    </main>
  );
}

// ---------- Fontes ----------
function SourcesPanel({ nb, onAdd, onToggle, onDelete, onOpen, onDropFiles }) {
  const [drag, setDrag] = useState(false);
  return (
    <section className={`nb-col nb-sources ${drag ? 'dragging' : ''}`} aria-label="Fontes"
      onDragOver={e => { if (e.dataTransfer.types.includes('Files')) { e.preventDefault(); setDrag(true); } }}
      onDragLeave={() => setDrag(false)}
      onDrop={e => { e.preventDefault(); setDrag(false); onDropFiles([...e.dataTransfer.files]); }}>
      <div className="nb-col-head"><strong>Fontes</strong><button className="secondary-button small" onClick={onAdd}><Plus size={14} /> Adicionar</button></div>
      {!nb.sources.length ? (
        <button className="nb-drop" onClick={onAdd}><Upload size={22} /><strong>Adicione fontes</strong><span>PDF, Word, Excel, PowerPoint, imagens, links ou texto colado. Pode arrastar arquivos para cá.</span></button>
      ) : (
        <ul className="nb-source-list">
          {nb.sources.map(src => {
            const Icon = sourceIcon(src.kind);
            return (
              <li key={src.id} className={src.enabled ? '' : 'off'}>
                <input type="checkbox" checked={src.enabled} onChange={() => onToggle(src)} title={src.enabled ? 'Usada nas respostas (clique para ignorar)' : 'Ignorada (clique para usar)'} aria-label={`Usar ${src.name}`} />
                <button className="nb-source-name" onClick={() => onOpen(src)} title={src.url || src.name}><Icon size={14} /><span>{src.name}</span></button>
                <small>{kChars(src.chars)}{src.note ? ` · ${src.note}` : ''}</small>
                <button className="icon-button small" onClick={() => onDelete(src)} title="Remover fonte" aria-label={`Remover ${src.name}`}><Trash2 size={13} /></button>
              </li>
            );
          })}
        </ul>
      )}
      <p className="nb-foot muted">As respostas e os materiais usam só as fontes marcadas.</p>
    </section>
  );
}

function AddSourceDialog({ id, onClose, onFiles, onDone, notify }) {
  const [mode, setMode] = useState('file');
  const [url, setUrl] = useState('');
  const [name, setName] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  useEffect(() => { const esc = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose]);
  async function submit() {
    setBusy(true);
    try { onDone(await api(`/notebooks/${id}/sources`, { method: 'POST', json: mode === 'url' ? { url } : { name, text } })); notify('Fonte adicionada.'); } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="nb-dialog" role="dialog" aria-label="Adicionar fontes">
        <div className="nb-dialog-head"><strong>Adicionar fontes</strong><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={17} /></button></div>
        <div className="seg nb-seg">
          {[['file', 'Arquivos', Upload], ['url', 'Link', Link2], ['text', 'Texto', Type]].map(([k, label, Icon]) => <button key={k} className={mode === k ? 'on' : ''} onClick={() => setMode(k)}><Icon size={13} /> {label}</button>)}
        </div>
        {mode === 'file' && (
          <button className="nb-drop big" onClick={() => fileRef.current?.click()}>
            <Upload size={26} /><strong>Escolher arquivos</strong><span>PDF (inclusive digitalizado), Word, Excel, PowerPoint, LibreOffice, EPUB, CSV, imagens e texto. Até 20 por vez, 50 MB cada.</span>
            <input ref={fileRef} type="file" multiple hidden onChange={e => onFiles([...e.target.files])} />
          </button>
        )}
        {mode === 'url' && (
          <label className="field">Endereço da página, PDF ou documento público
            <input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://…" autoFocus onKeyDown={e => { if (e.key === 'Enter' && url.trim()) submit(); }} />
          </label>
        )}
        {mode === 'text' && (
          <>
            <label className="field">Nome (opcional)<input value={name} onChange={e => setName(e.target.value)} placeholder="ex.: Anotações da reunião" /></label>
            <label className="field">Texto<textarea value={text} onChange={e => setText(e.target.value)} rows={9} placeholder="Cole aqui o texto" autoFocus /></label>
          </>
        )}
        {mode !== 'file' && (
          <div className="nb-dialog-foot">
            <button className="secondary-button" onClick={onClose}>Cancelar</button>
            <button className="primary-button" disabled={busy || (mode === 'url' ? !url.trim() : text.trim().length < 20)} onClick={submit}>{busy ? <LoaderCircle size={14} className="spin" /> : <Plus size={14} />} Adicionar</button>
          </div>
        )}
      </div>
    </div>
  );
}

function SourceViewer({ id, source, onClose }) {
  const [data, setData] = useState(null);
  useEffect(() => { api(`/notebooks/${id}/sources/${source.id}`).then(setData).catch(e => setData({ error: e.message })); }, [id, source.id]);
  useEffect(() => { const esc = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="nb-dialog nb-source-view" role="dialog" aria-label={source.name}>
        <div className="nb-dialog-head"><strong>{source.name}</strong><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={17} /></button></div>
        {source.url && <a className="nb-source-url" href={source.url} target="_blank" rel="noreferrer noopener"><Globe size={12} /> {source.url}</a>}
        <div className="nb-source-text">{data ? (data.error || data.text) : <LoaderCircle size={16} className="spin" />}</div>
      </div>
    </div>
  );
}

// ---------- Conversa ----------
const withCiteLinks = text => String(text || '').replace(/\[(\d{1,3})\](?!\()/g, '[$1](#cite-$1)');

function ChatPanel({ nb, model, setNb, notify, onAdd, onSaveNote, onGenerate }) {
  const [draft, setDraft] = useState('');
  const [live, setLive] = useState(null); // { question, text, citations }
  const controllerRef = useRef(null);
  const scrollRef = useRef(null);
  const [cite, setCite] = useState(null); // { n, citation, x, y }
  useEffect(() => { scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight }); }, [nb.chat.length, live?.text]);
  // A janelinha da citação some ao clicar em qualquer lugar ou rolar.
  useEffect(() => {
    if (!cite) return undefined;
    const close = () => setCite(null);
    window.addEventListener('pointerdown', close);
    window.addEventListener('wheel', close, { passive: true });
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('wheel', close); };
  }, [cite]);

  // A resposta é montada no servidor: a tela só acompanha, e se liga de novo quando volta.
  useEffect(() => {
    setLive(null);
    follow(null);
    return () => controllerRef.current?.abort();
  }, [nb.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function follow(question) {
    const controller = new AbortController();
    controllerRef.current = controller;
    const { signal } = controller;
    let state = { question: question || '', text: '', citations: {} };
    let pending = question ? JSON.stringify({ text: question, model }) : null;
    let arrived = false; // o servidor chegou a responder
    let over = false;
    const show = patch => { state = { ...state, ...patch }; if (!signal.aborted) setLive(state); };
    const onEvent = ev => {
      arrived = true;
      if (ev.type === 'snapshot') show({ question: ev.question || state.question, text: ev.text || '', citations: ev.citations || {}, lost: false });
      if (ev.type === 'citations') show({ citations: ev.citations });
      if (ev.type === 'text') show({ text: state.text + ev.delta });
      if (ev.type === 'error') { over = true; notify(ev.error); }
      if (ev.type === 'done') over = true;
    };
    if (question) show({});
    for (let tries = 0; !over && !signal.aborted; tries += 1) {
      const before = Date.now();
      try {
        if (pending) await streamPost(`/notebooks/${nb.id}/chat`, pending, { signal, onEvent, pulse: true, headers: { 'Content-Type': 'application/json' } });
        else if (!(await streamGet(`/notebooks/${nb.id}/chat/run`, { signal, onEvent, pulse: true }))) break;
      } catch (e) {
        if (signal.aborted) return;
        if (!e.lost && !(e instanceof OfflineError)) { if (question) { notify(e.message); if (!arrived) setDraft(question); arrived = true; } break; }
        if (!question && !arrived) return; // só conferia se havia resposta em andamento
      }
      pending = null;
      if (over || signal.aborted) break;
      show({ lost: true });
      if (Date.now() - before > 20_000) tries = 0;
      await untilBack(Math.min(15_000, 800 * 2 ** tries), signal);
    }
    if (signal.aborted) return;
    if (question || arrived) {
      try {
        const { notebook } = await api(`/notebooks/${nb.id}`);
        if (question && !arrived && !notebook.chat.some(m => m.role === 'user' && m.text === question && !nb.chat.some(old => old.id === m.id))) { setDraft(question); notify('A pergunta não chegou à Cazia porque a conexão caiu. Ela voltou para a caixa de texto: envie de novo.'); }
        if (!signal.aborted) setNb(notebook);
      } catch { /* ignore */ }
    }
    if (!signal.aborted) setLive(null);
  }
  function ask(question) {
    const q = String(question || draft).trim();
    if (!q || live) return;
    setDraft('');
    controllerRef.current?.abort();
    follow(q);
  }
  async function stop() { try { await api(`/notebooks/${nb.id}/chat/stop`, { method: 'POST' }); } catch (e) { notify(e.message); } }
  async function clear() {
    if (!window.confirm('Limpar a conversa deste notebook? As fontes e os materiais continuam.')) return;
    try { await api(`/notebooks/${nb.id}/chat`, { method: 'DELETE' }); setNb({ ...nb, chat: [] }); } catch (e) { notify(e.message); }
  }
  // Citações [n]: passar o mouse (ou tocar) mostra o trecho da fonte.
  const citeHandlers = citations => ({
    onClick: e => {
      const a = e.target.closest?.('a[href^="#cite-"]');
      if (!a) return;
      e.preventDefault();
      e.stopPropagation();
      showCite(a, citations);
    },
    onMouseOver: e => { const a = e.target.closest?.('a[href^="#cite-"]'); if (a) showCite(a, citations); },
    onMouseOut: e => { if (e.target.closest?.('a[href^="#cite-"]')) setCite(null); }
  });
  function showCite(a, citations) {
    const n = a.getAttribute('href').slice(6);
    const citation = citations?.[n];
    if (!citation) return;
    const r = a.getBoundingClientRect();
    setCite({ n, citation, x: Math.min(r.left, window.innerWidth - 340), y: r.bottom + 6 });
  }

  const hasSources = nb.sources.length > 0;
  return (
    <section className="nb-col nb-chat" aria-label="Conversa">
      <div className="nb-col-head"><strong>Conversa</strong>{nb.chat.length > 0 && <button className="link-button" onClick={clear}><RefreshCw size={12} /> Limpar</button>}</div>
      <div className="nb-chat-scroll" ref={scrollRef}>
        {!hasSources ? (
          <div className="nb-welcome">
            <span className="nb-welcome-icon"><NotebookPen size={30} /></span>
            <h2>Comece adicionando fontes</h2>
            <p>Envie PDFs, documentos, planilhas, links ou textos. Depois pergunte o que quiser: a resposta vem só das suas fontes, com citações clicáveis.</p>
            <button className="primary-button" onClick={onAdd}><Upload size={15} /> Adicionar fontes</button>
          </div>
        ) : (
          <div className="nb-overview">
            <span className="nb-overview-eyebrow"><Sparkles size={13} /> Visão geral · {nb.sources.filter(s => s.enabled).length} fonte(s)</span>
            {nb.overview ? (
              <>
                <MarkdownMessage content={nb.overview.resumo} />
                <div className="nb-quick">
                  <button onClick={() => onGenerate('resumo')}><FileText size={13} /> Resumo executivo</button>
                  <button onClick={() => onGenerate('audio', { format: 'conversa', length: 'medio' })}><AudioLines size={13} /> Resumo em áudio</button>
                  <button onClick={() => onGenerate('mapa')}><Brain size={13} /> Mapa mental</button>
                </div>
              </>
            ) : <p className="muted"><LoaderCircle size={13} className="spin" /> Lendo as fontes para montar a visão geral…</p>}
          </div>
        )}
        {nb.chat.map(m => (m.role === 'user'
          ? <div key={m.id} className="nb-msg user"><div className="nb-bubble">{m.text}</div></div>
          : (
            <div key={m.id} className="nb-msg assistant" {...citeHandlers(m.citations)}>
              <MarkdownMessage content={withCiteLinks(m.text)} />
              <div className="nb-msg-actions">
                <button onClick={() => { navigator.clipboard.writeText(m.text.replace(/\[\d+\]/g, '')); notify('Copiado.'); }}><Copy size={12} /> Copiar</button>
                <button onClick={() => onSaveNote(m.text)}><StickyNote size={12} /> Salvar como fonte</button>
                {m.model && <small>{m.model}</small>}
              </div>
            </div>
          )))}
        {live && (
          <>
            <div className="nb-msg user"><div className="nb-bubble">{live.question}</div></div>
            <div className="nb-msg assistant" {...citeHandlers(live.citations)}>
              {live.text ? <MarkdownMessage content={withCiteLinks(live.text)} streaming /> : !live.lost && <p className="muted"><LoaderCircle size={13} className="spin" /> Procurando nas fontes…</p>}
              {live.lost && <p className="muted"><LoaderCircle size={13} className="spin" /> Sem conexão. Reconectando…</p>}
            </div>
          </>
        )}
        {hasSources && !live && nb.overview?.perguntas?.length > 0 && (
          <div className="nb-suggest">
            {nb.overview.perguntas.map(q => <button key={q} onClick={() => ask(q)}>{q}</button>)}
          </div>
        )}
      </div>
      <form className="nb-input" onSubmit={e => { e.preventDefault(); ask(); }}>
        <textarea value={draft} onChange={e => setDraft(e.target.value)} rows={1} disabled={!hasSources}
          placeholder={hasSources ? 'Pergunte sobre as suas fontes…' : 'Adicione uma fonte para começar'}
          onKeyDown={e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); ask(); } }} />
        {live
          ? <button type="button" className="send-button stop" onClick={stop} aria-label="Parar"><Square size={14} /></button>
          : <button type="submit" className="send-button" disabled={!draft.trim() || !hasSources} aria-label="Enviar"><ArrowUp size={17} /></button>}
      </form>
      {cite && (
        <div className="nb-cite-pop" style={{ left: Math.max(8, cite.x), top: cite.y }} onMouseLeave={() => setCite(null)}>
          <strong>[{cite.n}] {cite.citation.name}</strong>
          <p>{cite.citation.excerpt}{cite.citation.excerpt.length >= 420 ? '…' : ''}</p>
        </div>
      )}
    </section>
  );
}

// ---------- Estúdio ----------
function StudioPanel({ nb, onGenerate, onOpen, onDelete }) {
  const [custom, setCustom] = useState(null); // tipo sendo personalizado
  const disabled = !nb.sources.some(s => s.enabled);
  return (
    <section className="nb-col nb-studio" aria-label="Estúdio">
      <div className="nb-col-head"><strong>Estúdio</strong></div>
      <div className="nb-tiles">
        {STUDIO_TILES.map(t => (
          <div key={t.type} className={`nb-tile tone-${t.tone}`}>
            <button className="nb-tile-main" disabled={disabled} onClick={() => onGenerate(t.type, t.type === 'audio' ? { format: 'conversa', length: 'medio' } : {})} title={disabled ? 'Adicione uma fonte primeiro' : t.hint}>
              <t.icon size={17} /><span>{t.label}</span>
            </button>
            <button className="nb-tile-edit" disabled={disabled} onClick={() => setCustom(t.type)} title="Personalizar antes de gerar" aria-label={`Personalizar ${t.label}`}><Pencil size={12} /></button>
          </div>
        ))}
      </div>
      {custom && <CustomizeDialog type={custom} onClose={() => setCustom(null)} onGenerate={opts => { setCustom(null); onGenerate(custom, opts); }} />}
      <div className="nb-outputs">
        {!nb.outputs.length && <p className="muted nb-outputs-empty">Os materiais gerados aparecem aqui. Clique num botão acima para criar.</p>}
        {nb.outputs.map(o => {
          const Icon = TILE[o.type]?.icon || FileText;
          return (
            <div key={o.id} className={`nb-output ${o.status}`}>
              <button className="nb-output-main" disabled={o.status !== 'pronto'} onClick={() => onOpen(o)}>
                <span className={`nb-output-icon tone-${TILE[o.type]?.tone || 'blue'}`}>{o.status === 'gerando' ? <LoaderCircle size={15} className="spin" /> : <Icon size={15} />}</span>
                <span className="nb-output-text">
                  <strong>{o.title}</strong>
                  <small>{o.status === 'gerando' ? (o.progress || 'Gerando…') : o.status === 'erro' ? o.error : `${TILE[o.type]?.label || ''} · ${when(o.finishedAt || o.createdAt)}${o.audio?.error && o.type === 'audio' ? ' · voz do navegador' : ''}`}</small>
                </span>
              </button>
              <button className="icon-button small" onClick={() => onDelete(o)} title={o.status === 'gerando' ? 'Cancelar' : 'Apagar'} aria-label="Apagar material">{o.status === 'gerando' ? <X size={13} /> : <Trash2 size={13} />}</button>
            </div>
          );
        })}
      </div>
    </section>
  );
}

function CustomizeDialog({ type, onClose, onGenerate }) {
  const tile = TILE[type];
  const [focus, setFocus] = useState('');
  const [theme, setTheme] = useState('azul');
  const [format, setFormat] = useState('conversa');
  const [length, setLength] = useState('medio');
  useEffect(() => { const esc = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="nb-dialog" role="dialog" aria-label={`Personalizar ${tile.label}`}>
        <div className="nb-dialog-head"><strong><tile.icon size={16} /> {tile.label}</strong><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={17} /></button></div>
        {type === 'audio' && (
          <>
            <div className="field">Formato<div className="seg nb-seg">{AUDIO_FORMATS.map(([k, l]) => <button key={k} className={format === k ? 'on' : ''} onClick={() => setFormat(k)}>{l}</button>)}</div></div>
            <div className="field">Duração<div className="seg nb-seg">{AUDIO_LENGTHS.map(([k, l]) => <button key={k} className={length === k ? 'on' : ''} onClick={() => setLength(k)}>{l}</button>)}</div></div>
          </>
        )}
        {(VISUAL.has(type) || ['resumo', 'estudo', 'faq', 'linha', 'quiz', 'cartoes'].includes(type)) && (
          <div className="field">Cores
            <div className="nb-themes">{Object.entries(THEMES).map(([k, t]) => <button key={k} className={theme === k ? 'on' : ''} style={{ '--sw': t.secondary || t.primary }} onClick={() => setTheme(k)} title={t.name || k}><i />{t.name || k}</button>)}</div>
          </div>
        )}
        <label className="field">O que destacar (opcional)
          <textarea rows={4} value={focus} onChange={e => setFocus(e.target.value)} placeholder={type === 'audio' ? 'ex.: explique para iniciantes e foque nos prazos' : 'ex.: foco no capítulo 3, para um público de gestores, em linguagem simples'} />
        </label>
        <div className="nb-dialog-foot">
          <button className="secondary-button" onClick={onClose}>Cancelar</button>
          <button className="primary-button" onClick={() => onGenerate({ focus, theme, format, length })}><Sparkles size={14} /> Gerar</button>
        </div>
      </div>
    </div>
  );
}

/** Infográfico em imagem: mostra a figura gerada, com download e o roteiro usado. */
function ImageViewer({ nbId, output, onClose }) {
  const url = `/notebooks/${nbId}/outputs/${output.id}/image`;
  useEffect(() => { const esc = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose]);
  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="nb-dialog nb-image" role="dialog" aria-label={output.title}>
        <div className="nb-dialog-head"><strong><ImageIcon size={16} /> {output.title}</strong><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={17} /></button></div>
        <img className="nb-image-view" src={fileUrl(url)} alt={output.title} />
        <details className="nb-image-prompt"><summary>Roteiro enviado ao gerador de imagens</summary><p>{output.content}</p></details>
        <div className="nb-dialog-foot"><a className="primary-button" href={fileUrl(`${url}?download=1`)} download><Download size={14} /> Baixar imagem</a></div>
      </div>
    </div>
  );
}

/** Materiais em texto (documento, mapa, infográfico, slides) abrem no painel de artefatos: editar, temas e baixar. */
function OutputArtifact({ nbId, output, onClose, onSaved, notify }) {
  const artifacts = useMemo(() => {
    const version = { id: `nb-${output.id}`, type: output.artifact, title: output.title, lang: '', theme: output.theme || '', content: output.content || '', by: output.edited ? 'usuario' : 'ia', at: output.edited || output.finishedAt || output.createdAt };
    return [{ id: `nb-${output.id}`, type: output.artifact, title: output.title, lang: '', theme: output.theme || '', aiCount: 1, versions: [version] }];
  }, [output]);
  async function save(_id, content) {
    try { const d = await api(`/notebooks/${nbId}/outputs/${output.id}`, { method: 'PATCH', json: { content } }); onSaved(d.notebook); notify('Alterações salvas.'); } catch (e) { notify(e.message); }
  }
  useEffect(() => { const esc = e => { if (e.key === 'Escape' && !document.fullscreenElement) onClose(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose]);
  return (
    <div className="nb-artifact">
      <div className="nb-artifact-scrim" onClick={onClose} />
      <ArtifactPanel artifacts={artifacts} activeId={`nb-${output.id}`} live={null} sending={false} onSelect={() => {}} onClose={onClose} onSaveEdit={save} notify={notify} />
    </div>
  );
}

// ---------- Áudio ----------
function AudioViewer({ nbId, output, onClose }) {
  const audio = output.audio || { segments: [] };
  const segs = audio.segments || [];
  const merged = Boolean(audio.merged);
  const [index, setIndex] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const player = useRef(null);
  const listRef = useRef(null);
  const url = file => fileUrl(`/notebooks/${nbId}/outputs/${output.id}/audio/${file}`);
  const allRecorded = segs.length > 0 && segs.every(s => s.hasAudio);

  useEffect(() => () => { window.speechSynthesis?.cancel(); player.current?.pause(); }, []);
  useEffect(() => { const esc = e => { if (e.key === 'Escape') onClose(); }; window.addEventListener('keydown', esc); return () => window.removeEventListener('keydown', esc); }, [onClose]);
  useEffect(() => { listRef.current?.querySelector('.on')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [index]);

  // Sem o arquivo único: toca fala por fala (gravada ou pela voz do navegador).
  function speakBrowser(i) {
    const synth = window.speechSynthesis;
    if (!synth) return;
    const voices = synth.getVoices().filter(v => /^pt/i.test(v.lang));
    const u = new SpeechSynthesisUtterance(segs[i].text);
    u.lang = 'pt-BR';
    const v = voices[segs[i].speaker === 'A' ? 0 : Math.min(1, voices.length - 1)];
    if (v) u.voice = v;
    u.rate = 1.04;
    u.onend = () => playFrom(i + 1);
    synth.speak(u);
  }
  function playFrom(i) {
    if (i >= segs.length) { setPlaying(false); setIndex(-1); return; }
    setIndex(i);
    setPlaying(true);
    if (segs[i].hasAudio) {
      const el = player.current;
      el.src = url(i);
      el.onended = () => playFrom(i + 1);
      el.play().catch(() => setPlaying(false));
    } else speakBrowser(i);
  }
  function stop() { player.current?.pause(); window.speechSynthesis?.cancel(); setPlaying(false); }

  return (
    <div className="modal-backdrop" onMouseDown={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="nb-dialog nb-audio" role="dialog" aria-label={output.title}>
        <div className="nb-dialog-head"><strong><AudioLines size={16} /> {output.title}</strong><button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={17} /></button></div>
        <div className="nb-audio-hosts"><span className="host a">Ana</span><span className="host b">Bruno</span><small>{segs.length} falas{audio.engine && audio.engine !== 'navegador' ? ` · vozes: ${audio.engine === 'gemini' ? 'Google Gemini' : audio.engine === 'mac' ? 'Mac' : 'API'}` : ''}</small></div>
        {merged ? (
          <audio className="nb-audio-player" controls src={url('episodio')} onTimeUpdate={e => {
            // Acompanha a transcrição pelo tempo (estimado pelo tamanho de cada fala).
            const el = e.currentTarget;
            if (!el.duration) return;
            const total = segs.reduce((n, s) => n + s.text.length, 0);
            let acc = 0;
            const at = (el.currentTime / el.duration) * total;
            const i = segs.findIndex(s => (acc += s.text.length) >= at);
            if (i !== index) setIndex(i);
          }} />
        ) : (
          <div className="nb-audio-controls">
            {playing ? <button className="primary-button" onClick={stop}><Pause size={15} /> Pausar</button> : <button className="primary-button" onClick={() => playFrom(Math.max(0, index))}><Play size={15} /> Ouvir</button>}
            {!allRecorded && <small className="muted">{audio.error || 'Algumas falas usam a voz do navegador.'}</small>}
            <audio ref={player} hidden />
          </div>
        )}
        <ol className="nb-transcript" ref={listRef}>
          {segs.map((s, i) => (
            <li key={i} className={`${i === index ? 'on' : ''} ${s.speaker === 'A' ? 'a' : 'b'}`}>
              <button onClick={() => (merged ? null : playFrom(i))} disabled={merged}><strong>{s.speaker === 'A' ? 'Ana' : 'Bruno'}</strong> {s.text}</button>
            </li>
          ))}
        </ol>
        <div className="nb-dialog-foot">
          {merged && <a className="secondary-button" href={`${url('episodio')}&download=1`}><Download size={14} /> Baixar áudio (WAV)</a>}
          <button className="secondary-button" onClick={() => { navigator.clipboard.writeText(segs.map(s => `${s.speaker === 'A' ? 'Ana' : 'Bruno'}: ${s.text}`).join('\n\n')); }}><Copy size={14} /> Copiar roteiro</button>
        </div>
      </div>
    </div>
  );
}
