import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AlertCircle, ClipboardCheck, FolderDown, Undo2, Brain, ChevronLeft, ChevronRight, Clipboard, Columns2, GitBranch, Pencil, RotateCcw, Sparkles, ChevronDown, Download, MoreHorizontal, Search, Presentation, PanelRightOpen } from 'lucide-react';
import { ToolSteps, actionName } from './AgentUI.jsx';
import { TodoList } from './AgentExtras.jsx';
import { namedFiles } from './ApplyDialog.jsx';
import MarkdownMessage, { ArtifactCard, downloadWorkspaceFile } from './MarkdownMessage.jsx';
import { effortLabel } from './EffortPicker.jsx';
import ActionMenu, { usePhone } from './ActionMenu.jsx';
import { DownloadMenu, downloadItems, Reasoning, fileIcon, Avatar } from './common.jsx';
import { fileUrl, formatTime, prettySize } from './api.js';
import { openFile } from './openFile.js';

const DOCUMENT_KINDS = { docx: 'Documento Word', xlsx: 'Planilha Excel', pdf: 'PDF', odt: 'Documento LibreOffice', ods: 'Planilha LibreOffice', odp: 'Apresentação LibreOffice' };

/** Menu "Refazer com outro modelo". */
function RegenerateMenu({ models, favorites, currentKey, onPick }) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState(null);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const close = e => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const hide = () => setOpen(false);
    window.addEventListener('mousedown', close);
    window.addEventListener('resize', hide);
    return () => { window.removeEventListener('mousedown', close); window.removeEventListener('resize', hide); };
  }, [open]);
  // Posição fixa (não é cortada pela área rolável): abre para cima se houver espaço, senão para baixo.
  function toggle() {
    if (!open) {
      const rect = ref.current.getBoundingClientRect();
      const left = Math.max(8, Math.min(rect.left, window.innerWidth - 296));
      setPos(rect.top > 340 ? { left, bottom: window.innerHeight - rect.top + 6 } : { left, top: rect.bottom + 6 });
    }
    setOpen(o => !o);
  }
  const list = useMemo(() => {
    const q = query.trim().toLowerCase();
    const ok = m => !q || `${m.name} ${m.providerName} ${m.id}`.toLowerCase().includes(q);
    const favs = models.filter(m => favorites.includes(m.key) && ok(m));
    const rest = models.filter(m => !favorites.includes(m.key) && ok(m));
    return [...favs, ...rest].slice(0, 40);
  }, [models, favorites, query]);
  return (
    <span className="regen-menu" ref={ref}>
      <button onClick={toggle} title="Gerar outra resposta com outro modelo e comparar"><Columns2 size={13} /> Outro modelo <ChevronDown size={11} /></button>
      {open && pos && (
        <div className="regen-dropdown" style={pos}>
          <div className="model-search"><Search size={13} /><input autoFocus value={query} onChange={e => setQuery(e.target.value)} placeholder="Buscar modelo" /></div>
          <div className="regen-list">
            {list.map(m => <button key={m.key} className={m.key === currentKey ? 'on' : ''} onClick={() => { setOpen(false); onPick(m.key); }}><strong>{m.name}</strong><small>{m.providerName}</small></button>)}
            {!list.length && <small className="muted pad">Nenhum modelo.</small>}
          </div>
        </div>
      )}
    </span>
  );
}

const AUTO_LABEL = { value: 'custo-benefício', smart: 'maior inteligência', cheap: 'econômico', custom: 'minha ordem' };

function ModelTag({ message, info }) {
  if (message.role !== 'assistant' || !message.model) return null;
  return (
    <span className="model-tag" title={message.autoTried?.length ? `Tentou antes: ${message.autoTried.map(t => `${t.model} (${t.error || 'falhou'})`).join('; ')}` : undefined}>
      {message.backup && !message.auto ? <b className="auto-tag" title="O modelo escolhido não respondeu; este é o modelo de reserva">Reserva{message.autoTried?.length ? ` (${message.autoTried.length}ª troca)` : ''} → </b> : null}
      {message.auto ? <b className="auto-tag">Automático · {AUTO_LABEL[message.auto] || message.auto}{message.autoTried?.length ? ` (${message.autoTried.length + 1}ª opção)` : ''} → </b> : null}
      {info?.name || message.model}{message.servedBy ? ` → ${message.servedBy}` : ''} · {message.providerName || message.providerID}
      {message.effort ? ` · esforço ${effortLabel(message.effort).toLowerCase()}` : ''}{message.web ? ' · internet' : ''}
    </span>
  );
}

