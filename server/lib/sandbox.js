// Executa comandos do agente dentro de um sandbox do macOS (sandbox-exec):
// - só escreve na pasta de trabalho da conversa;
// - não lê nada de /Users (sua pasta pessoal, a Cazia, apis.json, users.json…),
//   exceto a própria pasta de trabalho;
// - não acessa serviços locais (127.0.0.1); internet é opcional.
// No Linux (VPS) o isolamento é o bubblewrap (bwrap): o programa só vê /usr, a pasta da conversa e
// um /tmp vazio; não vê /home, a Cazia, apis.json, users.json nem dados de outros usuários; fica sem rede.
// Sem macOS nem bubblewrap funcionando, a execução fica desativada.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const MAX_OUTPUT = 60_000;
// Python da Cazia para análises (numpy, pandas, matplotlib, openpyxl): npm run setup:python.
export const ANALYSIS_PYTHON_DIR = process.env.CASA_PYTHON_DIR || path.join(os.homedir(), '.casagpt', 'python');
export const analysisPython = () => (fs.existsSync(path.join(ANALYSIS_PYTHON_DIR, 'bin', 'python')) ? path.join(ANALYSIS_PYTHON_DIR, 'bin', 'python') : '');
const BWRAP = ['/usr/bin/bwrap', '/bin/bwrap'].find(p => fs.existsSync(p)) || '';
let linuxProbe = null;
/** O bubblewrap existe e consegue criar o isolamento? (o Ubuntu 24.04 bloqueia sem o perfil do AppArmor) */
export function linuxSandboxOk() {
  if (process.platform !== 'linux' || !BWRAP) return false;
  if (linuxProbe === null) {
    const r = spawnSync(BWRAP, ['--ro-bind', '/usr', '/usr', '--symlink', 'usr/bin', '/bin', '--symlink', 'usr/lib', '/lib', '--proc', '/proc', '--dev', '/dev', '--unshare-all', '--unshare-user', '--die-with-parent', '/usr/bin/true'], { timeout: 8000, stdio: 'ignore' });
    linuxProbe = r.status === 0;
    if (!linuxProbe) console.warn('Executar código desativado: o bubblewrap não conseguiu criar o isolamento (no Ubuntu 24.04 falta o perfil do AppArmor; veja o README).');
  }
  return linuxProbe;
}
export const sandboxKind = () => (process.platform === 'darwin' && fs.existsSync('/usr/bin/sandbox-exec') ? 'macos' : linuxSandboxOk() ? 'bwrap' : '');
export const sandboxAvailable = () => Boolean(sandboxKind());
/** No Linux o isolamento nunca tem rede: não dá para bloquear só os serviços locais (127.0.0.1). */
export const sandboxNetwork = () => sandboxKind() === 'macos';

/** Argumentos do bubblewrap: só leitura em /usr (e no Node/Python da Cazia), escrita só na pasta da conversa. */
export function bwrapArgs(root, { scratch = root, cwd = root } = {}) {
  const a = ['--die-with-parent', '--new-session', '--unshare-all', '--unshare-user', '--disable-userns', '--cap-drop', 'ALL',
    '--ro-bind', '/usr', '/usr', '--proc', '/proc', '--dev', '/dev', '--tmpfs', '/tmp', '--tmpfs', '/run'];
  for (const d of ['bin', 'sbin', 'lib', 'lib64', 'lib32']) {
    try { if (fs.lstatSync(`/${d}`).isSymbolicLink()) a.push('--symlink', fs.readlinkSync(`/${d}`), `/${d}`); else a.push('--ro-bind', `/${d}`, `/${d}`); } catch { /* não existe */ }
  }
  // Só o necessário de /etc (bibliotecas, fontes dos gráficos, fuso, certificados); nada de senhas do sistema.
  for (const f of ['ld.so.cache', 'ld.so.conf', 'ld.so.conf.d', 'alternatives', 'fonts', 'localtime', 'timezone', 'ssl', 'ca-certificates', 'mime.types', 'matplotlibrc'])
    a.push('--ro-bind-try', `/etc/${f}`, `/etc/${f}`);
  a.push('--ro-bind-try', '/opt/cazia-node', '/opt/cazia-node');
  const nodeDir = path.dirname(path.dirname(fs.realpathSync(process.execPath)));
  if (!nodeDir.startsWith('/usr')) a.push('--ro-bind', nodeDir, nodeDir);
  if (analysisPython()) { const py = fs.realpathSync(ANALYSIS_PYTHON_DIR); a.push('--ro-bind', py, py); }
  for (const dir of [...new Set([root, scratch])]) a.push('--bind', dir, dir);
  // O programa isolado não pode chamar o bubblewrap de novo.
  if (BWRAP) a.push('--ro-bind', '/dev/null', BWRAP);
  a.push('--chdir', cwd);
  return a;
}

