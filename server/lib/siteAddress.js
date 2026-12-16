// Mantém o endereço "de qualquer lugar" no site do GitHub Pages sempre atual.
// Quando o túnel ganha um endereço novo, grava public/acesso.json, faz um commit SÓ desse arquivo
// e envia ao branch main; o GitHub republica o site em cerca de 1 minuto.
// Desligar: CASA_SITE_ADDRESS=0. Só roda em cópia com git, no branch main e com remoto "origin".
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const FILE = path.join(ROOT, 'public', 'acesso.json');
const TUNNEL_RE = /^https:\/\/[a-z0-9-]+\.trycloudflare\.com$/i;
// Endereço fixo deste computador (túnel nomeado da Cloudflare). Quando existe, é ele que vai para o
// site, e o endereço provisório do túnel rápido deixa de ser publicado. Trocar: CASA_PUBLIC_URL=… (vazio desliga).
export const FIXED_URL = String(process.env.CASA_PUBLIC_URL ?? 'https://cazialocal.casaganza.com.br').trim().replace(/\/+$/, '');
const FIXED_OK = /^https:\/\/[a-z0-9.-]+\.[a-z]{2,}$/i.test(FIXED_URL);
let running = Promise.resolve();

const git = (...args) => new Promise((resolve, reject) => {
  execFile('git', args, { cwd: ROOT, timeout: 60000, windowsHide: true }, (error, stdout, stderr) => {
    if (error) reject(new Error((stderr || error.message).trim().split('\n')[0])); else resolve(String(stdout).trim());
  });
});

async function publish(url) {
  if (process.env.CASA_SITE_ADDRESS === '0') return;
  if (FIXED_OK) url = FIXED_URL;
  else if (!TUNNEL_RE.test(url)) return;
  if (!fs.existsSync(path.join(ROOT, '.git'))) return;
  if ((await git('rev-parse', '--abbrev-ref', 'HEAD')) !== 'main') return;
  await git('remote', 'get-url', 'origin');
  let current = '';
  try { current = JSON.parse(fs.readFileSync(FILE, 'utf8')).url || ''; } catch { /* arquivo novo */ }
  if (current === url) return;
  fs.writeFileSync(FILE, `${JSON.stringify({ url })}\n`);
  await git('add', '--', 'public/acesso.json');
  await git('-c', 'user.name=jesuspity', '-c', 'user.email=jesuspity@users.noreply.github.com',
    'commit', '--only', '-m', 'Site: atualiza o endereço de acesso de qualquer lugar', '--', 'public/acesso.json');
  await git('push', 'origin', 'HEAD:main');
  console.log('🔗 Site do GitHub atualizado com o novo endereço (republica em ~1 min).');
}

/** Chamado a cada endereço novo do túnel; nunca derruba o programa. */
export function publishSiteAddress(url) {
  running = running.then(() => publish(url)).catch(error => console.log(`Não consegui atualizar o endereço no site do GitHub: ${error.message}`));
  return running;
}
