// Kit de design da Cazia para páginas HTML (artefato "html"): estilos prontos com prefixo cz- e ícones.
// O modelo monta a página com estas peças em vez de inventar CSS do zero, como nos artefatos do Claude.
// O kit só entra quando a página usa alguma classe cz- ou data-icon; vai junto no HTML baixado.
import { KIT_ICONS } from './kitIcons.js';

export const KIT_CSS = `
:root{--cz-accent:#2f5bd3;--cz-accent-2:#0f9f9a;--cz-ink:#172033;--cz-muted:#5d6677;--cz-line:#e2e6ee;--cz-bg:#f5f7fb;--cz-surface:#fff;--cz-soft:#edf2fd;--cz-good:#15803d;--cz-bad:#c62828;--cz-warn:#b45309;--cz-radius:14px;--cz-shadow:0 1px 2px rgba(16,24,40,.05),0 6px 20px rgba(16,24,40,.06);--cz-font:Inter,"Segoe UI",system-ui,-apple-system,"Helvetica Neue",Arial,sans-serif;--cz-serif:"Iowan Old Style","Palatino Linotype",Georgia,serif}
[data-cz-tema=verde]{--cz-accent:#15803d;--cz-accent-2:#0e7490;--cz-soft:#e9f6ee}
[data-cz-tema=vinho]{--cz-accent:#9f1239;--cz-accent-2:#b45309;--cz-soft:#fbecef}
[data-cz-tema=laranja]{--cz-accent:#c2410c;--cz-accent-2:#0f766e;--cz-soft:#fdf0e7}
[data-cz-tema=roxo]{--cz-accent:#6d28d9;--cz-accent-2:#0e7490;--cz-soft:#f1ecfd}
[data-cz-tema=grafite]{--cz-accent:#334155;--cz-accent-2:#0f766e;--cz-soft:#eef1f5}
[data-cz-tema=oceano]{--cz-accent:#0e7490;--cz-accent-2:#2f5bd3;--cz-soft:#e6f4f7}
[data-cz-modo=escuro]{--cz-ink:#e8ecf3;--cz-muted:#a3acbd;--cz-line:#2c3444;--cz-bg:#0f141d;--cz-surface:#171e2a;--cz-soft:#1d2738;--cz-shadow:0 1px 2px rgba(0,0,0,.3),0 8px 24px rgba(0,0,0,.25)}
.cz{margin:0;font-family:var(--cz-font);color:var(--cz-ink);background:var(--cz-bg);line-height:1.55;-webkit-font-smoothing:antialiased;font-size:16px}
.cz *,.cz *::before,.cz *::after{box-sizing:border-box}
.cz h1,.cz h2,.cz h3,.cz h4{line-height:1.2;margin:0 0 .5em;letter-spacing:-.01em}
.cz p{margin:0 0 .8em}
.cz a{color:var(--cz-accent)}
.cz-page{max-width:1120px;margin:0 auto;padding:48px 28px 56px}
.cz-narrow{max-width:760px}
.cz-hero{padding:8px 0 28px}
.cz-hero.cz-band{background:var(--cz-accent);color:#fff;border-radius:calc(var(--cz-radius) + 6px);padding:44px 40px;background-image:radial-gradient(circle at 92% 10%,rgba(255,255,255,.16),transparent 45%)}
.cz-hero.cz-band .cz-lead,.cz-hero.cz-band .cz-eyebrow{color:rgba(255,255,255,.86)}
.cz-eyebrow{font-size:.78rem;font-weight:700;letter-spacing:.12em;text-transform:uppercase;color:var(--cz-accent);margin-bottom:10px}
.cz-title{font-size:clamp(2rem,4.2vw,3.1rem);font-weight:780;letter-spacing:-.025em;line-height:1.08;margin:0 0 14px}
.cz-lead{font-size:1.15rem;color:var(--cz-muted);max-width:62ch;margin:0}
.cz-section{margin-top:44px}
.cz-h2{font-size:1.45rem;font-weight:740;display:flex;align-items:center;gap:10px;margin-bottom:16px}
.cz-h2::before{content:"";width:6px;height:1.1em;border-radius:3px;background:var(--cz-accent)}
.cz-grid{display:grid;gap:18px;grid-template-columns:repeat(auto-fit,minmax(220px,1fr))}
.cz-cols-2{grid-template-columns:repeat(2,minmax(0,1fr))}.cz-cols-3{grid-template-columns:repeat(3,minmax(0,1fr))}.cz-cols-4{grid-template-columns:repeat(4,minmax(0,1fr))}
.cz-span-2{grid-column:span 2}
.cz-card{background:var(--cz-surface);border:1px solid var(--cz-line);border-radius:var(--cz-radius);padding:22px;box-shadow:var(--cz-shadow);break-inside:avoid}
.cz-card h3{font-size:1.08rem;font-weight:700;margin-bottom:6px}
.cz-card p:last-child{margin-bottom:0}
.cz-card.cz-accent{border-top:4px solid var(--cz-accent)}
.cz-card.cz-fill{background:var(--cz-accent);color:#fff;border-color:transparent}
.cz-card.cz-fill .cz-muted,.cz-card.cz-fill .cz-kpi-label{color:rgba(255,255,255,.82)}.cz-card.cz-fill .cz-kpi-value{color:#fff}
.cz-card.cz-good{border-left:4px solid var(--cz-good)}.cz-card.cz-bad{border-left:4px solid var(--cz-bad)}.cz-card.cz-warn{border-left:4px solid var(--cz-warn)}
.cz-icon{display:inline-flex;align-items:center;justify-content:center;width:44px;height:44px;border-radius:12px;background:var(--cz-soft);color:var(--cz-accent);font-size:22px;margin-bottom:12px;flex:none}
.cz-icon.cz-sm{width:32px;height:32px;font-size:16px;border-radius:9px;margin:0}
[data-icon]{display:inline-flex;line-height:0;vertical-align:-.125em}
.cz-kpi-value{font-size:2.5rem;font-weight:800;letter-spacing:-.03em;line-height:1;color:var(--cz-accent);font-variant-numeric:tabular-nums}
.cz-kpi-label{font-weight:650;margin-top:8px}
.cz-kpi-note{font-size:.88rem;color:var(--cz-muted);margin-top:4px}
.cz-delta{display:inline-flex;align-items:center;gap:4px;font-size:.85rem;font-weight:700;padding:2px 8px;border-radius:999px;margin-top:10px}
.cz-up{color:var(--cz-good);background:color-mix(in srgb,var(--cz-good) 12%,transparent)}.cz-down{color:var(--cz-bad);background:color-mix(in srgb,var(--cz-bad) 12%,transparent)}
.cz-badge{display:inline-block;font-size:.75rem;font-weight:700;padding:3px 10px;border-radius:999px;background:var(--cz-soft);color:var(--cz-accent);letter-spacing:.02em}
.cz-muted{color:var(--cz-muted)}.cz-small{font-size:.88rem}.cz-center{text-align:center}.cz-num{font-variant-numeric:tabular-nums}
.cz-row{display:flex;gap:14px;align-items:flex-start}.cz-row>.cz-grow{flex:1;min-width:0}
.cz-list{list-style:none;padding:0;margin:0;display:grid;gap:10px}
.cz-list li{display:flex;gap:10px;align-items:flex-start}.cz-list li>[data-icon]{color:var(--cz-accent);margin-top:.2em}
.cz-steps{list-style:none;padding:0;margin:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:18px;counter-reset:cz-step}
.cz-steps>li{position:relative;counter-increment:cz-step;padding-top:54px}
.cz-steps>li::before{content:counter(cz-step);position:absolute;top:0;left:0;width:40px;height:40px;border-radius:50%;background:var(--cz-accent);color:#fff;font-weight:800;display:flex;align-items:center;justify-content:center;box-shadow:0 0 0 6px var(--cz-soft)}
.cz-steps>li::after{content:"";position:absolute;top:19px;left:52px;right:-12px;height:2px;background:var(--cz-line)}
.cz-steps>li:last-child::after{display:none}
.cz-steps h3,.cz-timeline h3{font-size:1.02rem;font-weight:700;margin-bottom:4px}
.cz-timeline{list-style:none;margin:0;padding:0 0 0 28px;position:relative}
.cz-timeline::before{content:"";position:absolute;left:8px;top:6px;bottom:6px;width:2px;background:var(--cz-line)}
.cz-timeline>li{position:relative;padding-bottom:22px}
.cz-timeline>li::before{content:"";position:absolute;left:-26px;top:5px;width:14px;height:14px;border-radius:50%;background:var(--cz-surface);border:3px solid var(--cz-accent)}
.cz-when{font-size:.8rem;font-weight:750;color:var(--cz-accent);text-transform:uppercase;letter-spacing:.06em}
.cz-callout{display:flex;gap:12px;padding:16px 18px;border-radius:12px;background:var(--cz-soft);border-left:4px solid var(--cz-accent)}
.cz-callout.cz-warn{background:color-mix(in srgb,var(--cz-warn) 10%,var(--cz-surface));border-color:var(--cz-warn)}
.cz-callout.cz-ok{background:color-mix(in srgb,var(--cz-good) 10%,var(--cz-surface));border-color:var(--cz-good)}
.cz-callout.cz-danger{background:color-mix(in srgb,var(--cz-bad) 10%,var(--cz-surface));border-color:var(--cz-bad)}
.cz-quote{font-family:var(--cz-serif);font-size:1.5rem;line-height:1.35;padding:6px 0 6px 22px;border-left:4px solid var(--cz-accent);margin:0}
.cz-quote cite{display:block;font-family:var(--cz-font);font-size:.9rem;font-style:normal;color:var(--cz-muted);margin-top:10px}
.cz-table{width:100%;border-collapse:separate;border-spacing:0;background:var(--cz-surface);border:1px solid var(--cz-line);border-radius:var(--cz-radius);overflow:hidden;font-variant-numeric:tabular-nums}
.cz-table th{background:var(--cz-soft);text-align:left;font-size:.82rem;text-transform:uppercase;letter-spacing:.05em;color:var(--cz-muted);padding:11px 14px}
.cz-table td{padding:11px 14px;border-top:1px solid var(--cz-line)}
.cz-table tr:hover td{background:color-mix(in srgb,var(--cz-soft) 50%,transparent)}
.cz-bars{display:grid;gap:12px}
.cz-bar{display:grid;grid-template-columns:minmax(90px,30%) 1fr auto;gap:12px;align-items:center}
.cz-bar>span:first-child{font-weight:600;font-size:.93rem}
.cz-track{height:12px;border-radius:999px;background:var(--cz-soft);overflow:hidden}
.cz-track>i{display:block;height:100%;width:var(--v,50%);border-radius:inherit;background:var(--cz-accent)}
.cz-bar.cz-hl .cz-track>i{background:var(--cz-accent-2)}
.cz-bar>b{font-variant-numeric:tabular-nums;min-width:3.5em;text-align:right}
.cz-pyramid{display:grid;gap:6px;justify-items:center}
.cz-pyramid>div{background:var(--cz-accent);color:#fff;text-align:center;padding:12px 16px;border-radius:8px;font-weight:650}
.cz-pyramid>div:nth-child(1){width:34%}.cz-pyramid>div:nth-child(2){width:52%;opacity:.92}.cz-pyramid>div:nth-child(3){width:70%;opacity:.84}.cz-pyramid>div:nth-child(4){width:86%;opacity:.76}.cz-pyramid>div:nth-child(5){width:100%;opacity:.68}
.cz-matrix{display:grid;grid-template-columns:repeat(2,1fr);gap:10px;position:relative;padding:0 0 28px 28px}
.cz-matrix>div{min-height:130px;border-radius:12px;padding:16px;background:var(--cz-soft)}
.cz-matrix>div:nth-child(2){background:color-mix(in srgb,var(--cz-accent) 16%,var(--cz-surface))}
.cz-axis-x,.cz-axis-y{position:absolute;font-size:.78rem;font-weight:700;color:var(--cz-muted);text-transform:uppercase;letter-spacing:.06em;background:none!important;min-height:0!important;padding:0!important}
.cz-axis-x{bottom:0;left:28px;right:0;text-align:center}.cz-axis-y{left:0;top:0;bottom:28px;writing-mode:vertical-rl;transform:rotate(180deg);text-align:center}
.cz-split{display:grid;grid-template-columns:1.1fr .9fr;gap:32px;align-items:center}
.cz-divider{height:1px;background:var(--cz-line);margin:36px 0;border:0}
.cz-source{margin-top:40px;padding-top:14px;border-top:1px solid var(--cz-line);font-size:.82rem;color:var(--cz-muted)}
.cz-btn{display:inline-flex;align-items:center;gap:8px;font:inherit;font-weight:650;padding:10px 16px;border-radius:10px;border:1px solid var(--cz-accent);background:var(--cz-accent);color:#fff;cursor:pointer}
.cz-btn.cz-ghost{background:transparent;color:var(--cz-accent)}
.cz-btn:hover{filter:brightness(1.08)}
.cz-field{display:grid;gap:6px;font-size:.9rem;font-weight:600}
.cz-field input,.cz-field select,.cz-field textarea{font:inherit;font-weight:400;padding:9px 12px;border:1px solid var(--cz-line);border-radius:10px;background:var(--cz-surface);color:var(--cz-ink)}
.cz-field input[type=range]{padding:0;accent-color:var(--cz-accent)}
.cz-chart{position:relative;height:320px}
@media (max-width:760px){.cz-page{padding:28px 16px}.cz-cols-2,.cz-cols-3,.cz-cols-4,.cz-split{grid-template-columns:1fr}.cz-span-2{grid-column:auto}.cz-hero.cz-band{padding:30px 22px}.cz-steps>li::after{display:none}.cz-bar{grid-template-columns:1fr auto}.cz-bar>.cz-track{grid-column:1/-1;grid-row:2}}
.cz-wide{max-width:1500px}
.cz-board{display:grid;gap:18px;grid-template-columns:repeat(3,minmax(0,1fr));align-items:start}.cz-board.cz-b2{grid-template-columns:repeat(2,minmax(0,1fr))}
.cz-panel{display:grid;gap:12px;background:var(--cz-soft);border-radius:calc(var(--cz-radius) + 4px);padding:12px 12px 16px;break-inside:avoid}
.cz-banner{display:flex;align-items:center;gap:10px;background:var(--cz-accent);color:#fff;border-radius:999px;padding:7px 20px 7px 7px;font-weight:760;font-size:1.02rem;line-height:1.2}
.cz-banner>.cz-icon{width:38px;height:38px;margin:0;border-radius:50%;background:#fff}.cz-banner.cz-alt{background:var(--cz-accent-2)}
.cz-item{display:flex;gap:12px;align-items:flex-start;background:var(--cz-surface);border:1px solid var(--cz-line);border-radius:var(--cz-radius);padding:12px 14px}
.cz-item>div{min-width:0}.cz-item h3{font-size:.98rem;font-weight:700;margin:0 0 3px}.cz-item p{font-size:.9rem;color:var(--cz-muted);margin:0}
.cz-panel .cz-bar{grid-template-columns:minmax(0,36%) 1fr auto;gap:10px}.cz-panel .cz-bar>span:first-child{overflow-wrap:anywhere;font-size:.86rem}
.cz-illus{display:flex;align-items:center;justify-content:center;background:var(--cz-surface);border:1px solid var(--cz-line);border-radius:var(--cz-radius);padding:10px}.cz-illus svg{width:100%;height:auto;max-height:200px}
@media(max-width:820px){.cz-board,.cz-board.cz-b2{grid-template-columns:1fr}}
.cz-phase{display:flex;align-items:center;gap:10px;padding:12px 44px 12px 20px;color:#fff;font-weight:760;background:linear-gradient(90deg,var(--cz-accent),var(--cz-accent-2));clip-path:polygon(0 0,calc(100% - 28px) 0,100% 50%,calc(100% - 28px) 100%,0 100%);margin:6px 0 14px}
.cz-flow{list-style:none;margin:0;padding:0;display:grid;grid-auto-flow:column;grid-auto-columns:1fr;gap:6px}
.cz-flow>li{position:relative;padding:14px 22px 14px 26px;background:var(--cz-soft);clip-path:polygon(0 0,calc(100% - 18px) 0,100% 50%,calc(100% - 18px) 100%,0 100%,18px 50%);text-align:center}
.cz-flow>li:first-child{clip-path:polygon(0 0,calc(100% - 18px) 0,100% 50%,calc(100% - 18px) 100%,0 100%)}
.cz-flow h3{font-size:.95rem;margin:0 0 3px}.cz-flow p{font-size:.84rem;color:var(--cz-muted);margin:0}
.cz-decision{display:grid;gap:12px;grid-template-columns:1fr 1fr}
.cz-decision>div{border:3px solid var(--cz-good);border-radius:var(--cz-radius);padding:12px 14px;background:var(--cz-surface)}
.cz-decision>div.cz-no{border-color:var(--cz-warn)}
.cz-decision b{display:block;font-size:1.5rem;font-weight:800;letter-spacing:-.02em;color:var(--cz-good)}.cz-decision .cz-no b{color:var(--cz-warn)}
.cz-decision p{margin:4px 0 0;font-size:.9rem}
.cz-status{display:inline-flex;align-items:center;justify-content:center;width:26px;height:26px;border-radius:50%;color:#fff;background:var(--cz-good);flex:none}
.cz-status.cz-alert{background:var(--cz-warn)}.cz-status.cz-fail{background:var(--cz-bad)}
.cz-table td .cz-status{vertical-align:middle;margin-right:8px}
@media(max-width:820px){.cz-flow{grid-auto-flow:row}.cz-decision{grid-template-columns:1fr}}
@media print{.cz{background:#fff}.cz-card,.cz-callout,.cz-steps>li,.cz-timeline>li{break-inside:avoid}.cz *{-webkit-print-color-adjust:exact;print-color-adjust:exact}}
`.trim();

