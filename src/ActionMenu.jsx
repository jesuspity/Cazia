import React, { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import { ArrowLeft, Check, ChevronRight, Search } from 'lucide-react';

const PHONE = '(max-width: 700px)';
/** Celular em pé ou deitado, e tablet: a digitação usa o teclado da tela. */
export const TOUCH = `${PHONE}, (pointer: coarse)`;
const subscribe = cb => { const m = window.matchMedia(PHONE); m.addEventListener('change', cb); return () => m.removeEventListener('change', cb); };
/** Tela de celular: mesmo limite de 700 px usado no styles.css. */
export const usePhone = () => useSyncExternalStore(subscribe, () => window.matchMedia(PHONE).matches, () => false);

/**
 * Botão que abre um menu de ações. No computador o menu abre junto do botão; no celular sobe de baixo, perto do polegar.
 * Vai para o fim da página (portal) para não ser cortado por áreas roláveis.
 * items pode ser uma lista ou uma função (montada só quando o menu abre).
 * item: { id, label, icon, hint, on, count, danger, disabled, run } | { href } | { items, heading, search } (abre outra lista)
 */
export default function ActionMenu({ items, heading, label, title = label, className = 'icon-button', align = 'end', disabled, children }) {
  const [open, setOpen] = useState(false);
  const [subId, setSubId] = useState('');
  const [query, setQuery] = useState('');
  const [pos, setPos] = useState(null);
  const trigger = useRef(null);
  const menu = useRef(null);
  const phone = usePhone();
  const list = open ? (typeof items === 'function' ? items() : items).filter(Boolean) : [];
  const sub = subId ? list.find(i => i.id === subId) : null;
  const q = query.trim().toLowerCase();
  const shown = sub ? (typeof sub.items === 'function' ? sub.items() : sub.items).filter(i => !q || `${i.label} ${i.hint || ''}`.toLowerCase().includes(q)).slice(0, 60) : list;

  const close = useCallback((refocus = true) => {
    setOpen(false); setSubId(''); setQuery(''); setPos(null);
    if (refocus) trigger.current?.focus({ preventScroll: true });
  }, []);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = e => { if (!menu.current?.contains(e.target) && !trigger.current?.contains(e.target)) close(false); };
    // Na captura, para o Esc fechar só o menu e não a janela que estiver atrás dele.
    const onKey = e => { if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); } };
    const onMove = e => { if (!phone && !menu.current?.contains(e.target)) close(false); };
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onMove, true);
    window.addEventListener('resize', onMove);
    return () => {
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onMove, true);
      window.removeEventListener('resize', onMove);
    };
  }, [open, phone, close]);

  // Computador: abre abaixo do botão ou acima, quando não cabe, sempre dentro da janela.
  useLayoutEffect(() => {
    if (!open || phone || !menu.current || !trigger.current) return;
    const b = trigger.current.getBoundingClientRect();
    const { offsetWidth: w, offsetHeight: h } = menu.current;
    const left = Math.max(8, Math.min(align === 'end' ? b.right - w : b.left, window.innerWidth - w - 8));
    const below = b.bottom + 6 + h <= window.innerHeight - 8;
    setPos({ left, top: below ? b.bottom + 6 : Math.max(8, b.top - 6 - h) });
  }, [open, phone, align, subId, shown.length]);

  // O foco entra no menu quando ele já está na posição (invisível não recebe foco) e ao trocar de lista.
  const ready = open && (phone || Boolean(pos));
  useEffect(() => { if (ready) menu.current?.querySelector('[role^="menuitem"]:not(:disabled)')?.focus({ preventScroll: true }); }, [ready, subId]);

  const onArrows = e => {
    if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) return;
    const all = [...menu.current.querySelectorAll('[role^="menuitem"]:not(:disabled)')];
    if (!all.length) return;
    e.preventDefault();
    const at = all.indexOf(document.activeElement);
    const next = e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (at + (e.key === 'ArrowDown' ? 1 : -1) + all.length) % all.length;
    all[next].focus();
  };

  const row = item => {
    const Icon = item.icon;
    const body = (
      <>
        {Icon && <Icon size={18} aria-hidden="true" />}
        <span className="action-text">{item.label}{item.hint && <small>{item.hint}</small>}</span>
        {item.count ? <em>{item.count}</em> : null}
        {item.items && <ChevronRight size={16} aria-hidden="true" />}
        {item.on && <Check size={17} className="action-check" aria-hidden="true" />}
      </>
    );
    const cls = `action-item ${item.on ? 'on' : ''} ${item.danger ? 'danger' : ''}`;
    if (item.href) return <a key={item.id} role="menuitem" className={cls} href={item.href} onClick={() => close()}>{body}</a>;
    return (
      <button key={item.id} type="button" role={item.on === undefined ? 'menuitem' : 'menuitemradio'} aria-checked={item.on} aria-haspopup={item.items ? 'menu' : undefined}
        className={cls} disabled={item.disabled} title={item.title}
        onClick={() => { if (item.items) { setQuery(''); setSubId(item.id); return; } close(); item.run?.(); }}>{body}</button>
    );
  };

  const head = sub ? sub.heading || sub.label : heading;
  return (
    <>
      <button ref={trigger} type="button" className={`${className} ${open ? 'open' : ''}`} disabled={disabled} aria-haspopup="menu" aria-expanded={open} aria-label={label} title={title}
        onClick={e => { e.stopPropagation(); open ? close() : setOpen(true); }}>{children}</button>
      {open && createPortal(
        <>
          {phone && <div className="action-scrim" onClick={() => close()} />}
          <div ref={menu} className={`action-menu ${phone ? 'sheet' : ''}`} role="menu" aria-label={head || label} onKeyDown={onArrows}
            style={phone ? undefined : pos || { visibility: 'hidden', left: 0, top: 0 }}>
            {phone && <div className="sheet-handle" aria-hidden="true" />}
            {(sub || head) && (
              <div className="action-head">
                {sub && <button type="button" className="icon-button" onClick={() => setSubId('')} aria-label="Voltar"><ArrowLeft size={18} /></button>}
                <strong>{head}</strong>
              </div>
            )}
            {sub?.search && <label className="action-search"><Search size={16} aria-hidden="true" /><input value={query} onChange={e => setQuery(e.target.value)} placeholder={sub.search} aria-label={sub.search} /></label>}
            <div className="action-list">
              {shown.map(row)}
              {!shown.length && <div className="action-empty">Nada com esse nome.</div>}
            </div>
          </div>
        </>, document.body)}
    </>
  );
}
