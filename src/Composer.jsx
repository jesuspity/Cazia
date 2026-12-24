import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, AlertCircle, ArrowUp, Bot, Briefcase, Check, ChevronDown, SlidersHorizontal, SquareTerminal, FolderSearch, Cloud, HelpCircle, Globe, MessageSquare, Paperclip, Plug, Square, Telescope, Volume2, X } from 'lucide-react';
import ModelPicker from './ModelPicker.jsx';
import VoiceButton, { joinDictation } from './VoiceButton.jsx';
import { speechSupported } from './speech.js';
import { fileIcon } from './common.jsx';
import { prettySize } from './api.js';
import { AutonomyPicker } from './AgentUI.jsx';
import ActionMenu, { usePhone } from './ActionMenu.jsx';

const GROUP_ORDER = ['Serviços', 'Pasta de referência', 'Pasta do Agente', 'Anexos da conversa'];

export const MAX_FILE_BYTES = 50 * 1024 * 1024;
export const MAX_FILES = 20;
const ACCEPT_HINT = 'PDF (inclusive digitalizado), Word, Excel, PowerPoint, LibreOffice, imagens, texto, código e .zip';

const MODES = [
  { id: 'chat', label: 'Chat', icon: MessageSquare, title: 'Chat: conversa normal. No botão Ferramentas liga Internet, Pesquisa profunda e Executar código.' },
  { id: 'work', label: 'Trabalho', icon: Briefcase, title: 'Trabalho: lê seus documentos e entrega Word, Excel, PowerPoint e PDF prontos na pasta da conversa, sem terminal.', workOnly: true },
  { id: 'agent', label: 'Agente', icon: Bot, title: 'Agente: cria, executa e testa programas na pasta da conversa, dentro do sandbox (pode perguntar antes de agir).', agentOnly: true }
];

const PLACEHOLDERS = {
  chat: 'Envie uma mensagem…',
  agent: 'Peça uma tarefa: criar e testar um programa, organizar planilhas, gerar documentos…',
  work: 'Peça um trabalho: resumir estes PDFs, montar uma planilha, criar uma apresentação, organizar a pasta…',
  plan: 'Descreva a tarefa: o Agente vai investigar e propor um plano antes de mexer em algo…'
};
// No celular a frase precisa caber em uma linha.
const PHONE_PLACEHOLDERS = { chat: 'Envie uma mensagem…', agent: 'Peça uma tarefa…', work: 'Peça um trabalho…', plan: 'Descreva a tarefa…' };

const MODE_HINTS = { chat: 'Conversa normal', work: 'Lê seus documentos e entrega arquivos prontos', agent: 'Cria, executa e testa programas' };
const allowedModes = (allowAgent, allowWork) => MODES.filter(m => (!m.agentOnly || allowAgent) && (!m.workOnly || allowWork));

export function ModeSwitch({ mode, onChange, allowAgent, allowWork = allowAgent, disabled }) {
  return (
    <div className="mode-switch" role="radiogroup" aria-label="Modo">
      {allowedModes(allowAgent, allowWork).map(({ id, label, icon: Icon, title }) => (
        <button key={id} role="radio" aria-checked={mode === id} className={`mode-option ${id} ${mode === id ? 'active' : ''}`}
          onClick={() => onChange(id)} disabled={disabled} title={title}><Icon size={14} /><span>{label}</span></button>
      ))}
    </div>
  );
}

