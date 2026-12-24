// Conversa com o ChatGPT usando o login da sua conta (assinatura), sem chave de API.
// Usa o Codex CLI oficial da OpenAI com um login PRÓPRIO da Cazia (pasta
// ~/.casagpt/codex-home, fora do Google Drive), separado do app Codex do computador: entrar ou sair aqui não
// mexe no login do Codex. Todas as ferramentas do Codex (terminal, arquivos,
// navegador, plugins) ficam desligadas: ele só responde texto.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { DATA_DIR } from './storage.js';
import { displayArgs } from './agent.js';
import { cleanTodos } from './agentTools.js';
import { normalizeEffort } from './effort.js';

import { codexConnectorArgs, connectorPrompt } from './connectors.js';
const require = createRequire(import.meta.url);
const WORK_DIR = path.join(DATA_DIR, 'chatgpt-work');
const CODEX_HOME = process.env.CASA_CODEX_HOME || path.join(os.homedir(), '.casagpt', 'codex-home');
// Várias contas do ChatGPT: a conta principal ("chatgpt") usa CODEX_HOME; cada conta extra ("chatgpt-2", …)
// tem a sua própria pasta de login ao lado dela, então entrar ou sair numa não mexe nas outras.
export function accountHome(account = 'chatgpt') {
  const id = String(account || 'chatgpt').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 60) || 'chatgpt';
  if (id === 'chatgpt') return CODEX_HOME;
  return `${CODEX_HOME}-${id}`;
}
const authFile = home => path.join(home, 'auth.json');
const authBackup = home => path.join(home, 'auth.json.backup');
const ensureHome = home => { fs.mkdirSync(home, { recursive: true, mode: 0o700 }); return home; };
const codexEnv = (home = CODEX_HOME) => ({ ...process.env, CODEX_HOME: home, NO_COLOR: '1' });
const DISABLED_FEATURES = [
  'shell_tool', 'unified_exec', 'shell_snapshot', 'apps', 'plugins', 'remote_plugin', 'browser_use', 'browser_use_external',
  'in_app_browser', 'computer_use', 'hooks', 'view_image', 'multi_agent', 'image_generation', 'tool_suggest', 'sleep_tool',
  'code_mode_host', 'code_mode', 'memories'
];
// A busca da OpenAI e as ferramentas MCP (modo Agente e conectores) precisam do "code_mode_host" (estrutura que
// executa as ferramentas do Codex). Ele só fica ligado nesses casos; terminal (shell_tool/unified_exec) e o "code_mode" continuam desligados.
const disabledFeatures = web => DISABLED_FEATURES.filter(f => !(web && f === 'code_mode_host'));
const TIMEOUT_MS = 15 * 60 * 1000;
const AGENT_TIMEOUT_MS = 3 * 60 * 60 * 1000; // tarefas longas (apostila, pesquisa com subagentes)

function codexScript() {
  if (process.env.CODEX_BIN) return process.env.CODEX_BIN;
  try { return require.resolve('@openai/codex/bin/codex.js'); } catch { return null; }
}

export function codexInstalled() {
  return Boolean(codexScript());
}

function run(args, { input, signal, timeout = 30000, home = CODEX_HOME } = {}) {
  return new Promise((resolve, reject) => {
    const script = codexScript();
    if (!script) return reject(new Error('Codex não instalado. Rode "npm install" na pasta da Cazia.'));
    const isJs = script.endsWith('.js');
    const child = spawn(isJs ? process.execPath : script, isJs ? [script, ...args] : args, {
      cwd: WORK_DIR, env: codexEnv(ensureHome(home)), stdio: ['pipe', 'pipe', 'pipe']
    });
    let stdout = '';
    let stderr = '';
    const timer = setTimeout(() => child.kill('SIGTERM'), timeout);
    const onAbort = () => child.kill('SIGTERM');
    signal?.addEventListener('abort', onAbort, { once: true });
    child.stdout.on('data', d => { stdout += d; });
    child.stderr.on('data', d => { stderr += d; });
    child.on('error', reject);
    child.on('close', code => {
      clearTimeout(timer);
      signal?.removeEventListener('abort', onAbort);
      resolve({ code, stdout, stderr });
    });
    child.stdin.on('error', () => { /* o Codex saiu antes de ler: o código de saída já informa a falha */ });
    if (input !== undefined) child.stdin.end(input); else child.stdin.end();
  });
}

