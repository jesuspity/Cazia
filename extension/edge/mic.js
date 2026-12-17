document.getElementById('go').addEventListener('click', async () => {
  const out = document.getElementById('out');
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    stream.getTracks().forEach(t => t.stop());
    out.textContent = 'Pronto! Feche esta aba e use o botão do microfone no painel da Cazia.';
  } catch {
    out.textContent = 'O microfone foi bloqueado. Libere em edge://settings/content/microphone e tente de novo.';
  }
});
