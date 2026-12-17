// Cadastro de novos usuários: convites, pedidos de acesso, perfil e limites de uso.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { tempEnv } from './helpers.js';

tempEnv('signup');
fs.mkdirSync(process.env.CASA_DATA_DIR, { recursive: true });
fs.writeFileSync(process.env.CASA_USERS_FILE, JSON.stringify({ usuarios: [{ usuario: 'admin', senha: 'Admin#2026x', nome: 'Admin', admin: true }] }));
const signup = await import('../server/lib/signup.js');
const auth = await import('../server/lib/auth.js');
const limits = await import('../server/lib/limits.js');
const { saveSettings } = await import('../server/lib/settings.js');

const DAY = 86400000;
const PROFILE = { providers: ['groq'], agent: false, work: true, ownAccounts: false, limits: { messagesPerDay: 2 } };
const user = name => auth.loadUsers().find(u => u.username === name);

test('convite válido cria o usuário com o perfil do convite e faz login', () => {
  const { token, invite } = signup.createInvite({ profile: PROFILE, maxUses: 1, note: 'para a Aline' }, { createdBy: 'admin' });
  assert.equal(invite.state, 'ativo');
  assert.equal(invite.tokenHash, undefined, 'o hash do token não sai para a interface');
  assert.ok(!fs.readFileSync(`${process.env.CASA_DATA_DIR}/invites.json`, 'utf8').includes(token), 'o token nunca é guardado');
  assert.equal(signup.checkInvite(token).note, 'para a Aline');
  const session = signup.acceptInvite({ token, username: 'Aline.S', name: 'Aline', email: 'pessoa1@exemplo.com', password: 'boa-senha-42' });
  assert.ok(session.token);
  assert.equal(session.user.username, 'aline.s');
  const u = user('aline.s');
  assert.deepEqual(u.providers, ['groq']);
  assert.equal(u.agent, false);
  assert.equal(u.work, true);
  assert.equal(u.ownAccounts, false);
  assert.equal(u.admin, false);
  assert.equal(u.limits.messagesPerDay, 2);
  assert.ok(auth.authenticate(session.token));
  assert.equal(signup.listInvites()[0].state, 'esgotado');
});

test('convite expirado, esgotado ou revogado é recusado', () => {
  const now = Date.now();
  const expired = signup.createInvite({ expiresInDays: 1 }, { createdBy: 'admin', now: now - 2 * DAY });
  assert.throws(() => signup.checkInvite(expired.token), /inválido ou expirado/);
  assert.throws(() => signup.acceptInvite({ token: expired.token, username: 'xexp', email: 'pessoa2@exemplo.com', password: 'boa-senha-42' }), /inválido ou expirado/);
  const revoked = signup.createInvite({}, { createdBy: 'admin' });
  signup.revokeInvite(revoked.invite.id);
  assert.throws(() => signup.acceptInvite({ token: revoked.token, username: 'xrev', email: 'pessoa3@exemplo.com', password: 'boa-senha-42' }), /inválido ou expirado/);
  assert.throws(() => signup.checkInvite('token-que-nao-existe-de-jeito-nenhum'), /inválido ou expirado/);
  assert.equal(user('xexp'), undefined);
  assert.equal(user('xrev'), undefined);
});

test('dois aceites ao mesmo tempo com 1 uso criam um usuário só', async () => {
  const { token } = signup.createInvite({ maxUses: 1 }, { createdBy: 'admin' });
  const results = await Promise.allSettled([
    Promise.resolve().then(() => signup.acceptInvite({ token, username: 'dupla1', email: 'pessoa4@exemplo.com', password: 'boa-senha-42' })),
    Promise.resolve().then(() => signup.acceptInvite({ token, username: 'dupla2', email: 'pessoa5@exemplo.com', password: 'boa-senha-42' }))
  ]);
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1);
  assert.equal([user('dupla1'), user('dupla2')].filter(Boolean).length, 1);
});

