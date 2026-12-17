// Configurações → Minha conta: foto de perfil e troca de senha.
import React, { useRef, useState } from 'react';
import { ArrowLeftRight, Camera, Download, KeyRound, LoaderCircle, LogOut, Mail, Save, Trash2, UserPlus } from 'lucide-react';
import { Avatar } from './common.jsx';
import { api, setToken, rememberAccount, fileUrl } from './api.js';

const AVATAR_SIZE = 320;

/** Recorta o centro da imagem em quadrado e reduz para 320 px (JPEG), no próprio navegador. */
export async function squareImage(file) {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const image = new Image();
      image.onload = () => resolve(image);
      image.onerror = () => reject(new Error('Não consegui abrir esta imagem. Use JPG, PNG ou WebP.'));
      image.src = url;
    });
    const side = Math.min(img.naturalWidth, img.naturalHeight);
    const canvas = document.createElement('canvas');
    canvas.width = AVATAR_SIZE;
    canvas.height = AVATAR_SIZE;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE);
    ctx.drawImage(img, (img.naturalWidth - side) / 2, (img.naturalHeight - side) / 2, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE);
    return canvas.toDataURL('image/jpeg', 0.86);
  } finally {
    URL.revokeObjectURL(url);
  }
}

export function AccountPanel({ user, notify, onUser, accounts = [], onSwitchAccount, onAddAccount, onRemoveAccount, onSignOut }) {
  const [name, setName] = useState(user.name || '');
  const [email, setEmail] = useState(user.email || '');
  const [profileBusy, setProfileBusy] = useState(false);
  const [current, setCurrent] = useState('');
  const [next, setNext] = useState('');
  const [again, setAgain] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const fileRef = useRef(null);

  async function choosePhoto(event) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setPhotoBusy(true);
    try {
      const image = await squareImage(file);
      const data = await api('/me/avatar', { method: 'PUT', json: { image } });
      onUser?.(data.user);
      notify('Foto de perfil atualizada.');
    } catch (e) { notify(e.message); } finally { setPhotoBusy(false); }
  }
  async function removePhoto() {
    try { const data = await api('/me/avatar', { method: 'DELETE' }); onUser?.(data.user); notify('Foto removida.'); } catch (e) { notify(e.message); }
  }

  async function saveProfile(event) {
    event.preventDefault();
    setProfileBusy(true);
    try {
      const data = await api('/me/profile', { method: 'PUT', json: { name, email } });
      onUser?.(data.user);
      setName(data.user.name || ''); setEmail(data.user.email || '');
      notify('Dados salvos.');
    } catch (e) { notify(e.message); } finally { setProfileBusy(false); }
  }
  const profileDirty = name.trim() !== (user.name || '') || email.trim().toLowerCase() !== (user.email || '');
  const others = accounts.filter(a => a.username !== user.username);

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (next.length < 6) return setError('A nova senha precisa ter pelo menos 6 caracteres.');
    if (next !== again) return setError('A confirmação não é igual à nova senha.');
    setBusy(true);
    try {
      const data = await api('/auth/password', { method: 'POST', json: { current, next } });
      setToken(data.token);
      rememberAccount(user, data.token);
      setCurrent(''); setNext(''); setAgain('');
      notify('Senha alterada. As outras sessões foram encerradas.');
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  return (
    <div className="account-panel">
      <section className="settings-section">
        <h3>Perfil</h3>
        <div className="profile-row">
          <button className="profile-photo" onClick={() => fileRef.current?.click()} title="Trocar a foto" disabled={photoBusy}>
            <Avatar user={user} size={84} />
            <span className="profile-photo-badge">{photoBusy ? <LoaderCircle size={14} className="spin" /> : <Camera size={14} />}</span>
          </button>
          <div className="profile-info">
            <strong>{user.name}</strong>
            <small>{user.username}{user.admin ? ' · administrador' : ''}{user.agent ? ' · Agente liberado' : ''}</small>
            <div className="profile-actions">
              <button className="secondary-button" onClick={() => fileRef.current?.click()} disabled={photoBusy}><Camera size={13} /> {user.avatar ? 'Trocar foto' : 'Escolher foto'}</button>
              {user.avatar ? <button className="secondary-button" onClick={removePhoto}><Trash2 size={13} /> Remover</button> : null}
            </div>
            <small className="muted">A foto é recortada em quadrado e reduzida no seu aparelho antes de enviar. Fica só no computador da Cazia.</small>
          </div>
          <input ref={fileRef} type="file" accept="image/*" hidden onChange={choosePhoto} />
        </div>
      </section>

      <section className="settings-section">
        <h3><Mail size={15} /> Dados da conta</h3>
        <form className="account-form" onSubmit={saveProfile}>
          <div className="field-row">
            <label className="field"><span>Nome</span><input className="text-input" value={name} maxLength={60} onChange={e => setName(e.target.value)} /></label>
            <label className="field"><span>E-mail</span><input className="text-input" type="email" autoComplete="email" value={email} maxLength={120} placeholder="nome@exemplo.com" onChange={e => setEmail(e.target.value)} /></label>
          </div>
          <div className="account-facts">
            <span><small>Usuário</small><strong>{user.username}</strong></span>
            <span><small>Acesso</small><strong>{user.admin ? 'Administrador' : 'Usuário'}</strong></span>
            <span><small>Agente</small><strong>{user.agent ? 'Liberado' : 'Não'}</strong></span>
            <span><small>Trabalho</small><strong>{user.work ? 'Liberado' : 'Não'}</strong></span>
          </div>
          <div className="modal-actions"><button className="primary-button" disabled={profileBusy || !profileDirty || !name.trim()}>{profileBusy ? <LoaderCircle size={13} className="spin" /> : <Save size={13} />} Salvar dados</button></div>
        </form>
      </section>

      <section className="settings-section">
        <h3><ArrowLeftRight size={15} /> Contas neste aparelho</h3>
        <p className="muted">Entre com mais de um usuário e troque entre eles sem digitar a senha de novo. Também dá para trocar pelo menu da sua foto, no canto inferior esquerdo.</p>
        <div className="account-list">
          <div className="account-row"><Avatar user={user} size={30} /><span><strong>{user.name}</strong><small>{user.username}{user.email ? ` · ${user.email}` : ''}</small></span><em className="tag-on">em uso</em></div>
          {others.map(a => (
            <div className="account-row" key={a.username}>
              <Avatar user={a} size={30} />
              <span><strong>{a.name}</strong><small>{a.username}{a.admin ? ' · admin' : ''}</small></span>
              <button type="button" className="secondary-button" onClick={() => onSwitchAccount?.(a.username)}><ArrowLeftRight size={13} /> Entrar</button>
              <button type="button" className="icon-button small" onClick={() => onRemoveAccount?.(a.username)} title="Remover esta conta do aparelho (encerra a sessão dela)" aria-label={`Remover ${a.name}`}><Trash2 size={14} /></button>
            </div>
          ))}
        </div>
        <div className="modal-actions account-actions">
          <button type="button" className="secondary-button" onClick={onAddAccount}><UserPlus size={13} /> Adicionar outra conta</button>
          <button type="button" className="secondary-button danger" onClick={onSignOut}><LogOut size={13} /> {others.length ? 'Sair desta conta' : 'Sair'}</button>
        </div>
        {others.length > 0 && <small className="muted">Ao sair desta conta, você passa para {others[0].name}.</small>}
      </section>

      {user.agent && (
        <section className="settings-section">
          <h3><Download size={15} /> Extensão para o navegador</h3>
          <p className="muted">A Cazia ao lado de qualquer site: ela navega, preenche formulários, lê tabelas, baixa e envia arquivos e organiza abas, sempre com a sua autorização. Escolha o seu navegador:</p>
          <div className="modal-actions account-actions">
            {[['edge', 'Edge'], ['chrome', 'Chrome'], ['firefox', 'Firefox'], ['safari', 'Safari']].map(([id, label]) => (
              <a key={id} className="secondary-button" href={fileUrl(`/browser/extension.zip?browser=${id}`)} download={`cazia-${id}.zip`}><Download size={13} /> {label}</a>
            ))}
          </div>
          <ol className="muted small-list">
            <li><b>Edge / Chrome:</b> extraia o zip, abra <code>edge://extensions</code> (ou <code>chrome://extensions</code>), ligue o “Modo do desenvolvedor” e use “Carregar sem pacote”.</li>
            <li><b>Firefox:</b> abra <code>about:debugging#/runtime/this-firefox</code> e use “Carregar extensão temporária” no arquivo <code>manifest.json</code> (temporária; some ao fechar o Firefox).</li>
            <li><b>Safari:</b> precisa do Xcode no Mac; as instruções estão no arquivo <code>LEIA-ME.txt</code> do zip.</li>
            <li>Depois, clique no ícone da Cazia, informe o endereço desta Cazia e entre com o seu usuário.</li>
          </ol>
        </section>
      )}

      <section className="settings-section">
        <h3><KeyRound size={15} /> Trocar senha</h3>
        <form className="account-form" onSubmit={submit}>
          <label className="field"><span>Senha atual</span><input className="text-input" type="password" autoComplete="current-password" value={current} onChange={e => setCurrent(e.target.value)} /></label>
          <label className="field"><span>Nova senha</span><input className="text-input" type="password" autoComplete="new-password" value={next} onChange={e => setNext(e.target.value)} /></label>
          <label className="field"><span>Repita a nova senha</span><input className="text-input" type="password" autoComplete="new-password" value={again} onChange={e => setAgain(e.target.value)} /></label>
          {error && <div className="form-error">{error}</div>}
          <div className="modal-actions"><button className="primary-button" disabled={busy || !current || !next}>Trocar senha</button></div>
          <small className="muted">Trocar a senha encerra as outras sessões abertas (celular, outros navegadores).</small>
        </form>
      </section>
    </div>
  );
}
