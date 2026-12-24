// Cliente MCP da Cazia: abre um servidor (por comando ou por endereço), lista as ferramentas e as chama.
// Usado para dar os conectores aos modelos que não passam pelo Codex e para o botão Testar.
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';

const fail = (message, extra = {}) => Object.assign(new Error(message), { status: 502, ...extra });
const PROTOCOL = '2025-06-18';
const INIT_PARAMS = { protocolVersion: PROTOCOL, capabilities: {}, clientInfo: { name: 'cazia', version: '1.0.0' } };
const MAX_MESSAGE = 8 * 1024 * 1024;
const MAX_TOOL_PAGES = 10;

// ---------- Servidores por comando ----------
const SECRET_NAME = /^(CASA_|CAZIA_|CODEX_)|(TOKEN|SECRET|PASSW|API_?KEY|PRIVATE_KEY|CREDENTIAL)/i;
/** Ambiente do servidor: o necessário para rodar, sem as chaves da própria Cazia. */
export function serverEnv(extra = {}) {
  const env = {};
  for (const [key, value] of Object.entries(process.env)) if (!SECRET_NAME.test(key) || key === 'GOOGLE_APPLICATION_CREDENTIALS') env[key] = value;
  const home = os.homedir();
  // Rodando como serviço, o PATH do sistema é curto: acrescenta onde npx, uvx e docker costumam ficar.
  const dirs = [path.dirname(process.execPath), ...String(process.env.PATH || '').split(path.delimiter), '/opt/homebrew/bin', '/usr/local/bin', path.join(home, '.local', 'bin'), path.join(home, '.cargo', 'bin'), '/usr/bin', '/bin'];
  env.PATH = [...new Set(dirs.filter(Boolean))].join(path.delimiter);
  return { ...env, ...extra };
}

const MISSING = {
  npx: 'O npx (Node.js) não foi encontrado neste computador.',
  uvx: 'O uvx não foi encontrado neste computador. Instale o uv (docs.astral.sh/uv) e tente de novo.',
  docker: 'O Docker não foi encontrado neste computador. Instale e abra o Docker, depois tente de novo.'
};
const children = new Set();
const killGroup = (child, signal) => { try { process.kill(-child.pid, signal); } catch { try { child.kill(signal); } catch { /* já saiu */ } } };
process.on('exit', () => { for (const child of children) killGroup(child, 'SIGTERM'); });

function stdioTransport(target, onMessage, onClose) {
  // Grupo próprio de processos: npx e uvx abrem outros programas, que precisam fechar juntos.
  const child = spawn(target.command, target.args || [], { env: serverEnv(target.env), stdio: ['pipe', 'pipe', 'pipe'], detached: process.platform !== 'win32' });
  children.add(child);
  let buffer = ''; let stderr = ''; let closed = false;
  const end = error => { if (closed) return; closed = true; children.delete(child); onClose(error); };
  child.stdin.on('error', () => { /* o servidor saiu: tratado no evento exit */ });
  child.on('error', e => end(fail(e.code === 'ENOENT' ? MISSING[target.command] || `Não consegui iniciar "${target.command}": o comando não foi encontrado neste computador.` : `Não consegui iniciar "${target.command}": ${e.message}`)));
  child.on('exit', code => {
    if (target.command === 'docker' && /daemon|docker\.sock/i.test(stderr)) return end(fail('O Docker está instalado, mas fechado. Abra o Docker e tente de novo.'));
    end(fail(`O servidor encerrou (código ${code}). ${stderr.trim().slice(-300)}`.trim()));
  });
  child.stderr.on('data', d => { stderr = (stderr + d).slice(-4000); });
  child.stdout.setEncoding('utf8');
  child.stdout.on('data', d => {
    buffer += d;
    if (buffer.length > MAX_MESSAGE) { killGroup(child, 'SIGKILL'); return; }
    let i;
    while ((i = buffer.indexOf('\n')) >= 0) {
      const line = buffer.slice(0, i).trim(); buffer = buffer.slice(i + 1);
      if (!line) continue;
      let msg; try { msg = JSON.parse(line); } catch { continue; }
      for (const m of Array.isArray(msg) ? msg : [msg]) onMessage(m);
    }
  });
  return {
    send: async message => { if (!closed) child.stdin.write(`${JSON.stringify(message)}\n`); },
    close: () => {
      if (closed) return;
      child.stdin.end();
      setTimeout(() => { if (children.has(child)) killGroup(child, 'SIGTERM'); }, 1000).unref();
      setTimeout(() => { if (children.has(child)) killGroup(child, 'SIGKILL'); }, 4000).unref();
    }
  };
}

