// Visualizador de arquivos: abre na própria Cazia, como um artefato, os arquivos gerados (Saída),
// da pasta de referência e os anexos. PDF, imagens, planilhas, documentos, HTML, Markdown, CSV e código.
import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, FileText, LoaderCircle, Maximize2, Minimize2, X } from 'lucide-react';
import { api, fileUrl, prettySize } from './api.js';
import MarkdownMessage from './MarkdownMessage.jsx';
import { SvgBlock } from './RichBlocks.jsx';
import { buildSrcDoc } from './ArtifactPanel.jsx';
import { SlideDeck } from './ArtifactViews.jsx';
import PptxDeck from './PptxDeck.jsx';
import WordView from './WordView.jsx';

export { openFile } from './openFile.js';

const fence = text => '`'.repeat(Math.max(3, ...(String(text).match(/`+/g) || []).map(m => m.length + 1)));

function parseCsv(text, sep) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let i = 0; i < text.length && rows.length < 1000; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') { cell += '"'; i += 1; } else if (ch === '"') quoted = false; else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) { row.push(cell); cell = ''; } else if (ch === '\n') { row.push(cell.replace(/\r$/, '')); rows.push(row); row = []; cell = ''; } else cell += ch;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows;
}

function Table({ rows }) {
  if (!rows.length) return <div className="fv-note">Planilha vazia.</div>;
  return (
    <div className="fv-table-wrap">
      <table className="fv-table">
        <thead><tr><th>#</th>{rows[0].map((c, i) => <th key={i}>{c}</th>)}</tr></thead>
        <tbody>{rows.slice(1).map((r, i) => <tr key={i}><td>{i + 2}</td>{rows[0].map((_, j) => <td key={j}>{r[j] ?? ''}</td>)}</tr>)}</tbody>
      </table>
    </div>
  );
}

function Body({ data, file }) {
  const [sheet, setSheet] = useState(0);
  const [slide, setSlide] = useState(0);
  const raw = fileUrl(data.rawUrl);
  if (data.kind === 'image') return <div className="fv-center"><img src={raw} alt={data.name} /></div>;
  if (data.kind === 'pdf') return <iframe className="artifact-frame" title={data.name} src={raw} />;
  if (data.kind === 'audio') return <div className="fv-center"><audio controls src={raw} /></div>;
  if (data.kind === 'video') return <div className="fv-center"><video controls src={raw} /></div>;
  // HTML roda isolado, igual aos artefatos (sem acesso à Cazia nem à rede de dados).
  if (data.kind === 'pptx') return <PptxDeck data={data} file={file} />;
  if (data.kind === 'word') return <WordView data={data} file={file} />;
  if (data.kind === 'slides') return <SlideDeck content={data.text} index={slide} onIndex={setSlide} />;
  if (data.kind === 'html') return <iframe className="artifact-frame" title={data.name} sandbox="allow-scripts allow-forms allow-modals" srcDoc={buildSrcDoc(data.text)} referrerPolicy="no-referrer" />;
  if (data.kind === 'svg') return <div className="artifact-doc"><SvgBlock code={data.text} closed /></div>;
  if (data.kind === 'markdown') return <div className="artifact-doc"><MarkdownMessage content={data.text} /></div>;
  if (data.kind === 'csv') return <Table rows={parseCsv(data.text, data.ext === 'tsv' ? '\t' : (data.text.split('\n')[0].split(';').length > data.text.split('\n')[0].split(',').length ? ';' : ','))} />;
  if (data.kind === 'sheet') {
    const current = data.sheets[sheet] || data.sheets[0];
    return (
      <>
        {data.sheets.length > 1 && <div className="view-tabs fv-sheets">{data.sheets.map((s, i) => <button key={s.name} className={i === sheet ? 'active' : ''} onClick={() => setSheet(i)}>{s.name}</button>)}</div>}
        {current ? <Table rows={current.rows} /> : <div className="fv-note">Planilha vazia.</div>}
        {current?.total > 1000 && <div className="fv-note">Mostrando as primeiras 1.000 de {current.total} linhas.</div>}
      </>
    );
  }
  if (data.kind === 'document') return <div className="artifact-doc fv-doc"><div className="fv-note">Aqui aparece só o texto. Baixe o arquivo para ver as figuras, as cores e as páginas.</div><MarkdownMessage content={data.text} />{data.truncated && <div className="fv-note">Texto cortado.</div>}</div>;
  if (data.kind === 'code') return <div className="artifact-doc"><MarkdownMessage content={`${fence(data.text)}${data.ext || ''}\n${data.text}\n${fence(data.text)}`} />{data.truncated && <div className="fv-note">Arquivo cortado.</div>}</div>;
  return (
    <div className="fv-center fv-other">
      <FileText size={34} />
      <p>{data.note || 'Este formato não tem visualização aqui.'}</p>
      <a className="primary-button" href={fileUrl(data.downloadUrl)} download={data.name}><Download size={14} /> Baixar {data.name}</a>
    </div>
  );
}

/** Painel lateral. file = { chatId, src: 'out' | 'ref' | 'upload', path, name }. */
export default function FileViewer({ file, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [full, setFull] = useState(false);
  useEffect(() => {
    let alive = true;
    setData(null); setError('');
    api(`/chats/${file.chatId}/view?src=${file.src}&path=${encodeURIComponent(file.path)}`)
      .then(d => { if (alive) setData(d); })
      .catch(e => { if (alive) setError(e.message); });
    return () => { alive = false; };
  }, [file.chatId, file.src, file.path]);
  useEffect(() => {
    const onKey = e => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  const name = data?.name || file.name || file.path.split('/').pop();
  const origin = file.src === 'ref' ? 'Referência' : file.src === 'upload' ? 'Anexo' : 'Saída';
  return (
    <aside className={`artifact-panel file-viewer ${full ? 'full' : ''}`} aria-label={`Arquivo ${name}`}>
      <header className="artifact-head">
        <div className="artifact-title">
          <span className="artifact-badge"><FileText size={15} /></span>
          <strong title={file.path}>{name}</strong>
          <span className="artifact-type">{origin}{data ? ` · ${prettySize(data.size)}` : ''}</span>
        </div>
        <div className="artifact-actions">
          {data && <a className="icon-button" href={fileUrl(data.downloadUrl)} download={name} title="Baixar"><Download size={16} /></a>}
          {data && ['pdf', 'image'].includes(data.kind) && <a className="icon-button" href={fileUrl(data.rawUrl)} target="_blank" rel="noreferrer" title="Abrir em outra aba"><ExternalLink size={16} /></a>}
          <button className="icon-button" onClick={() => setFull(f => !f)} title={full ? 'Reduzir' : 'Tela cheia'}>{full ? <Minimize2 size={16} /> : <Maximize2 size={16} />}</button>
          <button className="icon-button" onClick={onClose} title="Fechar"><X size={17} /></button>
        </div>
      </header>
      <div className="artifact-body">
        {error ? <div className="fv-center fv-other"><p>{error}</p></div>
          : !data ? <div className="fv-center"><LoaderCircle size={20} className="spin" /> Abrindo…</div>
            : <Body data={data} file={file} />}
      </div>
    </aside>
  );
}
