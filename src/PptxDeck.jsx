// Apresentação PowerPoint (.pptx) desenhada como no original: cada slide com as caixas, cores, textos,
// tabelas e imagens do arquivo. Dá para apresentar em tela cheia, editar os textos (grava no próprio .pptx)
// e baixar em PowerPoint, PDF, LibreOffice Impress, Word, LibreOffice Writer ou imagem.
import React, { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, Download, LoaderCircle, Pencil, Play, Save, X } from 'lucide-react';
import { api, fileUrl } from './api.js';

const FORMATS = [
  ['pptx', 'PowerPoint (.pptx)'],
  ['pdf', 'PDF'],
  ['odp', 'LibreOffice Impress (.odp)'],
  ['docx', 'Word (.docx), só o texto'],
  ['odt', 'LibreOffice Writer (.odt), só o texto'],
  ['png', 'Imagem do slide atual (.png)']
];

const FONT_FALLBACK = ', "Segoe UI", Arial, Helvetica, sans-serif';

function Para({ para, deckWidth, editing, onEdit, editKey, edited }) {
  const size = para.size || para.runs[0]?.size || 18;
  const style = {
    textAlign: para.align,
    fontSize: `${(size / deckWidth) * 100}cqw`,
    marginLeft: para.level ? `${(para.level * 18 / deckWidth) * 100}cqw` : undefined,
    minHeight: '1em'
  };
  if (editing) {
    const text = edited ?? para.runs.map(r => r.text).join('');
    const r = para.runs[0] || {};
    return (
      <div className="pp-para pp-editable" style={{ ...style, color: r.color, fontWeight: r.bold ? 700 : 400, fontStyle: r.italic ? 'italic' : undefined, fontFamily: r.font ? `"${r.font}"${FONT_FALLBACK}` : undefined }}
        contentEditable suppressContentEditableWarning spellCheck
        onBlur={e => { const value = e.currentTarget.innerText.replace(/\n$/, ''); if (value !== para.runs.map(x => x.text).join('')) onEdit(editKey, value); }}>
        {text}
      </div>
    );
  }
  return (
    <div className="pp-para" style={style}>
      {para.bullet && <span className="pp-bullet">{para.bullet} </span>}
      {para.runs.map((r, i) => (r.text === '\n' ? <br key={i} /> : (
        <span key={i} style={{ fontSize: r.size && r.size !== size ? `${(r.size / deckWidth) * 100}cqw` : undefined, color: r.color, fontWeight: r.bold ? 700 : undefined, fontStyle: r.italic ? 'italic' : undefined, textDecoration: r.underline ? 'underline' : undefined, fontFamily: r.font ? `"${r.font}"${FONT_FALLBACK}` : undefined }}>{r.text}</span>
      )))}
    </div>
  );
}

function TextBox({ text, deckWidth, editing, onEdit, keyBase, edits }) {
  const pct = v => `${(v / deckWidth) * 100}cqw`;
  return (
    <div className="pp-text" style={{ justifyContent: text.anchor === 'center' ? 'center' : text.anchor === 'bottom' ? 'flex-end' : 'flex-start', padding: text.pad.map(pct).join(' '), whiteSpace: text.wrap ? 'pre-wrap' : 'pre' }}>
      {text.paras.map((p, i) => <Para key={i} para={p} deckWidth={deckWidth} editing={editing} onEdit={onEdit} editKey={`${keyBase}:${i}`} edited={edits[`${keyBase}:${i}`]} />)}
    </div>
  );
}

export function PptxSlide({ deck, index, editing = false, onEdit = () => {}, edits = {} }) {
  const slide = deck.slides[index];
  const W = deck.width;
  const H = deck.height;
  const box = it => ({ left: `${(it.x / W) * 100}%`, top: `${(it.y / H) * 100}%`, width: `${(it.w / W) * 100}%`, height: `${(it.h / H) * 100}%`, transform: it.rot ? `rotate(${it.rot}deg)` : undefined });
  return (
    <div className="pp-slide" style={{ aspectRatio: `${W} / ${H}`, background: slide.bg || '#fff' }}>
      {slide.items.map((it, i) => {
        if (it.kind === 'image') return it.src ? <img key={i} className="pp-item" src={it.src} alt={it.alt || ''} style={box(it)} /> : <div key={i} className="pp-item pp-note" style={box(it)}>{it.alt}</div>;
        if (it.kind === 'note') return <div key={i} className="pp-item pp-note" style={box(it)}>{it.text}</div>;
        if (it.kind === 'table') {
          const total = it.cols.reduce((a, b) => a + b, 0) || 1;
          return (
            <table key={i} className="pp-item pp-table" style={box(it)}>
              <colgroup>{it.cols.map((c, j) => <col key={j} style={{ width: `${(c / total) * 100}%` }} />)}</colgroup>
              <tbody>{it.rows.map((r, j) => <tr key={j}>{r.cells.map((c, k) => <td key={k} style={{ background: c.fill || undefined }}>{c.text && <TextBox text={c.text} deckWidth={W} editing={false} onEdit={onEdit} keyBase="" edits={{}} />}</td>)}</tr>)}</tbody>
            </table>
          );
        }
        const radius = it.geom === 'ellipse' ? '50%' : it.geom === 'roundRect' ? `${(Math.min(it.w, it.h) * 0.16 / W) * 100}cqw` : undefined;
        return (
          <div key={i} className="pp-item" style={{ ...box(it), background: it.fill || undefined, border: it.line ? `${Math.max(0.5, (it.line.width / W) * 100)}cqw solid ${it.line.color}` : undefined, borderRadius: radius, boxSizing: 'border-box' }}>
            {it.text && <TextBox text={it.text} deckWidth={W} editing={editing} onEdit={onEdit} keyBase={`${index}:${it.sp}`} edits={edits} />}
          </div>
        );
      })}
    </div>
  );
}