// ---------- Servidores por endereço (streamable HTTP) ----------
/** Lê os eventos de uma resposta text/event-stream conforme chegam. */
async function* sseMessages(body) {
  const decoder = new TextDecoder();
  let buffer = '';
  for await (const chunk of body) {
    buffer = (buffer + decoder.decode(chunk, { stream: true })).replace(/\r\n?/g, '\n');
    if (buffer.length > MAX_MESSAGE) throw fail('Resposta grande demais do serviço.');
    let i;
    while ((i = buffer.indexOf('\n\n')) >= 0) {
      const data = buffer.slice(0, i).split('\n').filter(l => l.startsWith('data:')).map(l => l.slice(5).replace(/^ /, '')).join('\n');
      buffer = buffer.slice(i + 2);
      if (!data) continue;
      let msg; try { msg = JSON.parse(data); } catch { continue; }
      yield* Array.isArray(msg) ? msg : [msg];
    }
  }
}

function httpTransport(target, onMessage) {
  let session = ''; let version = ''; let headers = target.headers || {};
  const post = async (message, signal) => {
    let url = target.url;
    for (let hop = 0; ; hop += 1) {
      const response = await fetch(url, {
        method: 'POST', redirect: 'manual', signal, body: JSON.stringify(message),
        headers: { 'Content-Type': 'application/json', Accept: 'application/json, text/event-stream', ...headers, ...(session ? { 'Mcp-Session-Id': session } : {}), ...(version ? { 'MCP-Protocol-Version': version } : {}) }
      });
      const location = response.headers.get('location');
      if (response.status >= 300 && response.status < 400 && location) {
        const next = new URL(location, url);
        // As chaves só seguem para o mesmo endereço.
        if (hop >= 3 || next.origin !== new URL(url).origin) throw fail('O serviço mudou de endereço. Confira o endereço do conector.');
        await response.body?.cancel().catch(() => {});
        url = next.toString();
        continue;
      }
      return response;
    }
  };
  const send = async (message, { signal, retried = false } = {}) => {
    let response;
    try { response = await post(message, signal); } catch (error) {
      if (error.status || error.name === 'AbortError' || error.name === 'TimeoutError') throw error;
      const local = /^https?:\/\/(127\.|localhost)/.test(target.url);
      throw fail(local ? 'Nada respondeu neste computador. Abra o aplicativo do serviço e ligue o servidor MCP dele.' : `Não consegui falar com ${new URL(target.url).host}. Confira a internet.`);
    }
    if (response.status === 401 && target.renew && !retried) {
      await response.body?.cancel().catch(() => {});
      headers = await target.renew();
      return send(message, { signal, retried: true });
    }
    if (!response.ok) {
      const text = (await response.text().catch(() => '')).slice(0, 2000);
      if (response.status === 401) throw fail(target.oauth ? 'A entrada venceu ou foi retirada. Entre de novo no serviço.' : 'O serviço não aceitou a chave. Confira a chave do conector.', { needsLogin: true });
      if (response.status === 404 && session) throw fail('A sessão com o serviço terminou.', { sessionGone: true });
      let reason = '';
      try { const data = JSON.parse(text); reason = data.error?.message || data.error_description || data.message || (typeof data.error === 'string' ? data.error : ''); } catch { /* sem detalhe */ }
      throw fail(response.status === 403 ? `O serviço não deu permissão${reason ? `: ${reason}` : ' (403)'}.` : `O serviço respondeu ${response.status}${reason ? `: ${String(reason).slice(0, 300)}` : ''}.`);
    }
    session = response.headers.get('mcp-session-id') || session;
    if (message.id === undefined || !message.method) { await response.body?.cancel().catch(() => {}); return; }
    if ((response.headers.get('content-type') || '').includes('text/event-stream')) {
      // O serviço pode deixar o fluxo aberto: para de ler assim que a resposta deste pedido chega.
      for await (const m of sseMessages(response.body)) { onMessage(m); if (m.id === message.id && !m.method) return; }
      throw fail('O serviço fechou a conexão antes de responder.');
    }
    const text = await response.text();
    if (text.length > MAX_MESSAGE) throw fail('Resposta grande demais do serviço.');
    let data; try { data = JSON.parse(text); } catch { throw fail('O endereço respondeu, mas não é um servidor MCP.'); }
    for (const m of Array.isArray(data) ? data : [data]) onMessage(m);
  };
  return {
    send, setVersion: v => { version = v; },
    close: () => { if (session) fetch(target.url, { method: 'DELETE', redirect: 'error', signal: AbortSignal.timeout(5000), headers: { ...headers, 'Mcp-Session-Id': session } }).then(r => r.body?.cancel()).catch(() => {}); }
  };
}

// ---------- Sessão ----------
/**
 * Abre a sessão. target: { type, command, args, env } ou { type: 'http', url, headers, renew(), oauth }.
 * Devolve { tools, call(name, args, { signal }), close(), closed }.
 */
