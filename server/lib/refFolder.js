// Pasta de referência (Trabalho, Programador e Agente): uma pasta só de leitura cujos arquivos o
// usuário cita na mensagem com @nome. Pode ser enviada pelo navegador (qualquer usuário, guardada em
// data/refs/<conversa>) ou, para administradores, uma pasta do computador (validada como a do Agente).
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './storage.js';
import { validateFolder } from './agentContext.js';
import { decodeText, extractDocumentText } from './attachments.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
export const REFS_DIR = path.join(DATA_DIR, 'refs');
export const REF_LIMITS = { files: 600, totalBytes: 200 * 1024 * 1024, fileBytes: 25 * 1024 * 1024, mentions: 10, chars: 60000 };
const TEXT_EXT = /\.(txt|md|markdown|csv|tsv|json|jsonl|xml|ya?ml|toml|ini|cfg|conf|env\.example|log|html?|css|scss|js|jsx|mjs|cjs|ts|tsx|py|rb|go|rs|java|kt|swift|c|h|cpp|hpp|cs|php|sh|zsh|bash|sql|r|m|tex|bib|srt|vtt|ipynb|vue|svelte|dart|lua|pl|gradle|properties|gitignore|dockerfile)$/i;
const DOC_EXT = /\.(pdf|docx?|odt|rtf|xlsx?|ods|pptx?|odp)$/i;
const SKIP = new Set(['node_modules', '.git', '__pycache__', '.venv', 'venv', 'dist', 'build', '.next', '.DS_Store']);

const uploadDir = chatId => path.join(REFS_DIR, String(chatId).replace(/[^\w-]/g, ''));

/** Pasta raiz da referência desta conversa (ou null). */
export function refRoot(chat) {
  const ref = chat.refFolder;
  if (!ref) return null;
  try {
    if (ref.kind === 'local') return validateFolder(ref.path);
    const dir = uploadDir(chat.id);
    return fs.existsSync(dir) ? fs.realpathSync(dir) : null;
  } catch { return null; }
}

export function refInfo(chat) {
  const root = refRoot(chat);
  if (!root) return null;
  return { kind: chat.refFolder.kind, name: chat.refFolder.name || path.basename(root), ...(chat.refFolder.kind === 'local' ? { path: root } : {}) };
}

/** Lista os arquivos (caminhos relativos), sem pastas ocultas nem de dependências. */
export function listRefFiles(root, limit = 3000) {
  const out = [];
  const walk = rel => {
    if (out.length >= limit) return;
    let entries = [];
    try { entries = fs.readdirSync(path.join(root, rel), { withFileTypes: true }); } catch { return; }
    entries.sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
    for (const e of entries) {
      if (e.name.startsWith('.') || SKIP.has(e.name)) continue;
      const r = rel ? `${rel}/${e.name}` : e.name;
      if (e.isDirectory()) walk(r);
      else if (e.isFile()) {
        let size = 0;
        try { size = fs.statSync(path.join(root, r)).size; } catch { /* sumiu */ }
        out.push({ path: r, size });
        if (out.length >= limit) return;
      }
    }
  };
  walk('');
  return out;
}

/** Lê o texto de um arquivo da referência, sem sair da pasta (nem por links). */
export async function readRefFile(root, rel) {
  const target = path.resolve(root, rel);
  if (!target.startsWith(root + path.sep)) throw fail('Arquivo fora da pasta de referência.');
  const real = fs.realpathSync(target);
  if (!real.startsWith(root + path.sep)) throw fail('Arquivo fora da pasta de referência.');
  const stat = fs.statSync(real);
  if (!stat.isFile()) throw fail('Não é um arquivo.');
  if (stat.size > REF_LIMITS.fileBytes) return `[Arquivo grande demais para ler (${Math.round(stat.size / 1048576)} MB).]`;
  const buffer = fs.readFileSync(real);
  const name = path.basename(real);
  let text;
  if (TEXT_EXT.test(name) || !/\.[^.]+$/.test(name)) text = decodeText(buffer);
  else if (DOC_EXT.test(name)) {
    // extractDocumentText devolve { text, note, ocr }: usar só o texto (antes ia "[object Object]").
    const out = await extractDocumentText(buffer, name, '', { maxChars: REF_LIMITS.chars });
    if (!out?.text) return `[Não foi possível ler o texto: ${out?.note || 'documento sem texto'}]`;
    text = `${out.ocr ? '[texto obtido por OCR]\n' : ''}${out.text}`;
  }
  else return '[Arquivo binário (imagem, áudio ou outro formato): o conteúdo não pode ser lido como texto.]';
  text = String(text || '');
  return text.length > REF_LIMITS.chars ? `${text.slice(0, REF_LIMITS.chars)}\n[… arquivo cortado em ${REF_LIMITS.chars} caracteres …]` : text;
}

