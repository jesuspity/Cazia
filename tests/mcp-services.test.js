import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import { fileURLToPath } from 'node:url';
import { tempEnv } from './helpers.js';
import { startFakeService } from './fixtures/fake-mcp-http.js';

const dir = tempEnv('mcp-services');
const c = await import('../server/lib/connectors.js');
const { CATALOG, CATEGORIES, catalogForUi } = await import('../server/lib/mcpCatalog.js');
const { openConnectorTools, mentionedConnectors, isReadOnlyTool, cleanSchema } = await import('../server/lib/connectorTools.js');
const { discover } = await import('../server/lib/mcpOAuth.js');
const { serverEnv, openSession } = await import('../server/lib/mcpClient.js');
const { createGate, resolveApproval } = await import('../server/lib/approvals.js');
const echo = fileURLToPath(new URL('./fixtures/echo-mcp.js', import.meta.url));
const stored = () => JSON.parse(fs.readFileSync(path.join(process.env.CASA_DATA_DIR, 'connectors.json'), 'utf8')).connectors;
const BACK = 'http://127.0.0.1:3210/api/oauth/mcp/callback';
const services = [];
const fake = async options => { const s = await startFakeService(options); services.push(s); return s; };

test('catálogo: todos os serviços do nanobot, sem repetição, com categoria, descrição e jeito de ligar válidos', () => {
  assert.equal(CATALOG.length, 136);
  assert.equal(new Set(CATALOG.map(s => s.id)).size, CATALOG.length);
  assert.equal(new Set(CATALOG.map(s => s.name.toLowerCase())).size, CATALOG.length);
  const categories = new Set(CATEGORIES.map(x => x.id));
  for (const s of CATALOG) {
    assert.ok(categories.has(s.category), `${s.id}: categoria`);
    assert.ok(s.description.length > 10 && !/[@"]/.test(s.name), s.id);
    assert.match(s.docs, /^https:\/\//, s.id);
    if (s.type === 'stdio') assert.ok(['npx', 'uvx', 'docker'].includes(s.command), s.id);
    else if (s.url) assert.match(s.url, /^(https:\/\/|http:\/\/127\.0\.0\.1:)/, s.id);
    else assert.ok(s.fields.some(f => f.target === 'url'), `${s.id}: precisa pedir o endereço`);
    for (const f of s.fields || []) assert.match(f.target, /^(url$|(env|header|param):[\w-]+$|redis:url$)/, s.id);
  }
  assert.ok(!JSON.stringify(catalogForUi()).includes('"args"'));
});

test('catálogo: chave vira cabeçalho, variável ou parâmetro e nunca volta ao navegador', () => {
  const make = (service, values) => { const made = c.createConnector({ service, values }); assert.ok(!JSON.stringify(made).includes('SEGREDO')); return c.toTarget(stored().find(x => x.id === made.id)); };
  assert.equal(make('render', { render_api_key: 'SEGREDO1' }).headers.Authorization, 'Bearer SEGREDO1');
  assert.equal(make('render', { render_api_key: 'Bearer SEGREDO1' }).headers.Authorization, 'Bearer SEGREDO1');
  assert.equal(make('semrush', { semrush_api_key: 'SEGREDO2' }).headers.Authorization, 'Apikey SEGREDO2');
  assert.match(make('browserbase', { browserbase_api_key: 'SEGREDO3' }).url, /browserbaseApiKey=SEGREDO3/);
  const redis = make('redis', { redis_url: 'rediss://ana:SEGREDO4@banco.exemplo:7000/2' });
  assert.deepEqual([redis.env.REDIS_HOST, redis.env.REDIS_PORT, redis.env.REDIS_PWD, redis.env.REDIS_DB, redis.env.REDIS_SSL], ['banco.exemplo', '7000', 'SEGREDO4', '2', 'True']);
  assert.ok(!redis.args.join(' ').includes('SEGREDO'));
  const snow = make('snowflake', { snowflake_mcp_url: 'https://x.snowflakecomputing.com/mcp', snowflake_token: 'SEGREDO5' });
  assert.equal(snow.headers['X-Snowflake-Authorization-Token-Type'], 'PROGRAMMATIC_ACCESS_TOKEN');
  assert.throws(() => c.createConnector({ service: 'snowflake', values: { snowflake_mcp_url: 'http://inseguro.exemplo/mcp' } }), /https/);
  assert.throws(() => c.createConnector({ service: 'nao-existe' }), /catálogo/);
  // Comando e endereço de um serviço do catálogo não podem ser trocados pelo formulário.
  const made = c.createConnector({ service: 'playwright', command: '/bin/sh', args: ['-c', 'x'], url: 'https://outro.exemplo' });
  assert.equal(c.toTarget(stored().find(x => x.id === made.id)).command, 'npx');
  assert.equal(c.listConnectors().find(x => x.service === 'notion'), undefined);
  assert.equal(c.createConnector({ service: 'brave-search', enabled: true }).missing, 'fields');
  for (const item of c.listConnectors()) c.deleteConnector(item.id);
});

test('Codex: chaves em cabeçalho ou no endereço não aparecem na linha de comando; a ponte repassa as chamadas', async () => {
  const s = await fake({ oauth: false, key: 'chave-secreta', sse: true });
  const list = [
    { id: 'k1', name: 'Semrush', type: 'http', service: 'semrush', values: { semrush_api_key: 'tok-secreto' } },
    { id: 'k2', name: 'Endereço', type: 'http', target: { type: 'http', url: `${s.url}?chave=chave-secreta`, headers: {}, secretUrl: true } },
    { id: 'k3', name: 'Busca', type: 'http', service: 'parallel-search' }
  ];
  const { args, env } = c.codexConnectorArgs(list);
  const joined = args.join(' ');
  assert.ok(!joined.includes('secret'), joined);
  assert.match(joined, /mcp_servers\.k1\.env_http_headers=\{"Authorization"="CASA_CONN_K1_AUTHORIZATION"\}/);
  assert.equal(env.CASA_CONN_K1_AUTHORIZATION, 'Apikey tok-secreto');
  assert.match(joined, /mcp_servers\.k3\.enabled_tools=\["web_search","web_fetch"\]/);
  assert.match(joined, /mcp_servers\.k2\.args=\[".*mcp-bridge\.js","CASA_CONN_K2_TARGET"\]/);
  const bridge = spawn(process.execPath, [fileURLToPath(new URL('../server/mcp-bridge.js', import.meta.url)), 'CASA_CONN_K2_TARGET'], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
  const lines = readline.createInterface({ input: bridge.stdout })[Symbol.asyncIterator]();
  const ask = async m => { bridge.stdin.write(`${JSON.stringify({ jsonrpc: '2.0', ...m })}\n`); return JSON.parse((await lines.next()).value).result; };
  await ask({ id: 1, method: 'initialize', params: {} });
  assert.deepEqual((await ask({ id: 2, method: 'tools/list' })).tools.map(t => t.name), ['search-pages', 'create-page']);
  assert.match((await ask({ id: 3, method: 'tools/call', params: { name: 'search-pages', arguments: { query: 'oi' } } })).content[0].text, /feito search-pages/);
  bridge.stdin.end();
  assert.equal(await new Promise(r => bridge.on('exit', r)), 0);
});

test('entrada pelo navegador: registra, usa PKCE, vale uma vez, guarda o token só no servidor e renova sozinho', async () => {
  const s = await fake({ sse: true });
  const made = c.createConnector({ name: 'Falso', type: 'http', url: s.url, auth: 'oauth', enabled: true });
  assert.equal(made.missing, 'login');
  assert.equal(c.enabledConnectors().length, 0);
  await assert.rejects(c.testConnector(made.id), /Entre no serviço/);
  const { url } = await c.startLogin(made.id, BACK);
  assert.deepEqual(s.state.registered[0].redirect_uris, [BACK]);
  const back = s.approve(url);
  assert.equal(back.params.get('code_challenge_method'), 'S256');
  assert.equal(back.params.get('resource'), s.url);
  assert.equal(back.params.get('scope'), 'ler escrever offline_access');
  await assert.rejects(c.finishLogin({ state: 'inventado', code: back.code }), /venceu ou já foi usado/);
  assert.deepEqual(await c.finishLogin({ state: back.state, code: back.code }), { name: 'Falso' });
  await assert.rejects(c.finishLogin({ state: back.state, code: back.code }), /já foi usado/);
  const [item] = c.listConnectors();
  assert.ok(item.connectedAt > 0 && item.missing === '');
  const token = stored()[0].login.accessToken;
  assert.ok(token && !JSON.stringify(item).includes(token) && !JSON.stringify(item).includes(stored()[0].login.refreshToken));
  assert.deepEqual((await c.testConnector(made.id)).tools, ['search-pages', 'create-page']);
  // O token venceu no serviço: várias chamadas ao mesmo tempo renovam uma vez só.
  s.expireAll();
  const results = await Promise.all([1, 2, 3].map(n => c.callConnector(made.id, 'search-pages', { query: String(n) })));
  assert.equal(results.length, 3);
  assert.equal(s.state.refreshes, 1);
  assert.notEqual(stored()[0].login.accessToken, token);
  // A sessão sumiu do outro lado: abre outra sem erro.
  s.state.sessions.clear();
  assert.match(JSON.stringify(await c.callConnector(made.id, 'search-pages', { query: 'de novo' })), /de novo/);
  // Acesso retirado: pede para entrar de novo.
  s.expireAll(); s.state.refresh.clear();
  await assert.rejects(c.callConnector(made.id, 'search-pages', {}), /Entre de novo/);
  assert.equal(c.listConnectors()[0].missing, 'login');
  c.deleteConnector(made.id);
});

test('entrada: recusa resposta de outro emissor, recurso de outro servidor e serviço sem registro', async () => {
  const s = await fake({ issParam: true });
  const made = c.createConnector({ name: 'Emissor', type: 'http', url: s.url, auth: 'oauth' });
  for (const iss of [undefined, 'https://malvado.exemplo']) {
    const back = s.approve((await c.startLogin(made.id, BACK)).url);
    await assert.rejects(c.finishLogin({ state: back.state, code: back.code, iss }), /não veio do serviço esperado/);
  }
  const ok = s.approve((await c.startLogin(made.id, BACK)).url);
  await c.finishLogin({ state: ok.state, code: ok.code, iss: s.base });
  assert.equal(c.logoutConnector(made.id).connectedAt, 0);
  const denied = s.approve((await c.startLogin(made.id, BACK)).url);
  await assert.rejects(c.finishLogin({ state: denied.state, error: 'access_denied' }), /não autorizou/);
  c.deleteConnector(made.id);
  const wrong = await fake({ resourceOrigin: 'https://outro.exemplo' });
  await assert.rejects(discover(wrong.url), /outro servidor/);
  const manual = await fake({ registration: false });
  const m = c.createConnector({ name: 'Manual', type: 'http', url: manual.url, auth: 'oauth' });
  await assert.rejects(c.startLogin(m.id, BACK), e => e.needsClient === true && /Client ID/.test(e.message));
  const saved = c.updateConnector(m.id, { clientId: 'meu-app', clientSecret: 'segredo-do-app' });
  assert.ok(saved.hasClientSecret && !JSON.stringify(saved).includes('segredo-do-app'));
  assert.equal(new URL((await c.startLogin(m.id, BACK)).url).searchParams.get('client_id'), 'meu-app');
  c.deleteConnector(m.id);
  await assert.rejects(discover('https://127.0.0.1.nip.io.invalid/mcp'), /Não consegui falar|ENOTFOUND|locais|getaddrinfo/);
});

test('servidor por comando: não recebe as chaves da Cazia', () => {
  process.env.CASA_TESTE = 'x'; process.env.OPENAI_API_KEY = 'y';
  const env = serverEnv({ NOTION_TOKEN: 'do-conector' });
  assert.equal(env.CASA_TESTE, undefined); assert.equal(env.OPENAI_API_KEY, undefined);
  assert.equal(env.NOTION_TOKEN, 'do-conector');
  assert.ok(env.PATH.includes(path.dirname(process.execPath)));
  delete process.env.CASA_TESTE; delete process.env.OPENAI_API_KEY;
});

test('ferramentas para os outros modelos: nomes válidos, chamada, erro do serviço e serviço fora do ar', async () => {
  const s = await fake({ oauth: false, tools: [{ name: 'search-pages', inputSchema: { type: 'object', properties: {} } }, { name: 'quebra', inputSchema: null }, { name: 'nome com espaço e ç muito, muito comprido mesmo para caber no limite dos provedores', inputSchema: {} }] });
  c.createConnector({ name: 'Notion', type: 'http', url: s.url, enabled: true });
  c.createConnector({ name: 'Fora do ar', type: 'stdio', command: '/nao/existe', enabled: true });
  c.createConnector({ name: 'Eco', type: 'stdio', command: process.execPath, args: [echo], enabled: true });
  const t = await openConnectorTools(c.enabledConnectors());
  assert.deepEqual(t.connected.map(x => x.name), ['Notion', 'Eco']);
  assert.equal(t.problems[0].name, 'Fora do ar');
  const names = t.tools.map(x => x.function.name);
  assert.ok(names.every(n => /^[a-zA-Z0-9_-]{1,64}$/.test(n)), names.join());
  assert.equal(names[0], 'notion__search-pages');
  assert.ok(t.tools.every(x => x.function.parameters.type === 'object' && x.function.parameters.properties));
  assert.deepEqual(t.describe(names[0], { a: 1 }), { name: 'Notion', action: 'search-pages', readOnly: true, args: { a: 1 } });
  assert.equal(t.describe('web_search', {}), null);
  const r = await t.run(names[0], { q: 1 });
  assert.match(r.output, /feito search-pages/); assert.equal(r.summary, 'Notion: search-pages');
  await assert.rejects(t.run(names[1], {}), /não deu certo/);
  assert.match((await t.run('eco__eco', { texto: 'olá' })).output, /ECO-OK: olá/);
  assert.match(t.prompt, /Notion, Eco/);
  const plan = await openConnectorTools(c.enabledConnectors().slice(0, 1), { readOnly: true });
  assert.deepEqual(plan.tools.map(x => x.function.name), ['notion__search-pages']);
  for (const item of c.listConnectors()) c.deleteConnector(item.id);
});

test('muitas ferramentas: o modelo procura e depois chama, e a aprovação vê a ferramenta de verdade', async () => {
  const s = await fake({ oauth: false, tools: Array.from({ length: 60 }, (_, i) => ({ name: i === 41 ? 'delete_invoice' : `get_item_${i}`, description: i === 41 ? 'Apaga uma fatura' : `Item ${i}`, inputSchema: { type: 'object', properties: { id: { type: 'string' } } } })) });
  c.createConnector({ name: 'Grande', type: 'http', url: s.url, enabled: true });
  const t = await openConnectorTools(c.enabledConnectors());
  assert.deepEqual(t.tools.map(x => x.function.name), ['find_service_tools', 'call_service_tool']);
  assert.match(t.prompt, /grande__delete_invoice: Apaga uma fatura/);
  assert.match((await t.run('find_service_tools', { query: 'apagar fatura delete_invoice' })).output, /### grande__delete_invoice/);
  const call = { tool: 'grande__delete_invoice', arguments: '{"id":"7"}' };
  assert.deepEqual(t.describe('call_service_tool', call), { name: 'Grande', action: 'delete_invoice', readOnly: false, args: { id: '7' } });
  await t.run('call_service_tool', call);
  assert.deepEqual(s.state.calls.at(-1), { name: 'delete_invoice', arguments: { id: '7' } });
  await assert.rejects(t.run('call_service_tool', { tool: 'inventada' }), /desconhecida/);
  for (const item of c.listConnectors()) c.deleteConnector(item.id);
});

test('leitura ou escrita: vale o aviso do serviço; sem aviso, decide pelo nome e na dúvida pergunta', () => {
  const r = (name, annotations) => isReadOnlyTool({ name, annotations }, 'Notion');
  assert.ok(r('notion-search') && r('getIssue') && r('list_pages') && r('qualquer', { readOnlyHint: true }));
  assert.ok(!r('create_page') && !r('run_query') && !r('get_and_delete') && !r('API-post-page') && !r('mistério') && !r('get_x', { readOnlyHint: false }));
});

test('aprovação de serviços: leitura passa, escrita pergunta, plano e tarefa agendada só leem', async () => {
  const events = [];
  const write = { name: 'Notion', action: 'create-page', readOnly: false }; const read = { name: 'Notion', action: 'search', readOnly: true };
  const gate = createGate({ autonomy: 'ask', chatId: 'c1', username: 'ana', emit: e => { events.push(e); if (e.approval.status === 'pending') setImmediate(() => resolveApproval({ chatId: 'c1', id: e.approval.id, decision: 'always', username: 'ana' })); } });
  assert.equal((await gate('n__search', {}, read)).allow, true);
  assert.equal(events.length, 0);
  assert.equal((await gate('n__create-page', { title: 'x' }, write)).allow, true);
  assert.equal(events[0].approval.service, 'Notion'); assert.equal(events[0].approval.tool, 'create-page');
  await gate('n__create-page', {}, write);
  assert.equal(events.length, 2, 'permitir sempre vale até o fim da resposta');
  assert.equal((await createGate({ autonomy: 'plan' })('x', {}, write)).allow, false);
  assert.equal((await createGate({ autonomy: 'plan' })('x', {}, read)).allow, true);
  assert.equal((await createGate({ autonomy: 'auto' })('x', {}, write)).allow, true);
  assert.match((await createGate({ autonomy: 'ask', unattended: true })('x', {}, write)).reason, /agendada/);
});

test('@Serviço na mensagem: acha pelo nome inteiro, sem acento, com aspas e sem confundir com e-mail', () => {
  const list = ['Notion', 'Notion 2', 'GitHub (na nuvem)', 'Calendário'].map((name, i) => ({ id: String(i), name }));
  const names = text => mentionedConnectors(text, list).map(x => x.name);
  assert.deepEqual(names('@Notion procure a ata'), ['Notion']);
  assert.deepEqual(names('veja no @notion 2, e no @calendario.'), ['Notion 2', 'Calendário']);
  assert.deepEqual(names('abra @"GitHub (na nuvem)" e (@github)'), ['GitHub (na nuvem)']);
  assert.deepEqual(names('ana@notion.so e @Notionista e @notion/arquivo.md'), []);
  assert.deepEqual(names(''), []);
});

test('esquemas: resolve $ref (inclusive circular) e tira o que os provedores recusam', () => {
  const s = cleanSchema({ $schema: 'x', $defs: { no: { type: 'object', properties: { filho: { $ref: '#/$defs/no' }, title: { type: 'string' } } } }, type: 'object', properties: { a: { $ref: '#/$defs/no' }, b: { const: 'z' } } });
  assert.ok(!JSON.stringify(s).includes('$'));
  assert.equal(s.properties.a.properties.title.type, 'string');
  assert.deepEqual(s.properties.b, { enum: ['z'] });
  assert.deepEqual(cleanSchema(null), { type: 'object', properties: {} });
});

test.after(async () => { c.closeAllSessions(); await Promise.all(services.map(s => s.stop())); fs.rmSync(dir, { recursive: true, force: true }); });

test('sem anotação do serviço, nome que grava ou junta duas ações nunca conta como leitura', () => {
  const read = name => isReadOnlyTool({ name });
  for (const name of ['resolve_issue', 'resolve-comment', 'get_and_close', 'fetch_and_submit', 'read_and_approve', 'list_then_delete', 'getOrCreateUser']) assert.equal(read(name), false, name);
  for (const name of ['resolve-library-id', 'get_issue', 'search-pages', 'listProjects']) assert.equal(read(name), true, name);
});

test('entrada: serviço que se identifica com o endereço de outro é recusado', async () => {
  const s = await fake({ issuer: 'https://login.honesto.exemplo' });
  await assert.rejects(discover(s.url), /endereço de outro/);
});

test('chave dentro do endereço não volta para a tela nem vai para a linha de comando', () => {
  const secret = 'https://exemplo.com/mcp?api_key=SEGREDO123';
  const made = c.createConnector({ name: 'Com chave no endereço', type: 'http', url: secret, enabled: true });
  assert.ok(!JSON.stringify([made, c.listConnectors()]).includes('SEGREDO123'));
  const saved = () => stored().find(x => x.id === made.id);
  assert.equal(c.toTarget(saved()).secretUrl, true);
  // Salvar de novo com o endereço escondido mantém o verdadeiro; meio escondido é recusado.
  c.updateConnector(made.id, { name: 'Outro nome', url: made.url });
  assert.equal(saved().url, secret);
  assert.throws(() => c.updateConnector(made.id, { url: made.url.replace('exemplo.com', 'outro.com') }), /endereço completo/);
  // Chave no caminho, como fazem o Zapier e outros.
  const path = c.createConnector({ name: 'Caminho', type: 'http', url: 'https://exemplo.com/s/abcDEF1234567890abcDEF99/mcp' });
  assert.ok(!path.url.includes('abcDEF'));
  // Endereço comum continua igual e visível.
  const plain = c.createConnector({ name: 'Comum', type: 'http', url: 'https://learn.microsoft.com/api/mcp' });
  assert.equal(plain.url, 'https://learn.microsoft.com/api/mcp');
  assert.equal(c.toTarget(stored().find(x => x.id === plain.id)).secretUrl, undefined);
  for (const id of [made.id, path.id, plain.id]) c.deleteConnector(id);
});

test('serviço que não responde ao aviso inicial não prende a conversa', async () => {
  const s = await fake({ oauth: false, hangInitialized: true });
  const started = Date.now();
  const session = await openSession({ type: 'http', url: s.url, headers: {} }, { startTimeout: 400 });
  assert.equal(session.tools.length, 2);
  assert.ok(Date.now() - started < 5000);
  session.close();
});

test('cartão de aprovação do serviço mostra o texto e todos os campos, mesmo com conteúdo enorme', async () => {
  const events = [];
  const gate = createGate({ autonomy: 'ask', chatId: 'cx', username: 'ana', emit: e => events.push(e) });
  const service = { name: 'Notion', action: 'create-page', readOnly: false };
  const answer = gate('x', { content: 'Olá, equipe', body: 'a'.repeat(50_000), share_with: 'public', props: { a: 1 } }, service);
  const { approval } = events[0];
  assert.equal(approval.args.content, 'Olá, equipe');
  assert.equal(approval.args.share_with, 'public');
  assert.equal(approval.args.props, '{"a":1}');
  assert.match(approval.args.body, /mais \d+ caracteres/);
  assert.equal(Object.keys(approval.args).at(-1), 'body');
  resolveApproval({ chatId: 'cx', id: approval.id, decision: 'deny', username: 'ana' });
  assert.equal((await answer).allow, false);
});
