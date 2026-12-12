// Vozes das respostas faladas. Três motores no servidor (o quarto, a voz do navegador, roda só na interface):
//  - gemini: vozes neurais do Google Gemini (30 vozes, multilíngues, com estilo de fala). Usa a chave do Google AI Studio.
//  - api:    provedor compatível com a OpenAI (POST /audio/speech), escolhido pelo administrador em Configurações → Geral.
//  - mac:    vozes do próprio Mac (comando say), sem internet; servem também para quem acessa pelo celular.
import { execFile } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { getSettings, resolveKey } from './settings.js';

export const MAX_TTS_CHARS = 3500;

// ---------- Google Gemini ----------
export const GEMINI_VOICES = [
  ['Kore', 'Firme', 'f'], ['Aoede', 'Leve', 'f'], ['Sulafat', 'Calorosa', 'f'], ['Leda', 'Jovem', 'f'], ['Zephyr', 'Clara', 'f'],
  ['Achernar', 'Suave', 'f'], ['Callirrhoe', 'Tranquila', 'f'], ['Autonoe', 'Brilhante', 'f'], ['Despina', 'Macia', 'f'], ['Erinome', 'Nítida', 'f'],
  ['Laomedeia', 'Animada', 'f'], ['Gacrux', 'Madura', 'f'], ['Pulcherrima', 'Direta', 'f'], ['Vindemiatrix', 'Gentil', 'f'],
  ['Charon', 'Informativo', 'm'], ['Puck', 'Animado', 'm'], ['Orus', 'Firme', 'm'], ['Achird', 'Amigável', 'm'], ['Iapetus', 'Claro', 'm'],
  ['Algieba', 'Macio', 'm'], ['Schedar', 'Equilibrado', 'm'], ['Sadaltager', 'Sábio', 'm'], ['Rasalgethi', 'Explicativo', 'm'], ['Alnilam', 'Seguro', 'm'],
  ['Umbriel', 'Descontraído', 'm'], ['Zubenelgenubi', 'Casual', 'm'], ['Sadachbia', 'Vivo', 'm'], ['Enceladus', 'Sussurrado', 'm'], ['Algenib', 'Grave', 'm'], ['Fenrir', 'Empolgado', 'm']
].map(([id, desc, gender]) => ({ id, name: id, desc, gender }));

// prompt: português (OpenAI gpt-4o-mini-tts); say: diretiva curta em inglês que o Gemini entende sem ler em voz alta.
export const SPEECH_STYLES = {
  natural: { name: 'Natural', prompt: 'com voz natural e calorosa, em ritmo de conversa', say: 'in a natural, warm, conversational tone' },
  calmo: { name: 'Calmo', prompt: 'com voz calma, serena e pausada', say: 'calmly and slowly, in a soothing voice' },
  animado: { name: 'Animado', prompt: 'com voz animada, alegre e com energia', say: 'cheerfully, with energy' },
  professor: { name: 'Professor', prompt: 'como um professor paciente explicando a matéria, com clareza e ênfase nos pontos importantes', say: 'like a patient teacher explaining clearly' },
  narrador: { name: 'Narrador', prompt: 'como um narrador de audiolivro, expressivo e envolvente', say: 'like an expressive audiobook narrator' },
  jornalista: { name: 'Jornalista', prompt: 'como um apresentador de telejornal, firme, claro e profissional', say: 'like a professional news anchor' },
  amigo: { name: 'Amigo', prompt: 'como um amigo próximo conversando, descontraído e simpático', say: 'like a close friend chatting, relaxed and friendly' }
};

const GEMINI_PREFERRED = ['gemini-3.8-flash-tts', 'gemini-3.8-flash-lite-tts', 'gemini-3.1-flash-tts-preview', 'gemini-2.5-flash-preview-tts', 'gemini-2.5-pro-preview-tts'];
let geminiModelCache = { at: 0, key: '', model: '' };

