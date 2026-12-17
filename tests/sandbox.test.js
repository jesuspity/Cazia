import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bwrapArgs, sandboxAvailable, sandboxKind } from '../server/lib/sandbox.js';
import { runCodeFile, CODE_TOOL_NAMES } from '../server/lib/agentTools.js';

test('bubblewrap: só a pasta da conversa com escrita, sem rede, sem /home e sem chamar o bwrap de novo', () => {
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-bw-'));
  const a = bwrapArgs(root);
  const pairs = (flag) => a.flatMap((x, i) => (x === flag ? [a[i + 1]] : []));
  assert.ok(a.includes('--unshare-all') && a.includes('--unshare-user') && a.includes('--disable-userns'), 'isolamento completo, rede inclusive');
  assert.ok(!a.includes('--share-net'), 'nunca compartilha a rede');
  assert.deepEqual(pairs('--bind'), [root], 'escrita só na pasta da conversa');
  for (const dir of [...pairs('--ro-bind'), ...pairs('--bind')]) {
    assert.ok(!/^\/(home|Users|root)(\/|$)/.test(dir) || dir === root || dir.includes('node') || dir.includes('python'), `não expõe ${dir}`);
  }
  assert.ok(!pairs('--ro-bind-try').some(p => /passwd|shadow|sudoers/.test(p)), 'nada de contas do sistema');
  assert.equal(a[a.indexOf('--chdir') + 1], root);
  fs.rmSync(root, { recursive: true, force: true });
});

test('Executar código: JavaScript roda isolado e lista os arquivos criados', { skip: !sandboxAvailable() && 'sem sandbox nesta máquina' }, async () => {
  assert.ok(CODE_TOOL_NAMES.has('run_python') && CODE_TOOL_NAMES.has('run_javascript'));
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-js-'));
  const { r, created } = await runCodeFile(root, 'javascript', "import fs from 'node:fs';\nfs.writeFileSync('fig.svg', '<svg xmlns=\"http://www.w3.org/2000/svg\"/>');\nconsole.log(2 ** 10);");
  assert.equal(r.code, 0, r.stderr);
  assert.equal(r.stdout.trim(), '1024');
  assert.deepEqual(created, ['fig.svg']);
  const blocked = await runCodeFile(root, 'javascript', "import fs from 'node:fs';\ntry { fs.readFileSync(process.env.SECRET_PATH || '/etc/hosts'); fs.writeFileSync('/tmp/../' + 'x', '1'); } catch (e) { console.log('ok'); }\nconst r = await fetch('http://127.0.0.1:9', { signal: AbortSignal.timeout(2000) }).then(() => 'rede', () => 'sem rede'); console.log(r);");
  assert.match(blocked.r.stdout, /sem rede/, `kind=${sandboxKind()}`);
  assert.ok(!fs.readdirSync(root).some(f => f.startsWith('run-')), 'o programa temporário é apagado');
  fs.rmSync(root, { recursive: true, force: true });
});
