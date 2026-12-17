// Service worker: abre o painel lateral ao clicar no ícone e oferece "Perguntar à Cazia" no menu de contexto.
chrome.runtime.onInstalled.addListener(() => {
  chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: true }).catch(() => {});
  chrome.contextMenus.create({ id: 'cazia-ask', title: 'Perguntar à Cazia sobre “%s”', contexts: ['selection'] });
  chrome.contextMenus.create({ id: 'cazia-page', title: 'Pedir à Cazia para ajudar nesta página', contexts: ['page'] });
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  const prompt = info.menuItemId === 'cazia-ask'
    ? `Sobre este trecho da página ${tab?.url || ''}:\n\n“${info.selectionText}”\n\n`
    : 'Olhe esta página e me ajude: ';
  await chrome.storage.session.set({ pendingPrompt: { text: prompt, at: Date.now() } });
  try { await chrome.sidePanel.open({ tabId: tab.id }); } catch { /* o painel já está aberto */ }
  chrome.runtime.sendMessage({ type: 'pending-prompt' }).catch(() => {});
});
