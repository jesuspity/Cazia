// Só mostra os avisos de "resposta pronta" em celulares, onde a página não pode criar o aviso sozinha.
// Não guarda nada e não mexe nos pedidos da página (não há "fetch" aqui).
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));
self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil((async () => {
    const [page] = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (page) { page.postMessage({ type: 'cazia-open-chat', chatId: event.notification.data?.chatId || '' }); return page.focus(); }
    return self.clients.openWindow('./');
  })());
});
