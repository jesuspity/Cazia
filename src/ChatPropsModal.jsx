import React, { useState } from 'react';
import { FolderKanban, Pencil, Tag, X } from 'lucide-react';
import { Dialog } from './common.jsx';

/** Etiquetas de uma conversa. */
export function TagsDialog({ chat, allTags, onSave, onClose }) {
  const [tags, setTags] = useState(chat.tags || []);
  const [input, setInput] = useState('');
  function add(value) {
    const tag = String(value).trim().replace(/\s+/g, ' ').slice(0, 30);
    if (tag && !tags.includes(tag) && tags.length < 10) setTags([...tags, tag]);
    setInput('');
  }
  return (
    <Dialog title="Etiquetas" subtitle={chat.title} icon={Tag} onClose={onClose}
      footer={<><button className="secondary-button" onClick={onClose}>Cancelar</button><button className="primary-button" onClick={() => { onSave([...tags, ...(input.trim() ? [input.trim()] : [])].slice(0, 10)); }}>Salvar</button></>}>
      <div className="chip-row">{tags.map(t => <span className="chip" key={t}>{t}<button onClick={() => setTags(tags.filter(x => x !== t))} aria-label={`Remover ${t}`}><X size={11} /></button></span>)}{!tags.length && <small className="muted">Nenhuma etiqueta ainda.</small>}</div>
      <input autoFocus className="text-input" value={input} placeholder="Digite uma etiqueta e tecle Enter" maxLength={30}
        onChange={e => setInput(e.target.value)} onKeyDown={e => { if (e.key === 'Enter' || e.key === ',') { e.preventDefault(); add(input); } }} />
      {allTags.filter(t => !tags.includes(t.name)).length > 0 && (
        <div className="field-block"><small className="muted">Já usadas:</small>
          <div className="chip-row">{allTags.filter(t => !tags.includes(t.name)).slice(0, 20).map(t => <button className="chip suggest" key={t.name} onClick={() => add(t.name)}>+ {t.name}</button>)}</div>
        </div>
      )}
    </Dialog>
  );
}

/** Trocar o nome da conversa (celular e tablet; no computador o nome é editado na própria lista). */
export function RenameDialog({ chat, onSave, onClose }) {
  const [title, setTitle] = useState(chat.title);
  const name = title.trim();
  return (
    <Dialog title="Renomear conversa" icon={Pencil} onClose={onClose}
      footer={<><button type="button" className="secondary-button" onClick={onClose}>Cancelar</button><button type="submit" form="rename-chat" className="primary-button" disabled={!name}>Salvar</button></>}>
      <form id="rename-chat" onSubmit={e => { e.preventDefault(); if (name) onSave(name); }}>
        <input autoFocus className="text-input" value={title} maxLength={100} aria-label="Nome da conversa" enterKeyHint="done" autoComplete="off"
          onFocus={e => e.target.select()} onChange={e => setTitle(e.target.value)} />
      </form>
    </Dialog>
  );
}

/** Mover a conversa para um projeto (ou tirar de um). */
export function MoveDialog({ chat, projects, onMove, onClose }) {
  return (
    <Dialog title="Mover para projeto" subtitle={chat.title} icon={FolderKanban} onClose={onClose}>
      <div className="pick-list">
        <button className={!chat.projectId ? 'on' : ''} onClick={() => onMove('')}>Nenhum projeto</button>
        {projects.map(p => <button key={p.id} className={chat.projectId === p.id ? 'on' : ''} onClick={() => onMove(p.id)}><span className={`project-dot ${p.color || ''}`} /> {p.name}</button>)}
      </div>
      {!projects.length && <small className="muted">Você ainda não tem projetos. Crie um na barra lateral.</small>}
    </Dialog>
  );
}
