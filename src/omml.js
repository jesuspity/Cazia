// Equações do Word (OMML) -> MathML, que os navegadores desenham sozinhos.
// Recebe elementos XML comuns (childNodes, localName, getAttribute) e devolve o texto do MathML.
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const kids = el => Array.from(el?.childNodes || []).filter(n => n.nodeType === 1);
const child = (el, name) => kids(el).find(k => k.localName === name);
const prop = (el, name, fallback) => { const p = child(child(el, `${el.localName}Pr`), name); return p ? p.getAttribute('m:val') ?? '' : fallback; };
const isOn = v => v !== undefined && !['0', 'false', 'off'].includes(v);
const row = html => `<mrow>${html}</mrow>`;
const mo = (ch, attrs = '') => `<mo${attrs}>${esc(ch)}</mo>`;
// Sinais em cima da letra (ṁ, ū, vetor…): viram acento de verdade, senão a letra perde o itálico.
// Sobem um pouco porque os navegadores encostam o sinal na letra.
const above = ch => mo(ch, ` stretchy="false" style="position: relative; top: -.09em${ch === '→' ? '; font-size: .65em' : ''}"`);
const ABOVE = { '\u0307': '˙', '\u0308': '¨', '\u0304': '¯', '\u0305': '¯', '\u0302': '^', '\u20d7': '→' };
const SPACING = { 'ˊ': '\u0301', '´': '\u0301', 'ˋ': '\u0300', '`': '\u0300', '¨': '\u0308', '¸': '\u0327' };
const WORD = "font-family: Georgia, 'Times New Roman', serif; font-style: italic";
const TIGHT = ' lspace="0" rspace="0" stretchy="false"';

function letter(ch, upright) {
  const [base, ...marks] = ch.normalize('NFD');
  const plain = upright ? ' mathvariant="normal"' : '';
  if (marks.length === 1 && ABOVE[marks[0]]) return `<mover accent="true"><mi${plain}>${esc(base)}</mi>${above(ABOVE[marks[0]])}</mover>`;
  return `<mi${plain || (marks.length ? ` style="${WORD}"` : '')}>${esc(ch.normalize('NFC'))}</mi>`;
}

const OPEN = '([{⟨⌈⌊';
const CLOSE = ')]}⟩⌉⌋';
/** Parênteses ficam como { fence } até se saber o par: em volta de uma fração, crescem junto com ela. */
function operator(ch) {
  if (OPEN.includes(ch) || CLOSE.includes(ch)) return { fence: ch };
  return '/|‖∣∥'.includes(ch) ? mo(ch, TIGHT) : mo(ch);
}
const fenceMo = (ch, paired) => mo(ch, ` form="${OPEN.includes(ch) ? 'prefix' : 'postfix'}"${paired ? ' lspace="0" rspace="0" stretchy="true"' : TIGHT}`);
function pairFences(tokens) {
  const levels = [{ ch: '', html: '' }];
  const top = () => levels[levels.length - 1];
  for (const t of tokens) {
    if (typeof t === 'string') { top().html += t; continue; }
    if (OPEN.includes(t.fence)) { levels.push({ ch: t.fence, html: '' }); continue; }
    if (top().ch && OPEN.indexOf(top().ch) === CLOSE.indexOf(t.fence)) {
      const { ch, html } = levels.pop();
      top().html += row(fenceMo(ch, true) + html + fenceMo(t.fence, true));
    } else top().html += fenceMo(t.fence, false);
  }
  while (levels.length > 1) { const { ch, html } = levels.pop(); top().html += fenceMo(ch, false) + html; }
  return levels[0].html;
}

function run(el) {
  const text = kids(el).filter(k => k.localName === 't').map(k => k.textContent).join('');
  const pr = child(el, 'rPr');
  if (isOn(child(pr, 'nor') && (child(pr, 'nor').getAttribute('m:val') ?? '1'))) return `<mtext>${esc(text).replace(/^ | $/g, '\u00a0')}</mtext>`;
  const upright = child(pr, 'sty')?.getAttribute('m:val') === 'p';
  // Número, palavra acentuada ("último"), letra com os acentos que vêm depois dela, espaço ou operador.
  return (text.match(/\d+(?:[.,]\d+)*|(?=\p{L}*[ÁÀÂÃÉÊÍÓÔÕÚÇ])\p{L}{2,}|\p{L}\p{M}*|\s+|.\p{M}*/giu) || []).map(t => {
    if (/^\p{L}{2,}$/u.test(t)) return `<mi style="${upright ? WORD.replace('italic', 'normal') : WORD}">${esc(t)}</mi>`;
    if (/^\d/.test(t)) return `<mn>${t}</mn>`;
    if (/^\p{L}/u.test(t)) return letter(t, upright);
    if (/^\s/.test(t)) return `<mspace width="${(0.25 * t.length).toFixed(2)}em"></mspace>`;
    return operator(t);
  });
}

const inner = el => pairFences(kids(el).flatMap(convert));
const arg = (el, name) => row(inner(child(el, name)));
const rows = (el, cells) => `<mtable${el.localName === 'eqArr' ? ' columnalign="left"' : ''}>${cells.map(r => `<mtr>${r.map(c => `<mtd>${inner(c)}</mtd>`).join('')}</mtr>`).join('')}</mtable>`;

