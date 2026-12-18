// Atualizar pelo botão: verifica o GitHub (origin/main), baixa com fast-forward, instala dependências,
// compila, roda os testes e reinicia sob o vigia (launchd). Se algo falhar, volta sozinho para a
// versão anterior. Nunca usa reset --hard, stash, clean nem troca de branch; data/, users.json,
// apis.json e as pastas de login não são versionados, então não são tocados.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = process.env.CAZIA_UPDATE_ROOT || path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const DATA_DIR = process.env.CASA_DATA_DIR || path.join(ROOT, 'data');
export const STATE_FILE = path.join(DATA_DIR, 'update-state.json');
const IGNORED_DIRTY = new Set(['public/acesso.json']);
const CHECK_TTL = 10 * 60 * 1000;
export const CRASH_WINDOW_MS = 2 * 60 * 1000;
export const CRASH_LIMIT = 3;

// ---------- Execuções de IA em andamento (respostas, agente, agendamentos) ----------
let active = 0;
/** Marca o início de uma execução; devolve a função que marca o fim (pode ser chamada mais de uma vez). */
export function beginRun() {
  active += 1;
  let done = false;
  return () => { if (!done) { done = true; active = Math.max(0, active - 1); } };
}
export const activeRuns = () => active;

// ---------- Utilidades puras (testadas) ----------
export function cmpVersion(a, b) {
  const pa = String(a || '').split('.').map(n => parseInt(n, 10) || 0);
  const pb = String(b || '').split('.').map(n => parseInt(n, 10) || 0);
  for (let i = 0; i < 3; i += 1) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

/** Trecho do CHANGELOG com as versões depois de `from` até `to` (inclusive). */
export function changelogBetween(text, from, to) {
  const sections = [];
  let current = null;
  for (const line of String(text || '').split('\n')) {
    const head = line.match(/^##\s+v?(\d+\.\d+\.\d+)\b/);
    if (head) { current = { version: head[1], lines: [line] }; sections.push(current); continue; }
    if (current) current.lines.push(line);
  }
  return sections
    .filter(s => cmpVersion(s.version, from) > 0 && (!to || cmpVersion(s.version, to) <= 0))
    .map(s => s.lines.join('\n').trim())
    .join('\n\n')
    .slice(0, 12000);
}

/** Linhas de `git status --porcelain` que contam como alteração local (fora as do próprio programa). */
export function filterDirty(porcelain) {
  return String(porcelain || '').split('\n').map(l => l.replace(/\s+$/, '')).filter(Boolean)
    .map(l => ({ code: l.slice(0, 2).trim(), file: l.slice(3).replace(/^"|"$/g, '') }))
    .filter(e => !IGNORED_DIRTY.has(e.file));
}

/** Pode atualizar agora? Devolve { ok } ou { ok: false, code, message } em português. */
export function precheck({ branch, dirty = [], behind = 0, active: running = 0 }) {
  if (branch !== 'main') return { ok: false, code: 'branch', message: `A cópia está no branch “${branch || '?'}”. A atualização só funciona no branch main.` };
  if (dirty.length) return { ok: false, code: 'dirty', message: `Há ${dirty.length} alteração(ões) local(is) nos arquivos do programa. Guarde ou desfaça antes de atualizar.`, files: dirty.map(d => d.file) };
  if (!(behind > 0)) return { ok: false, code: 'uptodate', message: 'O programa já está na versão mais recente.' };
  if (running > 0) return { ok: false, code: 'busy', message: `Há ${running} resposta(s) de IA em andamento (conversa, Agente ou agendamento). Espere terminar ou peça para atualizar quando acabar.` };
  return { ok: true };
}

/**
 * Registra uma subida do servidor depois de uma atualização e decide se é preciso voltar
 * para a versão anterior: 3 subidas seguidas em menos de 2 minutos sem chegar ao "bootOk".
 */
export function crashDecision(state, now = Date.now()) {
  if (!state?.pending || !state.prev) return { rollback: false, state };
  const boots = [...(state.boots || []).filter(t => now - t < CRASH_WINDOW_MS), now];
  const next = { ...state, boots };
  return { rollback: boots.length >= CRASH_LIMIT, state: next };
}

/**
 * Assinatura das dependências (package.json + package-lock.json sem a versão do próprio programa):
 * trocar só a versão não obriga a reinstalar tudo.
 */
export function depsSignature(pkgText, lockText) {
  let pkg = {};
  let lock = {};
  try { pkg = JSON.parse(pkgText || '{}'); } catch { return `bad:${pkgText?.length}`; }
  try { lock = JSON.parse(lockText || '{}'); } catch { lock = { raw: lockText }; }
  const pick = o => ({ dependencies: o.dependencies, devDependencies: o.devDependencies, optionalDependencies: o.optionalDependencies, overrides: o.overrides });
  const packages = { ...(lock.packages || {}) };
  if (packages['']) packages[''] = pick(packages['']);
  return JSON.stringify({ pkg: pick(pkg), lock: { ...lock, name: undefined, version: undefined, packages } });
}

/**
 * Dependências do package.json que não estão instaladas em node_modules (ex.: alguém trocou o código
 * sem rodar npm install). Nesse caso é preciso instalar mesmo que a lista não tenha mudado.
 */
export function missingDeps(root = ROOT) {
  let pkg = {};
  try { pkg = JSON.parse(fs.readFileSync(path.join(root, 'package.json'), 'utf8')); } catch { return []; }
  const names = Object.keys({ ...(pkg.dependencies || {}), ...(pkg.devDependencies || {}) });
  return names.filter(name => !fs.existsSync(path.join(root, 'node_modules', name, 'package.json')));
}

// ---------- Estado em disco ----------
export function readState() { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return {}; } }
export function writeState(value) { fs.mkdirSync(path.dirname(STATE_FILE), { recursive: true }); fs.writeFileSync(STATE_FILE, `${JSON.stringify(value, null, 2)}\n`); }

// ---------- Comandos ----------
// Ambiente limpo para npm e testes: sem as variáveis da própria Cazia (dados, túnel, vigia).
export const cleanEnv = () => Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(CASA_|CAZIA_|INVOCATION_ID$)/.test(k)));
export function run(cmd, args, { timeout = 120000, cwd = ROOT, env } = {}) {
  return new Promise(resolve => {
    execFile(cmd, args, { cwd, timeout, maxBuffer: 20 * 1024 * 1024, windowsHide: true, env: env || process.env }, (error, stdout, stderr) => {
      resolve({ ok: !error, code: error?.code ?? 0, stdout: String(stdout || ''), stderr: String(stderr || ''), error: error ? (error.killed ? `tempo esgotado (${Math.round(timeout / 1000)} s)` : error.message) : '' });
    });
  });
}
export const git = (args, opts = {}) => run('git', args, { timeout: 60000, ...opts });
const npmCli = () => {
  const local = path.join(path.dirname(process.execPath), process.platform === 'win32' ? 'npm.cmd' : 'npm');
  return fs.existsSync(local) ? local : 'npm';
};
// Sem caminhos absolutos (a pasta do programa pode ter o nome ou o e-mail do usuário).
const HOME = process.env.HOME || '';
export const scrubPaths = text => String(text).split(ROOT).join('.').split(encodeURI(ROOT)).join('.').split(HOME).join('~');
/**
 * Resumo de uma falha de comando para mostrar na tela. Nos testes, vai direto à seção "failing tests"
 * (nome e motivo de cada teste que falhou) e corta linhas enormes, como um texto de prompt inteiro
 * impresso numa comparação, que escondiam o nome do teste.
 */
