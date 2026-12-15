// Contexto do modo Agente (Fase 2):
// - AGENTS.md: instruções do usuário (valem para todas as conversas dele no Agente) e da pasta
//   de trabalho (arquivo AGENTS.md na raiz), no mesmo formato usado pelo Codex e outros agentes.
// - Pasta do usuário (estilo Cowork): o administrador pode ligar uma conversa a uma pasta real
//   do computador; o Agente trabalha nela em vez da pasta interna da conversa.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { workspaceDir, listTree, WORKSPACES_DIR } from './workspace.js';
import { getMeta, setMeta, ROOT, DATA_DIR } from './db.js';

export const AGENTS_FILE = 'AGENTS.md';
const MAX_AGENTS_CHARS = 16_000;
const MAX_USER_AGENTS_CHARS = 8_000;

// ---------- AGENTS.md do usuário ----------
export const getUserAgentsMd = owner => getMeta(`agents-md:${owner}`) || '';
export function setUserAgentsMd(owner, text) {
  const value = String(text || '').slice(0, MAX_USER_AGENTS_CHARS);
  setMeta(`agents-md:${owner}`, value);
  return value;
}

/** AGENTS.md da raiz da pasta (texto) e os AGENTS.md de subpastas (só os caminhos). */
export function readFolderAgentsMd(root) {
  try { root = fs.realpathSync(root); } catch { /* pasta ainda não existe */ }
  let text = '';
  try {
    const file = path.join(root, AGENTS_FILE);
    if (fs.existsSync(file) && fs.statSync(file).isFile()) text = fs.readFileSync(file, 'utf8');
  } catch { /* sem arquivo */ }
  const truncated = text.length > MAX_AGENTS_CHARS;
  if (truncated) text = `${text.slice(0, MAX_AGENTS_CHARS)}\n[… AGENTS.md cortado; leia o arquivo para ver o resto]`;
  let nested = [];
  try {
    nested = listTree(root, '.', { depth: 4, limit: 4000 }).files
      .filter(f => f.type === 'file' && f.path !== AGENTS_FILE && path.basename(f.path) === AGENTS_FILE)
      .map(f => f.path)
      .slice(0, 20);
  } catch { /* pasta ilegível */ }
  return { text, nested, truncated };
}

/** Bloco do prompt com as instruções em camadas: usuário → pasta (a mais específica vale mais). */
export function agentsPrompt({ owner, root }) {
  const user = getUserAgentsMd(owner).trim();
  const folder = readFolderAgentsMd(root);
  const parts = [];
  if (user) parts.push(`## Instruções do usuário para o Agente (valem em todas as pastas)\n${user}`);
  if (folder.text.trim()) parts.push(`## ${AGENTS_FILE} desta pasta (instruções do projeto; têm prioridade sobre as do usuário quando conflitarem)\n${folder.text.trim()}`);
  if (folder.nested.length) parts.push(`Há também ${AGENTS_FILE} em subpastas: ${folder.nested.join(', ')}. Leia o de uma subpasta antes de trabalhar nela; ele vale mais que os de cima para os arquivos daquela subpasta.`);
  parts.push(`Se o usuário pedir para você lembrar uma convenção, comando ou decisão deste projeto, registre em ${AGENTS_FILE} na raiz (crie se não existir), em tópicos curtos.`);
  return `# Instruções do projeto (AGENTS.md)\n${parts.join('\n\n')}`;
}

// ---------- Pasta do usuário ----------
const real = p => fs.realpathSync(p);
const inside = (child, parent) => child === parent || child.startsWith(parent + path.sep);

/**
 * Confere se a pasta pode ser usada pelo Agente: precisa existir, ficar dentro da pasta pessoal,
 * não ser a própria pasta pessoal nem pastas de sistema/segredos, e não conter a Cazia nem os dados dela.
 */
export function validateFolder(input) {
  const raw = String(input || '').trim().replace(/^~(?=$|\/)/, os.homedir());
  if (!raw || !path.isAbsolute(raw)) throw new Error('Informe o caminho completo da pasta (por exemplo, /Users/voce/Documentos/projeto).');
  if (!fs.existsSync(raw)) throw new Error('Pasta não encontrada.');
  const folder = real(raw);
  if (!fs.statSync(folder).isDirectory()) throw new Error('O caminho não é uma pasta.');
  const home = real(os.homedir());
  if (!inside(folder, home) || folder === home) throw new Error('Escolha uma pasta dentro da sua pasta pessoal (e não a pasta pessoal inteira).');
  const rel = path.relative(home, folder).split(path.sep);
  if (rel[0].startsWith('.')) throw new Error('Pastas ocultas da pasta pessoal (como .ssh e .config) não podem ser usadas.');
  if (rel[0] === 'Library' && !(rel[1] === 'CloudStorage' && rel.length >= 3)) throw new Error('Pastas de sistema (Biblioteca) não podem ser usadas. Pastas do Google Drive/iCloud em CloudStorage são permitidas.');
  if (['Desktop', 'Documents', 'Downloads', 'Documentos', 'Mesa', 'Transferências', 'Pictures', 'Movies', 'Music'].includes(rel[0]) && rel.length === 1) {
    throw new Error('Escolha uma subpasta específica, não a pasta inteira de Mesa, Documentos ou Downloads.');
  }
  for (const guarded of [ROOT, DATA_DIR, WORKSPACES_DIR]) {
    let g;
    try { g = real(guarded); } catch { g = path.resolve(guarded); }
    if (inside(folder, g) || inside(g, folder)) throw new Error('Esta pasta contém (ou fica dentro de) a pasta da Cazia ou dos dados dela, onde ficam senhas e chaves. Escolha outra.');
  }
  return folder;
}

/** Pasta onde o Agente trabalha nesta conversa: a do usuário (se ligada e válida) ou a interna. */
export function agentRoot(chat) {
  if (chat.folder) {
    try { return { root: validateFolder(chat.folder), linked: true }; } catch { /* pasta sumiu ou deixou de ser válida */ }
  }
  return { root: workspaceDir(chat.id), linked: false };
}

/** Subpastas de uma pasta, para o seletor (só dentro da pasta pessoal). */
export function listFolders(input) {
  const home = real(os.homedir());
  const target = input ? real(String(input).replace(/^~(?=$|\/)/, os.homedir())) : home;
  if (!inside(target, home)) throw new Error('Só pastas dentro da sua pasta pessoal.');
  const entries = fs.readdirSync(target, { withFileTypes: true })
    .filter(e => e.isDirectory() && !e.name.startsWith('.'))
    .map(e => e.name)
    .sort((a, b) => a.localeCompare(b, 'pt-BR'));
  // Atalho para o Google Drive/iCloud, que ficam escondidos em Biblioteca.
  const extra = target === home && fs.existsSync(path.join(home, 'Library', 'CloudStorage'))
    ? fs.readdirSync(path.join(home, 'Library', 'CloudStorage')).filter(n => !n.startsWith('.')).map(n => ({ name: `☁︎ ${n}`, path: path.join(home, 'Library', 'CloudStorage', n) }))
    : [];
  let usable = true;
  try { validateFolder(target); } catch { usable = false; }
  return {
    path: target, parent: target === home ? null : path.dirname(target), usable,
    folders: [...extra, ...entries.filter(n => !(target === home && n === 'Library')).map(name => ({ name, path: path.join(target, name) }))]
  };
}
