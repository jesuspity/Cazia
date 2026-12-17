// Painel lateral da Cazia: conversa, laço do agente (modelo → ferramentas → modelo) e autorizações.
import { getConfig, setConfig, normalizeServer, login, logout, listModels, step, AuthError } from './api.js';
import { runTool } from './tools.js';

const $ = id => document.getElementById(id);
const views = { login: $('view-login'), chat: $('view-chat'), settings: $('view-settings'), perm: $('view-perm') };

const state = {
  config: null, models: [], messages: [], running: false, abort: null, windowId: null,
  sessionSites: new Set(), attachments: new Map(), pendingApprovals: new Set(), pendingImages: [], vision: false, cameFrom: 'chat'
};

const TOOL_LABEL = {
  tabs_list: 'Listando as abas', tab_open: 'Abrindo aba', tab_switch: 'Trocando de aba', tab_close: 'Fechando aba', navigate: 'Navegando',
  read_page: 'Lendo a página', get_text: 'Lendo o texto', find: 'Procurando na página', click: 'Clicando', hover: 'Passando o mouse', type: 'Digitando', select_option: 'Escolhendo opção',
  fill_form: 'Preenchendo formulário', press_key: 'Apertando tecla', scroll: 'Rolando', screenshot: 'Capturando a tela', extract_table: 'Extraindo tabela',
  wait: 'Esperando', download: 'Baixando arquivo', upload: 'Enviando arquivo'
};

// ---------- Utilidades ----------
const EFFORT_LABEL = { none: 'Sem raciocínio', minimal: 'Mínimo', low: 'Baixo', medium: 'Médio', high: 'Alto', xhigh: 'Muito alto', max: 'Máximo', ultra: 'Ultra' };
const esc = text => String(text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

/** Markdown mínimo e seguro: tudo é escapado antes; só links http(s) viram links. */
function markdown(source) {
  const blocks = [];
  let text = esc(source).replace(/```(?:\w+)?\n?([\s\S]*?)```/g, (_, code) => { blocks.push(`<pre>${code.replace(/\n$/, '')}</pre>`); return `\u0000${blocks.length - 1}\u0000`; });
  const inline = line => line
    .replace(/`([^`\n]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, '<a href="$2" target="_blank" rel="noopener noreferrer">$1</a>');
  const out = [];
  let list = null;
  for (const raw of text.split('\n')) {
    const bullet = /^\s*[-*•]\s+(.*)/.exec(raw);
    const numbered = /^\s*\d+[.)]\s+(.*)/.exec(raw);
    if (bullet || numbered) {
      const tag = bullet ? 'ul' : 'ol';
      if (list !== tag) { if (list) out.push(`</${list}>`); out.push(`<${tag}>`); list = tag; }
      out.push(`<li>${inline((bullet || numbered)[1])}</li>`);
      continue;
    }
    if (list) { out.push(`</${list}>`); list = null; }
    const heading = /^#{1,4}\s+(.*)/.exec(raw);
    if (heading) out.push(`<p><strong>${inline(heading[1])}</strong></p>`);
    else if (raw.trim()) out.push(`<p>${inline(raw)}</p>`);
  }
  if (list) out.push(`</${list}>`);
  return out.join('').replace(/\u0000(\d+)\u0000/g, (_, i) => blocks[Number(i)]);
}

function show(name) {
  for (const [key, el] of Object.entries(views)) el.hidden = key !== name;
  if (name !== 'settings') state.cameFrom = name;
}

const log = $('log');
function scrollDown() { log.scrollTop = log.scrollHeight; }
function addNode(el) { log.appendChild(el); scrollDown(); return el; }
function bubble(cls, html = '', asText = false) {
  const el = document.createElement('div');
  el.className = `msg ${cls}`;
  if (asText) el.textContent = html; else el.innerHTML = html;
  return addNode(el);
}
const notice = text => bubble('notice', text, true);

