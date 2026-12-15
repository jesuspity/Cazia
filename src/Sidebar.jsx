import React, { useEffect, useMemo, useState } from 'react';
import {
  Archive, ArchiveRestore, Brain, Check, ChevronDown, ChevronRight, Folder, FolderOpen, Download, FolderKanban, KeyRound, LogOut, MessageSquare, Moon, MoreHorizontal, Pencil, Pin, PinOff,
  Plus, Search, Settings2, Sparkles, Sun, Tag, Trash2, Wand2, X, Pencil as Edit, PanelLeftClose, PanelLeftOpen, HelpCircle, UserRound
} from 'lucide-react';
import { fileUrl, groupChats, IS_HOSTED, getServer } from './api.js';
import { Avatar } from './common.jsx';

const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';

export default function Sidebar({
  open, onClose, version, user, theme, onToggleTheme, status, enabledProviders,
  chats, tags, projects, view, onView, query, onQuery, activeId,
  onNewChat, onNewProjectChat, onOpenChat, onChatAction, onNewProject, onEditProject, onOpenSettings, onOpenPersonalize, onOpenAccount, onSignOut, onOpenLibrary, library,
  collapsed = false, onToggleCollapse, onOpenHelp
}) {
  const [userMenu, setUserMenu] = useState(false);
  useEffect(() => {
    if (!userMenu) return undefined;
    const close = e => { if (!e.target.closest?.('.user-bar, .user-menu')) setUserMenu(false); };
    const esc = e => { if (e.key === 'Escape') setUserMenu(false); };
    window.addEventListener('pointerdown', close);
    window.addEventListener('keydown', esc);
    return () => { window.removeEventListener('pointerdown', close); window.removeEventListener('keydown', esc); };
  }, [userMenu]);
  const menuAction = fn => () => { setUserMenu(false); fn?.(); };
  const [menuChat, setMenuChat] = useState(null);
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const archived = view.mode === 'archived';
  const nestProjects = !query && !archived;
  const rootChats = useMemo(() => (nestProjects ? chats.filter(c => !c.projectId || !projects.some(p => p.id === c.projectId)) : chats), [chats, projects, nestProjects]);
  const groups = useMemo(() => (query ? [['Resultados', chats]] : groupChats(rootChats)), [chats, rootChats, query]);
  const byProject = useMemo(() => {
    const map = new Map();
    for (const c of chats) if (c.projectId) { if (!map.has(c.projectId)) map.set(c.projectId, []); map.get(c.projectId).push(c); }
    return map;
  }, [chats]);
  const [openProjects, setOpenProjects] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem('casa-gpt-open-projects') || '[]')); } catch { return new Set(); } });
  const [showAll, setShowAll] = useState(() => new Set());
  const toggleProject = id => setOpenProjects(prev => {
    const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id);
    try { localStorage.setItem('casa-gpt-open-projects', JSON.stringify([...next])); } catch { /* sem armazenamento */ }
    return next;
  });
  // Abre sozinho a pasta do projeto da conversa aberta.
  const activeProjectId = chats.find(c => c.id === activeId)?.projectId;
  useEffect(() => { if (activeProjectId) setOpenProjects(prev => (prev.has(activeProjectId) ? prev : new Set(prev).add(activeProjectId))); }, [activeProjectId]);

  React.useEffect(() => {
    if (!menuChat) return;
    const close = () => setMenuChat(null);
    window.addEventListener('click', close);
    return () => window.removeEventListener('click', close);
  }, [menuChat]);

  function finishRename(id) {
    const title = renameValue.trim();
    setRenaming(null);
    if (title) onChatAction('rename', { id }, title);
  }

  const renderChat = (chat, nested) => {
                const project = !nested && chat.projectId ? projects.find(p => p.id === chat.projectId) : null;
                return (
                  <div className={`history-item-wrap ${nested ? 'nested' : ''} ${activeId === chat.id ? 'active' : ''}`} key={chat.id}>
                    {renaming === chat.id ? (
                      <form className="rename-form" onSubmit={e => { e.preventDefault(); finishRename(chat.id); }}>
                        <input autoFocus value={renameValue} onChange={e => setRenameValue(e.target.value)} onBlur={() => finishRename(chat.id)} onKeyDown={e => e.key === 'Escape' && setRenaming(null)} />
                        <button type="submit" aria-label="Salvar nome"><Check size={14} /></button>
                      </form>
                    ) : (
                      <>
                        <button className="history-item" onClick={() => onOpenChat(chat.id)} onDoubleClick={() => { setRenaming(chat.id); setRenameValue(chat.title); }}>
                          {chat.pinned ? <Pin size={14} /> : <MessageSquare size={14} />}
                          <span className="history-text">
                            <span className="history-title">{chat.title}</span>
                            {chat.snippet && <small className="history-snippet">{chat.snippet}</small>}
                            {(project || chat.tags?.length > 0) && !chat.snippet && (
                              <small className="history-meta">{project && <><span className={`project-dot ${project.color || ''}`} />{project.name}</>}{chat.tags?.slice(0, 2).map(t => <em key={t}>#{t}</em>)}</small>
                            )}
                          </span>
                        </button>
                        <button className="history-more" onClick={e => { e.stopPropagation(); setMenuChat(menuChat === chat.id ? null : chat.id); }} aria-label="Opções"><MoreHorizontal size={16} /></button>
                        {menuChat === chat.id && (
                          <div className="chat-context-menu" onClick={e => e.stopPropagation()}>
                            <button onClick={() => { setMenuChat(null); onChatAction('pin', chat); }}>{chat.pinned ? <><PinOff size={14} /> Desafixar</> : <><Pin size={14} /> Fixar</>}</button>
                            <button onClick={() => { setMenuChat(null); setRenaming(chat.id); setRenameValue(chat.title); }}><Pencil size={14} /> Renomear</button>
                            <button onClick={() => { setMenuChat(null); onChatAction('tags', chat); }}><Tag size={14} /> Etiquetas…</button>
                            <button onClick={() => { setMenuChat(null); onChatAction('move', chat); }}><FolderKanban size={14} /> Mover para projeto…</button>
                            <button onClick={() => { setMenuChat(null); onChatAction('archive', chat); }}>{chat.archived ? <><ArchiveRestore size={14} /> Desarquivar</> : <><Archive size={14} /> Arquivar</>}</button>
                            <a href={fileUrl(`/chats/${chat.id}/export`)} onClick={() => setMenuChat(null)}><Download size={14} /> Exportar (.md)</a>
                            <button className="danger-item" onClick={() => { setMenuChat(null); onChatAction('delete', chat); }}><Trash2 size={14} /> Excluir</button>
                          </div>
                        )}
                      </>
                    )}
                  </div>
                );
  };

  const activeProject = null;

  const userMenuEl = (
    <div className="user-menu" role="menu">
      <div className="user-menu-head"><Avatar user={user} size={38} /><span><strong>{user.name}</strong><small>{user.username}{user.admin ? ' · administrador' : ''}</small></span></div>
      <button className="user-menu-status" role="menuitem" onClick={menuAction(() => onOpenSettings(user.admin ? 'providers' : 'usage'))}>
        <span className={`presence-dot ${enabledProviders.length ? 'on' : 'off'}`} />
        <span>{status.loading ? 'Verificando provedores…' : enabledProviders.length ? `${enabledProviders.length} provedor(es) · ${status.models.length} modelos` : 'Nenhum provedor ativo'}</span>
      </button>
      <hr />
      <button role="menuitem" onClick={menuAction(() => onOpenSettings('account'))}><UserRound size={15} /> Minha conta <small>foto e senha</small></button>
      <button role="menuitem" onClick={menuAction(onOpenPersonalize)}><Brain size={15} /> Personalização e memória</button>
      <button role="menuitem" onClick={menuAction(() => onOpenSettings())}><Settings2 size={15} /> Configurações</button>
      <button role="menuitem" onClick={menuAction(onOpenHelp)}><HelpCircle size={15} /> Ajuda</button>
      <button role="menuitem" onClick={menuAction(onToggleTheme)}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />} Tema {theme === 'dark' ? 'claro' : 'escuro'}</button>
      <hr />
      <button role="menuitem" className="danger" onClick={menuAction(onSignOut)}><LogOut size={15} /> Sair</button>
      <div className="user-menu-foot">{IS_HOSTED ? `Site · programa em ${getServer()}` : 'Rodando neste computador'} · v{version}</div>
    </div>
  );

  if (collapsed) {
    return (
      <aside className="sidebar sidebar-rail" aria-label="Menu recolhido">
        <button className="rail-brand" onClick={onToggleCollapse} title={`Abrir o menu (${MOD} B)`} aria-label="Abrir o menu">
          <img src="./favicon.svg" alt="" width="32" height="32" /><PanelLeftOpen size={16} className="rail-expand" />
        </button>
        <button className="icon-button" onClick={() => onNewChat()} title={`Nova conversa (${MOD} ⇧ O)`} aria-label="Nova conversa"><Plus size={19} /></button>
        <button className="icon-button" onClick={() => { onToggleCollapse(); setTimeout(() => document.querySelector('.history-search input')?.focus(), 60); }} title="Buscar nas conversas" aria-label="Buscar"><Search size={18} /></button>
        <button className="icon-button" onClick={onOpenLibrary} title="Assistentes e skills" aria-label="Assistentes e skills"><Wand2 size={18} /></button>
        <div className="rail-spacer" />
        <div className="sidebar-bottom rail-bottom">
          {userMenu && userMenuEl}
          <div className="user-bar">
            <button className="user-chip" onClick={() => setUserMenu(o => !o)} title="Sua conta" aria-haspopup="menu"><span className="avatar-wrap"><Avatar user={user} size={32} /><span className={`presence ${enabledProviders.length ? 'on' : 'off'}`} /></span></button>
          </div>
          <button className="icon-button settings-gear" onClick={() => onOpenSettings()} title={`Configurações (${MOD} ,)`} aria-label="Configurações"><Settings2 size={18} /></button>
        </div>
      </aside>
    );
  }

  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="sidebar-brand">
        <div className="brand-mark"><img src="./favicon.svg" alt="" width="36" height="36" /></div>
        <div className="brand-copy"><strong>Cazia</strong><span>A IA da sua casa · v{version || '3'}</span></div>
        <button className="icon-button mobile-close" onClick={onClose} aria-label="Fechar menu"><X size={18} /></button>
        <button className="icon-button collapse-toggle" onClick={onToggleCollapse} title={`Recolher o menu (${MOD} B)`} aria-label="Recolher o menu"><PanelLeftClose size={17} /></button>
      </div>

      <button className="new-chat-button" onClick={() => onNewChat()}>
        <Plus size={17} /> <span>Nova conversa</span> <span className="shortcut">{MOD} ⇧ O</span>
      </button>

      <div className="history-search">
        <Search size={15} />
        <input value={query} onChange={e => onQuery(e.target.value)} placeholder="Buscar nas conversas" />
        {query && <button onClick={() => onQuery('')} aria-label="Limpar busca"><X size={13} /></button>}
      </div>

      <div className="side-scroll">
        <button className="library-link" onClick={onOpenLibrary}>
          <Wand2 size={15} /><span>Assistentes e skills</span><em>{(library?.assistants?.length || 0) + (library?.skills?.length || 0) || ''}</em>
        </button>
        <div className="history-heading">
          <span>Projetos</span>
          <button className="icon-button small" onClick={onNewProject} title="Novo projeto"><Plus size={14} /></button>
        </div>
        <div className="project-list">
          {projects.map(p => {
            const list = byProject.get(p.id) || [];
            const expanded = nestProjects && openProjects.has(p.id);
            const full = showAll.has(p.id);
            const shown = full ? list : list.slice(0, 8);
            return (
              <div className="project-block" key={p.id}>
                <div className={`project-item ${expanded ? 'open' : ''}`}>
                  <button className="project-main" onClick={() => (nestProjects ? toggleProject(p.id) : onView({ ...view, mode: 'all', projectId: '' }))} title={p.description || p.name} aria-expanded={expanded}>
                    {expanded ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
                    {expanded ? <FolderOpen size={15} className={`project-icon ${p.color || ''}`} /> : <Folder size={15} className={`project-icon ${p.color || ''}`} />}
                    <span className="project-name">{p.name}</span><span className="count">{list.length || ''}</span>
                  </button>
                  <button className="project-edit" onClick={() => onNewProjectChat(p.id)} aria-label={`Nova conversa em ${p.name}`} title="Nova conversa neste projeto"><Plus size={14} /></button>
                  <button className="project-edit" onClick={() => onEditProject(p)} aria-label={`Editar ${p.name}`} title="Instruções e arquivos do projeto"><Edit size={13} /></button>
                </div>
                {expanded && (
                  <div className="project-chats">
                    {shown.map(chat => renderChat(chat, true))}
                    {!list.length && <div className="history-empty small">Nenhuma conversa ainda. Use o + para começar.</div>}
                    {list.length > 8 && <button className="show-more" onClick={() => setShowAll(prev => { const next = new Set(prev); if (full) next.delete(p.id); else next.add(p.id); return next; })}>{full ? 'Mostrar menos' : `Ver todas (${list.length})`}</button>}
                  </div>
                )}
              </div>
            );
          })}
          {!projects.length && <div className="history-empty small">Projetos reúnem instruções, arquivos e conversas de um assunto.</div>}
        </div>

        {tags.length > 0 && (
          <div className="tag-filter">
            {tags.map(t => <button key={t.name} className={`chip ${view.tag === t.name ? 'on' : ''}`} onClick={() => onView({ ...view, tag: view.tag === t.name ? '' : t.name })}><Tag size={10} /> {t.name}</button>)}
          </div>
        )}

        <div className="view-tabs">
          <button className={!archived ? 'active' : ''} onClick={() => onView({ ...view, mode: 'all' })}>Conversas{!archived ? <span className="count">{rootChats.length}</span> : null}</button>
          <button className={archived ? 'active' : ''} onClick={() => onView({ ...view, mode: 'archived' })}><Archive size={12} /> Arquivadas{archived ? <span className="count">{chats.length}</span> : null}</button>
        </div>
        {view.tag && (
          <div className="filter-note">
            Filtro: {view.tag ? <strong> #{view.tag}</strong> : null}
            <button onClick={() => onView({ ...view, tag: '' })}>limpar</button>
          </div>
        )}

        <div className="history-list">
          {rootChats.length === 0 ? (
            <div className="history-empty">{query ? 'Nenhuma conversa encontrada.' : archived ? 'Nenhuma conversa arquivada.' : 'Suas conversas aparecerão aqui.'}</div>
          ) : groups.map(([group, items]) => (
            <div className="history-group" key={group}>
              <div className="history-group-label">{group}</div>
              {items.map(chat => renderChat(chat, false))}
            </div>
          ))}
        </div>
      </div>

      <div className="sidebar-bottom">
        {userMenu && userMenuEl}
        <div className="user-bar">
          <button className={`user-chip ${userMenu ? 'open' : ''}`} onClick={() => setUserMenu(o => !o)} aria-haspopup="menu" aria-expanded={userMenu} title="Sua conta">
            <span className="avatar-wrap"><Avatar user={user} size={32} /><span className={`presence ${enabledProviders.length ? 'on' : 'off'}`} title={enabledProviders.length ? 'Provedores conectados' : 'Nenhum provedor ativo'} /></span>
            <span className="user-chip-text"><strong>{user.name}</strong><small>{user.username}{user.admin ? ' · admin' : ''}</small></span>
          </button>
          <button className="icon-button settings-gear" onClick={() => onOpenSettings()} title={`Configurações (${MOD} ,)`} aria-label="Configurações"><Settings2 size={17} /></button>
        </div>
      </div>
    </aside>
  );
}