export function failureTail(text) {
  const lines = String(text || '').trim().split('\n').map(l => (l.length > 260 ? `${l.slice(0, 260)}…` : l));
  const at = lines.findIndex(l => /^✖ failing tests:/.test(l));
  if (at >= 0) return lines.slice(at, at + 40).join('\n');
  const failed = lines.filter(l => /^\s*✖ /.test(l));
  return (failed.length ? [...failed.slice(0, 15), '…', ...lines.slice(-8)] : lines.slice(-15)).join('\n');
}
export const tail = r => scrubPaths(`${r.error}\n${failureTail(r.stderr || r.stdout)}`.trim()).slice(-2500);
export const localVersion = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; } catch { return '?'; } };
// Quem reinicia o programa depois de atualizar: o vigia do macOS (launchd, CAZIA_SUPERVISED=1)
// ou o systemd do Linux (que define INVOCATION_ID). No systemd, sair com código diferente de zero
// faz o serviço subir de novo com Restart=on-failure ou Restart=always.
export const restartMode = () => (process.env.CAZIA_SUPERVISED === '1' ? 'launchd' : process.env.INVOCATION_ID ? 'systemd' : '');
export const isSupervised = () => Boolean(restartMode());
export const RESTART_EXIT_CODE = 75;
export const restartExitCode = () => (restartMode() === 'systemd' ? RESTART_EXIT_CODE : 0);
// Versão que está rodando (lida ao abrir o programa). Se os arquivos forem de outra versão,
// a atualização foi instalada e falta reiniciar.
const RUNNING = localVersion();
export const restartHint = () => (process.platform === 'linux'
  ? 'Reinicie o serviço da Cazia (sudo systemctl restart cazia) ou o programa.'
  : 'Feche e abra o programa (start.command). Para reiniciar sozinho, instale o serviço uma vez: zsh scripts/instalar-servico.sh.');

