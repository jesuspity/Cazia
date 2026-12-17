// Fundo da extensão (Edge, Chrome, Firefox e Safari): abre o painel da Cazia e cria o menu de contexto.
//  - Edge/Chrome: painel lateral (chrome.sidePanel).
//  - Firefox: barra lateral (sidebarAction).
//  - Safari: sem painel lateral; abre uma janela própria e pequena.
const api = globalThis.browser ?? globalThis.chrome;
const PANEL_URL = 'sidepanel.html';

async function openPanel(tab) {
  if (chrome.sidePanel?.open) {
    try { await chrome.sidePanel.open({ tabId: tab.id }); return; } catch { /* já aberto */ }
    return;
  }
  if (globalThis.browser?.sidebarAction?.open) {
    try { await browser.sidebarAction.open(); } catch { /* sem gesto do usuário */ }
    return;
  }
  // Janela própria (Safari): reaproveita a que já existe.
  const { panelWindow } = await chrome.storage.session.get('panelWindow');
  if (panelWindow) {
    try { await chrome.windows.update(panelWindow, { focused: true }); return; } catch { /* foi fechada */ }
  }
  const win = await chrome.windows.create({ url: chrome.runtime.getURL(PANEL_URL), type: 'popup', width: 430, height: 800 });
  await chrome.storage.session.set({ panelWindow: win.id });
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel?.setPanelBehavior?.({ openPanelOnActionClick: true }).catch(() => {});
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({ id: 'cazia-ask', title: 'Perguntar à Cazia sobre “%s”', contexts: ['selection'] });
    chrome.contextMenus.create({ id: 'cazia-page', title: 'Pedir à Cazia para ajudar nesta página', contexts: ['page'] });
  });
});

// Sem painel lateral nativo (Firefox e Safari), o clique no ícone abre/fecha o painel.
if (!chrome.sidePanel) {
  chrome.action.onClicked.addListener(async tab => {
    if (globalThis.browser?.sidebarAction?.toggle) { try { await browser.sidebarAction.toggle(); } catch { /* ignora */ } return; }
    await openPanel(tab);
  });
}

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const prompt = info.menuItemId === 'cazia-ask'
    ? `Sobre este trecho da página ${tab?.url || ''}:\n\n“${info.selectionText}”\n\n`
    : 'Olhe esta página e me ajude: ';
  await chrome.storage.session.set({ pendingPrompt: { text: prompt, at: Date.now() } });
  await openPanel(tab);
  chrome.runtime.sendMessage({ type: 'pending-prompt' }).catch(() => {});
});
