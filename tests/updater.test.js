// Atualizar pelo botão: versões, changelog, pré-checagens, proteção contra versão que não sobe
// e reaproveitamento do túnel temporário.
import test from 'node:test';
import assert from 'node:assert/strict';
import { tempEnv } from './helpers.js';

tempEnv('updater');
const { depsSignature, cmpVersion, changelogBetween, filterDirty, precheck, crashDecision, beginRun, activeRuns, CRASH_LIMIT } = await import('../server/lib/updater.js');
const { canReuse, isOurTunnel } = await import('../server/lib/tunnel.js');

test('compara versões', () => {
  assert.ok(cmpVersion('5.15.0', '5.14.9') > 0);
  assert.ok(cmpVersion('5.9.0', '5.10.0') < 0);
  assert.equal(cmpVersion('5.15.0', '5.15.0'), 0);
});

const CHANGELOG = `# Histórico de versões

## 5.17.0 — c
- terceira

## 5.16.0 — b
- segunda

## 5.15.0 — a
- primeira
`;
test('changelog entre duas versões (sem a atual, com a nova)', () => {
  const text = changelogBetween(CHANGELOG, '5.15.0', '5.17.0');
  assert.match(text, /5\.17\.0/);
  assert.match(text, /5\.16\.0/);
  assert.doesNotMatch(text, /primeira/);
  assert.equal(changelogBetween(CHANGELOG, '5.17.0', '5.17.0'), '');
});

test('alterações locais ignoram public/acesso.json', () => {
  const dirty = filterDirty(' M public/acesso.json\n M src/App.jsx\n?? novo.txt\n');
  assert.deepEqual(dirty.map(d => d.file), ['src/App.jsx', 'novo.txt']);
  assert.equal(filterDirty(' M public/acesso.json\n').length, 0);
});

test('pré-checagens recusam com o motivo certo', () => {
  assert.equal(precheck({ branch: 'dev', dirty: [], behind: 2 }).code, 'branch');
  const dirty = precheck({ branch: 'main', dirty: [{ file: 'src/App.jsx' }], behind: 2 });
  assert.equal(dirty.code, 'dirty');
  assert.deepEqual(dirty.files, ['src/App.jsx']);
  assert.equal(precheck({ branch: 'main', dirty: [], behind: 0 }).code, 'uptodate');
  assert.equal(precheck({ branch: 'main', dirty: [], behind: 3, active: 1 }).code, 'busy');
  assert.equal(precheck({ branch: 'main', dirty: [], behind: 3, active: 0 }).ok, true);
});

test('contador de respostas em andamento', () => {
  const before = activeRuns();
  const end = beginRun();
  assert.equal(activeRuns(), before + 1);
  end(); end(); // chamar duas vezes não desconta duas
  assert.equal(activeRuns(), before);
});

test('volta para a versão anterior só depois de 3 quedas em menos de 2 minutos', () => {
  let state = { pending: true, prev: 'abc', from: '5.15.0', to: '5.16.0', boots: [] };
  const t0 = 1_000_000;
  let r = crashDecision(state, t0);
  assert.equal(r.rollback, false);
  r = crashDecision(r.state, t0 + 15_000);
  assert.equal(r.rollback, false);
  r = crashDecision(r.state, t0 + 30_000);
  assert.equal(r.rollback, true);
  assert.equal(r.state.boots.length, CRASH_LIMIT);
  // Quedas espaçadas (fora da janela de 2 min) não somam.
  r = crashDecision({ ...state, boots: [t0, t0 + 10_000] }, t0 + 200_000);
  assert.equal(r.rollback, false);
  // Sem atualização pendente, nada a fazer.
  assert.equal(crashDecision({ pending: false, prev: 'abc' }, t0).rollback, false);
});

