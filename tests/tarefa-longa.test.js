// Tarefas longas: a resposta não depende da conexão do navegador, retoma sozinha e não perde o que foi feito.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { tempEnv } from './helpers.js';

const dir = tempEnv('longa');
const data = process.env.CASA_DATA_DIR;
fs.mkdirSync(data, { recursive: true });
const workspaces = path.join(dir, 'ws');
const PORT = 3900 + Math.floor(Math.random() * 90);
const API = `http://127.0.0.1:${PORT}/api`;
fs.writeFileSync(path.join(data, 'settings.json'), JSON.stringify({ apisFile: path.join(dir, 'nao-existe.json'), chatgptAdded: true, providers: [{ id: 'chatgpt', type: 'chatgpt', name: 'ChatGPT', enabled: true, models: ['gpt-teste'] }] }));
fs.writeFileSync(process.env.CASA_USERS_FILE, JSON.stringify({ usuarios: [{ usuario: 'admin', senha: 'Admin#2026x', nome: 'Admin', admin: true }, { usuario: 'ana', senha: 'ana-senha-1', nome: 'Ana' }] }));

const env = { ...process.env, PORT: String(PORT), CASA_TUNNEL: '0', CASA_SITE_ADDRESS: '0', CASA_CODEX_HOME: path.join(dir, 'codex'), CASA_WORKSPACES_DIR: workspaces, CASA_CHECKPOINTS_DIR: path.join(dir, 'cp'), CODEX_BIN: fileURLToPath(new URL('./apoio/codex-falso.mjs', import.meta.url)), CASA_RESUME_MS: '50', CASA_PROGRESS_MS: '200' };
let server;
async function start() {
  server = spawn(process.execPath, ['server/index.js'], { env, stdio: 'ignore' });
  for (let i = 0; i < 80; i += 1) { try { if ((await fetch(`${API}/ping`)).ok) return; } catch { /* subindo */ } await sleep(150); }
  throw new Error('o servidor de teste não subiu');
}
const sleep = ms => new Promise(resolve => setTimeout(resolve, ms));
after(() => server?.kill('SIGKILL'));
await start();
const login = async (username, password) => (await (await fetch(`${API}/auth/login`, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username, password }) })).json()).token;
const admin = await login('admin', 'Admin#2026x');
const ana = await login('ana', 'ana-senha-1');
const call = async (method, route, json, token = admin) => {
  const r = await fetch(API + route, { method, headers: { Authorization: `Bearer ${token}`, ...(json ? { 'Content-Type': 'application/json' } : {}) }, body: json ? JSON.stringify(json) : undefined });
  return { status: r.status, body: await r.json().catch(() => null) };
};
const newChat = async () => (await call('POST', '/chats', {})).body.chat.id;
const post = (chatId, text, signal, fields = {}) => {
  const form = new FormData();
  for (const [k, v] of Object.entries({ text, model: 'chatgpt::gpt-teste', mode: 'agent', autonomy: 'auto', ...fields })) form.append(k, v);
  return fetch(`${API}/chats/${chatId}/messages`, { method: 'POST', headers: { Authorization: `Bearer ${admin}` }, body: form, signal });
};
const parse = text => text.split('\n\n').map(b => b.split('\n').find(l => l.startsWith('data:'))).filter(Boolean).map(l => JSON.parse(l.slice(5)));
const answerOf = async chatId => { for (let i = 0; i < 80; i += 1) { const { body } = await call('GET', `/chats/${chatId}`); if (!body.running) return body.chat.messages; await sleep(100); } throw new Error('a resposta não terminou'); };
/** Começa a resposta e derruba a conexão, como o celular que apaga a tela. */
const dropAfterStart = async (chatId, text) => {
  const line = new AbortController();
  const r = await post(chatId, text, line.signal);
  const reader = r.body.getReader();
  let seen = '';
  while (!seen.includes('Começo.')) { const { value, done } = await reader.read(); if (done) throw new Error(`a resposta acabou antes: ${seen.slice(-300)}`); seen += new TextDecoder().decode(value); }
  line.abort();
  await sleep(100);
};