fs.mkdirSync(WORK_DIR, { recursive: true });
ensureHome(CODEX_HOME);

// ---------- Login ----------
const statusCache = new Map();

export async function loginStatus({ force = false, account = 'chatgpt' } = {}) {
  const home = accountHome(account);
  const cached = statusCache.get(home);
  if (!force && cached && Date.now() - cached.at < 30000) return cached.value;
  let value;
  if (!codexInstalled()) value = { installed: false, loggedIn: false, method: '' };
  else {
    const { stdout, stderr } = await run(['login', 'status'], { home }).catch(e => ({ stdout: '', stderr: e.message }));
    const text = `${stdout}\n${stderr}`;
    const loggedIn = /logged in/i.test(text) && !/not logged in/i.test(text);
    value = { installed: true, loggedIn, method: /chatgpt/i.test(text) ? 'ChatGPT' : (/api key/i.test(text) ? 'chave de API' : ''), detail: text.trim().split('\n').at(-1) };
  }
  statusCache.set(home, { at: Date.now(), value });
  return value;
}

const IDLE = { status: 'idle', method: '', url: '', code: '', error: '', hint: '' };
// Um login em andamento por conta (o login pelo navegador usa a porta 1455, então só um desses por vez).
const logins = new Map(); // home -> { process, state }
const loginOf = home => { if (!logins.has(home)) logins.set(home, { process: null, state: { ...IDLE } }); return logins.get(home); };

/** O ChatGPT vem com o login por código de dispositivo desligado; o Codex avisa para ativar em Segurança. */
function friendlyLoginError(output) {
  const tail = output.trim().split('\n').filter(Boolean).slice(-3).join(' ');
  if (/(dispositivo|device)/i.test(tail) && /(seguran|security|settings|configura)/i.test(tail)) {
    return { error: 'Sua conta do ChatGPT está com o login por código de dispositivo desligado.', hint: 'device-auth-disabled' };
  }
  if (/address already in use|1455/i.test(tail)) {
    return { error: 'A porta 1455, usada pelo login pelo navegador, está ocupada (outro login do Codex aberto?). Feche-o e tente de novo.', hint: '' };
  }
  return { error: output.trim().split('\n').filter(Boolean).at(-1) || 'O login não foi concluído.', hint: '' };
}

/**
 * Inicia o login da conta do ChatGPT.
 * - 'device' (padrão): código de dispositivo; funciona de qualquer lugar, mas precisa estar ativado
 *   em chatgpt.com → Configurações → Segurança.
 * - 'browser': login pelo navegador com retorno para 127.0.0.1:1455; só funciona num navegador deste computador.
 */