// ---------- Verificar ----------
let cache = null;
export async function checkUpdate({ force = false } = {}) {
  if (!force && cache && Date.now() - cache.at < CHECK_TTL) return cache;
  const base = { at: Date.now(), current: localVersion(), running: RUNNING, needsRestart: localVersion() !== RUNNING, supervised: isSupervised(), restartHint: restartHint() };
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim();
  const fetched = await git(['fetch', 'origin', 'main']);
  if (!fetched.ok) { cache = { ...base, branch, error: `Não consegui falar com o GitHub: ${tail(fetched)}` }; return cache; }
  let latest = '?';
  try { latest = JSON.parse((await git(['show', 'origin/main:package.json'])).stdout).version; } catch { /* sem package.json remoto */ }
  const behind = Number((await git(['rev-list', '--count', 'HEAD..origin/main'])).stdout.trim()) || 0;
  const changelog = changelogBetween((await git(['show', 'origin/main:CHANGELOG.md'])).stdout, base.current, latest);
  const dirty = filterDirty((await git(['status', '--porcelain'])).stdout).map(d => d.file);
  cache = { ...base, branch, latest, behind, available: behind > 0, changelog, dirty };
  return cache;
}
export const cachedCheck = () => cache;

// ---------- Aplicar ----------
const STEPS = [
  ['download', 'Baixando a nova versão'],
  ['deps', 'Instalando dependências'],
  ['build', 'Compilando a interface'],
  ['test', 'Rodando os testes'],
  ['restart', 'Reiniciando']
];
let job = null;
export const updateStatus = () => job || { phase: 'idle' };

function newJob() {
  job = { phase: 'running', startedAt: Date.now(), steps: STEPS.map(([id, label]) => ({ id, label, status: 'pending' })), error: '', message: '' };
  return job;
}
const step = (id, status, detail = '') => { const s = job.steps.find(x => x.id === id); if (s) Object.assign(s, { status, ...(detail ? { detail } : {}) }); };

async function installDeps() {
  let r = await run(npmCli(), ['ci', '--no-audit', '--no-fund'], { timeout: 10 * 60000, env: cleanEnv() });
  if (!r.ok) r = await run(npmCli(), ['install', '--no-audit', '--no-fund'], { timeout: 10 * 60000, env: cleanEnv() });
  return r.ok ? { ok: true } : { ok: false, detail: tail(r) };
}
async function buildUi() {
  const r = await run(process.execPath, [path.join('node_modules', 'vite', 'bin', 'vite.js'), 'build'], { timeout: 5 * 60000, env: cleanEnv() });
  return r.ok ? { ok: true } : { ok: false, detail: tail(r) };
}
/** Instala dependências (se mudaram) e compila a versão que estiver no disco (usado para voltar). */
export async function installAndBuild({ deps }) {
  if (deps || missingDeps().length) { const d = await installDeps(); if (!d.ok) return { ...d, where: 'deps' }; }
  const b = await buildUi();
  return b.ok ? b : { ...b, where: 'build' };
}

