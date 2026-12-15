// Fase 2 do Agente: lista de tarefas ao vivo, editor do AGENTS.md e seletor da pasta do usuário.
import React, { useEffect, useState } from 'react';
import { ArrowUp, CheckCircle2, Circle, CircleDot, FileCog, Folder, FolderInput, HardDrive, ListChecks, ChevronDown, ChevronRight } from 'lucide-react';
import { Dialog } from './common.jsx';
import { api } from './api.js';

/** Lista de tarefas que o Agente mantém com update_todos. */
export function TodoList({ todos, live = false }) {
  const [open, setOpen] = useState(true);
  if (!todos?.length) return null;
  const done = todos.filter(t => t.status === 'completed').length;
  const current = todos.find(t => t.status === 'in_progress');
  return (
    <div className={`todo-list ${live ? 'live' : ''}`}>
      <button className="todo-head" onClick={() => setOpen(o => !o)} aria-expanded={open}>
        <ListChecks size={14} />
        <span>{live && current ? current.content : 'Tarefas'}</span>
        <span className="todo-count">{done}/{todos.length}</span>
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
      </button>
      <div className="todo-bar"><span style={{ width: `${Math.round((done / todos.length) * 100)}%` }} /></div>
      {open && (
        <ol>
          {todos.map((t, i) => (
            <li key={i} className={t.status}>
              {t.status === 'completed' ? <CheckCircle2 size={14} /> : t.status === 'in_progress' ? <CircleDot size={14} className={live ? 'pulse' : ''} /> : <Circle size={14} />}
              <span>{t.content}</span>
            </li>
          ))}
        </ol>
      )}
    </div>
  );
}

const AGENTS_TEMPLATE = `# Instruções do projeto

## Sobre
- O que é este projeto e para quem.

## Como rodar e testar
- Comando para instalar:
- Comando para rodar:
- Comando para testar:

## Convenções
- Linguagem, estilo, nomes de arquivos.
- O que não mexer.
`;

/** Editor do AGENTS.md: da pasta da conversa (chatId) ou do usuário (sem chatId). */
export function AgentsMdEditor({ chatId, onClose, notify, onSaved }) {
  const endpoint = chatId ? `/chats/${chatId}/workspace/agents-md` : '/agents-md';
  const [text, setText] = useState(null);
  const [dirty, setDirty] = useState(false);
  useEffect(() => { api(endpoint).then(r => setText(r.text || '')).catch(e => { notify(e.message); setText(''); }); }, [endpoint]);
  async function save() {
    try {
      await api(endpoint, { method: 'PUT', json: { text } });
      setDirty(false);
      notify(chatId ? 'AGENTS.md salvo na pasta.' : 'Suas instruções do Agente foram salvas.');
      onSaved?.();
      onClose();
    } catch (e) { notify(e.message); }
  }
  return (
    <Dialog title={chatId ? 'AGENTS.md desta pasta' : 'Minhas instruções do Agente'} icon={FileCog} onClose={onClose} wide
      subtitle={chatId ? 'Instruções do projeto que o Agente lê no começo de toda resposta' : 'Valem para todas as suas conversas no modo Agente (AGENTS.md pessoal)'}
      footer={<><span className="muted">{chatId ? 'O Agente também atualiza este arquivo quando você pede para ele lembrar algo do projeto.' : 'O AGENTS.md de cada pasta tem prioridade sobre estas.'}</span><button className="primary-button" onClick={save} disabled={text === null || !dirty}>Salvar</button></>}>
      {text === null ? <div className="settings-loading">Carregando…</div> : (
        <>
          {!text && <button className="secondary-button small" onClick={() => { setText(AGENTS_TEMPLATE); setDirty(true); }}>Começar com um modelo</button>}
          <textarea className="text-area mono agents-md-text" rows={16} value={text} onChange={e => { setText(e.target.value); setDirty(true); }}
            placeholder={chatId ? 'Ex.: Use Python 3.12 e pytest. Rode os testes com "pytest -q" antes de terminar. Não altere a pasta dados/.' : 'Ex.: Escreva comentários em português. Prefira Python. Sempre crie um README.'} />
        </>
      )}
    </Dialog>
  );
}

/** Seletor da pasta do usuário (só administradores). */
export function FolderPicker({ chatId, current, onClose, notify, onChanged, reference = false }) {
  const [view, setView] = useState(null);
  const [typed, setTyped] = useState(current || '');
  const open = async p => {
    try { const r = await api(`/folders${p ? `?path=${encodeURIComponent(p)}` : ''}`); setView(r); setTyped(r.path); } catch (e) { notify(e.message); }
  };
  useEffect(() => { open(current || ''); }, []);
  async function choose(p) {
    try {
      if (reference) {
        const r = await api(`/chats/${chatId}/ref`, { method: 'PUT', json: { path: p } });
        notify(r.folder ? `Pasta de referência: ${r.folder.name} (${r.files.length} arquivos). Digite @ para citar.` : 'Pasta de referência removida.');
        onChanged?.(r);
        onClose();
        return;
      }
      const r = await api(`/chats/${chatId}/folder`, { method: 'PUT', json: { path: p } });
      notify(r.folder ? `O Agente agora trabalha em ${r.folder.split('/').pop()}.` : 'O Agente voltou a usar a pasta da conversa.');
      onChanged?.();
      onClose();
    } catch (e) { notify(e.message); }
  }
  return (
    <Dialog title={reference ? 'Pasta de referência' : 'Pasta do Agente'} icon={FolderInput} onClose={onClose} wide subtitle={reference ? 'Escolha uma pasta do computador para citar os arquivos dela com @nome' : 'Escolha uma pasta do seu computador para o Agente trabalhar nela (estilo Cowork)'}
      footer={<>
        {reference ? <span className="muted">Só leitura: nada nesta pasta é alterado.</span> : current ? <button className="secondary-button" onClick={() => choose(null)}><HardDrive size={14} /> Voltar à pasta da conversa</button> : <span className="muted">Hoje: pasta interna desta conversa.</span>}
        <button className="primary-button" disabled={!view?.usable} onClick={() => choose(view.path)}>Usar esta pasta</button>
      </>}>
      {!reference && <p className="folder-warn">O Agente vai ler e alterar os <strong>arquivos reais</strong> desta pasta. Os comandos continuam no sandbox (só escrevem nela) e cada resposta guarda um checkpoint para desfazer (pastas até 200 MB). Não são permitidas a pasta pessoal inteira, pastas ocultas, a Biblioteca do sistema e a pasta da Cazia.</p>}
      <div className="folder-path">
        <input className="text-input mono" value={typed} onChange={e => setTyped(e.target.value)} onKeyDown={e => e.key === 'Enter' && open(typed)} placeholder="/Users/…/minha-pasta" />
        <button className="secondary-button" onClick={() => open(typed)}>Ir</button>
      </div>
      <div className="folder-list">
        {view?.parent && <button onClick={() => open(view.parent)}><ArrowUp size={14} /> Pasta acima</button>}
        {view?.folders.map(f => <button key={f.path} onClick={() => open(f.path)}><Folder size={14} /> {f.name}</button>)}
        {view && !view.folders.length && <small className="muted">Sem subpastas.</small>}
      </div>
      {view && !view.usable && <small className="muted">Esta pasta não pode ser usada; entre numa subpasta.</small>}
    </Dialog>
  );
}
