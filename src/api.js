// Quando a interface é aberta pelo próprio programa (localhost), usa caminhos relativos.
// Quando é aberta pelo site (GitHub Pages), conversa com o programa local pelo endereço salvo.
export const DEFAULT_SERVER = 'http://127.0.0.1:3210';
// Só o site do GitHub Pages fala com um programa em outro endereço; aberto pelo próprio
// programa (localhost ou endereço público do túnel), usa o mesmo endereço.
export const IS_HOSTED = /\.github\.io$/i.test(window.location.hostname);
export const DOWNLOAD_URL = 'https://github.com/jesuspity/Cazia/archive/refs/heads/main.zip';
export const REPO_URL = 'https://github.com/jesuspity/Cazia';

export function getServer() {
  if (!IS_HOSTED) return '';
  try { return localStorage.getItem('casa-gpt-server') || DEFAULT_SERVER; } catch { return DEFAULT_SERVER; }
}
export function setServer(url) {
  try { localStorage.setItem('casa-gpt-server', String(url || '').trim().replace(/\/+$/, '') || DEFAULT_SERVER); } catch { /* ignore */ }
}
export const apiUrl = path => `${getServer()}/api${path}`;

// Sessão: o token fica no navegador (um por endereço de servidor).
const tokenKey = () => `casa-gpt-token:${getServer() || 'local'}`;
export function getToken() {
  try { return localStorage.getItem(tokenKey()) || ''; } catch { return ''; }
}
export function setToken(token) {
  try { token ? localStorage.setItem(tokenKey(), token) : localStorage.removeItem(tokenKey()); } catch { /* ignore */ }
}
// Contas neste aparelho: dá para entrar com mais de um usuário e trocar sem digitar a senha de novo.
const accountsKey = () => `casa-gpt-accounts:${getServer() || 'local'}`;
export function getAccounts() {
  try { const list = JSON.parse(localStorage.getItem(accountsKey()) || '[]'); return Array.isArray(list) ? list.filter(a => a?.username && a?.token) : []; } catch { return []; }
}
function saveAccounts(list) { try { localStorage.setItem(accountsKey(), JSON.stringify(list)); } catch { /* sem armazenamento */ } }
/** Guarda (ou atualiza) a conta com a sessão dela. */
export function rememberAccount(user, token) {
  if (!user?.username || !token) return getAccounts();
  const entry = { username: user.username, name: user.name || user.username, admin: Boolean(user.admin), avatar: user.avatar || 0, token };
  const list = getAccounts();
  const index = list.findIndex(a => a.username === user.username);
  if (index >= 0) list[index] = entry; else list.push(entry);
  saveAccounts(list);
  return list;
}
export function forgetAccount(username) {
  const list = getAccounts().filter(a => a.username !== username);
  saveAccounts(list);
  return list;
}

/** URL para <img>/<a> (não enviam cabeçalhos): leva o token na query. */
export const fileUrl = path => `${apiUrl(path)}${path.includes('?') ? '&' : '?'}token=${encodeURIComponent(getToken())}`;

export class OfflineError extends Error {}
export class AuthError extends Error {}

async function doFetch(path, init = {}) {
  const token = getToken();
  const headers = { ...(init.headers || {}), ...(token ? { Authorization: `Bearer ${token}` } : {}) };
  let response;
  try {
    response = await fetch(apiUrl(path), { ...init, headers });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new OfflineError('Não foi possível falar com o programa Cazia no seu computador.');
  }
  if (response.status === 401 && !path.startsWith('/auth/login')) {
    setToken('');
    if (token) window.dispatchEvent(new Event('casa-gpt-logout'));
    const payload = await response.json().catch(() => null);
    throw new AuthError(payload?.error || 'Sessão expirada. Entre novamente.');
  }
  return response;
}

export async function api(path, options = {}) {
  const init = { ...options };
  if (init.json !== undefined) {
    init.body = JSON.stringify(init.json);
    init.headers = { 'Content-Type': 'application/json', ...(init.headers || {}) };
    delete init.json;
  }
  const response = await doFetch(path, init);
  const contentType = response.headers.get('content-type') || '';
  const payload = contentType.includes('application/json') ? await response.json() : null;
  if (!response.ok) throw Object.assign(new Error(payload?.error || payload?.message || `Erro HTTP ${response.status}`), { data: payload, status: response.status });
  return payload;
}

/** POST que devolve um arquivo binário (ex.: áudio) como Blob. */
export async function apiBlob(path, { json, signal } = {}) {
  const response = await doFetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(json || {}), signal });
  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    throw new Error(payload?.error || `Erro HTTP ${response.status}`);
  }
  return response.blob();
}

