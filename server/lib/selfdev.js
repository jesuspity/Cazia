// Erros e aprimoramentos: a própria Cazia corrige e melhora o seu código (só administradores).
// O Agente trabalha numa CÓPIA do programa (git worktree na pasta da conversa, fora do Drive). Ao aplicar, a Cazia
// confere os arquivos, roda testes e compilação na cópia, sobe a versão, faz backup (marca no git + cópia do banco),
// junta no programa, testa de novo e reinicia. Se algo falhar, volta sozinha. Dá para voltar à versão anterior depois.
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './storage.js';
import { WORKSPACES_DIR } from './workspace.js';
import {
  ROOT, git, run, tail, cleanEnv, depsSignature, filterDirty, installAndBuild, rollbackTo, readState, writeState,
  activeRuns, updateStatus, isSupervised, restartHint, localVersion, cmpVersion
} from './updater.js';

const FILE = path.join(DATA_DIR, 'selfdev.json');
const IDENT = ['-c', 'user.name=Cazia', '-c', 'user.email=cazia@localhost'];
// Arquivos da própria conversa do Agente que não fazem parte do programa.
const SCRATCH = ['.home', '.tmp', '.cazia-code', 'node_modules'];
const EXCLUDES = SCRATCH.map(n => `:(exclude)${n}`);