function googleProvider(settings = getSettings()) {
  const provider = settings.providers.find(p => /generativelanguage\.googleapis\.com/.test(p.baseURL || '') && p.enabled !== false)
    || settings.providers.find(p => /generativelanguage\.googleapis\.com/.test(p.baseURL || ''));
  if (!provider) return null;
  const key = resolveKey(provider, settings);
  return key ? { provider, key } : null;
}

async function geminiModel(key) {
  if (geminiModelCache.key === key && geminiModelCache.model && Date.now() - geminiModelCache.at < 6 * 3600e3) return geminiModelCache.model;
  let model = GEMINI_PREFERRED[GEMINI_PREFERRED.length - 2];
  try {
    const response = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': key }, signal: AbortSignal.timeout(15000) });
    const names = ((await response.json()).models || []).map(m => String(m.name).replace(/^models\//, ''));
    model = GEMINI_PREFERRED.find(m => names.includes(m)) || names.find(n => /flash.*tts/.test(n)) || names.find(n => /tts/.test(n)) || model;
  } catch { /* usa o padrão */ }
  geminiModelCache = { at: Date.now(), key, model };
  return model;
}

/** PCM 16 bits (L16) → WAV. */
function pcmToWav(pcm, rate = 24000, channels = 1) {
  const header = Buffer.alloc(44);
  header.write('RIFF', 0); header.writeUInt32LE(36 + pcm.length, 4); header.write('WAVE', 8);
  header.write('fmt ', 12); header.writeUInt32LE(16, 16); header.writeUInt16LE(1, 20); header.writeUInt16LE(channels, 22);
  header.writeUInt32LE(rate, 24); header.writeUInt32LE(rate * channels * 2, 28); header.writeUInt16LE(channels * 2, 32); header.writeUInt16LE(16, 34);
  header.write('data', 36); header.writeUInt32LE(pcm.length, 40);
  return Buffer.concat([header, pcm]);
}

async function synthesizeGemini(input, { voice, style, signal }) {
  const google = googleProvider();
  if (!google) throw Object.assign(new Error('A voz do Google precisa do provedor Google AI Studio com chave de API.'), { status: 409 });
  const model = await geminiModel(google.key);
  const name = GEMINI_VOICES.find(v => v.id === voice)?.id || 'Kore';
  // Formato "Say …: texto": o modelo segue a diretiva e lê só o texto (instruções longas acabam sendo lidas em voz alta).
  const how = (SPEECH_STYLES[style] || SPEECH_STYLES.natural).say;
  const body = {
    contents: [{ parts: [{ text: `Say in Brazilian Portuguese, ${how}: ${input}` }] }],
    generationConfig: { responseModalities: ['AUDIO'], speechConfig: { voiceConfig: { prebuiltVoiceConfig: { voiceName: name } } } }
  };
  const timeout = AbortSignal.timeout(60000);
  const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': google.key }, body: JSON.stringify(body),
    signal: signal ? AbortSignal.any([signal, timeout]) : timeout
  });
  const text = await response.text();
  let json = null;
  try { json = JSON.parse(text); } catch { /* sem JSON */ }
  if (!response.ok) {
    const reason = json?.error?.message || `HTTP ${response.status}`;
    throw Object.assign(new Error(`Google: ${response.status === 429 ? 'limite de uso da voz atingido; tente mais tarde ou use outra voz' : reason}`.slice(0, 300)), { status: 502 });
  }
  const part = json?.candidates?.[0]?.content?.parts?.find(p => p.inlineData?.data)?.inlineData;
  if (!part) throw Object.assign(new Error('Google: a voz não veio na resposta.'), { status: 502 });
  const audio = Buffer.from(part.data, 'base64');
  const mime = String(part.mimeType || '');
  if (/wav|mpeg|mp3|ogg/.test(mime)) return { buffer: audio, mime: mime.split(';')[0] };
  const rate = Number(/rate=(\d+)/.exec(mime)?.[1]) || 24000;
  return { buffer: pcmToWav(audio, rate), mime: 'audio/wav' };
}