// ---------- Autorizações ----------
function approvalCard({ title, detail, buttons }) {
  return new Promise(resolve => {
    const card = document.createElement('div');
    card.className = 'approval';
    card.innerHTML = `<strong>${esc(title)}</strong><pre>${esc(detail || '')}</pre><div class="row"></div>`;
    const row = card.querySelector('.row');
    const finish = value => { state.pendingApprovals.delete(finish); card.classList.add('done'); row.remove(); resolve(value); };
    for (const b of buttons) {
      const button = document.createElement('button');
      button.textContent = b.label;
      button.className = b.kind || 'secondary';
      button.addEventListener('click', () => finish(b.value));
      row.appendChild(button);
    }
    finish.cancel = () => finish(false);
    state.pendingApprovals.add(finish);
    addNode(card);
  });
}

async function authorizeSite(origin) {
  if (state.sessionSites.has(origin) || state.config.sites.includes(origin)) return true;
  const host = new URL(origin).host;
  const answer = await approvalCard({
    title: `Permitir que a Cazia use ${host}?`,
    detail: 'Ela poderá ler a página e agir nela (inclusive onde você já está conectado). Download, upload e ações de envio continuam pedindo a sua autorização.',
    buttons: [{ label: 'Permitir sempre neste site', value: 'always', kind: 'primary' }, { label: 'Só nesta conversa', value: 'session' }, { label: 'Negar', value: false }]
  });
  if (answer === 'always') { state.config.sites = [...new Set([...state.config.sites, origin])]; await setConfig({ sites: state.config.sites }); return true; }
  if (answer === 'session') { state.sessionSites.add(origin); return true; }
  return false;
}

async function confirmAction({ title, detail }) {
  return approvalCard({ title, detail, buttons: [{ label: 'Autorizar', value: true, kind: 'primary' }, { label: 'Negar', value: false }] });
}

// ---------- Laço do agente ----------
const ctx = {
  get windowId() { return state.windowId; },
  get mode() { return state.config.mode; },
  get vision() { return state.vision; },
  get attachments() { return state.attachments; },
  workTabId: null,
  authorizeSite, confirm: confirmAction,
  addImage: dataUrl => state.pendingImages.push(dataUrl)
};

/** Mantém a conversa enxuta: só a última captura de tela e resultados antigos de ferramentas resumidos. */
function prepareMessages() {
  const list = state.messages.map(m => ({ ...m }));
  let imageSeen = false;
  for (let i = list.length - 1; i >= 0; i -= 1) {
    const m = list[i];
    if (m.role === 'user' && Array.isArray(m.content)) {
      if (imageSeen) list[i] = { role: 'user', content: m.content.filter(p => p.type === 'text').map(p => p.text).join('\n') || '[captura de tela antiga removida]' };
      else imageSeen = true;
    }
    if (m.role === 'tool' && i < list.length - 10 && m.content.length > 500) list[i] = { ...m, content: `${m.content.slice(0, 500)}\n…[resumido]` };
  }
  return list;
}

function setRunning(on) {
  state.running = on;
  $('btn-stop').hidden = !on;
  $('btn-send').hidden = on;
  $('input').disabled = on;
}