export function startLogin({ method = 'device', account = 'chatgpt' } = {}) {
  const home = ensureHome(accountHome(account));
  const entry = loginOf(home);
  if (entry.process) return entry.state;
  const script = codexScript();
  if (!script) throw new Error('Codex não instalado. Rode "npm install" na pasta da Cazia.');
  const browser = method === 'browser';
  if (browser && [...logins.values()].some(e => e.process && e.state.method === 'browser')) {
    throw new Error('Já há um login pelo navegador em andamento em outra conta do ChatGPT. Conclua ou cancele aquele primeiro.');
  }
  entry.state = { ...IDLE, status: 'starting', method: browser ? 'browser' : 'device' };
  const loginState = entry.state;
  // O Codex apaga o login atual ao iniciar um novo: guarda uma cópia para restaurar se o novo não for concluído.
  try { if (fs.existsSync(authFile(home))) fs.copyFileSync(authFile(home), authBackup(home)); } catch { /* sem login anterior */ }
  const isJs = script.endsWith('.js');
  const args = browser ? ['login'] : ['login', '--device-auth'];
  const child = spawn(isJs ? process.execPath : script, [...(isJs ? [script] : []), ...args], {
    cwd: WORK_DIR, env: codexEnv(home), stdio: ['ignore', 'pipe', 'pipe']
  });
  entry.process = child;
  let output = '';
  const onData = data => {
    output += String(data).replace(/\x1b\[[0-9;]*m/g, '');
    if (browser) {
      const url = output.match(/https:\/\/auth\.openai\.com\/oauth\/authorize\S+/);
      if (url) { loginState.url = url[0]; loginState.status = 'waiting'; }
      return;
    }
    const url = output.match(/https:\/\/\S+/);
    const code = output.match(/\b([A-Z0-9]{4,5}-[A-Z0-9]{4,5})\b/);
    if (url) loginState.url = url[0].replace(/[.)]+$/, '');
    if (code) loginState.code = code[1];
    if (loginState.url && loginState.code) loginState.status = 'waiting';
  };
  child.stdout.on('data', onData);
  child.stderr.on('data', onData);
  child.on('error', error => {
    clearTimeout(timer);
    if (entry.process !== child) return;
    entry.process = null;
    restoreBackup(home, false);
    entry.state = { ...IDLE, status: 'error', method: loginState.method, error: error.message };
  });
  const timer = setTimeout(() => child.kill('SIGTERM'), 15 * 60 * 1000);
  child.on('close', code => {
    clearTimeout(timer);
    // Um login cancelado que termina depois de outro ter começado não mexe no estado do novo.
    // Cancelado: devolve o login anterior (o Codex apaga o auth.json ao começar um novo login).
    if (child.cancelled) { if (!entry.process) restoreBackup(home, false); statusCache.delete(home); return; }
    if (entry.process !== child) return;
    entry.process = null;
    statusCache.delete(home);
    modelsCache.delete(home);
    restoreBackup(home, code === 0);
    const method = loginState.method;
    entry.state = child.cancelled ? { ...IDLE } : code === 0
      ? { ...IDLE, status: 'done', method }
      : { ...IDLE, status: 'error', method, ...friendlyLoginError(output) };
  });
  return loginState;
}

function restoreBackup(home, succeeded) {
  try {
    if (!fs.existsSync(authBackup(home))) return;
    if (!succeeded && !fs.existsSync(authFile(home))) fs.renameSync(authBackup(home), authFile(home));
    else fs.rmSync(authBackup(home), { force: true });
  } catch { /* ignore */ }
}

/** Apaga o login de uma conta extra removida, para uma conta nova com o mesmo id não herdar o login antigo. */
export function forgetAccount(account) {
  const home = accountHome(account);
  if (home === CODEX_HOME) return;
  cancelLogin({ account });
  statusCache.delete(home);
  modelsCache.delete(home);
  logins.delete(home);
  fs.rmSync(home, { recursive: true, force: true });
}

export function cancelLogin({ account = 'chatgpt' } = {}) {
  const entry = loginOf(accountHome(account));
  if (entry.process) { entry.process.cancelled = true; entry.process.kill('SIGTERM'); }
  entry.process = null;
  entry.state = { ...IDLE };
  return entry.state;
}

export function getLoginState({ account = 'chatgpt' } = {}) {
  return loginOf(accountHome(account)).state;
}

// ---------- Modelos ----------
const modelsCache = new Map();

export async function listModels({ account = 'chatgpt' } = {}) {
  const home = accountHome(account);
  const cached = modelsCache.get(home);
  if (cached && Date.now() - cached.at < 30 * 60 * 1000) return cached.value;
  const { stdout, code } = await run(['debug', 'models'], { timeout: 30000, home });
  if (code !== 0) throw new Error('Não foi possível listar os modelos do ChatGPT.');
  const json = JSON.parse(stdout);
  const list = (Array.isArray(json) ? json : json.models || [])
    .filter(m => m && m.slug && m.visibility !== 'hide' && !/review/i.test(m.slug))
    .map(m => {
      const levels = (m.supported_reasoning_levels || []).map(level => level?.effort || level).filter(level => typeof level === 'string');
      return {
        id: m.slug, name: m.display_name || m.slug, description: m.description || '', vision: (m.input_modalities || []).includes('image'),
        effort: levels.length ? { levels, default: m.default_reasoning_level || '' } : undefined
      };
    });
  modelsCache.set(home, { at: Date.now(), value: list });
  return list;
}

// ---------- Conversa ----------
function textOf(content) {
  if (typeof content === 'string') return content;
  return (content || []).filter(p => p.type === 'text').map(p => p.text).join('\n');
}