// ---------- Provedor compatível com a OpenAI ----------
export function ttsConfig() {
  const settings = getSettings();
  const provider = settings.providers.find(p => p.id === settings.ttsProviderId);
  const model = String(settings.ttsModel || '').trim();
  if (!provider || !model) return { ready: false, reason: 'Escolha um provedor e um modelo de voz em Configurações → Geral → Voz neural.' };
  if (provider.type === 'chatgpt') return { ready: false, reason: 'O ChatGPT pela conta não gera voz aqui; escolha um provedor com chave de API (OpenAI, Groq…).' };
  const key = resolveKey(provider, settings);
  if (!key && !provider.noKey) return { ready: false, reason: `O provedor ${provider.name} não tem chave de API configurada.` };
  return { ready: true, provider, model, key, voice: String(settings.ttsVoice || 'nova').trim() || 'nova' };
}
const OPENAI_VOICES = ['nova', 'coral', 'shimmer', 'sage', 'alloy', 'ash', 'ballad', 'echo', 'fable', 'onyx', 'verse'];

async function synthesizeApi(input, { voice, style, signal }) {
  const config = ttsConfig();
  if (!config.ready) throw Object.assign(new Error(config.reason), { status: 409 });
  const chosen = /^[\w-]{2,40}$/.test(String(voice || '')) ? voice : config.voice;
  const body = { model: config.model, input, voice: chosen, response_format: 'mp3' };
  // O gpt-4o-mini-tts aceita instruções de tom.
  if (/gpt-4o.*tts/i.test(config.model)) body.instructions = `Fale em português do Brasil ${(SPEECH_STYLES[style] || SPEECH_STYLES.natural).prompt}, sem soar como leitura de robô.`;
  const headers = { 'Content-Type': 'application/json', ...(config.key ? { Authorization: `Bearer ${config.key}` } : {}), ...(config.provider.headers || {}) };
  const timeout = AbortSignal.timeout(60000);
  const response = await fetch(`${config.provider.baseURL}/audio/speech`, { method: 'POST', headers, body: JSON.stringify(body), signal: signal ? AbortSignal.any([signal, timeout]) : timeout });
  if (!response.ok) {
    let reason = `HTTP ${response.status}`;
    try { const j = JSON.parse(await response.text()); reason = j?.error?.message || j?.error || j?.message || reason; } catch { /* sem detalhe */ }
    throw Object.assign(new Error(`${config.provider.name}: ${reason}`.slice(0, 300)), { status: 502 });
  }
  return { buffer: Buffer.from(await response.arrayBuffer()), mime: response.headers.get('content-type') || 'audio/mpeg' };
}

// ---------- Vozes do Mac (say) ----------
let macVoicesCache = null;
export function macVoices() {
  if (process.platform !== 'darwin') return Promise.resolve([]);
  if (macVoicesCache) return Promise.resolve(macVoicesCache);
  return new Promise(resolve => {
    execFile('/usr/bin/say', ['-v', '?'], { timeout: 10000 }, (error, stdout) => {
      if (error) { resolve([]); return; }
      const seen = new Set();
      macVoicesCache = String(stdout).split('\n').map(line => /^(.+?)\s+(pt_BR|pt_PT)\s+#/.exec(line)).filter(Boolean)
        .map(([, name, lang]) => ({ id: name.trim(), name: name.trim().replace(/\s*\(Portugu[êe]s \((Brasil|Portugal)\)\)/, ''), desc: lang === 'pt_BR' ? 'Brasil' : 'Portugal', lang }))
        .filter(v => !seen.has(v.id) && seen.add(v.id))
        .sort((a, b) => (a.lang === b.lang ? 0 : a.lang === 'pt_BR' ? -1 : 1) || (/luciana/i.test(b.id) - /luciana/i.test(a.id)));
      resolve(macVoicesCache);
    });
  });
}

async function synthesizeMac(input, { voice, signal }) {
  const voices = await macVoices();
  if (!voices.length) throw Object.assign(new Error('As vozes do Mac só existem quando o Casa GPT roda num Mac.'), { status: 409 });
  const chosen = voices.find(v => v.id === voice) || voices.find(v => /luciana/i.test(v.id)) || voices[0];
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'casagpt-say-'));
  const textFile = path.join(dir, 'texto.txt');
  const out = path.join(dir, 'voz.wav');
  fs.writeFileSync(textFile, input, { mode: 0o600 });
  try {
    await new Promise((resolve, reject) => {
      const child = execFile('/usr/bin/say', ['-v', chosen.id, '-f', textFile, '-o', out, '--file-format=WAVE', '--data-format=LEI16@22050'], { timeout: 60000 }, error => (error ? reject(Object.assign(new Error(`Voz do Mac: ${error.message.split('\n')[0]}`), { status: 500 })) : resolve()));
      signal?.addEventListener('abort', () => child.kill(), { once: true });
    });
    return { buffer: fs.readFileSync(out), mime: 'audio/wav' };
  } finally { fs.rm(dir, { recursive: true, force: true }, () => {}); }
}

