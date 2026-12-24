// Respostas em andamento, separadas da conexão do navegador.
// A tela do celular apaga, o Wi-Fi troca, a aba é fechada: a resposta continua no servidor, e a tela
// se liga de novo a ela depois. Só o botão Parar (ou apagar a conversa) interrompe.
const HEARTBEAT_MS = 15_000;
const MAX_BACKLOG = 8 * 1024 * 1024; // cliente parado (sem ler): solta a conexão em vez de acumular memória

const runs = new Map(); // id da conversa (ou nb:<notebook>) -> resposta em andamento

/** Registra a resposta. Devolve null se a conversa já tiver uma em andamento. */
export function openRun({ chatId, owner = '', controller }) {
  if (runs.has(chatId)) return null;
  const clients = new Map(); // resposta HTTP -> relógio do "ping"
  let lastChat = null;
  let status = '';
  let answer = null;
  const timers = [];
  const drop = res => { clearInterval(clients.get(res)); clients.delete(res); };
  const write = (res, text) => {
    if (res.writableEnded || res.destroyed) return drop(res);
    if (res.writableLength > MAX_BACKLOG) { drop(res); return res.destroy(); }
    res.write(text);
  };
  const run = {
    chatId, owner, controller, startedAt: Date.now(),
    get clients() { return clients.size; },
    /** A mensagem que está sendo montada: quem se liga no meio recebe o que já foi feito. */
    track(message) { answer = message; },
    emit(payload) {
      if (payload.type === 'chat') lastChat = payload;
      if (payload.type === 'status') status = payload.status;
      const text = `data: ${JSON.stringify(payload)}\n\n`;
      for (const res of [...clients.keys()]) write(res, text);
    },
    /** Liga uma tela à resposta. `resume`: manda antes o que ela perdeu. */
    attach(res, { resume = false } = {}) {
      res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache, no-transform');
      res.setHeader('Connection', 'keep-alive');
      res.flushHeaders?.();
      clients.set(res, setInterval(() => write(res, ': ping\n\n'), HEARTBEAT_MS));
      res.on('close', () => drop(res));
      if (!resume) return;
      if (lastChat) write(res, `data: ${JSON.stringify(lastChat)}\n\n`);
      const a = answer || {};
      write(res, `data: ${JSON.stringify({ type: 'snapshot', startedAt: run.startedAt, text: a.text || '', reasoning: a.reasoning || '', steps: a.steps || [], approvals: a.approvals || [], todos: a.todos, servedBy: a.servedBy, question: a.question, citations: a.citations, status })}\n\n`);
    },
    /** Repete uma tarefa (gravar o andamento) enquanto a resposta durar. */
    every(ms, fn) { timers.push(setInterval(fn, ms)); },
    close() {
      timers.forEach(clearInterval);
      if (runs.get(chatId) === run) runs.delete(chatId);
      for (const res of [...clients.keys()]) { drop(res); if (!res.writableEnded) res.end(); }
    }
  };
  runs.set(chatId, run);
  return run;
}

export const getRun = chatId => runs.get(chatId) || null;
export const runsOf = owner => [...runs.values()].filter(r => r.owner === owner && !r.chatId.startsWith('nb:')).map(r => ({ chatId: r.chatId, startedAt: r.startedAt }));
/** Para a resposta (botão Parar, conversa apagada). Devolve false se não havia nenhuma. */
export function stopRun(chatId) {
  const run = runs.get(chatId);
  if (!run) return false;
  run.controller.abort();
  return true;
}