function writeImages(messages, dir) {
  const files = [];
  const last = messages.at(-1);
  if (!Array.isArray(last?.content)) return files;
  for (const part of last.content) {
    const url = part.type === 'image_url' ? part.image_url?.url : null;
    const match = url && url.match(/^data:image\/([\w+.-]+);base64,(.+)$/);
    if (!match) continue;
    const ext = match[1].replace('jpeg', 'jpg').replace(/\+.*/, '');
    const file = path.join(dir, `imagem-${files.length + 1}.${ext}`);
    fs.writeFileSync(file, Buffer.from(match[2], 'base64'));
    files.push(file);
  }
  return files;
}

export function buildPrompt(messages, { agent = false, web = false, connectors = [], browser = false } = {}) {
  const system = messages.filter(m => m.role === 'system').map(m => textOf(m.content)).join('\n\n');
  const chat = messages.filter(m => m.role !== 'system');
  const last = chat.at(-1);
  const history = chat.slice(0, -1).map(m => `### ${m.role === 'user' ? 'Usuário' : 'Assistente'}\n${textOf(m.content)}`).join('\n\n');
  return [
    browser
      ? 'Você está respondendo dentro da Cazia, como assistente que controla o navegador da pessoa. Para agir no navegador use SOMENTE os blocos <tool_call> descritos nas instruções do sistema (um por resposta, no fim). Você não tem terminal, arquivos locais nem as ferramentas próprias do Codex. Ao terminar, responda só com texto em Markdown.'
      : agent?.toolset === 'code'
      ? 'Você está respondendo dentro da Cazia, um aplicativo de chat. Responda em Markdown. Nesta conversa você pode executar código com as ferramentas run_python (Python com numpy, pandas, matplotlib, openpyxl) e run_javascript (Node.js) do servidor MCP "casa", isoladas e sem internet. Não use outras ferramentas locais.'
      : agent
      ? 'Você está respondendo dentro da Cazia, no modo Agente. Para trabalhar com arquivos, comandos, documentos e downloads use SOMENTE as ferramentas do servidor MCP "casa" (list_files, read_file, write_file, edit_file, delete_path, move_path, make_dir, search_files, run_command, create_document, get_law, download_url, update_todos, load_skill, delegate; run_command só existe quando a execução de comandos está ligada). Elas atuam na pasta de trabalho desta conversa. Responda em Markdown.'
      : connectors.length && !web
        ? 'Você está respondendo dentro da Cazia, um aplicativo de chat. Responda com texto (Markdown). Você não tem terminal, arquivos locais nem internet; as únicas ferramentas permitidas são as dos conectores descritos abaixo.'
      : web
        ? 'Você está respondendo dentro da Cazia, um aplicativo de chat. Responda com texto (Markdown). Nesta conversa você PODE pesquisar na internet com a ferramenta de busca (web search): use-a sempre que a pergunta depender de informações atuais, específicas ou que você não tem certeza, confira nas fontes (sites oficiais primeiro) e cite os links. Não invente dados. Você não tem acesso a terminal nem a arquivos nesta conversa.'
        : 'Você está respondendo dentro da Cazia, um aplicativo de chat. Responda apenas com texto (Markdown). Você não tem acesso a terminal, arquivos ou internet nesta conversa; não tente usar ferramentas.',
    connectors.length ? connectorPrompt(connectors) : '',
    agent && web ? 'Você também pode pesquisar na internet com a ferramenta de busca (web search) quando precisar; cite as fontes com links.' : '',
    web ? `Data de hoje: ${new Date().toLocaleDateString('pt-BR')}.` : '',
    system ? `<instrucoes_do_sistema>\n${system}\n</instrucoes_do_sistema>` : '',
    history ? `<historico_da_conversa>\n${history}\n</historico_da_conversa>` : '',
    `<mensagem_atual_do_usuario>\n${textOf(last?.content)}\n</mensagem_atual_do_usuario>`,
    'Responda à mensagem atual do usuário.'
  ].filter(Boolean).join('\n\n');
}

const MCP_SERVER = fileURLToPath(new URL('../mcp-server.js', import.meta.url));
const toml = value => JSON.stringify(value);

/**
 * Conversa com o ChatGPT. Com agent = { root, network, allowCommands }, o Codex recebe
 * as ferramentas da Cazia (servidor MCP) para trabalhar na pasta de trabalho.
 * oss = 'ollama' usa um modelo local no lugar do ChatGPT (usado em testes).
 */
