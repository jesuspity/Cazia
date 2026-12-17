// Cadastro de novos usuários: perfil padrão, links de convite e pedidos de acesso com aprovação.
//
// Convites (data/invites.json): o token (32 bytes aleatórios, base64url) aparece uma única vez, na criação;
// aqui fica só o hash SHA-256. Pedidos de acesso (data/access-requests.json): a senha chega e já vira hash.
// Tudo é síncrono dentro de um mesmo pedido (Node roda um pedido por vez neste trecho), então dois aceites
// "ao mesmo tempo" nunca passam do limite de usos; os arquivos são gravados de forma atômica (tmp + rename).
import crypto from 'node:crypto';
import path from 'node:path';
import { DATA_DIR, readJSON, writeJSON, newId } from './storage.js';
import { getSettings, saveSettings } from './settings.js';
import { createUser, userExists, startSession, cleanLimits, cleanProviderList, defaultPasswords, cleanEmail, emailInUse } from './auth.js';
import { hashPassword, validateSignupPassword } from './passwords.js';

const INVITES_FILE = path.join(DATA_DIR, 'invites.json');
const REQUESTS_FILE = path.join(DATA_DIR, 'access-requests.json');
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;
const DAY = 86400000;
const REQUEST_DAYS = 14;
const MAX_PENDING = 20;
const MIN_FILL_MS = 3000;

const fail = (message, status = 400, extra = {}) => Object.assign(new Error(message), { status, ...extra });
const sha256 = text => crypto.createHash('sha256').update(String(text)).digest();
const hex = buf => buf.toString('hex');

// ---------- Perfil ----------
/** Perfil de permissões de um novo usuário. "admin" só vale quando vem de um administrador (allowAdmin). */
export function cleanProfile(value = {}, { allowAdmin = false } = {}) {
  const v = value && typeof value === 'object' ? value : {};
  return {
    providers: cleanProviderList(v.providers),
    agent: Boolean(v.agent),
    work: Boolean(v.work),
    ownAccounts: v.ownAccounts === undefined ? true : Boolean(v.ownAccounts),
    limits: cleanLimits(v.limits),
    admin: allowAdmin ? Boolean(v.admin) : false
  };
}

export function getNewUserDefaults(settings = getSettings()) {
  return cleanProfile(settings.newUserDefaults || { ownAccounts: true });
}
export function setNewUserDefaults(profile) {
  const clean = cleanProfile(profile);
  delete clean.admin; // o perfil padrão nunca cria administradores
  saveSettings({ newUserDefaults: clean });
  return getNewUserDefaults();
}
export const accessRequestsEnabled = (settings = getSettings()) => Boolean(settings.allowAccessRequests);
export function setAccessRequestsEnabled(on) { saveSettings({ allowAccessRequests: Boolean(on) }); return accessRequestsEnabled(); }

// ---------- Limite de tentativas nas rotas públicas ----------
const buckets = new Map();
/** true quando o IP ainda pode tentar (e registra a tentativa). */
export function allowAttempt(scope, ip, max, windowMs, now = Date.now()) {
  const key = `${scope}:${ip}`;
  const list = (buckets.get(key) || []).filter(t => t > now - windowMs);
  if (list.length >= max) { buckets.set(key, list); return false; }
  list.push(now);
  buckets.set(key, list);
  return true;
}
export function resetAttemptsForTests() { buckets.clear(); }

// ---------- Campos do formulário público ----------
function checkAccountFields({ username, name, email, password }) {
  const login = String(username || '').trim().toLowerCase();
  if (!USERNAME_RE.test(login)) throw fail('Usuário: 3 a 32 caracteres, só letras minúsculas, números, ponto, hífen ou sublinhado.');
  const display = String(name || '').trim();
  if (display.length > 60) throw fail('O nome pode ter no máximo 60 caracteres.');
  const mail = cleanEmail(email);
  if (!mail) throw fail('Informe um e-mail válido (ex.: nome@gmail.com).');
  const problem = validateSignupPassword(password, { username: login, banned: [...defaultPasswords()] });
  if (problem) throw fail(problem);
  return { login, display: display || login, mail };
}

// ---------- Convites ----------
const readInvites = () => readJSON(INVITES_FILE, { invites: [] });
const writeInvites = data => writeJSON(INVITES_FILE, data);

export function inviteState(inv, now = Date.now()) {
  if (inv.revoked) return 'revogado';
  if (inv.expiresAt <= now) return 'expirado';
  if (inv.uses >= inv.maxUses) return 'esgotado';
  return 'ativo';
}
const publicInvite = (inv, now = Date.now()) => {
  const { tokenHash, ...rest } = inv; // eslint-disable-line no-unused-vars
  return { ...rest, state: inviteState(inv, now) };
};

export function listInvites(now = Date.now()) {
  return readInvites().invites.map(inv => publicInvite(inv, now)).sort((a, b) => b.createdAt - a.createdAt);
}

export function createInvite({ profile, expiresInDays = 7, maxUses = 1, note = '' } = {}, { createdBy, now = Date.now() } = {}) {
  const days = Math.min(30, Math.max(1, Math.round(Number(expiresInDays) || 7)));
  const uses = Math.min(50, Math.max(1, Math.round(Number(maxUses) || 1)));
  const token = crypto.randomBytes(32).toString('base64url');
  const invite = {
    id: newId('inv-'), tokenHash: hex(sha256(token)), createdBy: String(createdBy || ''), createdAt: now,
    expiresAt: now + days * DAY, maxUses: uses, uses: 0, usedBy: [], note: String(note || '').trim().slice(0, 120),
    profile: cleanProfile(profile || getNewUserDefaults(), { allowAdmin: true }), revoked: false
  };
  const data = readInvites();
  // Guarda só os últimos 200 convites (os mais antigos já não servem para nada).
  data.invites = [invite, ...data.invites].slice(0, 200);
  writeInvites(data);
  return { invite: publicInvite(invite, now), token };
}