export default function PptxDeck({ data, file }) {
  const [deck, setDeck] = useState(data.deck);
  const [index, setIndex] = useState(0);
  const [editing, setEditing] = useState(false);
  const [edits, setEdits] = useState({});
  const [saving, setSaving] = useState(false);
  const [menu, setMenu] = useState(false);
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const stageRef = useRef(null);
  const slideRef = useRef(null);
  const total = deck.slides.length;
  const pending = Object.keys(edits).length;
  const go = d => setIndex(i => Math.min(total - 1, Math.max(0, i + d)));

  useEffect(() => { setDeck(data.deck); setIndex(0); setEdits({}); setEditing(false); }, [data]);
  useEffect(() => {
    const onKey = e => {
      if (editing || /input|textarea/i.test(e.target.tagName) || e.target.isContentEditable) return;
      if (['ArrowRight', 'PageDown', ' '].includes(e.key)) { e.preventDefault(); go(1); }
      if (['ArrowLeft', 'PageUp'].includes(e.key)) { e.preventDefault(); go(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  async function save() {
    setSaving(true); setError('');
    try {
      const list = Object.entries(edits).map(([key, text]) => { const [slide, sp, para] = key.split(':').map(Number); return { slide, sp, para, text }; });
      const out = await api(`/chats/${file.chatId}/pptx`, { method: 'PUT', json: { path: data.path || file.path, edits: list } });
      if (out.deck) setDeck(out.deck);
      setEdits({}); setEditing(false);
    } catch (e) { setError(e.message); } finally { setSaving(false); }
  }

  async function download(fmt) {
    setMenu(false); setError('');
    const base = (data.name || 'apresentacao.pptx').replace(/\.[^.]+$/, '');
    if (fmt === 'png') {
      setBusy('png');
      try { const x = await import('./exporters.js'); await x.elementToPng(slideRef.current?.firstChild, `${base}-slide-${index + 1}.png`, { width: 1920 }); } catch (e) { setError(e.message); } finally { setBusy(''); }
      return;
    }
    const href = fmt === 'pptx' ? fileUrl(data.downloadUrl) : fileUrl(`/chats/${file.chatId}/convert?src=${encodeURIComponent(file.src)}&path=${encodeURIComponent(data.path || file.path)}&to=${fmt}`);
    const a = document.createElement('a');
    a.href = href; a.download = `${base}.${fmt}`; document.body.appendChild(a); a.click(); a.remove();
  }

  return (
    <div className="pp-deck">
      <div className="pp-toolbar">
        <button className="icon-button" onClick={() => go(-1)} disabled={index === 0} title="Slide anterior"><ChevronLeft size={17} /></button>
        <span className="pp-count">{index + 1} / {total}</span>
        <button className="icon-button" onClick={() => go(1)} disabled={index >= total - 1} title="Próximo slide"><ChevronRight size={17} /></button>
        <span className="pp-spacer" />
        {data.editable && !editing && <button className="secondary-button pp-btn" onClick={() => setEditing(true)} title="Editar os textos dos slides"><Pencil size={14} /> Editar</button>}
        {editing && <>
          <button className="secondary-button pp-btn" onClick={() => { setEditing(false); setEdits({}); }} disabled={saving}><X size={14} /> Cancelar</button>
          <button className="primary-button pp-btn" onClick={save} disabled={saving || !pending}>{saving ? <LoaderCircle size={14} className="spin" /> : <Save size={14} />} Salvar{pending ? ` (${pending})` : ''}</button>
        </>}
        <button className="icon-button" onClick={() => stageRef.current?.requestFullscreen?.()} title="Apresentar em tela cheia"><Play size={16} /></button>
        <div className="pp-menu-wrap">
          <button className="icon-button" onClick={() => setMenu(m => !m)} title="Baixar em outro formato">{busy ? <LoaderCircle size={16} className="spin" /> : <Download size={16} />}</button>
          {menu && <div className="pp-menu" role="menu">{FORMATS.map(([fmt, label]) => <button key={fmt} role="menuitem" onClick={() => download(fmt)}>{label}</button>)}</div>}
        </div>
      </div>
      {editing && <div className="pp-hint">Clique num texto do slide para alterá-lo. As mudanças são gravadas no arquivo .pptx ao salvar.</div>}
      {error && <div className="pp-hint pp-error">{error}</div>}
      <div className="pp-stage" ref={stageRef} onClick={e => { if (document.fullscreenElement === stageRef.current && !editing) go(e.clientX > window.innerWidth / 2 ? 1 : -1); }}>
        <div className="pp-frame" ref={slideRef}>
          <PptxSlide deck={deck} index={index} editing={editing} edits={edits} onEdit={(k, v) => setEdits(prev => ({ ...prev, [k]: v }))} />
        </div>
      </div>
      <div className="pp-thumbs">
        {deck.slides.map((_, i) => (
          <button key={i} className={`pp-thumb ${i === index ? 'active' : ''}`} onClick={() => setIndex(i)} title={`Slide ${i + 1}`}>
            {Math.abs(i - index) < 12 ? <div className="pp-frame"><PptxSlide deck={deck} index={i} /></div> : <span>{i + 1}</span>}
          </button>
        ))}
      </div>
    </div>
  );
}