async function runTurn(first) {
  const max = Math.min(60, Math.max(3, Number(state.config.maxSteps) || 25));
  for (let n = 0; n < max; n += 1) {
    const live = bubble('assistant typing', '');
    let text = '';
    let result;
    try {
      result = await step(state.config, { messages: prepareMessages(), model: state.config.model, effort: currentEffort(), first: first && n === 0 }, {
        signal: state.abort.signal,
        onText: delta => { text += delta; live.innerHTML = markdown(text); scrollDown(); },
        onStatus: status => notice(status)
      });
    } catch (error) {
      live.remove();
      throw error;
    }
    live.classList.remove('typing');
    const message = result.message;
    if (!message.content && !message.tool_calls?.length) { live.remove(); throw new Error('O modelo não respondeu nada.'); }
    if (message.content) live.innerHTML = markdown(message.content); else live.remove();
    state.messages.push(message);
    if (result.switched) notice(`Respondeu com ${result.model} (${result.providerName}).`);
    if (!message.tool_calls?.length) return;

    for (const call of message.tool_calls) {
      let args = {};
      try { args = JSON.parse(call.function.arguments || '{}'); } catch { /* argumentos vazios */ }
      const card = document.createElement('details');
      card.className = 'tool';
      card.innerHTML = `<summary>${esc(TOOL_LABEL[call.function.name] || call.function.name)}…</summary><pre></pre>`;
      addNode(card);
      let output;
      try {
        if (state.abort.signal.aborted) throw new Error('Interrompido pela pessoa.');
        output = await runTool(call.function.name, args, ctx);
      } catch (error) {
        output = `Erro: ${error.message}`;
      }
      if (state.abort.signal.aborted) output = 'Interrompido pela pessoa.';
      if (/^Erro:|^A pessoa não autorizou/.test(output)) card.classList.add('fail');
      card.querySelector('summary').textContent = `${TOOL_LABEL[call.function.name] || call.function.name}${args.url ? ` · ${String(args.url).slice(0, 50)}` : args.ref ? ` · ${args.ref}` : ''}`;
      card.querySelector('pre').textContent = output.slice(0, 1500);
      state.messages.push({ role: 'tool', tool_call_id: call.id, content: output.slice(0, 30000) });
    }
    if (state.pendingImages.length) {
      const image = state.pendingImages.pop();
      state.pendingImages = [];
      state.messages.push({ role: 'user', content: [{ type: 'text', text: 'Captura de tela da aba (resultado de screenshot):' }, { type: 'image_url', image_url: { url: image } }] });
    }
    if (state.abort.signal.aborted) return;
  }
  notice(`Parei depois de ${max} passos. Diga “continue” se quiser que eu siga.`);
}

async function send(text) {
  if (state.running || !text.trim()) return;
  stopDictation();
  const first = !state.messages.length;
  const files = [...state.attachments.keys()];
  const prompt = files.length ? `${text.trim()}\n\n(Arquivos anexados no painel, disponíveis para upload: ${files.join(', ')})` : text.trim();
  bubble('user', text.trim(), true);
  state.messages.push({ role: 'user', content: prompt });
  $('input').value = '';
  setRunning(true);
  state.abort = new AbortController();
  await refreshTarget();
  const [tab] = await chrome.tabs.query({ active: true, windowId: state.windowId });
  ctx.workTabId = tab?.id ?? null;
  try {
    await runTurn(first);
  } catch (error) {
    if (error instanceof AuthError) { show('login'); fillLogin('Sua sessão terminou. Entre de novo.'); }
    else if (error.name !== 'AbortError') bubble('error', error.message, true);
  } finally {
    for (const cancel of [...state.pendingApprovals]) cancel.cancel();
    setRunning(false);
    $('input').focus();
  }
}

function newConversation() {
  if (state.running) state.abort?.abort();
  state.messages = []; state.sessionSites = new Set(); state.attachments = new Map(); state.pendingImages = [];
  log.innerHTML = '';
  renderChips();
  notice('Nova conversa. Peça o que quiser fazer no navegador.');
}

// ---------- Interface ----------
function renderChips() {
  const chips = $('chips');
  chips.innerHTML = '';
  for (const name of state.attachments.keys()) {
    const chip = document.createElement('span');
    chip.className = 'chip';
    chip.append(document.createTextNode(`📎 ${name}`));
    const remove = document.createElement('button');
    remove.type = 'button'; remove.textContent = '×'; remove.setAttribute('aria-label', `Remover ${name}`);
    remove.addEventListener('click', () => { state.attachments.delete(name); renderChips(); });
    chip.appendChild(remove);
    chips.appendChild(chip);
  }
}

async function updateSiteBar() {
  const bar = $('site');
  try {
    if (state.standalone) await refreshTarget();
    const [tab] = await chrome.tabs.query({ active: true, windowId: state.windowId });
    if (!tab?.url || !/^https?:/.test(tab.url)) { bar.hidden = true; return; }
    const url = new URL(tab.url);
    const allowed = state.config.sites.includes(url.origin) || state.sessionSites.has(url.origin);
    bar.hidden = false;
    bar.innerHTML = `Aba atual: <b>${esc(url.host)}</b> · ${allowed ? 'liberado' : 'ainda não liberado'}`;
  } catch { bar.hidden = true; }
}

function fillLogin(message = '') {
  $('login-server').value = state.config.server;
  $('login-error').hidden = !message;
  $('login-error').textContent = message;
}

