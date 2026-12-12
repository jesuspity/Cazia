// PDF de verdade a partir do HTML já formatado dos artefatos (documento, apresentação, planilha, mapa, infográfico).
// Usa o Chrome/Edge/Brave instalado, em segundo plano, sem JavaScript e sem rede: o HTML só desenha texto e imagens embutidas.
import { execFile } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import crypto from 'node:crypto';

export const MAX_PDF_HTML = 12 * 1024 * 1024;

const CANDIDATES = {
  darwin: [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
    '/Applications/Chromium.app/Contents/MacOS/Chromium'
  ],
  win32: [
    `${process.env['PROGRAMFILES'] || 'C:\\Program Files'}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)'}\\Google\\Chrome\\Application\\chrome.exe`,
    `${process.env['PROGRAMFILES(X86)'] || 'C:\\Program Files (x86)'}\\Microsoft\\Edge\\Application\\msedge.exe`,
    `${process.env['PROGRAMFILES'] || 'C:\\Program Files'}\\Microsoft\\Edge\\Application\\msedge.exe`
  ],
  linux: ['/usr/bin/google-chrome', '/usr/bin/google-chrome-stable', '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/microsoft-edge']
};

let cached;
export function findChrome() {
  if (cached !== undefined) return cached;
  const list = [process.env.CASA_CHROME, ...(CANDIDATES[process.platform] || CANDIDATES.linux)].filter(Boolean);
  cached = list.find(p => { try { return fs.statSync(p).isFile(); } catch { return false; } }) || null;
  return cached;
}

/** Tira do HTML tudo o que poderia buscar algo fora (scripts, molduras, links externos, url() remotas). */
export function sanitizeForPdf(html) {
  return String(html || '')
    .replace(/<script\b[\s\S]*?<\/script\s*>/gi, '')
    .replace(/<(iframe|object|embed|frame|frameset|portal|video|audio|source|track|link|base|meta(?=[^>]*http-equiv))\b[^>]*>/gi, '')
    .replace(/<\/(iframe|object|embed|frame|frameset|portal|video|audio)\s*>/gi, '')
    .replace(/\s(on[a-z]+)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/\s(src|href|xlink:href|srcset|poster|action|formaction|background)\s*=\s*("(?!\s*(data:|#))[^"]*"|'(?!\s*(data:|#))[^']*'|(?!data:|#)[^\s>"']+)/gi, '')
    .replace(/url\(\s*(['"]?)(?!data:|#)[^)]*\)/gi, 'none')
    .replace(/@import[^;]+;/gi, '');
}

/** Gera o PDF. Devolve um Buffer. */
export async function htmlToPdf(html, { timeoutMs = 60000 } = {}) {
  const chrome = findChrome();
  if (!chrome) throw Object.assign(new Error('Nenhum Chrome, Edge ou Brave encontrado neste computador para gerar o PDF.'), { status: 501 });
  // Política de segurança na própria página: nenhum script e nenhuma busca fora (só imagens e fontes embutidas).
  const csp = `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:">`;
  const clean = sanitizeForPdf(html);
  const head = /<head[^>]*>/i.exec(clean);
  const source = head ? clean.slice(0, head.index + head[0].length) + csp + clean.slice(head.index + head[0].length) : `<!DOCTYPE html><html><head><meta charset="utf-8">${csp}</head><body>${clean}</body></html>`;
  if (!clean.trim()) throw Object.assign(new Error('Nada para converter.'), { status: 400 });
  if (source.length > MAX_PDF_HTML) throw Object.assign(new Error('Conteúdo grande demais para o PDF.'), { status: 413 });
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'casagpt-pdf-'));
  const input = path.join(dir, `${crypto.randomUUID()}.html`);
  const output = path.join(dir, 'saida.pdf');
  fs.writeFileSync(input, source, { mode: 0o600 });
  const args = [
    '--headless=new', '--disable-gpu', '--no-first-run', '--no-default-browser-check', '--disable-extensions',
    '--disable-background-networking', '--disable-sync', '--disable-component-update', '--mute-audio',
    // Sem rede: nomes não resolvem e qualquer conexão vai para um proxy inexistente (inclusive endereços locais).
    '--host-resolver-rules=MAP * ~NOTFOUND', '--proxy-server=http://127.0.0.1:9', '--proxy-bypass-list=<-loopback>',
    `--user-data-dir=${path.join(dir, 'perfil')}`,
    '--no-pdf-header-footer', '--print-to-pdf-no-header', `--print-to-pdf=${output}`,
    `file://${input}`
  ];
  try {
    await new Promise((resolve, reject) => {
      execFile(chrome, args, { timeout: timeoutMs, windowsHide: true, maxBuffer: 4 * 1024 * 1024 }, error => {
        if (fs.existsSync(output) && fs.statSync(output).size > 0) resolve();
        else reject(Object.assign(new Error(`O Chrome não gerou o PDF${error ? `: ${String(error.message).split('\n')[0].slice(0, 160)}` : '.'}`), { status: 500 }));
      });
    });
    return fs.readFileSync(output);
  } finally {
    fs.rm(dir, { recursive: true, force: true }, () => {});
  }
}
