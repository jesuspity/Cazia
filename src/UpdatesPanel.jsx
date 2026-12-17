// Configurações → Sobre → Atualizações (só administradores): verifica o GitHub, mostra as novidades
// e atualiza com um botão. Durante o reinício, espera o servidor voltar com a versão nova e recarrega.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, Circle, Download, LoaderCircle, MinusCircle, RefreshCw, XCircle } from 'lucide-react';
import { api } from './api.js';
import MarkdownMessage from './MarkdownMessage.jsx';

const STEP_ICON = { pending: Circle, running: LoaderCircle, done: CheckCircle2, error: XCircle, skipped: MinusCircle };
const REASON_TITLE = {
  dirty: 'Há alterações locais nos arquivos do programa',
  busy: 'Há respostas de IA em andamento',
  branch: 'Fora do branch main',
  uptodate: 'Nada novo para instalar',
  network: 'Sem conexão com o GitHub',
  running: 'Já há uma atualização em andamento',
  failed: 'A atualização falhou'
};

export default function UpdatesPanel({ currentVersion, notify, onChecked }) {
  const [info, setInfo] = useState(null);
  const [checking, setChecking] = useState(false);
  const [refusal, setRefusal] = useState(null);
  const [job, setJob] = useState(null);
  const [restartMsg, setRestartMsg] = useState('');
  const poll = useRef(null);

  const check = useCallback(async (force = false) => {
    setChecking(true);
    try {
      const data = await api(`/update/check${force ? '?force=1' : ''}`);
      setInfo(data);
      onChecked?.(data);
      if (data.job && data.job.phase !== 'idle') setJob(data.job);
    } catch (error) { notify(error.message); } finally { setChecking(false); }
  }, [notify, onChecked]);

  useEffect(() => { check(false); return () => clearInterval(poll.current); }, [check]);

  // Depois do reinício: consulta /status a cada 2 s, por até 3 min, até aparecer a versão nova.
  const waitRestart = useCallback(to => {
    const started = Date.now();
    setRestartMsg('Reiniciando… o programa fica fora do ar por alguns segundos.');
    clearInterval(poll.current);
    poll.current = setInterval(async () => {
      if (Date.now() - started > 180000) {
        clearInterval(poll.current);
        setRestartMsg('O programa não voltou em 3 minutos. Veja data/server.log ou reabra o programa.');
        return;
      }
      try {
        const status = await api('/status');
        if (status.version === to) {
          clearInterval(poll.current);
          setRestartMsg(`Atualizado para a versão ${to}. Recarregando…`);
          setTimeout(() => window.location.reload(), 1200);
        }
      } catch { /* ainda fora do ar */ }
    }, 2000);
  }, []);

  const followJob = useCallback(() => {
    clearInterval(poll.current);
    poll.current = setInterval(async () => {
      try {
        const st = await api('/update/status');
        setJob(st);
        if (st.phase === 'restarting') waitRestart(st.to);
        else if (['error', 'needs-restart', 'idle'].includes(st.phase)) {
          clearInterval(poll.current);
          if (st.phase === 'idle') check(true);
        }
      } catch {
        // O servidor caiu para reiniciar antes de responder: segue esperando a versão nova.
        if (job?.to) waitRestart(job.to);
      }
    }, 1500);
  }, [waitRestart, check, job?.to]);

  async function apply(wait = false) {
    if (!wait && !window.confirm('Atualizar agora? O programa fica fora do ar por alguns segundos. O link de acesso continua o mesmo.')) return;
    setRefusal(null);
    try {
      const r = await api('/update/apply', { method: 'POST', json: { wait } });
      setJob({ phase: r.waiting ? 'waiting' : 'running', steps: [] });
      followJob();
    } catch (error) {
      setRefusal({ code: error.data?.code || 'failed', message: error.message, files: error.data?.files || [] });
    }
  }

  async function restartNow(to) {
    if (!window.confirm('Reiniciar agora? O programa fica fora do ar por alguns segundos. O link de acesso continua o mesmo.')) return;
    try {
      await api('/update/restart', { method: 'POST' });
      setJob(j => ({ ...(j || {}), phase: 'restarting', to }));
      waitRestart(to);
    } catch (error) { notify(error.message); }
  }

  const busy = job && ['running', 'waiting', 'restarting'].includes(job.phase);
  const pendingTo = info?.needsRestart ? info.current : job?.phase === 'needs-restart' ? job.to : '';
  const available = info?.available;
  return (
    <section className="updates-card">
      <div className="updates-head">
        <div>
          <h4>Atualizações</h4>
          <p>
            Rodando: <strong>{info?.running || currentVersion}</strong>
            {info?.needsRestart && <> · instalada: <strong>{info.current}</strong></>}
            {info?.latest && info.latest !== '?' && <> · no GitHub: <strong>{info.latest}</strong></>}
            {info?.at ? <small> · verificado {new Date(info.at).toLocaleString('pt-BR', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' })}</small> : null}
          </p>
        </div>
        <div className="updates-actions">
          <button className="secondary-button" onClick={() => check(true)} disabled={checking || busy}><RefreshCw size={13} className={checking ? 'spin' : ''} /> Verificar agora</button>
          <button className="primary-button" onClick={() => apply(false)} disabled={!available || busy || checking}><Download size={13} /> Atualizar</button>
        </div>
      </div>

      {pendingTo && !busy && (
        <div className="updates-note warn">
          <AlertCircle size={14} />
          <span>A versão {pendingTo} já foi instalada, mas o programa ainda está rodando a {info?.running || currentVersion}. {info?.supervised ? 'Reinicie para concluir.' : info?.restartHint}</span>
          {info?.supervised && <button className="primary-button small" onClick={() => restartNow(pendingTo)}><RefreshCw size={13} /> Reiniciar agora</button>}
        </div>
      )}
      {info?.error && <div className="updates-note err"><AlertCircle size={14} /> <span>{info.error}</span></div>}
      {info && !info.error && !available && !busy && !pendingTo && !job?.phase?.match(/error|needs-restart/) && <div className="updates-note ok"><CheckCircle2 size={14} /> <span>Você está na versão mais recente.</span></div>}
      {info && !info.supervised && <div className="updates-note"><AlertCircle size={14} /> <span>O programa não está rodando como serviço, então não reinicia sozinho depois de atualizar. {info.restartHint}</span></div>}
      {info?.notice?.kind === 'updated' && <div className="updates-note ok"><CheckCircle2 size={14} /> <span>Atualizado de {info.notice.from} para {info.notice.to}.</span></div>}
      {info?.notice?.kind === 'rolledback' && <div className="updates-note err"><AlertCircle size={14} /> <span>{info.notice.message}</span></div>}

      {refusal && (
        <div className="updates-note err">
          <AlertCircle size={14} />
          <div>
            <strong>{REASON_TITLE[refusal.code] || 'Não foi possível atualizar'}</strong>
            <p>{refusal.message}</p>
            {refusal.files.length > 0 && <ul className="updates-files">{refusal.files.slice(0, 20).map(f => <li key={f}><code>{f}</code></li>)}</ul>}
            {refusal.code === 'busy' && <button className="secondary-button" onClick={() => apply(true)}>Esperar terminar e atualizar</button>}
          </div>
        </div>
      )}

      {job && job.phase !== 'idle' && (
        <div className="updates-steps">
          {job.phase === 'waiting' && <div className="updates-step running"><LoaderCircle size={14} className="spin" /> {job.message || 'Esperando as respostas em andamento terminarem…'}</div>}
          {(job.steps || []).map(s => {
            const Icon = STEP_ICON[s.status] || Circle;
            return <div key={s.id} className={`updates-step ${s.status}`}><Icon size={14} className={s.status === 'running' ? 'spin' : ''} /> {s.label}{s.status === 'skipped' ? ' (não precisou)' : ''}</div>;
          })}
          {job.phase === 'error' && <div className="updates-note err"><XCircle size={14} /><pre>{job.error}</pre></div>}
          {restartMsg && <div className="updates-note ok"><LoaderCircle size={14} className={restartMsg.startsWith('Reiniciando') ? 'spin' : ''} /> <span>{restartMsg}</span></div>}
        </div>
      )}

      {available && info.changelog && (
        <details className="updates-changelog" open>
          <summary>Novidades ({info.behind} commit{info.behind === 1 ? '' : 's'} novo{info.behind === 1 ? '' : 's'})</summary>
          <MarkdownMessage content={info.changelog} />
        </details>
      )}
    </section>
  );
}