/** Volta para a revisão `prev` mantendo o que não é versionado (reset --keep), reinstala e recompila. */
export async function rollbackTo(prev, { depsChanged = true } = {}) {
  const r = await git(['reset', '--keep', prev]);
  if (!r.ok) return { ok: false, detail: `Não consegui voltar para a versão anterior: ${tail(r)}` };
  const built = await installAndBuild({ deps: depsChanged });
  return built.ok ? { ok: true } : { ok: false, detail: `Voltei o código, mas a versão anterior não compilou: ${built.detail}` };
}

/**
 * Faz a atualização. `log(entry)` grava no registro de falhas; `onRestart()` é chamado no fim
 * (sob o vigia, encerra o processo para ele subir de novo com a versão nova).
 */
export async function applyUpdate({ wait = false, log = () => {}, onRestart = () => {} } = {}) {
  if (job?.phase === 'running' || job?.phase === 'waiting') return { ok: false, code: 'running', message: 'Já há uma atualização em andamento.' };
  const info = await checkUpdate({ force: true });
  if (info.error) return { ok: false, code: 'network', message: info.error };
  let pre = precheck({ branch: info.branch, dirty: info.dirty.map(file => ({ file })), behind: info.behind, active: activeRuns() });
  if (!pre.ok && pre.code === 'busy' && wait) {
    // Espera as respostas em andamento terminarem: tenta a cada 15 s, por até 10 min.
    job = { phase: 'waiting', startedAt: Date.now(), steps: [], message: 'Esperando as respostas em andamento terminarem…', error: '' };
    const deadline = Date.now() + 10 * 60000;
    while (activeRuns() > 0 && Date.now() < deadline) await new Promise(r => setTimeout(r, Number(process.env.CAZIA_UPDATE_WAIT_MS) || 15000));
    job = null;
    if (activeRuns() > 0) return { ok: false, code: 'busy', message: 'As respostas em andamento não terminaram em 10 minutos. Tente de novo mais tarde.' };
    pre = precheck({ branch: info.branch, dirty: info.dirty.map(file => ({ file })), behind: info.behind, active: 0 });
  }
  if (!pre.ok) return pre;

  newJob();
  const from = info.current;
  const prev = (await git(['rev-parse', 'HEAD'])).stdout.trim();
  writeState({ ...readState(), prev, from, phase: 'applying', startedAt: Date.now() });

  step('download', 'running');
  let pull = await git(['pull', '--ff-only', 'origin', 'main'], { timeout: 120000 });
  // Versões feitas pela própria Cazia (Erros e aprimoramentos) deixam commits locais: junta com a do GitHub.
  if (!pull.ok && Number((await git(['rev-list', '--count', 'origin/main..HEAD'])).stdout.trim()) > 0) {
    pull = await git(['-c', 'user.name=Cazia', '-c', 'user.email=cazia@localhost', 'merge', '--no-edit', 'origin/main'], { timeout: 120000 });
    if (!pull.ok) await git(['merge', '--abort']);
  }
  if (!pull.ok) {
    step('download', 'error');
    return fail(`Não consegui baixar a atualização (nada foi alterado): ${tail(pull)}`, { log, from, rolledBack: false });
  }
  step('download', 'done');
  const to = localVersion();
  const changed = (await git(['diff', '--name-only', prev, 'HEAD'])).stdout.split('\n');
  const show = async (rev, file) => (await git(['show', `${rev}:${file}`])).stdout;
  const listChanged = changed.some(f => f === 'package.json' || f === 'package-lock.json')
    && depsSignature(await show(prev, 'package.json'), await show(prev, 'package-lock.json')) !== depsSignature(await show('HEAD', 'package.json'), await show('HEAD', 'package-lock.json'));
  // Também instala se faltar alguma dependência no disco (a lista igual não garante que ela foi instalada).
  const depsChanged = listChanged || missingDeps().length > 0;

  if (depsChanged) {
    step('deps', 'running');
    const d = await installDeps();
    if (!d.ok) { step('deps', 'error'); return undo(prev, depsChanged, `Falha ao instalar as dependências: ${d.detail}`, { log, from, to }); }
    step('deps', 'done');
  } else step('deps', 'skipped');
  step('build', 'running');
  const b = await buildUi();
  if (!b.ok) { step('build', 'error'); return undo(prev, depsChanged, `Falha ao compilar a interface: ${b.detail}`, { log, from, to }); }
  step('build', 'done');

  step('test', 'running');
  const tests = await run(process.execPath, ['--test', 'tests/*.test.js'], { timeout: 5 * 60000, env: cleanEnv() });
  if (!tests.ok) {
    step('test', 'error');
    return undo(prev, depsChanged, `Os testes da versão ${to} falharam: ${tail(tests)}`, { log, from, to });
  }
  step('test', 'done');

  const now = Date.now();
  writeState({ prev, from, to, toRev: (await git(['rev-parse', 'HEAD'])).stdout.trim(), at: now, pending: true, boots: [], depsChanged });
  cache = null;
  if (isSupervised()) {
    step('restart', 'running');
    job.phase = 'restarting';
    job.message = `Atualizado para a versão ${to}. Reiniciando…`;
    job.to = to;
    setTimeout(onRestart, 1000);
  } else {
    step('restart', 'skipped');
    job.phase = 'needs-restart';
    job.to = to;
    job.message = `A versão ${to} foi instalada e compilada. Falta reiniciar para concluir: ${restartHint()}`;
  }
  return { ok: true, to, supervised: isSupervised() };
}