/** Topo do celular com a conversa aberta: o título e, embaixo, o modo. Tocar troca o modo. */
export function ConversationTitle({ title, mode, onChange, allowAgent, allowWork, disabled }) {
  const modes = allowedModes(allowAgent, allowWork);
  const current = modes.find(m => m.id === mode) || modes[0];
  if (modes.length < 2) return <div className="conversation-title"><strong>{title}</strong></div>;
  return (
    <ActionMenu className="conversation-title" align="start" disabled={disabled} heading="Modo desta conversa" label={`${title}. Modo ${current.label}. Trocar o modo`} title={title}
      items={modes.map(m => ({ id: m.id, label: m.label, icon: m.icon, on: m.id === current.id, hint: MODE_HINTS[m.id], run: () => onChange(m.id) }))}>
      <strong>{title}</strong>
      <span className="conversation-mode"><current.icon size={13} aria-hidden="true" />{current.label}<ChevronDown size={13} aria-hidden="true" /></span>
    </ActionMenu>
  );
}

export default function Composer({
  draft, setDraft, attachments, setAttachments, addFiles, dragging, mode, onMode, user, sending, status,
  selectedModel, onSelectModel, favorites, onToggleFavorite, onRefresh, onOpenSettings, currentModel, currentEffort, onEffort,
  autonomy, onAutonomy, webOn, onToggleWeb, researchOn, onToggleResearch, codeOn, onToggleCode, tokenEstimate = 0, refData = null, onDrivePick, onDriveLink, onRefUpload, onRefLocal, onRefClear, isAdmin = false, services = [], connectorsAvailable, canTestModels, connectorsOn, onToggleConnectors, skills = [], onHelp, dictationInterim, setDictationInterim, voiceRef, voiceChat, onVoiceSend, speakOn, onToggleSpeak, speaking, onToggleVoiceChat, notify, onSend, onStop, textareaRef
}) {
  const phone = usePhone();
  const fileInputRef = useRef(null);
  // Menu de skills: aparece quando a mensagem é só "/" ou "/pedaço-do-nome".
  const [slashIndex, setSlashIndex] = useState(0);
  const slash = /^\/([a-z0-9-]*)$/i.exec(draft);
  const slashMatches = slash ? skills.filter(s => s.name.includes(slash[1].toLowerCase())).slice(0, 8) : [];
  const slashOpen = slashMatches.length > 0 && !sending;
  useEffect(() => { setSlashIndex(0); }, [slash?.[1]]);
  const pickSkill = skill => { setDraft(`/${skill.name} `); setTimeout(() => textareaRef.current?.focus(), 0); };

  // Pasta de referência: "@" abre a lista de arquivos da pasta para citar.
  const refInput = useRef(null);
  const [caret, setCaret] = useState(0);
  const [atIndex, setAtIndex] = useState(0);
  const refFiles = refData?.files || [];
  const refModes = true; // a pasta de referência vale para todos os modos, inclusive o Chat
  // Tudo o que pode ser citado com @: serviços ligados, pasta de referência, pasta do Agente e anexos da conversa.
  const mentionable = [
    ...services.map(s => ({ path: s.name, service: true, size: 0, group: 'Serviços' })),
    ...(refModes ? refFiles.map(f => ({ ...f, group: 'Pasta de referência' })) : []),
    ...((mode === 'agent' || mode === 'work') ? (refData?.workspace || []).map(f => ({ ...f, group: 'Pasta do Agente' })) : []),
    ...[...new Set([...(refData?.attached || []), ...attachments.map(f => f.name)])].map(name => ({ path: name, size: 0, group: 'Anexos da conversa' }))
  ].filter((f, i, all) => all.findIndex(x => x.path === f.path && x.group === f.group) === i);
  const at = /(^|\s)@("?)([^\s"@]*)$/.exec(draft.slice(0, caret));
  const atQuery = at ? at[3].toLowerCase() : '';
  const rank = f => (f.path.split('/').pop().toLowerCase().startsWith(atQuery) ? 0 : 1);
  const atMatches = at ? mentionable.filter(f => f.path.toLowerCase().includes(atQuery)).sort((a, b) => GROUP_ORDER.indexOf(a.group) - GROUP_ORDER.indexOf(b.group) || rank(a) - rank(b)).slice(0, 16) : [];
  const atOpen = Boolean(at) && !sending && !slashOpen;
  useEffect(() => { setAtIndex(0); }, [atQuery]);
  const pickRef = file => {
    const start = caret - at[2].length - at[3].length - 1;
    const token = /\s/.test(file.path) ? `@"${file.path}" ` : `@${file.path} `;
    const next = draft.slice(0, start) + token + draft.slice(caret);
    setDraft(next);
    const pos = start + token.length;
    setTimeout(() => { const el = textareaRef.current; if (el) { el.focus(); el.setSelectionRange(pos, pos); setCaret(pos); } }, 0);
  };
  const syncCaret = e => setCaret(e.target.selectionStart ?? 0);
  const [moreMenu, setMoreMenu] = useState(false);
  const [driveMenu, setDriveMenu] = useState(false);
  const [driveUrl, setDriveUrl] = useState('');
  // Menus do composer fecham com Esc ou com um clique fora deles.
  useEffect(() => {
    if (!moreMenu && !driveMenu) return undefined;
    const close = () => { setMoreMenu(false); setDriveMenu(false); };
    const onKey = e => { if (e.key === 'Escape') close(); };
    const onDown = e => { if (!e.target.closest?.('.ref-menu-wrap')) close(); };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onDown);
    return () => { document.removeEventListener('keydown', onKey); document.removeEventListener('mousedown', onDown); };
  }, [moreMenu, driveMenu]);
  // Menu Ferramentas: internet, pesquisa profunda, executar código e conectores.
  const chatLike = mode !== 'agent' && mode !== 'work';
  const extraOptions = [
    { id: 'web', label: 'Internet', icon: Globe, on: webOn, toggle: onToggleWeb, hint: 'Pesquisa e lê páginas e PDFs quando precisa', title: 'O modelo pode pesquisar na internet e ler páginas para responder.' },
    chatLike && { id: 'research', label: 'Pesquisa profunda', icon: Telescope, on: researchOn, toggle: onToggleResearch, hint: 'Relatório com fontes (alguns minutos)', title: 'Para a próxima mensagem: planeja, pesquisa e lê várias fontes e escreve um relatório com citações.' },
    chatLike && status?.codeAvailable && { id: 'code', label: 'Executar código', icon: SquareTerminal, on: codeOn, toggle: onToggleCode, hint: 'Python ou JavaScript para contas, planilhas e gráficos', title: 'O modelo roda Python ou JavaScript num ambiente isolado, sem internet.' },
    speechSupported && { id: 'voicechat', label: 'Conversa por voz', icon: AudioLines, on: voiceChat, toggle: onToggleVoiceChat, hint: 'Você fala, ele responde em voz alta e volta a ouvir', title: 'Conversa por voz: fale, faça uma pausa para enviar; a resposta é lida e o microfone volta sozinho.' },
    speechSupported && { id: 'speak', label: 'Falar as respostas', icon: Volume2, on: speakOn, toggle: onToggleSpeak, hint: 'Lê cada resposta em voz alta', title: 'Falar: ler as respostas em voz alta.' },
    connectorsAvailable && { id: 'connectors', label: 'Conectores', icon: Plug, on: connectorsOn, toggle: onToggleConnectors, hint: services.slice(0, 3).map(s => s.name).join(', ') + (services.length > 3 ? ' e outros' : ''), title: 'Deixa todos os seus serviços à disposição do modelo. Para usar um só, escreva @ e o nome dele.' }
  ].filter(Boolean);
  const toolsOn = extraOptions.filter(o => o.on);

  // Ajusta a altura do campo de texto ao conteúdo.
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
  }, [draft, textareaRef, phone]);

  return (
    <footer className="composer-area">
      {!status.loading && !status.models.length && (
        <button className="connect-inline" onClick={onOpenSettings}><AlertCircle size={15} /> Nenhum modelo disponível. <span>Configurar provedores</span></button>
      )}
      <div className={`composer-box ${dragging ? 'dragging' : ''}`}>
        {attachments.length > 0 && (
          <div className="attachment-preview-list">
            {attachments.map((file, index) => (
              <div className="attachment-preview" key={`${file.name}-${index}`}>
                <span className="attachment-file-icon">{fileIcon(file)}</span>
                <span className="attachment-info"><strong>{file.name}</strong><small>{prettySize(file.size)}</small></span>
                <button onClick={() => setAttachments(prev => prev.filter((_, i) => i !== index))} aria-label={`Remover ${file.name}`}><X size={14} /></button>
              </div>
            ))}
          </div>
        )}
        {slashOpen && (
          <div className="slash-menu" role="listbox" aria-label="Skills">
            {slashMatches.map((skill, i) => (
              <button key={skill.id} role="option" aria-selected={i === slashIndex} className={i === slashIndex ? 'on' : ''}
                onMouseDown={e => { e.preventDefault(); pickSkill(skill); }} onMouseEnter={() => setSlashIndex(i)}>
                <b>/{skill.name}</b><small>{skill.description}</small>
              </button>
            ))}
          </div>
        )}
        {atOpen && (
          <div className="slash-menu mention-menu" role="listbox" aria-label="Serviços e documentos que podem ser citados">
            <div className="mention-head">{services.length ? 'Usar um serviço ou citar um documento' : 'Citar um documento'}{atQuery ? <> · “{atQuery}”</> : null}</div>
            {atMatches.map((file, i) => (
              <React.Fragment key={`${file.group}-${file.path}`}>
                {(i === 0 || atMatches[i - 1].group !== file.group) && <div className="mention-group">{file.group}</div>}
                <button role="option" aria-selected={i === atIndex} className={i === atIndex ? 'on' : ''}
                  onMouseDown={e => { e.preventDefault(); pickRef(file); }} onMouseEnter={() => setAtIndex(i)}>
                  <b>@{file.path.split('/').pop()}</b><small>{file.service ? 'usar nesta mensagem' : file.path.includes('/') ? file.path : file.size ? prettySize(file.size) : ''}</small>
                </button>
              </React.Fragment>
            ))}
            {!atMatches.length && <div className="mention-empty">{mentionable.length ? 'Nada com esse nome.' : 'Ainda não há documentos para citar nesta conversa.'}</div>}
            <div className="mention-actions">
              {refModes && <button onMouseDown={e => { e.preventDefault(); isAdmin ? setDriveMenu(true) : refInput.current?.click(); }}><FolderSearch size={13} /> {refData?.folder ? 'Trocar a pasta de referência' : 'Adicionar uma pasta de referência'}</button>}
              <button onMouseDown={e => { e.preventDefault(); fileInputRef.current?.click(); }}><Paperclip size={13} /> Anexar arquivo</button>
            </div>
          </div>
        )}
        {refModes && refData?.folder && (
          <div className="ref-chip">
            <FolderSearch size={13} /><span><strong>{refData.folder.name}</strong> · {refFiles.length} arquivo(s) · digite <b>@</b> para citar</span>
            <button onClick={onRefClear} aria-label="Remover pasta de referência"><X size={13} /></button>
          </div>
        )}
        {dictationInterim && <div className="dictation-live" aria-live="polite"><span className="thinking-pulse" /> {dictationInterim}</div>}
        <textarea
          ref={textareaRef}
          value={draft}
          onChange={e => { setDraft(e.target.value); syncCaret(e); }}
          onSelect={syncCaret}
          onKeyDown={e => {
            if (atOpen && atMatches.length) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setAtIndex(i => (i + 1) % atMatches.length); return; }
              if (e.key === 'ArrowUp') { e.preventDefault(); setAtIndex(i => (i - 1 + atMatches.length) % atMatches.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickRef(atMatches[atIndex]); return; }
              if (e.key === 'Escape') { e.preventDefault(); setCaret(0); return; }
            }
            if (atOpen && !atMatches.length && e.key === 'Escape') { e.preventDefault(); setCaret(0); return; }
            if (slashOpen) {
              if (e.key === 'ArrowDown') { e.preventDefault(); setSlashIndex(i => (i + 1) % slashMatches.length); return; }
              if (e.key === 'ArrowUp') { e.preventDefault(); setSlashIndex(i => (i - 1 + slashMatches.length) % slashMatches.length); return; }
              if (e.key === 'Enter' || e.key === 'Tab') { e.preventDefault(); pickSkill(slashMatches[slashIndex]); return; }
              if (e.key === 'Escape') { e.preventDefault(); setDraft(''); return; }
            }
            if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); onSend(); }
          }}
          onPaste={e => { const files = Array.from(e.clipboardData?.files || []); if (files.length) { e.preventDefault(); addFiles(files); } }}
          placeholder={dragging ? 'Solte os arquivos aqui…' : (phone ? PHONE_PLACEHOLDERS : PLACEHOLDERS)[(mode === 'agent' || mode === 'work') && autonomy === 'plan' ? 'plan' : mode]}
          rows={1}
        />
        <div className="composer-toolbar">
          <div className="composer-tools">
            <input ref={fileInputRef} type="file" multiple hidden onChange={e => { addFiles(e.target.files); e.target.value = ''; }} />
            <input ref={refInput} type="file" hidden webkitdirectory="" directory="" multiple onChange={e => { onRefUpload?.(e.target.files); e.target.value = ''; }} />
            {/* Anexar (só o clipe): arquivos do computador, Google Drive e pasta de referência num menu só. */}
            <div className="ref-menu-wrap">
              <button className={`composer-tool attach-tool ${driveMenu ? 'open' : ''} ${refData?.folder ? 'on' : ''}`} disabled={sending} onClick={() => setDriveMenu(o => !o)}
                aria-haspopup="menu" aria-expanded={driveMenu} aria-label="Anexar" title="Anexar: arquivos, Google Drive ou uma pasta de referência"><Paperclip size={17} /></button>
              {driveMenu && (
                <div className="ref-menu attach-menu" role="menu">
                  <button role="menuitem" disabled={attachments.length >= MAX_FILES} onClick={() => { setDriveMenu(false); fileInputRef.current?.click(); }} title={ACCEPT_HINT}>
                    <span className="more-icon"><Paperclip size={15} /></span><span className="more-text">Arquivos do computador<small>Até {MAX_FILES} arquivos de 50 MB</small></span>
                  </button>
                  <button role="menuitem" onClick={() => { setDriveMenu(false); onDrivePick?.(); }}>
                    <span className="more-icon"><Cloud size={15} /></span><span className="more-text">Google Drive…<small>Entre com a sua conta e escolha arquivos</small></span>
                  </button>
                  {refModes && (
                    <button role="menuitem" onClick={() => { setDriveMenu(false); refInput.current?.click(); }}>
                      <span className="more-icon"><FolderSearch size={15} /></span><span className="more-text">{refData?.folder ? 'Trocar a pasta de referência…' : 'Pasta de referência…'}<small>Envie uma pasta e cite os arquivos com @nome</small></span>
                    </button>
                  )}
                  {refModes && isAdmin && (
                    <button role="menuitem" onClick={() => { setDriveMenu(false); onRefLocal?.(); }}>
                      <span className="more-icon"><FolderSearch size={15} /></span><span className="more-text">Pasta do computador…<small>Lê direto da pasta (Google Drive, Documentos)</small></span>
                    </button>
                  )}
                  <form className="drive-link" onSubmit={e => { e.preventDefault(); if (driveUrl.trim()) { onDriveLink?.(driveUrl.trim()); setDriveUrl(''); setDriveMenu(false); } }}>
                    <small>Ou cole o link de um arquivo do Drive compartilhado (“Qualquer pessoa com o link”):</small>
                    <div><input className="text-input" value={driveUrl} onChange={e => setDriveUrl(e.target.value)} placeholder="https://drive.google.com/file/d/…" /><button className="secondary-button" disabled={!driveUrl.trim()}>Anexar</button></div>
                  </form>
                </div>
              )}
            </div>
            <div className="ref-menu-wrap">
              <button className={`composer-tool more-tool ${moreMenu ? 'open' : ''}`} disabled={sending} onClick={() => setMoreMenu(o => !o)} aria-haspopup="menu" aria-expanded={moreMenu} aria-label={toolsOn.length ? `Ferramentas. Ligadas: ${toolsOn.map(o => o.label).join(', ')}` : 'Ferramentas'} title="Ferramentas: internet, pesquisa profunda, código e conectores"><SlidersHorizontal size={17} />{phone && toolsOn.length > 0 && <i className="tool-count" aria-hidden="true">{toolsOn.length}</i>}</button>
              {moreMenu && (
                <div className="ref-menu more-menu" role="menu" onMouseLeave={() => { if (!phone) setMoreMenu(false); }}>
                  {extraOptions.map(o => (
                    <button key={o.id} role="menuitemcheckbox" aria-checked={o.on} className={o.on ? 'on' : ''} onClick={() => { o.toggle(); if (o.id === 'research') setMoreMenu(false); }} title={o.title}>
                      <span className="more-icon"><o.icon size={15} /></span><span className="more-text">{o.label}<small>{o.hint}</small></span>{o.on && <Check size={15} className="more-check" />}
                    </button>
                  ))}
                </div>
              )}
            </div>
            {/* No celular os ligados viram o número no botão Ferramentas, para a barra não quebrar em duas linhas. */}
            {!phone && toolsOn.map(o => (
              <button key={o.id} className={`web-toggle on icon-only ${o.id}`} disabled={sending} onClick={o.toggle} title={`${o.label} ligado. Clique para desligar.`} aria-label={`Desligar ${o.label}`}><o.icon size={14} /></button>
            ))}
            {(mode === 'agent' || mode === 'work') && <AutonomyPicker value={autonomy} onChange={onAutonomy} disabled={sending} />}
          </div>
          <div className="composer-actions">
            {tokenEstimate > 0
              ? <span className="enter-hint token-estimate" title="Estimativa aproximada do que vai para o modelo: sua mensagem, anexos já lidos e o histórico enviado (Configurações → Economia de tokens).">≈ {tokenEstimate >= 1000 ? `${(tokenEstimate / 1000).toLocaleString('pt-BR', { maximumFractionDigits: 1 })} mil` : tokenEstimate} tokens</span>
              : <span className="enter-hint">Enter envia · Shift + Enter quebra linha</span>}
            <ModelPicker variant="composer" status={status} selected={selectedModel} onSelect={onSelectModel} favorites={favorites} canTest={canTestModels}
              onToggleFavorite={onToggleFavorite} onRefresh={onRefresh} onOpenSettings={onOpenSettings}
              effort={{ model: currentModel, value: currentEffort, onChange: onEffort, disabled: sending }} />
            <VoiceButton ref={voiceRef} disabled={sending} notify={notify} onSilence={voiceChat ? onVoiceSend : undefined}
              onAppend={text => setDraft(current => joinDictation(current, text))} onInterim={setDictationInterim} />
            {sending
              ? <button className="send-button stop-button" onClick={onStop} title="Interromper resposta"><Square size={14} fill="currentColor" /></button>
              : <button className="send-button" onClick={() => onSend()} disabled={!selectedModel || (!draft.trim() && !dictationInterim && !attachments.length)} title="Enviar"><ArrowUp size={18} /></button>}
          </div>
        </div>
      </div>
      <div className="composer-disclaimer">A IA pode cometer erros. Confira informações importantes. O uso segue as regras e os limites de cada provedor.</div>
    </footer>
  );
}
