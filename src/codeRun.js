// Se o botão Executar aparece nos blocos de código (Python/JavaScript): vem de /api/status (codeAvailable).
let available = false;
const listeners = new Set();
export const canRunCode = () => available;
export function setCanRunCode(value) {
  const next = Boolean(value);
  if (next === available) return;
  available = next;
  for (const fn of listeners) fn(next);
}
export function onCanRunCode(fn) { listeners.add(fn); return () => listeners.delete(fn); }
export const RUN_LANGS = { python: 'python', py: 'python', python3: 'python', javascript: 'javascript', js: 'javascript', node: 'javascript', mjs: 'javascript' };