export async function openSession(target, { signal, startTimeout = 90_000, callTimeout = 120_000 } = {}) {
  const waiting = new Map();
  let nextId = 1;
  const session = { closed: false, tools: [] };
  const drop = error => { session.closed = true; for (const { reject } of waiting.values()) reject(error); waiting.clear(); };
  const onMessage = m => {
    if (!m || typeof m !== 'object') return;
    if (m.method && m.id !== undefined) {
      // Pedidos do servidor: responde só ao ping; a Cazia não oferece amostragem nem perguntas.
      transport.send(m.method === 'ping' ? { jsonrpc: '2.0', id: m.id, result: {} } : { jsonrpc: '2.0', id: m.id, error: { code: -32601, message: 'Method not found' } }).catch(() => {});
      return;
    }
    const entry = waiting.get(m.id);
    if (!entry) return;
    waiting.delete(m.id);
    if (m.error) entry.reject(fail(String(m.error.message || 'O serviço devolveu um erro.').slice(0, 600), { rpc: true })); else entry.resolve(m.result || {});
  };
  const transport = target.type === 'http' ? httpTransport(target, onMessage) : stdioTransport(target, onMessage, drop);
  const request = (method, params, { timeout = callTimeout, signal: outer } = {}) => {
    const id = nextId; nextId += 1;
    const limit = AbortSignal.timeout(timeout);
    const combined = outer ? AbortSignal.any([outer, limit]) : limit;
    return new Promise((resolve, reject) => {
      const onAbort = () => {
        if (!waiting.delete(id)) return;
        if (method === 'tools/call') transport.send({ jsonrpc: '2.0', method: 'notifications/cancelled', params: { requestId: id } }).catch(() => {});
        reject(outer?.aborted ? Object.assign(new Error('Interrompido'), { name: 'AbortError' }) : fail(target.type === 'http' ? `Sem resposta em ${Math.round(timeout / 1000)} s.` : `Sem resposta em ${Math.round(timeout / 1000)} s (na primeira vez o programa do serviço pode estar sendo baixado; tente de novo).`));
      };
      const settle = fn => value => { combined.removeEventListener('abort', onAbort); fn(value); };
      waiting.set(id, { resolve: settle(resolve), reject: settle(reject) });
      if (combined.aborted) return onAbort();
      combined.addEventListener('abort', onAbort, { once: true });
      transport.send({ jsonrpc: '2.0', id, method, ...(params ? { params } : {}) }, { signal: combined })
        .then(() => { if (target.type === 'http' && waiting.has(id)) { const w = waiting.get(id); waiting.delete(id); w.reject(fail('O serviço não respondeu ao pedido.')); } })
        .catch(error => { const w = waiting.get(id); if (w) { if (combined.aborted) return onAbort(); waiting.delete(id); w.reject(error); } });
    });
  };
  session.close = () => { if (!session.closed) { session.closed = true; transport.close(); drop(fail('Conexão encerrada.')); } };
  try {
    const init = await request('initialize', INIT_PARAMS, { timeout: startTimeout, signal });
    transport.setVersion?.(init.protocolVersion || PROTOCOL);
    session.instructions = typeof init.instructions === 'string' ? init.instructions.slice(0, 1500) : '';
    const limit = AbortSignal.timeout(Math.min(startTimeout, 20_000));
    await transport.send({ jsonrpc: '2.0', method: 'notifications/initialized' }, { signal: signal ? AbortSignal.any([signal, limit]) : limit }).catch(() => {});
    let cursor;
    for (let page = 0; page < MAX_TOOL_PAGES; page += 1) {
      const list = await request('tools/list', cursor ? { cursor } : {}, { timeout: 30_000, signal });
      session.tools.push(...(Array.isArray(list.tools) ? list.tools : []).filter(t => t && typeof t.name === 'string'));
      cursor = list.nextCursor;
      if (!cursor) break;
    }
  } catch (error) { session.close(); throw error; }
  if (target.tools?.length) session.tools = session.tools.filter(t => target.tools.includes(t.name));
  session.call = (name, args, options = {}) => request('tools/call', { name, arguments: args || {} }, { signal: options.signal });
  return session;
}

/** Transforma o resultado de uma ferramenta em texto para o modelo. */
export function resultText(result) {
  const parts = [];
  for (const item of Array.isArray(result?.content) ? result.content : []) {
    if (item?.type === 'text') parts.push(String(item.text ?? ''));
    else if (item?.type === 'image' || item?.type === 'audio') parts.push(`[${item.type === 'image' ? 'imagem' : 'áudio'} ${item.mimeType || ''}: não exibido aqui]`);
    else if (item?.type === 'resource_link') parts.push(`${item.title || item.name || 'Link'}: ${item.uri}`);
    else if (item?.type === 'resource') parts.push(item.resource?.text ? String(item.resource.text) : `[arquivo ${item.resource?.uri || ''}]`);
  }
  if (!parts.some(p => p.trim()) && result?.structuredContent !== undefined) parts.push(JSON.stringify(result.structuredContent));
  return parts.join('\n').trim() || '(sem conteúdo)';
}
