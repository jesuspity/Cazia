// Gera extension/dist/<navegador>/ (pastas prontas para carregar sem pacote) a partir de extension/common.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../server/lib/storage.js';
import { BROWSERS, buildFiles } from '../server/lib/extensionBuild.js';

const out = path.join(ROOT, 'extension', 'dist');
for (const browser of Object.keys(BROWSERS)) {
  const dir = path.join(out, browser);
  fs.rmSync(dir, { recursive: true, force: true });
  for (const [rel, data] of buildFiles(browser)) {
    const file = path.join(dir, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, data);
  }
  console.log(`extension/dist/${browser}`);
}