test('a conexão cai no meio: a resposta termina no servidor e fica guardada', async () => {
  const chat = await newChat();
  await dropAfterStart(chat, 'DEMORA-4 apostila');
  const { body } = await call('GET', `/chats/${chat}`);
  assert.equal(body.running, true);
  assert.equal(body.chat.messages.at(-1).role, 'user', 'a cópia de segurança não aparece enquanto a resposta corre');
  assert.deepEqual((await call('GET', '/runs')).body.runs.map(r => r.chatId), [chat]);
  assert.deepEqual((await call('GET', '/runs', null, ana)).body.runs, [], 'cada pessoa só vê as suas');
  const messages = await answerOf(chat);
  assert.equal(messages.length, 2);
  assert.match(messages[1].text, /Começo\.[\s\S]*Parte 4\.[\s\S]*Terminei/);
  assert.ok(!messages[1].stopped && !messages[1].partial && !messages[1].error);
  assert.deepEqual((await call('GET', '/runs')).body.runs, []);
});

test('a tela se liga de novo e recebe o que perdeu', async () => {
  const chat = await newChat();
  await dropAfterStart(chat, 'DEMORA-5 apostila');
  assert.equal((await fetch(`${API}/chats/${chat}/run`, { headers: { Authorization: `Bearer ${ana}` } })).status, 404);
  const events = parse(await (await fetch(`${API}/chats/${chat}/run`, { headers: { Authorization: `Bearer ${admin}` } })).text());
  assert.equal(events[0].type, 'chat');
  const snapshot = events.find(e => e.type === 'snapshot');
  assert.match(snapshot.text, /^Começo\./);
  assert.equal(snapshot.steps[0].name, 'write_file');
  const rest = events.filter(e => e.type === 'text').map(e => e.delta).join('');
  const done = events.at(-1);
  assert.equal(done.type, 'done');
  assert.equal((snapshot.text + rest).trim(), done.message.text, 'nada repetido nem faltando');
  assert.equal((await fetch(`${API}/chats/${chat}/run`, { headers: { Authorization: `Bearer ${admin}` } })).status, 204);
});

test('uma resposta por vez, e Parar guarda o que foi feito', async () => {
  const chat = await newChat();
  await dropAfterStart(chat, 'DEMORA-40 apostila');
  const second = await post(chat, 'outra');
  assert.equal(second.status, 409);
  assert.equal((await second.json()).running, true);
  assert.equal((await call('POST', `/chats/${chat}/truncate`, { messageId: 'x' })).status, 409);
  assert.equal((await call('POST', `/chats/${chat}/stop`, null, ana)).status, 404);
  assert.deepEqual((await call('POST', `/chats/${chat}/stop`)).body, { ok: true, stopped: true });
  const messages = await answerOf(chat);
  assert.equal(messages.length, 2);
  assert.equal(messages[1].stopped, true);
  assert.ok(!messages[1].error && !messages[1].partial);
  assert.match(messages[1].text, /Começo\./);
});

test('o ChatGPT cai no meio: retoma sozinho, sabendo o que já fez', async () => {
  const chat = await newChat();
  const events = parse(await (await post(chat, 'CAI-NO-MEIO')).text());
  const { message } = events.at(-1);
  assert.equal(message.error, undefined);
  assert.equal(message.resumed, 1);
  assert.match(message.text, /Escrevi o capítulo 1\.\n\nTerminei \(2\)/);
  assert.ok(events.some(e => e.type === 'status' && /retomando/.test(e.status)));
  assert.deepEqual(message.steps.map(s => s.id), ['item_1', 'item_2', 'r1_item_1'], 'as ações da retomada não sobrescrevem as anteriores');
  const again = fs.readFileSync(path.join(workspaces, chat, '.pedido-2'), 'utf8');
  assert.match(again, /CAI-NO-MEIO[\s\S]*Escrevi o capítulo 1\.[\s\S]*interrompida[\s\S]*Capítulo 2[\s\S]*Continue exatamente de onde parou/);
});

test('o modelo para com tarefas por começar: segue até concluir', async () => {
  const chat = await newChat();
  const { message } = parse(await (await post(chat, 'PARA-CEDO')).text()).at(-1);
  assert.match(message.text, /Fiz a primeira parte\.\n\nTerminei \(2\): Sua lista ainda tem tarefas por começar: Parte 2/);
  assert.equal(message.resumed, undefined);
});