test('usuário duplicado, senha fraca e admin vindo do formulário', () => {
  const { token } = signup.createInvite({ maxUses: 5 }, { createdBy: 'admin' });
  assert.throws(() => signup.acceptInvite({ token, username: 'ADMIN', email: 'pessoa6@exemplo.com', password: 'boa-senha-42' }), /já está em uso/);
  assert.throws(() => signup.acceptInvite({ token, username: 'novo', email: 'pessoa7@exemplo.com', password: '12345678' }), /fácil demais/);
  assert.throws(() => signup.acceptInvite({ token, username: 'novo', email: 'pessoa8@exemplo.com', password: 'curta' }), /8 caracteres/);
  assert.throws(() => signup.acceptInvite({ token, username: 'ab', email: 'pessoa9@exemplo.com', password: 'boa-senha-42' }), /3 a 32/);
  // Campos extras (como admin) não passam pelo aceite: só o convite decide.
  signup.acceptInvite({ token, username: 'esperto', email: 'pessoa10@exemplo.com', password: 'boa-senha-42', admin: true });
  assert.equal(user('esperto').admin, false);
});

test('limite de tentativas por IP', () => {
  signup.resetAttemptsForTests();
  const results = Array.from({ length: 12 }, () => signup.allowAttempt('invite', '1.2.3.4', 10, 15 * 60000));
  assert.equal(results.filter(Boolean).length, 10);
  assert.equal(signup.allowAttempt('invite', '5.6.7.8', 10, 15 * 60000), true, 'outro IP continua');
  assert.equal(signup.allowAttempt('invite', '1.2.3.4', 10, 15 * 60000, Date.now() + 16 * 60000), true, 'libera depois da janela');
});

test('pedido de acesso: aprovado, recusado e proteções', () => {
  assert.throws(() => signup.submitAccessRequest({ username: 'pedro', email: 'pessoa11@exemplo.com', password: 'boa-senha-42', startedAt: 0 }), /desligados/);
  saveSettings({ allowAccessRequests: true });
  const old = Date.now() - 10000;
  assert.equal(signup.submitAccessRequest({ username: 'robo', email: 'pessoa12@exemplo.com', password: 'boa-senha-42', website: 'http://spam', startedAt: old }), false, 'campo escondido');
  assert.equal(signup.submitAccessRequest({ username: 'rapido', email: 'pessoa13@exemplo.com', password: 'boa-senha-42', startedAt: Date.now() }), false, 'enviado rápido demais');
  assert.equal(signup.submitAccessRequest({ username: 'admin', email: 'pessoa14@exemplo.com', password: 'boa-senha-42', startedAt: old }), false, 'usuário existente: não guarda (e não revela)');
  assert.equal(signup.submitAccessRequest({ username: 'pedro', name: 'Pedro', email: 'pessoa15@exemplo.com', password: 'boa-senha-42', reason: 'irmão da Aline', startedAt: old }), true);
  assert.equal(signup.submitAccessRequest({ username: 'joana', email: 'pessoa16@exemplo.com', password: 'outra-senha-77', startedAt: old }), true);
  const stored = fs.readFileSync(`${process.env.CASA_DATA_DIR}/access-requests.json`, 'utf8');
  assert.ok(!stored.includes('boa-senha-42') && stored.includes('scrypt$'), 'a senha fica só em hash');
  const list = signup.listAccessRequests();
  assert.deepEqual(list.map(r => r.username), ['pedro', 'joana']);
  assert.equal(list[0].passwordHash, undefined);
  signup.approveAccessRequest(list[0].id, { work: true, limits: { messagesPerDay: 5 } });
  const pedro = user('pedro');
  assert.ok(pedro && pedro.work && !pedro.admin && pedro.limits.messagesPerDay === 5);
  assert.ok(auth.login('pedro', 'boa-senha-42', '9.9.9.9').token, 'entra com a senha que escolheu');
  signup.rejectAccessRequest(list[1].id);
  assert.equal(user('joana'), undefined);
  assert.equal(signup.listAccessRequests().length, 0);
  // Pedidos expiram em 14 dias.
  signup.submitAccessRequest({ username: 'tarde', email: 'pessoa17@exemplo.com', password: 'boa-senha-42', startedAt: old });
  assert.equal(signup.listAccessRequests(Date.now() + 15 * DAY).length, 0);
});

