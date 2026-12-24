// Páginas HTML que a IA cria na pasta da conversa (com as ferramentas) também viram artefatos:
// ao terminar a resposta, elas aparecem como cartão e abrem no painel, como um artefato escrito no texto.
import fs from 'node:fs';
import path from 'node:path';
import { slugify, MAX_ARTIFACT_CHARS } from '../../src/artifacts.js';

const SKIP = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', '.cache']);

/** Arquivos .html/.htm alterados desde `since` (até 2 níveis de pasta), do mais novo para o mais antigo. */
export function recentHtmlFiles(root, since, { depth = 2, max = 3, pattern = /\.html?$/i, maxSize = MAX_ARTIFACT_CHARS, skip = [] } = {}) {
  const found = [];
  const walk = (dir, level) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (level < depth && !SKIP.has(entry.name)) walk(full, level + 1); continue; }
      if (!entry.isFile() || !pattern.test(entry.name) || entry.name.startsWith('~$')) continue;
      if (skip.includes(path.relative(root, full).split(path.sep).join('/'))) continue;
      try {
        const stat = fs.statSync(full);
        if (stat.mtimeMs >= since - 1000 && stat.size > 0 && stat.size <= maxSize) found.push({ full, mtime: stat.mtimeMs });
      } catch { /* arquivo sumiu */ }
    }
  };
  walk(root, 0);
  return found.sort((a, b) => b.mtime - a.mtime).slice(0, max).reverse();
}

/** Monta os artefatos (tipo html) a partir dos arquivos. */
export function htmlFileArtifacts(root, since, opts) {
  if (!root || !fs.existsSync(root)) return [];
  return recentHtmlFiles(root, since, opts).map(({ full }) => {
    const content = fs.readFileSync(full, 'utf8');
    const rel = path.relative(root, full).split(path.sep).join('/');
    const title = (/<title[^>]*>([^<]{1,120})<\/title>/i.exec(content)?.[1] || path.basename(rel).replace(/\.html?$/i, '').replace(/[_-]+/g, ' ')).trim();
    return { id: `arquivo-${slugify(rel.replace(/\.html?$/i, ''), 'pagina')}`.slice(0, 48), type: 'html', title, path: rel, content };
  }).filter(a => /<(html|body|div|script|canvas|svg|main)[\s>]/i.test(a.content));
}

/** Documentos prontos (Word, Excel, PDF, LibreOffice) criados ou alterados na resposta: viram um cartão de abrir e baixar. */
export function documentFiles(root, since, { skip = [], max = 4 } = {}) {
  if (!root || !fs.existsSync(root)) return [];
  return recentHtmlFiles(root, since, { max, skip, pattern: /\.(docx|xlsx|pdf|odt|ods|odp)$/i, maxSize: 200 * 1024 * 1024 })
    .map(({ full }) => ({ path: path.relative(root, full).split(path.sep).join('/'), size: fs.statSync(full).size }));
}

/** Apresentações PowerPoint (.pptx) criadas na pasta nesta resposta: viram um cartão que abre a apresentação
 *  desenhada como no original, com os textos editáveis e download em vários formatos. */
export function pptxFileArtifacts(root, since, { max = 3 } = {}) {
  if (!root || !fs.existsSync(root)) return [];
  return recentHtmlFiles(root, since, { max, pattern: /\.pptx$/i, maxSize: 60 * 1024 * 1024 }).map(({ full }) => {
    const rel = path.relative(root, full).split(path.sep).join('/');
    return { id: `arquivo-${slugify(rel.replace(/\.pptx$/i, ''), 'apresentacao')}`.slice(0, 48), type: 'pptx', title: path.basename(rel).replace(/\.pptx$/i, '').replace(/[_-]+/g, ' '), path: rel };
  });
}
