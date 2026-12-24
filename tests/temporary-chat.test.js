import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { tempEnv } from './helpers.js';

const dir = tempEnv('temporary');
const s = await import('../server/lib/storage.js');
const { buildUserContext, addMemory } = await import('../server/lib/projects.js');

test('conversa temporária: funciona como as outras, mas não vai para o disco, as listas nem a busca', () => {
  const chat = s.createChat('Segredo do bolo', 'ana', { temporary: true });
  assert.ok(s.isTemporaryId(chat.id) && s.safeId(chat.id));
  chat.messages.push({ id: 'm1', role: 'user', text: 'palavra-rara-xyz' });
  s.saveChat(chat);
  assert.equal(s.getChat(chat.id).messages[0].text, 'palavra-rara-xyz');
  const user = { username: 'ana', admin: true };
  assert.equal(s.listChats(user, { archived: 'all' }).length, 0);
  assert.equal(s.listChats(user, { q: 'palavra-rara' }).length, 0);
  const files = fs.readdirSync(process.env.CASA_DATA_DIR, { recursive: true }).map(f => path.join(process.env.CASA_DATA_DIR, String(f))).filter(f => fs.statSync(f).isFile());
  assert.ok(files.length && files.every(f => !fs.readFileSync(f).includes('palavra-rara-xyz')));
});

test('conversa temporária descartada não volta quando a resposta em andamento termina', () => {
  const chat = s.createChat('x', 'ana', { temporary: true });
  s.saveUpload(chat.id, { originalname: 'a.txt', buffer: Buffer.from('oi') });
  s.deleteChat(chat.id);
  s.saveChat(chat);
  assert.equal(s.getChat(chat.id), null);
  assert.equal(fs.existsSync(path.join(s.UPLOADS_DIR, chat.id)), false);
});

test('limpeza: acha as paradas e as que passam do limite por pessoa', () => {
  for (const id of s.staleTemporaryChats({ maxIdle: -1 })) s.deleteChat(id);
  const ids = [1, 2, 3].map(n => s.createChat(String(n), 'bia', { temporary: true }).id);
  assert.deepEqual(s.staleTemporaryChats({ owner: 'bia', keep: 5 }), []);
  assert.equal(s.staleTemporaryChats({ owner: 'bia', keep: 2 }).length, 1);
  assert.deepEqual(new Set(s.staleTemporaryChats({ maxIdle: -1 })), new Set(ids));
});

test('conversa normal continua indo para o banco', () => {
  const chat = s.createChat('Normal', 'ana');
  assert.ok(!s.isTemporaryId(chat.id));
  assert.equal(s.listChats({ username: 'ana' }).length, 1);
});

test('conversa temporária não usa a memória', () => {
  addMemory('ana', 'Meu cachorro se chama Bidu');
  assert.match(buildUserContext('ana'), /Bidu/);
  assert.doesNotMatch(buildUserContext('ana', '', { memory: false }), /Bidu/);
});

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('conferir se a temporária existe não conta como uso', async () => {
  const chat = s.createChat('x', 'ana', { temporary: true });
  await new Promise(r => setTimeout(r, 60));
  assert.equal(s.temporaryExists(chat.id), true);
  assert.ok(s.staleTemporaryChats({ maxIdle: 40 }).includes(chat.id));
  s.getChat(chat.id); // abrir conta
  assert.ok(!s.staleTemporaryChats({ maxIdle: 40 }).includes(chat.id));
  s.deleteChat(chat.id);
  assert.equal(s.temporaryExists(chat.id), false);
});
