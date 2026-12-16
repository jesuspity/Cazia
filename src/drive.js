// Google Drive no navegador: cada usuário entra com a própria conta do Google (o token fica só
// nesta aba, nunca vai para o servidor da Cazia) e escolhe arquivos no seletor oficial do Google.
import { api, apiUrl, getToken } from './api.js';

/** Baixa pelo servidor um arquivo compartilhado por link e devolve um File. */
export async function fileFromDriveLink(url) {
  const response = await fetch(apiUrl('/drive/link'), { method: 'POST', headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${getToken()}` }, body: JSON.stringify({ url }) });
  if (!response.ok) throw new Error((await response.json().catch(() => ({}))).error || `Falha ${response.status}`);
  const name = decodeURIComponent(response.headers.get('X-File-Name') || 'arquivo-do-drive');
  return new File([await response.blob()], name, { type: response.headers.get('X-File-Type') || 'application/octet-stream' });
}

const loaded = {};
const loadScript = src => (loaded[src] ||= new Promise((resolve, reject) => {
  const el = document.createElement('script');
  el.src = src; el.async = true; el.onload = resolve; el.onerror = () => { delete loaded[src]; reject(new Error('Não foi possível carregar o Google (sem internet?).')); };
  document.head.appendChild(el);
}));

let cachedToken = null; // { token, expires }

async function accessToken(clientId) {
  if (cachedToken && cachedToken.expires > Date.now() + 60_000) return cachedToken.token;
  await loadScript('https://accounts.google.com/gsi/client');
  return new Promise((resolve, reject) => {
    const client = window.google.accounts.oauth2.initTokenClient({
      client_id: clientId,
      // drive.file: a Cazia só vê os arquivos que você escolher no seletor.
      scope: 'https://www.googleapis.com/auth/drive.file',
      callback: r => {
        if (r.error) return reject(new Error(r.error === 'access_denied' ? 'Acesso ao Google Drive não autorizado.' : `Google: ${r.error}`));
        cachedToken = { token: r.access_token, expires: Date.now() + Number(r.expires_in || 3600) * 1000 };
        resolve(r.access_token);
      },
      error_callback: e => reject(new Error(e?.type === 'popup_closed' ? 'Janela do Google fechada.' : `Google: ${e?.message || e?.type || 'erro'}. Confira se este endereço (${window.location.origin}) está nas origens autorizadas do ID do cliente.`))
    });
    client.requestAccessToken({ prompt: '' });
  });
}

const EXPORT = {
  'application/vnd.google-apps.document': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'docx'],
  'application/vnd.google-apps.spreadsheet': ['application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', 'xlsx'],
  'application/vnd.google-apps.presentation': ['application/vnd.openxmlformats-officedocument.presentationml.presentation', 'pptx'],
  'application/vnd.google-apps.drawing': ['application/pdf', 'pdf']
};

/** Abre o seletor do Google Drive e devolve os arquivos escolhidos como File[]. */
export async function pickFromDrive({ folders = false } = {}) {
  const config = await api('/drive/config');
  if (!config.enabled) throw Object.assign(new Error('O Google Drive ainda não foi configurado pelo administrador (Configurações → Geral → Google Drive).'), { notConfigured: true });
  const token = await accessToken(config.clientId);
  await loadScript('https://apis.google.com/js/api.js');
  await new Promise(resolve => window.gapi.load('picker', resolve));
  const { google } = window;
  const docs = await new Promise((resolve, reject) => {
    const view = new google.picker.DocsView(google.picker.ViewId.DOCS).setIncludeFolders(true).setSelectFolderEnabled(folders);
    const builder = new google.picker.PickerBuilder()
      .addView(view)
      .addView(new google.picker.DocsView(google.picker.ViewId.RECENTLY_PICKED))
      .enableFeature(google.picker.Feature.MULTISELECT_ENABLED)
      .setOAuthToken(token)
      .setDeveloperKey(config.apiKey)
      .setLocale('pt-BR')
      .setTitle('Escolha arquivos para a Cazia')
      .setCallback(data => {
        if (data.action === google.picker.Action.PICKED) resolve(data.docs || []);
        else if (data.action === google.picker.Action.CANCEL) resolve([]);
      });
    if (config.appId) builder.setAppId(config.appId);
    try { builder.build().setVisible(true); } catch (error) { reject(error); }
  });
  const files = [];
  for (const doc of docs.slice(0, 20)) {
    const exp = EXPORT[doc.mimeType];
    const url = exp
      ? `https://www.googleapis.com/drive/v3/files/${doc.id}/export?mimeType=${encodeURIComponent(exp[0])}`
      : `https://www.googleapis.com/drive/v3/files/${doc.id}?alt=media`;
    if (doc.mimeType === 'application/vnd.google-apps.folder') continue;
    const response = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
    if (!response.ok) throw new Error(`Não consegui baixar “${doc.name}” do Drive (${response.status}).`);
    const blob = await response.blob();
    const name = exp && !doc.name.toLowerCase().endsWith(`.${exp[1]}`) ? `${doc.name}.${exp[1]}` : doc.name;
    files.push(new File([blob], name, { type: exp ? exp[0] : doc.mimeType || blob.type }));
  }
  return files;
}