test('perfil padrão nunca cria administrador', () => {
  const d = signup.setNewUserDefaults({ admin: true, work: true, limits: { tokensPerDay: 50000 } });
  assert.equal(d.admin, false);
  assert.equal(d.limits.tokensPerDay, 50000);
});

test('limite diário bloqueia o envio, mas não o uso de conta própria', () => {
  limits.resetLimitsForTests();
  const aline = user('aline.s'); // 2 mensagens por dia
  const shared = { id: 'groq' };
  const own = { id: 'u-aline-x', owner: 'aline.s' };
  limits.checkLimit(aline, shared);
  limits.recordUse(aline, shared, { tokens: 100 });
  limits.recordUse(aline, shared, { tokens: 100 });
  assert.throws(() => limits.checkLimit(aline, shared), /limite diário de 2 mensagens\. Renova à meia-noite/);
  assert.doesNotThrow(() => limits.checkLimit(aline, own), 'conta própria não tem limite');
  limits.recordUse(aline, own, { tokens: 999999 });
  assert.equal(limits.usageOf('aline.s').messages, 2, 'uso de conta própria não conta');
  // Renova no dia seguinte.
  assert.doesNotThrow(() => limits.checkLimit(aline, shared, Date.now() + DAY));
  // Administrador não tem limite.
  const admin = user('admin');
  for (let i = 0; i < 5; i += 1) limits.recordUse(admin, shared, {});
  assert.doesNotThrow(() => limits.checkLimit(admin, shared));
  // Tokens e custo do mês.
  const tok = { username: 't', limits: { messagesPerDay: 0, tokensPerDay: 1000, costPerMonth: 0 } };
  limits.recordUse(tok, shared, { tokens: 1200 });
  assert.throws(() => limits.checkLimit(tok, shared), /1\.000 tokens/);
  const cost = { username: 'c', limits: { messagesPerDay: 0, tokensPerDay: 0, costPerMonth: 1 } };
  limits.recordUse(cost, shared, { tokens: 1e6, costPerM: 1.5 });
  assert.throws(() => limits.checkLimit(cost, shared), /custo do mês/);
});

test('e-mail obrigatório no cadastro, único e guardado no usuário', () => {
  const { token } = signup.createInvite({ maxUses: 5 }, { createdBy: 'admin' });
  assert.throws(() => signup.acceptInvite({ token, username: 'semmail', password: 'boa-senha-42' }), /e-mail válido/);
  assert.throws(() => signup.acceptInvite({ token, username: 'mailruim', email: 'nao-e-email', password: 'boa-senha-42' }), /e-mail válido/);
  signup.acceptInvite({ token, username: 'commail', email: 'Fulano@Exemplo.com ', password: 'boa-senha-42' });
  assert.equal(user('commail').email, 'fulano@exemplo.com');
  assert.throws(() => signup.acceptInvite({ token, username: 'outro', email: 'fulano@exemplo.com', password: 'boa-senha-42' }), /e-mail já está cadastrado/);
  const raw = JSON.parse(fs.readFileSync(process.env.CASA_USERS_FILE, 'utf8')).usuarios.find(u => u.usuario === 'commail');
  assert.equal(raw.email, 'fulano@exemplo.com');
  // Pedido de acesso com e-mail já cadastrado: não guarda (e não revela).
  saveSettings({ allowAccessRequests: true });
  assert.equal(signup.submitAccessRequest({ username: 'novo2', email: 'fulano@exemplo.com', password: 'boa-senha-42', startedAt: Date.now() - 10000 }), false);
});
