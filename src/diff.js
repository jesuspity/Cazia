// Diff de linhas usado em "Aplicar na pasta" (Programador).
const MAX_DIFF_CELLS = 2_500_000;

/** Diff de linhas (LCS). Devolve [{ type: 'same'|'add'|'del', text }]. */
export function diffLines(before, after) {
  const a = before.split('\n');
  const b = after.split('\n');
  if (a.length * b.length > MAX_DIFF_CELLS) return null;
  const n = a.length;
  const m = b.length;
  const table = Array.from({ length: n + 1 }, () => new Uint32Array(m + 1));
  for (let i = n - 1; i >= 0; i -= 1) for (let j = m - 1; j >= 0; j -= 1) table[i][j] = a[i] === b[j] ? table[i + 1][j + 1] + 1 : Math.max(table[i + 1][j], table[i][j + 1]);
  const out = [];
  let i = 0;
  let j = 0;
  while (i < n && j < m) {
    if (a[i] === b[j]) { out.push({ type: 'same', text: a[i] }); i += 1; j += 1; } else if (table[i + 1][j] >= table[i][j + 1]) { out.push({ type: 'del', text: a[i] }); i += 1; } else { out.push({ type: 'add', text: b[j] }); j += 1; }
  }
  while (i < n) out.push({ type: 'del', text: a[i++] });
  while (j < m) out.push({ type: 'add', text: b[j++] });
  return out;
}

/** Só as linhas alteradas com 2 de contexto; trechos iguais longos viram "…". */
export function compactDiff(lines, context = 2) {
  const keep = lines.map(() => false);
  lines.forEach((l, i) => { if (l.type !== 'same') for (let k = Math.max(0, i - context); k <= Math.min(lines.length - 1, i + context); k += 1) keep[k] = true; });
  const out = [];
  lines.forEach((l, i) => { if (keep[i]) out.push(l); else if (out.at(-1)?.type !== 'gap') out.push({ type: 'gap' }); });
  return out;
}

