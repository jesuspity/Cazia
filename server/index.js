import express from 'express';
import multer from 'multer';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import os from 'node:os';
import { cleanRepair, repairMessages } from './lib/blockRepair.js';
import { ROOT, UPLOADS_DIR, listChats, listTags, getChat, saveChat, createChat, deleteChat, newId, uploadPath, saveUpload, isTemporaryId, temporaryExists, staleTemporaryChats } from './lib/storage.js';
import { getSettings, saveSettings, publicSettings, resolveKey, PROVIDER_PRESETS } from './lib/settings.js';
import { listAllModels, listProviderModels, clearModelCache, streamChat, streamChatWithTools, isLocalProvider } from './lib/providers.js';
import { quotaFor } from './lib/quota.js';
import { withIntel, autoModels, rankModels, getAutoConfig, setAutoConfig, intelStatus, refreshIntel, STRATEGIES, describeModel, subscriptionCost } from './lib/intelligence.js';
import { normalizeEffort } from './lib/effort.js';
import { WEB_PROMPT } from './lib/web.js';
import { FORMAT_PROMPT } from './lib/formatPrompt.js';
import { sanitizeEdits, userEditNotes, extractArtifacts, scanArtifacts, ARTIFACT_TYPES } from '../src/artifacts.js';
import { runResearch } from './lib/research.js';
import { generateImage, imageConfig } from './lib/images.js';
import { usageReport } from './lib/usage.js';
import { adminUsageReport } from './lib/usageAdmin.js';
import { checkLimit, limitProblem, recordUse, limitsReport, usageOf } from './lib/limits.js';
import { getNewUserDefaults, setNewUserDefaults, accessRequestsEnabled, setAccessRequestsEnabled, allowAttempt, listInvites, createInvite, revokeInvite, checkInvite, acceptInvite, listAccessRequests, submitAccessRequest, approveAccessRequest, rejectAccessRequest } from './lib/signup.js';
import { healthMap, recordHealth, startTest, testJob } from './lib/health.js';
import { withRecovery, errorHint, failureKind } from './lib/recovery.js';
import { cleanBackups, effectiveBackups, backupChain } from './lib/backups.js';
import { normalizeUserDefaults } from './lib/userDefaults.js';
import { BROWSERS, EXTENSION_DIR, buildFiles, isBrowser } from './lib/extensionBuild.js';
import { BROWSER_TOOLS, BROWSER_PROMPT, sanitizeBrowserMessages, textToolsPrompt, flattenForText, parseTextToolCalls } from './lib/browserAgent.js';
import { logError, readErrors, summarizeErrors, clearErrors, ERROR_LOG } from './lib/errorlog.js';
import { synthesize, ttsConfig, voiceCatalog } from './lib/tts.js';
import { findChrome, htmlToPdf } from './lib/pdf.js';
import { INTERNAL_SECRET, listSchedules, createSchedule, updateSchedule, deleteSchedule, runNow, startScheduler } from './lib/schedules.js';
import { listConnectors, createConnector, updateConnector, deleteConnector, testConnector, enabledConnectors, prepareForCodex, startLogin as startConnectorLogin, finishLogin, logoutConnector } from './lib/connectors.js';
import { catalogForUi, CATEGORIES } from './lib/mcpCatalog.js';
import { openConnectorTools, mentionedConnectors, isReadOnlyTool } from './lib/connectorTools.js';
import { listSkills, createSkill, updateSkill, deleteSkill, importSkills, listAssistants, getAssistant, createAssistant, updateAssistant, deleteAssistant, listTemplates, installTemplate, buildSkillContext } from './lib/skills.js';
import { processUploads, toProviderMessage, extractDocumentText, MAX_FILES, MAX_FILE_SIZE } from './lib/attachments.js';
import { loginStatus, startLogin, cancelLogin, getLoginState, forgetAccount, codexInstalled } from './lib/chatgpt.js';
import { extractCodeBlocks, collectProjectFiles } from '../src/codefiles.js';
import { WORKSPACES_DIR, workspaceDir, removeWorkspace, resolvePath, listTree, zipWorkspace, relativePath } from './lib/workspace.js';
import { sandboxAvailable, sandboxKind, analysisPython } from './lib/sandbox.js';
import { ensurePythonLibraries } from './lib/pythonSetup.js';
import { fetchGithubSkills } from './lib/githubSkills.js';
import { downloadDriveLink } from './lib/drive.js';
import { REFS_DIR, refRoot, refInfo, listRefFiles, readRefFile, findMentions, saveUploadedFolder, setLocalRef, clearRef, removeRefDir, REF_LIMITS } from './lib/refFolder.js';
import { TOKEN_OPTIONS, getTokenSaver, setTokenSaver, tokenSaverOwn, SHORT_HISTORY, TOOL_OUTPUT_SHORT, CONCISE_PROMPT, SHORT_FORMAT_PROMPT, compactOld, relevantExcerpt } from './lib/tokenSaver.js';
import { AGENT_PROMPT, PLAN_PROMPT, APPROVAL_NOTE, WORK_PROMPT, CODE_PROMPT, runCodeFile } from './lib/agentTools.js';
import { createGate, resolveApproval, openChannel, askChannel, callChannel, normalizeAutonomy } from './lib/approvals.js';
import { makeActions, skillCatalog, catalogPrompt } from './lib/subagent.js';
import { agentRoot, agentsPrompt, validateFolder, listFolders, getUserAgentsMd, setUserAgentsMd, readFolderAgentsMd, AGENTS_FILE } from './lib/agentContext.js';
import { CHECKPOINTS_DIR, createCheckpoint, restoreCheckpoint, listCheckpoints, removeCheckpoints } from './lib/checkpoints.js';
import { runAgent } from './lib/agent.js';
import { streamChatGPT } from './lib/chatgpt.js';
import { documentFiles, htmlFileArtifacts, pptxFileArtifacts } from './lib/fileArtifacts.js';
import { listNotebooks, getNotebook, createNotebook, renameNotebook, deleteNotebook, publicNotebook, addFileSources, addUrlSource, addTextSource, updateSource, removeSource, sourceText, overviewMessages, parseJsonLoose, setOverview, chatMessages, appendChat, clearChat, studioMessages, startOutput, patchOutput, finishOutput, removeOutput, editOutput, parseScript, renderAudio, audioFile, audioSegmentName, saveOutputImage, outputImageFile, parseImageBrief, recoverStuckOutputs, CONTEXT_CHARS } from './lib/notebooks.js';
import { login, logout, authenticate, tokenFrom, loadUsers, USERS_FILE, listUsersAdmin, createUser, updateUser, deleteUser, changeOwnPassword, startSession, publicUser, canUseProvider, AVATAR_DIR, avatarFile } from './lib/auth.js';
import { listProjects, getProject, createProject, updateProject, deleteProject, addProjectFiles, removeProjectFile, getPrefs, setPrefs, listMemories, addMemory, updateMemory, deleteMemory, buildUserContext } from './lib/projects.js';
import { startTunnel, stopTunnel, tunnelState } from './lib/tunnel.js';
import { publishSiteAddress, FIXED_URL } from './lib/siteAddress.js';
import { openRun, getRun, runsOf, stopRun } from './lib/runs.js';
import { beginRun, activeRuns, checkUpdate, cachedCheck, applyUpdate, updateStatus, precheck, markBootOk, recentNotice, dismissNotice, isSupervised, restartExitCode } from './lib/updater.js';

const VERSION = JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version;
const DIST = path.join(ROOT, 'dist');
const PORT = Number(process.env.PORT || 3210);
const HOST = process.env.HOST || '127.0.0.1';

const app = express();
app.disable('x-powered-by');

