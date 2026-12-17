import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Eye, EyeOff, LoaderCircle, LogIn, Lock, Mail, MessageSquare, User, UserPlus } from 'lucide-react';
import { api, setToken, IS_HOSTED, getServer } from './api.js';

const inviteFromUrl = () => { try { return new URLSearchParams(window.location.search).get('convite') || ''; } catch { return ''; } };
function clearInviteFromUrl() {
  try {
    const url = new URL(window.location.href);
    url.searchParams.delete('convite');
    window.history.replaceState(null, '', `${url.pathname}${url.search}${url.hash}`);
  } catch { /* sem history */ }
}
const USERNAME_RE = /^[a-z0-9._-]{3,32}$/;

/** Usuário, nome e senha (com confirmação), comum ao convite e ao pedido de acesso. */
function AccountFields({ form, setForm, show, setShow }) {
  const set = patch => setForm(f => ({ ...f, ...patch }));
  return (
    <>
      <label className="login-field">
        <User size={16} />
        <input autoFocus autoComplete="username" placeholder="Usuário (ex.: maria.silva)" value={form.username} maxLength={32}
          onChange={e => set({ username: e.target.value.toLowerCase().replace(/\s+/g, '') })} />
      </label>
      <label className="login-field">
        <User size={16} />
        <input autoComplete="name" placeholder="Seu nome" value={form.name} maxLength={60} onChange={e => set({ name: e.target.value })} />
      </label>
      <label className="login-field">
        <Mail size={16} />
        <input type="email" inputMode="email" autoComplete="email" autoCapitalize="none" placeholder="Seu e-mail" value={form.email} maxLength={120} onChange={e => set({ email: e.target.value.trim() })} />
      </label>
      <label className="login-field">
        <Lock size={16} />
        <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Senha (mín. 8 caracteres)" value={form.password} onChange={e => set({ password: e.target.value })} />
        <button type="button" className="icon-button small" onClick={() => setShow(s => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
      </label>
      <label className="login-field">
        <Lock size={16} />
        <input type={show ? 'text' : 'password'} autoComplete="new-password" placeholder="Confirme a senha" value={form.confirm} onChange={e => set({ confirm: e.target.value })} />
      </label>
    </>
  );
}
function accountProblem(form) {
  if (!USERNAME_RE.test(form.username)) return 'Usuário: 3 a 32 caracteres, só letras minúsculas, números, ponto, hífen ou sublinhado.';
  if (!/^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/.test(form.email)) return 'Informe um e-mail válido (ex.: nome@gmail.com).';
  if (form.password.length < 8) return 'A senha precisa ter pelo menos 8 caracteres.';
  if (form.password !== form.confirm) return 'As senhas não conferem.';
  return '';
}

export default function LoginScreen({ onLogin, message, adding = false, onCancel }) {
  const [username, setUsername] = useState(() => { if (adding) return ''; try { return localStorage.getItem('casa-gpt-last-user') || ''; } catch { return ''; } });
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  // Telas: login, convite (criar conta), pedido (pedir acesso), enviado (pedido enviado).
  const [invite] = useState(inviteFromUrl);
  const [view, setView] = useState(invite ? 'convite' : 'login');
  const [inviteInfo, setInviteInfo] = useState(null);
  const [requestsOn, setRequestsOn] = useState(false);
  const [form, setForm] = useState({ username: '', name: '', email: '', password: '', confirm: '', reason: '', website: '' });
  const openedAt = useRef(0);

  useEffect(() => { api('/signup/config').then(c => setRequestsOn(Boolean(c.accessRequests))).catch(() => {}); }, []);
  useEffect(() => {
    if (!invite) return;
    api(`/invites/check?token=${encodeURIComponent(invite)}`)
      .then(info => setInviteInfo({ ok: true, ...info }))
      .catch(err => setInviteInfo({ ok: false, error: err.message }));
  }, [invite]);

  async function submit(event) {
    event.preventDefault();
    if (!username.trim() || !password) return;
    setBusy(true);
    setError('');
    try {
      const data = await api('/auth/login', { method: 'POST', json: { username: username.trim(), password } });
      setToken(data.token);
      try { localStorage.setItem('casa-gpt-last-user', username.trim()); } catch { /* ignore */ }
      onLogin(data.user);
    } catch (err) {
      setError(err.message);
      setPassword('');
    } finally {
      setBusy(false);
    }
  }

  async function acceptInvite(event) {
    event.preventDefault();
    const problem = accountProblem(form);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try {
      const data = await api('/invites/accept', { method: 'POST', json: { token: invite, username: form.username, name: form.name, email: form.email, password: form.password } });
      setToken(data.token);
      try { localStorage.setItem('casa-gpt-last-user', form.username); } catch { /* ignore */ }
      clearInviteFromUrl();
      onLogin(data.user);
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  async function sendRequest(event) {
    event.preventDefault();
    const problem = accountProblem(form);
    if (problem) { setError(problem); return; }
    setBusy(true); setError('');
    try {
      await api('/access-requests', { method: 'POST', json: { username: form.username, name: form.name, email: form.email, password: form.password, reason: form.reason, website: form.website, startedAt: openedAt.current } });
      setView('enviado');
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  const goLogin = () => { clearInviteFromUrl(); setError(''); setView('login'); };
  const goRequest = () => { openedAt.current = Date.now(); setError(''); setView('pedido'); };
  const header = (title, text) => (
    <>
      <div className="welcome-orb"><img src="./favicon.svg" alt="" width="58" height="58" /></div>
      <div className="eyebrow">CAZIA</div>
      <h1>{title}</h1>
      <p>{text}</p>
    </>
  );
  const errorBox = (error || message) && <div className="login-error"><AlertCircle size={15} /> {error || message}</div>;

  if (view === 'convite') {
    return (
      <div className="connect-screen">
        <form className="login-card" onSubmit={acceptInvite}>
          {header('Criar sua conta', inviteInfo?.ok ? `Você recebeu um convite${inviteInfo.note ? ` (${inviteInfo.note})` : ''}. Escolha seu usuário e senha.` : 'Conferindo o convite…')}
          {inviteInfo && !inviteInfo.ok ? (
            <>
              <div className="login-error"><AlertCircle size={15} /> {inviteInfo.error || 'Convite inválido ou expirado.'} Peça um novo link a quem convidou você.</div>
              <button type="button" className="secondary-button login-submit" onClick={goLogin}><LogIn size={15} /> Ir para o login</button>
            </>
          ) : (
            <>
              {errorBox}
              <AccountFields form={form} setForm={setForm} show={show} setShow={setShow} />
              <button className="primary-button login-submit" type="submit" disabled={busy || !inviteInfo?.ok}>
                {busy ? <LoaderCircle size={15} className="spin" /> : <UserPlus size={15} />} Criar conta e entrar
              </button>
              {inviteInfo?.ok && <small className="login-hint">Convite válido até {new Date(inviteInfo.expiresAt).toLocaleDateString('pt-BR')}. <button type="button" className="link-button" onClick={goLogin}>Já tenho conta</button></small>}
            </>
          )}
        </form>
      </div>
    );
  }

  if (view === 'pedido' || view === 'enviado') {
    return (
      <div className="connect-screen">
        <form className="login-card" onSubmit={sendRequest}>
          {view === 'enviado' ? (
            <>
              {header('Pedido enviado', 'Aguarde a liberação. Quando o administrador aprovar, entre com o usuário e a senha que você escolheu.')}
              <div className="login-ok"><CheckCircle2 size={15} /> Pedido enviado. Aguarde a liberação.</div>
              <button type="button" className="secondary-button login-submit" onClick={goLogin}><LogIn size={15} /> Voltar ao login</button>
            </>
          ) : (
            <>
              {header('Criar conta', 'Preencha seus dados. O administrador recebe o pedido e libera o acesso; depois é só entrar com o usuário e a senha que você escolheu.')}
              {errorBox}
              <AccountFields form={form} setForm={setForm} show={show} setShow={setShow} />
              <label className="login-field login-area">
                <MessageSquare size={16} />
                <textarea rows={2} maxLength={200} placeholder="Quem é você / por que quer acesso (opcional)" value={form.reason} onChange={e => setForm(f => ({ ...f, reason: e.target.value }))} />
              </label>
              {/* Campo escondido contra robôs: pessoas não veem nem preenchem. */}
              <input className="hp-field" tabIndex={-1} autoComplete="off" aria-hidden="true" name="website" value={form.website} onChange={e => setForm(f => ({ ...f, website: e.target.value }))} />
              <button className="primary-button login-submit" type="submit" disabled={busy}>
                {busy ? <LoaderCircle size={15} className="spin" /> : <UserPlus size={15} />} Enviar pedido
              </button>
              <small className="login-hint"><button type="button" className="link-button" onClick={goLogin}>Voltar ao login</button></small>
            </>
          )}
        </form>
      </div>
    );
  }

  return (
    <div className="connect-screen">
      <form className="login-card" onSubmit={submit}>
        {header(adding ? 'Adicionar outra conta' : 'Entrar', adding ? 'Entre com outro usuário; a conta atual continua salva para você trocar quando quiser.' : (IS_HOSTED ? `Programa local em ${getServer()}` : 'Use seu usuário e senha para acessar.'))}
        {errorBox}
        <label className="login-field">
          <User size={16} />
          <input autoFocus={!username} autoComplete="username" placeholder="Usuário" value={username} onChange={e => setUsername(e.target.value)} />
        </label>
        <label className="login-field">
          <Lock size={16} />
          <input autoFocus={Boolean(username)} type={show ? 'text' : 'password'} autoComplete="current-password" placeholder="Senha" value={password} onChange={e => setPassword(e.target.value)} />
          <button type="button" className="icon-button small" onClick={() => setShow(s => !s)} aria-label={show ? 'Ocultar senha' : 'Mostrar senha'}>{show ? <EyeOff size={15} /> : <Eye size={15} />}</button>
        </label>
        <button className="primary-button login-submit" type="submit" disabled={busy || !username.trim() || !password}>
          {busy ? <LoaderCircle size={15} className="spin" /> : <LogIn size={15} />} Entrar
        </button>
        {onCancel && <button type="button" className="secondary-button login-submit" onClick={onCancel}>Cancelar e voltar</button>}
        <div className="login-divider"><span>Ainda não tem conta?</span></div>
        {requestsOn
          ? <button type="button" className="secondary-button login-submit" onClick={goRequest}><UserPlus size={15} /> Criar conta</button>
          : <small className="login-hint">Peça um convite ao administrador: ele envia um link para você criar sua conta.</small>}
      </form>
    </div>
  );
}
