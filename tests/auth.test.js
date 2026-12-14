import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempEnv } from './helpers.js';

const dir = tempEnv('auth');
fs.writeFileSync(process.env.CASA_USERS_FILE, JSON.stringify({
  _instrucoes: 'não apagar',
  usuarios: [
    { usuario: 'admin', senha: 'Admin#2026', nome: 'Admin', admin: true, agente: true },
    { usuario: 'ana', senha: 'senha-da-ana', nome: 'Ana' }
  ]
}));
const auth = await import('../server/lib/auth.js');
const { verifyPassword, hashPassword, isHashed } = await import('../server/lib/passwords.js');

test('senhas em texto do users.json viram hash e o resto do arquivo é preservado', () => {
  auth.loadUsers();
  const file = JSON.parse(fs.readFileSync(process.env.CASA_USERS_FILE, 'utf8'));
  assert.equal(file._instrucoes, 'não apagar');
  assert.ok(file.usuarios.every(u => isHashed(u.senha)));
  assert.ok(!fs.readFileSync(process.env.CASA_USERS_FILE, 'utf8').includes('senha-da-ana'));
});

test('login com a senha certa funciona e com a errada falha', () => {
  const ok = auth.login('ANA', 'senha-da-ana', '1.1.1.1');
  assert.equal(ok.user.username, 'ana');
  assert.equal(auth.authenticate(ok.token).username, 'ana');
  assert.throws(() => auth.login('ana', 'errada', '1.1.1.2'), /incorretos/);
  assert.throws(() => auth.login('naoexiste', 'x', '1.1.1.3'), /incorretos/);
});

test('hash é diferente a cada vez (sal) mas confere', () => {
  const a = hashPassword('abc123');
  const b = hashPassword('abc123');
  assert.notEqual(a, b);
  assert.ok(verifyPassword('abc123', a) && verifyPassword('abc123', b));
  assert.ok(!verifyPassword('abc124', a));
});

test('bloqueia depois de 5 tentativas erradas seguidas', () => {
  for (let i = 0; i < 5; i++) assert.throws(() => auth.login('ana', 'x', '9.9.9.9'), /incorretos/);
  assert.throws(() => auth.login('ana', 'senha-da-ana', '9.9.9.9'), /Aguarde/);
});

test('criar, editar e excluir usuários', () => {
  assert.throws(() => auth.createUser({ username: 'Joao Silva', password: '123456' }), /Usuário:/);
  assert.throws(() => auth.createUser({ username: 'joao', password: '123' }), /6 caracteres/);
  auth.createUser({ username: 'joao', name: 'João', password: 'joao-1234' });
  assert.throws(() => auth.createUser({ username: 'joao', password: 'outra-senha' }), /Já existe/);
  assert.equal(auth.login('joao', 'joao-1234', '2.2.2.2').user.name, 'João');
  auth.updateUser('joao', { agent: true, name: 'João S.' });
  assert.equal(auth.loadUsers().find(u => u.username === 'joao').agent, true);
  auth.deleteUser('joao', { actor: 'admin' });
  assert.equal(auth.loadUsers().some(u => u.username === 'joao'), false);
});

test('não permite remover o último administrador nem a si mesmo', () => {
  assert.throws(() => auth.deleteUser('admin', { actor: 'admin' }), /próprio/);
  assert.throws(() => auth.updateUser('admin', { admin: false }, { actor: 'ana' }), /pelo menos um administrador/);
});

test('trocar a senha encerra a sessão antiga e exige a senha atual', () => {
  const s = auth.login('ana', 'senha-da-ana', '3.3.3.3');
  assert.throws(() => auth.changeOwnPassword('ana', 'errada', 'nova-senha1'), /não confere/);
  auth.changeOwnPassword('ana', 'senha-da-ana', 'nova-senha1');
  assert.equal(auth.authenticate(s.token), null);
  assert.equal(auth.login('ana', 'nova-senha1', '3.3.3.4').user.username, 'ana');
});

test.after(() => fs.rmSync(dir, { recursive: true, force: true }));

test('provedores por usuário: lista limpa e verificação', async () => {
  const { cleanProviderList, canUseProvider } = await import('../server/lib/auth.js');
  assert.equal(cleanProviderList(null), null);
  assert.equal(cleanProviderList([]), null);
  assert.deepEqual(cleanProviderList(['groq', ' groq ', '', 'google']), ['groq', 'google']);
  assert.ok(canUseProvider({ providers: null }, 'chatgpt'));
  assert.ok(canUseProvider({ providers: ['groq'] }, 'groq'));
  assert.ok(!canUseProvider({ providers: ['groq'] }, 'chatgpt'));
});

test('várias contas do ChatGPT: cada uma com sua pasta de login', async () => {
  const { accountHome } = await import('../server/lib/chatgpt.js');
  const main = accountHome('chatgpt');
  assert.equal(accountHome(), main);
  assert.equal(accountHome('chatgpt-2'), `${main}-chatgpt-2`);
  assert.notEqual(accountHome('chatgpt-2'), accountHome('chatgpt-3'));
  assert.ok(!accountHome('../../etc').includes('..'));
});

test('conta extra do ChatGPT removida perde o login; a principal nunca é apagada', async () => {
  const fsm = await import('node:fs');
  const { accountHome, forgetAccount } = await import('../server/lib/chatgpt.js');
  const extra = accountHome('chatgpt-77');
  fsm.mkdirSync(extra, { recursive: true });
  fsm.writeFileSync(`${extra}/auth.json`, '{}');
  forgetAccount('chatgpt-77');
  assert.ok(!fsm.existsSync(extra));
  forgetAccount('chatgpt');
  assert.ok(fsm.existsSync(accountHome('chatgpt')));
});