export function revokeInvite(id) {
  const data = readInvites();
  const inv = data.invites.find(i => i.id === id);
  if (!inv) throw fail('Convite não encontrado.', 404);
  inv.revoked = true;
  writeInvites(data);
  return publicInvite(inv);
}

/** Acha o convite pelo token comparando os hashes em tempo constante. */
function findByToken(list, token) {
  if (typeof token !== 'string' || token.length < 20 || token.length > 100) return null;
  const wanted = sha256(token);
  let found = null;
  for (const inv of list) {
    const stored = Buffer.from(String(inv.tokenHash || ''), 'hex');
    if (stored.length === wanted.length && crypto.timingSafeEqual(stored, wanted)) found = inv;
  }
  return found;
}

const INVALID = 'Convite inválido ou expirado.';
export function checkInvite(token, now = Date.now()) {
  const inv = findByToken(readInvites().invites, token);
  if (!inv || inviteState(inv, now) !== 'ativo') throw fail(INVALID, 404, { invalidInvite: true });
  return { ok: true, expiresAt: inv.expiresAt, note: inv.note };
}

/** Cria a conta pelo convite e devolve a sessão (mesmo formato do login). */
export function acceptInvite({ token, username, name, email, password } = {}, now = Date.now()) {
  const data = readInvites();
  const inv = findByToken(data.invites, token);
  if (!inv || inviteState(inv, now) !== 'ativo') throw fail(INVALID, 404, { invalidInvite: true });
  const { login, display, mail } = checkAccountFields({ username, name, email, password });
  if (userExists(login)) throw fail('Esse nome de usuário já está em uso. Escolha outro.', 409);
  if (emailInUse(mail)) throw fail('Esse e-mail já está cadastrado. Se a conta é sua, entre pelo login.', 409);
  const p = inv.profile || cleanProfile({});
  createUser({ username: login, name: display, email: mail, password, admin: Boolean(p.admin), agent: p.agent, work: p.work, ownAccounts: p.ownAccounts, limits: p.limits, providers: p.providers });
  inv.uses += 1;
  inv.usedBy = [...(inv.usedBy || []), { username: login, at: now }].slice(-50);
  writeInvites(data);
  return startSession(login);
}

// ---------- Pedidos de acesso ----------
const readRequests = () => readJSON(REQUESTS_FILE, { requests: [] });
function writeRequests(data, now = Date.now()) {
  data.requests = data.requests.filter(r => r.expiresAt > now);
  writeJSON(REQUESTS_FILE, data);
}
const publicRequest = r => ({ id: r.id, username: r.username, name: r.name, email: r.email || '', reason: r.reason, createdAt: r.createdAt, expiresAt: r.expiresAt });

export function listAccessRequests(now = Date.now()) {
  return readRequests().requests.filter(r => r.expiresAt > now).map(publicRequest).sort((a, b) => a.createdAt - b.createdAt);
}

/**
 * Pedido de acesso pelo formulário da tela de login. A resposta para a pessoa é sempre a mesma
 * (não revela se o usuário já existe). Devolve true quando o pedido foi guardado.
 */
export function submitAccessRequest({ username, name, email, password, reason, website, startedAt } = {}, now = Date.now()) {
  if (!accessRequestsEnabled()) throw fail('Pedidos de acesso estão desligados. Peça um convite ao administrador.', 403);
  // Robôs costumam preencher o campo escondido ou enviar na hora.
  if (website) return false;
  if (!Number.isFinite(Number(startedAt)) || now - Number(startedAt) < MIN_FILL_MS) return false;
  const { login, display, mail } = checkAccountFields({ username, name, email, password });
  const text = String(reason || '').trim().slice(0, 200);
  const data = readRequests();
  data.requests = data.requests.filter(r => r.expiresAt > now);
  if (userExists(login) || emailInUse(mail) || data.requests.some(r => r.username === login || r.email === mail)) return false;
  if (data.requests.length >= MAX_PENDING) return false;
  data.requests.push({ id: newId('req-'), username: login, name: display, email: mail, reason: text, passwordHash: hashPassword(password), createdAt: now, expiresAt: now + REQUEST_DAYS * DAY });
  writeRequests(data, now);
  return true;
}

export function approveAccessRequest(id, profile, now = Date.now()) {
  const data = readRequests();
  const req = data.requests.find(r => r.id === id && r.expiresAt > now);
  if (!req) throw fail('Pedido não encontrado (pode ter expirado).', 404);
  const p = cleanProfile(profile || getNewUserDefaults(), { allowAdmin: true });
  const user = createUser({ username: req.username, name: req.name, email: req.email || '', passwordHash: req.passwordHash, admin: p.admin, agent: p.agent, work: p.work, ownAccounts: p.ownAccounts, limits: p.limits, providers: p.providers });
  data.requests = data.requests.filter(r => r.id !== id);
  writeRequests(data, now);
  return user;
}

export function rejectAccessRequest(id, now = Date.now()) {
  const data = readRequests();
  const before = data.requests.length;
  data.requests = data.requests.filter(r => r.id !== id);
  if (data.requests.length === before) throw fail('Pedido não encontrado.', 404);
  writeRequests(data, now);
  return true;
}