export default function MessageItem({
  message, isLastAssistant, user, activeId, modelInfo, currentModel, models, favorites, sending,
  editing, editValue, onEditStart, onEditChange, onEditCancel, onEditSubmit,
  onCopy, onRegenerate, onBranch, onRemember, onUseVersion, onRunPlan, onUndo, onApply, agentAllowed
}) {
  const versions = message.versions || [];
  const all = useMemo(() => {
    const { versions: _drop, ...current } = message;
    return [...versions, current];
  }, [message, versions]);
  const [viewIndex, setViewIndex] = useState(null);
  const [compare, setCompare] = useState(false);
  useEffect(() => { setViewIndex(null); }, [versions.length, message.id]);
  const shownIndex = viewIndex === null ? all.length - 1 : Math.min(viewIndex, all.length - 1);
  const shown = all[shownIndex];
  const isCurrent = shownIndex === all.length - 1;
  const info = shown.role === 'assistant' ? modelInfo(`${shown.providerID}::${shown.model}`) : null;
  const phone = usePhone();
  const provisional = String(message.id).startsWith('local-') || String(message.id).startsWith('err-');

  const mine = message.role === 'user';
  const answer = message.role === 'assistant';
  const idle = !sending && !provisional;
  const favFirst = () => [...models].sort((x, y) => favorites.includes(y.key) - favorites.includes(x.key));
  // Uma lista só de ações. No computador aparecem com o nome; no celular as principais viram ícones e o resto vai para “Mais ações”.
  const actions = [
    shown.text && { id: 'copy', main: true, icon: Clipboard, label: 'Copiar', run: () => onCopy(shown.text) },
    answer && shown.text && activeId && !provisional && isCurrent && { id: 'download', main: true, icon: Download, label: 'Baixar', heading: 'Baixar esta resposta como', items: () => downloadItems({ chatId: activeId, messageId: message.id, texts: [shown.text] }) },
    mine && idle && { id: 'edit', main: true, icon: Pencil, label: 'Editar', run: () => onEditStart(message) },
    mine && !provisional && message.text && { id: 'remember', icon: Brain, label: 'Lembrar', title: 'Guardar na memória para as próximas conversas', run: () => onRemember(message.text) },
    isLastAssistant && idle && { id: 'redo', main: true, icon: RotateCcw, label: `Refazer${currentModel && info?.key !== currentModel.key ? ` com ${currentModel.name}` : ''}`, run: () => onRegenerate() },
    isLastAssistant && idle && { id: 'other', icon: Columns2, label: 'Refazer com outro modelo', search: 'Buscar modelo', items: () => favFirst().map(m => ({ id: m.key, label: m.name, hint: m.providerName, run: () => onRegenerate(m.key) })) },
    answer && agentAllowed && !shown.steps?.length && idle && isCurrent && activeId && namedFiles(shown.text || '').length > 0 && { id: 'apply', icon: FolderDown, label: 'Aplicar na pasta', title: 'Gravar os arquivos desta resposta na pasta de trabalho da conversa, vendo o que muda antes', run: () => onApply?.(shown) },
    answer && shown.checkpoint && isCurrent && idle && agentAllowed && { id: 'undo', icon: Undo2, label: 'Desfazer alterações', title: 'Voltar a pasta de trabalho ao estado de antes desta resposta', run: () => onUndo?.(shown) },
    all.length > 1 && { id: 'compare', icon: Columns2, label: compare ? 'Fechar comparação' : 'Comparar versões', active: compare, run: () => setCompare(c => !c) },
    idle && activeId && onBranch && { id: 'branch', icon: GitBranch, label: 'Ramificar', title: 'Abrir uma nova conversa a partir daqui, sem mexer nesta', run: () => onBranch(message.id) }
  ].filter(Boolean);
  const stats = answer && [shown.durationMs ? `${(shown.durationMs / 1000).toFixed(1)} s` : '', shown.usage?.total_tokens ? `${shown.usage.total_tokens} tokens` : ''].filter(Boolean).join(' · ');

  return (
    <article className={`message-row ${message.role}`}>
      <div className={`message-avatar ${message.role === 'assistant' ? 'assistant-avatar' : 'user-avatar'}`}>
        {message.role === 'assistant' ? <Sparkles size={16} /> : user.avatar ? <Avatar user={user} size={30} /> : <span>{(user.name || user.username).slice(0, 1).toUpperCase()}</span>}
      </div>
      <div className="message-content">
        <div className="message-meta">
          <strong>{message.role === 'assistant' ? 'Cazia' : 'Você'}</strong>
          <ModelTag message={shown} info={info} />
          {shown.role === 'assistant' && shown.webIgnored && <span className="effort-note" title="O modelo não aceita ferramentas; a resposta veio sem pesquisar na internet.">sem internet (modelo não aceita)</span>}
          {shown.role === 'assistant' && shown.effortIgnored && <span className="effort-note" title="O provedor recusou o esforço escolhido; a resposta veio no padrão do modelo.">esforço {effortLabel(shown.effortIgnored).toLowerCase()} não aceito</span>}
          {shown.createdAt && <span>{formatTime(shown.createdAt)}</span>}
          {all.length > 1 && (
            <span className="version-nav" aria-label="Versões da resposta">
              <button onClick={() => setViewIndex(Math.max(0, shownIndex - 1))} disabled={shownIndex === 0} aria-label="Versão anterior"><ChevronLeft size={13} /></button>
              <span>{shownIndex + 1}/{all.length}</span>
              <button onClick={() => setViewIndex(Math.min(all.length - 1, shownIndex + 1))} disabled={isCurrent} aria-label="Próxima versão"><ChevronRight size={13} /></button>
            </span>
          )}
        </div>

        {all.length > 1 && !isCurrent && (
          <div className="version-banner">Você está vendo uma versão anterior.
            <button onClick={() => onUseVersion(message.id, shownIndex)}>Usar esta versão</button>
            <button onClick={() => setViewIndex(null)}>Voltar à atual</button>
          </div>
        )}

        {compare && all.length > 1 ? (
          <div className="compare-grid" style={{ gridTemplateColumns: `repeat(${Math.min(all.length, 3)}, minmax(0, 1fr))` }}>
            {all.map((v, i) => (
              <div className="compare-col" key={v.id || i}>
                <div className="compare-head"><strong>{i + 1}/{all.length}</strong> <ModelTag message={v} info={modelInfo(`${v.providerID}::${v.model}`)} />{i === all.length - 1 && <em>atual</em>}</div>
                {v.error ? <div className="message-error"><AlertCircle size={14} /><span>{v.error}</span></div> : <MarkdownMessage content={v.text || ''} chatId={activeId} />}
                {i !== all.length - 1 && <button className="secondary-button small" onClick={() => onUseVersion(message.id, i)}>Usar esta</button>}
              </div>
            ))}
          </div>
        ) : (
          <>
            {shown.reasoning && <Reasoning text={shown.reasoning} />}
            {shown.todos?.length > 0 && <TodoList todos={shown.todos} />}
            {shown.steps?.length > 0 && <ToolSteps steps={shown.steps} />}
            {shown.folderName && <div className="message-note">Trabalhou na sua pasta “{shown.folderName}”.</div>}
            {shown.compacted > 0 && <div className="message-note" title="Como no Claude Code: as etapas antigas viraram um resumo para a tarefa continuar sem estourar o limite do modelo.">Contexto resumido automaticamente durante a tarefa{shown.compacted > 1 ? ` (${shown.compacted} vezes)` : ''}.</div>}
            {shown.servicesIgnored && <div className="message-note">Este modelo não aceita ferramentas: respondeu sem os seus serviços.</div>}
            {shown.serviceProblems?.length > 0 && <div className="message-note">{shown.serviceProblems.map(p => `${p.name}: ${p.error}`).join(' ')}</div>}
            {shown.noCheckpoint && <div className="message-note">Sem “Desfazer” nesta resposta: a pasta passa de 200 MB.</div>}
            {shown.approvals?.length > 0 && (
              <div className="approval-log">{shown.approvals.map(a => (
                <span key={a.id} className={a.status}>{a.status === 'allowed' ? 'Permitido' : 'Negado'}: {a.service ? `${a.service}, ${actionName(a.tool)}` : a.tool === 'run_command' ? a.args?.command : a.args?.path || a.args?.url}</span>
              ))}</div>
            )}
            {editing ? (
              <div className="edit-box">
                <textarea autoFocus value={editValue} onChange={e => onEditChange(e.target.value)} rows={Math.min(10, editValue.split('\n').length + 1)} />
                <div><button className="secondary-button" onClick={onEditCancel}>Cancelar</button><button className="primary-button" onClick={() => onEditSubmit(message)}>Enviar</button></div>
              </div>
            ) : shown.text ? <MarkdownMessage content={shown.text} chatId={activeId} /> : null}
            {!editing && shown.fileArtifacts?.length > 0 && (
              <div className="file-artifacts">
                {shown.fileArtifacts.map(a => (a.type === 'pptx' ? (
                  <button key={a.id} type="button" className="artifact-card" onClick={() => openFile({ chatId: activeId, src: 'out', path: a.path, name: a.path.split('/').pop() })} title="Abrir a apresentação">
                    <span className="artifact-badge"><Presentation size={17} /></span>
                    <span className="artifact-card-text"><strong>{a.title}</strong><small>Apresentação PowerPoint · ver, editar e baixar</small></span>
                    <PanelRightOpen size={16} className="artifact-card-open" />
                  </button>
                ) : <ArtifactCard key={a.id} source={`tipo: ${a.type || 'html'}\nid: ${a.id}\ntitulo: ${String(a.title || '').replace(/\n/g, ' ')}\n---\n`} closed />))}
              </div>
            )}
            {!editing && shown.documents?.length > 0 && (
              <div className="file-artifacts">
                {shown.documents.map(doc => {
                  const name = doc.path.split('/').pop();
                  const open = () => openFile({ chatId: activeId, src: 'out', path: doc.path, name });
                  return (
                    <div className="document-card" key={doc.path}>
                      <button type="button" className="artifact-card" onClick={open} title={`Abrir ${name}`}>
                        <span className="artifact-badge">{fileIcon({ name })}</span>
                        <span className="artifact-card-text"><strong>{name}</strong><small>{DOCUMENT_KINDS[name.split('.').pop().toLowerCase()] || 'Documento'}, {prettySize(doc.size)}</small></span>
                      </button>
                      <button type="button" className="document-download" onClick={() => downloadWorkspaceFile(activeId, doc.path).catch(open)} title={`Baixar ${name}`} aria-label={`Baixar ${name}`}><Download size={18} /></button>
                    </div>
                  );
                })}
              </div>
            )}
            {shown.files?.length > 0 && (
              <div className="message-files">
                {shown.files.map((file, i) => file.kind === 'image' && file.stored && activeId
                  ? <a key={i} href={fileUrl(`/chats/${activeId}/files/${file.stored}`)} target="_blank" rel="noreferrer" className="message-image"><img src={fileUrl(`/chats/${activeId}/files/${file.stored}`)} alt={file.name} /></a>
                  : file.stored && activeId
                    ? <button className="message-file" key={i} onClick={() => openFile({ chatId: activeId, src: 'upload', path: file.stored, name: file.name })} title={file.note || (file.ocr ? 'Texto reconhecido por OCR' : `Abrir ${file.name}`)}>{fileIcon(file)}{file.name}{file.ocr && <span className="ocr-badge">OCR</span>}{file.note && <AlertCircle size={12} className="warn" />}</button>
                    : <span className="message-file" key={i} title={file.note || (file.ocr ? 'Texto reconhecido por OCR' : '')}>{fileIcon(file)}{file.name}{file.ocr && <span className="ocr-badge">OCR</span>}{file.note && <AlertCircle size={12} className="warn" />}</span>)}
              </div>
            )}
            {shown.stopped && <div className="message-note">{shown.partial ? 'A Cazia reiniciou no meio desta resposta. O que foi feito está guardado: envie “Continue” para seguir de onde parou.' : 'Resposta interrompida.'}</div>}
            {shown.error && <div className="message-error"><AlertCircle size={14} /><span>{shown.error}</span></div>}
            {shown.error && shown.errorHint && <div className="message-hint">{shown.errorHint}</div>}
            {shown.error && isLastAssistant && !sending && !provisional && (() => {
              const alt = models.find(m => m.key === shown.suggest);
              return alt ? <button className="suggest-button" onClick={() => onRegenerate(alt.key)}><RotateCcw size={13} /> Tentar com {alt.name} ({alt.providerName}), que respondeu há pouco</button> : null;
            })()}
            {message.role === 'assistant' && shown.autonomy === 'plan' && isLastAssistant && !sending && !provisional && !shown.error && agentAllowed && (
              <div className="plan-actions">
                <button className="primary-button" onClick={() => onRunPlan?.()}><ClipboardCheck size={15} /> Executar plano</button>
                <span>Ou escreva abaixo o que mudar no plano.</span>
              </div>
            )}
            {!shown.error && shown.adjusted && <div className="message-note" title="A Cazia encurtou a conversa para caber no limite deste modelo.">{shown.adjusted}</div>}
          </>
        )}

        {!editing && (phone ? (
          <div className="message-actions compact">
            {actions.filter(x => x.main).map(x => (x.items
              ? <ActionMenu key={x.id} label={x.label} heading={x.heading} items={x.items} align="start"><x.icon size={18} /></ActionMenu>
              : <button key={x.id} className="icon-button" onClick={x.run} aria-label={x.label} title={x.label}><x.icon size={18} /></button>))}
            {actions.some(x => !x.main) && <ActionMenu label="Mais ações" items={actions.filter(x => !x.main)} align="start"><MoreHorizontal size={18} /></ActionMenu>}
            {stats && <span className="message-stats">{stats}</span>}
          </div>
        ) : (
          <div className="message-actions">
            {actions.map(x => (x.id === 'download' ? <DownloadMenu key={x.id} chatId={activeId} messageId={message.id} text={shown.text} />
              : x.id === 'other' ? <RegenerateMenu key={x.id} models={models} favorites={favorites} currentKey={currentModel?.key} onPick={onRegenerate} />
                : <button key={x.id} onClick={x.run} title={x.title} className={x.active ? 'on' : undefined}><x.icon size={13} /> {x.label}</button>))}
            {stats && <span className="message-stats">{stats}</span>}
          </div>
        ))}
      </div>
    </article>
  );
}