const RULES = {
  r: run,
  f(el) {
    const type = prop(el, 'type');
    if (type === 'lin' || type === 'skw') return row(`${arg(el, 'num')}${mo('/')}${arg(el, 'den')}`);
    return `<mfrac${type === 'noBar' ? ' linethickness="0"' : ''}>${arg(el, 'num')}${arg(el, 'den')}</mfrac>`;
  },
  sSub: el => `<msub>${arg(el, 'e')}${arg(el, 'sub')}</msub>`,
  sSup: el => `<msup>${arg(el, 'e')}${arg(el, 'sup')}</msup>`,
  sSubSup: el => `<msubsup>${arg(el, 'e')}${arg(el, 'sub')}${arg(el, 'sup')}</msubsup>`,
  sPre: el => `<mmultiscripts>${arg(el, 'e')}<mprescripts></mprescripts>${arg(el, 'sub')}${arg(el, 'sup')}</mmultiscripts>`,
  rad: el => (isOn(prop(el, 'degHide')) || !inner(child(el, 'deg')) ? `<msqrt>${inner(child(el, 'e'))}</msqrt>` : `<mroot>${arg(el, 'e')}${arg(el, 'deg')}</mroot>`),
  nary(el) {
    const op = mo(prop(el, 'chr') || '∫');
    const sub = isOn(prop(el, 'subHide')) ? '' : inner(child(el, 'sub'));
    const sup = isOn(prop(el, 'supHide')) ? '' : inner(child(el, 'sup'));
    const [both, low, high] = prop(el, 'limLoc') === 'undOvr' ? ['munderover', 'munder', 'mover'] : ['msubsup', 'msub', 'msup'];
    const sign = sub && sup ? `<${both}>${op}${row(sub)}${row(sup)}</${both}>` : sub ? `<${low}>${op}${row(sub)}</${low}>` : sup ? `<${high}>${op}${row(sup)}</${high}>` : op;
    return row(sign + arg(el, 'e'));
  },
  d(el) {
    const fence = (ch, form) => (ch ? mo(ch, ` form="${form}" stretchy="true"`) : '');
    const parts = kids(el).filter(k => k.localName === 'e').map(k => row(inner(k)));
    return row(fence(prop(el, 'begChr', '('), 'prefix') + parts.join(mo(prop(el, 'sepChr') || '|')) + fence(prop(el, 'endChr', ')'), 'postfix'));
  },
  limLow: el => `<munder>${arg(el, 'e')}${arg(el, 'lim')}</munder>`,
  limUpp(el) {
    // Word antigo da Cazia: "último" dentro da fórmula vinha com o acento solto em cima do u.
    const base = child(el, 'e')?.textContent.trim() || '';
    const mark = SPACING[child(el, 'lim')?.textContent.trim()];
    return mark && [...base].length === 1 ? letter(base + mark, false) : `<mover>${arg(el, 'e')}${arg(el, 'lim')}</mover>`;
  },
  acc(el) { const ch = prop(el, 'chr') || '\u0302'; return `<mover accent="true">${arg(el, 'e')}${ABOVE[ch] ? above(ABOVE[ch]) : mo(ch)}</mover>`; },
  bar: el => (prop(el, 'pos') === 'top' ? `<mover accent="true">${arg(el, 'e')}${mo('¯', ' stretchy="true"')}</mover>` : `<munder>${arg(el, 'e')}${mo('_', ' stretchy="true"')}</munder>`),
  groupChr(el) {
    const ch = mo(prop(el, 'chr') || '⏟', ' stretchy="true"');
    return prop(el, 'pos') === 'top' ? `<mover>${arg(el, 'e')}${ch}</mover>` : `<munder>${arg(el, 'e')}${ch}</munder>`;
  },
  func: el => row(`${arg(el, 'fName')}<mspace width="0.17em"></mspace>${arg(el, 'e')}`),
  m: el => rows(el, kids(el).filter(k => k.localName === 'mr').map(r => kids(r).filter(k => k.localName === 'e'))),
  eqArr: el => rows(el, kids(el).filter(k => k.localName === 'e').map(e => [e]))
};

function convert(el) {
  if (RULES[el.localName]) return RULES[el.localName](el);
  // Propriedades não têm conteúdo; o resto (caixas, revisões, elementos novos) mostra o que tem dentro.
  return /Pr$/.test(el.localName) ? '' : inner(el);
}

const RELATION = /^<mo[^>]*>(=|≠|≈|≡|≅|∝|→|≤|≥|≪|≫|&lt;|&gt;)<\/mo>$/;
/** "a = b, c = d, e = f" vira três fórmulas, para a linha poder quebrar entre elas numa tela estreita. */
function separate(tokens) {
  const parts = [[]];
  let depth = 0;
  for (const t of tokens) {
    parts[parts.length - 1].push(t);
    if (t.fence) depth = Math.max(0, depth + (OPEN.includes(t.fence) ? 1 : -1));
    else if (!depth && /^<mo>[,;]<\/mo>$/.test(t)) parts.push([]);
  }
  const whole = part => part.some(t => typeof t === 'string' && RELATION.test(t));
  return parts.reduce((out, part) => {
    if (out.length && !(whole(part) && whole(out[out.length - 1]))) out[out.length - 1].push(...part); else out.push(part);
    return out;
  }, []);
}

/** <m:oMath> -> "<math>…</math>" (uma ou mais). display: equação sozinha na linha (frações e somatórios em tamanho cheio). */
export const ommlToMathml = (el, { display = false } = {}) => separate(kids(el).flatMap(convert)).map(part => `<math${display ? ' displaystyle="true"' : ''}>${row(pairFences(part))}</math>`).join(' ');
