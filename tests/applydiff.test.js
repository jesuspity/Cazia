import test from 'node:test';
import assert from 'node:assert/strict';
import { diffLines, compactDiff } from '../src/diff.js';
import { extractCodeBlocks } from '../src/codefiles.js';

test('diff de linhas marca adições e remoções', () => {
  const d = diffLines('a\nb\nc\n', 'a\nB\nc\nd\n');
  assert.deepEqual(d.filter(l => l.type !== 'same').map(l => `${l.type}:${l.text}`), ['del:b', 'add:B', 'add:d']);
  const big = Array.from({ length: 100 }, (_, i) => `l${i}`).join('\n');
  const compact = compactDiff(diffLines(big, big.replace('l50', 'X')));
  assert.ok(compact.some(l => l.type === 'gap'));
  assert.ok(compact.length < 15);
});

test('blocos com caminho em negrito viram arquivos para aplicar', () => {
  const blocks = extractCodeBlocks('**`src/app.py`**\n```python\nprint(1)\n```\n\n```bash\nls\n```');
  const named = blocks.filter(b => !b.guessed).map(b => b.baseName);
  assert.deepEqual(named, ['src/app.py']);
});
