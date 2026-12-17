// Mapa mental interativo (artefato "arvore"): árvore da esquerda para a direita, com ramos que abrem e fecham,
// zoom, arrastar e download em PNG/SVG, como o Mapa mental do NotebookLM.
//
// Formato (Markdown): "# Tema central" e uma lista com recuo; cada nível é um ramo.
//   # Programa Nuclear da Marinha
//   - USEXA
//     - Montagem entre 70% e 93%
//     - Contrato FINEP de R$ 77 milhões
//   - LEI
//     - Cascata C5 em operação

import React, { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { Maximize2, Minus, Plus, ChevronsDownUp, ChevronsUpDown } from 'lucide-react';
import { themeOf } from './artifactThemes.js';

const FONT = "'Segoe UI', 'Helvetica Neue', Helvetica, Arial, sans-serif";
const BRANCH = ['#2563eb', '#0d9488', '#7c3aed', '#ea580c', '#16a34a', '#db2777', '#ca8a04', '#0891b2'];
const esc = s => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const clean = s => String(s ?? '').replace(/\*\*([^*]+)\*\*/g, '$1').replace(/`([^`]+)`/g, '$1').replace(/\[([^\]]+)\]\([^)]*\)/g, '$1').replace(/\s+/g, ' ').trim();

/** Markdown (título + lista com recuo) → árvore { id, text, children }. */
export function parseTree(md) {
  const lines = String(md || '').replace(/\r\n/g, '\n').split('\n').filter(l => l.trim());
  let n = 0;
  const root = { id: 'n0', text: 'Mapa mental', children: [] };
  const head = lines.findIndex(l => /^\s*#{1,2}\s+/.test(l));
  if (head >= 0) root.text = clean(lines[head].replace(/^\s*#{1,2}\s+/, ''));
  const stack = [{ node: root, indent: -1 }];
  for (const line of lines) {
    const m = line.match(/^(\s*)(?:[-*+]|\d+[.)])\s+(.*)$/);
    if (!m) continue;
    const indent = m[1].replace(/\t/g, '  ').length;
    const node = { id: `n${++n}`, text: clean(m[2]), children: [] };
    while (stack.length > 1 && stack[stack.length - 1].indent >= indent) stack.pop();
    stack[stack.length - 1].node.children.push(node);
    stack.push({ node, indent });
  }
  if (root.text === 'Mapa mental' && root.children.length === 1) return root.children[0];
  return root;
}

const count = node => node.children.reduce((a, c) => a + 1 + count(c), 0);
const allIds = (node, out = []) => { if (node.children.length) out.push(node.id); node.children.forEach(c => allIds(c, out)); return out; };

let ctx2d = null;
const measure = (text, size, weight = 400) => {
  ctx2d ||= document.createElement('canvas').getContext('2d');
  ctx2d.font = `${weight} ${size}px ${FONT}`;
  return ctx2d.measureText(text).width;
};
function wrap(text, maxWidth, size, weight) {
  const words = text.split(' ');
  const lines = [];
  let line = '';
  for (const w of words) {
    const test = line ? `${line} ${w}` : w;
    if (line && measure(test, size, weight) > maxWidth) { lines.push(line); line = w; } else line = test;
  }
  if (line) lines.push(line);
  return lines.slice(0, 4).map((l, i, a) => (i === 3 && words.length > 0 && a.join(' ').length < text.length - 2 ? `${l.slice(0, -1)}…` : l));
}

const tint = (hex, t) => {
  const n = parseInt(hex.slice(1), 16);
  const f = v => Math.round(v + (255 - v) * t).toString(16).padStart(2, '0');
  return `#${f(n >> 16)}${f((n >> 8) & 255)}${f(n & 255)}`;
};

