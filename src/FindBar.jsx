// Procurar dentro da conversa aberta: marca as ocorrências e anda entre elas.
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, Search, X } from 'lucide-react';
import { findRanges } from './findText.js';

const canMark = typeof CSS !== 'undefined' && 'highlights' in CSS && typeof Highlight !== 'undefined';
function paint(ranges, current) {
  if (!canMark) return;
  CSS.highlights.delete('cazia-find'); CSS.highlights.delete('cazia-find-current');
  if (!ranges.length) return;
  CSS.highlights.set('cazia-find', new Highlight(...ranges));
  const strong = new Highlight(ranges[current]); strong.priority = 1;
  CSS.highlights.set('cazia-find-current', strong);
}

/** version muda quando o texto da conversa muda (resposta chegando, nova mensagem). */
export default function FindBar({ scrollRef, version, focusKey, onJump, onClose }) {
  const [query, setQuery] = useState('');
  const [found, setFound] = useState({ query: '', ranges: [] });
  const [current, setCurrent] = useState(0);
  const { ranges } = found;
  const inputRef = useRef(null);
  const timer = useRef(0);
  const jumpRef = useRef(null);
  jumpRef.current = onJump;

  useEffect(() => { inputRef.current?.focus(); inputRef.current?.select(); }, [focusKey]);
  useEffect(() => () => { clearTimeout(timer.current); paint([], 0); }, []);

  const jump = useCallback(range => {
    const area = scrollRef.current;
    if (!area || !range) return;
    jumpRef.current?.();
    // Texto dentro de um bloco com rolagem própria (código, tabela): mostra primeiro ali.
    range.startContainer.parentElement?.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
    const box = range.getBoundingClientRect(); const view = area.getBoundingClientRect();
    area.scrollTo({ top: area.scrollTop + box.top - view.top - area.clientHeight * 0.35, behavior: 'instant' });
    if (!canMark) { const selection = window.getSelection(); selection.removeAllRanges(); selection.addRange(range); }
  }, [scrollRef]);

  // Sempre a versão mais nova da procura, para o relógio abaixo não usar um texto antigo.
  const search = useRef(null);
  search.current = () => {
    timer.current = 0;
    const list = findRanges(scrollRef.current?.querySelector('.message-list'), query);
    const fresh = found.query !== query;
    setFound({ query, ranges: list });
    // Busca nova: começa pela primeira ocorrência à vista; texto novo chegando não tira a pessoa do lugar.
    if (!fresh) { setCurrent(c => Math.min(c, Math.max(list.length - 1, 0))); return; }
    const top = scrollRef.current?.getBoundingClientRect().top || 0;
    const first = Math.max(0, list.findIndex(r => r.getBoundingClientRect().bottom > top));
    setCurrent(first);
    jump(list[first]);
  };
  // Digitando: espera uma pausa curta.
  useEffect(() => { clearTimeout(timer.current); timer.current = setTimeout(() => search.current(), 120); }, [query]);
  // Resposta chegando: procura de novo a cada 300 ms, sem reiniciar a espera a cada pedaço de texto.
  useEffect(() => { timer.current ||= setTimeout(() => search.current(), 300); }, [version]);
  useEffect(() => { paint(ranges, current); }, [ranges, current]);

  const step = by => {
    if (!ranges.length) return;
    const next = (current + by + ranges.length) % ranges.length;
    setCurrent(next);
    jump(ranges[next]);
  };
  const searched = query.trim().length > 0 && found.query === query;
  return (
    <div className="find-bar" role="search" aria-label="Procurar nesta conversa">
      <Search size={15} aria-hidden="true" />
      <input ref={inputRef} value={query} onChange={e => setQuery(e.target.value)} placeholder="Procurar nesta conversa" aria-label="Procurar nesta conversa" enterKeyHint="search" autoComplete="off"
        onKeyDown={e => {
          if (e.key === 'Enter') { e.preventDefault(); step(e.shiftKey ? -1 : 1); }
          if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); onClose(); }
        }} />
      <span className={`find-count ${searched && !ranges.length ? 'none' : ''}`} aria-live="polite">{!searched ? '' : ranges.length ? `${current + 1} de ${ranges.length}` : 'Nada encontrado'}</span>
      <button className="icon-button" onClick={() => step(-1)} disabled={!ranges.length} aria-label="Anterior" title="Anterior (Shift + Enter)"><ChevronUp size={17} /></button>
      <button className="icon-button" onClick={() => step(1)} disabled={!ranges.length} aria-label="Próxima" title="Próxima (Enter)"><ChevronDown size={17} /></button>
      <button className="icon-button" onClick={onClose} aria-label="Fechar a busca" title="Fechar (Esc)"><X size={16} /></button>
    </div>
  );
}