const quote = p => `"${String(p).replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;

function profile(root, { network, scratch = root }) {
  const real = p => { try { return fs.realpathSync(p); } catch { return p; } };
  root = real(root); scratch = real(scratch);
  // Pasta temporária do usuário (/var/folders/…): outros apps guardam arquivos lá; fica bloqueada.
  const userTemp = path.dirname(fs.realpathSync(os.tmpdir()));
  const home = fs.realpathSync(os.homedir());
  const allowReadHome = [...new Set([root, scratch])];
  // Ferramentas instaladas dentro da pasta pessoal (ex.: node via nvm) continuam legíveis.
  const nodeDir = path.dirname(path.dirname(fs.realpathSync(process.execPath)));
  if (nodeDir.startsWith(home)) allowReadHome.push(nodeDir);
  // O Python de análises (só leitura) e o Python do Homebrew para onde ele aponta.
  if (analysisPython()) allowReadHome.push(fs.realpathSync(ANALYSIS_PYTHON_DIR));
  return `(version 1)
(allow default)
(deny file-write*)
(allow file-write*
  (subpath ${quote(root)})${scratch !== root ? ` (subpath ${quote(scratch)})` : ''}
  (literal "/dev/null") (literal "/dev/zero") (literal "/dev/dtracehelper")
  (regex #"^/dev/(tty|fd/|ttys)"))
; Sem links: um link criado na pasta poderia apontar para fora dela (dados de outros usuários, senhas).
(deny file-write-create (vnode-type SYMLINK))
(deny file-link)
(deny file-read* (subpath "/Users") (subpath "/Volumes") (subpath "/private/var/root") (subpath ${quote(userTemp)}))
(allow file-read* ${allowReadHome.map(p => `(subpath ${quote(p)})`).join(' ')})
(allow file-read-metadata)
(deny network-outbound (remote ip "localhost:*"))
; Sem controlar outros apps (AppleScript, Finder, "open") nem ler a área de transferência.
(deny appleevent-send)
(deny mach-lookup
  (global-name-regex #"^com\.apple\.(coreservices|CoreServices|lsd|launchservices|LaunchServices)")
  (global-name-regex #"^com\.apple\.pasteboard")
  (global-name "com.apple.windowserver.active") (global-name "com.apple.dock.server") (global-name "com.apple.tccd"))
(deny process-exec (literal "/usr/bin/open") (literal "/usr/bin/osascript") (literal "/usr/bin/osacompile")
  (literal "/usr/bin/pbcopy") (literal "/usr/bin/pbpaste") (literal "/usr/bin/screencapture") (literal "/usr/bin/sudo")
  (literal "/usr/sbin/screencapture") (literal "/usr/bin/security") (literal "/usr/bin/crontab") (literal "/usr/bin/at")
  (literal "/bin/launchctl") (literal "/usr/bin/defaults") (literal "/usr/bin/shortcuts") (literal "/usr/bin/automator"))
${network ? '' : '(deny network-outbound (remote ip "*:*"))\n(deny network-outbound (remote unix-socket))'}
`;
}

/**
 * Roda um comando no shell (zsh) dentro da pasta de trabalho.
 * Devolve { code, stdout, stderr, timedOut, ms }.
 */
export function runSandboxed(root, command, { timeout = 120, network = true, cwd = root, scratch = root, signal, onOutput } = {}) {
  if (!sandboxAvailable()) {
    return Promise.resolve({ code: -1, stdout: '', stderr: 'A execução de comandos precisa do sandbox de segurança (macOS ou bubblewrap no Linux).', timedOut: false, ms: 0 });
  }
  const kind = sandboxKind();
  if (kind === 'bwrap') network = false;
  const seconds = Math.min(Math.max(Number(timeout) || 120, 5), 900);
  const started = Date.now();
  // HOME e TMP ficam na pasta interna da conversa (scratch), para não sujar a pasta do usuário.
  const home = path.join(scratch, '.home');
  const tmp = path.join(scratch, '.tmp');
  fs.mkdirSync(home, { recursive: true });
  fs.mkdirSync(tmp, { recursive: true });
  const env = {
    PATH: [path.join(root, '.venv', 'bin'), path.join(root, 'node_modules', '.bin'), ...(analysisPython() ? [path.join(ANALYSIS_PYTHON_DIR, 'bin')] : []), '/opt/homebrew/bin', '/usr/local/bin', path.dirname(process.execPath), '/usr/bin', '/bin', '/usr/sbin', '/sbin'].join(':'),
    MPLCONFIGDIR: path.join(home, '.matplotlib'),
    HOME: home,
    TMPDIR: tmp,
    LANG: kind === 'bwrap' ? 'C.UTF-8' : 'pt_BR.UTF-8',
    LC_ALL: kind === 'bwrap' ? 'C.UTF-8' : 'pt_BR.UTF-8',
    TERM: 'dumb',
    NO_COLOR: '1',
    PYTHONUNBUFFERED: '1',
    MPLBACKEND: 'Agg',
    PIP_DISABLE_PIP_VERSION_CHECK: '1',
    npm_config_cache: path.join(home, '.npm'),
    npm_config_update_notifier: 'false',
    CASA_WORKSPACE: root
  };
  return new Promise(resolve => {
    // Linux: arquivos de até 1 GB e no máximo 512 processos ao mesmo tempo dentro do isolamento.
    const child = kind === 'bwrap'
      ? spawn(BWRAP, [...bwrapArgs(root, { scratch, cwd }), '/bin/bash', '-c', `ulimit -f 1048576 2>/dev/null; ulimit -u 512 2>/dev/null; ${command}`], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true })
      : spawn('/usr/bin/sandbox-exec', ['-p', profile(root, { network, scratch }), '/bin/zsh', '-c', command], { cwd, env, stdio: ['ignore', 'pipe', 'pipe'], detached: true });
    let stdout = '';
    let stderr = '';
    let timedOut = false;
    const kill = () => { try { process.kill(-child.pid, 'SIGKILL'); } catch { child.kill('SIGKILL'); } };
    const timer = setTimeout(() => { timedOut = true; kill(); }, seconds * 1000);
    const onAbort = () => kill();
    signal?.addEventListener('abort', onAbort, { once: true });
    const collect = which => data => {
      const text = String(data);
      if (which === 'out') stdout = (stdout + text).slice(-MAX_OUTPUT * 2);
      else stderr = (stderr + text).slice(-MAX_OUTPUT * 2);
      onOutput?.(text);
    };
    child.stdout.on('data', collect('out'));
    child.stderr.on('data', collect('err'));
    child.on('close', code => {
      clearTimeout(timer);
      // Encerra também processos deixados em segundo plano pelo comando.
      try { process.kill(-child.pid, 'SIGKILL'); } catch { /* já terminaram */ }
      signal?.removeEventListener('abort', onAbort);
      const cut = s => (s.length > MAX_OUTPUT ? `[… ${s.length - MAX_OUTPUT} caracteres iniciais omitidos]\n${s.slice(-MAX_OUTPUT)}` : s);
      resolve({ code, stdout: cut(stdout), stderr: cut(stderr), timedOut, ms: Date.now() - started });
    });
    child.on('error', error => {
      clearTimeout(timer);
      resolve({ code: -1, stdout: '', stderr: error.message, timedOut: false, ms: Date.now() - started });
    });
  });
}
