// Páginas HTML que a IA cria na pasta da conversa (com as ferramentas) também viram artefatos:
// ao terminar a resposta, elas aparecem como cartão e abrem no painel, como um artefato escrito no texto.
import fs from 'node:fs';
import path from 'node:path';
import { slugify, MAX_ARTIFACT_CHARS } from '../../src/artifacts.js';

const SKIP = new Set(['node_modules', '.git', '.venv', 'venv', '__pycache__', 'dist', 'build', '.cache']);

/** Arquivos .html/.htm alterados desde `since` (até 2 níveis de pasta), do mais novo para o mais antigo. */
export function recentHtmlFiles(root, since, { depth = 2, max = 3 } = {}) {
  const found = [];
  const walk = (dir, level) => {
    let entries = [];
    try { entries = fs.readdirSync(dir, { withFileTypes: true }); } catch { return; }
    for (const entry of entries) {
      if (entry.name.startsWith('.') && entry.name !== '.') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (level < depth && !SKIP.has(entry.name)) walk(full, level + 1); continue; }
      if (!entry.isFile() || !/\.html?$/i.test(entry.name)) continue;
      try {
        const stat = fs.statSync(full);
        if (stat.mtimeMs >= since - 1000 && stat.size > 0 && stat.size <= MAX_ARTIFACT_CHARS) found.push({ full, mtime: stat.mtimeMs });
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
