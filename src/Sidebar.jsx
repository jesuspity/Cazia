import React, { useEffect, useMemo, useState } from 'react';
import CaziaMark from './CaziaMark.jsx';
import {
  Archive, ArchiveRestore, Brain, CalendarClock, Check, ChevronDown, ChevronRight, Folder, FolderOpen, Download, FolderKanban, LogOut, MessageSquare, Moon, MoreHorizontal, Pencil, Pin, PinOff,
  Loader2, PauseCircle, Plus, Search, Settings, Shapes, Sun, Tag, Trash2, Wand2, X, PanelLeftClose, PanelLeftOpen, HelpCircle, UserRound, NotebookPen, UserPlus, ArrowLeftRight
} from 'lucide-react';
import { fileUrl, groupChats, IS_HOSTED, getServer } from './api.js';
import { Avatar } from './common.jsx';
import ActionMenu, { TOUCH, usePhone } from './ActionMenu.jsx';

const isMac = typeof navigator !== 'undefined' && /Mac/i.test(navigator.platform);
export const MOD = isMac ? '⌘' : 'Ctrl';

export default function Sidebar({
  open, onClose, version, user, theme, onToggleTheme, status, enabledProviders,
  chats, runStates = {}, unseenIds = new Set(), tags, projects, view, onView, query, onQuery, activeId,
  onNewChat, onNewProjectChat, onOpenChat, onChatAction, onNewProject, onEditProject, onProjectAction, onOpenSettings, onOpenPersonalize, onOpenAccount, onSignOut, accounts = [], onSwitchAccount, onAddAccount, onOpenLibrary, library, onOpenNotebook, notebookActive,
  onOpenSearch, onOpenArtifacts, onOpenSchedules, updateAvailable = false, pendingRequests = 0,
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
  const phone = usePhone();
  const [renaming, setRenaming] = useState(null);
  const [renameValue, setRenameValue] = useState('');
  const archived = view.mode === 'archived';
  const nestProjects = !query && !archived;
  const rootChats = useMemo(() => (nestProjects ? chats.filter(c => !c.pinned && (!c.projectId || !projects.some(p => p.id === c.projectId))) : chats), [chats, projects, nestProjects]);
  const pinnedChats = useMemo(() => (nestProjects ? chats.filter(c => c.pinned) : []), [chats, nestProjects]);
  const pinnedProjects = useMemo(() => projects.filter(p => p.pinned), [projects]);
  const otherProjects = useMemo(() => projects.filter(p => !p.pinned), [projects]);
  const groups = useMemo(() => (query ? [['Resultados', chats]] : groupChats(rootChats)), [chats, rootChats, query]);
  // Seções recolhíveis (Fixados, Projetos, Recentes), lembradas neste navegador.
  const [closedSections, setClosedSections] = useState(() => { try { return new Set(JSON.parse(localStorage.getItem('cazia-closed-sections') || '[]')); } catch { return new Set(); } });
  const toggleSection = id => setClosedSections(prev => {
    const next = new Set(prev); if (next.has(id)) next.delete(id); else next.add(id);
    try { localStorage.setItem('cazia-closed-sections', JSON.stringify([...next])); } catch { /* sem armazenamento */ }
    return next;
  });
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

  function finishRename(chat) {
    const title = renameValue.trim();
    setRenaming(null);
    if (title && title !== chat.title) onChatAction('rename', chat, title);
  }

  // No toque, o nome é trocado numa janela: na lista, o teclado cobria o campo e a tela dava zoom.
  const startRename = chat => {
    if (window.matchMedia(TOUCH).matches) { onChatAction('rename', chat); return; }
    setRenaming(chat.id); setRenameValue(chat.title);
  };
  const chatItems = chat => [
    { id: 'pin', icon: chat.pinned ? PinOff : Pin, label: chat.pinned ? 'Desafixar' : 'Fixar', run: () => onChatAction('pin', chat) },
    { id: 'rename', icon: Pencil, label: 'Renomear', run: () => startRename(chat) },
    { id: 'tags', icon: Tag, label: 'Etiquetas…', run: () => onChatAction('tags', chat) },
    { id: 'move', icon: FolderKanban, label: 'Mover para projeto…', run: () => onChatAction('move', chat) },
    { id: 'archive', icon: chat.archived ? ArchiveRestore : Archive, label: chat.archived ? 'Desarquivar' : 'Arquivar', run: () => onChatAction('archive', chat) },
    { id: 'export', icon: Download, label: 'Exportar (.md)', href: fileUrl(`/chats/${chat.id}/export`) },
    { id: 'delete', icon: Trash2, label: 'Excluir', danger: true, run: () => onChatAction('delete', chat) }
  ];
  const projectItems = p => [
    { id: 'pin', icon: p.pinned ? PinOff : Pin, label: p.pinned ? 'Desafixar' : 'Fixar', run: () => onProjectAction?.('pin', p) },
    { id: 'new', icon: Plus, label: 'Nova conversa', run: () => onNewProjectChat(p.id) },
    { id: 'edit', icon: Pencil, label: 'Instruções e arquivos', run: () => onEditProject(p) }
  ];

  const renderChat = (chat, nested) => {
                const project = !nested && chat.projectId ? projects.find(p => p.id === chat.projectId) : null;
                return (
                  <div className={`history-item-wrap ${nested ? 'nested' : ''} ${activeId === chat.id ? 'active' : ''}`} key={chat.id}>
                    {renaming === chat.id ? (
                      <form className="rename-form" onSubmit={e => { e.preventDefault(); finishRename(chat); }}>
                        <input autoFocus value={renameValue} onChange={e => setRenameValue(e.target.value)} onBlur={() => finishRename(chat)} onKeyDown={e => e.key === 'Escape' && setRenaming(null)} />
                        <button type="submit" aria-label="Salvar nome"><Check size={14} /></button>
                      </form>
                    ) : (
                      <>
                        <button className="history-item" onClick={() => onOpenChat(chat.id)} onDoubleClick={() => startRename(chat)}>
                          {runStates[chat.id] === 'waiting' ? <PauseCircle size={14} className="run-wait" aria-label="Aguardando sua permissão" />
                            : runStates[chat.id] ? <Loader2 size={14} className="spin run-spin" aria-label="Respondendo…" />
                              : chat.pinned ? <Pin size={14} /> : <MessageSquare size={14} />}
                          <span className="history-text">
                            <span className="history-title">{chat.title}{unseenIds.has(chat.id) && <i className="unseen-dot" title="Resposta pronta" aria-label="Resposta pronta" />}</span>
                            {runStates[chat.id] ? <small className="history-run">{runStates[chat.id] === 'waiting' ? 'Aguardando sua permissão…' : 'Respondendo…'}</small>
                              : chat.snippet && <small className="history-snippet">{chat.snippet}</small>}
                            {(project || chat.tags?.length > 0) && !chat.snippet && !runStates[chat.id] && (
                              <small className="history-meta">{project && <><span className={`project-dot ${project.color || ''}`} />{project.name}</>}{chat.tags?.slice(0, 2).map(t => <em key={t}>#{t}</em>)}</small>
                            )}
                          </span>
                        </button>
                        <ActionMenu className="history-more" label={`Opções de ${chat.title}`} title="Opções" heading={phone ? chat.title : ''} items={() => chatItems(chat)}><MoreHorizontal size={16} /></ActionMenu>
                      </>
                    )}
                  </div>
                );
  };

  const sectionHead = (id, label, extra = null) => (
    <div className="side-section-head">
      <button onClick={() => toggleSection(id)} aria-expanded={!closedSections.has(id)}>
        <span>{label}</span>{closedSections.has(id) ? <ChevronRight size={12} /> : <ChevronDown size={12} />}
      </button>
      {extra}
    </div>
  );

  const renderProject = p => {
    const list = byProject.get(p.id) || [];
    const expanded = nestProjects && openProjects.has(p.id);
    const full = showAll.has(p.id);
    const shown = full ? list : list.slice(0, 8);
    return (
      <div className="project-block" key={p.id}>
        <div className={`project-item ${expanded ? 'open' : ''}`}>
          <button className="project-main" onClick={() => (nestProjects ? toggleProject(p.id) : onView({ ...view, mode: 'all', projectId: '' }))} title={p.description || p.name} aria-expanded={expanded}>
            {expanded ? <FolderOpen size={15} className={`project-icon ${p.color || ''}`} /> : <Folder size={15} className={`project-icon ${p.color || ''}`} />}
            <span className="project-name">{p.name}</span>
            <span className="count">{list.length || ''}</span>
          </button>
          <button className="project-edit" onClick={() => onNewProjectChat(p.id)} aria-label={`Nova conversa em ${p.name}`} title="Nova conversa neste projeto"><Plus size={14} /></button>
          <ActionMenu className="project-edit" label={`Opções de ${p.name}`} title="Opções" heading={phone ? p.name : ''} items={() => projectItems(p)}><MoreHorizontal size={15} /></ActionMenu>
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
  };

  const userMenuEl = (
    <div className="user-menu" role="menu">
      <div className="user-menu-head"><Avatar user={user} size={38} /><span><strong>{user.name}</strong><small>{user.username}{user.admin ? ' · administrador' : ''}</small></span></div>
      {(accounts.some(a => a.username !== user.username) || onAddAccount) && (
        <div className="user-switch" role="group" aria-label="Trocar de conta">
          <div className="user-switch-label"><ArrowLeftRight size={12} /> Trocar de conta</div>
          {accounts.filter(a => a.username !== user.username).map(a => (
            <button key={a.username} role="menuitem" className="user-switch-row" onClick={menuAction(() => onSwitchAccount?.(a.username))} title={`Entrar como ${a.name}`}>
              <Avatar user={a} size={26} /><span><strong>{a.name}</strong><small>{a.username}{a.admin ? ' · admin' : ''}</small></span>
            </button>
          ))}
          <button role="menuitem" className="user-switch-row add" onClick={menuAction(onAddAccount)}><span className="user-switch-plus"><UserPlus size={14} /></span><span><strong>Adicionar outra conta</strong></span></button>
        </div>
      )}
      <button className="user-menu-status" role="menuitem" onClick={menuAction(() => onOpenSettings(user.admin ? 'providers' : 'usage'))}>
        <span className={`presence-dot ${enabledProviders.length ? 'on' : 'off'}`} />
        <span>{status.loading ? 'Verificando provedores…' : enabledProviders.length ? `${enabledProviders.length} provedor(es) · ${status.models.length} modelos` : 'Nenhum provedor ativo'}</span>
      </button>
      <hr />
      <button role="menuitem" onClick={menuAction(() => onOpenSettings('account'))}><UserRound size={15} /> Minha conta <small>dados e senha</small></button>
      <button role="menuitem" onClick={menuAction(onOpenPersonalize)}><Brain size={15} /> Personalização e memória</button>
      <button role="menuitem" onClick={menuAction(() => onOpenSettings())}><Settings size={15} /> Configurações</button>
      <button role="menuitem" onClick={menuAction(onOpenHelp)}><HelpCircle size={15} /> Ajuda</button>
      <button role="menuitem" onClick={menuAction(onToggleTheme)}>{theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />} Tema {theme === 'dark' ? 'claro' : 'escuro'}</button>
      <hr />
      <button role="menuitem" className="danger" onClick={menuAction(onSignOut)}><LogOut size={15} /> Sair</button>
      <div className="user-menu-foot">{IS_HOSTED ? `Site · programa em ${getServer()}` : 'Rodando neste computador'} · v{version}</div>
    </div>
  );

  // Recolhido só existe na tela larga: em pé, o celular abre o menu inteiro.
  if (collapsed && !phone) {
    return (
      <aside className="sidebar sidebar-rail" aria-label="Menu recolhido">
        <div className="sidebar-body">
        <button className="rail-brand" onClick={onToggleCollapse} title={`Abrir o menu (${MOD} B)`} aria-label="Abrir o menu">
          <img src="./favicon.svg" alt="" width="32" height="32" /><PanelLeftOpen size={16} className="rail-expand" />
        </button>
        <button className="icon-button" onClick={() => onNewChat()} title={`Nova conversa (${MOD} ⇧ O)`} aria-label="Nova conversa"><Plus size={19} /></button>
        <button className="icon-button" onClick={onOpenSearch} title="Procurar conversas" aria-label="Procurar"><Search size={18} /></button>
        <button className={`icon-button ${notebookActive ? 'active' : ''}`} onClick={onOpenNotebook} title="Notebook: estude e crie a partir das suas fontes" aria-label="Notebook"><NotebookPen size={18} /></button>
        <button className="icon-button" onClick={onOpenArtifacts} title="Artefatos" aria-label="Artefatos"><Shapes size={18} /></button>
        <button className="icon-button" onClick={onOpenSchedules} title="Agendamentos" aria-label="Agendamentos"><CalendarClock size={18} /></button>
        <button className="icon-button" onClick={onOpenLibrary} title="Assistentes e skills" aria-label="Assistentes e skills"><Wand2 size={18} /></button>
        </div>
        <div className="sidebar-bottom rail-bottom">
          {userMenu && userMenuEl}
          <div className="user-bar">
            <button className="user-chip" onClick={() => setUserMenu(o => !o)} title="Sua conta" aria-haspopup="menu"><span className="avatar-wrap"><Avatar user={user} size={32} /><span className={`presence ${enabledProviders.length ? 'on' : 'off'}`} /></span></button>
          </div>
          <button className={`icon-button settings-gear ${updateAvailable && !pendingRequests ? 'has-update' : ''}`} onClick={() => onOpenSettings(pendingRequests ? 'users' : updateAvailable ? 'about' : undefined)} title={pendingRequests ? `${pendingRequests} pedido(s) de acesso aguardando (Configurações → Usuários)` : updateAvailable ? 'Há uma atualização disponível (Configurações → Sobre)' : `Configurações (${MOD} ,)`} aria-label={pendingRequests ? `Configurações, ${pendingRequests} pedido(s) de acesso` : updateAvailable ? 'Configurações, atualização disponível' : 'Configurações'}><Settings size={18} />{pendingRequests > 0 && <span className="gear-count">{pendingRequests > 9 ? '9+' : pendingRequests}</span>}</button>
        </div>
      </aside>
    );
  }

  const hasPinned = nestProjects && (pinnedProjects.length > 0 || pinnedChats.length > 0);

  return (
    <aside className={`sidebar ${open ? 'sidebar-open' : ''}`}>
      <div className="sidebar-body">
      <div className="sidebar-brand">
        <div className="brand-mark"><CaziaMark size={36} /></div>
        <div className="brand-copy"><strong>Cazia</strong><span>A IA da sua casa</span><span>Versão {version || '3'}</span></div>
        <button className="icon-button mobile-close" onClick={onClose} aria-label="Fechar menu"><X size={18} /></button>
        <button className="icon-button collapse-toggle" onClick={onToggleCollapse} title={`Recolher o menu (${MOD} B)`} aria-label="Recolher o menu"><PanelLeftClose size={17} /></button>
      </div>

      <nav className="side-nav" aria-label="Atalhos">
        <button className="side-nav-item primary" onClick={() => onNewChat()}><Plus size={17} /><span>Nova conversa</span><kbd>{MOD} ⇧ O</kbd></button>
        <button className="side-nav-item" onClick={onOpenSearch}><Search size={16} /><span>Procurar</span></button>
        <button className={`side-nav-item ${notebookActive ? 'active' : ''}`} onClick={onOpenNotebook} title="Estude e crie a partir das suas fontes (como o NotebookLM)"><NotebookPen size={16} /><span>Notebook</span></button>
        <button className="side-nav-item" onClick={onOpenArtifacts}><Shapes size={16} /><span>Artefatos</span></button>
        <button className="side-nav-item" onClick={onOpenSchedules}><CalendarClock size={16} /><span>Agendamentos</span></button>
        <button className="side-nav-item" onClick={onOpenLibrary}><Wand2 size={16} /><span>Assistentes e skills</span><em>{(library?.assistants?.length || 0) + (library?.skills?.length || 0) || ''}</em></button>
      </nav>

      {query && (
        <div className="history-search">
          <Search size={15} />
          <input value={query} onChange={e => onQuery(e.target.value)} placeholder="Buscar nas conversas" />
          <button onClick={() => onQuery('')} aria-label="Limpar busca"><X size={13} /></button>
        </div>
      )}

      <div className="side-scroll">
        {hasPinned && (
          <div className="side-section">
            {sectionHead('pinned', 'Fixados')}
            {!closedSections.has('pinned') && (
              <div className="project-list">
                {pinnedProjects.map(renderProject)}
                {pinnedChats.map(chat => renderChat(chat, false))}
              </div>
            )}
          </div>
        )}

        <div className="side-section">
          {sectionHead('projects', 'Projetos', <button className="icon-button small" onClick={onNewProject} title="Novo projeto" aria-label="Novo projeto"><Plus size={14} /></button>)}
          {!closedSections.has('projects') && (
            <div className="project-list">
              {otherProjects.map(renderProject)}
              {!projects.length && <div className="history-empty small">Projetos são pastas que reúnem instruções, arquivos e as conversas de um assunto. Use o + para criar.</div>}
              {projects.length > 0 && !otherProjects.length && <div className="history-empty small">Todos os projetos estão em Fixados.</div>}
            </div>
          )}
        </div>

        <div className="side-section">
          {sectionHead('recent', archived ? 'Arquivadas' : 'Recentes', (
            <button className={`icon-button small ${archived ? 'on' : ''}`} onClick={() => onView({ ...view, mode: archived ? 'all' : 'archived' })} title={archived ? 'Voltar às conversas' : 'Ver arquivadas'} aria-label={archived ? 'Voltar às conversas' : 'Ver arquivadas'}>{archived ? <ArchiveRestore size={13} /> : <Archive size={13} />}</button>
          ))}
          {!closedSections.has('recent') && (
            <>
              {tags.length > 0 && (
                <div className="tag-filter">
                  {tags.map(t => <button key={t.name} className={`chip ${view.tag === t.name ? 'on' : ''}`} onClick={() => onView({ ...view, tag: view.tag === t.name ? '' : t.name })}><Tag size={10} /> {t.name}</button>)}
                </div>
              )}
              {view.tag && (
                <div className="filter-note">
                  Filtro: <strong> #{view.tag}</strong>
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
            </>
          )}
        </div>
      </div>
      </div>

      <div className="sidebar-bottom">
        {userMenu && userMenuEl}
        <div className="user-bar">
          <button className={`user-chip ${userMenu ? 'open' : ''}`} onClick={() => setUserMenu(o => !o)} aria-haspopup="menu" aria-expanded={userMenu} title="Sua conta">
            <span className="avatar-wrap"><Avatar user={user} size={32} /><span className={`presence ${enabledProviders.length ? 'on' : 'off'}`} title={enabledProviders.length ? 'Provedores conectados' : 'Nenhum provedor ativo'} /></span>
            <span className="user-chip-text"><strong>{user.name}</strong><small>{user.username}{user.admin ? ' · admin' : ''}</small></span>
          </button>
          <button className={`icon-button settings-gear ${updateAvailable && !pendingRequests ? 'has-update' : ''}`} onClick={() => onOpenSettings(pendingRequests ? 'users' : updateAvailable ? 'about' : undefined)} title={pendingRequests ? `${pendingRequests} pedido(s) de acesso aguardando (Configurações → Usuários)` : updateAvailable ? 'Há uma atualização disponível (Configurações → Sobre)' : `Configurações (${MOD} ,)`} aria-label={pendingRequests ? `Configurações, ${pendingRequests} pedido(s) de acesso` : updateAvailable ? 'Configurações, atualização disponível' : 'Configurações'}><Settings size={17} />{pendingRequests > 0 && <span className="gear-count">{pendingRequests > 9 ? '9+' : pendingRequests}</span>}</button>
        </div>
      </div>
    </aside>
  );
}
