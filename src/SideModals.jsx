// Janelas da barra lateral: Procurar (conversas) e Artefatos (todos os artefatos criados).
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Archive, Folder, LoaderCircle, MessageSquare, Search, Shapes, X } from 'lucide-react';
import { api } from './api.js';
import { TYPE_ICONS } from './artifactIcons.js';

const norm = text => String(text || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
const when = t => {
  if (!t) return '';
  const d = new Date(t);
  const today = new Date();
  if (d.toDateString() === today.toDateString()) return d.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
  return d.toLocaleDateString('pt-BR', { day: '2-digit', month: 'short', ...(d.getFullYear() !== today.getFullYear() ? { year: 'numeric' } : {}) });
};

function useEsc(onClose) {
  useEffect(() => {
    const esc = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', esc);
    return () => window.removeEventListener('keydown', esc);
  }, [onClose]);
}

/** Procurar: busca no título e no conteúdo das conversas, inclusive as arquivadas. */
export function SearchModal({ chats, projects, onOpenChat, onClose }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState(null);
  const [index, setIndex] = useState(0);
  const listRef = useRef(null);
  useEsc(onClose);
  const projectName = id => projects.find(p => p.id === id)?.name || '';

  useEffect(() => {
    const q = query.trim();
    if (!q) { setFound(null); return undefined; }
    let alive = true;
    const timer = setTimeout(async () => {
      try {
        const [active, archived] = await Promise.all([
          api(`/chats?q=${encodeURIComponent(q)}`),
          api(`/chats?archived=1&q=${encodeURIComponent(q)}`)
        ]);
        if (alive) setFound([...active.chats, ...archived.chats.map(c => ({ ...c, archived: true }))]);
      } catch { if (alive) setFound([]); }
    }, 200);
    return () => { alive = false; clearTimeout(timer); };
  }, [query]);

  const items = found ?? [...chats].sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)).slice(0, 30);
  useEffect(() => setIndex(0), [found]);
  useEffect(() => { listRef.current?.querySelector('.active')?.scrollIntoView({ block: 'nearest' }); }, [index]);

  const open = chat => { onClose(); onOpenChat(chat.id); };
  const onKey = e => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setIndex(i => Math.min(items.length - 1, i + 1)); }
    else if (e.key === 'ArrowUp') { e.preventDefault(); setIndex(i => Math.max(0, i - 1)); }
    else if (e.key === 'Enter' && items[index]) { e.preventDefault(); open(items[index]); }
  };

  return (
    <div className="modal-backdrop palette-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="palette side-search" role="dialog" aria-label="Procurar conversas">
        <div className="palette-input">
          <Search size={17} />
          <input autoFocus value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKey} placeholder="Procurar nas conversas (título e conteúdo)" />
          <button className="icon-button small" onClick={onClose} aria-label="Fechar"><X size={15} /></button>
        </div>
        <div className="palette-list" ref={listRef}>
          <div className="palette-group">{found ? `${found.length} resultado(s)` : 'Recentes'}</div>
          {items.map((chat, i) => (
            <button key={chat.id} className={`palette-item search-item ${i === index ? 'active' : ''}`} onMouseEnter={() => setIndex(i)} onClick={() => open(chat)}>
              {chat.archived ? <Archive size={15} /> : <MessageSquare size={15} />}
              <span className="search-text">
                <strong>{chat.title}</strong>
                {chat.snippet ? <small>{chat.snippet}</small> : chat.projectId && projectName(chat.projectId) ? <small><Folder size={10} /> {projectName(chat.projectId)}</small> : null}
              </span>
              <em>{chat.archived ? 'arquivada · ' : ''}{when(chat.updatedAt)}</em>
            </button>
          ))}
          {found && !found.length && <div className="palette-empty">Nenhuma conversa encontrada.</div>}
        </div>
      </div>
    </div>
  );
}

/** Artefatos: todos os artefatos criados nas conversas; clicar abre a conversa com o artefato. */
export function ArtifactsModal({ onOpenArtifact, onClose }) {
  const [items, setItems] = useState(null);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('');
  const [type, setType] = useState('');
  useEsc(onClose);
  useEffect(() => { api('/artifacts').then(d => setItems(d.artifacts || [])).catch(e => { setError(e.message); setItems([]); }); }, []);

  const types = useMemo(() => {
    const map = new Map();
    for (const a of items || []) map.set(a.type, { label: a.typeLabel, n: (map.get(a.type)?.n || 0) + 1 });
    return [...map].sort((a, b) => b[1].n - a[1].n);
  }, [items]);
  const shown = (items || []).filter(a => (!type || a.type === type) && (!filter.trim() || norm(`${a.title} ${a.chatTitle} ${a.typeLabel}`).includes(norm(filter.trim()))));

  return (
    <div className="modal-backdrop" onMouseDown={e => e.target === e.currentTarget && onClose()}>
      <div className="artifacts-modal" role="dialog" aria-label="Artefatos">
        <div className="artifacts-head">
          <div><h2><Shapes size={18} /> Artefatos</h2><small>Páginas, documentos, planilhas, gráficos e outros criados nas suas conversas.</small></div>
          <button className="icon-button" onClick={onClose} aria-label="Fechar"><X size={17} /></button>
        </div>
        <div className="artifacts-tools">
          <div className="history-search"><Search size={15} /><input autoFocus value={filter} onChange={e => setFilter(e.target.value)} placeholder="Filtrar artefatos" /></div>
          {types.length > 1 && (
            <div className="tag-filter">
              <button className={`chip ${!type ? 'on' : ''}`} onClick={() => setType('')}>Todos {items?.length || ''}</button>
              {types.map(([id, t]) => <button key={id} className={`chip ${type === id ? 'on' : ''}`} onClick={() => setType(type === id ? '' : id)}>{t.label} {t.n}</button>)}
            </div>
          )}
        </div>
        <div className="artifacts-grid">
          {items === null && <div className="palette-empty"><LoaderCircle size={15} className="spin" /> Carregando…</div>}
          {error && <div className="palette-empty">{error}</div>}
          {items && !error && !shown.length && <div className="palette-empty">{items.length ? 'Nenhum artefato com esse filtro.' : 'Nenhum artefato ainda. Peça na conversa, por exemplo: “crie uma página”, “um gráfico” ou “uma planilha”.'}</div>}
          {shown.map(a => {
            const Icon = TYPE_ICONS[a.type] || Shapes;
            return (
              <button key={`${a.chatId}:${a.id}`} className="artifact-card" onClick={() => { onClose(); onOpenArtifact(a.chatId, a.id); }}>
                <span className="artifact-card-icon"><Icon size={18} /></span>
                <span className="artifact-card-text">
                  <strong>{a.title}</strong>
                  <small>{a.typeLabel}{a.versions > 1 ? ` · ${a.versions} versões` : ''} · {when(a.at)}</small>
                  <em><MessageSquare size={10} /> {a.chatTitle}{a.archived ? ' (arquivada)' : ''}</em>
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
