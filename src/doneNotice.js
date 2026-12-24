// Som e aviso quando a resposta termina (ou quando a Cazia pede permissão). As escolhas ficam neste navegador.
import { storage, store } from './common.jsx';

export const noticePrefs = () => ({ sound: storage('cazia-notice-sound', '1') === '1', always: storage('cazia-notice-always', '0') === '1', popup: storage('cazia-notice-popup', '0') === '1' });
export const setNoticePref = (key, on) => store(`cazia-notice-${key}`, on ? '1' : '0');

// ---------- Som ----------
let audio = null;
/** O navegador só libera som depois de um toque ou clique: chamado ao enviar a mensagem. */
export function unlockSound() {
  if (!noticePrefs().sound) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    audio ||= new Ctx();
    if (audio.state === 'suspended') audio.resume().catch(() => {});
  } catch { /* sem som neste navegador */ }
}
const TUNES = { done: [[659, 0], [880, 0.13]], ask: [[587, 0], [587, 0.2]], error: [[440, 0], [330, 0.16]] };
export function playSound(kind = 'done') {
  unlockSound();
  if (!audio) return false;
  const start = audio.currentTime + 0.02;
  for (const [frequency, delay] of TUNES[kind] || TUNES.done) {
    const tone = audio.createOscillator(); const volume = audio.createGain();
    tone.type = 'sine'; tone.frequency.value = frequency;
    volume.gain.setValueAtTime(0.0001, start + delay);
    volume.gain.exponentialRampToValueAtTime(0.16, start + delay + 0.02);
    volume.gain.exponentialRampToValueAtTime(0.0001, start + delay + 0.34);
    tone.connect(volume).connect(audio.destination);
    tone.start(start + delay); tone.stop(start + delay + 0.36);
  }
  return true;
}

// ---------- Aviso do sistema ----------
export const popupSupported = () => 'Notification' in window && window.isSecureContext;
const registerWorker = () => ('serviceWorker' in navigator ? navigator.serviceWorker.register('./avisos-sw.js').catch(() => null) : Promise.resolve(null));
/** Pede a permissão do navegador. Devolve 'granted', 'denied', 'default' ou 'unsupported'. */
export async function enablePopup() {
  if (!popupSupported()) return 'unsupported';
  const answer = Notification.permission === 'default' ? await Notification.requestPermission() : Notification.permission;
  if (answer === 'granted') await registerWorker();
  return answer;
}
export async function showPopup(body, { chatId = '', onOpen } = {}) {
  if (!popupSupported() || Notification.permission !== 'granted') return false;
  const options = { body, tag: `cazia-${chatId || 'aviso'}`, icon: './icon-192.png', data: { chatId } };
  try {
    const popup = new Notification('Cazia', options);
    popup.onclick = () => { window.focus(); popup.close(); onOpen?.(); };
    return true;
  } catch { /* celular: só pelo service worker */ }
  try { const worker = await navigator.serviceWorker.getRegistration('./') || await registerWorker(); await worker.showNotification('Cazia', options); return true; } catch { return false; }
}

// ---------- Título da aba ----------
let plainTitle = '';
function markTitle(text) {
  plainTitle ||= document.title;
  document.title = `${text} · ${plainTitle}`;
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (!document.hidden && plainTitle) { document.title = plainTitle; plainTitle = ''; } });

/**
 * Avisa conforme as escolhas da pessoa. kind: done, ask ou error; watching: a conversa está aberta na tela.
 * O texto nunca traz o conteúdo da resposta, só o título da conversa.
 */
export function announce(kind, body, { chatId, watching, onOpen, silent = false } = {}) {
  const prefs = noticePrefs();
  const seeing = watching && !document.hidden && document.hasFocus();
  if (prefs.sound && !silent && (prefs.always || !seeing || kind === 'ask')) playSound(kind);
  if (document.hidden) markTitle(kind === 'ask' ? 'Precisa de você' : kind === 'error' ? 'Falhou' : 'Resposta pronta');
  if (!seeing && prefs.popup) showPopup(body, { chatId, onOpen });
}
