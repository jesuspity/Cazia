import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './storage.js';
import { publishSiteAddress, FIXED_URL } from './siteAddress.js';

// Túnel Cloudflare ("quick tunnel"): cria um endereço https://….trycloudflare.com
// que encaminha para o programa local, sem abrir portas no roteador e sem conta.
//
// O cloudflared roda DESACOPLADO do Node: quando o servidor reinicia (atualização, vigia, Ctrl+C),
// o túnel continua vivo e o link não muda. Na subida, o servidor reaproveita o túnel salvo em
// data/tunnel.json (PID, endereço, porta). Só o botão de desligar (ou CASA_TUNNEL_KEEP=0 ao sair)
// encerra o processo. Se ele morrer, o monitor abre outro em até 30 s e publica o novo endereço.
const URL_FILE = path.join(DATA_DIR, 'endereco-publico.txt');
const STATE_FILE = path.join(DATA_DIR, 'tunnel.json');
const LOG_FILE = path.join(DATA_DIR, 'tunnel.log');
const CANDIDATES = [process.env.CLOUDFLARED_BIN, 'cloudflared', '/opt/homebrew/bin/cloudflared', '/usr/local/bin/cloudflared', 'C:\\Program Files (x86)\\cloudflared\\cloudflared.exe'].filter(Boolean);
export const TUNNEL_URL_RE = /https:\/\/[a-z0-9-]+\.trycloudflare\.com/i;
const MONITOR_MS = 30_000;

let state = { status: 'off', url: '', error: '', since: 0 };
let wanted = false;
let port = 3210;
let monitorTimer = null;
let watchTimer = null;
let launching = false;

function findBinary() {
  for (const bin of CANDIDATES) {
    try {
      const r = spawnSync(bin, ['--version'], { timeout: 5000, windowsHide: true });
      if (r.status === 0) return bin;
    } catch { /* tenta o próximo */ }
  }
  return null;
}
let binCache;
function findBinaryCached() {
  if (binCache === undefined) binCache = findBinary();
  return binCache;
}

// ---------- Processo salvo ----------
export function isAlive(pid) {
  if (!Number.isInteger(pid) || pid <= 0) return false;
  try { process.kill(pid, 0); return true; } catch (error) { return error.code === 'EPERM'; }
}
export function commandOf(pid) {
  if (process.platform === 'win32') return '';
  try { return spawnSync('ps', ['-p', String(pid), '-o', 'command='], { encoding: 'utf8', timeout: 5000 }).stdout.trim(); } catch { return ''; }
}

/**
 * O túnel salvo pode ser reaproveitado? Precisa estar vivo, ser mesmo um cloudflared,
 * apontar para esta porta e já ter um endereço. (Funções injetáveis para os testes.)
 */
export function canReuse(saved, wantedPort, { alive = isAlive, command = commandOf } = {}) {
  if (!saved || !Number.isInteger(saved.pid) || saved.port !== wantedPort) return false;
  if (!TUNNEL_URL_RE.test(saved.url || '')) return false;
  if (!alive(saved.pid)) return false;
  const cmd = command(saved.pid);
  return /cloudflared/.test(cmd) && cmd.includes(`127.0.0.1:${wantedPort}`);
}
/** É um processo nosso (cloudflared vivo com o PID salvo)? Só esse pode ser encerrado. */
export function isOurTunnel(saved, { alive = isAlive, command = commandOf } = {}) {
  return Boolean(saved && Number.isInteger(saved.pid) && alive(saved.pid) && /cloudflared/.test(command(saved.pid)));
}

