import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import CaziaMark from './CaziaMark.jsx';
import WaterLight from './WaterLight.jsx';
import { setCanRunCode } from './codeRun.js';
import {
  Check, Download, FileText, FolderOpen, Menu, Paperclip, Pencil, Plus, Sparkles, Zap, Code2, Bot, Command, PanelRight, Wand2,
  HelpCircle, Briefcase, FolderKanban, MessageCircleDashed, MoreHorizontal, Search
} from 'lucide-react';
import { ToolSteps, WorkspacePanel, ApprovalCard } from './AgentUI.jsx';
import { TodoList, FolderPicker } from './AgentExtras.jsx';
import { fileFromDriveLink, pickFromDrive } from './drive.js';
import MarkdownMessage from './MarkdownMessage.jsx';
import { effortLabel } from './EffortPicker.jsx';
import { joinDictation } from './VoiceButton.jsx';
import { speak, stopSpeaking, loadNeuralStatus } from './speech.js';
import SettingsModal from './SettingsModal.jsx';
import ConnectScreen from './ConnectScreen.jsx';
import LoginScreen from './LoginScreen.jsx';
import Sidebar, { MOD } from './Sidebar.jsx';
import MessageItem from './MessageItem.jsx';
import Composer, { ConversationTitle, MAX_FILES, MAX_FILE_BYTES, ModeSwitch } from './Composer.jsx';
import Palette from './Palette.jsx';
import { SearchModal, ArtifactsModal } from './SideModals.jsx';
import ProjectModal from './ProjectModal.jsx';
import HelpModal from './HelpModal.jsx';
import ApplyDialog from './ApplyDialog.jsx';
import LibraryModal from './LibraryModal.jsx';
import ArtifactPanel from './ArtifactPanel.jsx';
import Notebooks from './Notebook.jsx';
import FileViewer from './FileViewer.jsx';
import FindBar from './FindBar.jsx';
import { announce, unlockSound } from './doneNotice.js';
import { ArtifactContext } from './ArtifactContext.js';
import { extractArtifacts, scanArtifacts } from './artifacts.js';
import { TagsDialog, MoveDialog, RenameDialog } from './ChatPropsModal.jsx';
import { DownloadMenu, downloadItems, Reasoning, storage, store } from './common.jsx';
import ActionMenu, { usePhone } from './ActionMenu.jsx';
import { api, apiUrl, getServer, getToken, setToken, getAccounts, rememberAccount, forgetAccount, IS_HOSTED, OfflineError, AuthError, streamPost, streamGet, untilBack } from './api.js';
import { openFile } from './openFile.js';

const EMPTY_VIEW = { mode: 'all', projectId: '', tag: '' };

const isTemporaryId = id => String(id || '').startsWith('tmp_');

const MAX_PARALLEL = 4; // limite de respostas ao mesmo tempo (o navegador só mantém ~6 conexões abertas por endereço)

