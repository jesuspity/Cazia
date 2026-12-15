// Programador → "Aplicar na pasta": mostra o que muda em cada arquivo (diff) e grava os
// escolhidos na pasta de trabalho da conversa, com checkpoint antes (dá para desfazer).
import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronRight, FolderDown, Undo2 } from 'lucide-react';
import { Dialog } from './common.jsx';
import { api } from './api.js';
import { extractCodeBlocks } from './codefiles.js';
import { diffLines, compactDiff } from './diff.js';

/** Arquivos com nome nos blocos de código da resposta. */
export function namedFiles(text) {
  const files = new Map();
  for (const block of extractCodeBlocks(text)) if (!block.guessed && block.code.trim()) files.set(block.baseName, block.code.endsWith('\n') ? block.code : `${block.code}\n`);
  return [...files].map(([path, content]) => ({ path, content }));
}

export default function ApplyDialog({ chatId, text, onClose, notify, onApplied }) {
  const files = useMemo(() => namedFiles(text), [text]);
  const [current, setCurrent] = useState(null);
  const [chosen, setChosen] = useState({});
  const [open, setOpen] = useState({});
  const [done, setDone] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/chats/${chatId}/workspace/apply`, { method: 'POST', json: { dryRun: true, files } })
      .then(r => {
        setCurrent(Object.fromEntries(r.files.map(f => [f.path, f])));
        setChosen(Object.fromEntries(files.map(f => [f.path, true])));
      })
      .catch(e => { notify(e.message); onClose(); });
  }, []);

  const rows = files.map(f => {
    const now = current?.[f.path.replace(/^\.\//, '')] || current?.[f.path];
    let status = 'new';
    let diff = null;
    let added = 0;
    let removed = 0;
    if (now?.exists) {
      if (now.binary || now.directory) status = 'replace';
      else if (now.text === f.content) status = 'same';
      else {
        status = 'changed';
        const full = diffLines(now.text, f.content);
        if (full) { added = full.filter(l => l.type === 'add').length; removed = full.filter(l => l.type === 'del').length; diff = compactDiff(full); }
      }
    }
    return { ...f, status, diff, added, removed, lines: f.content.split('\n').length - 1 };
  });
  const selected = rows.filter(r => chosen[r.path] && r.status !== 'same');

  async function apply() {
    setBusy(true);
    try {
      const result = await api(`/chats/${chatId}/workspace/apply`, { method: 'POST', json: { files: selected.map(({ path, content }) => ({ path, content })) } });
      setDone(result);
      onApplied?.();
      notify(`${result.written.length} arquivo(s) gravados na pasta.`);
    } catch (e) { notify(e.message); } finally { setBusy(false); }
  }
  async function undo() {
    try {
      await api(`/chats/${chatId}/checkpoints/${done.checkpoint}/restore`, { method: 'POST' });
      onApplied?.();
      notify('Pasta restaurada ao estado anterior.');
      onClose();
    } catch (e) { notify(e.message); }
  }

  return (
    <Dialog title="Aplicar na pasta" icon={FolderDown} onClose={onClose} wide subtitle="Grava os arquivos desta resposta na pasta de trabalho da conversa"
      footer={done
        ? <>{done.checkpoint ? <button className="secondary-button" onClick={undo}><Undo2 size={14} /> Desfazer</button> : <span className="muted">Pasta grande demais para checkpoint.</span>}<button className="primary-button" onClick={onClose}>Fechar</button></>
        : <><span className="muted">Antes de gravar, a pasta é guardada (dá para desfazer).</span><button className="primary-button" onClick={apply} disabled={busy || !current || !selected.length}>{busy ? 'Gravando…' : `Aplicar ${selected.length} arquivo(s)`}</button></>}>
      {!current ? <div className="settings-loading">Comparando com a pasta…</div> : done ? (
        <div className="apply-done">Gravado: {done.written.map(p => <code key={p}>{p}</code>)}<p className="muted">Veja no painel Arquivos. No modo Agente, peça para rodar e testar.</p></div>
      ) : (
        <div className="apply-list">
          {rows.map(r => (
            <div className={`apply-file ${r.status}`} key={r.path}>
              <div className="apply-row">
                <input type="checkbox" checked={Boolean(chosen[r.path]) && r.status !== 'same'} disabled={r.status === 'same'} onChange={e => setChosen(c => ({ ...c, [r.path]: e.target.checked }))} aria-label={`Aplicar ${r.path}`} />
                <button className="apply-name" onClick={() => setOpen(o => ({ ...o, [r.path]: !o[r.path] }))} disabled={!r.diff}>
                  {r.diff ? (open[r.path] ? <ChevronDown size={13} /> : <ChevronRight size={13} />) : <span style={{ width: 13 }} />}
                  <code>{r.path}</code>
                </button>
                <span className={`apply-badge ${r.status}`}>
                  {r.status === 'new' ? `novo · ${r.lines} linhas` : r.status === 'same' ? 'igual ao da pasta' : r.status === 'replace' ? 'substitui arquivo' : r.diff ? <><b className="add">+{r.added}</b> <b className="del">−{r.removed}</b></> : 'alterado'}
                </span>
              </div>
              {open[r.path] && r.diff && (
                <pre className="apply-diff">{r.diff.map((l, i) => l.type === 'gap' ? <div key={i} className="gap">⋯</div> : <div key={i} className={l.type}>{l.type === 'add' ? '+ ' : l.type === 'del' ? '- ' : '  '}{l.text}</div>)}</pre>
              )}
            </div>
          ))}
        </div>
      )}
    </Dialog>
  );
}
