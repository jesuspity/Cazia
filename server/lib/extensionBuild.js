// Monta a extensão do navegador (Edge, Chrome, Firefox, Safari) a partir da pasta comum extension/common.
// Só o manifesto muda de um navegador para outro; o resto do código é o mesmo.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from './storage.js';

export const EXTENSION_DIR = path.join(ROOT, 'extension', 'common');

// Chave pública (não é segredo): fixa o ID da extensão no Edge e no Chrome, que o servidor já aceita.
const PUBLIC_KEY = 'MIIBIjANBgkqhkiG9w0BAQEFAAOCAQ8AMIIBCgKCAQEArQJBaiapB9uqx/484vomMmXkLV3HdnTJj95zOw38QpkOt5gnkSzUW6I12QnJaGKqL8Wfd0q0+eluJTYv4xPVSKwz/lWcWlO+3ym5d1zTdMPAUAJyOc4Mu3iFJbsFGmO2jxZKgd73xC8NOdjGkr+RpMO1CYnTFluv+O94U2Hxkvb7M9qVhY0XMh1eNcyxQqzLSUcF86AeB1dKd8U+1Z4rcT/NnjIh2mptJa9r033mK8yAwYjVwY1CZ5rXoKZvluOJZ9NK0osBjNvwstUDY8FZxNfwj0XW0hAGsqGsDsvRGIwVVQOK6ytDL46pshmB74td8cL9jZUrRdR6lJAu/h4z7QIDAQAB';

export const BROWSERS = {
  edge: { name: 'Microsoft Edge', folder: 'cazia-edge' },
  chrome: { name: 'Google Chrome', folder: 'cazia-chrome' },
  firefox: { name: 'Mozilla Firefox', folder: 'cazia-firefox' },
  safari: { name: 'Safari', folder: 'cazia-safari' }
};
export const isBrowser = value => Object.hasOwn(BROWSERS, String(value));

const appVersion = () => { try { return JSON.parse(fs.readFileSync(path.join(ROOT, 'package.json'), 'utf8')).version; } catch { return '1.0.0'; } };

export function manifestFor(browser, version = appVersion()) {
  if (!isBrowser(browser)) throw new Error(`Navegador desconhecido: ${browser}`);
  const icons = { 16: 'icons/icon-16.png', 32: 'icons/icon-32.png', 48: 'icons/icon-48.png', 128: 'icons/icon-128.png' };
  const base = {
    manifest_version: 3,
    name: 'Cazia',
    short_name: 'Cazia',
    version,
    description: 'A Cazia no seu navegador: conversa ao lado de qualquer site e controla abas, formulários e downloads com a sua autorização.',
    icons,
    action: { default_title: 'Abrir a Cazia', default_icon: { 16: icons[16], 32: icons[32] } },
    permissions: ['storage', 'tabs', 'scripting', 'contextMenus'],
    host_permissions: ['<all_urls>']
  };
  const keyboard = { suggested_key: { default: 'Ctrl+Shift+Y', mac: 'Command+Shift+Y' }, description: 'Abrir a Cazia' };
  if (browser === 'edge' || browser === 'chrome') {
    return {
      ...base, key: PUBLIC_KEY, minimum_chrome_version: '116',
      side_panel: { default_path: 'sidepanel.html' },
      background: { service_worker: 'background.js' },
      permissions: [...base.permissions, 'sidePanel', 'downloads'],
      commands: { _execute_action: keyboard }
    };
  }
  if (browser === 'firefox') {
    return {
      ...base,
      browser_specific_settings: { gecko: { id: 'cazia@localhost', strict_min_version: '115.0' } },
      background: { scripts: ['background.js'] },
      sidebar_action: { default_title: 'Cazia', default_panel: 'sidepanel.html', default_icon: { 16: icons[16], 32: icons[32] }, open_at_install: false },
      permissions: [...base.permissions, 'downloads'],
      commands: { _execute_sidebar_action: keyboard }
    };
  }
  // Safari: sem painel lateral nem API de downloads; o painel abre numa janela própria.
  return { ...base, background: { service_worker: 'background.js' } };
}

const README = {
  edge: `Instalar no Edge: abra edge://extensions, ligue o "Modo do desenvolvedor", clique em "Carregar sem pacote" e escolha esta pasta.`,
  chrome: `Instalar no Chrome: abra chrome://extensions, ligue o "Modo do desenvolvedor", clique em "Carregar sem pacote" e escolha esta pasta.`,
  firefox: `Instalar no Firefox: abra about:debugging#/runtime/this-firefox, clique em "Carregar extensão temporária..." e escolha o arquivo manifest.json desta pasta. (Temporária: some ao fechar o Firefox. No Firefox Developer Edition ou Nightly dá para deixar permanente com xpinstall.signatures.required = false.) Depois, em about:addons > Cazia > Permissões, permita o acesso a todos os sites.`,
  safari: `Instalar no Safari (precisa do Xcode, só no Mac): na pasta do programa Cazia, rode  npm run extension:safari  (ou, com esta pasta, xcrun safari-web-extension-converter --app-name Cazia <esta pasta>) e, no Xcode, clique em Run. No Safari: Configurações > Avançado > "Mostrar recursos para desenvolvedores web"; menu Desenvolver > "Permitir extensões não assinadas"; depois Configurações > Extensões > Cazia, ligue e permita em "Todos os sites". O painel abre numa janela própria ao clicar no ícone.`
};

/** Arquivos da extensão de um navegador: Map(caminho relativo → Buffer). */
export function buildFiles(browser, version) {
  const files = new Map();
  const walk = (dir, rel = '') => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') || entry.name === 'LEIA-ME.md') continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full, `${rel}${entry.name}/`);
      else files.set(`${rel}${entry.name}`, fs.readFileSync(full));
    }
  };
  walk(EXTENSION_DIR);
  files.set('manifest.json', Buffer.from(JSON.stringify(manifestFor(browser, version), null, 2)));
  files.set('LEIA-ME.txt', Buffer.from(`Cazia para ${BROWSERS[browser].name}\n\n${README[browser]}\n\nEntre com o endereço da sua Cazia (padrão http://127.0.0.1:3210) e o seu usuário. É preciso ter o modo Agente liberado.\n`));
  return files;
}
