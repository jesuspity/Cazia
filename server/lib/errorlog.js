// Registro de erros (data/logs/erros.jsonl): falhas de modelos, do servidor e da interface,
// para o administrador consultar e melhorar o programa. Uma linha JSON por erro.
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { DATA_DIR } from './storage.js';

export const LOG_DIR = path.join(DATA_DIR, 'logs');
export const ERROR_LOG = path.join(LOG_DIR, 'erros.jsonl');
const MAX_BYTES = 5 * 1024 * 1024;
const KINDS = new Set(['modelo', 'ferramenta', 'servidor', 'interface', 'atualizacao', 'cadastro', 'notebook', 'insatisfacao']);

const clip = (value, max) => (value === undefined || value === null ? undefined : String(value).slice(0, max));
// Nunca grava segredos: tokens, chaves e senhas são mascarados.
const scrub = text => text?.replace(/(bearer\s+|token=|key=|api[_-]?key["':\s=]+|password["':\s=]+|senha["':\s=]+)[^\s"'&,}]+/gi, '$1***')
  .replace(/\b(sk|gsk|AIza|xai|or)-?[A-Za-z0-9_-]{16,}/g, '***');

function rotate() {
  try {
    if (fs.statSync(ERROR_LOG).size < MAX_BYTES) return;
    fs.renameSync(ERROR_LOG, path.join(LOG_DIR, 'erros-anterior.jsonl'));
  } catch { /* ainda não existe */ }
}

/** Grava um erro. Campos: kind (modelo|servidor|interface), message e o contexto que houver. */
export function logError(entry = {}) {
  try {
    fs.mkdirSync(LOG_DIR, { recursive: true });
    rotate();
    const row = {
      at: new Date().toISOString(),
      kind: KINDS.has(entry.kind) ? entry.kind : 'servidor',
      user: clip(entry.user, 40),
      message: scrub(clip(entry.message, 2000)) || '(sem mensagem)',
      hint: clip(entry.hint, 400),
      category: clip(entry.category, 20),
      provider: clip(entry.provider, 60),
      model: clip(entry.model, 160),
      mode: clip(entry.mode, 20),
      chatId: clip(entry.chatId, 60),
      attempts: Array.isArray(entry.attempts) ? entry.attempts.slice(0, 6).map(a => ({ kind: clip(a.kind, 20), message: scrub(clip(a.message, 300)) })) : undefined,
      adjust: clip(entry.adjust, 200),
      route: clip(entry.route, 200),
      stack: scrub(clip(entry.stack, 3000)),
      page: clip(entry.page, 200),
      agent: clip(entry.agent, 200),
      promptChars: Number.isFinite(entry.promptChars) ? entry.promptChars : undefined
    };
    fs.appendFileSync(ERROR_LOG, `${JSON.stringify(row)}\n`, { mode: 0o600 });
  } catch (error) {
    console.warn('Não consegui gravar o registro de erros:', error.message);
  }
}

/** Identificador estável de uma linha do registro (para escolher vários e mandar corrigir). */
export const errorId = line => crypto.createHash('sha1').update(line).digest('hex').slice(0, 12);
export function errorsByIds(ids = []) {
  const wanted = new Set(ids.map(String));
  return readErrors({ limit: 20000 }).errors.filter(r => wanted.has(r.id));
}

/**
 * A mensagem do usuário mostra insatisfação com a resposta anterior? Frases curtas de reclamação
 * ("não era isso", "está errado", "não funcionou"…). Perguntas novas e agradecimentos não contam.
 */
const UNHAPPY = [
  /\bn[ãa]o (?:[eé]|era|foi) (?:isso|o que (?:eu )?(?:pedi|queria))/i,
  /\b(?:est(?:[aá]|ão)|t[aá]|ficou|ficaram|continua|continuam|ainda est(?:[aá]|ão)|veio|vieram|saiu|sa[ií]ram)\s+(?:tudo\s+|muito\s+|bem\s+)?(?:errad|incorret|incomplet|quebrad|cortad|estranh|feio|ruim|p[eé]ssim|horr[ií]vel)/i,
  /\bn[ãa]o (?:funcionou|funciona|deu certo|resolveu|entendeu|respondeu|abriu|aparece|apareceu|carregou|mudou nada|gostei)/i,
  /\b(?:resposta|isso|voc[eê])\s+(?:est[aá]\s+)?(?:errad|incorret|in[uú]til|p[eé]ssim|horr[ií]vel|ruim)/i,
  /\b(?:de novo|outra vez)\s+(?:o mesmo )?(?:erro|errado|isso)/i,
  /\b(?:continua|ainda)\s+(?:com\s+)?(?:o\s+)?(?:mesmo\s+)?(?:erro|problema|bug)/i,
  /\b(?:voc[eê]|vc)\s+(?:errou|inventou|ignorou|esqueceu|n[ãa]o leu)/i,
  /\b(?:as cores|o layout|a imagem|o gr[aá]fico|o arquivo|o link)\s+(?:est(?:[aá]|ão)|ficou|ficaram)\s+(?:errad|quebrad|feio|ruim)/i
];
export function dissatisfied(text) {
  const t = String(text || '').trim();
  if (!t || t.length > 1500) return false;
  return UNHAPPY.some(re => re.test(t));
}

/** Lê os erros mais recentes (do mais novo para o mais antigo). */
export function readErrors({ limit = 300, kind = '', q = '' } = {}) {
  let lines = [];
  for (const file of [path.join(LOG_DIR, 'erros-anterior.jsonl'), ERROR_LOG]) {
    try { lines = lines.concat(fs.readFileSync(file, 'utf8').split('\n').filter(Boolean)); } catch { /* sem arquivo */ }
  }
  const needle = String(q || '').toLowerCase();
  const out = [];
  for (let i = lines.length - 1; i >= 0 && out.length < limit; i -= 1) {
    let row;
    try { row = JSON.parse(lines[i]); } catch { continue; }
    row.id = errorId(lines[i]);
    if (kind && row.kind !== kind) continue;
    if (needle && !JSON.stringify(row).toLowerCase().includes(needle)) continue;
    out.push(row);
  }
  return { errors: out, total: lines.length };
}

/** Resumo: quantos erros por modelo/categoria nos últimos 7 dias. */
export function summarizeErrors() {
  const since = Date.now() - 7 * 24 * 3600 * 1000;
  const { errors } = readErrors({ limit: 5000 });
  const byModel = new Map();
  for (const row of errors) {
    if (Date.parse(row.at) < since || row.kind !== 'modelo') continue;
    const key = `${row.provider || '?'} · ${row.model || '?'}`;
    const item = byModel.get(key) || { model: key, count: 0, last: row.at, category: row.category };
    item.count += 1;
    byModel.set(key, item);
  }
  return [...byModel.values()].sort((a, b) => b.count - a.count).slice(0, 15);
}

export function clearErrors() {
  for (const file of [ERROR_LOG, path.join(LOG_DIR, 'erros-anterior.jsonl')]) {
    try { fs.rmSync(file, { force: true }); } catch { /* ignore */ }
  }
}