function fail(message, { log, from, to, rolledBack }) {
  log({ kind: 'atualizacao', message, hint: to ? `Atualização de ${from} para ${to}` : `Atualização a partir de ${from}` });
  job.phase = 'error';
  job.error = message;
  job.rolledBack = rolledBack;
  const st = readState();
  writeState({ ...st, phase: 'failed', lastError: { message: message.slice(0, 600), at: Date.now() } });
  return { ok: false, code: 'failed', message };
}

async function undo(prev, depsChanged, message, ctx) {
  for (const s of job.steps) if (s.status === 'pending') s.status = 'skipped';
  const back = await rollbackTo(prev, { depsChanged });
  return fail(back.ok ? `${message}\n\nVoltei sozinho para a versão ${ctx.from}; nada mudou.` : `${message}\n\n${back.detail}`, { ...ctx, rolledBack: back.ok });
}

// ---------- Depois de reiniciar ----------
/** Chamado ~20 s depois de o servidor responder: a versão nova subiu bem. */
export function markBootOk(log = () => {}) {
  const st = readState();
  if (!st.pending) return null;
  const done = { ...st, pending: false, boots: [], bootOk: Date.now(), notice: { from: st.from, to: st.to, at: Date.now() } };
  writeState(done);
  const message = `Atualizado de ${st.from} para ${st.to}.`;
  console.log(`✅ ${message}`);
  // Sucesso não é falha: o aviso aparece na tela de atualização, não no Registro de falhas.
  return done.notice;
}
/** Aviso de atualização recente para o administrador (some depois de 24 h ou ao dispensar). */
export function recentNotice() {
  const st = readState();
  if (st.rolledBackNotice && Date.now() - st.rolledBackNotice.at < 86400000) return { ...st.rolledBackNotice, kind: 'rolledback' };
  if (st.notice && !st.notice.dismissed && Date.now() - st.notice.at < 86400000) return { ...st.notice, kind: 'updated' };
  return null;
}
export function dismissNotice() {
  const st = readState();
  writeState({ ...st, notice: st.notice ? { ...st.notice, dismissed: true } : undefined, rolledBackNotice: undefined });
}