test('o Word pronto aparece em Artefatos e abre como Word; o capítulo abre sem marcações', async () => {
  const chat = await newChat();
  await (await post(chat, 'FAZ-WORD')).text();
  const messages = await answerOf(chat);
  assert.deepEqual(messages.at(-1).documents?.map(d => d.path), ['pronto/Apostila.docx']);
  const list = async (token = admin) => (await call('GET', '/artifacts', null, token)).body.artifacts.filter(a => a.type === 'arquivo');
  assert.deepEqual((await list()).map(a => [a.chatId, a.title, a.path]), [[chat, 'Apostila.docx', 'pronto/Apostila.docx']]);
  assert.deepEqual(await list(ana), [], 'cada pessoa só vê os seus');
  const view = async query => (await call('GET', `/chats/${chat}/view?src=out&path=${query}`)).body;
  assert.equal((await view('pronto/Apostila.docx')).kind, 'word');
  assert.notEqual((await view('pronto/Apostila.docx&text=1')).kind, 'word', 'a reserva em texto não volta a pedir o desenho');
  const chapter = await view('01.md');
  assert.equal(chapter.kind, 'markdown');
  assert.doesNotMatch(chapter.text, /:::/);
  assert.match(chapter.text, /Prazo[\s\S]*Não é \*\*15\*\*/);
  fs.rmSync(path.join(workspaces, chat, 'pronto'), { recursive: true });
  assert.deepEqual(await list(), [], 'arquivo apagado sai da lista');
});

test('Notebook: a resposta termina no servidor depois de sair do site; a tela se liga de novo; Parar interrompe', async () => {
  const nb = (await call('POST', '/notebooks', { title: 'Normas' })).body.notebook.id;
  assert.equal((await call('POST', `/notebooks/${nb}/sources`, { name: 'Lei', text: 'Art. 1º Texto da fonte sobre normas.' })).status, 200);
  const headers = { Authorization: `Bearer ${admin}`, 'Content-Type': 'application/json' };
  const ask = async text => {
    const line = new AbortController();
    const r = await fetch(`${API}/notebooks/${nb}/chat`, { method: 'POST', headers, body: JSON.stringify({ text, model: 'chatgpt::gpt-teste' }), signal: line.signal });
    const reader = r.body.getReader();
    let seen = '';
    while (!seen.includes('citations')) { const { value, done } = await reader.read(); if (done) throw new Error(`a resposta acabou antes: ${seen.slice(-300)}`); seen += new TextDecoder().decode(value); }
    await sleep(300);
    line.abort();
    await sleep(100);
  };
  const saved = async () => (await call('GET', `/notebooks/${nb}`)).body.notebook.chat;
  assert.equal((await fetch(`${API}/notebooks/${nb}/chat/run`, { headers })).status, 204);
  await ask('DEMORA-6 pergunta');
  assert.equal((await call('POST', `/notebooks/${nb}/chat`, { text: 'outra' })).status, 409);
  assert.deepEqual((await call('GET', '/runs')).body.runs, [], 'a lista de conversas não mostra o notebook');
  assert.equal((await fetch(`${API}/notebooks/${nb}/chat/run`, { headers: { Authorization: `Bearer ${ana}` } })).status, 404);
  const events = parse(await (await fetch(`${API}/notebooks/${nb}/chat/run`, { headers })).text());
  assert.equal(events[0].type, 'snapshot');
  assert.equal(events[0].question, 'DEMORA-6 pergunta');
  assert.equal(events[0].citations[1].name, 'Lei');
  assert.equal(events.at(-1).type, 'done');
  let chat = await saved();
  assert.deepEqual(chat.map(m => m.role), ['user', 'assistant']);
  assert.match(chat[1].text, /Terminei \(\d+\): DEMORA-6/);
  await ask('DEMORA-40 pergunta');
  assert.equal((await call('POST', `/notebooks/${nb}/chat/stop`)).body.ok, true);
  await sleep(400);
  assert.equal((await fetch(`${API}/notebooks/${nb}/chat/run`, { headers })).status, 204);
  chat = await saved();
  assert.equal(chat.length, 2, 'pergunta interrompida não entra na conversa');
});

test('o programa reinicia no meio: o andamento continua na conversa', async () => {
  const chat = await newChat();
  await dropAfterStart(chat, 'DEMORA-40 apostila');
  await sleep(700);
  server.kill('SIGKILL');
  await sleep(200);
  await start();
  const { body } = await call('GET', `/chats/${chat}`);
  assert.equal(body.running, false);
  const last = body.chat.messages.at(-1);
  assert.equal(last.partial, true);
  assert.equal(last.stopped, true);
  assert.match(last.text, /Começo\./);
  assert.equal(last.steps[0].name, 'write_file');
});
