// Configurações → Conectores: catálogo de serviços (Notion, GitHub, Todoist…) e os que já estão ligados.
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { CheckCircle2, Copy, ExternalLink, Globe, KeyRound, LoaderCircle, LogIn, LogOut, Pencil, Plus, Search, Terminal, Trash2, XCircle } from 'lucide-react';
import { api } from './api.js';

const EMPTY = { name: '', type: 'http', service: '', auth: '', command: '', args: '', url: '', token: '', env: {}, values: {}, valueSet: {}, clientId: '', clientSecret: '', enabled: true };
const RUNNER = { npx: 'npx (Node.js)', uvx: 'uvx (uv, para Python)', docker: 'Docker' };
const plain = text => String(text || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const KEEP_HINT = 'já preenchido (deixe em branco para manter)';

const accessLabel = s => (s.access === 'oauth' ? 'Entrada pelo navegador' : s.access === 'key' ? 'Precisa de chave' : 'Sem cadastro');
const Badge = ({ name }) => <span className="slash-badge" aria-hidden="true">{name.replace(/[^\p{L}\p{N}]/gu, '').slice(0, 1).toUpperCase() || '?'}</span>;

function Editor({ draft, service, callback, onCancel, onSaved, notify }) {
  const [form, setForm] = useState(draft);
  const [busy, setBusy] = useState(false);
  const set = patch => setForm(f => ({ ...f, ...patch }));
  const login = service ? service.access === 'oauth' : form.type === 'http' && form.auth === 'oauth';
  async function save() {
    setBusy(true);
    // A aba precisa abrir junto com o clique; depois de esperar o servidor, o navegador bloquearia.
    const page = login && !form.connectedAt ? window.open('', '_blank') : null;
    try {
      const json = { name: form.name, enabled: form.enabled };
      if (service) Object.assign(json, { service: service.id, values: Object.fromEntries(service.fields.map(f => [f.name, f.secret && !form.values[f.name] && form.valueSet?.[f.name] ? '__keep__' : form.values[f.name] || ''])) });
      else if (form.type === 'stdio') Object.assign(json, { type: 'stdio', command: form.command, args: form.args,
        // Campo de segredo deixado em branco ao editar = manter o valor salvo.
        env: Object.fromEntries(Object.entries(form.env || {}).map(([k, v]) => [k, form.id && !v && form.envSet?.[k] ? '__keep__' : v])) });
      else Object.assign(json, { type: 'http', url: form.url, auth: form.auth, ...(form.token ? { token: form.token } : {}) });
      if (login) Object.assign(json, { clientId: form.clientId, ...(form.clientSecret || !form.clientId ? { clientSecret: form.clientSecret } : {}) });
      const { connector } = form.id ? await api(`/connectors/${form.id}`, { method: 'PUT', json }) : await api('/connectors', { method: 'POST', json });
      onSaved(connector, page);
    } catch (error) { page?.close(); notify(error.message); } finally { setBusy(false); }
  }
  return (
    <form className="lib-editor" onSubmit={e => { e.preventDefault(); save(); }}>
      {!service && <div className="service-intro"><strong>{form.id ? `Editar ${draft.name}` : form.type === 'stdio' ? 'Ligar por um comando' : 'Ligar pelo endereço'}</strong><p>{form.type === 'stdio' ? 'O programa roda no computador da Cazia. Só use comandos em que você confia.' : 'Para qualquer serviço que tenha um servidor MCP.'}</p></div>}
      {service && (
        <div className="service-intro"><strong>{service.name}</strong><p>{service.description}{service.note ? ` ${service.note}` : ''}</p>
          {service.runner && <p>Roda no computador da Cazia com {RUNNER[service.runner]}, que precisa estar instalado. Na primeira vez pode demorar, porque baixa o programa do serviço.</p>}
          <a href={service.docs} target="_blank" rel="noreferrer">Guia do serviço <ExternalLink size={12} /></a></div>
      )}
      <label className="field"><span>Nome (é o que você escreve depois do @)</span><input className="text-input" value={form.name} maxLength={60} onChange={e => set({ name: e.target.value })} required /></label>
      {service?.fields.map(f => (
        <label className="field" key={f.name}><span>{f.label}{f.optional ? ' (opcional)' : ''}</span>
          <input className="text-input" type={f.secret ? 'password' : 'text'} autoComplete="off" spellCheck={false} value={form.values[f.name] || ''} required={!f.optional && !(f.secret && form.valueSet?.[f.name])}
            onChange={e => set({ values: { ...form.values, [f.name]: e.target.value } })} placeholder={f.secret && form.valueSet?.[f.name] ? KEEP_HINT : f.placeholder || (f.secret ? 'Cole aqui' : '')} /></label>
      ))}
      {!service && form.type === 'stdio' && (
        <>
          <label className="field"><span>Comando</span><input className="text-input mono" value={form.command} onChange={e => set({ command: e.target.value })} placeholder="npx" required /></label>
          <label className="field"><span>Argumentos (um por linha)</span><textarea className="text-area mono" rows={3} value={form.args} onChange={e => set({ args: e.target.value })} /></label>
          <div className="field"><span>Variáveis de ambiente (segredos)</span>
            {Object.keys(form.env).map(name => (
              <div className="env-row" key={name}>
                <code>{name}</code>
                <input className="text-input" type="password" autoComplete="off" value={form.env[name]} onChange={e => set({ env: { ...form.env, [name]: e.target.value } })} placeholder={form.id && form.envSet?.[name] ? KEEP_HINT : 'valor'} aria-label={name} />
              </div>
            ))}
            <button type="button" className="secondary-button" onClick={() => { const n = window.prompt('Nome da variável (MAIÚSCULAS e _):'); if (n) set({ env: { ...form.env, [n.trim()]: '' } }); }}><Plus size={13} /> Variável</button>
          </div>
        </>
      )}
      {!service && form.type === 'http' && (
        <>
          <label className="field"><span>Endereço MCP (https)</span><input className="text-input mono" value={form.url} onChange={e => set({ url: e.target.value })} placeholder="https://servidor.exemplo.com/mcp" required /></label>
          <label className="field"><span>Como entrar</span><select className="text-input" value={form.auth} onChange={e => set({ auth: e.target.value })}><option value="">Com um token, ou sem cadastro</option><option value="oauth">Pelo navegador</option></select></label>
          {!form.auth && <label className="field"><span>Token de acesso (opcional)</span><input className="text-input" type="password" autoComplete="off" value={form.token} onChange={e => set({ token: e.target.value })} placeholder={form.hasToken ? KEEP_HINT : ''} /></label>}
        </>
      )}
      {login && (
        <details className="service-advanced" open={Boolean(service?.ownClient || form.clientId || form.needsClient)}>
          <summary>Usar um aplicativo meu {service?.ownClient ? '(este serviço exige)' : '(só se o serviço pedir)'}</summary>
          <p>Crie o aplicativo no site do serviço com este endereço de retorno:</p>
          <div className="copy-line"><code>{callback}</code><button type="button" className="icon-button small" onClick={() => navigator.clipboard.writeText(callback).then(() => notify('Endereço copiado.'))} aria-label="Copiar o endereço de retorno"><Copy size={14} /></button></div>
          <label className="field"><span>Client ID</span><input className="text-input" autoComplete="off" spellCheck={false} value={form.clientId} onChange={e => set({ clientId: e.target.value })} required={Boolean(service?.ownClient)} /></label>
          <label className="field"><span>Client Secret</span><input className="text-input" type="password" autoComplete="off" value={form.clientSecret} onChange={e => set({ clientSecret: e.target.value })} placeholder={form.hasClientSecret ? KEEP_HINT : 'se houver'} /></label>
        </details>
      )}
      <div className="lib-editor-bar"><button type="button" className="secondary-button" onClick={onCancel}>Cancelar</button><button className="primary-button" disabled={busy}>{busy && <LoaderCircle size={13} className="spin" />}{login && !form.connectedAt ? 'Salvar e entrar' : 'Salvar'}</button></div>
    </form>
  );
}

export default function ConnectorsPanel({ notify, onChanged }) {
  const [connectors, setConnectors] = useState(null);
  const [catalog, setCatalog] = useState({ services: [], categories: [], callback: '' });
  const [editing, setEditing] = useState(null);
  const [tests, setTests] = useState({});
  const [login, setLogin] = useState(null); // { id, name, url }
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('');
  const alive = useRef(true);
  const load = async () => { const data = await api('/connectors'); if (alive.current) setConnectors(data.connectors); return data.connectors; };
  useEffect(() => {
    alive.current = true;
    Promise.all([load(), api('/connectors/catalog').then(data => setCatalog({ ...data, services: [...data.services].sort((a, b) => a.name.localeCompare(b.name, 'pt-BR')) }))]).catch(e => notify(e.message));
    return () => { alive.current = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const changed = async () => { try { await load(); } catch (e) { notify(e.message); } onChanged?.(); };
  const serviceOf = c => (c.service ? catalog.services.find(s => s.id === c.service) : null);
  const setTest = (id, value) => setTests(t => ({ ...t, [id]: value }));

  async function test(id) {
    setTest(id, { busy: true });
    try { const r = await api(`/connectors/${id}/test`, { method: 'POST' }); setTest(id, { ok: true, tools: r.tools }); }
    catch (e) { setTest(id, { ok: false, error: e.message }); await load().catch(() => {}); }
  }
  // Abre o serviço em outra aba e espera a pessoa voltar com a entrada feita.
  async function enter(c, opened) {
    const page = opened || window.open('', '_blank');
    setTest(c.id, { busy: true });
    try {
      const { url } = await api(`/connectors/${c.id}/login`, { method: 'POST' });
      if (page) { page.opener = null; page.location.replace(url); }
      setLogin({ id: c.id, name: c.name, url, blocked: !page, before: c.connectedAt || 0, until: Date.now() + 10 * 60000 });
      setTest(c.id, null);
    } catch (error) {
      page?.close();
      setTest(c.id, { ok: false, error: error.message });
      if (error.data?.needsClient) edit(c, { needsClient: true });
    }
  }
  useEffect(() => {
    if (!login) return undefined;
    const timer = setInterval(async () => {
      if (Date.now() > login.until) { setLogin(null); return; }
      try {
        const found = (await load()).find(c => c.id === login.id);
        if (!found) { setLogin(null); return; }
        if (found.connectedAt > login.before) { setLogin(null); notify(`${found.name} está ligado. Escreva @${found.name} na mensagem para usar.`); onChanged?.(); test(found.id); }
      } catch { /* tenta de novo */ }
    }, 2500);
    return () => clearInterval(timer);
  }, [login]); // eslint-disable-line react-hooks/exhaustive-deps

  function edit(c, extra = {}) {
    setEditing({ ...EMPTY, ...c, args: (c.args || []).join('\n'), env: Object.fromEntries((c.envNames || []).map(n => [n, ''])), values: { ...c.values }, token: '', clientSecret: '', ...extra });
  }
  async function add(service) {
    if (service.fields.length || service.ownClient) { setEditing({ ...EMPTY, service: service.id, type: service.type, name: service.name }); return; }
    const page = service.access === 'oauth' ? window.open('', '_blank') : null;
    try {
      const { connector } = await api('/connectors', { method: 'POST', json: { service: service.id, enabled: true } });
      await changed();
      if (service.access === 'oauth') await enter(connector, page); else await test(connector.id);
    } catch (error) { page?.close(); notify(error.message); }
  }
  async function saved(connector, page) {
    setEditing(null);
    await changed();
    if (connector.missing === 'login') { enter(connector, page); return; }
    page?.close();
    if (!connector.missing) test(connector.id);
  }
  async function toggle(c) {
    setConnectors(list => list.map(x => (x.id === c.id ? { ...x, enabled: !c.enabled } : x)));
    try { await api(`/connectors/${c.id}`, { method: 'PUT', json: { enabled: !c.enabled } }); } catch (e) { notify(e.message); }
    await changed();
  }
  async function remove(c) {
    if (!window.confirm(`Excluir o conector “${c.name}”? A chave ou a entrada guardada também é apagada.`)) return;
    try { await api(`/connectors/${c.id}`, { method: 'DELETE' }); await changed(); } catch (e) { notify(e.message); }
  }
  async function leave(c) {
    if (!window.confirm(`Sair de “${c.name}”? Para usar de novo, será preciso entrar outra vez.`)) return;
    try { await api(`/connectors/${c.id}/logout`, { method: 'POST' }); await changed(); } catch (e) { notify(e.message); }
  }

  const shown = useMemo(() => {
    const words = plain(query).split(/\s+/).filter(Boolean);
    return catalog.services.filter(s => (!category || s.category === category) && words.every(w => plain(`${s.name} ${s.description}`).includes(w)));
  }, [catalog, query, category]);
  if (!connectors) return <div className="settings-loading"><LoaderCircle size={18} className="spin" /> Carregando…</div>;
  if (editing) return <Editor draft={editing} service={serviceOf(editing)} callback={catalog.callback} notify={notify} onCancel={() => setEditing(null)} onSaved={saved} />;
  const statusOf = c => (c.missing === 'login' ? 'Falta entrar no serviço' : c.missing === 'fields' ? 'Falta preencher a chave' : c.missing ? 'Este serviço saiu do catálogo' : !c.enabled ? 'Desligado' : serviceOf(c)?.description || (c.type === 'http' ? c.url : `${c.command} ${c.args.join(' ')}`));

  return (
    <div className="connectors-panel">
      <div className="agent-settings-head"><strong>Seus serviços</strong>
        <small>Escreva <b>@Nome</b> na mensagem para usar um serviço, ou ligue <b>Conectores</b> no botão Ferramentas para deixar todos à disposição. Funciona com o ChatGPT e com os modelos que aceitam ferramentas. Antes de criar, alterar ou apagar algo, a Cazia pede sua permissão; com a sua conta do ChatGPT, ele pergunta na conversa. Só administradores veem os conectores.</small></div>
      {connectors.map(c => {
        const t = tests[c.id];
        const waiting = login?.id === c.id;
        return (
          <div className="lib-item connector-item" key={c.id}>
            <Badge name={c.name} />
            <div className="lib-text"><strong>{c.name}</strong>
              <small>{statusOf(c)}</small>
              {waiting && <small className="login-wait">{login.blocked ? 'O navegador bloqueou a nova aba.' : 'Termine a entrada na outra aba.'} <a href={login.url} target="_blank" rel="noreferrer">{login.blocked ? 'Abrir a entrada' : 'Abrir de novo'}</a> <button className="link-button" onClick={() => setLogin(null)}>Cancelar</button></small>}
              {t && !t.busy && (t.ok ? <small className="ok-text"><CheckCircle2 size={12} /> Conectou, {t.tools.length} ferramenta(s)</small> : <small className="err-text"><XCircle size={12} /> {t.error}</small>)}
            </div>
            <div className="connector-actions">
              {c.missing === 'login' ? <button className="primary-button small" onClick={() => enter(c)} disabled={t?.busy || waiting}>{t?.busy || waiting ? <LoaderCircle size={13} className="spin" /> : <LogIn size={13} />} Entrar</button>
                : c.missing === 'fields' ? <button className="primary-button small" onClick={() => edit(c)}><KeyRound size={13} /> Preencher</button>
                  : <button className="secondary-button small" onClick={() => test(c.id)} disabled={t?.busy}>{t?.busy && <LoaderCircle size={13} className="spin" />} Testar</button>}
              {c.connectedAt > 0 && <button className="icon-button small" onClick={() => leave(c)} aria-label={`Sair de ${c.name}`} title="Sair do serviço"><LogOut size={14} /></button>}
              <button className="icon-button small" onClick={() => edit(c)} aria-label={`Editar ${c.name}`} title="Editar"><Pencil size={14} /></button>
              <button className="icon-button small" onClick={() => remove(c)} aria-label={`Excluir ${c.name}`} title="Excluir"><Trash2 size={14} /></button>
              <label className="switch" title={c.enabled ? 'Desligar' : 'Ligar'}><input type="checkbox" checked={c.enabled} onChange={() => toggle(c)} aria-label={`${c.name} disponível no chat`} /><span /></label>
            </div>
          </div>
        );
      })}
      {!connectors.length && <div className="lib-empty">Nenhum serviço ligado ainda. Escolha um na lista abaixo.</div>}

      <div className="agent-settings-head catalog-head"><strong>Adicionar um serviço</strong><small>{catalog.services.length} serviços prontos. Os de “entrada pelo navegador” abrem o site do serviço para você autorizar; a Cazia nunca vê a sua senha.</small></div>
      <div className="catalog-filter">
        <label className="search-field"><Search size={14} aria-hidden="true" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder="Procurar um serviço" aria-label="Procurar um serviço" /></label>
        <select className="text-input" value={category} onChange={e => setCategory(e.target.value)} aria-label="Categoria"><option value="">Todas as categorias</option>{catalog.categories.map(c => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
      </div>
      <ul className="service-grid">
        {shown.map(s => {
          const has = connectors.some(c => c.service === s.id);
          return (
            <li key={s.id}><button onClick={() => add(s)} title={s.note || undefined}>
              <Badge name={s.name} />
              <span className="service-text"><strong>{s.name}</strong><small>{s.description}</small><span className="service-access">{s.runner ? <Terminal size={12} /> : s.access === 'key' ? <KeyRound size={12} /> : <Globe size={12} />}{accessLabel(s)}{s.runner ? `, usa ${s.runner}` : ''}</span></span>
              <span className="service-add">{has ? 'Adicionar outro' : 'Adicionar'}</span>
            </button></li>
          );
        })}
      </ul>
      {!shown.length && <div className="lib-empty">Nenhum serviço com esse nome. Se ele tiver um servidor MCP, ligue pelo endereço.</div>}
      <div className="lib-actions">
        <button className="secondary-button" onClick={() => setEditing({ ...EMPTY })}><Globe size={14} /> Ligar pelo endereço</button>
        <button className="secondary-button" onClick={() => setEditing({ ...EMPTY, type: 'stdio' })}><Terminal size={14} /> Ligar por um comando</button>
      </div>
    </div>
  );
}
