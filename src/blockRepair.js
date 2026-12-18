// Conserto automático de diagramas e gráficos que não abriram: primeiro um ajuste local (sem custo),
// depois uma vez só o modelo escolhido na Cazia. O resultado fica guardado no navegador para não repetir.
import { api } from './api.js';

const PREFIX = 'casa-fix:';
const pending = new Map();

function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i += 1) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36) + text.length.toString(36);
}
const keyOf = (kind, code) => `${PREFIX}${kind}:${hash(String(code))}`;

/** Conserto guardado: o código corrigido, '!' (já tentou e não deu) ou null (nunca tentou). */
export function cachedFix(kind, code) {
  try { return localStorage.getItem(keyOf(kind, code)); } catch { return null; }
}
export function rememberFix(kind, code, fixed) {
  try { localStorage.setItem(keyOf(kind, code), fixed || '!'); } catch { /* cheio ou bloqueado */ }
}

// Rótulo de nó retangular ou de decisão com caracteres que o Mermaid não aceita sem aspas.
const SQUARE = /(\b[\w-]+)\[(?![["(/\\])([^\]"\n]*?[():;,&#%<>?!'][^\]"\n]*?)\]/g;
const CURLY = /(\b[\w-]+)\{(?![{"])([^}"\n]*?[():;,&#%<>?!'][^}"\n]*?)\}/g;

/** Erros comuns de Mermaid escritos por modelos: rótulos com ( ) : , ; sem aspas e <br> sem fechar. */
export function quickFixMermaid(code) {
  const source = String(code || '').replace(/<br>/gi, '<br/>');
  if (!/^\s*(?:%%[^\n]*\n\s*)*(?:flowchart|graph)\b/i.test(source)) return source;
  return source
    .replace(SQUARE, (_m, id, label) => `${id}["${label.trim()}"]`)
    .replace(CURLY, (_m, id, label) => `${id}{"${label.trim()}"}`);
}

/** Pede ao modelo o código corrigido (uma chamada por bloco, mesmo se várias telas pedirem ao mesmo tempo). */
export function requestRepair(kind, code, error) {
  const key = keyOf(kind, code);
  if (pending.has(key)) return pending.get(key);
  let model = '';
  try { model = localStorage.getItem('casa-gpt-model') || ''; } catch { /* ignore */ }
  const job = api('/repair-block', { method: 'POST', json: { kind, code, error, model } })
    .then(r => String(r?.code || '').trim())
    .catch(() => null)
    .finally(() => setTimeout(() => pending.delete(key), 1000));
  pending.set(key, job);
  return job;
}

/**
 * Conserta o bloco: guardado → ajuste local → modelo. Devolve o código que abre ou '' se não deu.
 * `validate(código)` diz se o código novo abre; `localFix` é o ajuste sem custo (opcional).
 */
export async function repairBlock(kind, code, error, { localFix, validate }) {
  const ok = async candidate => { try { return Boolean(await validate(candidate)); } catch { return false; } };
  const cached = cachedFix(kind, code);
  if (cached === '!') return '';
  if (cached) return cached;
  if (localFix) {
    const local = localFix(code);
    if (local && local !== code && await ok(local)) { rememberFix(kind, code, local); return local; }
  }
  const remote = await requestRepair(kind, code, error);
  if (remote === null) return ''; // sem resposta (rede ou modelo fora): tenta de novo outro dia
  if (remote && remote !== code && await ok(remote)) { rememberFix(kind, code, remote); return remote; }
  rememberFix(kind, code, '');
  return '';
}
