#!/usr/bin/env node
// Servidor MCP (stdio) com as ferramentas do modo Agente da Cazia. O Codex
// (ChatGPT pela sua conta) usa estas ferramentas em vez das dele, para trabalhar
// só na pasta de trabalho da conversa e executar comandos no sandbox.
// Uso: node server/mcp-server.js <pasta-de-trabalho> <internet:0|1> <comandos:0|1> [autonomia] [endereço-do-portão]
// O token do portão (aprovações do usuário) vem na variável CAZIA_GATE_TOKEN.
import fs from 'node:fs';
import readline from 'node:readline';
import { TOOL_DEFINITIONS, EXTRA_TOOL_DEFINITIONS, CODE_TOOL_DEFINITIONS, CODE_TOOL_NAMES, runTool } from './lib/agentTools.js';
import { READ_ONLY_TOOLS, RISKY_TOOLS, normalizeAutonomy } from './lib/approvals.js';

const [root, network = '1', commands = '1', autonomyArg = 'auto', gateUrl = '', scratchArg = '', toolsetArg = '', refArg = ''] = process.argv.slice(2);
// toolset "code": só run_python e run_javascript (Executar código no Chat).
const codeOnly = toolsetArg === 'code';
const autonomy = normalizeAutonomy(autonomyArg);
const gateToken = process.env.CAZIA_GATE_TOKEN || '';

/** Pede ao servidor da Cazia uma ação que só ele pode fazer (skills do usuário, subagentes). */
async function remote(action, args) {
  const response = await fetch(gateUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: gateToken, action, args }) });
  const result = JSON.parse((await response.text()).trim() || '{}');
  if (result.error) throw new Error(result.error);
  return result;
}

/** Pergunta ao servidor da Cazia se a ação pode rodar (o usuário aprova pela interface). */
async function askGate(name, args) {
  if (autonomy === 'plan' && !READ_ONLY_TOOLS.has(name)) return { allow: false, reason: 'Modo Plano: só ferramentas de leitura.' };
  if (autonomy === 'auto' || !RISKY_TOOLS.has(name)) return { allow: true };
  if (!gateUrl) return { allow: false, reason: 'Aprovação indisponível.' };
  try {
    const response = await fetch(gateUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: gateToken, tool: name, args }) });
    const verdict = JSON.parse((await response.text()).trim() || '{}');
    return { allow: Boolean(verdict.allow), reason: verdict.reason };
  } catch (error) {
    return { allow: false, reason: `Não foi possível pedir a aprovação do usuário (${error.message}).` };
  }
}
if (!root || !fs.existsSync(root)) {
  process.stderr.write('Pasta de trabalho inválida.\n');
  process.exit(1);
}
const ctx = { root: fs.realpathSync(root), scratch: scratchArg && fs.existsSync(scratchArg) ? fs.realpathSync(scratchArg) : undefined, refRoot: refArg && fs.existsSync(refArg) ? fs.realpathSync(refArg) : undefined, network: network === '1', allowCommands: commands === '1', actions: { load_skill: args => remote('load_skill', args), delegate: args => remote('delegate', args) } };

const send = message => process.stdout.write(`${JSON.stringify(message)}\n`);
const reply = (id, result) => send({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => send({ jsonrpc: '2.0', id, error: { code, message } });

async function handle(message) {
  const { id, method, params = {} } = message;
  if (method === 'initialize') {
    return reply(id, {
      protocolVersion: params.protocolVersion || '2025-06-18',
      capabilities: { tools: { listChanged: false } },
      serverInfo: { name: 'cazia-workspace', version: '1.0.0' },
      instructions: 'Ferramentas para trabalhar na pasta de trabalho desta conversa da Cazia.'
    });
  }
  if (method === 'ping') return reply(id, {});
  if (method === 'tools/list') {
    if (codeOnly) return reply(id, { tools: CODE_TOOL_DEFINITIONS.map(t => ({ name: t.name, description: t.description, inputSchema: t.parameters })) });
    return reply(id, { tools: [...TOOL_DEFINITIONS, ...(gateUrl ? EXTRA_TOOL_DEFINITIONS : [])].filter(t => autonomy !== 'plan' || READ_ONLY_TOOLS.has(t.name)).filter(t => commands === '1' || t.name !== 'run_command').map(t => ({ name: t.name, description: t.description, inputSchema: t.parameters })) });
  }
  if (method === 'tools/call') {
    try {
      if (codeOnly && !CODE_TOOL_NAMES.has(params.name)) return reply(id, { content: [{ type: 'text', text: 'ERRO: só run_python e run_javascript estão disponíveis.' }], isError: true });
      if (!codeOnly && CODE_TOOL_NAMES.has(params.name)) return reply(id, { content: [{ type: 'text', text: 'ERRO: ferramenta não disponível.' }], isError: true });
      const verdict = await askGate(params.name, params.arguments || {});
      if (!verdict.allow) return reply(id, { content: [{ type: 'text', text: `ERRO: ${verdict.reason || 'Ação não permitida.'}` }], isError: true });
      const result = await runTool(params.name, params.arguments || {}, ctx);
      return reply(id, { content: [{ type: 'text', text: String(result.output) }], isError: false, structuredContent: { summary: result.summary, changed: result.changed || [], ...(result.todos ? { todos: result.todos } : {}) } });
    } catch (error) {
      return reply(id, { content: [{ type: 'text', text: `ERRO: ${error.message}` }], isError: true });
    }
  }
  if (id === undefined) return undefined; // notificações (ex.: notifications/initialized)
  return fail(id, -32601, `Método não suportado: ${method}`);
}

const rl = readline.createInterface({ input: process.stdin });
rl.on('line', line => {
  if (!line.trim()) return;
  let message;
  try { message = JSON.parse(line); } catch { return; }
  handle(message).catch(error => message.id !== undefined && fail(message.id, -32603, error.message));
});
