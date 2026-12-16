import test from 'node:test';
import assert from 'node:assert/strict';
import { tempEnv } from './helpers.js';

tempEnv('githubskills');
const { parseSource } = await import('../server/lib/githubSkills.js');

test('entende os formatos de origem de skills do GitHub', () => {
  assert.deepEqual(parseSource('anthropics/skills@pdf'), { owner: 'anthropics', repo: 'skills', ref: '', sub: '', skill: 'pdf' });
  assert.deepEqual(parseSource('npx skills add vercel-labs/agent-skills@react-best-practices -g -y'), { owner: 'vercel-labs', repo: 'agent-skills', ref: '', sub: '', skill: 'react-best-practices' });
  assert.deepEqual(parseSource('https://github.com/anthropics/skills/tree/main/skills/pdf'), { owner: 'anthropics', repo: 'skills', ref: 'main', sub: 'skills/pdf', skill: '' });
  assert.deepEqual(parseSource('https://github.com/o/r/blob/dev/x/SKILL.md'), { owner: 'o', repo: 'r', ref: 'dev', sub: 'x', skill: '' });
  assert.equal(parseSource('dono/repo.git').repo, 'repo');
  assert.throws(() => parseSource('só-um-nome'));
  assert.throws(() => parseSource('o/r/../../etc'));
});

test('pasta de referência: acha as citações com @', async () => {
  const { findMentions } = await import('../server/lib/refFolder.js');
  const files = [{ path: 'config.py' }, { path: 'docs/leia me.md' }, { path: 'src/App.jsx' }];
  assert.deepEqual(findMentions('veja @config.py, @"docs/leia me.md" e @src/App.jsx.', files), ['config.py', 'docs/leia me.md', 'src/App.jsx']);
  assert.deepEqual(findMentions('email a@b.com e @inexistente', files), []);
  assert.deepEqual(findMentions('@App.jsx', files), ['src/App.jsx']);
});

test('links do Google Drive', async () => {
  const { parseDriveLink } = await import('../server/lib/drive.js');
  assert.deepEqual(parseDriveLink('https://drive.google.com/file/d/1AbCdEfGhIjKlMnOp/view?usp=sharing'), { id: '1AbCdEfGhIjKlMnOp', kind: 'file' });
  assert.deepEqual(parseDriveLink('https://docs.google.com/spreadsheets/d/1AbCdEfGhIjKlMnOp/edit#gid=0'), { id: '1AbCdEfGhIjKlMnOp', kind: 'spreadsheets' });
  assert.deepEqual(parseDriveLink('https://drive.google.com/open?id=1AbCdEfGhIjKlMnOp'), { id: '1AbCdEfGhIjKlMnOp', kind: 'file' });
  assert.throws(() => parseDriveLink('https://drive.google.com/drive/folders/1AbCdEfGhIjKlMnOp'));
  assert.throws(() => parseDriveLink('https://google.com.evil.io/file/d/1AbCdEfGhIjKlMnOp'));
});