// ---------- Segurança: quem pode falar com o programa local ----------
// O site público (GitHub Pages) conversa com este servidor pelo navegador. Só origens
// da lista podem usar a API; qualquer outro site recebe 403, mesmo em POSTs simples.
const BUILTIN_ORIGINS = [
  'https://jesuspity.github.io',
  `http://127.0.0.1:${PORT}`, `http://localhost:${PORT}`,
  'http://127.0.0.1:5173', 'http://localhost:5173',
  // Extensão do Edge/Chrome (ID fixo pela chave do manifesto).
  'chrome-extension://nknhfcjglkgfefkkjcfldefcmdnegmgk'
];
function allowedOrigins() {
  const extra = [...(getSettings().allowedOrigins || []), ...String(process.env.CASA_ALLOWED_ORIGINS || '').split(',')];
  return new Set([...BUILTIN_ORIGINS, ...extra].map(o => String(o).trim().replace(/\/+$/, '')).filter(Boolean));
}
const LOCAL_HOSTS = /^(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i;
const LOOPBACK = /^(::ffff:)?127\.|^::1$/;

/** IP real e se o pedido veio de fora (pelo túnel). Só confia nos cabeçalhos do proxy quando a conexão é local. */
function clientInfo(req) {
  const fromLoopback = LOOPBACK.test(req.socket.remoteAddress || '');
  const forwarded = fromLoopback ? (req.headers['cf-connecting-ip'] || String(req.headers['x-forwarded-for'] || '').split(',')[0].trim()) : '';
  const remote = Boolean(forwarded) || !fromLoopback || !LOCAL_HOSTS.test(req.headers.host || '');
  return { ip: forwarded || req.socket.remoteAddress || '', remote };
}

// Domínios próprios apontados para este programa (ex.: túnel nomeado da Cloudflare).
// Padrão: cazialocal.casaganza.com.br (este computador) e cazia.casaganza.com.br.
// Para trocar: CASA_EXTRA_HOSTS="a.com,b.com" (vazio desliga).
const EXTRA_HOSTS = new Set(String(process.env.CASA_EXTRA_HOSTS ?? 'cazialocal.casaganza.com.br,cazia.casaganza.com.br').split(',').map(h => h.trim().toLowerCase()).filter(Boolean));

function tunnelHost() {
  const { url } = tunnelState();
  return url ? new URL(url).host : '';
}

app.use((req, res, next) => {
  const host = req.headers.host || '';
  // Bloqueia DNS rebinding: só responde como localhost ou pelo endereço do túnel ativo.
  if (HOST === '127.0.0.1' && !LOCAL_HOSTS.test(host) && host !== tunnelHost() && !EXTRA_HOSTS.has(host.toLowerCase())) return res.status(403).json({ error: 'Host não permitido.' });
  const origin = req.headers.origin;
  if (origin) {
    let sameOrigin = false;
    try { sameOrigin = new URL(origin).host === host; } catch { /* origem inválida */ }
    // Extensões do Firefox e do Safari têm um endereço interno que muda a cada instalação; o acesso continua exigindo o token de login.
    const fromExtension = /^(moz-extension|safari-web-extension):\/\//.test(origin);
    if (!sameOrigin && !fromExtension && !allowedOrigins().has(origin)) return res.status(403).json({ error: `Origem não autorizada: ${origin}. Adicione-a em Configurações → Geral.` });
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Vary', 'Origin');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
    res.setHeader('Access-Control-Expose-Headers', 'Content-Disposition');
    if (req.headers['access-control-request-private-network']) res.setHeader('Access-Control-Allow-Private-Network', 'true');
    res.setHeader('Access-Control-Max-Age', '600');
  }
  if (req.method === 'OPTIONS') return res.status(204).end();
  next();
});

const jsonSmall = express.json({ limit: '4mb' });
const jsonLarge = express.json({ limit: '13mb' });
app.use((req, res, next) => (req.path === '/api/export/pdf' ? jsonLarge : jsonSmall)(req, res, next));

app.get('/api/ping', (_req, res) => res.json({ app: 'cazia', version: VERSION }));

// Volta da entrada num serviço (OAuth dos conectores). É pública porque quem abre é o navegador, vindo do serviço:
// só vale com o código secreto e de uso único criado quando um administrador clicou em Entrar.
const CONNECTOR_CALLBACK = '/api/oauth/mcp/callback';
const escapeHtml = value => String(value).replace(/[&<>"']/g, c => `&#${c.charCodeAt(0)};`);
app.get(CONNECTOR_CALLBACK, async (req, res) => {
  let title; let detail; let ok = false;
  try {
    const { name } = await finishLogin(req.query);
    ok = true; title = `${name} está ligado`; detail = 'Pode fechar esta aba e voltar para a Cazia.';
  } catch (error) { title = 'Não deu para entrar'; detail = error.status ? error.message : 'Algo falhou ao falar com o serviço. Tente de novo.'; }
  res.setHeader('Content-Security-Policy', "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'");
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Cache-Control', 'no-store');
  res.status(ok ? 200 : 400).type('html').send(`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title)}</title><style>body{margin:0;min-height:100vh;display:grid;place-items:center;font:16px/1.5 system-ui,sans-serif;background:#f6f5f1;color:#10233b}main{max-width:26rem;padding:2rem;text-align:center}h1{font-size:1.4rem;margin:0 0 .5rem}a{color:inherit}@media(prefers-color-scheme:dark){body{background:#0d1a2b;color:#e9f1f7}}</style><main><h1>${escapeHtml(title)}</h1><p>${escapeHtml(detail)}</p><p><a href="/">Abrir a Cazia</a></p></main></html>`);
});

// Portão de aprovações do servidor MCP (ChatGPT no modo Agente). Só aceita pedidos locais com o
// token da resposta em andamento; segura a resposta até o usuário decidir na interface.
app.post('/api/agent-gate', async (req, res) => {
  if (!LOOPBACK.test(req.socket.remoteAddress || '') || req.headers['cf-connecting-ip'] || req.headers['x-forwarded-for']) return res.status(403).json({ allow: false });
  res.writeHead(200, { 'Content-Type': 'application/json' });
  res.flushHeaders?.();
  // Espaços mantêm a conexão viva enquanto o usuário decide (JSON aceita espaços antes do objeto).
  const keepAlive = setInterval(() => res.write(' '), 30_000);
  try {
    if (req.body?.action) {
      const result = await callChannel(req.body?.token, String(req.body.action), req.body?.args || {});
      return res.end(JSON.stringify(result));
    }
    const verdict = await askChannel(req.body?.token, String(req.body?.tool || ''), req.body?.args || {});
    res.end(JSON.stringify(verdict));
  } catch (error) {
    res.end(JSON.stringify(req.body?.action ? { error: error.message } : { allow: false, reason: error.message }));
  } finally {
    clearInterval(keepAlive);
  }
});

// ---------- Login ----------
app.post('/api/auth/login', (req, res) => {
  try {
    const { ip, remote } = clientInfo(req);
    res.json(login(req.body?.username, req.body?.password, ip, { remote }));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

// ---------- Cadastro: convite e pedido de acesso (rotas públicas, com limite de tentativas) ----------
// Mensagens genéricas, sem revelar quais usuários existem; o token do convite nunca vai para os registros.
function signupBlocked(req, res, scope, max, windowMs) {
  const { ip } = clientInfo(req);
  if (allowAttempt(scope, ip, max, windowMs)) return false;
  console.warn(`Cadastro: muitas tentativas (${scope}) de ${ip}.`);
  logError({ kind: 'cadastro', message: `Muitas tentativas (${scope === 'invite' ? 'convite' : 'pedido de acesso'}) bloqueadas pelo limite.`, hint: `IP ${ip}` });
  res.status(429).json({ error: 'Muitas tentativas. Aguarde alguns minutos e tente de novo.' });
  return true;
}
function inviteFailure(req, error) {
  if (!error.invalidInvite) return;
  const { ip } = clientInfo(req);
  console.warn(`Cadastro: convite inválido ou expirado usado por ${ip}.`);
  logError({ kind: 'cadastro', message: 'Tentativa com convite inválido, expirado, esgotado ou revogado.', hint: `IP ${ip}` });
}
app.get('/api/signup/config', (_req, res) => res.json({ accessRequests: accessRequestsEnabled() }));
app.get('/api/invites/check', (req, res) => {
  if (signupBlocked(req, res, 'invite', 10, 15 * 60000)) return;
  try { res.json(checkInvite(String(req.query.token || ''))); } catch (error) { inviteFailure(req, error); res.status(error.status || 400).json({ error: error.message }); }
});
app.post('/api/invites/accept', (req, res) => {
  if (signupBlocked(req, res, 'invite', 10, 15 * 60000)) return;
  try {
    const b = req.body || {};
    // Só estes campos: "admin" (ou qualquer permissão) vinda do formulário é ignorada; quem decide é o convite.
    const session = acceptInvite({ token: String(b.token || ''), username: b.username, name: b.name, email: b.email, password: b.password });
    console.log(`Cadastro: conta “${session.user.username}” criada por convite.`);
    res.json(session);
  } catch (error) { inviteFailure(req, error); res.status(error.status || 400).json({ error: error.message }); }
});
app.post('/api/access-requests', (req, res) => {
  if (signupBlocked(req, res, 'request', 3, 86400000)) return;
  try {
    const b = req.body || {};
    const saved = submitAccessRequest({ username: b.username, name: b.name, email: b.email, password: b.password, reason: b.reason, website: b.website, startedAt: b.startedAt });
    if (saved) console.log('Cadastro: novo pedido de acesso aguardando aprovação.');
    res.json({ ok: true, message: 'Pedido enviado. Aguarde a liberação.' });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});

// Daqui em diante, toda rota /api exige um usuário autenticado.
app.use('/api', (req, res, next) => {
  // O agendador chama a própria API pelo endereço local, com um segredo que só existe neste processo.
  const internal = req.headers['x-casa-internal'];
  if (typeof internal === 'string' && Buffer.byteLength(internal) === Buffer.byteLength(INTERNAL_SECRET) && !req.headers['cf-connecting-ip'] && crypto.timingSafeEqual(Buffer.from(String(internal)), Buffer.from(INTERNAL_SECRET)) && req.socket.remoteAddress?.endsWith('127.0.0.1')) {
    const found = loadUsers().find(u => u.username === req.headers['x-casa-user']);
    if (found) { req.user = publicUser(found); req.internal = true; return next(); }
  }
  const user = authenticate(tokenFrom(req));
  if (!user) return res.status(401).json({ error: 'Faça login para continuar.', auth: true });
  req.user = user;
  next();
});

const requireAdmin = (req, res, next) => req.user?.admin ? next() : res.status(403).json({ error: 'Apenas administradores podem alterar as configurações.' });

app.get('/api/auth/me', (req, res) => res.json({ user: req.user }));

// Foto de perfil (a interface já manda reduzida e recortada em quadrado).
app.put('/api/me/avatar', (req, res) => {
  const match = /^data:image\/(jpeg|png|webp);base64,([A-Za-z0-9+/=]+)$/.exec(String(req.body?.image || ''));
  if (!match) return res.status(400).json({ error: 'Envie uma imagem JPG, PNG ou WebP.' });
  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length > 600 * 1024) return res.status(400).json({ error: 'Imagem grande demais (máx. 600 KB).' });
  const magic = { jpeg: [0xff, 0xd8], png: [0x89, 0x50], webp: [0x52, 0x49] }[match[1]];
  if (buffer[0] !== magic[0] || buffer[1] !== magic[1]) return res.status(400).json({ error: 'Arquivo de imagem inválido.' });
  fs.mkdirSync(AVATAR_DIR, { recursive: true });
  const old = avatarFile(req.user.username);
  if (old) fs.rmSync(old, { force: true });
  fs.writeFileSync(path.join(AVATAR_DIR, `${req.user.username}.${match[1] === 'jpeg' ? 'jpg' : match[1]}`), buffer);
  res.json({ user: { ...req.user, avatar: Math.floor(Date.now()) } });
});
// Nome e e-mail da própria conta.
app.put('/api/me/profile', (req, res) => {
  try {
    const patch = {};
    if (req.body?.name !== undefined) patch.name = String(req.body.name);
    if (req.body?.email !== undefined) patch.email = String(req.body.email);
    res.json({ user: updateUser(req.user.username, patch, { actor: req.user.username }) });
  } catch (error) { res.status(error.status || 400).json({ error: error.message }); }
});
app.delete('/api/me/avatar', (req, res) => {
  const old = avatarFile(req.user.username);
  if (old) fs.rmSync(old, { force: true });
  res.json({ user: { ...req.user, avatar: 0 } });
});
app.get('/api/avatars/:username', (req, res) => {
  const name = String(req.params.username || '').toLowerCase();
  const file = /^[a-z0-9][a-z0-9._-]{1,31}$/.test(name) ? avatarFile(name) : '';
  if (!file) return res.status(404).end();
  res.set('Cache-Control', 'private, max-age=31536000, immutable');
  res.set('Content-Security-Policy', "default-src 'none'");
  res.set('X-Content-Type-Options', 'nosniff');
  res.sendFile(file);
});


// ---------- Acesso de qualquer lugar (túnel Cloudflare) ----------
app.get('/api/remote', requireAdmin, (_req, res) => res.json(tunnelState()));
app.post('/api/remote', requireAdmin, (req, res) => {
  const enabled = Boolean(req.body?.enabled);
  saveSettings({ remoteAccess: enabled });
  res.json(enabled ? startTunnel(PORT) : stopTunnel());
});
app.post('/api/auth/logout', (req, res) => { logout(tokenFrom(req)); res.json({ ok: true }); });

// Cada pessoa troca a própria senha; a troca encerra as outras sessões e devolve uma sessão nova para esta.
app.post('/api/auth/password', (req, res) => {
  try {
    changeOwnPassword(req.user.username, req.body?.current, req.body?.next);
    res.json(startSession(req.user.username));
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});

// ---------- Usuários (administradores) ----------
const userRoute = fn => (req, res) => {
  try { res.json(fn(req)); } catch (error) { res.status(error.status || 500).json({ error: error.message }); }
};
const asyncRoute = fn => (req, res) => { Promise.resolve().then(() => fn(req)).then(r => res.json(r), error => res.status(error.status || 500).json({ error: error.message })); };
app.get('/api/users', requireAdmin, userRoute(() => ({ users: listUsersAdmin() })));
app.post('/api/users', requireAdmin, userRoute(req => ({ user: createUser(req.body || {}) })));
app.patch('/api/users/:username', requireAdmin, userRoute(req => ({ user: updateUser(req.params.username, req.body || {}, { actor: req.user.username }) })));
app.delete('/api/users/:username', requireAdmin, userRoute(req => ({ ok: deleteUser(req.params.username, { actor: req.user.username }) })));

// Cadastro (administradores): perfil padrão, convites e pedidos de acesso.
app.get('/api/signup/settings', requireAdmin, userRoute(() => ({ defaults: getNewUserDefaults(), accessRequests: accessRequestsEnabled() })));
app.put('/api/signup/settings', requireAdmin, userRoute(req => {
  const b = req.body || {};
  if (b.defaults) setNewUserDefaults(b.defaults);
  if (b.accessRequests !== undefined) setAccessRequestsEnabled(b.accessRequests);
  return { defaults: getNewUserDefaults(), accessRequests: accessRequestsEnabled() };
}));
/** Endereço para o link do convite: o mesmo por onde o administrador acessa; no computador (ou pelo site), o endereço fixo. */
function inviteBase(req) {
  const origin = String(req.headers.origin || '');
  const host = req.headers.host || '';
  const own = origin && !/github\.io$/i.test(new URL(origin).hostname) ? origin : `${req.headers['x-forwarded-proto'] === 'https' || req.headers['cf-connecting-ip'] ? 'https' : 'http'}://${host}`;
  const local = /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(:\d+)?$/i.test(own) || /github\.io$/i.test(origin);
  if (!local) return own;
  return FIXED_URL || tunnelState().url || own;
}
app.get('/api/invites', requireAdmin, userRoute(() => ({ invites: listInvites() })));
app.post('/api/invites', requireAdmin, userRoute(req => {
  const { invite, token } = createInvite(req.body || {}, { createdBy: req.user.username });
  return { invite, url: `${inviteBase(req)}/?convite=${encodeURIComponent(token)}` };
}));
app.delete('/api/invites/:id', requireAdmin, userRoute(req => ({ invite: revokeInvite(req.params.id) })));
app.get('/api/access-requests', requireAdmin, userRoute(() => ({ requests: listAccessRequests(), enabled: accessRequestsEnabled() })));
app.post('/api/access-requests/:id/approve', requireAdmin, userRoute(req => ({ user: approveAccessRequest(req.params.id, req.body?.profile) })));
app.delete('/api/access-requests/:id', requireAdmin, userRoute(req => ({ ok: rejectAccessRequest(req.params.id) })));

// Limites de uso: cada pessoa vê o próprio consumo; o administrador vê o de todos.
app.get('/api/limits', userRoute(req => ({
  mine: { limits: req.user.admin ? null : req.user.limits || null, used: usageOf(req.user.username) },
  all: req.user.admin ? limitsReport(loadUsers()) : undefined
})));

// ---------- Memória e instruções personalizadas ----------
app.get('/api/memory', userRoute(req => ({ memories: listMemories(req.user.username), prefs: getPrefs(req.user.username) })));
app.post('/api/memory', userRoute(req => ({ memory: addMemory(req.user.username, req.body?.text) })));
app.patch('/api/memory/:id', userRoute(req => ({ memory: updateMemory(req.user.username, req.params.id, req.body || {}) })));
app.delete('/api/memory/:id', userRoute(req => ({ ok: deleteMemory(req.user.username, req.params.id) })));
app.put('/api/prefs', userRoute(req => ({ prefs: setPrefs(req.user.username, req.body || {}) })));

app.get('/api/images/config', userRoute(() => { const c = imageConfig(); return { ready: c.ready, reason: c.reason || '', provider: c.provider?.name || '', model: c.model || '' }; }));

// ---------- Voz neural (síntese de fala) ----------
app.get('/api/tts/config', userRoute(() => { const c = ttsConfig(); return { ready: c.ready, reason: c.reason || '', provider: c.provider?.name || '', model: c.model || '', voice: c.voice || '' }; }));
app.get('/api/tts/voices', (req, res) => { voiceCatalog().then(c => res.json(c)).catch(e => res.status(500).json({ error: e.message })); });
app.post('/api/tts', async (req, res) => {
  try {
    const controller = new AbortController();
    res.on('close', () => { if (!res.writableFinished) controller.abort(); });
    const b = req.body || {};
    const { buffer, mime } = await synthesize(b.text, { engine: String(b.engine || 'auto'), voice: String(b.voice || '').slice(0, 80), style: String(b.style || 'natural').slice(0, 20), signal: controller.signal });
    res.setHeader('Content-Type', mime);
    res.setHeader('Cache-Control', 'no-store');
    res.send(buffer);
  } catch (error) { if (!res.headersSent) res.status(error.status || 500).json({ error: error.message }); }
});

// ---------- PDF dos artefatos (Chrome em segundo plano, sem scripts e sem rede) ----------
const pdfBusy = new Set();
app.get('/api/export/pdf', userRoute(() => ({ available: Boolean(findChrome()) })));
app.post('/api/export/pdf', async (req, res) => {
  const who = req.user.username;
  if (pdfBusy.has(who)) return res.status(429).json({ error: 'Já estou gerando um PDF para você; aguarde.' });
  pdfBusy.add(who);
  try {
    const pdf = await htmlToPdf(String(req.body?.html || ''));
    const name = String(req.body?.filename || 'documento.pdf').replace(/[^\p{L}\p{N} ._-]/gu, '').slice(0, 80) || 'documento.pdf';
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}`);
    res.setHeader('Cache-Control', 'no-store');
    res.send(pdf);
  } catch (error) {
    if ((error.status || 500) >= 500 && error.status !== 501) logError({ kind: 'servidor', user: who, message: `PDF: ${error.message}` });
    res.status(error.status || 500).json({ error: error.message });
  } finally { pdfBusy.delete(who); }
});

// ---------- Uso e custo ----------
app.get('/api/usage', userRoute(req => usageReport(req.user, { days: req.query.days, all: req.query.all === '1' })));
app.get('/api/usage/admin', requireAdmin, userRoute(req => adminUsageReport({ from: req.query.from, to: req.query.to, bucket: req.query.bucket, tz: String(req.query.tz || ''), user: String(req.query.user || '').slice(0, 80) })));
app.put('/api/usage/prices', requireAdmin, userRoute(req => {
  const prices = {};
  for (const [key, value] of Object.entries(req.body?.prices || {})) {
    const input = Number(value?.in), output = Number(value?.out);
    if (/^[^:]*::.+/.test(key) && (input > 0 || output > 0) && input >= 0 && output >= 0 && input < 1e5 && output < 1e5) prices[key] = { in: input || 0, out: output || 0 };
  }
  saveSettings({ modelPrices: prices });
  return { ok: true };
}));

// ---------- Tarefas agendadas ----------
const scheduleRoute = fn => async (req, res) => { try { res.json(await fn(req)); } catch (error) { res.status(error.status || 500).json({ error: error.message }); } };
app.get('/api/schedules', scheduleRoute(req => ({ schedules: listSchedules(req.user.username) })));
app.post('/api/schedules', scheduleRoute(req => ({ schedule: createSchedule(req.user.username, req.body || {}) })));
app.put('/api/schedules/:id', scheduleRoute(req => { const s = updateSchedule(req.user.username, req.params.id, req.body || {}); if (!s) throw Object.assign(new Error('Tarefa não encontrada.'), { status: 404 }); return { schedule: s }; }));
app.delete('/api/schedules/:id', scheduleRoute(req => { if (!deleteSchedule(req.user.username, req.params.id)) throw Object.assign(new Error('Tarefa não encontrada.'), { status: 404 }); return { ok: true }; }));
app.post('/api/schedules/:id/run', scheduleRoute(async req => { const r = await runNow(req.user.username, req.params.id, PORT); if (!r) throw Object.assign(new Error('Tarefa não encontrada.'), { status: 404 }); return r; }));

// ---------- Conectores MCP (só administradores) ----------
/** Endereço de retorno da entrada: o mesmo por onde o administrador está usando a Cazia. */
const connectorCallback = req => `${req.headers['x-forwarded-proto'] === 'https' || req.headers['cf-connecting-ip'] ? 'https' : 'http'}://${req.headers.host}${CONNECTOR_CALLBACK}`;
app.get('/api/connectors', requireAdmin, userRoute(() => ({ connectors: listConnectors() })));
app.get('/api/connectors/catalog', requireAdmin, userRoute(req => ({ services: catalogForUi(), categories: CATEGORIES, callback: connectorCallback(req) })));
app.post('/api/connectors/:id/login', requireAdmin, (req, res) => {
  const callback = connectorCallback(req);
  startConnectorLogin(req.params.id, callback).then(r => res.json(r)).catch(e => res.status(e.status || 500).json({
    error: `${e.message}${e.needsClient && callback.startsWith('http://') ? ' Também pode ser o endereço: alguns serviços só aceitam a Cazia aberta por um endereço https.' : ''}`, needsClient: Boolean(e.needsClient), callback
  }));
});
app.post('/api/connectors/:id/logout', requireAdmin, userRoute(req => ({ connector: logoutConnector(req.params.id) })));
app.post('/api/connectors', requireAdmin, userRoute(req => ({ connector: createConnector(req.body || {}) })));
app.put('/api/connectors/:id', requireAdmin, userRoute(req => ({ connector: updateConnector(req.params.id, req.body || {}) })));
app.delete('/api/connectors/:id', requireAdmin, userRoute(req => ({ ok: deleteConnector(req.params.id) })));
app.post('/api/connectors/:id/test', requireAdmin, (req, res) => { testConnector(req.params.id).then(r => res.json(r)).catch(e => res.status(e.status || 500).json({ error: e.message })); });

// ---------- Skills, assistentes e modelos prontos ----------
app.get('/api/library', userRoute(req => ({ skills: listSkills(req.user.username), assistants: listAssistants(req.user.username), templates: listTemplates(req.user.username) })));
app.post('/api/skills', userRoute(req => ({ skill: createSkill(req.user.username, req.body || {}) })));
app.put('/api/skills/:id', userRoute(req => ({ skill: updateSkill(req.user.username, req.params.id, req.body || {}) })));
app.delete('/api/skills/:id', userRoute(req => ({ ok: deleteSkill(req.user.username, req.params.id) })));
app.post('/api/skills-import', (req, res) => {
  upload.array('files', 20)(req, res, async error => {
    try {
      if (error) throw Object.assign(new Error(error.message), { status: 400 });
      res.json(await importSkills(req.user.username, req.files || []));
    } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
  });
});
// Skills do GitHub (só administrador): prévia primeiro; a instalação baixa de novo e grava só as escolhidas.
app.post('/api/skills-github/preview', requireAdmin, asyncRoute(async req => fetchGithubSkills(req.body?.source)));
app.post('/api/skills-github/install', requireAdmin, asyncRoute(async req => {
  const { repo, skills } = await fetchGithubSkills(req.body?.source);
  const names = new Set((Array.isArray(req.body?.names) ? req.body.names : []).map(String));
  const imported = [];
  const skipped = [];
  for (const s of skills.filter(x => names.has(x.name))) {
    try {
      const existing = listSkills(req.user.username).find(x => x.name === s.name);
      const data = { name: s.name, description: s.description, body: s.body };
      const skill = existing ? updateSkill(req.user.username, existing.id, data) : createSkill(req.user.username, data, `github:${repo.owner}/${repo.name}`);
      imported.push({ name: skill.name, updated: Boolean(existing) });
    } catch (error) { skipped.push({ name: s.name, reason: error.message }); }
  }
  return { imported, skipped };
}));
app.post('/api/assistants', userRoute(req => ({ assistant: createAssistant(req.user.username, req.body || {}) })));
app.put('/api/assistants/:id', userRoute(req => ({ assistant: updateAssistant(req.user.username, req.params.id, req.body || {}) })));
app.delete('/api/assistants/:id', userRoute(req => ({ ok: deleteAssistant(req.user.username, req.params.id) })));
app.post('/api/library/install', userRoute(req => installTemplate(req.user.username, req.body?.kind === 'assistant' ? 'assistant' : 'skill', String(req.body?.id || ''))));

// ---------- Projetos ----------
app.get('/api/projects', userRoute(req => ({ projects: listProjects(req.user.username) })));
app.post('/api/projects', userRoute(req => ({ project: createProject(req.user.username, req.body || {}) })));
app.get('/api/projects/:id', userRoute(req => {
  const project = getProject(req.user.username, req.params.id);
  if (!project) throw Object.assign(new Error('Projeto não encontrado.'), { status: 404 });
  return { project };
}));
app.patch('/api/projects/:id', userRoute(req => ({ project: updateProject(req.user.username, req.params.id, req.body || {}) })));
app.delete('/api/projects/:id', userRoute(req => ({ ok: deleteProject(req.user.username, req.params.id) })));
app.post('/api/projects/:id/files', (req, res, next) => uploadFiles(req, res, next), async (req, res) => {
  try {
    res.json({ project: await addProjectFiles(req.user.username, req.params.id, req.files || []) });
  } catch (error) {
    res.status(error.status || 500).json({ error: error.message });
  }
});
app.delete('/api/projects/:id/files/:stored', userRoute(req => ({ project: removeProjectFile(req.user.username, req.params.id, req.params.stored) })));

// Cada usuário só acessa as próprias conversas; conversas antigas sem dono ficam com os administradores.
function ownChat(req, id = req.params.id) {
  const chat = getChat(id);
  if (!chat) return null;
  const mine = chat.owner ? chat.owner === req.user.username : req.user.admin;
  return mine ? chat : null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_SIZE, files: MAX_FILES },
  // O navegador envia os nomes em UTF-8 (sem isso, acentos viram "Ã§").
  defParamCharset: 'utf8'
});

const wrap = fn => (req, res) => Promise.resolve(fn(req, res)).catch(error => {
  console.error(error);
  if (!error.status || error.status >= 500) logError({ kind: 'servidor', user: req.user?.username, message: error.message, stack: error.stack, route: `${req.method} ${req.route?.path || req.path}` });
  if (!res.headersSent) res.status(error.status || 500).json({ error: error.message || 'Erro interno.' });
  else {
    // Fluxo de eventos já aberto: avisa a interface em vez de encerrar mudo.
    if (String(res.getHeader('Content-Type') || '').startsWith('text/event-stream') && !res.writableEnded) {
      res.write(`data: ${JSON.stringify({ type: 'done', message: { id: `err-${Date.now()}`, role: 'assistant', text: '', error: error.message || 'Erro interno.', createdAt: Date.now() } })}\n\n`);
    }
    res.end();
  }
});

// Login da conta do ChatGPT (via Codex oficial), só para administradores.
// Cada provedor do tipo ChatGPT é uma conta com login próprio (?provider=chatgpt-2 etc.).
const chatgptAccount = req => {
  const id = String(req.query.provider || req.body?.provider || 'chatgpt');
  const provider = getSettings().providers.find(p => p.id === id && p.type === 'chatgpt');
  // Conta recém-adicionada e ainda não salva: nunca cai na conta principal.
  return provider ? provider.id : id === 'chatgpt' ? 'chatgpt' : null;
};
const UNSAVED = 'Salve as configurações antes de entrar nesta conta do ChatGPT.';
// Administradores entram em qualquer conta; cada usuário, só na sua conta particular.
const chatgptAccess = (req, res, next) => {
  if (req.user?.admin) return next();
  const id = String(req.query.provider || req.body?.provider || '');
  const provider = getSettings().providers.find(p => p.id === id && p.type === 'chatgpt');
  return provider?.owner && provider.owner === req.user?.username ? next() : res.status(403).json({ error: 'Esta conta do ChatGPT não é sua.' });
};
app.get('/api/chatgpt', chatgptAccess, wrap(async (req, res) => {
  const account = chatgptAccount(req);
  if (!account) return res.json({ status: { installed: true, loggedIn: false, unsaved: true, method: '' }, login: { status: 'idle' } });
  const login = getLoginState({ account });
  // Login concluído: os modelos desta conta passam a aparecer sem esperar o cache vencer.
  if (login.status === 'done') { clearModelCache(); cancelLogin({ account }); }
  res.json({ status: await loginStatus({ force: req.query.force === '1' || login.status === 'done', account }), login });
}));
app.post('/api/chatgpt/login', chatgptAccess, wrap(async (req, res) => {
  const account = chatgptAccount(req);
  if (!account) return res.status(400).json({ error: UNSAVED });
  clearModelCache();
  res.json({ login: startLogin({ method: req.body?.method === 'browser' ? 'browser' : 'device', account }) });
}));
app.post('/api/chatgpt/cancel', chatgptAccess, (req, res) => {
  const account = chatgptAccount(req);
  res.json({ login: account ? cancelLogin({ account }) : { status: 'idle' } });
});
// Acesso a um provedor: contas particulares só para o dono e os administradores; as demais seguem a lista do usuário.
function canUse(user, providerID) {
  const provider = getSettings().providers.find(p => p.id === providerID);
  if (provider?.owner) return Boolean(user && (user.admin || provider.owner === user.username));
  return canUseProvider(user, providerID);
}

function parseModelKey(value) {
  const [providerID, ...rest] = String(value || '').split('::');
  return { providerID, modelID: rest.join('::') };
}

function findProvider(providerID) {
  const provider = getSettings().providers.find(p => p.id === providerID);
  if (!provider) throw Object.assign(new Error(`Provedor “${providerID}” não está configurado.`), { status: 400 });
  if (!provider.enabled) throw Object.assign(new Error(`O provedor “${provider.name}” está desativado nas configurações.`), { status: 400 });
  return provider;
}

function makeTitle(text, files) {
  const base = String(text || '').replace(/\s+/g, ' ').trim() || (files[0] ? `Arquivo: ${files[0].name}` : 'Nova conversa');
  return base.length > 60 ? `${base.slice(0, 57)}…` : base;
}

// ---------- Status, modelos e configurações ----------

app.get('/api/status', wrap(async (req, res) => {
  const all = await listAllModels({ force: req.query.force === '1' });
  const models = all.models.filter(m => canUse(req.user, m.providerID));
  const providers = all.providers.filter(p => canUse(req.user, p.id));
  const settings = getSettings();
  const health = healthMap();
  const defaultModel = canUse(req.user, parseModelKey(settings.defaultModel).providerID) ? settings.defaultModel : '';
  refreshIntel().catch(() => {});
  const rich = withIntel(models.map(m => (health[m.key] ? { ...m, health: health[m.key] } : m)), providers, settings);
  res.json({ version: VERSION, builtinOrigins: BUILTIN_ORIGINS, models: [...autoModels(), ...rich], providers, defaultModel, favorites: settings.favorites || [], intel: intelStatus(), autoConfig: getAutoConfig(req.user.username), rankingOpts: { subscriptionCost: subscriptionCost(settings) }, quotaHint: recentQuota(), codeAvailable: codeAvailable(req.user), codeSandbox: sandboxKind(), tokenSaver: getTokenSaver(req.user.username), userDefaults: currentUserDefaults() });
}));

// Modelo Automático (preferências de cada usuário) e índice de inteligência.
app.get('/api/token-saver', (req, res) => res.json({ options: TOKEN_OPTIONS, config: getTokenSaver(req.user.username), own: tokenSaverOwn(req.user.username), defaults: currentUserDefaults().tokenSaver }));
app.put('/api/token-saver', (req, res) => res.json({ options: TOKEN_OPTIONS, config: setTokenSaver(req.user.username, req.body || {}), own: tokenSaverOwn(req.user.username), defaults: currentUserDefaults().tokenSaver }));
// Padrões do administrador para todos os usuários (cada um pode mudar o seu).
function currentUserDefaults() {
  const raw = getSettings().userDefaults || {};
  return normalizeUserDefaults({ ...raw, backups: raw.backups ?? getSettings().defaultBackups }, { tokenIds: TOKEN_OPTIONS.map(o => o.id), strategies: Object.keys(STRATEGIES) });
}
app.get('/api/user-defaults', (_req, res) => res.json({ defaults: currentUserDefaults() }));
app.put('/api/user-defaults', requireAdmin, (req, res) => {
  const merged = normalizeUserDefaults({ ...currentUserDefaults(), ...(req.body || {}), tokenSaver: { ...currentUserDefaults().tokenSaver, ...(req.body?.tokenSaver || {}) } }, { tokenIds: TOKEN_OPTIONS.map(o => o.id), strategies: Object.keys(STRATEGIES) });
  saveSettings({ userDefaults: merged });
  res.json({ defaults: merged });
});
app.get('/api/auto-model', (req, res) => res.json({ ...getAutoConfig(req.user.username), strategies: STRATEGIES }));
app.put('/api/auto-model', (req, res) => res.json(setAutoConfig(req.user.username, req.body || {})));
// Modelos de reserva (até 3, em sequência) para quando o modelo escolhido não responde. Sem reservas próprias, vale o padrão do administrador.
const adminBackups = () => cleanBackups(getSettings().userDefaults?.backups ?? getSettings().defaultBackups);
const backupInfo = user => {
  const mine = cleanBackups(getAutoConfig(user.username).backups);
  const defaults = adminBackups();
  return { mine, defaults, effective: effectiveBackups({ mine, defaults }), max: 3 };
};
app.get('/api/backup-models', (req, res) => res.json(backupInfo(req.user)));
app.put('/api/backup-models', (req, res) => {
  if (req.body?.defaults !== undefined) {
    if (!req.user.admin) return res.status(403).json({ error: 'Só o administrador define a reserva padrão.' });
    saveSettings({ userDefaults: { ...currentUserDefaults(), backups: cleanBackups(req.body.defaults) } });
  }
  if (req.body?.mine !== undefined) setAutoConfig(req.user.username, { backups: cleanBackups(req.body.mine) });
  res.json(backupInfo(req.user));
});
/**
 * Cota de cada modelo para o ranking (quem está sem cota vai para o fim). Usa o último resultado de até
 * 5 min e atualiza em segundo plano, sem atrasar a resposta. Sem dado recente, o ranking ignora a cota.
 */
const quotaCache = { at: 0, data: {}, busy: null };
function recentQuota() {
  if (Date.now() - quotaCache.at > 5 * 60000 && !quotaCache.busy) {
    quotaCache.busy = (async () => {
      try {
        const all = await listAllModels({});
        const settings = getSettings();
        quotaCache.data = await quotaFor(all.models, (settings.providers || []).filter(p => p.enabled !== false), settings);
        quotaCache.at = Date.now();
      } catch { /* sem cota, o ranking segue sem ela */ } finally { quotaCache.busy = null; }
    })();
  }
  return Date.now() - quotaCache.at <= 10 * 60000 ? quotaCache.data : {};
}
app.get('/api/auto-model/preview', wrap(async (req, res) => {
  const all = await listAllModels({});
  const settings = getSettings();
  const usable = withIntel(all.models.filter(m => canUse(req.user, m.providerID)), all.providers, settings);
  const config = getAutoConfig(req.user.username);
  const health = healthMap();
  const quota = recentQuota();
  const pick = m => ({ key: m.key, name: m.name, providerName: m.providerName, intel: m.intel, health: health[m.key]?.status || '', quota: quota[m.key]?.percent ?? null });
  res.json({
    ...Object.fromEntries(Object.keys(STRATEGIES).map(id => [id, rankModels(usable, id, { order: config.order, health, quota, settings }).slice(0, 6).map(pick)])),
    _opts: { subscriptionCost: subscriptionCost(settings) }
  });
}));
app.get('/api/models/intel', (_req, res) => res.json(intelStatus()));
// Quanto ainda resta de cada modelo (limites do provedor, cota grátis do OpenRouter, uso da assinatura do ChatGPT).
app.get('/api/models/quota', wrap(async (req, res) => {
  const all = await listAllModels({});
  const settings = getSettings();
  const models = all.models.filter(m => canUse(req.user, m.providerID));
  const providers = (settings.providers || []).filter(p => p.enabled !== false && canUse(req.user, p.id));
  res.json(await quotaFor(models, providers, settings));
}));
app.post('/api/models/intel/refresh', requireAdmin, wrap(async (_req, res) => res.json(await refreshIntel({ force: true }))));
app.put('/api/models/intel/key', requireAdmin, wrap(async (req, res) => {
  const apiKey = String(req.body?.apiKey ?? '').trim();
  const keyRef = String(req.body?.keyRef ?? getSettings().intel?.keyRef ?? 'artificial_analysis.api_key').trim().slice(0, 120);
  if (apiKey.length > 300) return res.status(400).json({ error: 'Chave longa demais.' });
  saveSettings({ intel: { ...(getSettings().intel || {}), ...(req.body?.apiKey !== undefined ? { apiKey } : {}), keyRef } });
  res.json(await refreshIntel({ force: true }));
}));
app.put('/api/models/intel/overrides', requireAdmin, (req, res) => {
  const out = {};
  for (const [key, v] of Object.entries(req.body?.overrides || {})) {
    if (!/^[^:]+::.+/.test(key) || key.startsWith('auto::')) continue;
    const index = Number(v?.index);
    const entry = {};
    if (v?.index !== '' && v?.index !== null && v?.index !== undefined && Number.isFinite(index) && index >= 0 && index <= 100) entry.index = index;
    if (typeof v?.slug === 'string' && /^[a-z0-9._-]{1,120}$/i.test(v.slug)) entry.slug = v.slug;
    if (Object.keys(entry).length) out[key] = entry;
  }
  saveSettings({ modelIntel: out });
  res.json({ ok: true, modelIntel: out });
});

// Teste de todos os modelos (exceto ChatGPT) em segundo plano; o resultado entra no registro de saúde.
// Registro de erros: o administrador consulta, baixa e limpa; qualquer usuário logado envia erros da interface.
app.get('/api/errors', requireAdmin, (req, res) => {
  const limit = Math.min(1000, Math.max(1, Number(req.query.limit) || 300));
  res.json({ ...readErrors({ limit, kind: String(req.query.kind || ''), q: String(req.query.q || '').slice(0, 100) }), summary: summarizeErrors(), file: path.relative(ROOT, ERROR_LOG).startsWith('..') ? ERROR_LOG : path.relative(ROOT, ERROR_LOG) });
});
app.get('/api/errors/download', requireAdmin, (_req, res) => {
  res.setHeader('Content-Type', 'application/x-ndjson; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="cazia-erros.jsonl"');
  res.send(readErrors({ limit: 100000 }).errors.reverse().map(r => JSON.stringify(r)).join('\n'));
});
app.delete('/api/errors', requireAdmin, (_req, res) => { clearErrors(); res.json({ ok: true }); });
const clientErrorBudget = new Map();
app.post('/api/errors/client', (req, res) => {
  const user = req.user?.username || '?';
  const now = Date.now();
  const recent = (clientErrorBudget.get(user) || []).filter(t => now - t < 60000);
  if (recent.length >= 15) return res.status(429).json({ error: 'Muitos erros em pouco tempo.' });
  clientErrorBudget.set(user, [...recent, now]);
  const body = req.body || {};
  logError({ kind: 'interface', user, message: body.message, stack: body.stack, page: body.page, agent: String(req.headers['user-agent'] || '') });
  res.json({ ok: true });
});
app.post('/api/models/test', requireAdmin, wrap(async (_req, res) => { const { models } = await listAllModels({}); res.json(startTest(models)); }));
app.get('/api/models/test', (_req, res) => res.json(testJob() || { running: false }));

app.get('/api/settings', requireAdmin, (_req, res) => res.json(publicSettings()));

app.put('/api/settings', wrap(async (req, res) => {
  // Favoritos podem ser alterados por qualquer usuário; o resto só por administradores.
  if (!req.user.admin) {
    if (Object.keys(req.body || {}).some(key => key !== 'favorites')) return res.status(403).json({ error: 'Apenas administradores podem alterar as configurações.' });
    saveSettings({ favorites: Array.isArray(req.body.favorites) ? req.body.favorites.map(String) : [] });
    return res.json({ ok: true });
  }
  const allowed = ['rankingSubscriptionCost', 'apisFile', 'systemPrompt', 'temperature', 'maxTokens', 'historyLimit', 'defaultModel', 'favorites', 'providers', 'allowedOrigins', 'agentCommands', 'agentNetwork', 'chatCode', 'imageProviderId', 'imageModel', 'ttsProviderId', 'ttsModel', 'ttsVoice'];
  const patch = Object.fromEntries(Object.entries(req.body || {}).filter(([key]) => allowed.includes(key)));
  for (const key of ['imageProviderId', 'imageModel', 'ttsProviderId', 'ttsModel', 'ttsVoice']) if (patch[key] !== undefined) patch[key] = String(patch[key] || '').trim().slice(0, 200);
  if (patch.apisFile) patch.apisFile = path.resolve(String(patch.apisFile).trim());
  for (const key of ['agentCommands', 'agentNetwork', 'chatCode']) if (patch[key] !== undefined) patch[key] = Boolean(patch[key]);
  if (patch.rankingSubscriptionCost !== undefined) {
    const v = Number(patch.rankingSubscriptionCost);
    if (!Number.isFinite(v) || v < 0 || v > 10) return res.status(400).json({ error: 'Custo das assinaturas: um número de 0 a 10 (US$ por milhão de tokens).' });
    patch.rankingSubscriptionCost = v;
  }
  if (patch.allowedOrigins !== undefined) {
    patch.allowedOrigins = (Array.isArray(patch.allowedOrigins) ? patch.allowedOrigins : String(patch.allowedOrigins).split(/[\s,]+/))
      .map(o => String(o).trim().replace(/\/+$/, '')).filter(o => /^https?:\/\/[^/]+$/.test(o));
  }
  const before = getSettings().providers.filter(p => p.type === 'chatgpt' && p.id !== 'chatgpt').map(p => p.id);
  saveSettings(patch);
  if (patch.providers) {
    const kept = new Set(getSettings().providers.map(p => p.id));
    for (const id of before) if (!kept.has(id)) forgetAccount(id);
  }
  if (patch.providers || patch.apisFile) clearModelCache();
  res.json(publicSettings());
}));

app.post('/api/providers/test', requireAdmin, wrap(async (req, res) => {
  const draft = req.body || {};
  const saved = getSettings().providers.find(p => p.id === draft.id) || {};
  const provider = { ...saved, ...draft, apiKey: !draft.apiKey || draft.apiKey === '__keep__' ? saved.apiKey || '' : draft.apiKey };
  provider.baseURL = String(provider.baseURL || '').replace(/\/+$/, '');
  const result = await listProviderModels(provider, { force: true });
  clearModelCache();
  res.json({ ok: result.ok, error: result.error, count: result.models.length, ms: result.ms, sample: result.models.slice(0, 8).map(m => m.id) });
}));

// ---------- Minhas contas: provedores particulares de cada usuário ----------
// Cada usuário conecta a própria conta do ChatGPT ou a própria chave de API. A conta fica com "owner" = usuário:
// só ele (e os administradores, que veem e gerenciam todas) usam os modelos dela.
const MY_LIMIT = 10;
const myPresets = () => PROVIDER_PRESETS.filter(p => p.type !== 'chatgpt' && !p.noKey && !isLocalProvider(p)).map(p => ({ id: p.id, name: p.name, baseURL: p.baseURL, docs: p.docs || '', freeOnly: Boolean(p.freeOnly) }));
const ownProvider = (req, id = req.params.id) => getSettings().providers.find(p => p.id === id && p.owner && (p.owner === req.user.username));
const maskKey = key => (!key ? '' : key.length <= 10 ? '••••' : `${key.slice(0, 5)}…${key.slice(-4)}`);
const myView = p => ({ id: p.id, name: p.name, type: p.type || 'api', baseURL: p.type === 'chatgpt' ? '' : p.baseURL, enabled: p.enabled, freeOnly: Boolean(p.freeOnly), hasKey: Boolean(p.apiKey), keyHint: maskKey(p.apiKey), owner: p.owner });
function checkMyURL(value) {
  let url;
  try { url = new URL(String(value || '').trim()); } catch { throw Object.assign(new Error('Endereço da API inválido.'), { status: 400 }); }
  // Usuários comuns não apontam o servidor para a rede local (só administradores ligam serviços locais).
  if (url.protocol !== 'https:' || isLocalProvider({ baseURL: url.href })) throw Object.assign(new Error('Use um endereço https:// público da API (serviços locais só o administrador configura).'), { status: 400 });
  return url.href.replace(/\/+$/, '');
}
const userSlug = name => String(name || '').toLowerCase().replace(/[^a-z0-9_-]/g, '').slice(0, 20) || 'u';
function saveProviders(list) {
  saveSettings({ providers: list });
  clearModelCache();
}
app.get('/api/my-providers', (req, res) => {
  const all = getSettings().providers;
  res.json({
    providers: all.filter(p => p.owner === req.user.username).map(myView),
    // O administrador vê também as contas particulares de todos os usuários.
    others: req.user.admin ? all.filter(p => p.owner && p.owner !== req.user.username).map(myView) : [],
    presets: myPresets(), limit: MY_LIMIT, chatgptAvailable: codexInstalled()
  });
});
app.post('/api/my-providers', wrap(async (req, res) => {
  const body = req.body || {};
  const all = getSettings().providers;
  if (!req.user.admin && req.user.ownAccounts === false) return res.status(403).json({ error: 'Seu usuário não pode conectar contas próprias. Peça ao administrador.' });
  if (all.filter(p => p.owner === req.user.username).length >= MY_LIMIT) return res.status(400).json({ error: `Limite de ${MY_LIMIT} contas particulares.` });
  const id = `u-${userSlug(req.user.username)}-${Math.random().toString(36).slice(2, 8)}`;
  const who = req.user.name || req.user.username;
  let provider;
  if (body.kind === 'chatgpt') {
    provider = { id, name: String(body.name || `ChatGPT de ${who}`).trim().slice(0, 60), baseURL: 'chatgpt://conta', type: 'chatgpt', apiKey: '', keyRef: '', enabled: true, owner: req.user.username };
  } else {
    const preset = myPresets().find(p => p.id === body.preset);
    const baseURL = preset ? preset.baseURL : checkMyURL(body.baseURL);
    const apiKey = String(body.apiKey || '').trim();
    if (!apiKey) return res.status(400).json({ error: 'Cole a chave da API.' });
    const full = PROVIDER_PRESETS.find(p => p.id === preset?.id);
    provider = { id, name: String(body.name || `${preset?.name || 'API'} de ${who}`).trim().slice(0, 60), baseURL, apiKey, keyRef: '', enabled: true, freeOnly: Boolean(body.freeOnly ?? preset?.freeOnly), headers: full?.headers || {}, owner: req.user.username };
    const test = await listProviderModels(provider, { force: true });
    if (!test.ok) return res.status(400).json({ error: `A API não respondeu com essa chave: ${test.error || 'erro desconhecido'}` });
  }
  saveProviders([...all, provider]);
  res.json({ provider: myView(getSettings().providers.find(p => p.id === id)) });
}));
app.put('/api/my-providers/:id', wrap(async (req, res) => {
  const current = ownProvider(req) || (req.user.admin ? getSettings().providers.find(p => p.id === req.params.id && p.owner) : null);
  if (!current) return res.status(404).json({ error: 'Conta não encontrada.' });
  const body = req.body || {};
  const next = { ...current };
  if (body.name !== undefined) next.name = String(body.name).trim().slice(0, 60) || current.name;
  if (body.enabled !== undefined) next.enabled = Boolean(body.enabled);
  if (current.type !== 'chatgpt') {
    if (body.freeOnly !== undefined) next.freeOnly = Boolean(body.freeOnly);
    if (body.baseURL !== undefined && body.baseURL !== current.baseURL) next.baseURL = req.user.admin ? String(body.baseURL).trim().replace(/\/+$/, '') : checkMyURL(body.baseURL);
    if (body.apiKey) next.apiKey = String(body.apiKey).trim();
    if (body.apiKey || body.baseURL !== undefined) {
      const test = await listProviderModels(next, { force: true });
      if (!test.ok) return res.status(400).json({ error: `A API não respondeu: ${test.error || 'erro desconhecido'}` });
    }
  }
  saveProviders(getSettings().providers.map(p => (p.id === current.id ? next : p)));
  res.json({ provider: myView(getSettings().providers.find(p => p.id === current.id)) });
}));
app.delete('/api/my-providers/:id', (req, res) => {
  const current = ownProvider(req) || (req.user.admin ? getSettings().providers.find(p => p.id === req.params.id && p.owner) : null);
  if (!current) return res.status(404).json({ error: 'Conta não encontrada.' });
  saveProviders(getSettings().providers.filter(p => p.id !== current.id));
  if (current.type === 'chatgpt') forgetAccount(current.id);
  res.json({ ok: true });
});

// ---------- Conversas ----------

/** Apaga a conversa e tudo o que era só dela (anexos, pasta de trabalho, checkpoints e pasta de referência enviada). */
function dropChat(id) {
  stopRun(id);
  deleteChat(id);
  removeWorkspace(id);
  removeCheckpoints(id);
  removeRefDir(id);
}
/** Conversas temporárias: apaga as paradas e as pastas que sobraram de quando o programa fechou. */
function sweepTemporary() {
  for (const id of staleTemporaryChats()) if (!getRun(id)) dropChat(id);
  for (const dir of [UPLOADS_DIR, WORKSPACES_DIR, CHECKPOINTS_DIR, REFS_DIR]) {
    let names = [];
    try { names = fs.readdirSync(dir); } catch { continue; }
    for (const name of names) if (isTemporaryId(name) && !temporaryExists(name)) { try { fs.rmSync(path.join(dir, name), { recursive: true, force: true }); } catch { /* fica para a próxima limpeza */ } }
  }
}

app.get('/api/chats', (req, res) => {
  const q = String(req.query.q || '').trim().slice(0, 100);
  res.json({
    chats: listChats(req.user, {
      archived: req.query.archived === '1',
      projectId: typeof req.query.project === 'string' ? req.query.project : undefined,
      tag: typeof req.query.tag === 'string' && req.query.tag ? req.query.tag : undefined,
      q: q || undefined
    }),
    tags: listTags(req.user)
  });
});

app.post('/api/chats', (req, res) => {
  const projectId = String(req.body?.projectId || '');
  if (projectId && !getProject(req.user.username, projectId)) return res.status(400).json({ error: 'Projeto não encontrado.' });
  const assistantId = String(req.body?.assistantId || '');
  if (assistantId && !getAssistant(req.user.username, assistantId)) return res.status(400).json({ error: 'Assistente não encontrado.' });
  const temporary = req.body?.temporary === true;
  if (temporary) for (const id of staleTemporaryChats({ owner: req.user.username, keep: 9 })) dropChat(id);
  const chat = createChat(String(req.body?.title || 'Nova conversa').slice(0, 100), req.user.username, { ...(temporary ? { temporary: true } : {}), ...(projectId ? { projectId } : {}), ...(assistantId ? { assistantId } : {}) });
  res.json({ chat });
});

// Todos os artefatos criados nas conversas do usuário (barra lateral → Artefatos).
/** Word, Excel e PDF prontos da conversa (os cartões da resposta), só os que ainda estão na pasta. */
function finishedDocuments(req, chat, summary) {
  const latest = new Map();
  for (const m of chat.messages) for (const doc of m.documents || []) latest.set(doc.path, m.createdAt || 0);
  if (!latest.size || (chat.mode === 'work' && !req.user.work) || (chat.mode === 'agent' && !req.user.agent)) return [];
  const { root } = agentRoot(chat);
  return [...latest].flatMap(([rel, at]) => {
    try {
      const stat = fs.statSync(resolvePath(root, rel));
      if (!stat.isFile()) return [];
      return [{ chatId: chat.id, chatTitle: chat.title || summary.title, projectId: summary.projectId || '', archived: summary.archived, id: `arquivo:${rel}`, path: rel, type: 'arquivo', typeLabel: 'Arquivo', title: path.basename(rel), versions: 1, at: at || stat.mtimeMs, preview: '' }];
    } catch { return []; }
  });
}
app.get('/api/artifacts', (req, res) => {
  const items = [];
  for (const summary of listChats(req.user, { archived: 'all' })) {
    const chat = getChat(summary.id);
    if (!chat?.messages) continue;
    items.push(...finishedDocuments(req, chat, summary));
    if (!chat.messages.some(m => m.role === 'assistant' && /rtefato|rtifact/.test(m.text || ''))) continue;
    for (const a of extractArtifacts(chat.messages, chat.artifactEdits || {})) {
      const last = a.versions[a.versions.length - 1] || {};
      items.push({
        chatId: chat.id, chatTitle: chat.title || summary.title, projectId: summary.projectId || '', archived: summary.archived,
        id: a.id, type: a.type, typeLabel: ARTIFACT_TYPES[a.type]?.label || a.type, title: a.title,
        versions: a.versions.length, at: Math.max(...a.versions.map(v => v.at || 0), 0) || summary.updatedAt,
        preview: String(last.content || '').replace(/\s+/g, ' ').slice(0, 140)
      });
    }
  }
  items.sort((a, b) => b.at - a.at);
  res.json({ artifacts: items.slice(0, 500) });
});

app.get('/api/chats/:id', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const running = Boolean(getRun(chat.id));
  // A cópia de segurança do andamento só interessa se a resposta não estiver mais em curso.
  res.json({ chat: running && chat.messages.at(-1)?.partial ? { ...chat, messages: chat.messages.slice(0, -1) } : chat, running });
});

app.patch('/api/chats/:id', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  if (typeof req.body?.title === 'string') {
    const title = req.body.title.trim().slice(0, 100);
    if (!title) return res.status(400).json({ error: 'O título não pode ficar vazio.' });
    chat.title = title;
  }
  if (typeof req.body?.pinned === 'boolean') chat.pinned = req.body.pinned;
  if (typeof req.body?.archived === 'boolean') chat.archived = req.body.archived;
  if (typeof req.body?.projectId === 'string') {
    if (req.body.projectId && !getProject(req.user.username, req.body.projectId)) return res.status(400).json({ error: 'Projeto não encontrado.' });
    chat.projectId = req.body.projectId;
  }
  if (typeof req.body?.assistantId === 'string') {
    if (req.body.assistantId && !getAssistant(req.user.username, req.body.assistantId)) return res.status(400).json({ error: 'Assistente não encontrado.' });
    chat.assistantId = req.body.assistantId;
  }
  if (Array.isArray(req.body?.tags)) {
    chat.tags = [...new Set(req.body.tags.map(t => String(t).trim().replace(/\s+/g, ' ').slice(0, 30)).filter(Boolean))].slice(0, 10);
  }
  if (req.body?.artifactEdits && typeof req.body.artifactEdits === 'object') chat.artifactEdits = sanitizeEdits(req.body.artifactEdits);
  // Fixar, arquivar, etiquetar e mover para projeto não mudam a ordem por data.
  saveChat(chat, { touch: typeof req.body?.title === 'string' });
  res.json({ ok: true, chat: { id: chat.id, title: chat.title, pinned: Boolean(chat.pinned), archived: Boolean(chat.archived), projectId: chat.projectId || '', tags: chat.tags || [], assistantId: chat.assistantId || '' } });
});

// Ramifica: nova conversa com as mensagens até a indicada (inclusive), para seguir por outro caminho.
app.post('/api/chats/:id/branch', wrap(async (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  if (chat.temporary) return res.status(400).json({ error: 'Conversa temporária não pode ser ramificada.' });
  const index = chat.messages.findIndex(m => m.id === req.body?.messageId);
  if (index < 0) return res.status(404).json({ error: 'Mensagem não encontrada.' });
  const title = `${chat.title.replace(/ \(ramificação\)$/, '')} (ramificação)`.slice(0, 100);
  const copy = createChat(title, req.user.username, {
    projectId: chat.projectId || '', assistantId: chat.assistantId || '', tags: chat.tags || [], mode: 'chat', model: chat.model || '',
    messages: structuredClone(chat.messages.slice(0, index + 1)),
    artifactEdits: structuredClone(chat.artifactEdits || {})
  });
  // Anexos da conversa original também ficam disponíveis na cópia.
  const source = path.join(UPLOADS_DIR, chat.id);
  if (fs.existsSync(source)) fs.cpSync(source, path.join(UPLOADS_DIR, copy.id), { recursive: true });
  res.json({ chat: { id: copy.id, title: copy.title } });
}));

// Define qual versão de uma resposta refeita fica valendo (as outras continuam guardadas).
app.post('/api/chats/:id/messages/:messageId/version', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const message = chat.messages.find(m => m.id === req.params.messageId);
  const versions = message?.versions;
  const index = Number(req.body?.index);
  if (!message || !Array.isArray(versions) || !Number.isInteger(index) || !versions[index]) return res.status(404).json({ error: 'Versão não encontrada.' });
  const { versions: _own, ...current } = message;
  const chosen = versions[index];
  const rest = versions.filter((_, i) => i !== index);
  const swapped = { ...chosen, versions: [...rest, current] };
  chat.messages[chat.messages.indexOf(message)] = swapped;
  saveChat(chat, { touch: false });
  res.json({ message: swapped });
});

app.delete('/api/chats/:id', (req, res) => {
  if (!ownChat(req)) return res.status(404).json({ error: 'Conversa não encontrada.' });
  dropChat(req.params.id);
  res.json({ ok: true });
});

// Google Drive: baixa um arquivo compartilhado por link e devolve ao navegador, que o anexa à mensagem.
app.post('/api/drive/link', (req, res) => {
  downloadDriveLink(req.body?.url).then(file => {
    res.setHeader('Content-Type', 'application/octet-stream');
    res.setHeader('X-File-Name', encodeURIComponent(file.name));
    res.setHeader('X-File-Type', file.type);
    res.end(file.buffer);
  }).catch(error => res.status(error.status || 500).json({ error: error.message }));
});
// Configuração do seletor do Google Drive (cada usuário entra com a própria conta do Google, no navegador).
app.get('/api/drive/config', (_req, res) => {
  const g = getSettings().googleDrive || {};
  res.json({ clientId: g.clientId || '', apiKey: g.apiKey || '', appId: g.appId || '', enabled: Boolean(g.clientId && g.apiKey) });
});
app.put('/api/drive/config', requireAdmin, (req, res) => {
  const clean = v => String(v || '').trim().slice(0, 200);
  const googleDrive = { clientId: clean(req.body?.clientId), apiKey: clean(req.body?.apiKey), appId: clean(req.body?.appId) };
  if (googleDrive.clientId && !/\.apps\.googleusercontent\.com$/.test(googleDrive.clientId)) return res.status(400).json({ error: 'O ID do cliente termina em .apps.googleusercontent.com.' });
  saveSettings({ googleDrive });
  res.json({ ...googleDrive, enabled: Boolean(googleDrive.clientId && googleDrive.apiKey) });
});

// Pasta de referência (Trabalho, Programador, Agente): arquivos citados com @nome na mensagem.
const refUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: REF_LIMITS.fileBytes, files: REF_LIMITS.files }, defParamCharset: 'utf8' });
app.get('/api/chats/:id/ref', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const root = refRoot(chat);
  // Sugestões do @: também os arquivos da pasta do Agente/Trabalho e os anexos já enviados.
  const workspace = (chat.mode === 'agent' ? req.user.agent : chat.mode === 'work' && req.user.work) ? listRefFiles(agentRoot(chat).root, 1000) : [];
  const attached = [...new Set(chat.messages.flatMap(m => (m.files || []).map(f => f.name)))].slice(-100);
  const attachedFiles = chat.messages.flatMap(m => (m.files || []).filter(f => f.stored).map(f => ({ name: f.name, stored: f.stored, size: f.size || 0 }))).slice(-100);
  res.json({ folder: refInfo(chat), files: root ? listRefFiles(root) : [], workspace, attached, attachedFiles });
});
// Abrir/baixar um arquivo da pasta de referência (só leitura).
app.get('/api/chats/:id/ref/file', wrap(async (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const root = refRoot(chat);
  if (!root) return res.status(404).json({ error: 'Esta conversa não tem pasta de referência.' });
  const rel = String(req.query.path || '');
  const target = path.resolve(root, rel);
  let real;
  try { real = fs.realpathSync(target); } catch { return res.status(404).json({ error: 'Arquivo não encontrado.' }); }
  if (!target.startsWith(root + path.sep) || !real.startsWith(root + path.sep) || !fs.statSync(real).isFile()) return res.status(404).json({ error: 'Arquivo não encontrado.' });
  if (req.query.preview === '1') {
    const size = fs.statSync(real).size;
    const text = await readRefFile(root, rel).catch(e => `[${e.message}]`);
    return res.json({ path: rel, size, text: text.slice(0, 400_000), truncated: text.length > 400_000 });
  }
  if (req.query.download === '1') res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(real))}`);
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const ext = path.extname(real).toLowerCase();
  if (ext === '.pdf') res.setHeader('Content-Type', 'application/pdf');
  else if (!['.png', '.jpg', '.jpeg', '.gif', '.webp'].includes(ext)) res.setHeader('Content-Type', 'application/octet-stream');
  if (ext !== '.pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; sandbox");
  res.sendFile(real);
}));
// Visualizador de arquivos ("abrir como artefato"): devolve o tipo e o conteúdo para mostrar na interface.
// src = out (pasta de trabalho/saída), ref (pasta de referência) ou upload (anexo, path = nome guardado).
const VIEW_IMAGE = /\.(png|jpe?g|gif|webp|bmp|ico)$/i;
const VIEW_SHEET = /\.(xlsx|xlsm|xls|ods)$/i;
const VIEW_DOC = /\.(docx?|docm|dotx|odt|rtf|pptx?|odp)$/i;
const VIEW_TEXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|ya?ml|toml|ini|cfg|log|html?|svg|css|scss|js|jsx|mjs|cjs|ts|tsx|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sh|zsh|bash|sql|r|tex|bib|srt|vtt|vue|svelte|dart|lua|pl)$/i;
/** Arquivo pedido pelo visualizador: src = out (pasta de trabalho), ref (referência) ou upload (anexo). */
function viewTarget(req, res) {
  const chat = ownChat(req);
  if (!chat) { res.status(404).json({ error: 'Conversa não encontrada.' }); return null; }
  const src = String(req.query.src || 'out');
  const rel = String(req.query.path || '');
  let file;
  let name = path.basename(rel);
  let rawUrl;
  const enc = encodeURIComponent(rel);
  if (src === 'upload') {
    file = uploadPath(chat.id, rel);
    const meta = chat.messages.flatMap(m => m.files || []).find(f => f.stored === rel);
    name = meta?.name || name;
    rawUrl = `/chats/${chat.id}/files/${enc}`;
  } else if (src === 'ref') {
    const root = refRoot(chat);
    if (!root) { res.status(404).json({ error: 'Esta conversa não tem pasta de referência.' }); return null; }
    const target = path.resolve(root, rel);
    try { file = fs.realpathSync(target); } catch { file = null; }
    if (!file || !target.startsWith(root + path.sep) || !file.startsWith(root + path.sep)) { res.status(404).json({ error: 'Arquivo não encontrado.' }); return null; }
    rawUrl = `/chats/${chat.id}/ref/file?path=${enc}`;
  } else {
    const root = ownWorkspace(req, res, { read: true });
    if (!root) return null;
    try { file = resolvePath(root, rel); } catch (error) { res.status(400).json({ error: error.message }); return null; }
    rawUrl = `/chats/${chat.id}/workspace/file?path=${enc}`;
  }
  if (!file || !fs.existsSync(file) || !fs.statSync(file).isFile()) { res.status(404).json({ error: 'Arquivo não encontrado.' }); return null; }
  return { chat, src, rel, file, name, rawUrl };
}
app.get('/api/chats/:id/view', wrap(async (req, res) => {
  const target = viewTarget(req, res);
  if (!target) return;
  const { chat, src, rel, file, name, rawUrl } = target;
  const size = fs.statSync(file).size;
  const base = { name, size, rawUrl, downloadUrl: src === 'upload' ? rawUrl : `${rawUrl}&download=1` };
  const MAX = 400_000;
  if (VIEW_IMAGE.test(name)) return res.json({ ...base, kind: 'image' });
  if (/\.pdf$/i.test(name)) return res.json({ ...base, kind: 'pdf' });
  if (/\.(mp3|wav|ogg|m4a|aac|flac)$/i.test(name)) return res.json({ ...base, kind: 'audio' });
  if (/\.(mp4|webm|mov)$/i.test(name)) return res.json({ ...base, kind: 'video' });
  // Word: a tela desenha o próprio arquivo. O texto (text=1) fica de reserva para quando ele não abre.
  if (/\.(docx|docm|dotx)$/i.test(name) && req.query.text !== '1' && size <= 80 * 1024 * 1024) return res.json({ ...base, kind: 'word' });
  if (size > 25 * 1024 * 1024) return res.json({ ...base, kind: 'other', note: 'Arquivo grande demais para mostrar aqui.' });
  const buffer = fs.readFileSync(file);
  if (VIEW_SHEET.test(name)) {
    try {
      const XLSX = await import('xlsx');
      const lib = XLSX.default?.read ? XLSX.default : XLSX;
      const book = lib.read(buffer, { type: 'buffer' });
      const sheets = book.SheetNames.slice(0, 20).map(sheetName => {
        const rows = lib.utils.sheet_to_json(book.Sheets[sheetName], { header: 1, raw: false, defval: '' });
        return { name: sheetName, rows: rows.slice(0, 1000).map(r => r.slice(0, 60).map(c => String(c ?? ''))), total: rows.length };
      });
      return res.json({ ...base, kind: 'sheet', sheets });
    } catch (error) { return res.json({ ...base, kind: 'other', note: `Não consegui abrir a planilha (${error.message}).` }); }
  }
  if (/\.pptx$/i.test(name)) {
    try {
      const { renderPptx } = await import('./lib/pptxRender.js');
      const deck = await renderPptx(buffer);
      return res.json({ ...base, kind: 'pptx', deck, editable: src === 'out', path: rel });
    } catch { /* cai no texto simples abaixo */ }
  }
  if (VIEW_DOC.test(name)) {
    let text = '';
    if (src === 'upload') { try { text = fs.readFileSync(`${file}.txt`, 'utf8'); } catch { /* sem texto extraído */ } }
    if (!text) { const out = await extractDocumentText(buffer, name, '', { maxChars: MAX }); text = out.text || ''; if (!text) return res.json({ ...base, kind: 'other', note: out.note || 'Documento sem texto.' }); }
    return res.json({ ...base, kind: 'document', text: text.slice(0, MAX), truncated: text.length > MAX });
  }
  if (VIEW_TEXT.test(name) || !/\.[^.]+$/.test(name) || !buffer.subarray(0, 8000).includes(0)) {
    if (buffer.subarray(0, 8000).includes(0)) return res.json({ ...base, kind: 'other' });
    const text = buffer.subarray(0, MAX).toString('utf8');
    const ext = (/\.([^.]+)$/.exec(name)?.[1] || '').toLowerCase();
    const kind = ['html', 'htm'].includes(ext) ? 'html' : ext === 'svg' ? 'svg' : ['md', 'markdown'].includes(ext) ? 'markdown' : ['csv', 'tsv'].includes(ext) ? 'csv' : 'code';
    // Capítulo de apostila: os quadros (:::) e as figuras em código viram texto comum, sem marcações cruas.
    const chapter = kind === 'markdown' && /^\s*(?::{3,}\s*\p{L}|(?:`{3,}|~{3,})\s*figura\b)/mu.test(text);
    return res.json({ ...base, kind, ext, text: chapter ? (await import('./lib/richDocx.js')).flattenDocument(text) : text, truncated: size > MAX });
  }
  res.json({ ...base, kind: 'other' });
}));
// Edição de textos de uma apresentação .pptx da pasta de trabalho (grava no próprio arquivo).
app.put('/api/chats/:id/pptx', wrap(async (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  let file;
  try { file = resolvePath(root, String(req.body?.path || '')); } catch (error) { return res.status(400).json({ error: error.message }); }
  if (!/\.pptx$/i.test(file) || !fs.existsSync(file)) return res.status(404).json({ error: 'Apresentação não encontrada.' });
  const edits = Array.isArray(req.body?.edits) ? req.body.edits.slice(0, 5000) : [];
  if (!edits.length) return res.json({ ok: true });
  const { savePptxEdits, renderPptx } = await import('./lib/pptxRender.js');
  let out;
  try { out = await savePptxEdits(fs.readFileSync(file), edits); } catch (error) { return res.status(400).json({ error: error.message }); }
  const tmp = `${file}.cazia-tmp`;
  fs.writeFileSync(tmp, out);
  fs.renameSync(tmp, file);
  res.json({ ok: true, deck: await renderPptx(out), size: out.length });
}));
// Conversão para baixar em outros formatos (PDF, ODP, DOCX, ODT): usa o LibreOffice quando existe
// no computador (fica igual ao original); senão, monta o arquivo a partir do texto dos slides.
const SOFFICE = ['/Applications/LibreOffice.app/Contents/MacOS/soffice', '/usr/bin/soffice', '/usr/bin/libreoffice', '/usr/local/bin/soffice', '/opt/homebrew/bin/soffice', '/snap/bin/libreoffice'].find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } });
const CONVERT_TO = { pdf: 'application/pdf', odp: 'application/vnd.oasis.opendocument.presentation', docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', odt: 'application/vnd.oasis.opendocument.text', pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation' };
app.get('/api/chats/:id/convert', wrap(async (req, res) => {
  const to = String(req.query.to || '').toLowerCase();
  if (!CONVERT_TO[to]) return res.status(400).json({ error: 'Formato não suportado.' });
  const target = viewTarget(req, res);
  if (!target) return;
  const { file, name } = target;
  if (!/\.(pptx|odp|docx|odt)$/i.test(name)) return res.status(400).json({ error: 'Só apresentações e documentos podem ser convertidos.' });
  const outName = `${name.replace(/\.[^.]+$/, '')}.${to}`;
  let buffer = null;
  // Texto: Word/Writer a partir de apresentação ficam melhores pelo texto dos slides.
  const textOnly = ['docx', 'odt'].includes(to) && /\.(pptx|odp)$/i.test(name);
  if (SOFFICE && !textOnly) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-conv-'));
    try {
      const { execFile } = await import('node:child_process');
      await new Promise((resolve, reject) => execFile(SOFFICE, ['--headless', '--norestore', `-env:UserInstallation=file://${dir}/perfil`, '--convert-to', to, '--outdir', dir, file], { timeout: 120000 }, err => (err ? reject(err) : resolve())));
      const made = fs.readdirSync(dir).find(f => f.toLowerCase().endsWith(`.${to}`));
      if (made) buffer = fs.readFileSync(path.join(dir, made));
    } catch { /* usa o caminho pelo texto */ } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  }
  if (!buffer) {
    let markdown = '';
    if (/\.pptx$/i.test(name)) {
      const { pptxToSlides } = await import('./lib/pptxImport.js');
      markdown = (await pptxToSlides(fs.readFileSync(file), { name, imageBudget: 0 })).content;
    } else {
      const out = await extractDocumentText(fs.readFileSync(file), name, '', { maxChars: 400000 });
      markdown = out.text || '';
    }
    if (to === 'pptx' && /\.pptx$/i.test(name)) buffer = fs.readFileSync(file);
    else {
      const { OfficeParser } = await import('officeparser');
      const ast = await OfficeParser.parseOffice(Buffer.from(markdown || ' ', 'utf8'), { fileType: 'md' });
      const { value } = await ast.to(to, to === 'pdf' ? { pdfConfig: { engine: 'native' } } : undefined);
      buffer = Buffer.from(value);
    }
  }
  res.setHeader('Content-Type', CONVERT_TO[to]);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(outName)}`);
  res.send(buffer);
}));
app.put('/api/chats/:id/ref', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  try {
    if (req.body?.path) {
      if (!req.user.admin) return res.status(403).json({ error: 'Só administradores usam pastas do computador; envie a pasta pelo navegador.' });
      clearRef(chat);
      chat.refFolder = setLocalRef(req.body.path);
    } else clearRef(chat);
  } catch (error) { return res.status(400).json({ error: error.message }); }
  saveChat(chat, { touch: false });
  const root = refRoot(chat);
  res.json({ folder: refInfo(chat), files: root ? listRefFiles(root) : [] });
});
app.post('/api/chats/:id/ref-upload', (req, res) => {
  refUpload.array('files', REF_LIMITS.files)(req, res, error => {
    try {
      if (error) throw Object.assign(new Error(error.code === 'LIMIT_FILE_SIZE' ? 'Um arquivo passa de 25 MB.' : error.code === 'LIMIT_FILE_COUNT' ? `Arquivos demais (limite: ${REF_LIMITS.files}).` : error.message), { status: 400 });
      const chat = ownChat(req);
      if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
      let paths = [];
      try { paths = JSON.parse(req.body?.paths || '[]'); } catch { /* sem caminhos */ }
      const append = req.body?.append === '1';
      if (append && chat.refFolder?.kind === 'local') throw Object.assign(new Error('A referência é uma pasta do computador: coloque os arquivos nela ou troque por uma pasta enviada.'), { status: 400 });
      const saved = saveUploadedFolder(chat.id, req.files || [], paths, req.body?.name, { append: append && Boolean(chat.refFolder) });
      chat.refFolder = append && chat.refFolder ? chat.refFolder : saved;
      saveChat(chat, { touch: false });
      const root = refRoot(chat);
      res.json({ folder: refInfo(chat), files: root ? listRefFiles(root) : [] });
    } catch (err) { res.status(err.status || 500).json({ error: err.message }); }
  });
});

// ---------- Pasta de trabalho (modo Agente) ----------
function ownWorkspace(req, res, { read = false } = {}) {
  const chat = ownChat(req);
  if (!chat) { res.status(404).json({ error: 'Conversa não encontrada.' }); return null; }
  // Conversas de Chat com "Executar código": só leitura dos arquivos (gráficos) da própria conversa.
  if (read && !['agent', 'work'].includes(chat.mode)) return workspaceDir(chat.id);
  if (!(chat.mode === 'work' ? req.user.work : req.user.agent)) { res.status(403).json({ error: `Seu usuário não tem o modo ${chat.mode === 'work' ? 'Trabalho' : 'Agente'} liberado (peça ao administrador em Configurações → Usuários).` }); return null; }
  return agentRoot(chat).root;
}

app.get('/api/chats/:id/workspace', (req, res) => {
  const root = ownWorkspace(req, res, { read: true });
  if (!root) return;
  const tree = listTree(root, '.', { depth: 8, limit: 3000 });
  const chat = getChat(req.params.id);
  const { linked } = agentRoot(chat);
  res.json({ ...tree, agentMode: ['agent', 'work'].includes(chat.mode), linked: linked && ['agent', 'work'].includes(chat.mode), folder: linked ? root : null, folderName: linked ? path.basename(root) : null, hasAgentsMd: fs.existsSync(path.join(root, AGENTS_FILE)), sandbox: sandboxAvailable(), commands: getSettings().agentCommands !== false, network: getSettings().agentNetwork !== false });
});

// Executar código no Chat: precisa do sandbox (macOS ou bubblewrap no Linux), do Python da Cazia,
// da opção ligada e da permissão do usuário.
const codeAvailable = (user = null) => getSettings().chatCode !== false && sandboxAvailable() && Boolean(analysisPython()) && (!user || user.code !== false);

// Botão Executar nos blocos de código das respostas: roda Python ou JavaScript na pasta da conversa,
// isolado e sem internet. Um por usuário de cada vez.
const runningCode = new Set();
app.post('/api/chats/:id/run', wrap(async (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  if (!codeAvailable(req.user)) return res.status(403).json({ error: req.user.code === false ? 'Seu usuário não pode executar código (peça ao administrador).' : 'Executar código não está disponível neste servidor.' });
  const lang = { python: 'python', py: 'python', python3: 'python', javascript: 'javascript', js: 'javascript', node: 'javascript', mjs: 'javascript' }[String(req.body?.language || '').toLowerCase()];
  if (!lang) return res.status(400).json({ error: 'Só dá para executar Python ou JavaScript.' });
  if (runningCode.has(req.user.username)) return res.status(429).json({ error: 'Já há um código seu rodando. Aguarde terminar.' });
  runningCode.add(req.user.username);
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableEnded) controller.abort(); });
  try {
    const root = workspaceDir(chat.id);
    fs.mkdirSync(root, { recursive: true });
    const { r, created } = await runCodeFile(root, lang, req.body?.code, { timeout: 60, scratch: root, signal: controller.signal });
    res.json({ exitCode: r.code, timedOut: r.timedOut, ms: r.ms, stdout: r.stdout.slice(-20_000), stderr: r.stderr.slice(-8_000), files: created.slice(0, 50) });
  } catch (error) {
    res.status(400).json({ error: error.message });
  } finally { runningCode.delete(req.user.username); }
}));


// Aprovação de uma ação do agente (Permitir / Permitir sempre nesta resposta / Negar).
app.post('/api/chats/:id/approvals/:approvalId', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const ok = resolveApproval({ chatId: chat.id, id: req.params.approvalId, decision: String(req.body?.decision || ''), username: req.user.username });
  if (!ok) return res.status(404).json({ error: 'Esta aprovação já foi respondida ou expirou.' });
  res.json({ ok: true });
});

// Programador → "Aplicar na pasta": compara (dryRun) ou grava os arquivos de uma resposta, com checkpoint antes.
app.post('/api/chats/:id/workspace/apply', (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  if (getRun(req.params.id)) return res.status(409).json({ error: 'Aguarde o Agente terminar.' });
  const files = Array.isArray(req.body?.files) ? req.body.files.slice(0, 100) : [];
  if (!files.length) return res.status(400).json({ error: 'Nenhum arquivo para aplicar.' });
  try {
    const targets = files.map(f => {
      const content = String(f?.content ?? '');
      if (Buffer.byteLength(content) > 5 * 1024 * 1024) throw new Error(`${f?.path}: maior que 5 MB.`);
      const abs = resolvePath(root, String(f?.path || ''));
      if (abs === root) throw new Error('Caminho de arquivo inválido.');
      return { path: relativePath(root, abs), abs, content };
    });
    if (req.body?.dryRun) {
      return res.json({
        files: targets.map(t => {
          if (!fs.existsSync(t.abs)) return { path: t.path, exists: false };
          if (fs.statSync(t.abs).isDirectory()) return { path: t.path, exists: true, directory: true };
          const buffer = fs.readFileSync(t.abs);
          return buffer.includes(0) || buffer.length > 2_000_000 ? { path: t.path, exists: true, binary: true, size: buffer.length } : { path: t.path, exists: true, text: buffer.toString('utf8') };
        })
      });
    }
    const checkpoint = createCheckpoint(req.params.id, root, { label: 'Antes de aplicar arquivos do Programador' });
    for (const t of targets) {
      if (fs.existsSync(t.abs) && fs.statSync(t.abs).isDirectory()) throw new Error(`${t.path} é uma pasta.`);
      fs.mkdirSync(path.dirname(t.abs), { recursive: true });
      fs.writeFileSync(t.abs, t.content);
    }
    res.json({ written: targets.map(t => t.path), checkpoint });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// AGENTS.md da pasta de trabalho (instruções do projeto que o Agente lê em toda resposta).
app.get('/api/chats/:id/workspace/agents-md', (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  const file = path.join(root, AGENTS_FILE);
  res.json({ text: fs.existsSync(file) ? fs.readFileSync(file, 'utf8') : '', exists: fs.existsSync(file) });
});
app.put('/api/chats/:id/workspace/agents-md', (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  if (getRun(req.params.id)) return res.status(409).json({ error: 'Aguarde o Agente terminar antes de editar.' });
  const text = String(req.body?.text ?? '');
  if (text.length > 100_000) return res.status(400).json({ error: 'Texto grande demais.' });
  fs.writeFileSync(path.join(root, AGENTS_FILE), text);
  res.json({ ok: true });
});

// AGENTS.md do usuário (vale para todas as conversas dele no modo Agente).
app.get('/api/agents-md', (req, res) => res.json({ text: getUserAgentsMd(req.user.username) }));
app.put('/api/agents-md', (req, res) => res.json({ text: setUserAgentsMd(req.user.username, req.body?.text) }));

// Pasta do usuário (estilo Cowork): só administradores ligam uma conversa a uma pasta do computador.
app.get('/api/folders', requireAdmin, (req, res) => {
  try { res.json(listFolders(req.query.path ? String(req.query.path) : '')); } catch (error) { res.status(400).json({ error: error.message }); }
});
app.put('/api/chats/:id/folder', requireAdmin, (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  if (getRun(chat.id)) return res.status(409).json({ error: 'Aguarde o Agente terminar antes de trocar a pasta.' });
  try {
    if (req.body?.path) chat.folder = validateFolder(req.body.path); else delete chat.folder;
  } catch (error) { return res.status(400).json({ error: error.message }); }
  saveChat(chat, { touch: false });
  res.json({ folder: chat.folder || null });
});

// Checkpoints: estados da pasta antes de cada resposta do Agente.
app.get('/api/chats/:id/checkpoints', (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  res.json({ checkpoints: listCheckpoints(req.params.id) });
});

app.post('/api/chats/:id/checkpoints/:cp/restore', (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  if (getRun(req.params.id)) return res.status(409).json({ error: 'Aguarde o Agente terminar (ou interrompa) antes de desfazer.' });
  try {
    res.json(restoreCheckpoint(req.params.id, root, req.params.cp));
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/chats/:id/workspace/file', (req, res) => {
  const root = ownWorkspace(req, res, { read: true });
  if (!root) return;
  try {
    const file = resolvePath(root, req.query.path);
    if (!fs.existsSync(file) || !fs.statSync(file).isFile()) return res.status(404).json({ error: 'Arquivo não encontrado.' });
    if (req.query.download === '1') {
      res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(path.basename(file))}`);
    } else if (req.query.preview === '1') {
      const size = fs.statSync(file).size;
      const buffer = fs.readFileSync(file).subarray(0, 400_000);
      return res.json({ path: relativePath(root, file), size, binary: buffer.includes(0), text: buffer.includes(0) ? '' : buffer.toString('utf8'), truncated: size > 400_000 });
    }
    // Arquivos do agente nunca rodam como página da Cazia (HTML/SVG viram texto ou download).
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (path.extname(file).toLowerCase() !== '.pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox");
    // A pasta fica dentro de ~/.casagpt; o caminho já foi validado por resolvePath.
    res.sendFile(file, { dotfiles: 'allow' });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.delete('/api/chats/:id/workspace/file', (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  try {
    const target = resolvePath(root, req.query.path);
    if (target === root) return res.status(400).json({ error: 'Não é possível apagar a pasta inteira.' });
    fs.rmSync(target, { recursive: true, force: true });
    res.json({ ok: true });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

app.get('/api/chats/:id/workspace/zip', wrap(async (req, res) => {
  const root = ownWorkspace(req, res, { read: true });
  if (!root) return;
  const chat = getChat(req.params.id);
  const body = await zipWorkspace(root, req.query.path || '.');
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(`${safeName(chat.title, 'pasta')} - arquivos.zip`)}`);
  res.send(body);
}));


app.get('/api/chats/:id/files/:stored', (req, res) => {
  if (!ownChat(req)) return res.status(404).end();
  const file = uploadPath(req.params.id, req.params.stored);
  if (!file || !fs.existsSync(file)) return res.status(404).end();
  // Anexos nunca rodam como página da Cazia: imagens e PDF abrem; o resto (HTML, SVG…) vira download.
  res.setHeader('X-Content-Type-Options', 'nosniff');
  const ext = path.extname(file).toLowerCase();
  if (!['.png', '.jpg', '.jpeg', '.gif', '.webp', '.pdf'].includes(ext)) res.setHeader('Content-Disposition', 'attachment');
  if (ext !== '.pdf') res.setHeader('Content-Security-Policy', "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox");
  res.sendFile(file);
});

// ---------- Ditado por voz (reserva para navegadores sem reconhecimento de voz próprio) ----------
// Usa o Whisper da Groq com a chave já configurada; o áudio não é guardado no computador.
function transcriber() {
  const settings = getSettings();
  const groq = (settings.providers || []).find(p => p.id === 'groq');
  const key = groq ? resolveKey(groq, settings) : '';
  return key ? { url: `${String(groq.baseURL || 'https://api.groq.com/openai/v1').replace(/\/+$/, '')}/audio/transcriptions`, key } : null;
}
const audioUpload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024, files: 1 } }).single('audio');
app.get('/api/transcribe', (_req, res) => res.json({ available: Boolean(transcriber()) }));
app.post('/api/transcribe', (req, res, next) => audioUpload(req, res, error => (error ? res.status(400).json({ error: error.code === 'LIMIT_FILE_SIZE' ? 'Gravação longa demais (máx. 25 MB).' : error.message }) : next())), wrap(async (req, res) => {
  const service = transcriber();
  if (!service) return res.status(503).json({ error: 'Ditado pelo servidor indisponível: falta a chave da Groq nas Configurações.' });
  if (!req.file?.buffer?.length) return res.status(400).json({ error: 'Nenhum áudio recebido.' });
  const mime = String(req.file.mimetype || 'audio/webm');
  const ext = mime.includes('mp4') || mime.includes('m4a') || mime.includes('aac') ? 'm4a' : mime.includes('ogg') ? 'ogg' : mime.includes('wav') ? 'wav' : 'webm';
  const form = new FormData();
  form.append('file', new Blob([req.file.buffer], { type: mime }), `ditado.${ext}`);
  form.append('model', 'whisper-large-v3');
  form.append('language', /^[a-z]{2}$/.test(String(req.body?.lang || '')) ? req.body.lang : 'pt');
  form.append('response_format', 'json');
  form.append('temperature', '0');
  const response = await fetch(service.url, { method: 'POST', headers: { Authorization: `Bearer ${service.key}` }, body: form, signal: AbortSignal.timeout(90_000) });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) return res.status(502).json({ error: `Transcrição (Groq): ${data.error?.message || `HTTP ${response.status}`}` });
  res.json({ text: String(data.text || '').trim() });
}));

app.get('/api/chats/:id/export', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const lines = [`# ${chat.title}`, '', `_Exportado da Cazia em ${new Date().toLocaleString('pt-BR')}_`, ''];
  for (const m of chat.messages) {
    lines.push(`## ${m.role === 'user' ? 'Você' : `Cazia${m.model ? ` (${m.model})` : ''}`}`, '');
    if (m.files?.length) lines.push(`Anexos: ${m.files.map(f => f.name).join(', ')}`, '');
    lines.push(m.text || '', '');
  }
  const name = chat.title.replace(/[^\p{L}\p{N} _-]/gu, '').trim().slice(0, 60) || 'conversa';
  res.setHeader('Content-Type', 'text/markdown; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(name)}.md`);
  res.send(lines.join('\n'));
});

// Baixa uma resposta (ou a conversa) como Word, LibreOffice, PDF, planilha, apresentação ou os códigos em .zip.
const DOWNLOAD_TYPES = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  odt: 'application/vnd.oasis.opendocument.text',
  pdf: 'application/pdf',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  odp: 'application/vnd.oasis.opendocument.presentation',
  md: 'text/markdown; charset=utf-8',
  zip: 'application/zip'
};
function safeName(text, fallback) {
  return String(text || '').replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 60) || fallback;
}
app.get('/api/chats/:id/download', wrap(async (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const format = String(req.query.format || 'md').toLowerCase();
  if (!DOWNLOAD_TYPES[format]) return res.status(400).json({ error: 'Formato não suportado.' });
  const single = req.query.message ? chat.messages.find(m => m.id === req.query.message) : null;
  if (req.query.message && !single) return res.status(404).json({ error: 'Mensagem não encontrada.' });
  const base = `${safeName(chat.title, 'conversa')}${single ? ' - resposta' : ''}`;
  let body;
  let filename = `${base}.${format}`;

  if (format === 'zip') {
    const { default: JSZip } = await import('jszip');
    const texts = (single ? [single] : chat.messages.filter(m => m.role === 'assistant')).map(m => m.text || '');
    const files = single ? extractCodeBlocks(texts[0]).filter(b => b.code.trim()).map(b => ({ name: b.filename, code: b.code })) : collectProjectFiles(texts);
    if (!files.length) return res.status(404).json({ error: 'Não há blocos de código para baixar.' });
    const zip = new JSZip();
    // Pasta sem acentos: alguns descompactadores antigos (Windows) estragam nomes com acento.
    const folder = zip.folder(safeName(chat.title.normalize('NFD').replace(/[\u0300-\u036f]/g, ''), 'projeto').replace(/ /g, '-'));
    for (const file of files) folder.file(file.name, file.code.endsWith('\n') ? file.code : `${file.code}\n`, { unixPermissions: /\.(sh|command|py)$/.test(file.name) ? 0o755 : 0o644 });
    body = await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE', platform: 'UNIX' });
    filename = `${safeName(chat.title, 'projeto')} - codigos.zip`;
  } else {
    let markdown;
    if (single) markdown = single.text || '';
    else {
      const lines = [`# ${chat.title}`, '', `_Exportado da Cazia em ${new Date().toLocaleString('pt-BR')}_`, ''];
      for (const m of chat.messages) {
        lines.push(`## ${m.role === 'user' ? 'Você' : `Cazia${m.model ? ` (${m.model})` : ''}`}`, '');
        if (m.files?.length) lines.push(`Anexos: ${m.files.map(f => f.name).join(', ')}`, '');
        lines.push(m.text || '', '');
      }
      markdown = lines.join('\n');
    }
    if (format === 'md') body = Buffer.from(markdown, 'utf8');
    else {
      const { OfficeParser } = await import('officeparser');
      const ast = await OfficeParser.parseOffice(Buffer.from(markdown || ' ', 'utf8'), { fileType: 'md' });
      const { value } = await ast.to(format, format === 'pdf' ? { pdfConfig: { engine: 'native' } } : undefined);
      body = Buffer.from(value);
    }
  }
  res.setHeader('Content-Type', DOWNLOAD_TYPES[format]);
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${encodeURIComponent(filename)}`);
  res.send(body);
}));

// Remove a mensagem indicada e todas as posteriores (usado para editar/refazer).
app.post('/api/chats/:id/truncate', (req, res) => {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const index = chat.messages.findIndex(m => m.id === req.body?.messageId);
  if (getRun(chat.id)) return res.status(409).json({ error: 'Espere a resposta terminar (ou toque em Parar) antes de editar.' });
  if (index >= 0) chat.messages = chat.messages.slice(0, index);
  saveChat(chat);
  res.json({ chat });
});

/**
 * Envia uma mensagem e devolve a resposta em streaming (text/event-stream).
 * Campos multipart: text, model ("provedor::modelo"), regenerate ("1" para refazer a última resposta), files[].
 */
app.post('/api/chats/:id/workspace/upload', (req, res, next) => uploadFiles(req, res, next), (req, res) => {
  const root = ownWorkspace(req, res);
  if (!root) return;
  try {
    const dir = resolvePath(root, req.body?.dir || '.');
    fs.mkdirSync(dir, { recursive: true });
    const saved = (req.files || []).map(file => {
      const target = resolvePath(root, path.join(relativePath(root, dir), path.basename(file.originalname)));
      fs.writeFileSync(target, file.buffer);
      return relativePath(root, target);
    });
    res.json({ ok: true, saved });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

const uploadFiles = (req, res, next) => upload.array('files', MAX_FILES)(req, res, error => {
  if (!error) return next();
  const message = error.code === 'LIMIT_FILE_SIZE' ? `Arquivo maior que ${MAX_FILE_SIZE / 1024 / 1024} MB.`
    : error.code === 'LIMIT_FILE_COUNT' || error.code === 'LIMIT_UNEXPECTED_FILE' ? `Máximo de ${MAX_FILES} arquivos por mensagem.` : error.message;
  res.status(400).json({ error: message });
});

// ---------- Atualizar pelo botão (só administradores) ----------
app.get('/api/update/check', requireAdmin, wrap(async (req, res) => {
  const cachedOnly = req.query.cached === '1';
  const info = cachedOnly ? cachedCheck() : await checkUpdate({ force: req.query.force === '1' });
  res.json({ ...(info || { current: VERSION, supervised: isSupervised() }), active: activeRuns(), notice: recentNotice(), job: updateStatus() });
}));
app.get('/api/update/status', requireAdmin, (_req, res) => res.json({ ...updateStatus(), active: activeRuns(), version: VERSION }));
// Reinicia para carregar a versão instalada: o vigia (launchd) ou o systemd sobe o programa de novo.
function restartForUpdate() {
  console.log('Reiniciando para concluir a atualização…');
  process.exit(restartExitCode());
}
app.post('/api/update/restart', requireAdmin, (_req, res) => {
  if (!isSupervised()) return res.status(409).json({ ok: false, message: 'Este programa não roda como serviço, então não consegue reiniciar sozinho. Feche e abra de novo.' });
  if (activeRuns() > 0) return res.status(409).json({ ok: false, message: 'Há uma resposta de IA em andamento. Espere terminar e tente de novo.' });
  res.json({ ok: true });
  setTimeout(restartForUpdate, 800);
});
app.post('/api/update/dismiss', requireAdmin, (_req, res) => { dismissNotice(); res.json({ ok: true }); });
app.post('/api/update/apply', requireAdmin, wrap(async (req, res) => {
  const wait = req.body?.wait === true;
  const job = updateStatus();
  if (job.phase === 'running' || job.phase === 'waiting') return res.status(409).json({ ok: false, code: 'running', message: 'Já há uma atualização em andamento.' });
  const info = await checkUpdate({ force: true });
  if (info.error) return res.status(502).json({ ok: false, code: 'network', message: info.error });
  const pre = precheck({ branch: info.branch, dirty: info.dirty.map(file => ({ file })), behind: info.behind, active: activeRuns() });
  if (!pre.ok && !(pre.code === 'busy' && wait)) return res.status(409).json(pre);
  applyUpdate({
    wait,
    log: entry => logError({ ...entry, user: req.user.username }),
    onRestart: restartForUpdate
  }).catch(error => logError({ kind: 'atualizacao', message: error.message, user: req.user.username }));
  res.json({ ok: true, started: true, waiting: !pre.ok, supervised: isSupervised() });
}));

// Conta as respostas de IA em andamento (conversa, Agente e agendamentos, que usam esta rota):
// a atualização não começa no meio de uma.
app.post('/api/chats/:id/messages', (req, res, next) => {
  req.endRun = beginRun();
  // Depois que a resposta começa, quem marca o fim é ela (a conexão pode cair antes).
  res.on('close', () => { if (!req.run) req.endRun(); });
  next();
});
app.post('/api/chats/:id/messages', uploadFiles, wrap(async (req, res) => {
  try { await answerMessage(req, res); } catch (error) {
    if (!req.run) throw error;
    console.error(error);
    logError({ kind: 'servidor', user: req.user.username, message: error.message, stack: error.stack, route: 'POST /api/chats/:id/messages' });
    req.run.emit({ type: 'done', message: { id: `err-${Date.now()}`, role: 'assistant', text: '', error: error.message || 'Erro interno.', createdAt: Date.now() } });
  } finally { req.run?.close(); req.endRun(); }
}));
const RESUME_WAIT_MS = Number(process.env.CASA_RESUME_MS) || 4000;
const PROGRESS_SAVE_MS = Number(process.env.CASA_PROGRESS_MS) || 30_000;
const RESUME_PROMPT = 'A ligação caiu no meio desta tarefa. Continue exatamente de onde parou: confira com list_files o que já está gravado na pasta, aproveite esses arquivos sem refazê-los e conclua as tarefas pendentes até entregar o resultado pedido.';
/** Respostas em andamento da pessoa: a tela se liga a elas ao abrir ou ao voltar. */
app.get('/api/runs', (req, res) => res.json({ runs: runsOf(req.user.username) }));
app.get('/api/chats/:id/run', (req, res) => {
  if (!ownChat(req)) return res.status(404).json({ error: 'Conversa não encontrada.' });
  const run = getRun(req.params.id);
  if (!run) return res.status(204).end();
  run.attach(res, { resume: true });
});
app.post('/api/chats/:id/stop', (req, res) => {
  if (!ownChat(req)) return res.status(404).json({ error: 'Conversa não encontrada.' });
  res.json({ ok: true, stopped: stopRun(req.params.id) });
});

async function answerMessage(req, res) {
  const chat = ownChat(req);
  if (!chat) return res.status(404).json({ error: 'Conversa não encontrada.' });
  let { providerID, modelID } = parseModelKey(req.body?.model);
  if (!providerID || !modelID) return res.status(400).json({ error: 'Selecione um modelo.' });
  // Automático: ordena os modelos pela estratégia escolhida e começa pelo primeiro; se ele falhar
  // antes de responder, passa para o próximo.
  let auto = null;
  if (providerID === 'auto') {
    const all = await listAllModels({});
    const usable = withIntel(all.models.filter(m => canUse(req.user, m.providerID)), all.providers, getSettings());
    const config = getAutoConfig(req.user.username);
    const strategy = STRATEGIES[modelID] ? modelID : config.strategy;
    const candidates = rankModels(usable, strategy, { order: config.order, health: healthMap(), quota: recentQuota() }).slice(0, 6);
    if (!candidates.length) return res.status(400).json({ error: 'Nenhum modelo disponível para o modo Automático. Confira os provedores ou a sua ordem de modelos.' });
    auto = { strategy, candidates, index: 0 };
    ({ providerID, modelID } = parseModelKey(candidates[0].key));
  }
  if (!canUse(req.user, providerID)) return res.status(403).json({ error: 'Seu usuário não tem acesso a este provedor. Escolha outro modelo.' });
  let provider = findProvider(providerID);
  // Sequência de tentativas se o modelo não responder: no Automático, os melhores da estratégia; num modelo fixo,
  // até 3 reservas (do usuário ou o padrão do administrador).
  const usableNow = key => {
    try {
      const { providerID: pid } = parseModelKey(key);
      return canUse(req.user, pid) && !limitProblem(req.user, findProvider(pid));
    } catch { return false; }
  };
  const chain = auto
    ? auto.candidates.map(c => ({ key: c.key, name: c.name, context: c.context }))
    : backupChain(`${providerID}::${modelID}`, backupInfo(req.user).effective.keys, usableNow).map(key => ({ key }));
  let chainIndex = 0;
  const nextInChain = () => {
    for (let i = chainIndex + 1; i < chain.length; i += 1) if (usableNow(chain[i].key)) return i;
    return -1;
  };
  const regenerate = req.body?.regenerate === '1';
  const effort = normalizeEffort(req.body?.effort);
  const web = req.body?.web === '1';
  const research = req.body?.research === '1';
  const codeWanted = req.body?.code === '1';
  const text = String(req.body?.text || '').trim();
  if (req.body?.mode !== undefined) chat.mode = ['agent', 'work'].includes(req.body.mode) ? req.body.mode : 'chat';
  if (chat.mode === 'agent' && !req.user.agent) return res.status(403).json({ error: 'Seu usuário não tem o modo Agente liberado (peça ao administrador em Configurações → Usuários).' });
  if (chat.mode === 'work' && !req.user.work) return res.status(403).json({ error: 'Seu usuário não tem o modo Trabalho liberado (peça ao administrador em Configurações → Usuários).' });
  // Limite de uso (não vale para administradores nem para contas próprias em Minhas contas).
  try { checkLimit(req.user, provider); } catch (error) { return res.status(error.status || 429).json({ error: error.message, limit: true }); }

  let previousAnswer = null;
  if (regenerate) {
    while (chat.messages.length && chat.messages.at(-1).role === 'assistant') { const popped = chat.messages.pop(); previousAnswer ||= popped; }
    if (!chat.messages.length) return res.status(400).json({ error: 'Não há mensagem para refazer.' });
  } else if (!text && !(req.files || []).length) {
    return res.status(400).json({ error: 'Escreva uma mensagem ou anexe um arquivo.' });
  }

  // Conectores: os citados com @Nome na mensagem ou, sem citação, todos os ligados quando o botão Conectores está aceso.
  const askedText = regenerate ? String(chat.messages.at(-1)?.text || '') : text;
  const readyConnectors = req.user.admin && !(research && chat.mode === 'chat') && !/^\/imagem(\s|$)/i.test(askedText) ? enabledConnectors() : [];
  const cited = mentionedConnectors(askedText, readyConnectors);
  const connectors = cited.length ? cited : req.body?.connectors === '1' ? readyConnectors : [];
  const citedOff = req.user.admin ? mentionedConnectors(askedText, listConnectors().filter(c => !c.enabled || c.missing)).filter(c => !cited.some(x => x.name === c.name)) : [];
  const unattended = Boolean(req.internal); // tarefa agendada: ninguém para aprovar

  // A partir daqui a resposta é um fluxo de eventos (o OCR de arquivos grandes pode demorar) e não depende
  // mais desta conexão: se o celular apagar a tela, ela continua, e a tela se liga de novo depois.
  const controller = new AbortController();
  const run = openRun({ chatId: chat.id, owner: req.user.username, controller });
  if (!run) return res.status(409).json({ error: 'Esta conversa ainda está respondendo. Espere terminar ou toque em Parar.', running: true });
  req.run = run;
  run.attach(res);
  const send = run.emit;
  // Agendamento: quem chama é o próprio servidor, com prazo; se ele desiste, a tarefa para.
  if (unattended) res.on('close', () => { if (!res.writableFinished) controller.abort(); });

  // Trabalho = Agente sem terminal, com foco em documentos (estilo Cowork).
  const workMode = chat.mode === 'work';
  const agentMode = chat.mode === 'agent' || workMode;
  const { root, linked } = agentMode ? agentRoot(chat) : { root: null, linked: false };
  const scratch = agentMode ? workspaceDir(chat.id) : null;
  // Executar código (Chat/Programador): Python no sandbox, numa pasta só desta conversa.
  const codeRun = !agentMode && codeWanted && codeAvailable(req.user);
  const codeRoot = codeRun ? workspaceDir(chat.id) : null;
  const autonomy = normalizeAutonomy(req.body?.autonomy);
  const planMode = agentMode && autonomy === 'plan';
  if (!regenerate) {
    // No modo Agente, os anexos também vão para a pasta de trabalho, para o agente manipulá-los.
    if (agentMode || codeRun) {
      for (const file of req.files || []) fs.writeFileSync(resolvePath(root || codeRoot, path.basename(file.originalname)), file.buffer);
      if ((req.files || []).length) send({ type: 'files' });
    }
    const files = await processUploads(chat.id, req.files || [], { onStatus: status => send({ type: 'status', status }) });
    const refRootDir = refRoot(chat);
    const refs = refRootDir ? findMentions(text, listRefFiles(refRootDir)) : [];
    chat.messages.push({ id: newId('m'), role: 'user', text, files, ...(refs.length ? { refs } : {}), createdAt: Date.now() });
    if (!chat.title || chat.title === 'Nova conversa') chat.title = makeTitle(text, files);
    send({ type: 'status', status: '' });
  }
  chat.model = req.body.model;
  if (controller.signal.aborted && !regenerate) { saveChat(chat); return; }
  saveChat(chat);
  send({ type: 'chat', chat: { id: chat.id, title: chat.title, mode: chat.mode, messages: chat.messages } });
  if (citedOff.length) send({ type: 'connectors', problems: citedOff.map(c => ({ name: c.name, error: c.missing === 'login' ? 'Entre no serviço em Configurações → Conectores.' : c.missing ? 'Complete o cadastro em Configurações → Conectores.' : 'Este conector está desligado em Configurações → Conectores.' })) });

  const settings = getSettings();
  const saver = getTokenSaver(req.user.username);
  const history = chat.messages.slice(-(saver.shortHistory ? Math.min(SHORT_HISTORY, settings.historyLimit) : settings.historyLimit));
  const lastUserIndex = history.map(m => m.role).lastIndexOf('user');
  let workspaceNote = '';
  if (agentMode) {
    const { files: tree } = listTree(root, '.', { depth: 3, limit: 300 });
    const lines = tree.map(f => (f.type === 'dir' ? `${f.path}/` : f.path));
    workspaceNote = `${linked ? `ATENÇÃO: você está trabalhando numa PASTA REAL do usuário (“${path.basename(root)}”), não numa pasta temporária. São arquivos dele: leia antes de mudar, não apague nem reorganize nada sem ele pedir, e prefira editar a reescrever arquivos inteiros.\n` : ''}Conteúdo atual da pasta de trabalho${lines.length >= 300 ? ' (parcial)' : ''}:\n${lines.length ? lines.join('\n') : '(vazia)'}\nExecução de comandos: ${workMode ? 'não disponível no modo Trabalho' : !sandboxAvailable() ? 'indisponível neste sistema' : settings.agentCommands === false ? 'desativada' : 'ativada'}. Internet: ${settings.agentNetwork === false ? 'desativada' : 'ativada'}. Quando o usuário citar um arquivo com @nome: se for da pasta de referência, o conteúdo já vem na mensagem dele (em <arquivo_referencia>), e read_file também lê arquivos da pasta de referência pelo caminho; se for desta pasta de trabalho, leia-o com read_file antes de responder. Autonomia: ${planMode ? 'Plano (somente leitura)' : autonomy === 'ask' ? 'pedir aprovação para ações arriscadas' : 'automática'}.`;
  }
  // Internet: o ChatGPT usa a busca da própria OpenAI; os demais, as ferramentas web_search e read_url da Cazia.
  let webTools = web && provider.type !== 'chatgpt' && (!agentMode || settings.agentNetwork !== false);
  const lastUserText = history[lastUserIndex]?.text || '';
  const rawHistory = history.map((m, i) => toProviderMessage(chat.id, m, { includeImages: i >= lastUserIndex - 2, excerpt: saver.attachExcerpts ? lastUserText || 'resumo' : '', excerptMax: i === lastUserIndex ? 12000 : 4000 }));
  const compacted = saver.compactOld ? compactOld(rawHistory) : rawHistory;
  // Pasta de referência: o conteúdo dos arquivos citados com @ vai junto da mensagem atual.
  const refDir = refRoot(chat);
  let refNote = '';
  if (refDir) {
    const all = listRefFiles(refDir);
    refNote = `PASTA DE REFERÊNCIA “${refInfo(chat).name}” (somente leitura, ${all.length} arquivo(s)). O usuário cita arquivos com @nome; o conteúdo dos citados vem na mensagem dele, dentro de <arquivo_referencia>. Se precisar de outro arquivo da lista, peça para ele citá-lo com @.\nArquivos${all.length > 200 ? ' (primeiros 200)' : ''}:\n${all.slice(0, 200).map(f => f.path).join('\n')}`;
    const lastRefs = history[lastUserIndex]?.refs || [];
    if (lastRefs.length && compacted[lastUserIndex]) {
      const blocks = [];
      for (const rel of lastRefs) {
        let body;
        try { body = await readRefFile(refDir, rel); } catch (error) { body = `[Não foi possível ler: ${error.message}]`; }
        if (saver.attachExcerpts) body = relevantExcerpt(body, lastUserText, 12000);
        blocks.push(`<arquivo_referencia caminho="${rel}">\n${body}\n</arquivo_referencia>`);
      }
      const extra = `\n\n${blocks.join('\n\n')}`;
      const target = compacted[lastUserIndex];
      compacted[lastUserIndex] = typeof target.content === 'string' ? { ...target, content: target.content + extra } : { ...target, content: target.content.map((p, i) => (i === 0 && p.type === 'text' ? { ...p, text: p.text + extra } : p)) };
      send({ type: 'status', status: '' });
    }
  }
  const historyMessages = compacted;
  const userContext = [
    buildUserContext(req.user.username, chat.projectId || '', { memory: !chat.temporary }),
    buildSkillContext(req.user.username, { assistantId: chat.assistantId || '', lastUserText: history.filter(m => m.role === 'user').at(-1)?.text || '' })
  ].filter(Boolean).join('\n\n');
  // Serviços ligados (conectores): ferramentas para os modelos comuns e cadastro pronto para o Codex (ChatGPT).
  let serviceTools = null;
  let codexConnectors = [];
  const buildMessages = (withWeb, withServices = true) => {
    const systemPrompt = [
      settings.systemPrompt?.trim(),
      userContext,
      saver.shortPrompt ? SHORT_FORMAT_PROMPT({ agent: agentMode }) : FORMAT_PROMPT({ agent: agentMode }),
      saver.concise ? CONCISE_PROMPT : '',
      agentMode ? '' : userEditNotes(history, chat.artifactEdits),
      agentMode ? (workMode ? WORK_PROMPT : AGENT_PROMPT) : '',
      agentMode && autonomy === 'ask' ? APPROVAL_NOTE : '',
      planMode ? PLAN_PROMPT : '',
      agentMode ? agentsPrompt({ owner: req.user.username, root }) : '',
      agentMode ? catalogPrompt(skillCatalog(req.user.username)) : '',
      agentMode ? 'Subagentes: para investigar muita coisa (vários arquivos, várias fontes na internet) sem lotar o seu contexto, use delegate; várias chamadas na mesma rodada rodam em paralelo.' : '',
      withWeb ? WEB_PROMPT() : '',
      codeRun ? CODE_PROMPT : '',
      withServices && provider.type !== 'chatgpt' ? serviceTools?.prompt : '',
      refNote,
      workspaceNote
    ].filter(Boolean).join('\n\n');
    return [...(systemPrompt ? [{ role: 'system', content: systemPrompt }] : []), ...historyMessages];
  };
  let messages = buildMessages(webTools);

  const assistant = { id: newId('m'), role: 'assistant', text: '', reasoning: '', model: modelID, providerID, providerName: provider.name, ...(auto ? { auto: auto.strategy } : {}), ...(effort ? { effort } : {}), ...(web ? { web: true } : {}), ...(codeRun ? { code: true } : {}), ...(agentMode ? { autonomy } : {}), createdAt: Date.now() };
  // Checkpoint: guarda a pasta antes de o agente mexer nela (o botão "Desfazer" volta a este estado).
  if (agentMode && !planMode) {
    try { assistant.checkpoint = createCheckpoint(chat.id, root, { label: chat.temporary ? 'Conversa temporária' : text.slice(0, 80) }) || undefined; } catch { /* sem checkpoint nesta resposta */ }
    if (!assistant.checkpoint) { delete assistant.checkpoint; assistant.noCheckpoint = true; }
  }
  run.track(assistant);
  const started = Date.now();
  // Refazer guarda a resposta anterior como outra versão (dá para voltar a ela ou comparar).
  const keepVersions = () => {
    if (!previousAnswer) return;
    const { versions: older = [], ...rest } = previousAnswer;
    assistant.versions = [...older, rest].slice(-8);
  };
  // Tarefa longa: guarda o andamento de tempos em tempos. Se o programa reiniciar no meio, o que foi feito não some.
  let savedSize = 0;
  run.every(PROGRESS_SAVE_MS, () => {
    const size = assistant.text.length + JSON.stringify(assistant.steps || []).length;
    const stored = size !== savedSize && !chat.temporary && getChat(chat.id);
    if (!stored) return;
    savedSize = size;
    keepVersions();
    stored.messages = chat.messages.concat({ ...assistant, text: assistant.text.trim(), steps: (assistant.steps || []).map(s => (s.status === 'running' ? { ...s, status: 'stopped' } : s)), durationMs: Date.now() - started, stopped: true, partial: true });
    try { saveChat(stored); } catch { /* tenta de novo na próxima vez */ }
  });
  const onEvent = event => {
    if (event.type === 'text') assistant.text += event.delta;
    if (event.type === 'reasoning') assistant.reasoning += event.delta;
    if (event.type === 'usage') assistant.usage = event.usage;
    if (event.type === 'model' && event.model && event.model !== modelID) assistant.servedBy = event.model;
    if (event.type === 'effort') { delete assistant.effort; assistant.effortIgnored = event.ignored; }
    if (event.type === 'web' && event.unsupported) { delete assistant.web; assistant.webIgnored = true; }
    if (event.type === 'todos') assistant.todos = event.todos;
    if (event.type === 'compacted') assistant.compacted = (assistant.compacted || 0) + 1;
    if (event.type === 'approval') {
      assistant.approvals ||= [];
      const index = assistant.approvals.findIndex(a => a.id === event.approval.id);
      if (index >= 0) assistant.approvals[index] = event.approval; else assistant.approvals.push(event.approval);
    }
    if (event.type === 'tool') {
      assistant.steps ||= [];
      const index = assistant.steps.findIndex(s => s.id === event.step.id);
      if (index >= 0) assistant.steps[index] = event.step; else assistant.steps.push(event.step);
    }
    send(event);
  };
  // Contexto do modelo (quando o provedor informa): usado para ajustar o tamanho da conversa.
  let modelContext = 0;
  try { modelContext = Number((await listProviderModels(provider)).models.find(m => m.id === modelID)?.context) || 0; } catch { /* sem listagem */ }
  const liteSystem = [
    settings.systemPrompt?.trim(),
    'Responda em português do Brasil, de forma clara. Use Markdown simples.',
    agentMode ? (workMode ? WORK_PROMPT : AGENT_PROMPT) : '',
    planMode ? PLAN_PROMPT : ''
  ].filter(Boolean).join('\n\n');
  let produced = false;
  const watched = event => {
    if (['text', 'reasoning', 'tool'].includes(event.type)) produced = true;
    onEvent(event);
  };
  const recover = (base, run) => withRecovery({
    messages: base, context: modelContext, liteSystem: [liteSystem, provider.type !== 'chatgpt' ? serviceTools?.prompt : ''].filter(Boolean).join('\n\n'), signal: controller.signal,
    hasOutput: () => produced,
    canFallback: () => nextInChain() >= 0,
    onStatus: status => { if (/conversa/i.test(status)) assistant.adjusted = status; send({ type: 'status', status }); },
    attempt: async msgs => { const out = await run(msgs); send({ type: 'status', status: '' }); return out; }
  });
  /** Tarefa do Agente que caiu no meio, ou que o modelo deu por encerrada com tarefas por começar:
   *  segue de onde parou, sabendo o que já foi feito. */
  const keepGoing = async attempt => {
    let drops = 0;
    let nudges = 0;
    let note = RESUME_PROMPT;
    for (let again = 0; ; again += 1) {
      const listen = again ? event => watched(event.type === 'tool' ? { ...event, step: { ...event.step, id: `r${again}_${event.step.id}` } } : event) : watched;
      const base = again ? [...messages, toProviderMessage(chat.id, { ...assistant, stopped: true }), { role: 'user', content: note }] : messages;
      try {
        const result = await recover(base, msgs => attempt(msgs, listen));
        const waiting = (assistant.todos || []).filter(t => t.status === 'pending').map(t => t.content);
        const asksUser = /\?["”»)*_\s]*$/.test(assistant.text);
        if (!waiting.length || nudges >= 2 || asksUser || autonomy !== 'auto' || controller.signal.aborted) return result;
        nudges += 1;
        note = `Sua lista ainda tem tarefas por começar: ${waiting.join('; ')}. Continue agora, aproveitando o que já está gravado na pasta, até entregar o resultado pedido. Se alguma não for mais necessária, atualize a lista com update_todos. Só pare antes se depender de uma decisão do usuário; nesse caso, faça a pergunta.`;
        if (assistant.text) onEvent({ type: 'text', delta: '\n\n' });
      } catch (error) {
        const reason = error.message || '';
        const dropped = error.interrupted || (produced && failureKind(reason) === 'transient' && !/limite de uso|usage limit|quota|per day|daily/i.test(reason));
        if (!dropped || controller.signal.aborted || drops >= 3) throw error;
        drops += 1;
        note = RESUME_PROMPT;
        for (const step of assistant.steps || []) if (step.status === 'running') onEvent({ type: 'tool', step: { ...step, status: 'stopped' } });
        assistant.resumed = drops;
        send({ type: 'status', status: 'A ligação com o modelo caiu; retomando de onde parou…' });
        await new Promise(resolve => { const timer = setTimeout(resolve, RESUME_WAIT_MS * drops); controller.signal.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true }); });
        if (controller.signal.aborted) return undefined;
        send({ type: 'status', status: '' });
        if (assistant.text) onEvent({ type: 'text', delta: '\n\n' });
      }
    }
  };
  let recoveryLog = [];
  const preparedFor = new Set();
  const prepareConnectors = async () => {
    const kind = provider.type === 'chatgpt' ? 'codex' : 'tools';
    if (!connectors.length || preparedFor.has(kind)) return;
    preparedFor.add(kind);
    send({ type: 'status', status: `Ligando ${connectors.map(c => c.name).join(', ')}…` });
    let problems;
    if (kind === 'codex') ({ connectors: codexConnectors, problems } = await prepareForCodex(connectors, { readOnly: planMode || unattended ? isReadOnlyTool : null, signal: controller.signal }));
    else { serviceTools = await openConnectorTools(connectors, { signal: controller.signal, readOnly: planMode }); problems = serviceTools.problems; }
    const names = (kind === 'codex' ? codexConnectors : serviceTools.connected).map(c => c.name);
    if (names.length) assistant.services = names; else delete assistant.services;
    if (problems.length) { const list = problems.map(({ name, error }) => ({ name, error: String(error).slice(0, 300) })); assistant.serviceProblems = list; send({ type: 'connectors', problems: list }); }
    send({ type: 'status', status: '' });
  };
  /** Modelo sem suporte a ferramentas: responde sem elas e avisa. */
  const answerWithoutTools = async () => {
    if (serviceTools?.tools.length) { delete assistant.services; assistant.servicesIgnored = true; onEvent({ type: 'connectors', unsupported: true }); }
    await recover(buildMessages(false, false), msgs => streamChat({ provider, model: modelID, messages: msgs, signal: controller.signal, onEvent: watched, effort }));
  };
  const runOnce = async () => {
    await prepareConnectors();
    messages = buildMessages(webTools);
    const withServices = provider.type !== 'chatgpt' && serviceTools?.tools.length ? serviceTools : null;
    const chatGate = () => createGate({ autonomy: 'ask', chatId: chat.id, username: req.user.username, emit: onEvent, signal: controller.signal, unattended });
    const imageCommand = !regenerate && !agentMode && /^\/imagem(?:\s+([\s\S]*))?$/i.exec(text);
    if (imageCommand) {
      const prompt = (imageCommand[1] || '').trim();
      if (!prompt) onEvent({ type: 'text', delta: 'Escreva o que você quer ver depois do comando, por exemplo: `/imagem um farol ao entardecer, estilo aquarela`.' });
      else {
        const config = imageConfig();
        if (!config.ready) onEvent({ type: 'text', delta: `Ainda não dá para gerar imagens: ${config.reason}` });
        else {
          onEvent({ type: 'status', status: `Gerando a imagem com ${config.model}…` });
          try {
            const { buffer, mime } = await generateImage(prompt, { signal: controller.signal });
            const stored = saveUpload(chat.id, { originalname: `imagem.${mime.includes('jpeg') ? 'jpg' : mime.includes('webp') ? 'webp' : 'png'}`, buffer });
            onEvent({ type: 'status', status: '' });
            onEvent({ type: 'text', delta: `![${prompt.replace(/[\[\]\n]/g, ' ').slice(0, 120)}](__imagens__/${stored})\n\n*Gerada por ${config.model} (${config.provider.name}).*` });
          } catch (error) {
            if (controller.signal.aborted) throw error;
            onEvent({ type: 'text', delta: `Não consegui gerar a imagem: ${error.message}` });
          }
        }
      }
    } else if (research && !agentMode) {
      await recover(messages, msgs => runResearch({ provider, model: modelID, messages: msgs, signal: controller.signal, onEvent: watched, effort }));
    } else if (agentMode) {
      const gate = createGate({ autonomy, chatId: chat.id, username: req.user.username, emit: onEvent, signal: controller.signal, unattended });
      const network = settings.agentNetwork !== false;
      const actions = makeActions({ owner: req.user.username, provider, model: modelID, root, scratch, network, webAllowed: network && web, signal: controller.signal, onEvent, effort,
        beforeDelegate: () => checkLimit(req.user, provider), afterDelegate: chars => recordUse(req.user, provider, { messages: 0, tokens: Math.ceil(chars / 4) }) });
      const ctx = { root, scratch, refRoot: refRoot(chat) || undefined, network, allowCommands: !workMode && settings.agentCommands !== false, gate, actions, ...(withServices ? { connectors: withServices } : {}) };
      if (provider.type === 'chatgpt') {
        const channel = openChannel(gate, actions);
        try {
          const agent = { ...ctx, autonomy, gateUrl: `http://127.0.0.1:${PORT}/api/agent-gate`, gateToken: channel.token };
          await keepGoing((msgs, listen) => streamChatGPT({ account: provider.id, model: modelID, messages: msgs, signal: controller.signal, onEvent: listen, agent, reasoningEffort: effort, web, connectors: codexConnectors }));
        } finally { channel.close(); }
      } else await keepGoing((msgs, listen) => runAgent({ provider, model: modelID, messages: msgs, ctx, signal: controller.signal, onEvent: listen, effort, contextTokens: modelContext, toolOutputMax: saver.compactTools ? TOOL_OUTPUT_SHORT : undefined, toolset: { files: true, web: webTools, readOnly: planMode, extras: Object.keys(actions), commands: ctx.allowCommands } }));
    } else if (codeRun && provider.type === 'chatgpt') {
      const agent = { root: codeRoot, scratch: codeRoot, network: false, allowCommands: false, autonomy: 'auto', toolset: 'code' };
      await recover(messages, msgs => streamChatGPT({ account: provider.id, model: modelID, messages: msgs, signal: controller.signal, onEvent: watched, agent, reasoningEffort: effort, web, connectors: codexConnectors }));
    } else if (codeRun) {
      try {
        await recover(messages, msgs => runAgent({
          provider, model: modelID, messages: msgs, signal: controller.signal, onEvent: watched, effort, contextTokens: modelContext,
          ctx: { root: codeRoot, scratch: codeRoot, network: true, allowCommands: false, ...(withServices ? { connectors: withServices, gate: chatGate() } : {}) }, toolOutputMax: saver.compactTools ? TOOL_OUTPUT_SHORT : undefined, toolset: { files: false, web: webTools, code: true }, maxSteps: 25
        }));
      } catch (error) {
        if (!error.noTools || controller.signal.aborted) throw error;
        onEvent({ type: 'code', unsupported: true });
        await answerWithoutTools();
      }
    } else if ((web || codexConnectors.length) && provider.type === 'chatgpt') {
      await recover(messages, msgs => streamChatGPT({ account: provider.id, model: modelID, messages: msgs, signal: controller.signal, onEvent: watched, reasoningEffort: effort, web, connectors: codexConnectors }));
    } else if (web || withServices) {
      try {
        await recover(messages, msgs => runAgent({
          provider, model: modelID, messages: msgs, signal: controller.signal, onEvent: watched, effort,
          ctx: { root: null, network: true, allowCommands: false, ...(withServices ? { connectors: withServices, gate: chatGate() } : {}) }, toolOutputMax: saver.compactTools ? TOOL_OUTPUT_SHORT : undefined, toolset: { files: false, web: webTools }, maxSteps: 25
        }));
      } catch (error) {
        // Modelo sem suporte a ferramentas: responde sem internet e avisa.
        if (!error.noTools || controller.signal.aborted) throw error;
        if (web) onEvent({ type: 'web', unsupported: true });
        await answerWithoutTools();
      }
    } else {
      await recover(messages, msgs => streamChat({ provider, model: modelID, messages: msgs, signal: controller.signal, onEvent: watched, effort }));
    }
  };
  try {
    for (;;) {
      try {
        await runOnce();
        // Resposta vazia também conta como falha: com outro modelo na fila, tenta o próximo.
        if (!assistant.text && !assistant.reasoning && !assistant.steps?.length && !controller.signal.aborted && nextInChain() >= 0) throw new Error('O modelo não retornou conteúdo.');
        break;
      } catch (error) {
        const nextIndex = !produced && !controller.signal.aborted ? nextInChain() : -1;
        if (nextIndex < 0) throw error;
        const next = chain[nextIndex];
        try { recordHealth(`${providerID}::${modelID}`, error.message || 'falhou'); } catch { /* informativo */ }
        (assistant.autoTried ||= []).push({ model: modelID, providerName: provider.name, error: String(error.message || '').slice(0, 200) });
        const failed = modelID;
        chainIndex = nextIndex;
        ({ providerID, modelID } = parseModelKey(next.key));
        provider = findProvider(providerID);
        webTools = web && provider.type !== 'chatgpt' && (!agentMode || settings.agentNetwork !== false);
        modelContext = Number(next.context) || 0;
        if (!modelContext) { try { modelContext = Number((await listProviderModels(provider)).models.find(m => m.id === modelID)?.context) || 0; } catch { /* sem listagem */ } }
        Object.assign(assistant, { model: modelID, providerID, providerName: provider.name });
        if (!auto) assistant.backup = true;
        assistant.text = ''; assistant.reasoning = '';
        send({ type: 'status', status: `${failed} não respondeu; tentando ${next.name || modelID} (${provider.name})…` });
        send({ type: 'model-switch', model: modelID, providerID, providerName: provider.name });
      }
    }
    if (!assistant.text && !assistant.reasoning && !assistant.steps?.length) assistant.error = 'O modelo não retornou conteúdo.';
  } catch (error) {
    if (controller.signal.aborted) assistant.stopped = true;
    else {
      assistant.error = error.message || 'Falha ao gerar a resposta.';
      const hint = errorHint(assistant.error);
      if (hint) assistant.errorHint = hint;
      recoveryLog = error.recoveryLog || [];
    }
  }
  // Parar no meio não gera erro em todos os provedores (o ChatGPT só encerra); a marca vale para todos.
  if (controller.signal.aborted) { assistant.stopped = true; delete assistant.error; }
  if (assistant.error) {
    // Sugere um modelo que respondeu bem recentemente (mesmo provedor primeiro).
    try {
      const health = healthMap();
      const okKeys = Object.entries(health).filter(([k, h]) => h.status === 'ok' && k !== `${providerID}::${modelID}` && canUse(req.user, k.split('::')[0])).sort((a, b) => b[1].at - a[1].at).map(([k]) => k);
      const sameProvider = okKeys.find(k => k.startsWith(`${providerID}::`));
      const suggestion = sameProvider || okKeys.find(k => k.startsWith('chatgpt::')) || okKeys[0];
      if (suggestion && suggestion !== `${providerID}::${modelID}`) assistant.suggest = suggestion;
    } catch { /* sem sugestão */ }
    logError({
      // Conversa temporária: o registro diz que houve falha, sem o texto (o erro pode citar a mensagem).
      kind: 'modelo', user: req.user.username, message: chat.temporary ? 'Falha numa conversa temporária (sem detalhes).' : assistant.error, hint: assistant.errorHint, category: failureKind(assistant.error),
      provider: provider.name, model: modelID, mode: research ? 'pesquisa' : workMode ? 'trabalho' : agentMode ? 'agente' : web ? 'internet' : chat.mode || 'chat',
      chatId: chat.id, adjust: assistant.adjusted, attempts: chat.temporary ? undefined : recoveryLog, promptChars: JSON.stringify(messages).length
    });
  }
  // Ferramentas que falharam (arquivo não encontrado, comando com erro…) também vão para o registro de falhas.
  for (const step of (assistant.steps || []).filter(st => st.status === 'error').slice(0, 10)) {
    logError({ kind: 'ferramenta', user: req.user.username, message: chat.temporary ? `${step.name}: falhou numa conversa temporária` : `${step.name}: ${step.error || step.summary || 'falhou'}`, provider: provider.name, model: modelID, mode: workMode ? 'trabalho' : agentMode ? 'agente' : codeRun ? 'código' : web ? 'internet' : chat.mode || 'chat', chatId: chat.id });
  }
  if (!assistant.stopped && !/^\/imagem/i.test(text)) { try { recordHealth(`${providerID}::${modelID}`, assistant.error || '', { detail: !chat.temporary }); } catch { /* registro é só informativo */ } }
  assistant.steps?.forEach(step => { if (step.status === 'running') step.status = 'stopped'; });
  assistant.approvals?.forEach(a => { if (a.status === 'pending') a.status = 'denied'; });
  // Sem alterações na pasta, o checkpoint não serve para nada.
  const changedFiles = assistant.steps?.some(st => st.status === 'done' && !st.service && !['list_files', 'read_file', 'search_files', 'web_search', 'read_url', 'update_todos'].includes(st.name));
  if (assistant.checkpoint && !changedFiles) delete assistant.checkpoint;
  if (!changedFiles) delete assistant.noCheckpoint;
  if (linked) assistant.folderName = path.basename(root);
  // Página HTML criada na pasta nesta resposta: vira artefato (abre no painel ao terminar).
  if (root || codeRoot) {
    const received = [...(assistant.steps || []).filter(s => s.name === 'download_url').map(s => String(s.args?.path || '').replace(/^\.?\//, '')), ...(req.files || []).map(f => path.basename(f.originalname))];
    try { const made = documentFiles(root || codeRoot, started, { skip: received }); if (made.length) assistant.documents = made; } catch { /* o painel Arquivos continua mostrando */ }
  }
  if (!assistant.error && (root || codeRoot)) {
    try {
      // Páginas baixadas da internet (leis, notícias) são fonte de pesquisa, não resultado: não viram cartão.
      const fetched = (assistant.steps || []).filter(s => s.name === 'download_url').map(s => String(s.args?.path || '').replace(/^\.?\//, ''));
      const pages = [...htmlFileArtifacts(root || codeRoot, started, { skip: fetched }), ...pptxFileArtifacts(root || codeRoot, started)];
      const inText = new Set(scanArtifacts(assistant.text).map(a => a.id));
      const extra = pages.filter(p => !inText.has(p.id));
      if (extra.length) assistant.fileArtifacts = extra;
    } catch { /* é só um atalho para abrir a página */ }
  }
  assistant.text = assistant.text.trim();
  assistant.durationMs = Date.now() - started;
  // Conta para o limite de uso de quem não é administrador (respostas com erro não contam).
  if (!assistant.error) {
    try {
      const u = assistant.usage || {};
      const counted = (Number(u.prompt_tokens ?? u.input_tokens) || 0) + (Number(u.completion_tokens ?? u.output_tokens) || 0);
      const tokens = counted || Math.ceil((JSON.stringify(messages).length + assistant.text.length) / 4);
      const intel = describeModel({ key: `${providerID}::${modelID}`, id: modelID, name: modelID }, provider);
      recordUse(req.user, provider, { tokens, costPerM: intel.billing === 'paid' ? intel.cost : null });
    } catch { /* o limite é só uma conta auxiliar */ }
  }
  keepVersions();
  if (!assistant.reasoning) delete assistant.reasoning;
  const fresh = getChat(chat.id);
  if (fresh) {
    fresh.messages = chat.messages.concat(assistant);
    fresh.model = chat.model;
    fresh.title = fresh.title === 'Nova conversa' ? chat.title : fresh.title;
    saveChat(fresh);
  }
  send({ type: 'done', message: assistant });
}

// ---------- Notebook (no estilo do NotebookLM) ----------
/** Modelos a tentar para um pedido interno (Notebook): o escolhido, ou os primeiros do Automático. */
async function modelCandidates(user, key) {
  let { providerID, modelID } = parseModelKey(key || getSettings().defaultModel || 'auto::');
  if (providerID && providerID !== 'auto') return [{ providerID, modelID }];
  const all = await listAllModels({});
  const usable = withIntel(all.models.filter(m => canUse(user, m.providerID)), all.providers, getSettings());
  const config = getAutoConfig(user.username);
  const strategy = STRATEGIES[modelID] ? modelID : config.strategy;
  return rankModels(usable, strategy, { order: config.order, health: healthMap(), quota: recentQuota() }).slice(0, 4).map(m => parseModelKey(m.key));
}
/** Chama o modelo e devolve o texto inteiro; no Automático, tenta o próximo se um falhar antes de responder. */
const TOO_LARGE = /too large|context (?:length|window)|maximum context|reduce (?:your|the) (?:message|prompt)|tokens per minute|\b413\b|prompt is too long|input.*too long/i;
async function completeText(user, key, build, { signal, onText } = {}) {
  // `build` pode ser a lista de mensagens ou uma função (tamanho do trecho -> mensagens):
  // se o modelo recusar por tamanho, tenta de novo com menos texto das fontes.
  if (typeof build !== 'function') return completeOnce(user, key, build, { signal, onText });
  let lastError;
  for (const budget of [CONTEXT_CHARS, 16_000, 6_000]) {
    try { return await completeOnce(user, key, build(budget), { signal, onText }); } catch (error) {
      lastError = error;
      if (signal?.aborted || !TOO_LARGE.test(error.message || '')) throw error;
    }
  }
  throw lastError;
}
async function completeOnce(user, key, messages, { signal, onText } = {}) {
  const candidates = await modelCandidates(user, key);
  if (!candidates.length) throw Object.assign(new Error('Nenhum modelo disponível. Escolha um modelo no topo do Notebook.'), { status: 400 });
  let lastError = null;
  for (const c of candidates) {
    if (!canUse(user, c.providerID)) { lastError = Object.assign(new Error('Seu usuário não tem acesso a este provedor.'), { status: 403 }); continue; }
    let provider;
    try { provider = findProvider(c.providerID); checkLimit(user, provider); } catch (error) { lastError = error; continue; }
    let text = '';
    try {
      await streamChat({ provider, model: c.modelID, messages, signal, onEvent: e => { if (e.type === 'text' && e.delta) { text += e.delta; onText?.(e.delta, text); } } });
      if (!text.trim()) throw new Error('O modelo não respondeu nada.');
      recordUse(user, provider, { tokens: Math.ceil((JSON.stringify(messages).length + text.length) / 4) });
      return { text, model: `${provider.name} · ${c.modelID}` };
    } catch (error) {
      if (signal?.aborted || text) throw error;
      lastError = error;
    }
  }
  throw lastError || new Error('Nenhum modelo respondeu.');
}

const nbRoute = fn => wrap(async (req, res) => {
  try { await fn(req, res); } catch (error) { if (!res.headersSent) res.status(error.status || 400).json({ error: error.message }); }
});
const ownNotebook = req => { const nb = getNotebook(req.user.username, req.params.id); if (!nb) throw Object.assign(new Error('Notebook não encontrado.'), { status: 404 }); return nb; };

app.get('/api/notebooks', nbRoute((req, res) => res.json({ notebooks: listNotebooks(req.user.username) })));
app.post('/api/notebooks', nbRoute((req, res) => res.json({ notebook: publicNotebook(createNotebook(req.user.username, req.body || {})) })));
app.get('/api/notebooks/:id', nbRoute((req, res) => res.json({ notebook: publicNotebook(ownNotebook(req)) })));
app.patch('/api/notebooks/:id', nbRoute((req, res) => res.json({ notebook: publicNotebook(renameNotebook(req.user.username, req.params.id, req.body?.title)) })));
app.delete('/api/notebooks/:id', nbRoute((req, res) => { stopRun(`nb:${ownNotebook(req).id}`); res.json({ ok: deleteNotebook(req.user.username, req.params.id) }); }));

// Fontes: arquivos (multipart "files"), link ({ url }) ou texto colado ({ text, name }).
app.post('/api/notebooks/:id/sources', uploadFiles, nbRoute(async (req, res) => {
  ownNotebook(req);
  const b = req.body || {};
  if ((req.files || []).length) {
    const { added, errors } = await addFileSources(req.user.username, req.params.id, req.files);
    return res.json({ added, errors, notebook: publicNotebook(ownNotebook(req)) });
  }
  if (b.url) {
    const src = await addUrlSource(req.user.username, req.params.id, b.url, { signal: AbortSignal.timeout(60_000) });
    return res.json({ added: [src], errors: [], notebook: publicNotebook(ownNotebook(req)) });
  }
  const src = addTextSource(req.user.username, req.params.id, { name: b.name, text: b.text });
  res.json({ added: [src], errors: [], notebook: publicNotebook(ownNotebook(req)) });
}));
app.get('/api/notebooks/:id/sources/:sid', nbRoute((req, res) => {
  const nb = ownNotebook(req);
  const src = nb.sources.find(s => s.id === req.params.sid);
  if (!src) return res.status(404).json({ error: 'Fonte não encontrada.' });
  res.json({ source: { id: src.id, name: src.name, url: src.url, kind: src.kind, chars: src.chars }, text: sourceText(nb, src) });
}));
app.patch('/api/notebooks/:id/sources/:sid', nbRoute((req, res) => { updateSource(req.user.username, req.params.id, req.params.sid, req.body || {}); res.json({ notebook: publicNotebook(ownNotebook(req)) }); }));
app.delete('/api/notebooks/:id/sources/:sid', nbRoute((req, res) => { removeSource(req.user.username, req.params.id, req.params.sid); res.json({ notebook: publicNotebook(ownNotebook(req)) }); }));

// Visão geral: título, resumo e perguntas sugeridas (gerada quando as fontes mudam).
app.post('/api/notebooks/:id/overview', nbRoute(async (req, res) => {
  const nb = ownNotebook(req);
  if (!nb.sources.some(s => s.enabled !== false)) return res.json({ notebook: publicNotebook(nb) });
  const { text } = await completeText(req.user, req.body?.model, budget => overviewMessages(nb, Math.min(budget, 30_000)), { signal: AbortSignal.timeout(120_000) });
  const data = parseJsonLoose(text);
  if (!data?.resumo) throw new Error('O modelo não devolveu o resumo no formato esperado. Tente outro modelo.');
  const overview = { titulo: String(data.titulo || '').slice(0, 100), resumo: String(data.resumo).slice(0, 2000), perguntas: (Array.isArray(data.perguntas) ? data.perguntas : []).map(q => String(q).slice(0, 240)).slice(0, 4), at: Date.now() };
  res.json({ notebook: publicNotebook(setOverview(req.user.username, req.params.id, overview, { retitle: true })) });
}));

// Conversa com as fontes (resposta em tempo real, com citações).
app.post('/api/notebooks/:id/chat', nbRoute(async (req, res) => {
  const nb = ownNotebook(req);
  const question = String(req.body?.text || '').trim().slice(0, 8000);
  if (!question) return res.status(400).json({ error: 'Escreva uma pergunta.' });
  let { ctx } = chatMessages(nb, question);
  const controller = new AbortController();
  const owner = req.user.username;
  const run = openRun({ chatId: `nb:${nb.id}`, owner, controller });
  if (!run) return res.status(409).json({ error: 'Este notebook ainda está respondendo à pergunta anterior.', running: true });
  const answer = { question, text: '', citations: ctx.citations };
  run.track(answer);
  run.attach(res);
  const save = (text, extra = {}) => appendChat(owner, nb.id, [
    { id: newId('q'), role: 'user', text: question, at: Date.now() },
    { id: newId('a'), role: 'assistant', text, at: Date.now(), ...extra }
  ]);
  run.emit({ type: 'citations', citations: ctx.citations });
  try {
    const build = budget => {
      const built = chatMessages(nb, question, budget);
      if (budget !== CONTEXT_CHARS) { ctx = built.ctx; answer.citations = ctx.citations; run.emit({ type: 'citations', citations: ctx.citations }); }
      return built.messages;
    };
    const { text, model } = await completeText(req.user, req.body?.model, build, { signal: controller.signal, onText: delta => { answer.text += delta; run.emit({ type: 'text', delta }); } });
    if (controller.signal.aborted) throw new Error('Interrompido.'); // nem todo provedor avisa a interrupção com erro
    save(text, { citations: Object.fromEntries(Object.entries(ctx.citations).filter(([n]) => text.includes(`[${n}]`))), model });
    run.emit({ type: 'done', model });
  } catch (error) {
    // Ninguém olhando: a falha fica na conversa, para a pergunta não sumir sem explicação.
    if (!controller.signal.aborted && !run.clients) { try { save(`Não consegui responder: ${error.message}`); } catch { /* notebook apagado */ } }
    run.emit({ type: 'error', error: controller.signal.aborted ? 'Interrompido.' : error.message });
  } finally { run.close(); }
}));
// A tela volta e se liga à resposta em andamento (204: não há nenhuma).
app.get('/api/notebooks/:id/chat/run', nbRoute((req, res) => {
  const run = getRun(`nb:${ownNotebook(req).id}`);
  if (!run) return res.status(204).end();
  run.attach(res, { resume: true });
}));
app.post('/api/notebooks/:id/chat/stop', nbRoute((req, res) => res.json({ ok: stopRun(`nb:${ownNotebook(req).id}`) })));
app.delete('/api/notebooks/:id/chat', nbRoute((req, res) => { stopRun(`nb:${ownNotebook(req).id}`); res.json({ ok: clearChat(req.user.username, req.params.id) }); }));

// Estúdio: gera em segundo plano; a tela acompanha pelo GET do notebook.
const studioJobs = new Map(); // id da saída -> AbortController
app.post('/api/notebooks/:id/studio', nbRoute(async (req, res) => {
  const nb = ownNotebook(req);
  const b = req.body || {};
  const type = String(b.type || '');
  const options = { focus: b.focus, theme: b.theme, format: b.format, length: b.length };
  studioMessages(nb, type, options); // valida antes de criar a saída
  if (type === 'infoimg') { const cfg = imageConfig(); if (!cfg.ready) return res.status(400).json({ error: cfg.reason }); }
  const out = startOutput(req.user.username, req.params.id, type, options);
  const owner = req.user.username;
  const user = req.user;
  const controller = new AbortController();
  studioJobs.set(out.id, controller);
  res.json({ output: out, notebook: publicNotebook(ownNotebook(req)) });
  (async () => {
    try {
      patchOutput(owner, nb.id, out.id, { progress: type === 'audio' ? 'Escrevendo o roteiro…' : 'Escrevendo…' });
      const { text, model } = await completeText(user, b.model, budget => studioMessages(nb, type, { ...options, budget }).messages, { signal: controller.signal });
      if (type === 'infoimg') {
        const brief = parseImageBrief(text);
        if (!brief.prompt) throw new Error('O modelo não devolveu um roteiro de imagem válido. Tente outro modelo.');
        patchOutput(owner, nb.id, out.id, { title: brief.title || out.title, progress: 'Desenhando o infográfico…', model });
        let made;
        try { made = await generateImage(brief.prompt, { size: '1536x1024', signal: controller.signal }); } catch (e) { if (controller.signal.aborted) throw e; made = await generateImage(brief.prompt, { signal: controller.signal }); }
        const image = saveOutputImage(nb.id, out.id, made.buffer, made.mime);
        patchOutput(owner, nb.id, out.id, { status: 'pronto', progress: '', image, content: brief.prompt, finishedAt: Date.now() });
        return;
      }
      if (type !== 'audio') { finishOutput(owner, nb.id, out.id, text, { model }); return; }
      const script = parseScript(text);
      if (script.lines.length < 4) throw new Error('O modelo não devolveu um roteiro válido. Tente outro modelo.');
      patchOutput(owner, nb.id, out.id, { title: script.title || out.title, progress: 'Gravando as vozes…', model });
      const audio = await renderAudio(owner, nb.id, out.id, script, { signal: controller.signal, onProgress: progress => patchOutput(owner, nb.id, out.id, { progress }) });
      patchOutput(owner, nb.id, out.id, { status: 'pronto', progress: '', audio, content: script.lines.map(l => `**${l.speaker === 'A' ? 'Ana' : 'Bruno'}:** ${l.text}`).join('\n\n'), finishedAt: Date.now() });
    } catch (error) {
      patchOutput(owner, nb.id, out.id, { status: 'erro', progress: '', error: controller.signal.aborted ? 'Cancelado.' : error.message });
      if (!controller.signal.aborted) logError({ kind: 'notebook', user: owner, message: `${type}: ${error.message}` });
    } finally { studioJobs.delete(out.id); }
  })();
}));
app.patch('/api/notebooks/:id/outputs/:oid', nbRoute((req, res) => { editOutput(req.user.username, req.params.id, req.params.oid, req.body || {}); res.json({ notebook: publicNotebook(ownNotebook(req)) }); }));
app.delete('/api/notebooks/:id/outputs/:oid', nbRoute((req, res) => {
  ownNotebook(req);
  studioJobs.get(req.params.oid)?.abort();
  removeOutput(req.user.username, req.params.id, req.params.oid);
  res.json({ notebook: publicNotebook(ownNotebook(req)) });
}));
app.get('/api/notebooks/:id/outputs/:oid/image', nbRoute((req, res) => {
  ownNotebook(req);
  const file = outputImageFile(req.user.username, req.params.id, req.params.oid);
  if (!file) return res.status(404).json({ error: 'Imagem não encontrada.' });
  if (req.query.download === '1') res.setHeader('Content-Disposition', `attachment; filename="infografico${path.extname(file)}"`);
  res.sendFile(file);
}));
// Áudio: "episodio" (tudo junto) ou o número da fala.
app.get('/api/notebooks/:id/outputs/:oid/audio/:file', nbRoute((req, res) => {
  ownNotebook(req);
  const name = /^\d+$/.test(req.params.file) ? audioSegmentName(req.user.username, req.params.id, req.params.oid, req.params.file) : req.params.file;
  const file = audioFile(req.user.username, req.params.id, req.params.oid, name);
  if (!file) return res.status(404).json({ error: 'Áudio não encontrado.' });
  if (req.query.download === '1') res.setHeader('Content-Disposition', `attachment; filename="resumo-em-audio${path.extname(file)}"`);
  res.sendFile(file);
}));

// ---------- Extensão do navegador (Edge/Chrome) ----------
// A extensão controla as abas; o servidor só conversa com o modelo e devolve as chamadas de ferramenta.
const browserAllowed = (user, providerID) => {
  try { return canUse(user, providerID) && Boolean(findProvider(providerID)); } catch { return false; }
};
app.get('/api/browser/models', wrap(async (req, res) => {
  if (!req.user.agent) return res.status(403).json({ error: 'Seu usuário não tem o modo Agente liberado (peça ao administrador em Configurações → Usuários).' });
  const all = await listAllModels({});
  const usable = withIntel(all.models.filter(m => browserAllowed(req.user, m.providerID)), all.providers, getSettings());
  const models = rankModels(usable, getAutoConfig(req.user.username).strategy, { order: getAutoConfig(req.user.username).order, health: healthMap(), quota: recentQuota() });
  res.json({ models: models.map(m => ({ key: m.key, name: m.name, providerName: m.providerName, vision: Boolean(m.vision), index: m.intel?.index ?? null, effort: m.effort?.levels?.length ? { levels: m.effort.levels, default: m.effort.default || '' } : null })), defaultModel: models[0]?.key || '' });
}));
app.post('/api/browser/step', wrap(async (req, res) => {
  if (!req.user.agent) return res.status(403).json({ error: 'Seu usuário não tem o modo Agente liberado (peça ao administrador em Configurações → Usuários).' });
  const messages = sanitizeBrowserMessages(req.body?.messages);
  if (!messages.length) return res.status(400).json({ error: 'Nada para responder.' });
  // Modelo pedido e, se falhar antes de responder, as reservas (modelos com ferramentas, sem a conta do ChatGPT).
  const { providerID: wantedProvider, modelID: wantedModel } = parseModelKey(req.body?.model);
  let keys = [];
  if (wantedProvider && wantedModel && wantedProvider !== 'auto') keys = backupChain(`${wantedProvider}::${wantedModel}`, backupInfo(req.user).effective.keys, k => browserAllowed(req.user, parseModelKey(k).providerID));
  if (!keys.length || !browserAllowed(req.user, wantedProvider)) {
    const all = await listAllModels({});
    const usable = withIntel(all.models.filter(m => browserAllowed(req.user, m.providerID)), all.providers, getSettings());
    const config = getAutoConfig(req.user.username);
    const ranked = rankModels(usable, config.strategy, { order: config.order, health: healthMap(), quota: recentQuota() }).slice(0, 6).map(m => m.key);
    if (wantedProvider && wantedProvider !== 'auto' && browserAllowed(req.user, wantedProvider)) keys = backupChain(`${wantedProvider}::${wantedModel}`, ranked);
    else keys = ranked;
  }
  if (!keys.length) return res.status(400).json({ error: 'Nenhum modelo disponível para o navegador.' });
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.flushHeaders?.();
  const send = payload => { if (!res.writableEnded) res.write(`data: ${JSON.stringify(payload)}\n\n`); };
  const controller = new AbortController();
  res.on('close', () => { if (!res.writableFinished) controller.abort(); });
  const settings = getSettings();
  const system = [settings.systemPrompt?.trim(), BROWSER_PROMPT].filter(Boolean).join('\n\n');
  const effort = normalizeEffort(req.body?.effort);
  let lastError = null;
  for (let i = 0; i < keys.length; i += 1) {
    const { providerID, modelID } = parseModelKey(keys[i]);
    let provider;
    try { provider = findProvider(providerID); checkLimit(req.user, provider); } catch (error) { lastError = error; if (error.limit) break; continue; }
    let produced = false;
    let usage = null;
    try {
      let result;
      if (provider.type === 'chatgpt') {
        // A conta do ChatGPT não recebe ferramentas nativas: as ações vão e voltam como texto (<tool_call>).
        let raw = '';
        await streamChatGPT({
          account: provider.id, model: modelID, signal: controller.signal, reasoningEffort: effort, browser: true,
          messages: [{ role: 'system', content: `${system}\n\n${textToolsPrompt()}` }, ...flattenForText(messages)],
          onEvent: event => {
            if (event.type === 'text') raw += event.delta;
            if (event.type === 'reasoning') { produced = true; send({ type: 'reasoning', delta: event.delta }); }
            if (event.type === 'usage') usage = event.usage;
          }
        });
        const parsed = parseTextToolCalls(raw);
        if (!parsed.text && !parsed.calls.length) throw new Error('resposta vazia');
        if (parsed.text) { produced = true; send({ type: 'text', delta: parsed.text }); }
        result = { text: parsed.text, toolCalls: parsed.calls, finishReason: parsed.calls.length ? 'tool_calls' : 'stop', reasoningContent: '' };
      } else {
        result = await streamChatWithTools({
          provider, model: modelID, messages: [{ role: 'system', content: system }, ...messages], tools: BROWSER_TOOLS, signal: controller.signal, effort,
          onEvent: event => {
            if (event.type === 'text' || event.type === 'reasoning') { produced = true; send({ type: event.type, delta: event.delta }); }
            if (event.type === 'usage') usage = event.usage;
          }
        });
      }
      const tokens = Number(usage?.total_tokens) || (Number(usage?.prompt_tokens) || 0) + (Number(usage?.completion_tokens) || 0) || Math.ceil(JSON.stringify(messages).length / 4);
      try { recordUse(req.user, provider, { messages: req.body?.first ? 1 : 0, tokens }); } catch { /* informativo */ }
      try { recordHealth(`${providerID}::${modelID}`, ''); } catch { /* informativo */ }
      send({
        type: 'done', model: modelID, providerName: provider.name, switched: i > 0, finishReason: result.finishReason,
        message: {
          role: 'assistant', content: result.text || '',
          ...(result.toolCalls.length ? { tool_calls: result.toolCalls.map(c => ({ id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments || '{}' }, ...(c.extra_content ? { extra_content: c.extra_content } : {}) })) } : {}),
          ...(result.reasoningContent ? { reasoning_content: result.reasoningContent } : {})
        }
      });
      return res.end();
    } catch (error) {
      lastError = error;
      if (controller.signal.aborted) return res.end();
      try { recordHealth(`${providerID}::${modelID}`, error.message || 'falhou'); } catch { /* informativo */ }
      logError({ kind: 'modelo', user: req.user.username, message: error.message, hint: errorHint(error.message), category: failureKind(error.message), provider: provider.name, model: modelID, mode: 'navegador' });
      if (produced) break;
      if (i + 1 < keys.length) send({ type: 'status', status: `${modelID} não respondeu; tentando ${parseModelKey(keys[i + 1]).modelID}…` });
    }
  }
  send({ type: 'error', error: lastError?.message || 'Não consegui obter resposta do modelo.', hint: errorHint(lastError?.message) || '' });
  res.end();
}));

// Baixar a extensão (zip pronto para o navegador escolhido: edge, chrome, firefox ou safari).
app.get('/api/browser/extension.zip', wrap(async (req, res) => {
  const browser = String(req.query.browser || 'edge').toLowerCase();
  if (!isBrowser(browser)) return res.status(400).json({ error: 'Navegador desconhecido. Use edge, chrome, firefox ou safari.' });
  if (!fs.existsSync(EXTENSION_DIR)) return res.status(404).json({ error: 'A pasta da extensão não está nesta instalação.' });
  const { default: JSZip } = await import('jszip');
  const zip = new JSZip();
  for (const [rel, data] of buildFiles(browser)) zip.file(`${BROWSERS[browser].folder}/${rel}`, data);
  res.setHeader('Content-Type', 'application/zip');
  res.setHeader('Content-Disposition', `attachment; filename*=UTF-8''${BROWSERS[browser].folder}.zip`);
  res.send(await zip.generateAsync({ type: 'nodebuffer', compression: 'DEFLATE' }));
}));

// Conserto automático de diagrama/gráfico que não abriu: devolve só o código corrigido.
app.post('/api/repair-block', wrap(async (req, res) => {
  const { kind, code, error, model } = req.body || {};
  const messages = repairMessages(String(kind || ''), code, error);
  const { text } = await completeText(req.user, typeof model === 'string' ? model : '', messages, { signal: AbortSignal.timeout(90_000) });
  res.json({ code: cleanRepair(text, kind) });
}));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Rota não encontrada.' }));

// Em produção, o mesmo servidor entrega a interface compilada.
if (fs.existsSync(DIST)) {
  app.use(express.static(DIST));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(DIST, 'index.html')));
} else {
  app.get('/', (_req, res) => res.type('text').send('Interface não compilada. Rode "npm run build" ou use "npm run dev".'));
}

sweepTemporary();
setInterval(sweepTemporary, 30 * 60000).unref();
try { recoverStuckOutputs(); } catch (error) { console.error(`Notebook: ${error.message}`); }
app.listen(PORT, HOST, () => {
  startScheduler(PORT);
  console.log(`\nCazia ${VERSION} rodando em http://${HOST === '0.0.0.0' ? 'localhost' : HOST}:${PORT}`);
  if ((getSettings().remoteAccess && process.env.CASA_TUNNEL !== '0') || process.env.CASA_TUNNEL === '1') {
    console.log('Acesso de qualquer lugar: iniciando túnel Cloudflare…');
    startTunnel(PORT);
  }
  // Publica o endereço fixo no site só no programa de verdade (cópias de teste rodam com CASA_TUNNEL=0).
  // A versão subiu bem: 20 s depois, conclui a atualização (se houver) e zera o contador de quedas.
  setTimeout(() => markBootOk(logError), 20000);
  // Bibliotecas novas do Python da Cazia (só no programa de verdade; cópias de teste usam CASA_DATA_DIR).
  if (!process.env.CASA_DATA_DIR) setTimeout(() => ensurePythonLibraries(), 30_000).unref();
  // Verifica atualizações uma vez por dia (o aviso aparece só para administradores).
  if (process.env.CAZIA_UPDATE_CHECK !== '0' && process.env.CASA_TUNNEL !== '0') {
    const daily = () => checkUpdate({ force: true }).catch(() => {});
    setTimeout(daily, 60000).unref();
    setInterval(daily, 24 * 3600 * 1000).unref();
  }
  if (FIXED_URL) { console.log(`Endereço fixo: ${FIXED_URL}`); if (process.env.CASA_TUNNEL !== '0') publishSiteAddress(FIXED_URL); }
  const enabled = getSettings().providers.filter(p => p.enabled).map(p => p.name);
  console.log(`Site: https://jesuspity.github.io/Cazia/ (conecta neste programa)`);
  console.log(`Usuários: ${loadUsers().map(u => u.username).join(', ') || 'NENHUM'} — edite ${USERS_FILE}`);
  console.log(`Provedores ativos: ${enabled.join(', ') || 'nenhum (configure em ⚙ Configurações)'}\n`);
});
