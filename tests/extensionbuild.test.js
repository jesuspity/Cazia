import test from 'node:test';
import assert from 'node:assert/strict';
import { BROWSERS, buildFiles, manifestFor } from '../server/lib/extensionBuild.js';

test('cada navegador recebe um manifesto próprio e coerente', () => {
  for (const b of Object.keys(BROWSERS)) {
    const files = buildFiles(b);
    const manifest = JSON.parse(files.get('manifest.json').toString());
    assert.equal(manifest.manifest_version, 3);
    for (const f of ['sidepanel.html', 'sidepanel.js', 'background.js', 'page-agent.js', 'tools.js', 'api.js', 'icons/icon-48.png']) assert.ok(files.has(f), `${b}: falta ${f}`);
    assert.ok(files.get('LEIA-ME.txt').length > 50);
  }
  const edge = manifestFor('edge'), chrome = manifestFor('chrome'), fx = manifestFor('firefox'), sf = manifestFor('safari');
  assert.ok(edge.key && chrome.key && edge.side_panel && edge.permissions.includes('sidePanel'));
  assert.ok(!fx.key && !fx.side_panel && !fx.permissions.includes('sidePanel'));
  assert.ok(fx.sidebar_action && fx.browser_specific_settings.gecko.id && fx.background.scripts);
  assert.ok(!sf.key && !sf.permissions.includes('downloads') && !sf.permissions.includes('sidePanel'));
  assert.throws(() => manifestFor('opera'));
});