const ICON_SCRIPT = `(function(){var I=${JSON.stringify(KIT_ICONS)};function draw(root){(root||document).querySelectorAll('[data-icon]').forEach(function(el){if(el.querySelector('svg'))return;var s=I[String(el.getAttribute('data-icon')).trim().toLowerCase()];if(!s)return;el.innerHTML='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" width="1em" height="1em" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">'+s+'</svg>';});}window.czIcons=draw;if(document.readyState==='loading')document.addEventListener('DOMContentLoaded',function(){draw();});else draw();})();`;

/** A página usa o kit? (classes cz- ou ícones data-icon) */
export function usesKit(html) {
  return /class\s*=\s*["'][^"']*\bcz(?:-[\w-]+)?\b|data-icon\s*=|data-cz-/i.test(String(html || ''));
}

/** Trecho a colocar no <head>: estilos (antes dos da página, que podem sobrescrever) e ícones. */
export function kitHead() {
  return `<style data-casa-kit>${KIT_CSS}</style><script data-casa-kit>${ICON_SCRIPT}</script>`;
}

/** Insere o kit logo depois de <head> (ou no começo), se a página o usa e ainda não o tem. */
export function withKit(html) {
  const source = String(html || '');
  if (!usesKit(source) || source.includes('data-casa-kit')) return source;
  const head = kitHead();
  for (const re of [/<head[^>]*>/i, /<html[^>]*>/i]) {
    const m = re.exec(source);
    if (m) return source.slice(0, m.index + m[0].length) + head + source.slice(m.index + m[0].length);
  }
  const doctype = /<!doctype[^>]*>/i.exec(source);
  if (doctype) return source.slice(0, doctype.index + doctype[0].length) + head + source.slice(doctype.index + doctype[0].length);
  return head + source;
}

/** Nomes dos ícones disponíveis (para o prompt e os testes). */
export const KIT_ICON_NAMES = Object.keys(KIT_ICONS);
