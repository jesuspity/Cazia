// Bibliotecas do Python da Cazia (~/.casagpt/python). Quem já tinha o Python instalado recebe as novas
// sozinho, na primeira subida da versão que precisa delas (só pacotes prontos, sem compilar nada).
import { spawn } from 'node:child_process';
import { analysisPython } from './sandbox.js';

export const PYTHON_LIBRARIES = { numpy: 'numpy', pandas: 'pandas', matplotlib: 'matplotlib', openpyxl: 'openpyxl', docx: 'python-docx', lxml: 'lxml', bs4: 'beautifulsoup4', pypdf: 'pypdf' };

const run = (command, args, timeout) => new Promise(resolve => {
  const child = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'] });
  let output = '';
  const collect = data => { output = (output + data).slice(-3000); };
  child.stdout.on('data', collect);
  child.stderr.on('data', collect);
  const timer = setTimeout(() => child.kill('SIGKILL'), timeout);
  child.on('error', error => { clearTimeout(timer); resolve({ code: -1, output: error.message }); });
  child.on('close', code => { clearTimeout(timer); resolve({ code, output }); });
});

/** Instala o que faltar. Devolve a lista instalada; sem o Python da Cazia, não faz nada. */
export async function ensurePythonLibraries({ log = console.log } = {}) {
  const python = analysisPython();
  if (!python) return [];
  const probe = await run(python, ['-I', '-c', `import importlib.util as u; print(",".join(m for m in ${JSON.stringify(Object.keys(PYTHON_LIBRARIES))} if not u.find_spec(m)))`], 30_000);
  const missing = probe.code === 0 ? probe.output.trim().split(',').filter(m => PYTHON_LIBRARIES[m]).map(m => PYTHON_LIBRARIES[m]) : [];
  if (!missing.length) return [];
  const result = await run(python, ['-m', 'pip', 'install', '-q', '--disable-pip-version-check', '--only-binary=:all:', ...missing], 5 * 60_000);
  log(result.code === 0 ? `Python da Cazia: instalei ${missing.join(', ')}.` : `Python da Cazia: não consegui instalar ${missing.join(', ')} (${result.output.trim().split('\n').at(-1)}).`);
  return result.code === 0 ? missing : [];
}
