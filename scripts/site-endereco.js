// Copia o endereço "de qualquer lugar" atual (data/endereco-publico.txt) para public/acesso.json,
// que o site do GitHub Pages usa no botão "Abrir de qualquer lugar". Depois: commit + push.
import fs from 'node:fs';
const url = fs.readFileSync(new URL('../data/endereco-publico.txt', import.meta.url), 'utf8').trim();
if (!/^https:\/\/[a-z0-9.-]+\.trycloudflare\.com\/?$/i.test(url)) { console.error('Endereço inválido:', url); process.exit(1); }
fs.writeFileSync(new URL('../public/acesso.json', import.meta.url), JSON.stringify({ url }) + '\n');
console.log('public/acesso.json →', url);
