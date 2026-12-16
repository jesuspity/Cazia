// Configurações → Geral → Google Drive (administrador): credenciais do projeto no Google Cloud.
import React, { useEffect, useState } from 'react';
import { Cloud, ExternalLink, Save } from 'lucide-react';
import { api } from './api.js';

export default function GoogleDriveConfig({ notify }) {
  const [cfg, setCfg] = useState({ clientId: '', apiKey: '', appId: '' });
  const [enabled, setEnabled] = useState(false);
  useEffect(() => { api('/drive/config').then(c => { setCfg({ clientId: c.clientId, apiKey: c.apiKey, appId: c.appId }); setEnabled(c.enabled); }).catch(() => {}); }, []);
  async function save() {
    try { const r = await api('/drive/config', { method: 'PUT', json: cfg }); setEnabled(r.enabled); notify(r.enabled ? 'Google Drive ligado: cada usuário entra com a própria conta.' : 'Google Drive desligado.'); } catch (e) { notify(e.message); }
  }
  const set = k => e => setCfg(c => ({ ...c, [k]: e.target.value }));
  return (
    <div className="gdrive-config">
      <strong><Cloud size={14} /> Google Drive {enabled ? '· ligado' : '· desligado'}</strong>
      <small className="muted">Com isto, cada usuário usa o botão “Drive” → “Escolher do Google Drive” e entra com a própria conta do Google. A Cazia só vê os arquivos escolhidos (permissão drive.file) e o acesso fica só no navegador. Colar link de arquivo compartilhado funciona mesmo sem configurar.</small>
      <ol>
        <li>Em <a href="https://console.cloud.google.com/" target="_blank" rel="noreferrer">console.cloud.google.com <ExternalLink size={10} /></a>, crie um projeto e ative a <b>Google Drive API</b> e a <b>Google Picker API</b>.</li>
        <li>Tela de consentimento OAuth: tipo Externo; adicione os e-mails dos usuários como testadores.</li>
        <li>Credenciais → ID do cliente OAuth (Aplicativo da Web). Em “Origens JavaScript autorizadas” ponha <code>http://localhost:3210</code> e o endereço fixo de acesso remoto (o endereço temporário muda a cada reinício e não serve).</li>
        <li>Credenciais → Chave de API (restrinja à Picker API). O número do projeto é o “ID do app”.</li>
      </ol>
      <input className="text-input" value={cfg.clientId} onChange={set('clientId')} placeholder="ID do cliente (….apps.googleusercontent.com)" />
      <input className="text-input" value={cfg.apiKey} onChange={set('apiKey')} placeholder="Chave de API" autoComplete="off" />
      <input className="text-input" value={cfg.appId} onChange={set('appId')} placeholder="ID do app / número do projeto (opcional)" />
      <div><button className="secondary-button" onClick={save}><Save size={13} /> Salvar Google Drive</button></div>
    </div>
  );
}
