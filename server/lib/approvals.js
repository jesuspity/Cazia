// Autonomia do modo Agente (inspirada no Codex e no Claude Code):
//   plan → só ferramentas de leitura; o agente investiga e entrega um plano.
//   ask  → ações arriscadas (comandos, apagar, baixar) esperam o usuário clicar em Permitir.
//   auto → tudo roda direto (comportamento antigo).
// As aprovações ficam pendentes aqui até o usuário responder pela interface.
import crypto from 'node:crypto';

export const AUTONOMY_LEVELS = ['plan', 'ask', 'auto'];
export const normalizeAutonomy = value => (AUTONOMY_LEVELS.includes(value) ? value : 'ask');

/** Ferramentas que só leem (permitidas no modo Plano). */
export const READ_ONLY_TOOLS = new Set(['list_files', 'read_file', 'search_files', 'web_search', 'read_url', 'update_todos', 'load_skill', 'delegate']);
/** Ferramentas que pedem aprovação no nível "Perguntar". Escritas na pasta podem ser desfeitas pelo checkpoint. */
export const RISKY_TOOLS = new Set(['run_command', 'delete_path', 'download_url']);

const pending = new Map(); // id -> { chatId, username, tool, args, resolve, createdAt }
const channels = new Map(); // token -> { gate, actions } (para o servidor MCP do ChatGPT)

/** Sem resposta por tanto tempo (a pessoa saiu e não voltou), a ação é negada e a tarefa segue ou termina. */
export const APPROVAL_WAIT_MS = 6 * 60 * 60 * 1000;

const newId = () => `ap_${crypto.randomBytes(9).toString('hex')}`;

/**
 * Cria o "portão" de uma resposta do agente. gate(name, args) resolve com
 * { allow: true } ou { allow: false, reason } e emite eventos { type: 'approval' } para a tela.
 */
export function createGate({ autonomy, chatId, username, emit, signal, unattended = false }) {
  const level = normalizeAutonomy(autonomy);
  const always = new Set(); // ferramentas liberadas pelo usuário até o fim desta resposta
  // service: { name, action, readOnly } quando a ferramenta é de um conector (Notion, GitHub…).
  const gate = async (tool, args = {}, service = null) => {
    const name = service ? `${service.name}: ${service.action}` : tool;
    if (level === 'plan' && !(service ? service.readOnly : READ_ONLY_TOOLS.has(name))) {
      return { allow: false, reason: 'Modo Plano: só ferramentas de leitura. Descreva esta ação no plano; ela será executada depois que o usuário aprovar.' };
    }
    // Tarefa agendada: não há ninguém para aprovar, então os serviços só são lidos.
    if (service && !service.readOnly && unattended) return { allow: false, reason: 'Tarefa agendada: não há ninguém para aprovar. Em serviços, só a leitura é permitida. Entregue o conteúdo pronto na resposta para o usuário usar.' };
    if (level !== 'ask' || !(service ? !service.readOnly : RISKY_TOOLS.has(name)) || always.has(name)) return { allow: true };
    if (signal?.aborted) return { allow: false, reason: 'Interrompido.' };
    const id = newId();
    const approval = { id, tool: service ? service.action : name, ...(service ? { service: service.name } : {}), args: service ? serviceArgs(args) : summarize(args), createdAt: Date.now() };
    emit?.({ type: 'approval', approval: { ...approval, status: 'pending' } });
    let timer;
    const decision = await new Promise(resolve => {
      pending.set(id, { chatId, username, resolve });
      timer = setTimeout(() => resolve('deny'), APPROVAL_WAIT_MS);
      timer.unref?.();
      signal?.addEventListener('abort', () => resolve('deny'), { once: true });
    });
    clearTimeout(timer);
    pending.delete(id);
    if (decision === 'always') always.add(name);
    const allow = decision === 'allow' || decision === 'always';
    emit?.({ type: 'approval', approval: { ...approval, status: allow ? 'allowed' : 'denied' } });
    return allow ? { allow: true } : { allow: false, reason: 'O usuário NEGOU esta ação. Não tente de novo da mesma forma; siga sem ela ou pergunte ao usuário o que prefere.' };
  };
  gate.level = level;
  return gate;
}

/** Resposta do usuário a uma aprovação pendente. Só o dono da conversa decide. */
export function resolveApproval({ chatId, id, decision, username }) {
  const item = pending.get(id);
  if (!item || item.chatId !== chatId) return false;
  if (item.username && username && item.username !== username) return false;
  item.resolve(['allow', 'always', 'deny'].includes(decision) ? decision : 'deny');
  return true;
}

export const pendingCount = () => pending.size;

/** Canal para o servidor MCP (processo separado) consultar o portão desta resposta. */
export function openChannel(gate, actions = {}) {
  const token = crypto.randomBytes(24).toString('hex');
  channels.set(token, { gate, actions });
  return { token, close: () => channels.delete(token) };
}

export async function askChannel(token, name, args) {
  const channel = typeof token === 'string' ? channels.get(token) : null;
  if (!channel) return { allow: false, reason: 'Sessão do agente encerrada.' };
  return channel.gate(name, args);
}

/** Executa no servidor uma ação pedida pelo servidor MCP (load_skill, delegate). */
export async function callChannel(token, action, args) {
  const channel = typeof token === 'string' ? channels.get(token) : null;
  if (!channel) throw new Error('Sessão do agente encerrada.');
  const run = channel.actions?.[action];
  if (!run) throw new Error(action === 'delegate' ? 'Subagentes indisponíveis aqui.' : 'Nenhuma skill disponível.');
  const verdict = await channel.gate(action, args);
  if (!verdict.allow) throw new Error(verdict.reason || 'Ação não permitida.');
  return run(args);
}

function summarize(args) {
  const out = {};
  for (const [key, value] of Object.entries(args || {})) {
    if (['content', 'markdown', 'new_text', 'old_text'].includes(key)) out[key] = `${String(value).length} caracteres`;
    else out[key] = typeof value === 'string' && value.length > 400 ? `${value.slice(0, 400)}…` : value;
  }
  return out;
}
/** O que vai para um serviço aparece inteiro no cartão: todos os campos, os curtos primeiro; só textos longos são cortados, e o corte é dito. */
function serviceArgs(args) {
  const fields = Object.entries(args || {}).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value) ?? '']);
  const limit = Math.max(300, Math.floor(12_000 / Math.max(fields.length, 1)));
  return Object.fromEntries(fields.sort((a, b) => a[1].length - b[1].length).map(([key, value]) => [key, value.length > limit ? `${value.slice(0, limit)}… (mais ${value.length - limit} caracteres)` : value]));
}
