// Checkpoints da pasta de trabalho (inspirados no Gemini CLI e no Claude Code):
// antes de cada resposta do Agente, a Cazia copia a pasta; o botão "Desfazer"
// devolve a pasta ao estado anterior àquela resposta.
// Pastas pesadas (node_modules, .venv, .git…) não são copiadas nem mexidas.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { WORKSPACES_DIR } from './workspace.js';

export const CHECKPOINTS_DIR = path.resolve(process.env.CASA_CHECKPOINTS_DIR || path.join(WORKSPACES_DIR, '..', 'checkpoints'));
const SKIP = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', '.cache', '.next', '.home', '.tmp', '.DS_Store']);
const MAX_BYTES = 200 * 1024 * 1024;
const KEEP = 20;
const MAX_TOTAL = 1024 * 1024 * 1024;

const chatDir = chatId => {
  if (!/^[\w-]+$/.test(String(chatId))) throw new Error('Conversa inválida.');
  return path.join(CHECKPOINTS_DIR, chatId);
};

/** Arquivos copiáveis da pasta (caminhos relativos), sem as pastas pesadas. */
function walk(root) {
  const files = [];
  const dirs = [];
  let bytes = 0;
  const visit = rel => {
    let entries = [];
    try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (SKIP.has(entry.name)) continue;
      const child = rel ? `${rel}/${entry.name}` : entry.name;
      if (entry.isDirectory()) { dirs.push(child); visit(child); } else if (entry.isFile()) {
        bytes += fs.statSync(path.join(root, child)).size;
        files.push(child);
      }
    }
  };
  visit('');
  return { files, dirs, bytes };
}

/** Copia a pasta de trabalho. Devolve o id do checkpoint, ou null se a pasta for grande demais. */
export function createCheckpoint(chatId, root, { label = '' } = {}) {
  const { files, dirs, bytes } = walk(root);
  if (bytes > MAX_BYTES) return null;
  const id = `cp_${Date.now().toString(36)}_${crypto.randomBytes(3).toString('hex')}`;
  const dest = path.join(chatDir(chatId), id);
  const data = path.join(dest, 'files');
  fs.mkdirSync(data, { recursive: true });
  for (const dir of dirs) fs.mkdirSync(path.join(data, dir), { recursive: true });
  for (const file of files) fs.copyFileSync(path.join(root, file), path.join(data, file));
  fs.writeFileSync(path.join(dest, 'meta.json'), JSON.stringify({ id, label, root, createdAt: Date.now(), files: files.length, dirs, bytes }));
  prune(chatId);
  return id;
}

function prune(chatId) {
  // Guarda os 20 mais recentes, até 1 GB por conversa (o mais recente fica sempre).
  let total = 0;
  listCheckpoints(chatId).forEach((cp, index) => {
    total += cp.bytes || 0;
    if (index >= KEEP || (index > 0 && total > MAX_TOTAL)) fs.rmSync(path.join(chatDir(chatId), cp.id), { recursive: true, force: true });
  });
}

export function listCheckpoints(chatId) {
  const dir = chatDir(chatId);
  if (!fs.existsSync(dir)) return [];
  return fs.readdirSync(dir)
    .map(id => { try { return JSON.parse(fs.readFileSync(path.join(dir, id, 'meta.json'), 'utf8')); } catch { return null; } })
    .filter(Boolean)
    .sort((a, b) => b.createdAt - a.createdAt);
}

/**
 * Devolve a pasta ao estado do checkpoint: apaga o que foi criado depois e
 * recoloca o conteúdo antigo. Antes, guarda o estado atual (para refazer).
 */
export function restoreCheckpoint(chatId, root, id) {
  if (!/^cp_[\w]+$/.test(String(id))) throw new Error('Checkpoint inválido.');
  const base = path.join(chatDir(chatId), id);
  const data = path.join(base, 'files');
  if (!fs.existsSync(data)) throw new Error('Este checkpoint não existe mais (a Cazia guarda os 20 mais recentes).');
  const meta = JSON.parse(fs.readFileSync(path.join(base, 'meta.json'), 'utf8'));
  // Nunca aplicar o checkpoint de uma pasta em outra (ex.: depois de trocar a pasta da conversa).
  if (meta.root && meta.root !== root) throw new Error('Este checkpoint é de outra pasta (a pasta da conversa foi trocada depois dele).');
  const backup = createCheckpoint(chatId, root, { label: 'Antes de desfazer' });
  const saved = walk(data);
  const keepFiles = new Set(saved.files);
  const keepDirs = new Set(meta.dirs || saved.dirs);
  const current = walk(root);
  for (const file of current.files) if (!keepFiles.has(file)) fs.rmSync(path.join(root, file), { force: true });
  // Pastas criadas depois do checkpoint (da mais funda para a mais rasa), se ficaram vazias.
  for (const dir of current.dirs.sort((a, b) => b.length - a.length)) {
    if (keepDirs.has(dir)) continue;
    try { if (!fs.readdirSync(path.join(root, dir)).length) fs.rmdirSync(path.join(root, dir)); } catch { /* tem pasta pesada dentro */ }
  }
  for (const dir of keepDirs) fs.mkdirSync(path.join(root, dir), { recursive: true });
  for (const file of saved.files) fs.copyFileSync(path.join(data, file), path.join(root, file));
  return { restored: id, files: saved.files.length, backup };
}

export function removeCheckpoints(chatId) {
  try { fs.rmSync(chatDir(chatId), { recursive: true, force: true }); } catch { /* ignore */ }
}