function renderSettings() {
  $('account-info').textContent = state.config.user ? `Conectado como ${state.config.user.name} (${state.config.user.username}).` : 'Sem conta conectada.';
  $('set-server').value = state.config.server;
  $('set-steps').value = state.config.maxSteps;
  const list = $('sites');
  list.innerHTML = '';
  if (!state.config.sites.length) list.innerHTML = '<li class="muted">Nenhum site liberado ainda.</li>';
  for (const origin of state.config.sites) {
    const li = document.createElement('li');
    li.append(document.createTextNode(origin));
    const button = document.createElement('button');
    button.className = 'secondary'; button.textContent = 'Remover';
    button.addEventListener('click', async () => { state.config.sites = state.config.sites.filter(s => s !== origin); await setConfig({ sites: state.config.sites }); renderSettings(); });
    li.appendChild(button);
    list.appendChild(li);
  }
}

async function loadModels() {
  const select = $('model');
  select.innerHTML = '<option value="">Carregando modelos…</option>';
  try {
    const data = await listModels(state.config);
    state.models = data.models;
    select.innerHTML = '<option value="">Automático (o melhor disponível)</option>' + data.models.map(m => `<option value="${esc(m.key)}">${esc(m.name)} · ${esc(m.providerName)}${m.vision ? ' 👁' : ''}</option>`).join('');
    if (state.config.model && data.models.some(m => m.key === state.config.model)) select.value = state.config.model; else { select.value = ''; state.config.model = ''; }
    updateVision();
  } catch (error) {
    if (error instanceof AuthError) { show('login'); fillLogin(error.message); return; }
    select.innerHTML = '<option value="">Automático</option>';
    bubble('error', error.message, true);
  }
}
/** Esforço escolhido para o modelo atual (só vale se o modelo aceitar o nível). */
function currentEffort() {
  const levels = state.models.find(m => m.key === state.config.model)?.effort?.levels;
  const saved = state.config.efforts?.[state.config.model];
  return levels?.includes(saved) ? saved : '';
}
function renderEffort() {
  const select = $('effort');
  const info = state.models.find(m => m.key === state.config.model)?.effort;
  select.hidden = !info?.levels?.length;
  if (select.hidden) return;
  select.innerHTML = `<option value="">${info.default ? `Esforço: padrão (${EFFORT_LABEL[info.default] || info.default})` : 'Esforço: padrão do modelo'}</option>` + info.levels.map(l => `<option value="${l}">Esforço: ${EFFORT_LABEL[l] || l}</option>`).join('');
  select.value = currentEffort();
}
function updateVision() {
  renderEffort();
  const picked = state.models.find(m => m.key === state.config.model);
  state.vision = picked ? picked.vision : state.models.some(m => m.vision);
}

async function boot() {
  state.config = await getConfig();
  applyTheme(state.config.theme);
  await refreshTarget();
  if (!(await hasSiteAccess())) { show('perm'); return; }
  renderMode();
  if (!state.config.token) { show('login'); fillLogin(); return; }
  show('chat');
  notice('Peça o que quiser fazer no navegador. Eu peço a sua autorização antes de usar cada site.');
  await loadModels();
  updateSiteBar();
  consumePending();
}

async function consumePending() {
  const { pendingPrompt } = await chrome.storage.session.get('pendingPrompt');
  if (pendingPrompt && Date.now() - pendingPrompt.at < 60000) {
    $('input').value = pendingPrompt.text;
    $('input').focus();
  }
  await chrome.storage.session.remove('pendingPrompt');
}

// ---------- Janela alvo e permissões (Edge, Chrome, Firefox e Safari) ----------
/** Janela do navegador onde estão os sites. Se o painel é uma janela própria (Safari), é a última janela normal usada. */
async function refreshTarget() {
  const own = await chrome.windows.getCurrent();
  state.standalone = own.type === 'popup' || own.type === 'panel';
  if (!state.standalone) { state.windowId = own.id; return; }
  const normal = await chrome.windows.getAll({ windowTypes: ['normal'] });
  state.windowId = (normal.find(w => w.focused) || normal.at(-1) || own).id;
}
async function hasSiteAccess() {
  try { return await chrome.permissions.contains({ origins: ['<all_urls>'] }); } catch { return true; }
}
async function closePanel() {
  try {
    if (chrome.sidePanel?.close) { await chrome.sidePanel.close({ windowId: state.windowId }); return; }
    if (globalThis.browser?.sidebarAction?.close) { await browser.sidebarAction.close(); return; }
  } catch { /* cai no window.close */ }
  window.close();
}

