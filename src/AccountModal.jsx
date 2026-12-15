// Configurações → Minha conta: foto de perfil e troca de senha.
import React, { useRef, useState } from 'react';
import { Camera, KeyRound, LoaderCircle, Trash2 } from 'lucide-react';
import { Avatar } from './common.jsx';
import { api, setToken } from './api.js';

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

export function AccountPanel({ user, notify, onUser }) {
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

  async function submit(event) {
    event.preventDefault();
    setError('');
    if (next.length < 6) return setError('A nova senha precisa ter pelo menos 6 caracteres.');
    if (next !== again) return setError('A confirmação não é igual à nova senha.');
    setBusy(true);
    try {
      const data = await api('/auth/password', { method: 'POST', json: { current, next } });
      setToken(data.token);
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