/** Posiciona os nós visíveis. */
export function layoutTree(root, open, rootColor) {
  const nodes = [];
  const links = [];
  const levelWidth = [];
  const prepared = [];
  const visit = (node, level, branch) => {
    const size = level === 0 ? 16 : 13;
    const weight = level <= 1 ? 600 : 400;
    const maxW = level === 0 ? 260 : 250;
    const lines = wrap(node.text, maxW, size, weight);
    const w = Math.max(...lines.map(l => measure(l, size, weight)), 40) + (level === 0 ? 34 : 28) + (node.children.length ? 18 : 0);
    const h = lines.length * (size + 4) + 14;
    const p = { node, level, branch, lines, size, weight, w, h, kids: [] };
    levelWidth[level] = Math.max(levelWidth[level] || 0, w);
    if (open.has(node.id)) node.children.forEach((c, i) => p.kids.push(visit(c, level + 1, level === 0 ? i % BRANCH.length : branch)));
    prepared.push(p);
    return p;
  };
  const top = visit(root, 0, 0);
  const gapX = 56;
  const xs = [];
  levelWidth.reduce((x, w, i) => { xs[i] = x; return x + w + gapX; }, 0);
  let cursor = 0;
  const place = p => {
    if (!p.kids.length) { p.y = cursor + p.h / 2; cursor += p.h + 12; } else { p.kids.forEach(place); p.y = (p.kids[0].y + p.kids[p.kids.length - 1].y) / 2; }
    p.x = xs[p.level];
    const color = p.level === 0 ? rootColor : BRANCH[p.branch % BRANCH.length];
    p.color = color;
    nodes.push(p);
    p.kids.forEach(k => links.push({ from: p, to: k }));
  };
  place(top);
  const width = (xs[levelWidth.length - 1] || 0) + (levelWidth[levelWidth.length - 1] || 0);
  return { nodes, links, width, height: Math.max(cursor - 12, 60) };
}

/** SVG do mapa (visualização e download). */
export function treeSvg(layout, { pad = 28, transform = '' } = {}) {
  const { nodes, links, width, height } = layout;
  const body = [];
  for (const { from, to } of links) {
    const x1 = from.x + from.w; const y1 = from.y; const x2 = to.x; const y2 = to.y;
    const mx = x1 + (x2 - x1) / 2;
    body.push(`<path d="M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}" fill="none" stroke="${to.color}" stroke-width="${to.level <= 1 ? 2.4 : 1.6}" opacity=".75"/>`);
  }
  for (const p of nodes) {
    const hasKids = p.node.children.length > 0;
    const open = p.kids.length > 0;
    const x = p.x; const y = p.y - p.h / 2;
    const solid = p.level <= 1;
    const fill = solid ? p.color : tint(p.color, 0.88);
    const text = solid ? '#ffffff' : '#1f2937';
    const lines = p.lines.map((l, i) => `<tspan x="${x + (p.level === 0 ? 17 : 14)}" y="${y + 7 + (i + 1) * (p.size + 4) - 4}">${esc(l)}</tspan>`).join('');
    body.push(`<g data-id="${p.node.id}" style="cursor:${hasKids ? 'pointer' : 'default'}"><rect x="${x}" y="${y}" width="${p.w}" height="${p.h}" rx="${p.level === 0 ? 14 : 9}" fill="${fill}" stroke="${p.color}" stroke-width="${solid ? 0 : 1.3}"/>`
      + `<text font-family="${FONT}" font-size="${p.size}" font-weight="${p.weight}" fill="${text}">${lines}</text>`
      + (hasKids ? `<circle cx="${x + p.w - 13}" cy="${p.y}" r="8" fill="${solid ? 'rgba(255,255,255,.25)' : p.color}"/><text x="${x + p.w - 13}" y="${p.y + 4}" font-family="${FONT}" font-size="11" font-weight="700" fill="#fff" text-anchor="middle">${open ? '‹' : count(p.node) > 99 ? '99+' : count(p.node)}</text>` : '')
      + '</g>');
  }
  const W = Math.ceil(width + pad * 2); const H = Math.ceil(height + pad * 2);
  return { svg: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}"><rect width="100%" height="100%" fill="#ffffff"/><g transform="translate(${pad},${pad})${transform}">${body.join('')}</g></svg>`, W, H };
}

