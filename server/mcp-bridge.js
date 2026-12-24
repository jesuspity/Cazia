#!/usr/bin/env node
// Ponte MCP: o Codex fala com este programa por stdio e ele fala com o serviço. Serve para os serviços em que
// a chave vai no endereço (não pode aparecer na lista de processos). O destino vem numa variável de ambiente.
// Uso: node server/mcp-bridge.js <NOME_DA_VARIAVEL>
import readline from 'node:readline';
import { openSession } from './lib/mcpClient.js';

const target = JSON.parse(process.env[process.argv[2]] || 'null');
if (!target) { process.stderr.write('Destino não informado.\n'); process.exit(1); }
delete process.env[process.argv[2]];
const send = message => process.stdout.write(`${JSON.stringify(message)}\n`);
let opening = null;
const session = () => (opening ||= openSession(target));

async function handle({ id, method, params = {} }) {
  if (id === undefined) return;
  try {
    if (method === 'initialize') return send({ jsonrpc: '2.0', id, result: { protocolVersion: params.protocolVersion || '2025-06-18', capabilities: { tools: { listChanged: false } }, serverInfo: { name: 'cazia-ponte', version: '1.0.0' } } });
    if (method === 'ping') return send({ jsonrpc: '2.0', id, result: {} });
    if (method === 'tools/list') return send({ jsonrpc: '2.0', id, result: { tools: (await session()).tools } });
    if (method === 'tools/call') return send({ jsonrpc: '2.0', id, result: await (await session()).call(params.name, params.arguments || {}) });
    send({ jsonrpc: '2.0', id, error: { code: -32601, message: 'Method not found' } });
  } catch (error) { send({ jsonrpc: '2.0', id, error: { code: -32000, message: error.message } }); }
}
const input = readline.createInterface({ input: process.stdin });
input.on('line', line => { let message; try { message = JSON.parse(line); } catch { return; } handle(message); });
input.on('close', async () => { try { (await opening)?.close(); } catch { /* já fechado */ } setTimeout(() => process.exit(0), 1200); });