export default function App() {
  const [status, setStatus] = useState({ loading: true, models: [], providers: [], favorites: [] });
  const [chats, setChats] = useState([]);
  const [tags, setTags] = useState([]);
  const [projects, setProjects] = useState([]);
  const [view, setView] = useState(EMPTY_VIEW);
  const [query, setQuery] = useState('');
  const [activeId, setActiveId] = useState(null);
  const [activeMeta, setActiveMeta] = useState(null); // { title, projectId }
  const [messages, setMessages] = useState([]);
  const messagesRef = useRef(messages);
  messagesRef.current = messages;
  // Conversa temporária: não vai para a lista, não usa a memória e é apagada quando a pessoa sai dela.
  const [temporaryNext, setTemporaryNext] = useState(false);
  const temporary = activeId ? isTemporaryId(activeId) : temporaryNext;
  const [findOpen, setFindOpen] = useState(0); // 0 = fechada; muda a cada pedido para focar o campo
  const [draft, setDraft] = useState('');
  const [dictationInterim, setDictationInterim] = useState('');
  const voiceRef = useRef(null);
  const [attachments, setAttachments] = useState([]);
  const [selectedModel, setSelectedModel] = useState(() => storage('casa-gpt-model', ''));
  // Esforço de raciocínio escolhido para cada modelo ({ "provedor::modelo": "high" }).
  const [efforts, setEfforts] = useState(() => { try { return JSON.parse(storage('casa-gpt-effort', '{}')) || {}; } catch { return {}; } });
  // Internet ligada ou desligada (vale para todos os modelos; fica salvo neste navegador).
  const [webOn, setWebOn] = useState(() => storage('cazia-web', '1') === '1');
  const [codeOn, setCodeOn] = useState(() => storage('cazia-code', '0') === '1');
  const [refData, setRefData] = useState(null);
  const [refPicker, setRefPicker] = useState(null);
  const [favorites, setFavorites] = useState([]);
  // Conversas respondendo agora (cada uma em segundo plano, mesmo com outra aberta): { [chatId]: { text, reasoning, steps, … } }.
  const [runs, setRuns] = useState({});
  const [unseen, setUnseen] = useState(() => new Set()); // respostas que terminaram com a conversa fechada
  const streaming = runs[activeId] || null;
  const [mode, setMode] = useState('chat');
  // Autonomia do Agente: a escolha da própria pessoa vale; sem escolha, o padrão do administrador (Automático).
  const [autonomy, setAutonomyState] = useState(() => storage('casa-gpt-autonomy-v2', '') || 'auto');
  const setAutonomy = value => { setAutonomyState(value); store('casa-gpt-autonomy-v2', value); };
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [artifactId, setArtifactId] = useState(null);
  // Arquivo aberto no visualizador (Saída, Referência ou anexo), como um artefato.
  const [viewFile, setViewFile] = useState(null);
  useEffect(() => {
    const onOpen = e => { setArtifactId(null); setViewFile(e.detail); };
    window.addEventListener('cazia-open-file', onOpen);
    return () => window.removeEventListener('cazia-open-file', onOpen);
  }, []);
  useEffect(() => { setViewFile(f => (f?.chatId === activeId ? f : null)); }, [activeId]);
  const [artifactEdits, setArtifactEdits] = useState({});
  const [filesVersion, setFilesVersion] = useState(0);
  const [theme, setThemeState] = useState(() => storage('cazia-theme-own', '') || 'light');
  const setTheme = value => setThemeState(prev => { const next = typeof value === 'function' ? value(prev) : value; store('cazia-theme-own', next); return next; });
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [paletteOpen, setPaletteOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const [updateInfo, setUpdateInfo] = useState(null);
  const [pendingRequests, setPendingRequests] = useState(0);
  const [artifactsOpen, setArtifactsOpen] = useState(false);
  const [notebookOpen, setNotebookOpen] = useState(() => { try { return sessionStorage.getItem('casa-notebook-mode') === '1'; } catch { return false; } });
  useEffect(() => { try { sessionStorage.setItem('casa-notebook-mode', notebookOpen ? '1' : ''); } catch { /* ignore */ } }, [notebookOpen]);
  // Largura da coluna da conversa (muda com o painel de artefatos/pasta): o topo se compacta para nada se sobrepor.
  const [mainWidth, setMainWidth] = useState(0);
  const phone = usePhone();
  const observerRef = useRef(null);
  const mainRef = useCallback(el => {
    observerRef.current?.disconnect();
    if (!el || typeof ResizeObserver === 'undefined') return;
    observerRef.current = new ResizeObserver(([entry]) => setMainWidth(Math.round(entry.contentRect.width)));
    observerRef.current.observe(el);
  }, []);
  const [helpOpen, setHelpOpen] = useState(false);
  const [applyFor, setApplyFor] = useState(null);
  const [settingsTab, setSettingsTab] = useState('');
  const [sidebarCollapsed, setSidebarCollapsed] = useState(() => { try { return localStorage.getItem('cazia-sidebar-collapsed') === '1'; } catch { return false; } });
  const toggleSidebar = () => setSidebarCollapsed(c => { const next = !c; try { localStorage.setItem('cazia-sidebar-collapsed', next ? '1' : '0'); } catch { /* sem armazenamento */ } return next; });
  const [researchOn, setResearchOn] = useState(false);
  const [speakOn, setSpeakOn] = useState(() => storage('casa-gpt-speak', '0') === '1');
  const [voiceChat, setVoiceChat] = useState(false);
  const voiceChatRef = useRef(false);
  const speakOnRef = useRef(speakOn);
  const sendRef = useRef(null);
  const openChatRef = useRef(null);
  const openingRef = useRef(''); // conversa que está carregando
  // Toque no aviso do celular: abre a conversa que terminou.
  useEffect(() => {
    const onMessage = event => { const id = event.data?.type === 'cazia-open-chat' && event.data.chatId; if (id && id !== activeIdRef.current) openChatRef.current?.(id); };
    navigator.serviceWorker?.addEventListener('message', onMessage);
    return () => navigator.serviceWorker?.removeEventListener('message', onMessage);
  }, []);
  voiceChatRef.current = voiceChat;
  speakOnRef.current = speakOn;
  const [connectorsOn, setConnectorsOn] = useState(() => storage('casa-gpt-connectors', '0') === '1');
  const [connectors, setConnectors] = useState([]); // serviços ligados e prontos para usar (só administradores)
  const connectorCount = connectors.length;
  const [libraryOpen, setLibraryOpen] = useState(null); // aba inicial ou null
  const [library, setLibrary] = useState({ skills: [], assistants: [] });
  const [projectModal, setProjectModal] = useState(null);
  const [tagsFor, setTagsFor] = useState(null);
  const [moveFor, setMoveFor] = useState(null);
  const [renameFor, setRenameFor] = useState(null);
  const [toast, setToast] = useState('');
  const [editing, setEditing] = useState(null);
  const [editValue, setEditValue] = useState('');
  const [dragging, setDragging] = useState(false);
  const [offline, setOffline] = useState(null);
  const [user, setUser] = useState(null);
  const [needLogin, setNeedLogin] = useState(false);
  const [accounts, setAccounts] = useState(() => getAccounts());
  const [addingAccount, setAddingAccount] = useState(false);
  const userRef = useRef(null);
  const switchingRef = useRef('');
  const [loginMessage, setLoginMessage] = useState('');

  // Artefatos da conversa (versões da IA + edições do usuário) e o que está sendo escrito agora.
  const artifacts = React.useMemo(() => extractArtifacts(messages, artifactEdits), [messages, artifactEdits]);
  const liveArtifact = React.useMemo(() => {
    const items = streaming?.text ? scanArtifacts(streaming.text) : [];
    const last = items[items.length - 1];
    return last && !last.closed ? last : null;
  }, [streaming?.text]);
  const panelArtifacts = React.useMemo(() => (
    liveArtifact && !artifacts.some(a => a.id === liveArtifact.id)
      ? [...artifacts, { id: liveArtifact.id, type: liveArtifact.type, title: liveArtifact.title, lang: liveArtifact.lang, aiCount: 0, versions: [{ content: '', by: 'ia' }] }]
      : artifacts
  ), [artifacts, liveArtifact]);
  const artifactContext = React.useMemo(() => ({
    open: setArtifactId, activeId: artifactId, byId: Object.fromEntries(artifacts.map(a => [a.id, a]))
  }), [artifacts, artifactId]);
  useEffect(() => { if (liveArtifact?.id) setArtifactId(liveArtifact.id); }, [liveArtifact?.id]);

  function saveArtifactEdit(id, content, base) {
    if (!activeId) return;
    const next = { ...artifactEdits, [id]: [...(artifactEdits[id] || []), { content, at: Date.now(), base }] };
    setArtifactEdits(next);
    api(`/chats/${activeId}`, { method: 'PATCH', json: { artifactEdits: next } }).catch(error => notify(error.message));
    notify('Nova versão salva.');
  }
  const textareaRef = useRef(null);
  const scrollRef = useRef(null);
  const runsRef = useRef({}); // chatId → AbortController das respostas em andamento
  const liveMessagesRef = useRef({}); // chatId → mensagens mais recentes enviadas pelo servidor durante a resposta
  const activeIdRef = useRef(null);
  const chatsRef = useRef([]);
  const sendingRef = useRef(false);
  const stickToBottom = useRef(true);
  const toastTimer = useRef(null);

  const sending = streaming !== null;
  activeIdRef.current = activeId;
  chatsRef.current = chats;
  const runStates = React.useMemo(() => Object.fromEntries(Object.entries(runs).map(([id, run]) => [id, run.approvals?.some(a => a.status === 'pending') ? 'waiting' : 'running'])), [runs]);
  // Fechar a página não interrompe as respostas (elas seguem no servidor), a não ser na conversa temporária, que é apagada.
  const temporaryBusy = Object.keys(runs).some(isTemporaryId);
  useEffect(() => {
    if (!temporaryBusy) return undefined;
    const warn = e => { e.preventDefault(); e.returnValue = ''; };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [temporaryBusy]);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  useEffect(() => {
    const defaults = status.userDefaults;
    if (!defaults) return;
    if (!storage('casa-gpt-autonomy-v2', '')) setAutonomyState(defaults.autonomy);
    if (!storage('cazia-theme-own', '')) setThemeState(defaults.theme);
  }, [status.userDefaults]);

  useEffect(() => { if (selectedModel) store('casa-gpt-model', selectedModel); }, [selectedModel]);

  const notify = useCallback(message => {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(''), 4000);
  }, []);

  const refreshStatus = useCallback(async (force = false) => {
    setStatus(s => ({ ...s, loading: true }));
    try {
      const data = await api(`/status${force ? '?force=1' : ''}`);
      setStatus({ ...data, loading: false });
      setCanRunCode(data.codeAvailable);
      setFavorites(data.favorites || []);
      setSelectedModel(current => {
        if (data.models.some(m => m.key === current)) return current;
        const preferred = [data.defaultModel, 'freellmapi::auto', 'openrouter::openrouter/free', 'groq::openai/gpt-oss-120b'];
        return preferred.map(key => data.models.find(m => m.key === key)).find(Boolean)?.key || data.models.find(m => !m.auto)?.key || current;
      });
      setOffline(null);
      return true;
    } catch (error) {
      setStatus(s => ({ ...s, loading: false, error: error.message }));
      if (error instanceof AuthError) setNeedLogin(true);
      else if (error instanceof OfflineError || IS_HOSTED) setOffline(error.message);
      return false;
    }
  }, []);

  const refreshChats = useCallback(async () => {
    const params = new URLSearchParams();
    if (view.mode === 'archived') params.set('archived', '1');
    if (view.projectId) params.set('project', view.projectId);
    if (view.tag) params.set('tag', view.tag);
    if (query.trim()) params.set('q', query.trim());
    try {
      const data = await api(`/chats?${params}`);
      setChats(data.chats || []);
      setTags(data.tags || []);
    } catch (error) {
      if (!(error instanceof AuthError)) notify(error.message);
    }
  }, [notify, view, query]);

  const refreshLibrary = useCallback(async () => {
    try { const data = await api('/library'); setLibrary({ skills: data.skills || [], assistants: data.assistants || [] }); } catch { /* ignora */ }
    try { const data = await api('/connectors'); setConnectors(data.connectors.filter(c => c.enabled && !c.missing)); } catch { setConnectors([]); }
  }, []);
  const refreshProjects = useCallback(async () => {
    try { setProjects((await api('/projects')).projects || []); } catch { /* ignora */ }
  }, []);

  // Recarrega a lista quando o filtro ou a busca mudam (a busca espera o usuário parar de digitar).
  useEffect(() => {
    if (!user) return undefined;
    const timer = setTimeout(refreshChats, query ? 250 : 0);
    return () => clearTimeout(timer);
  }, [refreshChats, user, query]);

  // Conecta ao programa: verifica a sessão; sem sessão, mostra a tela de login.
  const connect = useCallback(async () => {
    setStatus(s => ({ ...s, loading: true }));
    try {
      const { user: me } = await api('/auth/me');
      setUser(me);
      setNeedLogin(false);
      setOffline(null);
      if (await refreshStatus()) { refreshProjects(); refreshLibrary(); }
    } catch (error) {
      setStatus(s => ({ ...s, loading: false }));
      if (error instanceof AuthError) { setUser(null); setNeedLogin(true); setOffline(null); }
      else setOffline(error.message);
    }
  }, [refreshStatus, refreshProjects, refreshLibrary]);
  useEffect(() => { connect(); }, [connect]);

  // Apaga a conversa temporária no servidor (com as mensagens e os arquivos dela).
  async function dropTemporary() {
    const id = activeIdRef.current;
    if (!isTemporaryId(id)) return;
    runsRef.current[id]?.abort();
    activeIdRef.current = null;
    setActiveId(null); setActiveMeta(null); setMessages([]);
    try { await api(`/chats/${id}`, { method: 'DELETE' }); } catch { /* o servidor limpa as esquecidas */ }
  }
  const confirmLeave = () => !isTemporaryId(activeIdRef.current) || !messages.length || window.confirm('Sair apaga esta conversa temporária. Continuar?');
  /** Sair da conversa aberta. Devolve false se a pessoa preferir ficar na temporária. */
  function leaveChat() {
    if (!confirmLeave()) return false;
    dropTemporary();
    return true;
  }
  useEffect(() => {
    const onHide = event => {
      const id = activeIdRef.current;
      if (event.persisted || !isTemporaryId(id)) return;
      fetch(apiUrl(`/chats/${id}`), { method: 'DELETE', keepalive: true, headers: { Authorization: `Bearer ${getToken()}` } }).catch(() => {});
    };
    window.addEventListener('pagehide', onHide);
    return () => window.removeEventListener('pagehide', onHide);
  }, []);

  function resetView() {
    setTemporaryNext(false); setFindOpen(0); setConnectors([]); openingRef.current = '';
    Object.values(runsRef.current).forEach(c => c.abort());
    setRuns({}); setUnseen(new Set());
    setChats([]); setProjects([]); setTags([]); setView(EMPTY_VIEW); setQuery('');
    setActiveId(null); setActiveMeta(null); setMessages([]); setDraft(''); setAttachments([]);
    setArtifactEdits({}); setArtifactId(null); stopSpeaking(); setVoiceChat(false);
    setSettingsOpen(false); setProjectModal(null); setPaletteOpen(false); setSearchOpen(false); setArtifactsOpen(false);
  }

  // Sessão expirada ou senha trocada: volta para o login.
  useEffect(() => {
    const onLogout = () => { const gone = userRef.current?.username || switchingRef.current; if (gone) setAccounts(forgetAccount(gone)); switchingRef.current = ''; setAddingAccount(false); resetView(); setUser(null); setNeedLogin(true); setLoginMessage('Sua sessão terminou. Entre novamente.'); };
    window.addEventListener('casa-gpt-logout', onLogout);
    return () => window.removeEventListener('casa-gpt-logout', onLogout);
  }, []);

  // Guarda a sessão de cada conta que entrou neste aparelho, para trocar de usuário sem digitar a senha.
  userRef.current = user;
  useEffect(() => { if (user) setAccounts(rememberAccount(user, getToken())); }, [user?.username, user?.name, user?.admin, user?.avatar]); // eslint-disable-line react-hooks/exhaustive-deps

  async function enterAccount(account) {
    resetView();
    setSettingsOpen(false);
    setToken(account.token);
    switchingRef.current = account.username;
    setUser(null);
    await connect();
    switchingRef.current = '';
  }
  async function switchAccount(username) {
    const target = getAccounts().find(a => a.username === username);
    if (!target || target.username === user?.username || !leaveChat()) return;
    await enterAccount(target);
  }
  function addAccount() {
    if (!leaveChat()) return;
    if (temporary) newChat();
    setSettingsOpen(false);
    setAddingAccount(true);
    setNeedLogin(true);
  }
  async function removeAccount(username) {
    const target = getAccounts().find(a => a.username === username);
    if (!target) return;
    try { await fetch(apiUrl('/auth/logout'), { method: 'POST', headers: { Authorization: `Bearer ${target.token}` } }); } catch { /* sem conexão: só esquece */ }
    setAccounts(forgetAccount(username));
  }
  // Sair da conta atual: se houver outra conta neste aparelho, passa para ela; senão volta ao login.
  async function signOut() {
    if (!confirmLeave()) return;
    await dropTemporary(); // antes de sair, enquanto a sessão ainda vale
    const current = user?.username;
    try { await api('/auth/logout', { method: 'POST' }); } catch { /* ignore */ }
    const rest = current ? forgetAccount(current) : getAccounts();
    setAccounts(rest);
    if (rest.length) return enterAccount(rest[0]);
    setToken('');
    resetView();
    setUser(null);
    setLoginMessage('');
    setNeedLogin(true);
    return undefined;
  }

  function openSettings(tab = '') {
    setSettingsTab(typeof tab === 'string' ? tab : '');
    setSettingsOpen(true);
    setSidebarOpen(false);
  }

  // Celular: arrastar da borda esquerda abre o menu; arrastar para a esquerda fecha.
  useEffect(() => {
    let start = null;
    const down = e => {
      if (window.innerWidth > 700 || e.touches.length !== 1) { start = null; return; }
      const t = e.touches[0];
      start = { x: t.clientX, y: t.clientY, edge: t.clientX < 28 };
    };
    const up = e => {
      if (!start) return;
      const t = e.changedTouches[0];
      const dx = t.clientX - start.x;
      const dy = Math.abs(t.clientY - start.y);
      if (dy < 60 && start.edge && dx > 60) setSidebarOpen(true);
      else if (dy < 60 && dx < -70 && document.querySelector('.sidebar.sidebar-open')) setSidebarOpen(false);
      start = null;
    };
    window.addEventListener('touchstart', down, { passive: true });
    window.addEventListener('touchend', up, { passive: true });
    return () => { window.removeEventListener('touchstart', down); window.removeEventListener('touchend', up); };
  }, []);

  // Atalhos: ⌘/Ctrl+K paleta de comandos, ⌘/Ctrl+Shift+O nova conversa, ⌘/Ctrl+, configurações.
  useEffect(() => {
    const onKey = event => {
      const mod = event.metaKey || event.ctrlKey;
      if (!mod) return;
      const key = event.key.toLowerCase();
      if (key === 'k' && !event.shiftKey) { event.preventDefault(); setPaletteOpen(o => !o); }
      else if (key === 'o' && event.shiftKey) { event.preventDefault(); newChat(); }
      else if (key === 'f' && !event.shiftKey && !event.altKey && canFind) {
        // Com o campo já em uso, um segundo ⌘/Ctrl+F abre a busca do próprio navegador.
        if (document.activeElement?.closest?.('.find-bar') || document.querySelector('.modal-backdrop, .dialog-backdrop, .palette')) return;
        event.preventDefault(); setFindOpen(n => n + 1);
      }
      else if (event.key === ',') { event.preventDefault(); openSettings(); }
      else if ((event.key === 'b' || event.key === 'B') && !event.shiftKey && window.innerWidth > 700) { event.preventDefault(); toggleSidebar(); }
      else if (event.key === '/') { event.preventDefault(); setHelpOpen(o => !o); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const el = scrollRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [messages, streaming]);

  function onScroll() {
    const el = scrollRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  const modelInfo = useCallback(key => status.models.find(m => m.key === key), [status.models]);
  const currentModel = modelInfo(selectedModel);
  const currentEffort = currentModel?.effort?.levels?.includes(efforts[selectedModel]) ? efforts[selectedModel] : '';
  function chooseEffort(level) {
    setEfforts(prev => {
      const next = { ...prev };
      if (level) next[selectedModel] = level; else delete next[selectedModel];
      store('casa-gpt-effort', JSON.stringify(next));
      return next;
    });
  }

  function changeMode(next) {
    setMode(next);
    if ((next === 'agent' || next === 'work') && activeId && window.innerWidth > 1100) setWorkspaceOpen(true);
  }

  function toggleWeb() {
    setWebOn(on => {
      store('cazia-web', on ? '0' : '1');
      notify(on ? 'Internet desligada: o modelo responde só com o que sabe.' : 'Internet ligada: o modelo pode pesquisar e ler páginas e PDFs para responder.');
      return !on;
    });
  }

  useEffect(() => { if (user) loadNeuralStatus(true); }, [user]);

  function toggleSpeak() {
    setSpeakOn(on => { store('casa-gpt-speak', on ? '0' : '1'); if (on) stopSpeaking(); else notify('Respostas faladas ligadas (voz do navegador).'); return !on; });
  }
  function toggleVoiceChat() {
    if (voiceChatRef.current) {
      setVoiceChat(false);
      stopSpeaking();
      voiceRef.current?.stopAndFlush?.();
      notify('Conversa por voz desligada.');
    } else {
      stopSpeaking();
      if (voiceRef.current?.canListen && !voiceRef.current.canListen()) {
        notify('Este navegador não reconhece fala contínua. Use o Chrome, o Edge ou o Safari para conversar por voz.');
        return;
      }
      setVoiceChat(true);
      notify('Conversa por voz ligada: fale e faça uma pausa para enviar. Desligue o botão para parar.');
      if (!sendingRef.current && !runsRef.current[activeIdRef.current]) voiceRef.current?.start?.();
    }
  }

  // Estimativa de tokens da próxima mensagem (Economia de tokens): ~3,8 caracteres por token.
  const tokenEstimate = useMemo(() => {
    const saver = status?.tokenSaver;
    if (!saver?.estimate) return 0;
    const recent = messages.slice(-(saver.shortHistory ? 8 : 40));
    const chars = recent.reduce((n, m, i) => n + Math.min((m.text || '').length, saver.compactOld && i < recent.length - 4 ? (m.role === 'assistant' ? 700 : 1500) : Infinity), 0);
    const system = saver.shortPrompt ? 1100 : 6500;
    return Math.ceil((chars + draft.length + system) / 3.8) + attachments.length * 1500;
  }, [status?.tokenSaver, messages, draft, attachments.length]);
  // Pasta de referência da conversa (Trabalho, Agente).
  useEffect(() => { setRefData(null); }, [activeId]);
  useEffect(() => {
    if (activeId && !sending) api(`/chats/${activeId}/ref`).then(setRefData).catch(() => {});
  }, [activeId, sending]);
  async function ensureChatId() {
    if (activeId) return activeId;
    const { chat } = await api('/chats', { method: 'POST', json: { title: temporaryNext ? 'Conversa temporária' : 'Nova conversa', temporary: temporaryNext, projectId: activeMeta?.projectId || '', assistantId: activeMeta?.assistantId || '' } });
    activeIdRef.current = chat.id; openingRef.current = ''; // escreveu aqui: outra conversa que ainda carregava não toma o lugar
    setActiveMeta({ title: chat.title, projectId: chat.projectId || '', assistantId: chat.assistantId || '' });
    setActiveId(chat.id);
    refreshChats();
    return chat.id;
  }
  async function uploadRefFolder(list) {
    const files = Array.from(list || []).filter(f => !f.webkitRelativePath.split('/').some(p => p.startsWith('.') || p === 'node_modules'));
    if (!files.length) return;
    if (files.length > 600) { notify('A pasta tem arquivos demais (limite: 600).'); return; }
    try {
      const id = await ensureChatId();
      const form = new FormData();
      files.forEach(f => form.append('files', f, f.name));
      form.append('paths', JSON.stringify(files.map(f => f.webkitRelativePath || f.name)));
      form.append('name', files[0].webkitRelativePath.split('/')[0] || 'pasta');
      notify(`Enviando a pasta (${files.length} arquivos)…`);
      const r = await api(`/chats/${id}/ref-upload`, { method: 'POST', body: form });
      setRefData(current => ({ ...(current || {}), ...r }));
      if (window.innerWidth > 1100) setWorkspaceOpen(true);
      notify(`Pasta de referência: ${r.folder.name} (${r.files.length} arquivos). Digite @ para citar um arquivo.`);
    } catch (error) { notify(error.message); }
  }
  // Arquivos soltos para a referência (aba Arquivos → Adicionar arquivos): citáveis com @.
  async function uploadRefFiles(list) {
    const files = Array.from(list || []);
    if (!files.length) return;
    try {
      const id = await ensureChatId();
      const form = new FormData();
      files.forEach(f => form.append('files', f, f.name));
      form.append('paths', JSON.stringify(files.map(f => f.name)));
      form.append('name', refData?.folder?.name || 'Arquivos');
      form.append('append', '1');
      notify(`Enviando ${files.length} arquivo(s)…`);
      const r = await api(`/chats/${id}/ref-upload`, { method: 'POST', body: form });
      setRefData(current => ({ ...(current || {}), ...r }));
      notify(`${files.length} arquivo(s) adicionados. Digite @ para citar.`);
    } catch (error) { notify(error.message); }
  }
  async function attachDriveLink(url) {
    try { notify('Baixando do Google Drive…'); const file = await fileFromDriveLink(url); addFiles([file]); notify(`Anexado: ${file.name}`); } catch (error) { notify(error.message); }
  }
  async function attachFromDrive() {
    try {
      const files = await pickFromDrive();
      if (files.length) { addFiles(files); notify(`Anexado(s) do Drive: ${files.map(f => f.name).join(', ')}`); }
    } catch (error) {
      notify(error.message);
      if (error.notConfigured && user?.admin) openSettings('general');
    }
  }
  async function clearRefFolder() {
    if (!activeId) return;
    try { setRefData(await api(`/chats/${activeId}/ref`, { method: 'PUT', json: { path: null } })); notify('Pasta de referência removida.'); } catch (error) { notify(error.message); }
  }
  async function pickRefLocal() {
    try { setRefPicker(await ensureChatId()); } catch (error) { notify(error.message); }
  }
  function toggleCode() {
    setCodeOn(on => { store('cazia-code', on ? '0' : '1'); notify(on ? 'Executar código desligado.' : 'Executar código ligado: o modelo pode rodar Python para contas, planilhas e gráficos.'); return !on; });
  }
  function toggleResearch() {
    setResearchOn(on => { if (!on) notify('Pesquisa profunda ligada para a próxima mensagem (leva alguns minutos).'); return !on; });
  }
  function toggleConnectors() {
    setConnectorsOn(on => { store('casa-gpt-connectors', on ? '0' : '1'); notify(on ? 'Conectores desligados. Para usar um só, escreva @ e o nome dele.' : 'Conectores ligados: o modelo pode usar todos os seus serviços.'); return !on; });
  }

  function startAssistantChat(assistant) {
    // Na tela inicial, a escolha de conversa temporária continua valendo.
    if (newChat('', { temporary: !activeId && temporaryNext }) === false) return;
    setActiveMeta(m => ({ ...(m || { title: '', projectId: '' }), assistantId: assistant.id }));
    if (assistant.model && modelInfo(assistant.model)) setSelectedModel(assistant.model);
    notify(`Assistente: ${assistant.name}`);
  }

  function newChat(forProject, { temporary: next = false } = {}) {
    if (!leaveChat()) return false;
    openingRef.current = '';
    setTemporaryNext(next);
    setFindOpen(0);
    setNotebookOpen(false);
    activeIdRef.current = null;
    setActiveId(null);
    setActiveMeta({ title: '', projectId: typeof forProject === 'string' ? forProject : '', assistantId: '' });
    setMessages([]);
    setDraft('');
    setAttachments([]);
    setEditing(null);
    setMode(m => ((m === 'agent' && user?.agent) || (m === 'work' && user?.work) ? m : 'chat'));
    setWorkspaceOpen(false);
    setArtifactId(null);
    setArtifactEdits({});
    setSidebarOpen(false);
    setTimeout(() => textareaRef.current?.focus(), 0);
    return true;
  }
  // Na tela inicial só liga ou desliga (o que já foi escrito fica); com uma conversa aberta, começa outra.
  function toggleTemporary() {
    if (activeId || messages.length) return newChat(activeMeta?.projectId, { temporary: !temporary });
    setTemporaryNext(!temporaryNext);
    textareaRef.current?.focus();
    return true;
  }

  // Administrador: há atualização no GitHub? (ponto no ícone de Configurações) e aviso depois de atualizar.
  useEffect(() => {
    if (!user?.admin) { setUpdateInfo(null); return undefined; }
    let alive = true;
    api('/update/check').then(info => {
      if (!alive) return;
      setUpdateInfo(info);
      if (info.notice) {
        notify(info.notice.kind === 'rolledback' ? info.notice.message : `Atualizado de ${info.notice.from} para ${info.notice.to}.`);
        api('/update/dismiss', { method: 'POST' }).catch(() => {});
      }
    }).catch(() => {});
    return () => { alive = false; };
  }, [user?.admin, user?.username, notify]);
  // Administrador: pedidos de acesso aguardando aprovação (contador no ícone de Configurações).
  useEffect(() => {
    if (!user?.admin) { setPendingRequests(0); return undefined; }
    const check = () => api('/access-requests').then(d => setPendingRequests(d.requests.length)).catch(() => {});
    check();
    const timer = setInterval(check, 5 * 60000);
    return () => clearInterval(timer);
  }, [user?.admin, user?.username]);

  async function projectAction(kind, project) {
    if (kind !== 'pin') return;
    try {
      await api(`/projects/${project.id}`, { method: 'PATCH', json: { pinned: !project.pinned } });
      await refreshProjects();
    } catch (error) { notify(error.message); }
  }

  async function openChat(id, { artifact, file } = {}) {
    const leaving = id !== activeIdRef.current;
    // Já respondeu a pergunta e a outra conversa ainda está carregando: não pergunta de novo.
    if (leaving && !openingRef.current && !confirmLeave()) return;
    openingRef.current = id;
    setNotebookOpen(false);
    setSidebarOpen(false);
    setEditing(null);
    setUnseen(prev => { if (!prev.has(id)) return prev; const next = new Set(prev); next.delete(id); return next; });
    try {
      const { chat, running } = await api(`/chats/${id}`);
      if (openingRef.current !== id) return; // a pessoa foi para outro lugar enquanto carregava
      // A temporária só é apagada depois que a outra conversa abriu.
      if (leaving) { dropTemporary(); setFindOpen(0); }
      setTemporaryNext(false);
      activeIdRef.current = id;
      setActiveId(id);
      setActiveMeta({ title: chat.title, projectId: chat.projectId || '', assistantId: chat.assistantId || '' });
      setMessages((runsRef.current[id] && liveMessagesRef.current[id]) || chat.messages || []);
      setArtifactEdits(chat.artifactEdits || {});
      setArtifactId(artifact || null);
      if (artifact) setViewFile(null); else if (file) setViewFile(file);
      // O antigo modo Programador (code) virou Chat.
      const chatMode = (chat.mode === 'agent' && user?.agent) || (chat.mode === 'work' && user?.work) ? chat.mode : 'chat';
      setMode(chatMode);
      // Com um artefato aberto, o painel Arquivos espremeria a conversa.
      setWorkspaceOpen(['agent', 'work'].includes(chatMode) && window.innerWidth > 1100 && !artifact && !file);
      setFilesVersion(v => v + 1);
      stickToBottom.current = true;
      if (chat.model && modelInfo(chat.model)) setSelectedModel(chat.model);
      if (running && !runsRef.current[id]) runStream(id, null);
    } catch (error) {
      notify(error.message);
    } finally {
      if (openingRef.current === id) openingRef.current = '';
    }
  }

  function addFiles(list) {
    const incoming = Array.from(list || []).filter(file => {
      if (file.size > MAX_FILE_BYTES) { notify(`${file.name} excede o limite de 50 MB.`); return false; }
      return true;
    });
    setAttachments(prev => {
      const next = [...prev, ...incoming];
      if (next.length > MAX_FILES) notify(`Máximo de ${MAX_FILES} arquivos por mensagem.`);
      return next.slice(0, MAX_FILES);
    });
  }

  /**
   * Envia a mensagem e acompanha a resposta. Sem `form`, só se liga a uma resposta que já está em andamento
   * no servidor (página recarregada, outro aparelho). A resposta não depende desta tela: se a conexão cair,
   * ela continua lá e a tela se liga de novo.
   */
  async function runStream(chatId, form, { restore } = {}) {
    const controller = new AbortController();
    runsRef.current[chatId] = controller;
    liveMessagesRef.current[chatId] = null;
    if (form) sendingRef.current = false;
    const known = new Set(form && activeIdRef.current === chatId ? messagesRef.current.map(m => m.id) : []);
    setRuns(r => ({ ...r, [chatId]: { text: '', reasoning: '', steps: [], approvals: [] } }));
    const upRun = fn => setRuns(r => (r[chatId] ? { ...r, [chatId]: fn(r[chatId]) } : r));
    const here = () => activeIdRef.current === chatId;
    const titleOf = () => (isTemporaryId(chatId) ? 'Conversa temporária' : chatsRef.current.find(c => c.id === chatId)?.title || 'outra conversa');
    const alertUser = (kind, body, extra = {}) => announce(kind, body, { chatId, watching: here(), onOpen: () => { if (!here()) openChatRef.current?.(chatId); }, ...extra });
    if (form) stickToBottom.current = true;
    let finalMessage = null;
    let arrived = !form; // a mensagem chegou ao servidor?
    const askPermission = () => {
      notify(here() ? 'A Cazia está pedindo sua permissão.' : `A Cazia está pedindo sua permissão em “${titleOf()}”.`);
      alertUser('ask', `A Cazia está pedindo sua permissão em “${titleOf()}”.`);
    };
    const listener = {
        signal: controller.signal,
        pulse: true,
        onEvent: event => {
          arrived = true;
          if (event.type === 'snapshot') {
            // Ligou no meio: recebe tudo o que a resposta já tem.
            const { type: _type, startedAt: _startedAt, ...state } = event;
            upRun(s => {
              if (state.approvals.some(a => a.status === 'pending' && !(s.approvals || []).some(x => x.id === a.id))) setTimeout(askPermission);
              return { ...s, ...state };
            });
            setFilesVersion(v => v + 1);
          } else if (event.type === 'chat') {
            liveMessagesRef.current[chatId] = event.chat.messages;
            if (here()) { setMessages(event.chat.messages); setActiveMeta(meta => ({ ...(meta || { projectId: '' }), title: event.chat.title })); }
            setChats(prev => prev.map(c => c.id === chatId ? { ...c, title: event.chat.title, updatedAt: Date.now() } : c));
          } else if (event.type === 'text') {
            upRun(s => ({ ...s, text: s.text + event.delta }));
          } else if (event.type === 'reasoning') {
            upRun(s => ({ ...s, reasoning: s.reasoning + event.delta }));
          } else if (event.type === 'status') {
            upRun(s => ({ ...s, status: event.status }));
          } else if (event.type === 'tool') {
            upRun(s => {
              if (!s) return s;
              const steps = [...s.steps];
              const index = steps.findIndex(x => x.id === event.step.id);
              if (index >= 0) steps[index] = event.step; else steps.push(event.step);
              return { ...s, steps };
            });
          } else if (event.type === 'todos') {
            upRun(s => ({ ...s, todos: event.todos }));
          } else if (event.type === 'approval') {
            upRun(s => {
              if (!s) return s;
              const approvals = [...(s.approvals || [])];
              const index = approvals.findIndex(x => x.id === event.approval.id);
              if (index >= 0) approvals[index] = event.approval; else approvals.push(event.approval);
              return { ...s, approvals };
            });
            if (event.approval.status === 'pending') askPermission();
          } else if (event.type === 'files') {
            if (here()) { setFilesVersion(v => v + 1); if (window.innerWidth > 1100) setWorkspaceOpen(true); }
          } else if (event.type === 'model') {
            upRun(s => ({ ...s, servedBy: event.model }));
          } else if (event.type === 'connectors' && event.unsupported) {
            notify('Este modelo não aceita ferramentas, então respondeu sem os seus serviços. Escolha outro modelo para usá-los.');
          } else if (event.type === 'connectors' && event.problems?.length) {
            notify(event.problems.map(p => `${p.name}: ${p.error}`).join(' '));
          } else if (event.type === 'web' && event.unsupported) {
            notify('Este modelo não aceita ferramentas, então respondeu sem internet. Para pesquisar, use o ChatGPT, Groq · GPT OSS ou Gemini.');
          } else if (event.type === 'effort') {
            upRun(s => ({ ...s, effortIgnored: event.ignored }));
            notify(`Este modelo não aceitou o esforço “${effortLabel(event.ignored)}”; respondendo no padrão dele.`);
          } else if (event.type === 'done') {
            finalMessage = event.message;
          }
        }
    };
    /** A resposta já não está em andamento: busca como a conversa ficou. */
    const settle = async () => {
      const { chat, running } = await api(`/chats/${chatId}`);
      if (running) return false;
      const list = chat.messages || [];
      const last = list.at(-1);
      const fresh = list.some(m => !known.has(m.id));
      if (!arrived && !fresh) {
        if (here()) { setMessages(list); restore?.(); }
        throw new Error(restore ? 'A mensagem não chegou à Cazia porque a conexão caiu. Ela voltou para a caixa de texto: envie de novo.' : 'O pedido não chegou à Cazia porque a conexão caiu. Tente de novo.');
      }
      if (last?.role === 'assistant') { if (here()) setMessages(list.slice(0, -1)); finalMessage = last; return true; }
      if (here()) setMessages(list);
      throw new Error('A Cazia reiniciou no meio desta resposta. Toque em refazer, ou envie “Continue”.');
    };
    try {
      let pending = form;
      for (let tries = 0; !finalMessage; tries += 1) {
        const before = Date.now();
        try {
          if (pending) await streamPost(`/chats/${chatId}/messages`, pending, listener);
          else {
            const live = await streamGet(`/chats/${chatId}/run`, listener).catch(error => { if (error.status === 404) return false; throw error; });
            if (!live && await settle()) break;
          }
        } catch (error) {
          if (pending && error.data?.running) { restore?.(); notify(error.message); arrived = true; pending = null; continue; }
          if (!error.lost && !(error instanceof OfflineError)) throw error;
        }
        pending = null;
        if (finalMessage || controller.signal.aborted) break;
        if (Date.now() - before > 20_000) tries = 0;
        upRun(s => ({ ...s, status: arrived ? 'Sem conexão. A tarefa continua no servidor; reconectando…' : 'Sem conexão. Reconectando…' }));
        await untilBack(Math.min(15_000, 800 * 2 ** tries), controller.signal);
      }
    } catch (error) {
      if (error.name !== 'AbortError') {
        finalMessage = { id: `err-${Date.now()}`, role: 'assistant', text: '', error: error.message, createdAt: Date.now() };
      }
    }
    const visible = here();
    const stopped = controller.signal.aborted;
    delete runsRef.current[chatId];
    delete liveMessagesRef.current[chatId];
    if (controller.signal.aborted && !finalMessage) {
      // Esta tela se desligou da resposta: mostra como a conversa está no servidor.
      if (here()) { try { const { chat } = await api(`/chats/${chatId}`); setMessages(chat.messages); } catch { /* ignore */ } }
    } else if (finalMessage && visible && here()) {
      setMessages(prev => [...prev, finalMessage]);
      if (finalMessage.error) notify(finalMessage.error);
      const made = [...scanArtifacts(finalMessage.text || '').filter(a => a.hasContent), ...(finalMessage.fileArtifacts || [])];
      const lastMade = made[made.length - 1];
      if (lastMade?.type === 'pptx') openFile({ chatId, src: 'out', path: lastMade.path, name: lastMade.path.split('/').pop() });
      else if (lastMade) setArtifactId(lastMade.id);
    } else if (finalMessage && !finalMessage.stopped && !(isTemporaryId(chatId) && stopped)) {
      // Terminou com outra conversa aberta: o servidor já guardou a resposta; só avisa.
      setUnseen(prev => new Set(prev).add(chatId));
      notify(finalMessage.error ? `Falha em “${titleOf()}”: ${finalMessage.error}` : `Resposta pronta em “${titleOf()}”.`);
    }
    setRuns(r => { const { [chatId]: _done, ...rest } = r; return rest; });
    const speakNow = here() && !finalMessage?.stopped;
    const reading = speakNow && (speakOnRef.current || voiceChatRef.current) && finalMessage?.text;
    if (finalMessage && !stopped && !finalMessage.stopped) alertUser(finalMessage.error ? 'error' : 'done', finalMessage.error ? `Não consegui responder em “${titleOf()}”.` : `Resposta pronta em “${titleOf()}”.`, { silent: Boolean(reading) });
    if (speakNow && (speakOnRef.current || voiceChatRef.current) && finalMessage?.text && !finalMessage.error) {
      speak(finalMessage.text, { onFallback: m => notify(`Voz neural indisponível (${m}); usei a voz do navegador.`), onEnd: () => { if (voiceChatRef.current) voiceRef.current?.start?.(); } });
    } else if (speakNow && voiceChatRef.current) voiceRef.current?.start?.();
    setFilesVersion(v => v + 1);
    refreshChats();
    refreshProjects();
  }

  sendRef.current = (...a) => sendMessage(...a);
  openChatRef.current = openChat;

  // Respostas que continuaram no servidor (página recarregada, celular que dormiu, outro aparelho): a tela se liga a elas.
  const syncRuns = async () => {
    if (!userRef.current || !getToken()) return;
    try {
      const { runs: live } = await api('/runs');
      for (const { chatId } of live) {
        if (runsRef.current[chatId] || isTemporaryId(chatId) || Object.keys(runsRef.current).length >= MAX_PARALLEL) continue;
        runStream(chatId, null);
      }
    } catch { /* tenta de novo quando a tela voltar */ }
  };
  const syncRunsRef = useRef(null);
  syncRunsRef.current = syncRuns;
  useEffect(() => {
    const back = () => { if (document.visibilityState === 'visible') syncRunsRef.current?.(); };
    if (user) back();
    document.addEventListener('visibilitychange', back);
    window.addEventListener('online', back);
    return () => { document.removeEventListener('visibilitychange', back); window.removeEventListener('online', back); };
  }, [user?.username]); // eslint-disable-line react-hooks/exhaustive-deps

  async function sendMessage(textOverride, { includeComposer = true, autonomyOverride = '' } = {}) {
    if (sendingRef.current || (activeIdRef.current && runsRef.current[activeIdRef.current])) return;
    if (Object.keys(runsRef.current).length >= MAX_PARALLEL) { notify(`Já há ${MAX_PARALLEL} conversas respondendo ao mesmo tempo. Espere uma terminar.`); return; }
    stopSpeaking();
    // Se o ditado estiver ligado, para e inclui o trecho que ainda estava sendo reconhecido.
    const spoken = textOverride === undefined ? voiceRef.current?.stopAndFlush?.() || '' : '';
    const text = (textOverride ?? joinDictation(draft, spoken)).trim();
    const files = includeComposer ? attachments : [];
    const relisten = () => { if (voiceChatRef.current) voiceRef.current?.start?.(); };
    if (!text && !files.length) { relisten(); return; }
    if (!selectedModel) { openSettings(); notify('Selecione um modelo ou ative um provedor.'); relisten(); return; }
    unlockSound();
    sendingRef.current = true;
    let chatId;
    try { chatId = await ensureChatId(); } catch (error) { notify(error.message); sendingRef.current = false; relisten(); return; }
    const form = new FormData();
    form.append('text', text);
    form.append('model', selectedModel);
    form.append('mode', mode);
    if (mode === 'agent' || mode === 'work') form.append('autonomy', autonomyOverride || autonomy);
    if (currentEffort) form.append('effort', currentEffort);
    if (webOn) form.append('web', '1');
    if (codeOn && mode !== 'agent' && mode !== 'work') form.append('code', '1');
    if (researchOn && mode !== 'agent' && mode !== 'work') form.append('research', '1');
    if (connectorsOn && connectorCount) form.append('connectors', '1');
    if (researchOn) setResearchOn(false);
    files.forEach(file => form.append('files', file));
    setMessages(prev => [...prev, { id: `local-${Date.now()}`, role: 'user', text, files: files.map(f => ({ name: f.name, mime: f.type, size: f.size })), createdAt: Date.now() }]);
    if (includeComposer) { setDraft(''); setAttachments([]); }
    await runStream(chatId, form, { restore: () => { setDraft(d => d || text); if (includeComposer) setAttachments(prev => (prev.length ? prev : files)); } });
  }

  // Refaz a última resposta (com o modelo escolhido, se informado); a anterior fica guardada como outra versão.
  async function regenerate(modelKey) {
    if (sendingRef.current || !activeId || runsRef.current[activeId]) return;
    unlockSound();
    sendingRef.current = true;
    const key = typeof modelKey === 'string' ? modelKey : selectedModel;
    if (key !== selectedModel) setSelectedModel(key);
    const effort = modelInfo(key)?.effort?.levels?.includes(efforts[key]) ? efforts[key] : '';
    setMessages(prev => {
      const copy = [...prev];
      while (copy.length && copy.at(-1).role === 'assistant') copy.pop();
      return copy;
    });
    const form = new FormData();
    form.append('model', key);
    form.append('mode', mode);
    if (mode === 'agent' || mode === 'work') form.append('autonomy', autonomy);
    if (effort) form.append('effort', effort);
    if (webOn) form.append('web', '1');
    if (codeOn && mode !== 'agent' && mode !== 'work') form.append('code', '1');
    if (connectorsOn && connectorCount) form.append('connectors', '1');
    form.append('regenerate', '1');
    await runStream(activeId, form);
  }

  async function submitEdit(message) {
    const text = editValue.trim();
    if (!text) return;
    try {
      const { chat } = await api(`/chats/${activeId}/truncate`, { method: 'POST', json: { messageId: message.id } });
      setMessages(chat.messages);
      setEditing(null);
      await sendMessage(text, { includeComposer: false });
    } catch (error) {
      notify(error.message);
    }
  }

  /** Parar: quem interrompe é o servidor, que guarda o que já foi feito e devolve a resposta parcial. */
  async function stop() {
    const chatId = activeIdRef.current;
    const mine = runsRef.current[chatId];
    if (!mine) return;
    setRuns(r => (r[chatId] ? { ...r, [chatId]: { ...r[chatId], status: 'Parando…' } } : r));
    try {
      await api(`/chats/${chatId}/stop`, { method: 'POST' });
      setTimeout(() => { if (runsRef.current[chatId] === mine) mine.abort(); }, 8000);
    } catch (error) {
      if (error.status === 404) return mine.abort();
      notify('Sem conexão com a Cazia: não consegui parar a tarefa. Tente de novo quando a conexão voltar.');
    }
  }

  async function decideApproval(approval, decision) {
    try { await api(`/chats/${activeId}/approvals/${approval.id}`, { method: 'POST', json: { decision } }); } catch (error) { notify(error.message); }
  }

  // "Executar plano": sai do modo Plano e pede ao Agente para seguir o plano aprovado.
  function runPlan() {
    const next = autonomy === 'plan' ? 'auto' : autonomy;
    setAutonomy(next);
    sendMessage('Aprovado. Execute o plano acima, passo a passo, e teste no final.', { includeComposer: false, autonomyOverride: next });
  }

  async function undoChanges(message) {
    if (!window.confirm('Voltar a pasta de trabalho ao estado de antes desta resposta?\n\nArquivos criados ou alterados por ela (e pelas respostas seguintes) serão desfeitos. O estado atual fica guardado, então dá para refazer depois. Pastas como node_modules e .venv não são mexidas.')) return;
    try {
      const result = await api(`/chats/${activeId}/checkpoints/${message.checkpoint}/restore`, { method: 'POST' });
      setFilesVersion(v => v + 1);
      if (window.innerWidth > 1100) setWorkspaceOpen(true);
      notify(`Pasta restaurada (${result.files} arquivo(s)).`);
    } catch (error) { notify(error.message); }
  }

  async function branchFrom(messageId) {
    if (sending || !activeId) return;
    try {
      const { chat } = await api(`/chats/${activeId}/branch`, { method: 'POST', json: { messageId } });
      await refreshChats();
      await openChat(chat.id);
      notify('Conversa ramificada: a original continua como estava.');
    } catch (error) { notify(error.message); }
  }

  async function rememberText(text) {
    try { await api('/memory', { method: 'POST', json: { text: text.slice(0, 300) } }); notify('Guardado na memória. Veja e edite em Personalização.'); } catch (error) { notify(error.message); }
  }

  async function useVersion(messageId, index) {
    try {
      const { message } = await api(`/chats/${activeId}/messages/${messageId}/version`, { method: 'POST', json: { index } });
      setMessages(prev => prev.map(m => m.id === messageId ? message : m));
    } catch (error) { notify(error.message); }
  }

  async function patchChat(id, body) {
    try {
      const { chat } = await api(`/chats/${id}`, { method: 'PATCH', json: body });
      if (id === activeId) setActiveMeta(m => ({ ...m, title: chat.title, projectId: chat.projectId || '' }));
      await Promise.all([refreshChats(), refreshProjects()]);
    } catch (error) { notify(error.message); }
  }

  async function chatAction(kind, chat, extra) {
    if (kind === 'pin') return patchChat(chat.id, { pinned: !chat.pinned });
    if (kind === 'rename') return extra ? patchChat(chat.id, { title: extra }) : setRenameFor(chat);
    if (kind === 'archive') { await patchChat(chat.id, { archived: !chat.archived }); notify(chat.archived ? 'Conversa desarquivada.' : 'Conversa arquivada. Veja em “Arquivadas”.'); return undefined; }
    if (kind === 'tags') return setTagsFor(chat);
    if (kind === 'move') return setMoveFor(chat);
    if (kind === 'delete') {
      if (!window.confirm('Excluir esta conversa e seus anexos permanentemente?')) return undefined;
      try {
        await api(`/chats/${chat.id}`, { method: 'DELETE' });
        if (activeId === chat.id) { setActiveId(null); setActiveMeta(null); setMessages([]); setArtifactEdits({}); setArtifactId(null); }
        await Promise.all([refreshChats(), refreshProjects()]);
      } catch (error) { notify(error.message); }
    }
    return undefined;
  }

  async function newProject() {
    try {
      const { project } = await api('/projects', { method: 'POST', json: { name: 'Novo projeto' } });
      await refreshProjects();
      setProjectModal(project);
    } catch (error) { notify(error.message); }
  }

  function openProject(project) {
    newChat(project.id);
    setSidebarOpen(true);
  }

  async function toggleFavorite(key) {
    const next = favorites.includes(key) ? favorites.filter(k => k !== key) : [...favorites, key];
    setFavorites(next);
    api('/settings', { method: 'PUT', json: { favorites: next } }).catch(e => notify(e.message));
  }

  function copy(text) {
    navigator.clipboard.writeText(text).then(() => notify('Copiado.')).catch(() => notify('Não foi possível copiar.'));
  }

  const isEmpty = !activeId && messages.length === 0;
  const canFind = Boolean(user) && !notebookOpen && messages.length > 0;
  // Topo enxuto: no celular e quando a coluna da conversa fica estreita (tablet, painel aberto ao lado).
  const compactTop = phone || (mainWidth > 0 && mainWidth < 720);
  const lastAssistantIndex = messages.map(m => m.role).lastIndexOf('assistant');
  const enabledProviders = status.providers.filter(p => p.ok);
  const activeAssistant = activeMeta?.assistantId ? library.assistants.find(a => a.id === activeMeta.assistantId) : null;
  const activeProject = activeMeta?.projectId ? projects.find(p => p.id === activeMeta.projectId) : null;

  if (offline) return <ConnectScreen error={offline} checking={status.loading} onRetry={connect} />;
  if (needLogin || !user) {
    if (!needLogin) return <div className="connect-screen"><div className="thinking-label"><span className="thinking-pulse" /> Conectando…</div></div>;
    return <LoginScreen message={loginMessage} adding={addingAccount} onCancel={addingAccount ? () => { setAddingAccount(false); setNeedLogin(false); } : undefined}
      onLogin={me => { setLoginMessage(''); if (addingAccount) { resetView(); setAddingAccount(false); } setUser(me); setNeedLogin(false); connect(); }} />;
  }

  const conversationItems = () => [
    canFind && { id: 'find', icon: Search, label: 'Procurar nesta conversa', run: () => setFindOpen(n => n + 1) },
    activeId && { id: 'files', icon: FolderOpen, label: 'Arquivos', hint: 'Pasta de referência e arquivos gerados', run: () => setWorkspaceOpen(true) },
    artifacts.length > 0 && { id: 'artifacts', icon: PanelRight, label: 'Artefatos', count: artifacts.length, run: () => setArtifactId(artifacts[artifacts.length - 1].id) },
    activeId && messages.length > 0 && { id: 'download', icon: Download, label: 'Baixar a conversa', heading: 'Baixar a conversa como', items: downloadItems({ chatId: activeId, texts: messages.filter(m => m.role === 'assistant').map(m => m.text || '') }) },
    activeProject && { id: 'project', icon: FolderKanban, label: activeProject.name, hint: 'Instruções e arquivos do projeto', run: () => setProjectModal(activeProject) },
    activeAssistant && { id: 'assistant', icon: Wand2, label: activeAssistant.name, hint: 'Assistente desta conversa', run: () => setLibraryOpen('assistants') },
    temporary && { id: 'temporary', icon: MessageCircleDashed, label: 'Sair da conversa temporária', run: toggleTemporary }
  ];

  const paletteActions = [
    { label: 'Nova conversa', shortcut: `${MOD} ⇧ O`, keywords: 'novo chat', run: newChat },
    { label: 'Nova conversa temporária', keywords: 'novo chat anonimo privado sem salvar', run: () => newChat('', { temporary: true }) },
    ...(canFind ? [{ label: 'Procurar nesta conversa', shortcut: `${MOD} F`, keywords: 'buscar localizar texto', run: () => setFindOpen(n => n + 1) }] : []),
    { label: 'Ajuda: modos e ferramentas', shortcut: `${MOD} /`, keywords: 'ajuda manual agente plano desfazer', run: () => setHelpOpen(true) },
    { label: 'Novo projeto', keywords: 'criar projeto pasta', run: newProject },
    { label: 'Som e avisos', keywords: 'notificacao barulho resposta pronta', run: () => openSettings('alerts') },
    { label: 'Procurar nas conversas', keywords: 'buscar pesquisar conversa', run: () => setSearchOpen(true) },
    { label: 'Artefatos', keywords: 'artefato página documento gráfico planilha', run: () => setArtifactsOpen(true) },
    { label: 'Agendamentos', keywords: 'agendar tarefa automática', run: () => openSettings('schedules') },
    { label: webOn ? 'Desligar a internet' : 'Ligar a internet', keywords: 'pesquisar web', run: toggleWeb },
    { label: theme === 'dark' ? 'Tema claro' : 'Tema escuro', keywords: 'aparencia cor', run: () => setTheme(t => (t === 'dark' ? 'light' : 'dark')) },
    { label: view.mode === 'archived' ? 'Mostrar conversas ativas' : 'Mostrar conversas arquivadas', keywords: 'arquivo', run: () => { setView(v => ({ ...v, mode: v.mode === 'archived' ? 'all' : 'archived' })); setSidebarOpen(true); } },
    { label: 'Assistentes e skills', keywords: 'biblioteca skill comando assistente modelos', run: () => setLibraryOpen('assistants') },
    ...library.assistants.slice(0, 10).map(a => ({ label: `Conversar com ${a.name}`, keywords: 'assistente novo chat', run: () => startAssistantChat(a) })),
    { label: 'Personalização e memória', keywords: 'instrucoes lembrar sobre mim', run: () => openSettings('personalize') },
    { label: 'Minha conta (foto e senha)', keywords: 'senha foto perfil avatar', run: () => openSettings('account') },
    { label: sidebarCollapsed ? 'Abrir o menu lateral' : 'Recolher o menu lateral', shortcut: `${MOD} B`, keywords: 'barra lateral sidebar', run: toggleSidebar },
    { label: user.admin ? 'Configurações' : 'Uso e agendamentos', shortcut: `${MOD} ,`, keywords: 'provedores usuarios chaves uso custo tokens agendar tarefas', run: openSettings },
    { label: 'Sair', keywords: 'logout', run: signOut }
  ];

  return (
    <ArtifactContext.Provider value={artifactContext}>
    <div className="app-shell"
      onDragOver={e => { if (e.dataTransfer?.types?.includes('Files')) { e.preventDefault(); setDragging(true); } }}
      onDragLeave={e => { if (e.currentTarget === e.target || !e.relatedTarget) setDragging(false); }}
      onDrop={e => { e.preventDefault(); setDragging(false); addFiles(e.dataTransfer.files); }}>
      <Sidebar
        open={sidebarOpen} onClose={() => setSidebarOpen(false)} version={status.version} user={user} theme={theme}
        onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')} status={status} enabledProviders={enabledProviders}
        chats={chats} runStates={runStates} unseenIds={unseen} tags={tags} projects={projects} view={view} onView={setView} query={query} onQuery={setQuery} activeId={activeId}
        onNewChat={newChat} onNewProjectChat={id => { newChat(id); setSidebarOpen?.(false); }} onOpenChat={openChat} onChatAction={chatAction} onNewProject={newProject} onEditProject={setProjectModal} onProjectAction={projectAction}
        onOpenSearch={() => { setSearchOpen(true); setSidebarOpen(false); }} onOpenArtifacts={() => { setArtifactsOpen(true); setSidebarOpen(false); }} onOpenSchedules={() => openSettings('schedules')} updateAvailable={Boolean(updateInfo?.available)} pendingRequests={pendingRequests}
        onOpenSettings={openSettings} onOpenPersonalize={() => { openSettings('personalize'); setSidebarOpen(false); }} onOpenAccount={() => openSettings('account')} onSignOut={signOut} accounts={accounts} onSwitchAccount={switchAccount} onAddAccount={addAccount} collapsed={sidebarCollapsed} onToggleCollapse={toggleSidebar} onOpenHelp={() => { setHelpOpen(true); setSidebarOpen(false); }} onOpenLibrary={() => { setLibraryOpen('assistants'); setSidebarOpen(false); }} library={library}
        onOpenNotebook={() => { setNotebookOpen(true); setArtifactId(null); setSidebarOpen(false); }} notebookActive={notebookOpen} />

      {searchOpen && <SearchModal chats={chats} projects={projects} onOpenChat={openChat} onClose={() => setSearchOpen(false)} />}
      {artifactsOpen && <ArtifactsModal onOpenArtifact={a => openChat(a.chatId, a.path ? { file: { chatId: a.chatId, src: 'out', path: a.path, name: a.title } } : { artifact: a.id })} onClose={() => setArtifactsOpen(false)} />}
      {sidebarOpen && <button className="sidebar-scrim" onClick={() => setSidebarOpen(false)} aria-label="Fechar menu" />}

      {notebookOpen ? (
        <Notebooks status={status} selectedModel={selectedModel} favorites={favorites} onToggleFavorite={toggleFavorite} onRefresh={() => refreshStatus(true)}
          onOpenSettings={tab => openSettings(tab)} user={user} notify={notify} onOpenMenu={() => setSidebarOpen(true)} />
      ) : (
      <main className="main-panel" ref={mainRef}>
        {compactTop ? (
        <header className="topbar compact">
          {phone ? <button className="icon-button" onClick={() => setSidebarOpen(true)} aria-label="Abrir menu"><Menu size={20} /></button> : isEmpty && <span className="topbar-gap" aria-hidden="true" />}
          {isEmpty
            ? <ModeSwitch mode={mode} onChange={changeMode} allowAgent={user.agent} allowWork={user.work} disabled={sending} />
            : <ConversationTitle title={temporary ? 'Conversa temporária' : activeMeta?.title || 'Conversa'} mode={mode} onChange={changeMode} allowAgent={user.agent} allowWork={user.work} disabled={sending} />}
          {isEmpty
            ? <button className={`icon-button ${temporary ? 'active' : ''}`} aria-pressed={temporary} onClick={toggleTemporary} title={temporary ? 'Sair da conversa temporária' : 'Conversa temporária: não fica salva'} aria-label="Conversa temporária"><MessageCircleDashed size={20} /></button>
            : (
              <>
                <ActionMenu label="Opções da conversa" items={conversationItems}><MoreHorizontal size={20} /></ActionMenu>
                <button className="icon-button" onClick={() => newChat()} title="Nova conversa" aria-label="Nova conversa"><Plus size={20} /></button>
              </>
            )}
        </header>
        ) : (
        <header className={`topbar ${mainWidth && mainWidth < 980 ? 'narrow' : ''}`}>
          <div className="topbar-left">
            <div className="topbar-title">
              {activeAssistant && <button className="project-chip assistant-chip" onClick={() => setLibraryOpen('assistants')} title="Assistente desta conversa"><Wand2 size={12} />{activeAssistant.name}</button>}
              {activeProject && <button className="project-chip" onClick={() => setProjectModal(activeProject)} title="Instruções e arquivos do projeto"><span className={`project-dot ${activeProject.color || ''}`} />{activeProject.name}</button>}
              <span className="topbar-title-text">{temporary ? '' : activeMeta?.title || (activeId ? 'Conversa' : '')}</span>
            </div>
          </div>
          <div className="topbar-mode"><ModeSwitch mode={mode} onChange={changeMode} allowAgent={user.agent} allowWork={user.work} disabled={sending} /></div>
          <div className="topbar-right">
            {canFind && <button className={`icon-button find-toggle ${findOpen ? 'active' : ''}`} onClick={() => setFindOpen(n => (n ? 0 : 1))} title={`Procurar nesta conversa (${MOD} F)`} aria-label="Procurar nesta conversa"><Search size={17} /></button>}
            {(isEmpty || temporary) && <button className={`icon-button temporary-toggle ${activeId ? 'in-chat' : ''} ${temporary ? 'active' : ''}`} aria-pressed={temporary} onClick={toggleTemporary} title={temporary ? 'Sair da conversa temporária' : 'Conversa temporária: não fica salva'} aria-label="Conversa temporária"><MessageCircleDashed size={18} /></button>}
            {artifacts.length > 0 && (
              <button className={`icon-button ${artifactId ? 'active' : ''}`} onClick={() => setArtifactId(id => (id ? null : artifacts[artifacts.length - 1].id))} title="Artefatos desta conversa" aria-label="Artefatos desta conversa"><PanelRight size={17} /></button>
            )}
            {activeId && (
              <button className={`icon-button ws-toggle ${workspaceOpen ? 'active' : ''}`} onClick={() => setWorkspaceOpen(o => !o)} title="Arquivos: pasta de referência e arquivos gerados" aria-label="Arquivos da conversa"><FolderOpen size={17} /></button>
            )}
            {activeId && <DownloadMenu compact chatId={activeId} texts={messages.filter(m => m.role === 'assistant').map(m => m.text || '')} />}
            <span className="topbar-divider" aria-hidden="true" />
            <button className="icon-button" onClick={() => setHelpOpen(true)} title={`Ajuda: modos e ferramentas (${MOD} /)`} aria-label="Ajuda"><HelpCircle size={17} /></button>
            <button className="icon-button" onClick={() => setPaletteOpen(true)} title={`Paleta de comandos (${MOD} K)`} aria-label="Paleta de comandos"><Command size={16} /></button>
          </div>
        </header>
        )}

        {temporary && activeId && <div className="temporary-strip"><MessageCircleDashed size={14} aria-hidden="true" />Conversa temporária. É apagada quando você sair dela.</div>}
        {findOpen > 0 && canFind && <FindBar scrollRef={scrollRef} focusKey={findOpen} version={`${activeId}|${messages.length}|${messages.at(-1)?.id}|${streaming?.text?.length || 0}|${editing || ''}`} onJump={() => { stickToBottom.current = false; }} onClose={() => { setFindOpen(0); textareaRef.current?.focus({ preventScroll: true }); }} />}
        <section className={`conversation-area ${isEmpty ? 'conversation-empty' : ''}`} ref={scrollRef} onScroll={onScroll}>
          {isEmpty && <WaterLight />}
          {isEmpty ? (
            <div className="welcome-content">
              <div className="welcome-orb"><CaziaMark size={64} /></div>
              <h1>{temporary ? 'Conversa temporária' : 'O que vamos explorar hoje?'}</h1>
              {(activeAssistant || activeProject) && <div className="welcome-context">{activeAssistant ? `Assistente ${activeAssistant.name}` : `Projeto ${activeProject.name}`}</div>}
              <p>{temporary
                ? 'Não entra na lista, não usa a sua memória e é apagada quando você sai dela ou fecha a página. O provedor do modelo recebe as mensagens normalmente.'
                : activeProject
                ? (activeProject.description || 'Esta conversa segue as instruções e usa os arquivos de referência do projeto.')
                : 'Converse com modelos do FreeLLM API, OpenRouter, Groq, Google AI Studio, Ollama e outros. Envie documentos e mantenha tudo salvo no seu computador.'}</p>
              {library.assistants.length > 0 && !activeMeta?.assistantId && (
                <div className="assistant-row"><span>Começar com um assistente:</span>
                  {library.assistants.slice(0, 6).map(a => <button key={a.id} onClick={() => startAssistantChat(a)}><span className={`project-dot ${a.color}`} />{a.name}</button>)}
                </div>
              )}
              <div className="suggestion-grid">
                <button onClick={() => setDraft('Explique este assunto de forma didática, com exemplos práticos: ')}><span className="suggestion-icon violet"><Zap size={17} /></span><span><strong>Aprender algo novo</strong><small>Explicações e exemplos didáticos</small></span></button>
                {user.work
                  ? <button onClick={() => { setMode('work'); setDraft('Leia os arquivos anexados e monte '); }}><span className="suggestion-icon blue"><Briefcase size={17} /></span><span><strong>Trabalhar com documentos</strong><small>Modo Trabalho: relatórios, planilhas e apresentações prontos</small></span></button>
                  : <button onClick={() => setDraft('Analise este documento e apresente os principais pontos, riscos e conclusões.')}><span className="suggestion-icon blue"><FileText size={17} /></span><span><strong>Analisar documentos</strong><small>PDF, Word, Excel, LibreOffice e imagens</small></span></button>}
                {user.agent
                  ? <button onClick={() => { setMode('agent'); setDraft('Crie e teste um programa que '); }}><span className="suggestion-icon amber"><Bot size={17} /></span><span><strong>Criar e testar um programa</strong><small>Modo Agente: cria os arquivos, executa e corrige</small></span></button>
                  : <button onClick={() => { setDraft('Crie um programa completo que '); }}><span className="suggestion-icon amber"><Code2 size={17} /></span><span><strong>Criar um programa</strong><small>Código completo para baixar em .zip</small></span></button>}
                <button onClick={() => setDraft('Revise o texto abaixo, mantendo o sentido e melhorando a clareza:\n\n')}><span className="suggestion-icon green"><Pencil size={17} /></span><span><strong>Escrever e revisar</strong><small>Textos, e-mails e apresentações</small></span></button>
              </div>
            </div>
          ) : (
            <div className="message-list">
              {messages.map((message, index) => (
                <MessageItem key={message.id || index} message={message} isLastAssistant={message.role === 'assistant' && index === lastAssistantIndex}
                  user={user} activeId={activeId} modelInfo={modelInfo} currentModel={currentModel} models={status.models} favorites={favorites} sending={sending}
                  editing={editing === message.id} editValue={editValue}
                  onEditStart={m => { setEditing(m.id); setEditValue(m.text); }} onEditChange={setEditValue} onEditCancel={() => setEditing(null)} onEditSubmit={submitEdit}
                  onCopy={copy} onApply={m => setApplyFor(m)} onRunPlan={runPlan} onUndo={undoChanges} agentAllowed={Boolean(user.agent || user.work)} onRegenerate={regenerate} onBranch={temporary ? null : branchFrom} onRemember={rememberText} onUseVersion={useVersion} />
              ))}
              {sending && (
                <article className="message-row assistant streaming-row">
                  <div className="message-avatar assistant-avatar"><Sparkles size={16} /></div>
                  <div className="message-content">
                    <div className="message-meta"><strong>Cazia</strong><span className="model-tag">{currentModel?.name || selectedModel}{streaming.servedBy && streaming.servedBy !== currentModel?.id ? ` → ${streaming.servedBy}` : ''}{currentEffort && !streaming.effortIgnored ? ` · esforço ${effortLabel(currentEffort).toLowerCase()}` : ''}{webOn ? ' · internet' : ''}</span><span>gerando…</span></div>
                    <Reasoning text={streaming.reasoning} live={!streaming.text && !streaming.steps.length} />
                    <TodoList todos={streaming.todos} live />
                    <ToolSteps steps={streaming.steps} live waiting={Boolean(streaming.approvals?.some(a => a.status === 'pending'))} />
                    {streaming.approvals?.map(a => <ApprovalCard key={a.id} approval={a} onDecide={decideApproval} />)}
                    {streaming.text && <MarkdownMessage content={streaming.text} chatId={activeId} streaming />}
                    {(!streaming.text || streaming.status) && <div className="thinking-label"><span className="thinking-pulse" /> {streaming.status || (streaming.approvals?.some(a => a.status === 'pending') ? 'Aguardando sua permissão…' : streaming.steps.some(st => st.status === 'running') ? (streaming.steps.some(st => st.status === 'running' && ['web_search', 'read_url'].includes(st.name)) ? 'Pesquisando na internet…' : 'Trabalhando na pasta…') : streaming.steps.length ? 'Analisando o resultado…' : streaming.reasoning ? 'Raciocinando…' : 'Pensando…')}</div>}
                  </div>
                </article>
              )}
            </div>
          )}
        </section>

        <Composer
          draft={draft} setDraft={setDraft} attachments={attachments} setAttachments={setAttachments} addFiles={addFiles} dragging={dragging}
          autonomy={autonomy} onAutonomy={setAutonomy}
          mode={mode} onHelp={topic => setHelpOpen(topic)} onMode={changeMode}
          user={user} sending={sending} status={status} selectedModel={selectedModel} onSelectModel={setSelectedModel} favorites={favorites}
          onToggleFavorite={toggleFavorite} onRefresh={() => refreshStatus(true)} onOpenSettings={openSettings}
          currentModel={currentModel} currentEffort={currentEffort} onEffort={chooseEffort} webOn={webOn} onToggleWeb={toggleWeb} speakOn={speakOn} onToggleSpeak={toggleSpeak} voiceChat={voiceChat} onToggleVoiceChat={toggleVoiceChat} onVoiceSend={() => sendRef.current?.()} researchOn={researchOn} onToggleResearch={toggleResearch} codeOn={codeOn} onToggleCode={toggleCode} tokenEstimate={tokenEstimate} refData={refData} onDrivePick={attachFromDrive} onDriveLink={attachDriveLink} onRefUpload={uploadRefFolder} onRefLocal={pickRefLocal} onRefClear={clearRefFolder} isAdmin={Boolean(user?.admin)}
          services={connectors} connectorsAvailable={user.admin && connectorCount > 0} canTestModels={user.admin} connectorsOn={connectorsOn} onToggleConnectors={toggleConnectors}
          skills={[{ id: 'builtin-imagem', name: 'imagem', description: 'Gera uma imagem (configure o provedor em Configurações → Geral)' }, ...library.skills]}
          dictationInterim={dictationInterim} setDictationInterim={setDictationInterim} voiceRef={voiceRef} notify={notify}
          onSend={sendMessage} onStop={stop} textareaRef={textareaRef} />
      </main>
      )}

      {!notebookOpen && viewFile && !artifactId && <FileViewer file={viewFile} onClose={() => setViewFile(null)} />}
      {!notebookOpen && artifactId && panelArtifacts.length > 0 && (
        <ArtifactPanel artifacts={panelArtifacts} activeId={artifactId} live={liveArtifact} sending={sending}
          onSelect={setArtifactId} onClose={() => setArtifactId(null)} onSaveEdit={saveArtifactEdit} notify={notify} />
      )}
      {!notebookOpen && workspaceOpen && activeId && (
        <WorkspacePanel isAdmin={Boolean(user.admin)} chatId={activeId} version={filesVersion} refData={refData} onRefUpload={uploadRefFolder} onRefFiles={uploadRefFiles} onRefLocal={pickRefLocal} onRefClear={clearRefFolder} busy={sending && (mode === 'agent' || mode === 'work')} notify={notify} onClose={() => setWorkspaceOpen(false)} />
      )}
      {settingsOpen && <SettingsModal accounts={accounts} onSwitchAccount={switchAccount} onAddAccount={addAccount} onRemoveAccount={removeAccount} onSignOut={signOut} initialTab={settingsTab} onUser={u => setUser(prev => ({ ...prev, ...u }))} status={status} models={status.models} user={user} notify={notify} onConnectorsChanged={refreshLibrary} onOpenChat={id => { setSettingsOpen(false); openChat(id); }} onClose={() => setSettingsOpen(false)} onSaved={() => refreshStatus(true)} onUpdateInfo={setUpdateInfo} onPendingChange={setPendingRequests} />}
      {paletteOpen && (
        <Palette actions={paletteActions} projects={projects} models={status.models} chats={chats} onOpenChat={openChat}
          onOpenProject={openProject} onUseModel={m => { setSelectedModel(m.key); notify(`Modelo: ${m.name}`); }} onClose={() => setPaletteOpen(false)} />
      )}
      {refPicker && <FolderPicker reference chatId={refPicker} current={refData?.folder?.path || ''} notify={notify} onClose={() => setRefPicker(null)} onChanged={r => { setRefData(r); if (r?.folder && window.innerWidth > 1100) setWorkspaceOpen(true); }} />}
      {libraryOpen && (
        <LibraryModal models={status.models} admin={Boolean(user?.admin)} notify={notify} initialTab={libraryOpen} onClose={() => setLibraryOpen(null)} onChanged={refreshLibrary} onUseAssistant={startAssistantChat} />
      )}
      {helpOpen && <HelpModal initialTopic={typeof helpOpen === 'string' ? helpOpen : 'start'} onClose={() => setHelpOpen(false)} />}
      {applyFor && activeId && <ApplyDialog chatId={activeId} text={applyFor.text || ''} notify={notify} onClose={() => setApplyFor(null)} onApplied={() => { setFilesVersion(v => v + 1); if (window.innerWidth > 1100) setWorkspaceOpen(true); }} />}
      {projectModal && (
        <ProjectModal project={projectModal} notify={notify} onClose={() => setProjectModal(null)}
          onChanged={() => { refreshProjects(); refreshChats(); }}
          onDeleted={id => { if (view.projectId === id) setView(v => ({ ...v, projectId: '' })); if (activeMeta?.projectId === id) setActiveMeta(m => ({ ...m, projectId: '' })); refreshProjects(); refreshChats(); }} />
      )}
      {tagsFor && <TagsDialog chat={tagsFor} allTags={tags} onClose={() => setTagsFor(null)} onSave={list => { patchChat(tagsFor.id, { tags: list }); setTagsFor(null); }} />}
      {renameFor && <RenameDialog chat={renameFor} onClose={() => setRenameFor(null)} onSave={title => { if (title !== renameFor.title) patchChat(renameFor.id, { title }); setRenameFor(null); }} />}
      {moveFor && <MoveDialog chat={moveFor} projects={projects} onClose={() => setMoveFor(null)} onMove={projectId => { patchChat(moveFor.id, { projectId }); setMoveFor(null); }} />}
      {dragging && <div className="drop-overlay"><Paperclip size={28} /> Solte para anexar</div>}
      {toast && <div className="toast-message"><Check size={15} />{toast}</div>}
    </div>
    </ArtifactContext.Provider>
  );
}