export async function streamChatGPT({ model, messages, signal, onEvent, reasoningEffort, agent = null, oss = null, web = false, connectors = [], account = 'chatgpt', browser = false }) {
  const home = ensureHome(accountHome(account));
  const status = oss ? { installed: true, loggedIn: true } : await loginStatus({ account });
  if (!status.installed) throw new Error('ChatGPT: o Codex não está instalado. Rode "npm install" na pasta da Cazia.');
  if (!status.loggedIn) throw new Error('ChatGPT: entre com sua conta em Configurações → Provedores → ChatGPT.');
  const workDir = agent ? agent.root : WORK_DIR;
  const steps = [];

  const script = codexScript();
  if (!script) throw new Error('ChatGPT: o Codex não está instalado. Rode "npm install" na pasta da Cazia.');
  if (signal?.aborted) throw Object.assign(new Error('Interrompido'), { name: 'AbortError' });
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-img-'));
  const images = writeImages(messages, tmp);
  const conn = codexConnectorArgs(connectors);
  const serverNames = Object.fromEntries(connectors.map(c => [String(c.id).toLowerCase().replace(/[^a-z0-9_]/g, '_'), c.name]));
  const args = [
    'exec', '--json', '--ephemeral', '--skip-git-repo-check', '--ignore-user-config', '--ignore-rules',
    '--sandbox', 'read-only', '-c', 'approval_policy="never"',
    ...(normalizeEffort(reasoningEffort) ? ['-c', `model_reasoning_effort="${normalizeEffort(reasoningEffort)}"`] : []),
    // Busca na internet da própria OpenAI (nada roda neste computador); desligada quando não pedida.
    '-c', `web_search="${web && !oss ? 'live' : 'disabled'}"`,
    ...disabledFeatures(Boolean(web || agent || connectors.length) && !oss).flatMap(f => ['--disable', f]),
    ...(oss ? ['--oss', '--local-provider', oss] : []),
    ...(agent ? [
      '-c', `mcp_servers.casa.command=${toml(process.execPath)}`,
      '-c', `mcp_servers.casa.args=${toml([MCP_SERVER, agent.root, agent.network ? '1' : '0', agent.allowCommands ? '1' : '0', agent.autonomy || 'auto', agent.gateUrl || '', agent.scratch || '', agent.toolset || '', agent.refRoot || ''])}`,
      ...(agent.gateToken ? ['-c', `mcp_servers.casa.env.CAZIA_GATE_TOKEN=${toml(agent.gateToken)}`] : []),
      '-c', 'mcp_servers.casa.default_tools_approval_mode="approve"',
      '-c', 'mcp_servers.casa.startup_timeout_sec=30',
      '-c', 'mcp_servers.casa.tool_timeout_sec=900'
    ] : []),
    ...conn.args,
    ...(model ? ['-m', model] : []),
    ...images.flatMap(file => ['-i', file]),
    '-C', workDir, '-'
  ];

  const isJs = script.endsWith('.js');
  const child = spawn(isJs ? process.execPath : script, isJs ? [script, ...args] : args, {
    cwd: workDir, env: { ...codexEnv(home), ...conn.env }, stdio: ['pipe', 'pipe', 'pipe']
  });
  child.stdin.on('error', () => { /* idem: a saída antecipada já é tratada pelo código de saída */ });
  const onAbort = () => child.kill('SIGTERM');
  signal?.addEventListener('abort', onAbort, { once: true });
  const limitMs = agent ? AGENT_TIMEOUT_MS : TIMEOUT_MS;
  let timedOut = false;
  const timer = setTimeout(() => { timedOut = true; child.kill('SIGTERM'); }, limitMs);
  child.stdin.end(buildPrompt(messages, { agent: agent ? { toolset: agent.toolset || '' } : false, web, connectors, browser }));
  onEvent({ type: 'model', model });

  let buffer = '';
  let pending = null; // última mensagem do agente: só no fim sabemos se é a resposta final
  let failure = '';
  let stderr = '';
  child.stderr.on('data', d => { stderr += d; });

  let wroteText = false;
  let completed = false; // o Codex avisou que terminou a resposta
  const handle = event => {
    const item = event.item || {};
    if (item.type === 'web_search' && (event.type === 'item.started' || event.type === 'item.completed')) {
      // Pesquisas da busca da OpenAI aparecem na lista de ações, como as ferramentas da Cazia.
      const action = item.action || {};
      const query = item.query || (action.queries || [])[0] || action.query || '';
      const url = action.url || '';
      const step = {
        id: item.id, name: url ? 'read_url' : 'web_search', args: url ? { url, ...(action.pattern ? { procurar: action.pattern } : {}) } : (query ? { query } : {}),
        status: event.type === 'item.started' ? 'running' : 'done',
        summary: url ? (action.pattern ? `Procurou “${action.pattern}” em ${url}` : `Abriu ${url}`) : query ? `Pesquisou “${query.slice(0, 80)}”` : 'Pesquisando na internet…'
      };
      onEvent({ type: 'tool', step });
      if (event.type === 'item.completed') steps.push(step);
      return;
    }
    if ((agent || connectors.length) && item.type === 'mcp_tool_call' && (event.type === 'item.started' || event.type === 'item.completed')) {
      const content = item.result?.content || [];
      const text = content.map(c => c.text || '').join('\n');
      const structured = item.result?.structured_content || item.result?.structuredContent || {};
      const failed = event.type === 'item.completed' && (item.status === 'failed' || item.error || item.result?.is_error || /^ERRO:/.test(text));
      const step = {
        id: item.id, name: item.tool, ...(serverNames[item.server] ? { service: serverNames[item.server] } : {}), args: displayArgs(item.tool, item.arguments || {}),
        status: event.type === 'item.started' ? 'running' : failed ? (/NEGOU|Modo Plano|Aprovação indisponível/.test(text) ? 'denied' : 'error') : 'done',
        summary: (!serverNames[item.server] && structured.summary) || (failed ? `${serverNames[item.server] ? `${serverNames[item.server]}: ` : ''}${item.tool}: ${(item.error?.message || text).replace(/^ERRO:\s*/, '').slice(0, 200)}` : (serverNames[item.server] ? `${serverNames[item.server]}: ${item.tool}` : item.tool)),
        ...(item.tool === 'run_command' && event.type === 'item.completed' ? { stdout: text.slice(-4000) } : {}),
        ...(failed ? { error: item.error?.message || text.replace(/^ERRO:\s*/, '') } : {})
      };
      onEvent({ type: 'tool', step });
      if (event.type === 'item.completed') {
        steps.push(step);
        if (structured.changed?.length || item.tool === 'run_command') onEvent({ type: 'files' });
        if (item.tool === 'update_todos' && !failed) {
          const todos = structured.todos || cleanTodos(item.arguments?.todos);
          if (todos?.length) onEvent({ type: 'todos', todos });
        }
      }
      return;
    }
    if (agent && event.type === 'item.completed' && item.type === 'agent_message' && item.text) {
      // No modo Agente, cada mensagem do ChatGPT entre as ferramentas faz parte da resposta.
      onEvent({ type: 'text', delta: `${wroteText ? '\n\n' : ''}${item.text}` });
      wroteText = true;
      pending = null;
      return;
    }
    if (event.type === 'item.completed' && item.type === 'agent_message' && item.text) {
      // Mensagens intermediárias ("vou verificar…") viram raciocínio; a última é a resposta.
      if (pending) onEvent({ type: 'reasoning', delta: `${pending}\n\n` });
      pending = item.text;
    } else if (event.type === 'item.completed' && item.type === 'reasoning' && item.text) {
      onEvent({ type: 'reasoning', delta: `${item.text}\n\n` });
    } else if (event.type === 'turn.completed') {
      completed = true;
      const u = event.usage;
      if (!u) return;
      onEvent({ type: 'usage', usage: { prompt_tokens: u.input_tokens, completion_tokens: u.output_tokens, total_tokens: (u.input_tokens || 0) + (u.output_tokens || 0) } });
    } else if (event.type === 'turn.failed') {
      failure = event.error?.message || 'falha ao gerar a resposta';
    } else if (event.type === 'error') {
      failure = event.message || failure;
    }
  };

  await new Promise(resolve => {
    child.stdout.on('data', data => {
      buffer += data;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        if (!line.trim().startsWith('{')) continue;
        try { handle(JSON.parse(line)); } catch { /* linha que não é JSON */ }
      }
    });
    child.on('close', resolve);
    child.on('error', error => { failure = error.message; resolve(); });
  });
  clearTimeout(timer);
  signal?.removeEventListener('abort', onAbort);
  fs.rmSync(tmp, { recursive: true, force: true });
  limitsCache.delete(home); // o uso da assinatura mudou

  if (pending) onEvent({ type: 'text', delta: pending });
  if (signal?.aborted) return { steps };
  const answered = Boolean(pending || wroteText || steps.length);
  if (!completed || !(pending || wroteText)) {
    const reason = timedOut ? `passou do limite de ${Math.round(limitMs / 60_000)} minutos` : failure || stderr.trim().split('\n').filter(l => !/^WARNING|^- /.test(l)).at(-1) || (completed || !answered ? 'sem resposta' : 'a ligação com o ChatGPT terminou antes da resposta final');
    if (/usage limit|rate limit|quota/i.test(reason)) throw new Error(`ChatGPT: limite de uso da sua assinatura atingido. ${reason}`);
    if (!answered && /log ?in|auth|401|unauthorized/i.test(reason)) { statusCache.delete(home); throw new Error(`ChatGPT: é preciso entrar de novo com sua conta. ${reason}`); }
    // Já havia começado: quem chamou pode retomar de onde parou.
    throw Object.assign(new Error(`ChatGPT: ${reason}`), answered && !timedOut ? { interrupted: true } : {});
  }
  return { steps };
}

