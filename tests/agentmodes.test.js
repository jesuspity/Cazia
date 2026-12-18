import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempEnv } from './helpers.js';

const dir = tempEnv('agentmodes');
process.env.CASA_WORKSPACES_DIR = path.join(dir, 'workspaces');
process.env.CASA_CHECKPOINTS_DIR = path.join(dir, 'checkpoints');
const { createGate, resolveApproval, openChannel, askChannel, normalizeAutonomy } = await import('../server/lib/approvals.js');
const { createCheckpoint, restoreCheckpoint, listCheckpoints, removeCheckpoints } = await import('../server/lib/checkpoints.js');
const { openAITools } = await import('../server/lib/agentTools.js');
const { runAgent } = await import('../server/lib/agent.js');

test('autonomia desconhecida vira "ask"', () => {
  assert.equal(normalizeAutonomy('x'), 'ask');
  assert.equal(normalizeAutonomy('plan'), 'plan');
});

test('modo Plano: só ferramentas de leitura', async () => {
  const names = openAITools({ files: true, web: true, readOnly: true }).map(t => t.function.name);
  assert.ok(names.includes('read_file') && names.includes('web_search'));
  assert.ok(!names.includes('write_file') && !names.includes('run_command'));
  const gate = createGate({ autonomy: 'plan', chatId: 'c1' });
  assert.equal((await gate('read_file', {})).allow, true);
  assert.equal((await gate('write_file', {})).allow, false);
});

test('nível Perguntar: escrita passa direto, comando espera o usuário', async () => {
  const events = [];
  const gate = createGate({ autonomy: 'ask', chatId: 'c2', username: 'ana', emit: e => events.push(e) });
  assert.equal((await gate('write_file', { path: 'a.txt', content: 'x' })).allow, true);
  const waiting = gate('run_command', { command: 'ls' });
  await new Promise(r => setImmediate(r));
  const asked = events.find(e => e.type === 'approval' && e.approval.status === 'pending');
  assert.ok(asked);
  assert.equal(resolveApproval({ chatId: 'outra', id: asked.approval.id, decision: 'allow', username: 'ana' }), false, 'outra conversa não aprova');
  assert.equal(resolveApproval({ chatId: 'c2', id: asked.approval.id, decision: 'allow', username: 'bia' }), false, 'outro usuário não aprova');
  assert.equal(resolveApproval({ chatId: 'c2', id: asked.approval.id, decision: 'always', username: 'ana' }), true);
  assert.equal((await waiting).allow, true);
  // "Permitir sempre" vale para o resto da resposta.
  assert.equal((await gate('run_command', { command: 'pwd' })).allow, true);
  assert.equal(events.filter(e => e.approval?.status === 'pending').length, 1);
});

test('negar e interromper bloqueiam a ação', async () => {
  const events = [];
  const controller = new AbortController();
  const gate = createGate({ autonomy: 'ask', chatId: 'c3', emit: e => events.push(e), signal: controller.signal });
  const denied = gate('delete_path', { path: 'x' });
  await new Promise(r => setImmediate(r));
  resolveApproval({ chatId: 'c3', id: events[0].approval.id, decision: 'deny' });
  const verdict = await denied;
  assert.equal(verdict.allow, false);
  assert.match(verdict.reason, /NEGOU/);
  const aborted = gate('download_url', { url: 'https://x', path: 'y' });
  controller.abort();
  assert.equal((await aborted).allow, false);
});

test('canal do servidor MCP usa o mesmo portão e fecha', async () => {
  const gate = createGate({ autonomy: 'auto', chatId: 'c4' });
  const channel = openChannel(gate);
  assert.equal((await askChannel(channel.token, 'run_command', {})).allow, true);
  channel.close();
  assert.equal((await askChannel(channel.token, 'run_command', {})).allow, false);
  assert.equal((await askChannel('token-errado', 'read_file', {})).allow, false);
});