// ---------- Eventos ----------
$('btn-collapse').addEventListener('click', closePanel);
$('btn-perm').addEventListener('click', async () => {
  let ok = false;
  try { ok = await chrome.permissions.request({ origins: ['<all_urls>'] }); } catch { /* ignora */ }
  if (ok) await boot(); else { $('btn-perm').textContent = 'Sem a permissão a Cazia não lê as páginas. Tentar de novo'; }
});
$('login-form').addEventListener('submit', async event => {
  event.preventDefault();
  const error = $('login-error');
  error.hidden = true;
  try {
    await login($('login-server').value, $('login-user').value.trim(), $('login-pass').value);
    $('login-pass').value = '';
    state.config = await getConfig();
    show('chat');
    if (!log.children.length) notice('Pronto. Peça o que quiser fazer no navegador.');
    await loadModels();
    updateSiteBar();
  } catch (e) { error.hidden = false; error.textContent = e.message; }
});

$('composer').addEventListener('submit', event => { event.preventDefault(); send($('input').value); });
$('input').addEventListener('keydown', event => { if (event.key === 'Enter' && !event.shiftKey) { event.preventDefault(); send($('input').value); } });
$('btn-stop').addEventListener('click', () => { state.abort?.abort(); for (const cancel of [...state.pendingApprovals]) cancel.cancel(); });
$('btn-new').addEventListener('click', newConversation);
$('btn-attach').addEventListener('click', () => { toggleMenu(false); $('file').click(); });
$('file').addEventListener('change', event => {
  for (const file of event.target.files) state.attachments.set(file.name, file);
  event.target.value = '';
  renderChips();
});
$('model').addEventListener('change', async event => { state.config.model = event.target.value; await setConfig({ model: state.config.model }); updateVision(); });
$('effort').addEventListener('change', async event => {
  state.config.efforts = { ...state.config.efforts, [state.config.model]: event.target.value };
  await setConfig({ efforts: state.config.efforts });
});
// Menu dos três pontinhos: anexar arquivo e modo de autorização.
function renderMode() {
  for (const b of document.querySelectorAll('#more-menu [data-mode]')) {
    const on = b.dataset.mode === state.config.mode;
    b.setAttribute('aria-checked', String(on));
    b.querySelector('.tick').textContent = on ? '✓' : '';
  }
}
function toggleMenu(open) {
  const menu = $('more-menu');
  menu.hidden = open === undefined ? !menu.hidden : !open;
  $('btn-more').setAttribute('aria-expanded', String(!menu.hidden));
}
$('btn-more').addEventListener('click', event => { event.stopPropagation(); toggleMenu(); });
document.addEventListener('click', event => { if (!$('more-menu').hidden && !event.target.closest('.menu-wrap')) toggleMenu(false); });
document.addEventListener('keydown', event => { if (event.key === 'Escape') toggleMenu(false); });
for (const b of document.querySelectorAll('#more-menu [data-mode]')) {
  b.addEventListener('click', async () => { state.config.mode = b.dataset.mode; await setConfig({ mode: state.config.mode }); renderMode(); toggleMenu(false); });
}

// Tema claro/escuro (como no programa); o padrão é o claro.
function applyTheme(theme) {
  const value = theme === 'dark' ? 'dark' : 'light';
  document.documentElement.dataset.theme = value;
  $('ico-sun').hidden = value !== 'dark';
  $('ico-moon').hidden = value === 'dark';
  return value;
}
$('btn-theme').addEventListener('click', async () => {
  const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
  state.config.theme = next;
  applyTheme(next);
  await setConfig({ theme: next });
});