test('reaproveita o túnel salvo só se for o mesmo cloudflared, vivo e na mesma porta', () => {
  const saved = { pid: 4242, url: 'https://abc-def.trycloudflare.com', port: 3210, startedAt: 1 };
  const alive = pid => pid === 4242;
  const command = () => '/opt/homebrew/bin/cloudflared tunnel --no-autoupdate --url http://127.0.0.1:3210';
  assert.equal(canReuse(saved, 3210, { alive, command }), true);
  assert.equal(canReuse(saved, 3299, { alive, command }), false, 'outra porta');
  assert.equal(canReuse(saved, 3210, { alive: () => false, command }), false, 'processo morto');
  assert.equal(canReuse(saved, 3210, { alive, command: () => '/usr/bin/vim' }), false, 'PID reaproveitado por outro programa');
  assert.equal(canReuse({ ...saved, url: '' }, 3210, { alive, command }), false, 'ainda sem endereço');
  assert.equal(canReuse(null, 3210, { alive, command }), false);
  assert.equal(isOurTunnel(saved, { alive, command }), true);
  assert.equal(isOurTunnel(saved, { alive, command: () => 'node server.js' }), false, 'nunca encerra outro programa');
});

test('trocar só a versão não reinstala as dependências', () => {
  const pkg = v => JSON.stringify({ name: 'cazia', version: v, dependencies: { express: '^5.0.0' } });
  const lock = (v, ex = '5.1.0') => JSON.stringify({ name: 'cazia', version: v, lockfileVersion: 3, packages: { '': { name: 'cazia', version: v, dependencies: { express: '^5.0.0' } }, 'node_modules/express': { version: ex } } });
  assert.equal(depsSignature(pkg('5.15.0'), lock('5.15.0')), depsSignature(pkg('5.16.0'), lock('5.16.0')));
  assert.notEqual(depsSignature(pkg('5.15.0'), lock('5.15.0')), depsSignature(pkg('5.16.0'), lock('5.16.0', '5.2.0')));
});

test('reinício depois de atualizar: launchd, systemd ou nenhum', async () => {
  const { restartMode, isSupervised, restartExitCode, RESTART_EXIT_CODE } = await import('../server/lib/updater.js');
  const saved = { s: process.env.CAZIA_SUPERVISED, i: process.env.INVOCATION_ID };
  try {
    delete process.env.CAZIA_SUPERVISED; delete process.env.INVOCATION_ID;
    assert.equal(restartMode(), ''); assert.equal(isSupervised(), false);
    process.env.INVOCATION_ID = 'abc123';
    assert.equal(restartMode(), 'systemd'); assert.equal(isSupervised(), true);
    assert.equal(restartExitCode(), RESTART_EXIT_CODE, 'no systemd sai com código de erro para o Restart=on-failure subir de novo');
    process.env.CAZIA_SUPERVISED = '1';
    assert.equal(restartMode(), 'launchd'); assert.equal(restartExitCode(), 0);
  } finally {
    if (saved.s === undefined) delete process.env.CAZIA_SUPERVISED; else process.env.CAZIA_SUPERVISED = saved.s;
    if (saved.i === undefined) delete process.env.INVOCATION_ID; else process.env.INVOCATION_ID = saved.i;
  }
});

test('dependência que falta no disco obriga a instalar, mesmo com a lista igual', async () => {
  const fs = await import('node:fs');
  const os = await import('node:os');
  const path = await import('node:path');
  const { missingDeps } = await import('../server/lib/updater.js');
  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'cazia-deps-'));
  fs.writeFileSync(path.join(root, 'package.json'), JSON.stringify({ dependencies: { qrcode: '^1.5.4', express: '^5' }, devDependencies: { vite: '^7' } }));
  for (const name of ['express', 'vite']) {
    fs.mkdirSync(path.join(root, 'node_modules', name), { recursive: true });
    fs.writeFileSync(path.join(root, 'node_modules', name, 'package.json'), '{}');
  }
  assert.deepEqual(missingDeps(root), ['qrcode']);
  fs.mkdirSync(path.join(root, 'node_modules', 'qrcode'));
  fs.writeFileSync(path.join(root, 'node_modules', 'qrcode', 'package.json'), '{}');
  assert.deepEqual(missingDeps(root), []);
  fs.rmSync(root, { recursive: true, force: true });
});