const readSaved = () => { try { return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8')); } catch { return null; } };
const writeSaved = value => { fs.mkdirSync(DATA_DIR, { recursive: true }); fs.writeFileSync(STATE_FILE, `${JSON.stringify(value)}\n`); };

export function tunnelState() {
  const saved = readSaved();
  return { ...state, installed: Boolean(findBinaryCached()), fixedUrl: FIXED_URL, activeSince: state.status === 'on' ? (saved?.urlAt || state.since) : 0 };
}

function announce(url, { fresh }) {
  state = { status: 'on', url, error: '', since: Date.now() };
  fs.writeFileSync(URL_FILE, `${url}\n`);
  if (fresh) console.log(`\n🌐 Acesso de qualquer lugar: ${url}\n`);
  else console.log(`🌐 Acesso de qualquer lugar (mesmo link de antes): ${url}`);
  publishSiteAddress(url);
}

// Acompanha data/tunnel.log até aparecer o endereço do túnel que acabou de abrir.
function watchLog(pid) {
  clearInterval(watchTimer);
  const started = Date.now();
  watchTimer = setInterval(() => {
    const saved = readSaved();
    if (!wanted || saved?.pid !== pid) { clearInterval(watchTimer); return; }
    let text = '';
    try { text = fs.readFileSync(LOG_FILE, 'utf8'); } catch { /* ainda vazio */ }
    const match = text.match(TUNNEL_URL_RE);
    if (match) {
      clearInterval(watchTimer);
      writeSaved({ ...saved, url: match[0], urlAt: Date.now() });
      announce(match[0], { fresh: true });
    } else if (!isAlive(pid)) {
      clearInterval(watchTimer);
      state = { status: 'starting', url: '', error: 'O túnel encerrou antes de ganhar endereço; tentando de novo…', since: Date.now() };
    } else if (Date.now() - started > 90_000) {
      clearInterval(watchTimer);
      state = { status: 'error', url: '', error: 'A Cloudflare não devolveu um endereço em 90 s. Veja data/tunnel.log.', since: Date.now() };
    }
  }, 1000);
  watchTimer.unref?.();
}

function launch() {
  const bin = findBinaryCached();
  if (!bin) {
    state = { status: 'error', url: '', error: 'cloudflared não está instalado. No macOS: brew install cloudflared. No Windows: winget install Cloudflare.cloudflared', since: Date.now() };
    return;
  }
  if (launching) return;
  launching = true;
  try {
    state = { status: 'starting', url: '', error: '', since: Date.now() };
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const fd = fs.openSync(LOG_FILE, 'w');
    const child = spawn(bin, ['tunnel', '--no-autoupdate', '--url', `http://127.0.0.1:${port}`], { detached: true, windowsHide: true, stdio: ['ignore', fd, fd] });
    fs.closeSync(fd);
    child.on('error', error => { state = { status: 'error', url: '', error: error.message, since: Date.now() }; });
    child.unref();
    writeSaved({ pid: child.pid, url: '', port, startedAt: Date.now() });
    watchLog(child.pid);
  } catch (error) {
    state = { status: 'error', url: '', error: error.message, since: Date.now() };
  } finally {
    launching = false;
  }
}

function killSaved(saved) {
  if (!isOurTunnel(saved)) return;
  try { process.kill(saved.pid, 'SIGTERM'); } catch { /* já saiu */ }
}

// A cada 30 s: se o túnel morreu (internet fora, Mac dormiu, alguém encerrou), abre outro.
function check() {
  if (!wanted) return;
  const saved = readSaved();
  if (saved && isAlive(saved.pid)) {
    if (state.status !== 'on' && TUNNEL_URL_RE.test(saved.url || '')) announce(saved.url, { fresh: false });
    return;
  }
  console.log('Túnel Cloudflare encerrou; abrindo outro (o endereço vai mudar).');
  launch();
}

export function startTunnel(localPort) {
  port = localPort;
  wanted = true;
  const saved = readSaved();
  if (canReuse(saved, port)) {
    announce(saved.url, { fresh: false });
  } else if (saved && isAlive(saved.pid) && saved.port === port && !saved.url && /cloudflared/.test(commandOf(saved.pid))) {
    // Ainda conectando (o servidor reiniciou logo depois de abrir o túnel): só espera o endereço.
    state = { status: 'starting', url: '', error: '', since: Date.now() };
    watchLog(saved.pid);
  } else {
    killSaved(saved); // túnel nosso apontando para outra porta
    launch();
  }
  clearInterval(monitorTimer);
  monitorTimer = setInterval(check, MONITOR_MS);
  monitorTimer.unref?.();
  return tunnelState();
}

export function stopTunnel() {
  wanted = false;
  clearInterval(monitorTimer);
  clearInterval(watchTimer);
  killSaved(readSaved());
  state = { status: 'off', url: '', error: '', since: Date.now() };
  for (const file of [STATE_FILE, URL_FILE]) { try { fs.rmSync(file, { force: true }); } catch { /* ignore */ } }
  return tunnelState();
}

// Sair do servidor (Ctrl+C, SIGTERM, atualização) NÃO derruba o túnel, para o link continuar o mesmo.
// Com CASA_TUNNEL_KEEP=0, o túnel é encerrado junto.
for (const sig of ['SIGINT', 'SIGTERM']) {
  process.on(sig, () => {
    if (process.env.CASA_TUNNEL_KEEP === '0' && wanted) killSaved(readSaved());
    process.exit(0);
  });
}