/** Faz POST e lê a resposta em streaming (eventos "data: {...}"). */
/** A ligação com o servidor caiu no meio (a resposta continua lá). */
export class LostError extends Error { constructor(message = 'A ligação com a Cazia caiu.') { super(message); this.lost = true; } }
const SILENCE_MS = 45_000; // com `pulse`, o servidor dá sinal a cada 15 s: silêncio maior é ligação morta
const GATEWAY = new Set([502, 503, 504, 520, 521, 522, 523, 524, 530]); // o túnel responde, mas o programa não

async function streamFrom(path, init, { signal, onEvent, pulse = false }) {
  let response;
  try { response = await doFetch(path, { ...init, signal }); } catch (error) { if (error instanceof OfflineError) throw new LostError(error.message); throw error; }
  if (response.status === 204) return false;
  if (!response.ok || !response.body) {
    const payload = await response.json().catch(() => null);
    if (GATEWAY.has(response.status) && !payload?.error) throw new LostError();
    throw Object.assign(new Error(payload?.error || `Erro HTTP ${response.status}`), { status: response.status, data: payload });
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  // Celular que dormiu ou trocou de rede: a leitura pode ficar parada para sempre, sem erro.
  let lastByte = Date.now();
  let giveUp;
  const silent = new Promise((_, reject) => { giveUp = () => reject(new LostError()); });
  silent.catch(() => {});
  const check = limit => { if (Date.now() - lastByte > limit) giveUp(); };
  const timer = pulse ? setInterval(() => check(SILENCE_MS), 5000) : 0;
  const onVisible = () => { if (pulse && document.visibilityState === 'visible') check(20_000); };
  document.addEventListener('visibilitychange', onVisible);
  try {
    await readEvents();
  } catch (error) {
    if (signal?.aborted) throw error.name === 'AbortError' ? error : new DOMException('Interrompido', 'AbortError');
    throw error.lost ? error : new LostError();
  } finally {
    clearInterval(timer);
    document.removeEventListener('visibilitychange', onVisible);
    reader.cancel().catch(() => {});
  }
  return true;

  async function readEvents() {
    while (true) {
      const { value, done } = await Promise.race([reader.read(), silent]);
      if (done) break;
      lastByte = Date.now();
      buffer += decoder.decode(value, { stream: true });
      const blocks = buffer.split('\n\n');
      buffer = blocks.pop() || '';
      for (const block of blocks) {
        const line = block.split('\n').find(l => l.startsWith('data:'));
        if (!line) continue;
        try { onEvent(JSON.parse(line.slice(5))); } catch { /* ignora trechos inválidos */ }
      }
    }
  }
}
export const streamPost = (path, body, { headers, ...options }) => streamFrom(path, { method: 'POST', body, ...(headers ? { headers } : {}) }, options);
/** Liga a tela a uma resposta em andamento. Devolve false se ela já terminou. */
export const streamGet = (path, options) => streamFrom(path, {}, options);

/** Espera um pouco para tentar de novo; volta antes se a rede ou a tela voltarem. */
export const untilBack = (ms, signal) => new Promise(resolve => {
  const done = () => { clearTimeout(timer); window.removeEventListener('online', done); document.removeEventListener('visibilitychange', onVisible); signal?.removeEventListener('abort', done); resolve(); };
  const onVisible = () => { if (document.visibilityState === 'visible') done(); };
  const timer = setTimeout(done, ms);
  window.addEventListener('online', done);
  document.addEventListener('visibilitychange', onVisible);
  signal?.addEventListener('abort', done);
});

export function formatTime(value) {
  if (!value) return '';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '';
  const today = new Date();
  const sameDay = date.toDateString() === today.toDateString();
  return sameDay
    ? date.toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' })
    : date.toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
}

export function prettySize(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

export function groupChats(chats) {
  const now = new Date();
  const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const groups = { Fixadas: [], Hoje: [], Ontem: [], 'Últimos 7 dias': [], 'Últimos 30 dias': [], Anteriores: [] };
  for (const chat of chats) {
    const t = Number(chat.updatedAt || chat.createdAt || 0);
    if (chat.pinned) groups.Fixadas.push(chat);
    else if (t >= todayStart) groups.Hoje.push(chat);
    else if (t >= todayStart - 86400000) groups.Ontem.push(chat);
    else if (t >= todayStart - 7 * 86400000) groups['Últimos 7 dias'].push(chat);
    else if (t >= todayStart - 30 * 86400000) groups['Últimos 30 dias'].push(chat);
    else groups.Anteriores.push(chat);
  }
  return Object.entries(groups).filter(([, items]) => items.length);
}
