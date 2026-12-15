// Skills do GitHub: lê pastas com SKILL.md de um repositório público (ex.: anthropics/skills@pdf)
// e devolve uma prévia; só depois de o usuário conferir, a skill vai para a Biblioteca.
// Só textos (SKILL.md e .md/.txt de referência) são copiados; scripts nunca são baixados nem executados.
import path from 'node:path';
import { parseSkillMd, MAX_SKILL_CHARS } from './skills.js';

const fail = (message, status = 400) => Object.assign(new Error(message), { status });
const API = process.env.CASA_GITHUB_API || 'https://api.github.com';
const RAW = process.env.CASA_GITHUB_RAW || 'https://raw.githubusercontent.com';
const NAME = /^[A-Za-z0-9_.-]{1,100}$/;
const REF_BUDGET = 30000;

/** Aceita owner/repo, owner/repo@skill, owner/repo/caminho e links github.com/owner/repo/tree/branch/caminho. */
export function parseSource(input) {
  let text = String(input || '').trim().replace(/^npx\s+skills\s+add\s+/i, '').replace(/\s+.*$/, '');
  let ref = '';
  let sub = '';
  let skill = '';
  const url = text.match(/^(?:https?:\/\/)?(?:www\.)?github\.com\/([^/]+)\/([^/#?]+)(?:\/(?:tree|blob)\/([^/]+)(?:\/(.*))?)?/i);
  let owner;
  let repo;
  if (url) {
    [, owner, repo, ref = '', sub = ''] = url;
    sub = sub.replace(/\/?SKILL\.md$/i, '');
  } else {
    const at = text.lastIndexOf('@');
    if (at > 0) { skill = text.slice(at + 1); text = text.slice(0, at); }
    const parts = text.split('/').filter(Boolean);
    [owner, repo] = parts;
    sub = parts.slice(2).join('/');
  }
  repo = String(repo || '').replace(/\.git$/, '');
  if (!NAME.test(owner || '') || !NAME.test(repo)) throw fail('Use o formato dono/repositório, dono/repositório@skill ou um link do GitHub.');
  if (skill && !/^[\w.-]{1,80}$/.test(skill)) throw fail('Nome de skill inválido.');
  if (sub.split('/').some(p => p === '..')) throw fail('Caminho inválido.');
  return { owner, repo, ref, sub: sub.replace(/^\/+|\/+$/g, ''), skill };
}

async function get(url, { json = true, signal } = {}) {
  const response = await fetch(url, { headers: { 'User-Agent': 'Cazia', Accept: json ? 'application/vnd.github+json' : 'text/plain' }, signal: signal || AbortSignal.timeout(20000) });
  if (response.status === 404) throw fail('Repositório ou arquivo não encontrado (precisa ser público).', 404);
  if (response.status === 403 || response.status === 429) throw fail('O GitHub limitou as consultas agora (limite por hora sem login). Tente de novo mais tarde.', 429);
  if (!response.ok) throw fail(`GitHub respondeu ${response.status}.`, 502);
  if (!json) {
    const length = Number(response.headers.get('content-length') || 0);
    if (length > 2_000_000) throw fail('Arquivo grande demais para uma skill.');
    return response.text();
  }
  return response.json();
}

/** Procura as skills do repositório e baixa os textos. Devolve a prévia (sem gravar nada). */
export async function fetchGithubSkills(input) {
  const src = parseSource(input);
  const repoInfo = await get(`${API}/repos/${src.owner}/${src.repo}`);
  const ref = src.ref || repoInfo.default_branch || 'main';
  const tree = await get(`${API}/repos/${src.owner}/${src.repo}/git/trees/${encodeURIComponent(ref)}?recursive=1`);
  const files = (tree.tree || []).filter(e => e.type === 'blob').map(e => ({ path: e.path, size: e.size || 0 }));
  let roots = files.filter(f => /(^|\/)SKILL\.md$/i.test(f.path)).map(f => path.posix.dirname(f.path)).map(d => (d === '.' ? '' : d));
  if (src.sub) roots = roots.filter(d => d === src.sub || d.startsWith(`${src.sub}/`));
  if (src.skill) {
    const wanted = src.skill.toLowerCase();
    const byFolder = roots.filter(d => path.posix.basename(d).toLowerCase() === wanted);
    roots = byFolder.length ? byFolder : roots; // sem pasta com esse nome: confere o "name:" depois
  }
  if (!roots.length) throw fail('Nenhum SKILL.md encontrado nesse repositório/caminho.', 404);
  const tooMany = roots.length > 60;
  roots = roots.slice(0, 60);

  const raw = p => get(`${RAW}/${src.owner}/${src.repo}/${encodeURIComponent(ref)}/${p.split('/').map(encodeURIComponent).join('/')}`, { json: false });
  const skills = [];
  for (const dir of roots) {
    const prefix = dir ? `${dir}/` : '';
    const main = await raw(`${prefix}SKILL.md`);
    const parsed = parseSkillMd(main, path.posix.basename(dir) || src.repo);
    if (src.skill && parsed.name !== src.skill.toLowerCase() && path.posix.basename(dir).toLowerCase() !== src.skill.toLowerCase()) continue;
    const inFolder = files.filter(f => f.path.startsWith(prefix) && f.path !== `${prefix}SKILL.md` && f.path.slice(prefix.length).split('/').length <= 3);
    // Textos de referência (.md/.txt) acompanham a skill, até 30 mil caracteres.
    const extras = [];
    let budget = REF_BUDGET;
    for (const f of inFolder.filter(f => /\.(md|txt)$/i.test(f.path) && f.size && f.size <= budget).slice(0, 12)) {
      const text = (await raw(f.path)).trim();
      if (!text || text.length > budget) continue;
      budget -= text.length;
      extras.push({ path: f.path.slice(prefix.length), text });
    }
    const body = parsed.body + extras.map(e => `\n\n## Arquivo de referência: ${e.path}\n\n${e.text}`).join('');
    const scripts = inFolder.filter(f => !/\.(md|txt)$/i.test(f.path)).map(f => f.path.slice(prefix.length));
    skills.push({
      name: parsed.name, description: parsed.description, path: dir || '(raiz)', body: body.slice(0, MAX_SKILL_CHARS),
      chars: body.length, truncated: body.length > MAX_SKILL_CHARS, references: extras.map(e => e.path), ignored: scripts.slice(0, 20), ignoredCount: scripts.length
    });
  }
  if (!skills.length) throw fail(`A skill “${src.skill}” não foi encontrada nesse repositório.`, 404);
  return {
    repo: { owner: src.owner, name: src.repo, ref, stars: repoInfo.stargazers_count || 0, description: repoInfo.description || '', url: repoInfo.html_url || `https://github.com/${src.owner}/${src.repo}`, archived: Boolean(repoInfo.archived) },
    skills, tooMany
  };
}
