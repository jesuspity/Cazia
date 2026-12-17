// Conversa com o programa Cazia (login, lista de modelos e um passo do agente por vez).
const DEFAULTS = { server: 'http://127.0.0.1:3210', token: '', user: null, model: '', efforts: {}, mode: 'ask', maxSteps: 25, sites: [] };

export async function getConfig() {
  const stored = await chrome.storage.local.get(Object.keys(DEFAULTS));
  return { ...DEFAULTS, ...stored };
}
export async function setConfig(patch) {
  await chrome.storage.local.set(patch);
}

export function normalizeServer(value) {
  let text = String(value || '').trim();
  if (!text) return DEFAULTS.server;
  if (!/^https?:\/\//i.test(text)) text = `${/^(127\.|localhost|\[::1\])/i.test(text) ? 'http' : 'https'}://${text}`;
  const url = new URL(text);
  return `${url.protocol}//${url.host}`;
}

export class AuthError extends Error {}

async function request(config, path, init = {}) {
  let response;
  try {
    response = await fetch(`${config.server}/api${path}`, { ...init, headers: { ...(init.headers || {}), ...(config.token ? { Authorization: `Bearer ${config.token}` } : {}) } });
  } catch (error) {
    if (error.name === 'AbortError') throw error;
    throw new Error('Não consegui falar com a Cazia. Confira se o programa está aberto e o endereço está certo.');
  }
  if (response.status === 401 && !path.startsWith('/auth/login')) throw new AuthError('Sua sessão terminou. Entre de novo.');
  return response;
}

export async function login(server, username, password) {
  const config = { server: normalizeServer(server), token: '' };
  const response = await request(config, '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Erro ${response.status}`);
  await setConfig({ server: config.server, token: data.token, user: { username: data.user.username, name: data.user.name, agent: Boolean(data.user.agent) } });
  return data.user;
}

export async function logout(config) {
  try { await request(config, '/auth/logout', { method: 'POST' }); } catch { /* sem conexão: só esquece */ }
  await setConfig({ token: '', user: null });
}

export async function listModels(config) {
  const response = await request(config, '/browser/models');
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `Erro ${response.status}`);
  return data;
}

/** Um passo do agente: manda a conversa e recebe o texto (em tempo real) e as chamadas de ferramenta. */
export async function step(config, { messages, model, effort = '', first = false }, { signal, onText, onStatus } = {}) {
  const response = await request(config, '/browser/step', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ messages, model, effort, first }), signal });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || `Erro ${response.status}`);
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let done = null;
  for (;;) {
    const { value, done: finished } = await reader.read();
    if (finished) break;
    buffer += decoder.decode(value, { stream: true });
    const blocks = buffer.split('\n\n');
    buffer = blocks.pop() || '';
    for (const block of blocks) {
      const line = block.split('\n').find(l => l.startsWith('data:'));
      if (!line) continue;
      let event;
      try { event = JSON.parse(line.slice(5)); } catch { continue; }
      if (event.type === 'text') onText?.(event.delta);
      else if (event.type === 'status') onStatus?.(event.status);
      else if (event.type === 'error') throw new Error(event.hint ? `${event.error} ${event.hint}` : event.error);
      else if (event.type === 'done') done = event;
    }
  }
  if (!done) throw new Error('A resposta foi interrompida.');
  return done;
}
