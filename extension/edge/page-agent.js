// Roda dentro da página (mundo isolado da extensão). Lê a página e executa as ações pedidas pela Cazia.
// Os elementos recebem um "ref" (e1, e2…) guardado no atributo data-cazia-ref.
(() => {
  if (window.__caziaAgent) return;

  const INTERACTIVE = 'a[href], button, input, select, textarea, summary, [role=button], [role=link], [role=checkbox], [role=radio], [role=switch], [role=tab], [role=menuitem], [role=option], [role=combobox], [role=textbox], [contenteditable=""], [contenteditable="true"], [onclick]';
  const MAX_ELEMENTS = 250;
  let counter = 0;

  const clip = (text, max) => { const t = String(text ?? '').replace(/\s+/g, ' ').trim(); return t.length > max ? `${t.slice(0, max - 1)}…` : t; };
  const visible = el => {
    if (!(el instanceof Element)) return false;
    const style = getComputedStyle(el);
    if (style.display === 'none' || style.visibility === 'hidden' || Number(style.opacity) === 0) return false;
    const rect = el.getBoundingClientRect();
    return rect.width > 0 && rect.height > 0;
  };
  const refOf = el => {
    let ref = el.getAttribute('data-cazia-ref');
    if (!ref) { counter += 1; ref = `e${counter}`; el.setAttribute('data-cazia-ref', ref); }
    return ref;
  };
  const byRef = ref => (ref ? document.querySelector(`[data-cazia-ref="${CSS.escape(String(ref))}"]`) : null);
  const labelOf = el => {
    const aria = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('alt') || el.getAttribute('placeholder');
    if (aria) return clip(aria, 90);
    if (el.id) { const l = document.querySelector(`label[for="${CSS.escape(el.id)}"]`); if (l) return clip(l.innerText, 90); }
    const wrap = el.closest('label');
    if (wrap) return clip(wrap.innerText, 90);
    const by = el.getAttribute('aria-labelledby');
    if (by) return clip(by.split(/\s+/).map(id => document.getElementById(id)?.innerText || '').join(' '), 90);
    if (['INPUT', 'SELECT', 'TEXTAREA'].includes(el.tagName) && el.type !== 'submit' && el.type !== 'button') return clip(el.name || el.id || '', 60);
    return clip(el.innerText || el.value || el.getAttribute('value') || '', 90);
  };
  const kindOf = el => {
    const tag = el.tagName.toLowerCase();
    if (tag === 'input') return `input[${(el.type || 'text').toLowerCase()}]`;
    if (tag === 'a') return 'link';
    if (tag === 'button' || el.getAttribute('role') === 'button') return 'button';
    if (el.getAttribute('role')) return el.getAttribute('role');
    if (el.isContentEditable) return 'editável';
    return tag;
  };
  const isSensitiveField = el => {
    if (!(el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement)) return false;
    const type = (el.type || '').toLowerCase();
    const hint = `${el.autocomplete || ''} ${el.name || ''} ${el.id || ''} ${el.getAttribute('aria-label') || ''} ${el.placeholder || ''}`.toLowerCase();
    return type === 'password' || /(^|\s)(cc-|current-password|new-password|one-time-code)/.test(hint) || /(card.?number|cartao|cartão|cvv|cvc|security.?code|senha|password|passcode|otp|\bcpf\b|\bssn\b)/.test(hint);
  };
  const stateOf = el => {
    const bits = [];
    if (el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type)) bits.push(el.checked ? 'marcado' : 'desmarcado');
    else if (el instanceof HTMLSelectElement) bits.push(`valor="${clip(el.selectedOptions[0]?.text || '', 40)}"`, `opções: ${[...el.options].slice(0, 12).map(o => clip(o.text, 30)).join(' | ')}${el.options.length > 12 ? ' …' : ''}`);
    else if ((el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) && !isSensitiveField(el) && el.type !== 'file' && el.type !== 'submit' && el.type !== 'button') bits.push(`valor="${clip(el.value, 60)}"`);
    else if (el instanceof HTMLInputElement && el.type === 'file') bits.push('campo de arquivo');
    if (isSensitiveField(el)) bits.push('SENSÍVEL: não digite aqui');
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') bits.push('desabilitado');
    if (el.getAttribute('aria-expanded')) bits.push(`expandido=${el.getAttribute('aria-expanded')}`);
    return bits.join(', ');
  };
  const describe = el => {
    const href = el.tagName === 'A' ? clip(el.getAttribute('href') || '', 110) : '';
    const state = stateOf(el);
    return `[${refOf(el)}] ${kindOf(el)} "${labelOf(el)}"${state ? ` (${state})` : ''}${href ? ` → ${href}` : ''}`;
  };
  const interactiveElements = () => [...document.querySelectorAll(INTERACTIVE)].filter(el => visible(el) && !el.closest('[aria-hidden="true"]') && el.type !== 'hidden');

  function snapshot({ scope = 'interactive' } = {}) {
    const items = interactiveElements();
    const lines = items.slice(0, MAX_ELEMENTS).map(describe);
    const headings = [...document.querySelectorAll('h1, h2, h3')].filter(visible).slice(0, 12).map(h => `${h.tagName.toLowerCase()}: ${clip(h.innerText, 100)}`);
    let out = `URL: ${location.href}\nTÍTULO: ${document.title}\n`;
    if (headings.length) out += `TÍTULOS NA PÁGINA:\n${headings.join('\n')}\n`;
    out += `ELEMENTOS INTERATIVOS (${items.length}${items.length > MAX_ELEMENTS ? `, mostrando ${MAX_ELEMENTS}` : ''}):\n${lines.join('\n') || '(nenhum)'}`;
    if (scope === 'all') out += `\n\nTEXTO DA PÁGINA:\n${clip((document.querySelector('main') || document.body).innerText.replace(/\n{3,}/g, '\n\n'), 6000)}`;
    const frames = document.querySelectorAll('iframe').length;
    if (frames) out += `\n\n(Há ${frames} iframe(s): o conteúdo deles não é lido.)`;
    return { text: out };
  }

  function getText({ ref, maxChars = 8000 } = {}) {
    const el = ref ? byRef(ref) : document.body;
    if (!el) return { error: 'Elemento não encontrado: leia a página de novo.' };
    const text = (el.innerText || el.textContent || '').replace(/\n{3,}/g, '\n\n').trim();
    const max = Math.min(30000, Math.max(500, Number(maxChars) || 8000));
    return { text: text.length > max ? `${text.slice(0, max)}\n…[cortado: ${text.length - max} caracteres a mais]` : text };
  }

  function find({ query } = {}) {
    const needle = String(query || '').toLowerCase().trim();
    if (!needle) return { error: 'Diga o que procurar.' };
    const hits = interactiveElements().filter(el => `${labelOf(el)} ${el.innerText || ''}`.toLowerCase().includes(needle)).slice(0, 15).map(describe);
    const texts = [];
    if (hits.length < 5) {
      const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
      while (walker.nextNode() && texts.length < 5) {
        const node = walker.currentNode;
        if (node.nodeValue.toLowerCase().includes(needle) && visible(node.parentElement) && !['SCRIPT', 'STYLE'].includes(node.parentElement.tagName)) texts.push(`texto: "${clip(node.nodeValue, 100)}"`);
      }
    }
    return { text: [...hits, ...texts].join('\n') || 'Nada encontrado.' };
  }

  const pointerEvents = (el, types) => {
    const rect = el.getBoundingClientRect();
    const init = { bubbles: true, cancelable: true, view: window, clientX: rect.left + rect.width / 2, clientY: rect.top + rect.height / 2, button: 0 };
    for (const type of types) el.dispatchEvent(type.startsWith('pointer') ? new PointerEvent(type, { ...init, pointerType: 'mouse', isPrimary: true }) : new MouseEvent(type, init));
  };

  function inspect({ ref } = {}) {
    const el = byRef(ref);
    if (!el) return { error: 'Elemento não encontrado: leia a página de novo.' };
    const form = el.closest('form');
    const type = (el.type || '').toLowerCase();
    return {
      origin: location.origin,
      kind: kindOf(el), label: labelOf(el), text: clip(el.innerText || el.value || '', 120),
      href: el.tagName === 'A' ? el.href : '',
      isSubmit: Boolean(form) && (type === 'submit' || (el.tagName === 'BUTTON' && (type === '' || type === 'submit')) || (el.tagName === 'INPUT' && type === 'image')),
      sensitiveField: isSensitiveField(el), isFile: el instanceof HTMLInputElement && type === 'file',
      inForm: Boolean(form), formAction: form ? clip(form.getAttribute('action') || '', 120) : ''
    };
  }

  function click({ ref, double = false } = {}) {
    const el = byRef(ref);
    if (!el) return { error: 'Elemento não encontrado: leia a página de novo (read_page).' };
    if (el.disabled || el.getAttribute('aria-disabled') === 'true') return { error: 'O elemento está desabilitado.' };
    el.scrollIntoView({ block: 'center', inline: 'center' });
    pointerEvents(el, ['pointerover', 'mouseover', 'pointerdown', 'mousedown']);
    el.focus?.({ preventScroll: true });
    pointerEvents(el, ['pointerup', 'mouseup']);
    el.click();
    if (double) { el.click(); pointerEvents(el, ['dblclick']); }
    return { text: `Cliquei em ${clip(labelOf(el), 60) || kindOf(el)}. URL agora: ${location.href}` };
  }

  const setNative = (el, value) => {
    const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
    const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
    if (setter) setter.call(el, value); else el.value = value;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  };
  const keyEvent = (el, key, type) => el.dispatchEvent(new KeyboardEvent(type, { key, code: key.length === 1 ? `Key${key.toUpperCase()}` : key, bubbles: true, cancelable: true, composed: true }));
  const pressEnter = el => {
    keyEvent(el, 'Enter', 'keydown'); keyEvent(el, 'Enter', 'keypress'); keyEvent(el, 'Enter', 'keyup');
    const form = el.closest('form');
    if (form && el instanceof HTMLInputElement) { try { form.requestSubmit(); } catch { /* sem botão de envio */ } }
  };

  function type({ ref, text = '', clear = true, submit = false } = {}) {
    const el = byRef(ref);
    if (!el) return { error: 'Elemento não encontrado: leia a página de novo (read_page).' };
    if (isSensitiveField(el)) return { error: 'Campo sensível (senha, cartão, código): peça para a pessoa digitar.', refused: true };
    if (el.disabled || el.readOnly) return { error: 'O campo está desabilitado ou é somente leitura.' };
    el.scrollIntoView({ block: 'center' });
    el.focus();
    if (el.isContentEditable) {
      if (clear) document.execCommand('selectAll', false);
      document.execCommand('insertText', false, String(text));
    } else if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
      setNative(el, clear ? String(text) : el.value + String(text));
    } else return { error: 'Este elemento não aceita texto.' };
    if (submit) pressEnter(el);
    return { text: `Digitei em ${clip(labelOf(el), 50)}.${submit ? ' Enter enviado.' : ''}` };
  }

  function selectOption({ ref, option } = {}) {
    const el = byRef(ref);
    if (!(el instanceof HTMLSelectElement)) return { error: 'Este elemento não é uma lista de opções (select).' };
    const wanted = String(option).toLowerCase().trim();
    const found = [...el.options].find(o => o.value.toLowerCase() === wanted || o.text.toLowerCase().trim() === wanted) || [...el.options].find(o => o.text.toLowerCase().includes(wanted));
    if (!found) return { error: `Opção não encontrada. Disponíveis: ${[...el.options].slice(0, 20).map(o => o.text.trim()).join(' | ')}` };
    setNative(el, found.value);
    return { text: `Escolhi “${clip(found.text, 60)}”.` };
  }

  function fillForm({ fields = [] } = {}) {
    const results = [];
    for (const field of fields.slice(0, 40)) {
      const el = byRef(field.ref);
      if (!el) { results.push(`${field.ref}: não encontrado`); continue; }
      if (el instanceof HTMLInputElement && ['checkbox', 'radio'].includes(el.type)) {
        const want = field.value === true || /^(true|sim|1|on|marcado)$/i.test(String(field.value));
        if (el.checked !== want) el.click();
        results.push(`${field.ref}: ${el.checked ? 'marcado' : 'desmarcado'}`);
      } else if (el instanceof HTMLSelectElement) {
        const r = selectOption({ ref: field.ref, option: String(field.value) });
        results.push(`${field.ref}: ${r.error || r.text}`);
      } else {
        const r = type({ ref: field.ref, text: String(field.value), clear: true });
        results.push(`${field.ref}: ${r.error || 'ok'}`);
      }
    }
    return { text: results.join('\n') };
  }

  function pressKey({ key, ref } = {}) {
    const el = (ref && byRef(ref)) || document.activeElement || document.body;
    if (String(key).toLowerCase() === 'enter') { pressEnter(el); return { text: 'Enter enviado.' }; }
    keyEvent(el, key, 'keydown'); keyEvent(el, key, 'keypress'); keyEvent(el, key, 'keyup');
    return { text: `Tecla ${key} enviada.` };
  }

  function scroll({ direction = 'down', ref } = {}) {
    if (ref) { const el = byRef(ref); if (!el) return { error: 'Elemento não encontrado.' }; el.scrollIntoView({ block: 'center' }); return { text: 'Elemento à vista.' }; }
    const amount = Math.round(window.innerHeight * 0.85);
    if (direction === 'top') window.scrollTo({ top: 0 });
    else if (direction === 'bottom') window.scrollTo({ top: document.documentElement.scrollHeight });
    else window.scrollBy({ top: direction === 'up' ? -amount : amount });
    return { text: `Rolei. Posição ${Math.round(window.scrollY)} de ${document.documentElement.scrollHeight}.` };
  }

  function extractTable({ ref, maxRows = 200 } = {}) {
    const limit = Math.min(500, Math.max(5, Number(maxRows) || 200));
    let tables = [];
    if (ref) { const el = byRef(ref); if (!el) return { error: 'Elemento não encontrado.' }; tables = [el.closest('table, [role=table], [role=grid]') || el]; }
    else tables = [...document.querySelectorAll('table, [role=table], [role=grid]')].filter(visible).slice(0, 6);
    if (!tables.length) return { text: 'Não há tabelas visíveis nesta página.' };
    const out = tables.map((table, i) => {
      const rows = table.tagName === 'TABLE' ? [...table.rows] : [...table.querySelectorAll('[role=row]')];
      const lines = rows.slice(0, limit).map(row => [...(row.cells || row.querySelectorAll('[role=cell], [role=gridcell], [role=columnheader], [role=rowheader]'))].map(c => clip(c.innerText, 80)).join('\t'));
      return `Tabela ${i + 1} (${rows.length} linhas${rows.length > limit ? `, mostrando ${limit}` : ''}):\n${lines.join('\n')}`;
    });
    return { text: out.join('\n\n') };
  }

  async function waitFor({ ms = 1000, text } = {}) {
    const limit = Math.min(10000, Math.max(100, Number(ms) || 1000));
    if (!text) { await new Promise(r => setTimeout(r, limit)); return { text: `Esperei ${limit} ms.` }; }
    const needle = String(text).toLowerCase();
    const end = Date.now() + limit;
    while (Date.now() < end) {
      if ((document.body.innerText || '').toLowerCase().includes(needle)) return { text: 'O texto apareceu.' };
      await new Promise(r => setTimeout(r, 250));
    }
    return { text: 'O texto não apareceu no tempo dado.' };
  }

  function attachFile({ ref, name, type: mime, b64 } = {}) {
    let el = byRef(ref);
    if (el && !(el instanceof HTMLInputElement && el.type === 'file')) {
      const label = el.closest('label')?.querySelector('input[type=file]') || (el.getAttribute('for') && document.getElementById(el.getAttribute('for')));
      el = label || el.closest('form, div, section')?.querySelector('input[type=file]') || document.querySelector('input[type=file]');
    }
    if (!(el instanceof HTMLInputElement) || el.type !== 'file') return { error: 'Não achei um campo de arquivo ligado a esse elemento.' };
    const bytes = Uint8Array.from(atob(b64), c => c.charCodeAt(0));
    const transfer = new DataTransfer();
    transfer.items.add(new File([bytes], name, { type: mime || 'application/octet-stream' }));
    el.files = transfer.files;
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
    return { text: `Anexei “${name}” ao campo de arquivo.` };
  }

  window.__caziaAgent = { snapshot, getText, find, inspect, click, type, selectOption, fillForm, pressKey, scroll, extractTable, waitFor, attachFile };
})();