// ---------- Catálogo e síntese ----------
export async function voiceCatalog() {
  const api = ttsConfig();
  const google = googleProvider();
  const mac = await macVoices();
  const engines = [
    { id: 'gemini', name: 'Google Gemini (vozes neurais)', ready: Boolean(google), reason: google ? '' : 'Ative o provedor Google AI Studio com chave de API.', voices: GEMINI_VOICES, styles: true, note: 'O texto das respostas vai para o Google para virar áudio.' },
    { id: 'api', name: api.ready ? `${api.provider.name} · ${api.model}` : 'Provedor de voz por API (OpenAI…)', ready: api.ready, reason: api.reason || '', voices: OPENAI_VOICES.map(id => ({ id, name: id, desc: id === api.voice ? 'padrão' : '' })), styles: /gpt-4o.*tts/i.test(api.model || ''), defaultVoice: api.voice || '', note: 'O texto das respostas vai para o provedor escolhido pelo administrador.' },
    { id: 'mac', name: 'Vozes do Mac (sem internet)', ready: mac.length > 0, reason: mac.length ? '' : 'Disponível só quando o Casa GPT roda num Mac.', voices: mac, styles: false, note: 'Gerada no próprio computador; funciona também no celular.' }
  ];
  const preferred = engines.find(e => e.id === 'gemini' && e.ready) || engines.find(e => e.id === 'api' && e.ready) || null;
  return { engines, styles: Object.entries(SPEECH_STYLES).map(([id, s]) => ({ id, name: s.name })), auto: preferred?.id || 'browser' };
}

// Pequeno cache: repetir a mesma frase (exemplo de voz, "ouvir de novo") não gasta outra chamada.
const cache = new Map();
const CACHE_MAX = 40;

export async function synthesize(text, { engine = 'auto', voice = '', style = 'natural', signal } = {}) {
  const input = String(text || '').trim().slice(0, MAX_TTS_CHARS);
  if (!input) throw Object.assign(new Error('Nada para falar.'), { status: 400 });
  let chosen = engine;
  if (!['gemini', 'api', 'mac'].includes(chosen)) chosen = googleProvider() ? 'gemini' : ttsConfig().ready ? 'api' : 'mac';
  const key = crypto.createHash('sha256').update(JSON.stringify([chosen, voice, style, input])).digest('hex');
  if (cache.has(key)) { const hit = cache.get(key); cache.delete(key); cache.set(key, hit); return hit; }
  const result = chosen === 'gemini' ? await synthesizeGemini(input, { voice, style, signal })
    : chosen === 'api' ? await synthesizeApi(input, { voice, style, signal })
      : await synthesizeMac(input, { voice, signal });
  cache.set(key, result);
  while (cache.size > CACHE_MAX) cache.delete(cache.keys().next().value);
  return result;
}