// ---------- Regras puras (testadas) ----------
/** Arquivos que a IA nunca pode mudar: dados, senhas, chaves, modelos de OCR, dependências instaladas. */
export function forbiddenFile(file) {
  const f = String(file || '').replace(/\\/g, '/').replace(/^"|"$/g, '');
  return /^(data|node_modules|\.git)(\/|$)/.test(f) || /(^|\/)(users\.json|apis\.json|\.env(\..*)?)$/.test(f) || /\.traineddata$/.test(f)
    || /(^|\/)codex-home/.test(f) || f.startsWith('../') || path.isAbsolute(f);
}
/** Arquivos mudados na cópia, a partir de `git status --porcelain` (sem as pastas da conversa). */
export function parseChanged(porcelain) {
  return String(porcelain || '').split('\n').filter(Boolean).map(l => l.slice(3).replace(/^"|"$/g, '').split(' -> ').pop())
    .filter(f => !SCRATCH.some(s => f === s || f.startsWith(`${s}/`)));
}
export function bumpVersion(version, kind = 'correcao') {
  const [a, b, c] = String(version || '0.0.0').split('.').map(n => parseInt(n, 10) || 0);
  return kind === 'aprimoramento' ? `${a}.${b + 1}.0` : `${a}.${b}.${c + 1}`;
}
/** Seção nova no topo do CHANGELOG (só se a IA não escreveu uma para esta versão). */
export function addChangelog(text, version, title, items) {
  const src = String(text || '# Histórico de versões\n');
  if (new RegExp(`^##\\s+v?${version.replace(/\./g, '\\.')}\\b`, 'm').test(src)) return src;
  const section = `## ${version} — ${title}\n\n${items.map(i => `- ${i}`).join('\n')}\n\n`;
  const at = src.search(/^##\s/m);
  return at < 0 ? `${src.trimEnd()}\n\n${section}` : `${src.slice(0, at)}${section}${src.slice(at)}`;
}
/** Primeira mensagem da conversa de correção, com os erros escolhidos. */
export function fixPrompt(errors, extra = '') {
  const lines = errors.map((e, i) => {
    const parts = [`${i + 1}. [${e.kind}${e.category ? `/${e.category}` : ''}] ${e.message}`];
    if (e.hint) parts.push(`   Contexto: ${e.hint}`);
    if (e.model) parts.push(`   Modelo: ${e.provider ? `${e.provider} · ` : ''}${e.model}${e.mode ? ` (modo ${e.mode})` : ''}`);
    if (e.route) parts.push(`   Rota: ${e.route}`);
    if (e.page) parts.push(`   Página: ${e.page}`);
    if (e.stack) parts.push(`   Pilha: ${String(e.stack).split('\n').slice(0, 6).join(' | ')}`);
    parts.push(`   Quando: ${e.at}`);
    return parts.join('\n');
  });
  return `Corrija estes problemas registrados na Cazia (você está trabalhando numa cópia do código dela; siga o AGENTS.md).

${lines.join('\n\n')}

Para cada item: descubra a causa no código (as reclamações de usuários mostram uma resposta que não agradou: veja se é falha do programa, como um prompt, uma ferramenta ou a tela, ou só do modelo; se for só do modelo e não houver o que mudar no programa, diga isso), corrija com a menor mudança, crie ou ajuste um teste, rode os testes e a compilação e atualize o CHANGELOG e a versão. No fim, liste o que mudou, o que testou e o que ficou de fora.${extra ? `\n\nObservação do administrador: ${extra}` : ''}`;
}
export function improvePrompt(request) {
  return `Aprimoramento pedido pelo administrador para a Cazia (você está trabalhando numa cópia do código dela; siga o AGENTS.md):

${request}

Antes de mudar, leia os arquivos envolvidos e diga em poucas linhas o plano. Depois faça as mudanças, crie ou ajuste testes, rode os testes e a compilação, atualize o CHANGELOG e a versão e termine com o resumo do que mudou, do que foi testado e do que não foi.`;
}

// ---------- Estado ----------
function readAll() { try { return JSON.parse(fs.readFileSync(FILE, 'utf8')); } catch { return { sessions: [] }; } }
function writeAll(v) { fs.mkdirSync(path.dirname(FILE), { recursive: true }); fs.writeFileSync(FILE, `${JSON.stringify(v, null, 2)}\n`, { mode: 0o600 }); }
function patch(id, values) {
  const all = readAll();
  const s = all.sessions.find(x => x.id === id);
  if (s) Object.assign(s, values, { updatedAt: Date.now() });
  writeAll(all);
  return s;
}
export const getSession = id => readAll().sessions.find(s => s.id === id) || null;
const dirOf = id => path.join(WORKSPACES_DIR, id);
const branchOf = id => `cazia-dev/${id}`;

let job = null; // aplicação em andamento (uma por vez)
export const selfdevJob = () => job;

/** Lista para a tela: sessões, aplicação em andamento e se dá para voltar à versão anterior. */
export async function overview() {
  const all = readAll();
  const sessions = [];
  for (const s of all.sessions.slice(-30).reverse()) {
    let changed = [];
    if (s.status === 'aberta' && fs.existsSync(dirOf(s.id))) changed = parseChanged((await git(['-C', dirOf(s.id), 'status', '--porcelain', '--untracked-files=all'])).stdout);
    sessions.push({ ...s, changed: changed.slice(0, 40), changedCount: changed.length });
  }
  const st = readState();
  const head = (await git(['rev-parse', 'HEAD'])).stdout.trim();
  const canRollback = Boolean(st.prev && st.toRev && st.toRev === head);
  return { sessions, job, version: localVersion(), rollback: canRollback ? { from: st.to, to: st.from, source: st.source || 'atualizacao', at: st.at } : null };
}

/** Cria a cópia do código para uma conversa do Agente (na pasta de trabalho dela). */
export async function startSession({ id, kind, title, owner, errors = [], request = '' }) {
  if (!/^[\w-]+$/.test(id)) throw new Error('Conversa inválida.');
  if (!fs.existsSync(path.join(ROOT, '.git'))) throw new Error('A pasta do programa não é um repositório git: não dá para a Cazia mudar o próprio código aqui.');
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim();
  if (branch !== 'main') throw new Error(`O programa está no branch “${branch}”. A autocorreção só funciona no main.`);
  const dir = dirOf(id);
  if (fs.existsSync(dir) && fs.readdirSync(dir).length) throw new Error('A pasta desta conversa já tem arquivos.');
  fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(WORKSPACES_DIR, { recursive: true });
  const base = (await git(['rev-parse', 'HEAD'])).stdout.trim();
  const add = await git(['worktree', 'add', '-b', branchOf(id), dir, base], { timeout: 120000 });
  if (!add.ok) throw new Error(`Não consegui criar a cópia do código: ${tail(add)}`);
  // Dependências do programa (só leitura) para testes e compilação na cópia.
  try { fs.symlinkSync(path.join(ROOT, 'node_modules'), path.join(dir, 'node_modules'), 'dir'); } catch { /* sem node_modules */ }
  const all = readAll();
  const session = { id, chatId: id, kind, title: String(title).slice(0, 120), owner, errors, request: String(request).slice(0, 4000), base, baseVersion: localVersion(), branch: branchOf(id), status: 'aberta', createdAt: Date.now(), updatedAt: Date.now() };
  all.sessions = [...all.sessions.filter(s => s.id !== id), session].slice(-100);
  writeAll(all);
  return session;
}

/** Descarta a cópia (a conversa continua, mas sem o código). */
export async function discardSession(id) {
  const s = getSession(id);
  if (!s) return false;
  if (job?.phase === 'running' && job.id === id) throw new Error('Esta versão está sendo aplicada agora.');
  await git(['worktree', 'remove', '--force', dirOf(id)]);
  fs.rmSync(dirOf(id), { recursive: true, force: true });
  await git(['worktree', 'prune']);
  if (s.status !== 'aplicada') await git(['branch', '-D', s.branch]);
  patch(id, { status: s.status === 'aplicada' || s.status === 'revertida' ? s.status : 'descartada' });
  return true;
}

// ---------- Aplicar ----------
const STEPS = [
  ['check', 'Conferindo os arquivos mudados'],
  ['test', 'Testando a cópia (testes e compilação)'],
  ['version', 'Subindo a versão e registrando no histórico'],
  ['backup', 'Fazendo backup da versão atual'],
  ['merge', 'Aplicando no programa'],
  ['build', 'Instalando e compilando'],
  ['final', 'Testando o programa'],
  ['restart', 'Reiniciando']
];
const step = (id, status, detail = '') => { const s = job.steps.find(x => x.id === id); if (s) Object.assign(s, { status, ...(detail ? { detail } : {}) }); };
function stop(message, id) {
  for (const s of job.steps) if (s.status === 'pending' || s.status === 'running') s.status = s.status === 'running' ? 'error' : 'skipped';
  job.phase = 'error';
  job.error = message;
  patch(id, { lastError: message.slice(0, 1500) });
  return { ok: false, message };
}

export async function applySession(id, { log = () => {}, onRestart = () => {}, backupDb = () => {} } = {}) {
  if (job?.phase === 'running') return { ok: false, code: 'running', message: 'Já há uma versão sendo aplicada.' };
  if (['running', 'waiting'].includes(updateStatus().phase)) return { ok: false, code: 'running', message: 'Há uma atualização do GitHub em andamento.' };
  const s = getSession(id);
  if (!s || s.status !== 'aberta' || !fs.existsSync(dirOf(id))) return { ok: false, code: 'missing', message: 'Esta cópia do código não existe mais.' };
  if (activeRuns() > 0) return { ok: false, code: 'busy', message: 'Há respostas de IA em andamento (talvez o próprio Agente desta conversa). Espere terminar.' };
  job = { phase: 'running', id, startedAt: Date.now(), steps: STEPS.map(([sid, label]) => ({ id: sid, label, status: 'pending' })), error: '', message: '' };
  const dir = dirOf(id);
  const inDir = { cwd: dir, env: cleanEnv() };

  // 1. Arquivos
  step('check', 'running');
  const branch = (await git(['rev-parse', '--abbrev-ref', 'HEAD'])).stdout.trim();
  if (branch !== 'main') return stop(`O programa está no branch “${branch}”; só aplico no main.`, id);
  const dirty = filterDirty((await git(['status', '--porcelain', '--untracked-files=no'])).stdout);
  if (dirty.length) return stop(`O programa tem alterações locais não salvas (${dirty.map(d => d.file).slice(0, 5).join(', ')}). Nada foi aplicado.`, id);
  const changed = parseChanged((await git(['-C', dir, 'status', '--porcelain', '--untracked-files=all'])).stdout);
  if (!changed.length) return stop('A IA ainda não mudou nenhum arquivo nesta cópia.', id);
  const bad = changed.filter(forbiddenFile);
  if (bad.length) return stop(`A cópia mexeu em arquivos protegidos (${bad.join(', ')}). Peça para a IA desfazer isso.`, id);
  step('check', 'done', `${changed.length} arquivo(s)`);

  // 2. Testes e compilação na cópia (se as dependências não mudaram; se mudaram, só depois de instalar)
  const read = (base, file) => { try { return fs.readFileSync(path.join(base, file), 'utf8'); } catch { return ''; } };
  const depsChanged = depsSignature(read(ROOT, 'package.json'), read(ROOT, 'package-lock.json')) !== depsSignature(read(dir, 'package.json'), read(dir, 'package-lock.json'));
  if (depsChanged) step('test', 'skipped', 'as dependências mudaram: testo depois de instalar');
  else {
    step('test', 'running');
    const t = await run(process.execPath, ['--test', 'tests/*.test.js'], { ...inDir, timeout: 6 * 60000 });
    if (!t.ok) return stop(`Os testes falharam na cópia (nada foi aplicado). Peça para a IA corrigir:\n${tail(t)}`, id);
    const b = await run(process.execPath, [path.join('node_modules', 'vite', 'bin', 'vite.js'), 'build', '--outDir', path.join('.tmp', 'dist-teste'), '--emptyOutDir'], { ...inDir, timeout: 5 * 60000 });
    if (!b.ok) return stop(`A interface não compilou na cópia (nada foi aplicado). Peça para a IA corrigir:\n${tail(b)}`, id);
    step('test', 'done');
  }

  // 3. Versão e histórico
  step('version', 'running');
  let pkg;
  try { pkg = JSON.parse(read(dir, 'package.json')); } catch { return stop('O package.json da cópia ficou inválido.', id); }
  const current = localVersion();
  let to = pkg.version;
  if (cmpVersion(to, current) <= 0) {
    to = bumpVersion(current, s.kind);
    pkg.version = to;
    fs.writeFileSync(path.join(dir, 'package.json'), `${JSON.stringify(pkg, null, 2)}\n`);
    try {
      const lock = JSON.parse(read(dir, 'package-lock.json'));
      lock.version = to;
      if (lock.packages?.['']) lock.packages[''].version = to;
      fs.writeFileSync(path.join(dir, 'package-lock.json'), `${JSON.stringify(lock, null, 2)}\n`);
    } catch { /* sem lock */ }
  }
  const items = s.kind === 'correcao'
    ? [`Correção feita pela própria Cazia (${s.errors.length} erro(s) do registro), testada antes de aplicar.`]
    : [`Aprimoramento feito pela própria Cazia a pedido do administrador: ${s.request.replace(/\s+/g, ' ').slice(0, 300)}`];
  fs.writeFileSync(path.join(dir, 'CHANGELOG.md'), addChangelog(read(dir, 'CHANGELOG.md'), to, s.title, items));
  await git(['-C', dir, 'add', '-A', '--', '.', ...EXCLUDES]);
  const commit = await git(['-C', dir, ...IDENT, 'commit', '-q', '-m', `v${to}: ${s.title} (feita pela Cazia)`]);
  if (!commit.ok) return stop(`Não consegui registrar a versão na cópia: ${tail(commit)}`, id);
  step('version', 'done', `versão ${to}`);

  // 4. Backup da versão atual: marca no git (dá para voltar sempre) e cópia do banco de dados.
  step('backup', 'running');
  const prev = (await git(['rev-parse', 'HEAD'])).stdout.trim();
  const tag = `cazia-antes-${to}-${new Date().toISOString().slice(0, 19).replace(/\D/g, '')}`;
  await git(['tag', tag, prev]);
  try { backupDb(); } catch { /* o backup do banco é extra; o código já está marcado */ }
  writeState({ ...readState(), prev, from: current, phase: 'applying', startedAt: Date.now(), source: 'cazia' });
  step('backup', 'done', tag);

  // 5. Juntar no programa
  step('merge', 'running');
  let merge = await git(['merge', '--ff-only', s.branch]);
  if (!merge.ok) {
    merge = await git([...IDENT, 'merge', '--no-edit', s.branch]);
    if (!merge.ok) { await git(['merge', '--abort']); return stop(`O programa mudou desde que a cópia foi criada e as mudanças não se encaixam (nada foi aplicado): ${tail(merge)}`, id); }
  }
  step('merge', 'done');

  const undo = async message => {
    const back = await rollbackTo(prev, { depsChanged });
    writeState({ ...readState(), phase: 'failed', pending: false });
    log({ kind: 'atualizacao', message, hint: `Versão ${to} feita pela Cazia` });
    return stop(back.ok ? `${message}\n\nVoltei sozinha para a versão ${current}; nada mudou.` : `${message}\n\n${back.detail}`, id);
  };
  // 6 e 7. Instalar/compilar e testar no programa
  step('build', 'running');
  const built = await installAndBuild({ deps: depsChanged });
  if (!built.ok) { step('build', 'error'); return undo(`Falha ao ${built.where === 'deps' ? 'instalar as dependências' : 'compilar'}: ${built.detail}`); }
  step('build', 'done');
  step('final', 'running');
  const final = await run(process.execPath, ['--test', 'tests/*.test.js'], { timeout: 6 * 60000, env: cleanEnv() });
  if (!final.ok) { step('final', 'error'); return undo(`Os testes da versão ${to} falharam no programa: ${tail(final)}`); }
  step('final', 'done');

  // 8. Pronto: o vigia reinicia; se a versão nova cair 3 vezes seguidas, volta sozinha (boot.js).
  const toRev = (await git(['rev-parse', 'HEAD'])).stdout.trim();
  writeState({ ...readState(), prev, from: current, to, toRev, at: Date.now(), pending: true, boots: [], depsChanged, source: 'cazia', phase: 'done' });
  patch(id, { status: 'aplicada', to, from: current, prev, toRev, tag, appliedAt: Date.now() });
  await git(['worktree', 'remove', '--force', dir]);
  await git(['worktree', 'prune']);
  job.to = to;
  if (isSupervised()) {
    step('restart', 'running');
    job.phase = 'restarting';
    job.message = `Versão ${to} aplicada. Reiniciando…`;
    setTimeout(onRestart, 1000);
  } else {
    step('restart', 'skipped');
    job.phase = 'needs-restart';
    job.message = `A versão ${to} foi aplicada e testada. Falta reiniciar: ${restartHint()}`;
  }
  return { ok: true, to };
}

/** Volta para a versão anterior à última aplicada (pelo GitHub ou pela própria Cazia). */
export async function rollbackLast({ log = () => {}, onRestart = () => {} } = {}) {
  if (job?.phase === 'running' || ['running', 'waiting'].includes(updateStatus().phase)) return { ok: false, message: 'Há uma atualização em andamento.' };
  if (activeRuns() > 0) return { ok: false, message: 'Há respostas de IA em andamento. Espere terminar.' };
  const st = readState();
  const head = (await git(['rev-parse', 'HEAD'])).stdout.trim();
  if (!st.prev || !st.toRev || st.toRev !== head) return { ok: false, message: 'Não há uma versão recente para desfazer (o programa já mudou depois dela).' };
  job = { phase: 'running', id: 'voltar', startedAt: Date.now(), steps: [{ id: 'back', label: `Voltando para a versão ${st.from}`, status: 'running' }, { id: 'restart', label: 'Reiniciando', status: 'pending' }], error: '', message: '' };
  const back = await rollbackTo(st.prev, { depsChanged: st.depsChanged !== false });
  if (!back.ok) {
    job.steps[0].status = 'error'; job.phase = 'error'; job.error = back.detail;
    log({ kind: 'atualizacao', message: back.detail, hint: `Voltar de ${st.to} para ${st.from}` });
    return { ok: false, message: back.detail };
  }
  job.steps[0].status = 'done';
  writeState({ ...st, pending: false, boots: [], prev: undefined, toRev: undefined, rolledBackNotice: { from: st.to, to: st.from, at: Date.now(), manual: true } });
  const all = readAll();
  for (const s of all.sessions) if (s.toRev === st.toRev) { s.status = 'revertida'; s.updatedAt = Date.now(); }
  writeAll(all);
  if (isSupervised()) { job.steps[1].status = 'running'; job.phase = 'restarting'; job.message = `Voltando para a versão ${st.from}. Reiniciando…`; setTimeout(onRestart, 1000); }
  else { job.steps[1].status = 'skipped'; job.phase = 'needs-restart'; job.message = `O código voltou para a versão ${st.from}. Falta reiniciar: ${restartHint()}`; }
  return { ok: true, to: st.from };
}