export const MindTreeView = forwardRef(function MindTreeView({ content, theme }, ref) {
  const t = themeOf(theme);
  const root = useMemo(() => parseTree(content), [content]);
  const [open, setOpen] = useState(() => new Set([root.id]));
  const [view, setView] = useState({ k: 1, x: 0, y: 0, fit: true });
  const box = useRef(null);
  const drag = useRef(null);
  const [, setSize] = useState(0);
  // O ajuste à tela depende do tamanho real da área: recalcula ao montar e quando ela muda.
  useEffect(() => {
    const el = box.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => setSize(el.clientWidth * 10000 + el.clientHeight));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const layout = useMemo(() => layoutTree(root, open, t.primary), [root, open, t.primary]);
  const { svg, W, H } = useMemo(() => treeSvg(layout), [layout]);

  useImperativeHandle(ref, () => ({ svgText: () => svg, size: () => ({ W, H }) }), [svg, W, H]);

  const fit = () => {
    const el = box.current;
    if (!el) return { k: 1, x: 0, y: 0 };
    const k = Math.min(1.4, el.clientWidth / W, el.clientHeight / H);
    return { k, x: (el.clientWidth - W * k) / 2, y: (el.clientHeight - H * k) / 2 };
  };
  const v = view.fit ? { ...fit(), fit: true } : view;
  const zoom = (factor, cx, cy) => {
    const el = box.current;
    const cur = view.fit ? fit() : view;
    const k = Math.max(0.2, Math.min(3, cur.k * factor));
    const px = cx ?? el.clientWidth / 2; const py = cy ?? el.clientHeight / 2;
    setView({ k, x: px - ((px - cur.x) / cur.k) * k, y: py - ((py - cur.y) / cur.k) * k, fit: false });
  };
  const toggle = id => setOpen(prev => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const onClick = e => {
    if (drag.current?.moved) return;
    const g = e.target.closest?.('[data-id]');
    if (g) toggle(g.getAttribute('data-id'));
  };
  const ids = useMemo(() => allIds(root), [root]);

  return (
    <div className="mindtree">
      <div className="mindtree-tools">
        <button onClick={() => { setOpen(new Set(ids)); setView(x => ({ ...x, fit: true })); }} title="Abrir todos os ramos"><ChevronsUpDown size={14} /> Abrir tudo</button>
        <button onClick={() => { setOpen(new Set([root.id])); setView(x => ({ ...x, fit: true })); }} title="Fechar os ramos"><ChevronsDownUp size={14} /> Fechar</button>
        <span className="mindtree-sp" />
        <button onClick={() => zoom(1.25)} aria-label="Aproximar"><Plus size={14} /></button>
        <button onClick={() => zoom(0.8)} aria-label="Afastar"><Minus size={14} /></button>
        <button onClick={() => setView({ k: 1, x: 0, y: 0, fit: true })} aria-label="Ajustar à tela" title="Ajustar à tela"><Maximize2 size={14} /></button>
      </div>
      <div
        ref={box}
        className="mindtree-stage"
        onClick={onClick}
        onWheel={e => { const r = box.current.getBoundingClientRect(); zoom(e.deltaY < 0 ? 1.1 : 0.9, e.clientX - r.left, e.clientY - r.top); }}
        onPointerDown={e => { drag.current = { x: e.clientX, y: e.clientY, ox: v.x, oy: v.y, moved: false, id: e.pointerId }; }}
        onPointerMove={e => {
          const d = drag.current; if (!d) return;
          const dx = e.clientX - d.x; const dy = e.clientY - d.y;
          if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) { d.moved = true; box.current.setPointerCapture?.(d.id); }
          if (d.moved) setView({ k: v.k, x: d.ox + dx, y: d.oy + dy, fit: false });
        }}
        onPointerUp={() => { setTimeout(() => { drag.current = null; }, 0); }}
      >
        <div className="mindtree-canvas" style={{ transform: `translate(${v.x}px, ${v.y}px) scale(${v.k})` }} dangerouslySetInnerHTML={{ __html: svg }} />
      </div>
      <div className="mindtree-hint">Clique num ramo para abrir ou fechar · arraste para mover · role para aproximar</div>
    </div>
  );
});