test('runAgent marca ação negada e devolve o motivo ao modelo', async () => {
  // Provedor falso compatível com OpenAI: 1ª rodada pede um comando; 2ª responde texto.
  let round = 0;
  let toolMessage = '';
  const server = (await import('node:http')).createServer((req, res) => {
    let body = '';
    req.on('data', c => { body += c; });
    req.on('end', () => {
      const parsed = JSON.parse(body);
      toolMessage = parsed.messages.find(m => m.role === 'tool')?.content || toolMessage;
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const chunk = round++ === 0
        ? { choices: [{ delta: { tool_calls: [{ index: 0, id: 't1', type: 'function', function: { name: 'run_command', arguments: '{"command":"ls"}' } }] }, finish_reason: 'tool_calls' }] }
        : { choices: [{ delta: { content: 'ok' }, finish_reason: 'stop' }] };
      res.end(`data: ${JSON.stringify(chunk)}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  const provider = { id: 'fake', type: 'openai', name: 'Fake', baseURL: `http://127.0.0.1:${server.address().port}/v1`, apiKey: 'x' };
  const root = path.join(dir, 'ws-agent');
  fs.mkdirSync(root, { recursive: true });
  const gate = createGate({ autonomy: 'plan', chatId: 'c5' });
  const events = [];
  const result = await runAgent({ provider, model: 'm', messages: [{ role: 'user', content: 'oi' }], ctx: { root, gate, allowCommands: true }, onEvent: e => events.push(e) });
  server.close();
  assert.equal(result.steps[0].status, 'denied');
  assert.match(toolMessage, /Modo Plano/);
});

test('checkpoint guarda e restaura a pasta, sem mexer em node_modules', () => {
  const root = path.join(dir, 'ws');
  fs.mkdirSync(path.join(root, 'src'), { recursive: true });
  fs.mkdirSync(path.join(root, 'node_modules', 'pkg'), { recursive: true });
  fs.writeFileSync(path.join(root, 'src', 'a.txt'), 'original');
  fs.writeFileSync(path.join(root, 'apagar.txt'), 'vai sumir e voltar');
  fs.writeFileSync(path.join(root, 'node_modules', 'pkg', 'index.js'), 'x');
  const id = createCheckpoint('chat1', root);
  assert.ok(id);
  // O "agente" mexe na pasta.
  fs.writeFileSync(path.join(root, 'src', 'a.txt'), 'alterado');
  fs.rmSync(path.join(root, 'apagar.txt'));
  fs.mkdirSync(path.join(root, 'novo', 'sub'), { recursive: true });
  fs.writeFileSync(path.join(root, 'novo', 'sub', 'b.txt'), 'novo');
  const result = restoreCheckpoint('chat1', root, id);
  assert.equal(fs.readFileSync(path.join(root, 'src', 'a.txt'), 'utf8'), 'original');
  assert.equal(fs.readFileSync(path.join(root, 'apagar.txt'), 'utf8'), 'vai sumir e voltar');
  assert.equal(fs.existsSync(path.join(root, 'novo')), false);
  assert.equal(fs.existsSync(path.join(root, 'node_modules', 'pkg', 'index.js')), true);
  // O estado de antes de desfazer fica guardado (dá para refazer).
  assert.ok(result.backup);
  restoreCheckpoint('chat1', root, result.backup);
  assert.equal(fs.readFileSync(path.join(root, 'src', 'a.txt'), 'utf8'), 'alterado');
  assert.equal(listCheckpoints('chat1').length >= 2, true);
  assert.throws(() => restoreCheckpoint('chat1', root, '../x'), /inválido/);
  assert.throws(() => restoreCheckpoint('../etc', root, id), /inválida/);
  removeCheckpoints('chat1');
  assert.equal(listCheckpoints('chat1').length, 0);
});

// ---------- Fase 2 ----------
const ctxLib = await import('../server/lib/agentContext.js');
const { cleanTodos, runTool } = await import('../server/lib/agentTools.js');
const os = await import('node:os');

test('update_todos normaliza a lista e devolve as tarefas', async () => {
  assert.deepEqual(cleanTodos([{ content: ' A ', status: 'completed' }, { content: '', status: 'pending' }, { title: 'B', status: 'xx' }]),
    [{ content: 'A', status: 'completed' }, { content: 'B', status: 'pending' }]);
  const res = await runTool('update_todos', { todos: [{ content: 'Ler', status: 'completed' }, { content: 'Escrever', status: 'in_progress' }] }, { root: dir });
  assert.equal(res.todos.length, 2);
  assert.match(res.output, /1\/2/);
  await assert.rejects(runTool('update_todos', { todos: [] }, { root: dir }), /pelo menos/);
});

test('AGENTS.md do usuário e da pasta entram no prompt, com subpastas', () => {
  const root = path.join(dir, 'ws-agents');
  fs.mkdirSync(path.join(root, 'api'), { recursive: true });
  fs.writeFileSync(path.join(root, 'AGENTS.md'), 'Use pytest.');
  fs.writeFileSync(path.join(root, 'api', 'AGENTS.md'), 'Só FastAPI.');
  ctxLib.setUserAgentsMd('ana', 'Comentários em português.');
  const prompt = ctxLib.agentsPrompt({ owner: 'ana', root });
  assert.match(prompt, /Comentários em português/);
  assert.match(prompt, /Use pytest/);
  assert.match(prompt, /api\/AGENTS\.md/);
  assert.equal(ctxLib.getUserAgentsMd('bia'), '');
});

test('pasta do usuário: só subpastas seguras da pasta pessoal', async () => {
  const home = fs.realpathSync(os.default.homedir());
  assert.throws(() => ctxLib.validateFolder(home), /pasta pessoal/);
  assert.throws(() => ctxLib.validateFolder('/etc'), /pasta pessoal/);
  assert.throws(() => ctxLib.validateFolder('relativa'), /caminho completo/);
  assert.throws(() => ctxLib.validateFolder(path.join(home, '.ssh')), /ocultas|não encontrada/);
  assert.throws(() => ctxLib.validateFolder(path.join(home, 'Library', 'Preferences')), /Biblioteca|não encontrada/);
  // A pasta da Cazia (e as que a contêm) nunca podem ser usadas.
  const cazia = fs.realpathSync(path.resolve((await import('node:url')).fileURLToPath(new URL('..', import.meta.url))));
  if (cazia.startsWith(home)) {
    // Numa cópia dentro de uma pasta oculta (~/.casagpt/workspaces, onde a Cazia testa as versões que ela mesma faz),
    // a recusa vem antes, pelo motivo "pastas ocultas"; em qualquer caso a pasta é recusada.
    assert.throws(() => ctxLib.validateFolder(cazia), /Cazia|ocultas/);
    // Se a Cazia fica direto na pasta pessoal (como em ~/Cazia), a pasta de cima é a própria pasta pessoal.
    assert.throws(() => ctxLib.validateFolder(path.dirname(cazia)), path.dirname(cazia) === home ? /pasta pessoal/ : /Cazia|ocultas/);
  }
  // Uma conversa sem pasta (ou com pasta inválida) usa a pasta interna.
  const internal = ctxLib.agentRoot({ id: 'cX', folder: '/etc' });
  assert.equal(internal.linked, false);
});

test('checkpoint não é aplicado em outra pasta', () => {
  const a = path.join(dir, 'pa');
  const b = path.join(dir, 'pb');
  fs.mkdirSync(a, { recursive: true });
  fs.mkdirSync(b, { recursive: true });
  fs.writeFileSync(path.join(b, 'importante.txt'), 'não apagar');
  const id = createCheckpoint('chat2', a);
  assert.throws(() => restoreCheckpoint('chat2', b, id), /outra pasta/);
  assert.equal(fs.existsSync(path.join(b, 'importante.txt')), true);
});

// ---------- Fase 3 ----------
const http = await import('node:http');
const { makeActions, catalogPrompt, skillCatalog } = await import('../server/lib/subagent.js');
const { createSkill } = await import('../server/lib/skills.js');
const { maybeSummarize } = await import('../server/lib/agent.js');

/** Provedor falso: responde conforme a função script(body, n). */
async function fakeProvider(script) {
  const bodies = [];
  const server = http.createServer((req, res) => {
    let raw = '';
    req.on('data', c => { raw += c; });
    req.on('end', () => {
      const body = JSON.parse(raw);
      bodies.push(body);
      const delta = script(body, bodies.length);
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.end(`data: ${JSON.stringify({ choices: [{ delta, finish_reason: delta.tool_calls ? 'tool_calls' : 'stop' }] })}\n\ndata: [DONE]\n\n`);
    });
  });
  await new Promise(r => server.listen(0, '127.0.0.1', r));
  return { provider: { id: 'fake', type: 'openai', name: 'Fake', baseURL: `http://127.0.0.1:${server.address().port}/v1`, apiKey: 'x' }, bodies, close: () => server.close() };
}
const call = (id, name, args) => ({ index: Number(id.slice(1)), id, type: 'function', function: { name, arguments: JSON.stringify(args) } });

test('DeepSeek: reasoning_content volta na rodada seguinte com ferramentas', async () => {
  const fake = await fakeProvider((body, n) => n === 1
    ? { reasoning_content: 'pensei', tool_calls: [call('t0', 'list_files', {})] }
    : { content: 'pronto' });
  const root = path.join(dir, 'ws-ds');
  fs.mkdirSync(root, { recursive: true });
  await runAgent({ provider: fake.provider, model: 'deepseek', messages: [{ role: 'user', content: 'oi' }], ctx: { root }, onEvent: () => {} });
  fake.close();
  const assistantMsg = fake.bodies[1].messages.find(m => m.role === 'assistant');
  assert.equal(assistantMsg.reasoning_content, 'pensei');
});

test('skills sob demanda: catálogo no prompt e load_skill traz o corpo', async () => {
  createSkill('ana', { name: 'relatorio-tecnico', description: 'Relatórios no padrão da empresa', body: 'Use seções: Objetivo, Método, Resultado.' });
  assert.match(catalogPrompt(skillCatalog('ana')), /relatorio-tecnico: Relatórios/);
  assert.equal(catalogPrompt(skillCatalog('ninguem')), '');
  const actions = makeActions({ owner: 'ana', provider: {}, model: 'm', root: dir });
  const res = await actions.load_skill({ name: 'relatorio-tecnico' });
  assert.match(res.output, /Objetivo, Método, Resultado/);
  await assert.rejects(actions.load_skill({ name: 'nao-existe' }), /não encontrada/);
  assert.equal(makeActions({ owner: 'ninguem', provider: {}, model: 'm', root: dir }).load_skill, undefined);
});

test('subagentes: só leitura, rodam em paralelo e devolvem resumo', async () => {
  const root = path.join(dir, 'ws-sub');
  fs.mkdirSync(root, { recursive: true });
  fs.writeFileSync(path.join(root, 'a.txt'), 'conteúdo A');
  let active = 0;
  let maxActive = 0;
  const fake = await fakeProvider(body => {
    const system = body.messages[0].content;
    const isSub = /SUBAGENTE/.test(system);
    if (isSub) {
      const names = body.tools.map(t => t.function.name);
      assert.ok(!names.includes('write_file') && !names.includes('delegate'), 'subagente só lê e não delega');
      return { content: `achei: ${body.messages[1].content}` };
    }
    if (!body.messages.some(m => m.role === 'tool')) return { tool_calls: [call('t0', 'delegate', { task: 'ver a.txt' }), call('t1', 'delegate', { task: 'ver b' })] };
    return { content: 'fim' };
  });
  const base = makeActions({ owner: 'ana', provider: fake.provider, model: 'm', root, network: false });
  // Mede o paralelismo envolvendo a ação.
  const actions = { ...base, delegate: async (args, ctx) => { active += 1; maxActive = Math.max(maxActive, active); try { return await base.delegate(args, ctx); } finally { active -= 1; } } };
  const result = await runAgent({ provider: fake.provider, model: 'm', messages: [{ role: 'system', content: 'principal' }, { role: 'user', content: 'oi' }], ctx: { root, actions }, onEvent: () => {}, toolset: { files: true, extras: ['delegate'] } });
  fake.close();
  assert.equal(maxActive, 2);
  assert.equal(result.steps.filter(s => s.name === 'delegate' && s.status === 'done').length, 2);
  const toolMsgs = fake.bodies.at(-1).messages.filter(m => m.role === 'tool');
  assert.match(toolMsgs[0].content, /RESUMO DO SUBAGENTE.*\n.*ver a\.txt/);
});

test('compactação: etapas antigas viram resumo sem separar chamada e resultado', async () => {
  const fake = await fakeProvider(() => ({ content: 'Resumo: criou x.py.' }));
  const base = [{ role: 'system', content: 's' }, { role: 'user', content: 'tarefa' }];
  const loop = [];
  for (let i = 0; i < 12; i += 1) {
    loop.push({ role: 'assistant', content: null, tool_calls: [{ id: `c${i}`, type: 'function', function: { name: 'read_file', arguments: '{}' } }] });
    loop.push({ role: 'tool', tool_call_id: `c${i}`, content: 'x'.repeat(5000) });
  }
  const events = [];
  const out = await maybeSummarize({ conversation: [...base, ...loop], base: 2, provider: fake.provider, model: 'm', onEvent: e => events.push(e), contextTokens: 8000 });
  fake.close();
  assert.ok(out.length < base.length + loop.length);
  assert.match(out[2].content, /Resumo automático[\s\S]*criou x\.py/);
  assert.equal(out[3].role, 'assistant');
  assert.ok(events.some(e => e.type === 'compacted'));
  // Abaixo do limite, nada muda.
  const small = [...base, ...loop.slice(0, 4)];
  assert.equal(await maybeSummarize({ conversation: small, base: 2, provider: fake.provider, model: 'm', onEvent: () => {}, contextTokens: 128000 }), small);
});

// ---------- Fase 4 ----------
test('modo Trabalho: sem run_command na lista de ferramentas', () => {
  const names = openAITools({ files: true, commands: false }).map(t => t.function.name);
  assert.ok(!names.includes('run_command'));
  assert.ok(names.includes('create_document') && names.includes('move_path'));
  assert.ok(openAITools({ files: true }).some(t => t.function.name === 'run_command'));
});
