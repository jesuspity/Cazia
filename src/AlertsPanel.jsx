// Configurações → Avisos: som e aviso quando a resposta termina (vale neste navegador).
import React, { useState } from 'react';
import { BellRing, Volume2 } from 'lucide-react';
import { noticePrefs, setNoticePref, playSound, enablePopup, showPopup, popupSupported } from './doneNotice.js';

export default function AlertsPanel({ notify }) {
  const [prefs, setPrefs] = useState(noticePrefs);
  const set = (key, on) => { setNoticePref(key, on); setPrefs(noticePrefs()); };
  const blocked = popupSupported() && Notification.permission === 'denied';
  async function togglePopup(on) {
    if (!on) return set('popup', false);
    const answer = await enablePopup();
    if (answer === 'granted') { set('popup', true); return showPopup('Pronto. Você será avisado por aqui quando uma resposta terminar.'); }
    set('popup', false);
    return notify(answer === 'unsupported' ? 'Este navegador não mostra avisos do sistema aqui. O som continua funcionando.' : 'O navegador não liberou os avisos. Libere nas configurações do site e tente de novo.');
  }
  return (
    <div className="general-form">
      <div className="agent-settings">
        <div className="agent-settings-head"><strong>Quando a resposta terminar</strong><small>Vale também quando a Cazia para e pede sua permissão. As escolhas ficam só neste navegador; em cada aparelho você escolhe de novo.</small></div>
        <label className="check-line"><input type="checkbox" checked={prefs.sound} onChange={e => { set('sound', e.target.checked); if (e.target.checked) playSound(); }} /><span><strong>Tocar um som</strong><small>Dois toques curtos e baixos.</small></span></label>
        <label className="check-line"><input type="checkbox" checked={prefs.always} disabled={!prefs.sound} onChange={e => set('always', e.target.checked)} /><span><strong>Tocar mesmo com a conversa na tela</strong><small>Desligado, o som só toca quando você está em outra conversa, outra aba ou outro programa.</small></span></label>
        <label className="check-line"><input type="checkbox" checked={prefs.popup} disabled={!popupSupported()} onChange={e => togglePopup(e.target.checked)} /><span><strong>Mostrar um aviso do sistema</strong><small>{!popupSupported() ? 'Este navegador não mostra avisos aqui. No iPhone, adicione a Cazia à Tela de Início e abra por ela.' : blocked ? 'O navegador bloqueou os avisos deste site. Libere nas configurações do site.' : 'Aparece quando você não está vendo a conversa. Mostra só o título da conversa, nunca a resposta.'}</small></span></label>
        <div className="lib-actions">
          <button className="secondary-button" onClick={() => { if (!playSound()) notify('Este navegador não toca som.'); }} disabled={!prefs.sound}><Volume2 size={14} /> Ouvir o som</button>
          <button className="secondary-button" onClick={async () => { if (!await showPopup('Este é um aviso de teste.')) notify('O aviso não apareceu. Confira a permissão do navegador.'); }} disabled={!prefs.popup}><BellRing size={14} /> Ver um aviso</button>
        </div>
      </div>
    </div>
  );
}