// Sem reconhecimento de voz no navegador (Firefox): grava e transcreve no servidor da Cazia (Whisper da Groq).
let recorder = null;
async function serverDictation() {
  if (recorder) { recorder.stop(); return; }
  let stream;
  try { stream = await navigator.mediaDevices.getUserMedia({ audio: true }); } catch { notice('O microfone não foi liberado para a Cazia.'); chrome.tabs.create({ url: chrome.runtime.getURL('mic.html') }); return; }
  const chunks = [];
  recorder = new MediaRecorder(stream);
  recorder.ondataavailable = e => { if (e.data.size) chunks.push(e.data); };
  $('btn-mic').classList.add('on');
  recorder.onstop = async () => {
    stream.getTracks().forEach(t => t.stop());
    $('btn-mic').classList.remove('on');
    const type = recorder.mimeType || 'audio/webm';
    recorder = null;
    const form = new FormData();
    form.append('audio', new Blob(chunks, { type }), 'ditado');
    form.append('lang', 'pt');
    try {
      const response = await fetch(`${state.config.server}/api/transcribe`, { method: 'POST', headers: { Authorization: `Bearer ${state.config.token}` }, body: form });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || `Erro ${response.status}`);
      const input = $('input');
      input.value = `${input.value ? `${input.value.trimEnd()} ` : ''}${data.text}`;
      input.focus();
    } catch (error) { notice(`Ditado: ${error.message}`); }
  };
  recorder.start();
  notice('Gravando… clique no microfone de novo para parar.');
}

// Ditado por voz (reconhecimento do navegador, em português).
let recognition = null;
function stopDictation() { try { recognition?.stop(); } catch { /* já parou */ } }
$('btn-mic').addEventListener('click', () => {
  if (recognition) { stopDictation(); return; }
  const Recognizer = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognizer) { serverDictation(); return; }
  const input = $('input');
  const base = input.value ? `${input.value.trimEnd()} ` : '';
  recognition = new Recognizer();
  recognition.lang = 'pt-BR';
  recognition.interimResults = true;
  recognition.continuous = true;
  recognition.onresult = event => {
    let text = '';
    for (const r of event.results) text += r[0].transcript;
    input.value = base + text;
  };
  recognition.onerror = event => {
    if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
      notice('O navegador ainda não liberou o microfone. Abri uma aba para você permitir.');
      chrome.tabs.create({ url: chrome.runtime.getURL('mic.html') });
    } else if (event.error !== 'no-speech' && event.error !== 'aborted') notice(`Ditado: ${event.error}`);
  };
  recognition.onend = () => { recognition = null; $('btn-mic').classList.remove('on'); $('btn-mic').setAttribute('aria-pressed', 'false'); input.focus(); };
  try { recognition.start(); $('btn-mic').classList.add('on'); $('btn-mic').setAttribute('aria-pressed', 'true'); } catch { recognition = null; }
});
$('btn-settings').addEventListener('click', () => { if (views.settings.hidden) { renderSettings(); show('settings'); } else show(state.cameFrom); });
$('btn-back').addEventListener('click', () => show(state.cameFrom === 'settings' ? 'chat' : state.cameFrom));
$('btn-save-settings').addEventListener('click', async () => {
  try {
    const server = normalizeServer($('set-server').value);
    const maxSteps = Math.min(60, Math.max(3, Number($('set-steps').value) || 25));
    const changed = server !== state.config.server;
    state.config.server = server; state.config.maxSteps = maxSteps;
    await setConfig({ server, maxSteps, ...(changed ? { token: '', user: null } : {}) });
    if (changed) { state.config.token = ''; show('login'); fillLogin('Endereço alterado: entre de novo.'); return; }
    show('chat');
  } catch { $('account-info').textContent = 'Endereço inválido.'; }
});
$('btn-logout').addEventListener('click', async () => { await logout(state.config); state.config = await getConfig(); newConversation(); show('login'); fillLogin(); });

chrome.runtime.onMessage.addListener(message => { if (message?.type === 'pending-prompt') consumePending(); });
chrome.tabs.onActivated.addListener(updateSiteBar);
chrome.tabs.onUpdated.addListener((_id, change) => { if (change.status === 'complete' || change.url) updateSiteBar(); });

boot();