// ---------- Uso da assinatura ----------
// Lê pelo app-server do Codex quanto da janela de 5 horas e da semanal já foi usado.
const limitsCache = new Map();
export function forgetRateLimits(account) { limitsCache.delete(accountHome(account)); }
export function readRateLimits(account = 'chatgpt', { maxAge = 5 * 60 * 1000 } = {}) {
  const home = accountHome(account);
  const cached = limitsCache.get(home);
  if (cached && Date.now() - cached.at < maxAge) return cached.promise;
  const promise = new Promise(resolve => {
    const script = codexScript();
    if (!script || !fs.existsSync(authFile(home))) return resolve(null);
    const isJs = script.endsWith('.js');
    const child = spawn(isJs ? process.execPath : script, [...(isJs ? [script] : []), 'app-server'], {
      cwd: WORK_DIR, env: codexEnv(ensureHome(home)), stdio: ['pipe', 'pipe', 'ignore']
    });
    let buffer = '';
    let done = false;
    const finish = value => { if (done) return; done = true; clearTimeout(timer); child.kill('SIGTERM'); resolve(value); };
    const timer = setTimeout(() => finish(null), 20000);
    const send = message => { try { child.stdin.write(`${JSON.stringify(message)}\n`); } catch { finish(null); } };
    child.on('error', () => finish(null));
    child.on('close', () => finish(null));
    child.stdout.on('data', data => {
      buffer += data;
      const lines = buffer.split('\n');
      buffer = lines.pop() || '';
      for (const line of lines) {
        let message;
        try { message = JSON.parse(line); } catch { continue; }
        if (message.id === 1) { send({ method: 'initialized' }); send({ id: 2, method: 'account/rateLimits/read' }); }
        if (message.id === 2) finish(message.result ? cleanLimits(message.result) : null);
      }
    });
    send({ id: 1, method: 'initialize', params: { clientInfo: { name: 'cazia', title: 'Cazia', version: '1' } } });
  });
  limitsCache.set(home, { at: Date.now(), promise });
  promise.then(value => { if (!value) limitsCache.set(home, { at: Date.now() - maxAge + 60000, promise }); });
  return promise;
}
function cleanLimits(result) {
  const snap = result.rateLimitsByLimitId?.codex || result.rateLimits || {};
  const win = w => (w && Number.isFinite(w.usedPercent) ? { used: w.usedPercent, minutes: w.windowDurationMins || null, resetsAt: w.resetsAt ? w.resetsAt * 1000 : null } : null);
  return { plan: snap.planType || '', primary: win(snap.primary), secondary: win(snap.secondary), allowed: result.ordinaryUsageAllowed, reached: snap.rateLimitReachedType || null };
}
