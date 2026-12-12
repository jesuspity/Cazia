// Respostas faladas. Motores:
//  - "gemini": vozes neurais do Google (30 vozes, com estilo de fala), geradas pelo servidor;
//  - "api": provedor por API escolhido pelo administrador (OpenAI e compatíveis);
//  - "mac": vozes do Mac onde o Casa GPT roda (sem internet), tocadas em qualquer aparelho;
//  - "browser": voz do próprio navegador/sistema (nada sai do aparelho). Escolhe a melhor voz em português.
import { api, apiBlob } from './api.js';

export const speechSupported = typeof window !== 'undefined' && 'speechSynthesis' in window && typeof SpeechSynthesisUtterance !== 'undefined';

const PREFS_KEY = 'casa-gpt-tts';
const DEFAULTS = { engine: 'auto', voice: '', rate: 1, style: 'natural', voices: {} };
export function getVoicePrefs() {
  let prefs;
  try { prefs = { ...DEFAULTS, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; } catch { prefs = { ...DEFAULTS }; }
  if (prefs.engine === 'neural') prefs.engine = 'api'; // nome antigo
  prefs.voices = prefs.voices && typeof prefs.voices === 'object' ? prefs.voices : {};
  return prefs;
}
export function setVoicePrefs(patch) {
  const next = { ...getVoicePrefs(), ...patch };
  try { localStorage.setItem(PREFS_KEY, JSON.stringify(next)); } catch { /* sem armazenamento */ }
  return next;
}

let catalog = null; // { engines: [{ id, name, ready, voices, styles }], styles, auto }
export async function loadVoiceCatalog(force = false) {
  if (catalog && !force) return catalog;
  try { catalog = await api('/tts/voices'); } catch { catalog = { engines: [], styles: [], auto: 'browser' }; }
  return catalog;
}
/** Compatibilidade: diz se há alguma voz do servidor pronta. */
export async function loadNeuralStatus(force = false) {
  const c = await loadVoiceCatalog(force);
  const engine = c.engines.find(e => e.id === c.auto);
  return { ready: Boolean(engine?.ready), provider: engine?.name || '', reason: engine ? '' : 'Nenhuma voz neural disponível.' };
}
/** Motor que será usado de fato. */
export function activeEngine(prefs = getVoicePrefs()) {
  const wanted = prefs.engine === 'auto' ? (catalog?.auto || 'browser') : prefs.engine;
  if (wanted === 'browser') return 'browser';
  return catalog?.engines?.find(e => e.id === wanted && e.ready) ? wanted : 'browser';
}

/** Tira da resposta o que não se lê em voz alta: código, artefatos, links, tabelas e símbolos de Markdown. */
export function cleanForSpeech(markdown) {
  let text = String(markdown || '');
  text = text.replace(/(`{3,}|~{3,})\s*artefato[\s\S]*?(?:\1|$)/gi, (block) => {
    const title = /titulo:\s*(.+)/i.exec(block)?.[1]?.trim();
    return ` Criei um artefato${title ? `: ${title}` : ''}. `;
  });
  text = text.replace(/(`{3,}|~{3,})[^\n]*\n[\s\S]*?(?:\1|$)/g, ' (bloco de código omitido). ');
  text = text.replace(/\$\$[\s\S]*?\$\$|\\\[[\s\S]*?\\\]/g, ' (fórmula). ');
  text = text.replace(/!\[([^\]]*)\]\([^)]*\)/g, ' $1 ');
  text = text.replace(/\[([^\]]+)\]\([^)]*\)/g, '$1');
  text = text.replace(/https?:\/\/\S+/g, ' (link) ');
  text = text.replace(/^\s*\|.*\|\s*$/gm, ' ');
  text = text.replace(/^\s{0,3}#{1,6}\s*/gm, '').replace(/^\s*[-*+]\s+/gm, '').replace(/^\s*(\d+)[.)]\s+/gm, '$1. ');
  text = text.replace(/[*_`>#~]/g, '').replace(/\[\d+\]/g, '');
  return text.replace(/\s*\n\s*/g, '. ').replace(/\.\s*\./g, '.').replace(/\s{2,}/g, ' ').trim();
}

/** Divide em frases e junta até o limite (o Chrome corta falas longas; a API tem limite de tamanho). */
export function splitSpeech(text, limit = 220) {
  const sentences = text.match(/[^.!?;:]+[.!?;:]?\s*/g) || [text];
  return sentences.reduce((acc, sentence) => {
    const last = acc[acc.length - 1];
    if (last && last.length + sentence.length < limit) acc[acc.length - 1] = last + sentence; else acc.push(sentence);
    return acc;
  }, []).map(p => p.trim()).filter(Boolean);
}

// ---------- Voz do navegador ----------
function voiceScore(voice) {
  const name = `${voice.name} ${voice.voiceURI}`.toLowerCase();
  let score = /^pt-br/i.test(voice.lang) ? 100 : /^pt/i.test(voice.lang) ? 60 : 0;
  if (!score) return -1;
  if (/neural|natural|online/.test(name)) score += 40;        // Microsoft Edge (vozes naturais)
  if (/premium|enhanced|aprimorad/.test(name)) score += 35;   // macOS/iOS (baixe em Ajustes → Acessibilidade → Conteúdo falado)
  if (/google/.test(name)) score += 25;
  if (/luciana|francisca|antonio|thalita|felipe|fernanda|joana|camila/.test(name)) score += 8;
  if (/compact|espeak|robot/.test(name)) score -= 30;
  if (!voice.localService) score += 3;
  return score;
}
export function listBrowserVoices() {
  if (!speechSupported) return [];
  return window.speechSynthesis.getVoices().map(v => ({ name: v.name, lang: v.lang, score: voiceScore(v), local: v.localService })).filter(v => v.score >= 0).sort((a, b) => b.score - a.score);
}
function pickVoice() {
  const voices = window.speechSynthesis.getVoices();
  const saved = getVoicePrefs().voice;
  return voices.find(v => v.name === saved) || voices.map(v => [v, voiceScore(v)]).filter(([, s]) => s >= 0).sort((a, b) => b[1] - a[1])[0]?.[0] || null;
}

let token = 0;
let currentAudio = null;
export function isSpeaking() { return Boolean(currentAudio) || (speechSupported && (window.speechSynthesis.speaking || window.speechSynthesis.pending)); }
export function stopSpeaking() {
  token += 1;
  if (currentAudio) { currentAudio.pause(); currentAudio.src = ''; currentAudio = null; }
  if (speechSupported) window.speechSynthesis.cancel();
}

function speakBrowser(text, { onEnd, rate }) {
  if (!speechSupported) { onEnd?.(false); return false; }
  const mine = token;
  const parts = splitSpeech(text);
  const voice = pickVoice();
  parts.forEach((part, index) => {
    const utterance = new SpeechSynthesisUtterance(part);
    utterance.lang = voice?.lang || 'pt-BR';
    if (voice) utterance.voice = voice;
    utterance.rate = rate;
    if (index === parts.length - 1) {
      utterance.onend = () => { if (mine === token) onEnd?.(true); };
      utterance.onerror = () => { if (mine === token) onEnd?.(false); };
    }
    window.speechSynthesis.speak(utterance);
  });
  return true;
}

// ---------- Voz neural (servidor) ----------
async function speakNeural(text, { onEnd, rate, onFallback, engine, voice, style }) {
  const mine = token;
  // O primeiro trecho é curto para a voz começar logo; os seguintes são maiores (menos pausas e chamadas).
  const all = splitSpeech(text, 420);
  const parts = all.length && all[0].length > 170 ? [...splitSpeech(all[0], 150), ...all.slice(1)] : all;
  const fetchPart = part => apiBlob('/tts', { json: { text: part, engine, voice, style } }).then(blob => URL.createObjectURL(blob));
  const queue = parts.map((part, i) => (i < 2 ? fetchPart(part) : null)); // pede 2 na frente para não haver pausas
  const urlOf = i => { if (!queue[i]) queue[i] = fetchPart(parts[i]); return queue[i]; };
  // Ao ser interrompida, libera os áudios já baixados.
  const release = () => queue.forEach(p => p?.then(URL.revokeObjectURL, () => {}));
  for (let i = 0; i < parts.length; i += 1) {
    if (mine !== token) { release(); return; }
    let url;
    try { url = await urlOf(i); } catch (error) {
      if (mine !== token) return;
      if (i === 0) { onFallback?.(error.message); speakBrowser(text, { onEnd, rate }); } else onEnd?.(false);
      return;
    }
    if (i + 2 < parts.length) urlOf(i + 2).catch(() => {});
    if (mine !== token) { URL.revokeObjectURL(url); release(); return; }
    const finished = await new Promise(resolve => {
      const audio = new Audio(url);
      audio.playbackRate = rate;
      currentAudio = audio;
      audio.onended = () => resolve(true);
      audio.onerror = () => resolve(false);
      audio.play().catch(() => resolve(false));
    });
    URL.revokeObjectURL(url);
    queue[i] = null;
    if (mine !== token) { release(); return; }
    if (!finished) { release(); currentAudio = null; onEnd?.(false); return; }
  }
  currentAudio = null;
  if (mine === token) onEnd?.(true);
}

/** Fala o texto. onEnd(ok) roda ao terminar ou ao ser interrompido. onFallback(msg) avisa se a voz neural falhou. */
export function speak(markdown, { onEnd, onFallback } = {}) {
  stopSpeaking();
  const text = cleanForSpeech(markdown);
  const prefs = getVoicePrefs();
  if (!text) { onEnd?.(false); return false; }
  const engine = activeEngine(prefs);
  if (engine !== 'browser') { speakNeural(text, { onEnd, rate: prefs.rate, onFallback, engine, voice: prefs.voices[engine] || '', style: prefs.style }); return true; }
  return speakBrowser(text, { onEnd, rate: prefs.rate });
}