/** Acha os arquivos citados com @ (caminho completo, nome do arquivo, ou @"nome com espaço"). */
export function findMentions(text, files) {
  const found = [];
  const re = /(^|[\s(\[{,;])@(?:"([^"]+)"|([^\s"'`,;()[\]{}]+))/g;
  const byPath = new Map(files.map(f => [f.path.toLowerCase(), f.path]));
  const byName = new Map();
  for (const f of files) { const b = path.posix.basename(f.path).toLowerCase(); if (!byName.has(b)) byName.set(b, f.path); }
  let m;
  while ((m = re.exec(String(text || '')))) {
    const raw = (m[2] || m[3] || '').replace(/[.:!?]+$/, '').toLowerCase();
    const hit = byPath.get(raw) || byName.get(raw) || byPath.get(`${raw}`.replace(/^\.?\//, ''));
    if (hit && !found.includes(hit)) found.push(hit);
    if (found.length >= REF_LIMITS.mentions) break;
  }
  return found;
}

/** Recebe a pasta enviada pelo navegador (arquivos + caminhos relativos). */
export function saveUploadedFolder(chatId, files, paths, name, { append = false } = {}) {
  if (!files.length) throw fail('Nenhum arquivo recebido.');
  const dir = uploadDir(chatId);
  // append: só acrescenta arquivos soltos à pasta que já existe (botão "Adicionar arquivos").
  const existing = append && fs.existsSync(dir) ? listRefFiles(dir) : [];
  if (files.length + existing.length > REF_LIMITS.files) throw fail(`Arquivos demais (limite: ${REF_LIMITS.files}).`);
  const total = files.reduce((n, f) => n + f.size, 0) + existing.reduce((n, f) => n + f.size, 0);
  if (total > REF_LIMITS.totalBytes) throw fail('A pasta passa de 200 MB.');
  if (!append) fs.rmSync(dir, { recursive: true, force: true });
  fs.mkdirSync(dir, { recursive: true });
  let saved = 0;
  files.forEach((file, i) => {
    // Tira a primeira parte (o nome da própria pasta) e qualquer ".." do caminho.
    const parts = String(paths[i] || file.originalname).split(/[\\/]+/).filter(p => p && p !== '.' && p !== '..');
    if (append) parts.splice(0, parts.length - 1); // arquivos soltos: só o nome
    else if (parts.length > 1) parts.shift();
    if (!parts.length || parts.some(p => p.startsWith('.') || SKIP.has(p))) return;
    const target = path.join(dir, ...parts);
    if (!target.startsWith(dir + path.sep)) return;
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.writeFileSync(target, file.buffer);
    saved += 1;
  });
  if (!saved) throw fail('Nenhum arquivo aproveitável na pasta.');
  return { kind: 'upload', name: String(name || 'pasta').slice(0, 80) };
}

export function setLocalRef(input) {
  const folder = validateFolder(input);
  return { kind: 'local', path: folder, name: path.basename(folder) };
}

export const removeRefDir = chatId => fs.rmSync(uploadDir(chatId), { recursive: true, force: true });

export function clearRef(chat) {
  fs.rmSync(uploadDir(chat.id), { recursive: true, force: true });
  delete chat.refFolder;
}
