import React from 'react';
import { createRoot } from 'react-dom/client';
import App from './App.jsx';
import '@fontsource/funnel-sans/400.css';
import '@fontsource/funnel-sans/500.css';
import '@fontsource/funnel-sans/600.css';
import '@fontsource/funnel-display/400.css';
import '@fontsource/funnel-display/500.css';
import './styles.css';
import { api, getToken } from './api.js';
import 'katex/dist/katex.min.css';
import 'highlight.js/styles/github-dark.css';

// Erros da interface vão para o registro de erros do servidor (só com login; no máximo um por mensagem a cada minuto).
const reported = new Map();
function report(message, stack) {
  const text = String(message || '').slice(0, 1000);
  if (!text || !getToken() || /ResizeObserver loop|Script error\.?$|AbortError|Failed to fetch|NetworkError|Load failed/i.test(text)) return;
  const now = Date.now();
  if (now - (reported.get(text) || 0) < 60000) return;
  reported.set(text, now);
  api('/errors/client', { method: 'POST', json: { message: text, stack: String(stack || '').slice(0, 3000), page: window.location.pathname } }).catch(() => {});
}
window.addEventListener('error', e => report(e.message, e.error?.stack));
window.addEventListener('unhandledrejection', e => report(e.reason?.message || String(e.reason), e.reason?.stack));
window.casaReportError = report;

// Altura real da tela visível: no iPhone, quando o teclado abre, a página encolhe junto
// e a caixa de mensagem continua à vista (100vh/100dvh não acompanham o teclado no Safari).
function syncAppHeight() {
  const height = window.visualViewport?.height || window.innerHeight;
  document.documentElement.style.setProperty('--app-height', `${Math.round(height)}px`);
  if (window.scrollY) window.scrollTo(0, 0);
}
syncAppHeight();
window.visualViewport?.addEventListener('resize', syncAppHeight);
window.visualViewport?.addEventListener('scroll', syncAppHeight);
window.addEventListener('resize', syncAppHeight);

createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);
