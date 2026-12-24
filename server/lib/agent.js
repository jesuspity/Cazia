// Ciclo do modo Agente para provedores compatíveis com OpenAI (Groq, Gemini,
// OpenRouter, FreeLLM API, Ollama…): o modelo pede ferramentas, a Cazia executa
// na pasta de trabalho e devolve o resultado, até o modelo responder sem pedir mais nada.
import { streamChatWithTools, streamChat } from './providers.js';
import { openAITools, runTool } from './agentTools.js';

const MAX_STEPS = 60;
const MAX_TOOL_OUTPUT = 24_000;
const KEEP_FULL_RESULTS = 4; // resultados de ferramentas mais recentes enviados por inteiro
const OLD_RESULT_CHARS = 1_200;

/** Corta textos longos mantendo o começo e o fim (onde costumam estar o comando e o erro). */
function clip(text, max) {
  const value = String(text);
  if (value.length <= max) return value;
  const head = Math.floor(max * 0.3);
  return `${value.slice(0, head)}\n[… ${value.length - max} caracteres omitidos …]\n${value.slice(-(max - head))}`;
}

/**
 * Resultados antigos de ferramentas viram resumos curtos para economizar tokens a cada rodada.
 * budget (caracteres) limita também os recentes, quando o provedor recusa pedidos grandes.
 */
function compact(conversation, budget = null) {
  const toolIndexes = conversation.map((m, i) => (m.role === 'tool' ? i : -1)).filter(i => i >= 0);
  const old = new Set(toolIndexes.slice(0, -(budget ? 1 : KEEP_FULL_RESULTS)));
  const oldChars = budget ? Math.min(OLD_RESULT_CHARS, Math.floor(budget / 4)) : OLD_RESULT_CHARS;
  return conversation.map((m, i) => {
    if (m.role !== 'tool') return m;
    if (old.has(i) && m.content.length > oldChars) return { ...m, content: `${clip(m.content, oldChars)}\n[resultado antigo resumido; rode de novo ou leia o arquivo se precisar]` };
    if (budget && m.content.length > budget) return { ...m, content: `${clip(m.content, budget)}\n[resultado cortado para caber no limite do provedor; leia em partes menores se precisar]` };
    return m;
  });
}

/** O provedor recusou o pedido por ser grande demais (contexto ou limite de tokens por minuto). */
const isTooLarge = error => error.status === 413 || /request too large|too large for model|reduce the length|context length|maximum context|too many tokens|prompt is too long/i.test(error.message || '');

const sleep = (ms, signal) => new Promise(resolve => {
  const timer = setTimeout(resolve, ms);
  signal?.addEventListener('abort', () => { clearTimeout(timer); resolve(); }, { once: true });
});

/** Chama o modelo; se o provedor pedir para esperar (limite por minuto), espera e tenta de novo. */
async function callWithRetry(params, onEvent) {
  for (let attempt = 0; ; attempt += 1) {
    try {
      return await streamChatWithTools(params);
    } catch (error) {
      // O modelo gerou uma chamada de ferramenta malformada (acontece às vezes no Groq): tenta de novo.
      if (/could not be parsed|failed_generation|parsing failed|tool_use_failed|tool call validation failed|did not match schema/i.test(error.message) && attempt < 2 && !params.signal?.aborted) continue;
      const limited = [429, 502, 503, 529].includes(error.status) || /rate limit|too many requests|quota|resource.?exhausted|high demand|overloaded|unavailable|try again later/i.test(error.message);
      if (!limited || attempt >= 4 || params.signal?.aborted) throw error;
      const hinted = Number((error.message.match(/(?:try again in|retry after|retry in)\s*([\d.]+)\s*s/i) || [])[1]);
      const wait = Math.min(Math.max(Number.isFinite(hinted) ? hinted + 1 : 10 * (attempt + 1), 3), 60);
      onEvent({ type: 'status', status: `Provedor ocupado ou no limite de uso; tentando de novo em ${Math.round(wait)} s…` });
      await sleep(wait * 1000, params.signal);
      onEvent({ type: 'status', status: '' });
    }
  }
}

/** Texto curto de uma mensagem do ciclo, para o resumo automático. */
function describe(m) {
  if (m.role === 'tool') return `RESULTADO: ${clip(m.content || '', 1500)}`;
  const calls = (m.tool_calls || []).map(c => `${c.function?.name}(${clip(c.function?.arguments || '', 400)})`).join('; ');
  return `AGENTE: ${clip(m.content || '', 2000)}${calls ? `\nFERRAMENTAS: ${calls}` : ''}`;
}

/**
 * Compactação automática (como no Claude Code): quando o trabalho desta resposta passa de ~60% do
 * contexto do modelo, as rodadas antigas viram um resumo e só as mais recentes ficam inteiras.
 */
export async function maybeSummarize({ conversation, base, provider, model, signal, onEvent, contextTokens = 0, keep = 6 }) {
  const limitChars = Math.max(40_000, Math.floor((contextTokens || 32_000) * 3 * 0.6));
  const size = JSON.stringify(conversation).length;
  if (size <= limitChars || conversation.length - base <= keep + 2) return conversation;
  // O trecho mantido começa numa mensagem do agente (para não separar chamada e resultado).
  let cut = conversation.length - keep;
  while (cut > base && conversation[cut].role !== 'assistant') cut -= 1;
  if (cut <= base + 1) return conversation;
  const middle = conversation.slice(base, cut);
  onEvent({ type: 'status', status: 'Resumindo o trabalho feito até aqui para caber no limite do modelo…' });
  let summary = '';
  try {
    await streamChat({
      provider, model, signal, onEvent: e => { if (e.type === 'text') summary += e.delta; },
      messages: [
        { role: 'system', content: 'Resuma, em português e em tópicos, o trabalho de um agente: o que já foi feito, arquivos criados ou alterados (com caminhos), comandos rodados e resultados, erros encontrados e o que ainda falta. Seja fiel e específico; no máximo 400 palavras.' },
        { role: 'user', content: clip(middle.map(describe).join('\n\n'), 60_000) }
      ]
    });
  } catch { /* sem resumo: usa a versão mecânica */ }
  if (!summary.trim()) summary = clip(middle.map(describe).join('\n'), 6000);
  onEvent({ type: 'status', status: '' });
  onEvent({ type: 'compacted', removed: middle.length });
  return [...conversation.slice(0, base), { role: 'user', content: `[Resumo automático do trabalho feito até aqui nesta tarefa — as etapas antigas foram resumidas para caber no limite do modelo]\n${summary.trim()}\n\nContinue a tarefa a partir daqui.` }, ...conversation.slice(cut)];
}

function parseArgs(raw) {
  if (!raw || !String(raw).trim()) return {};
  try { return JSON.parse(raw); } catch { /* tenta consertar JSON comum de modelos */ }
  try { return JSON.parse(String(raw).replace(/,\s*([}\]])/g, '$1')); } catch { return null; }
}

/** Resumo curto dos argumentos para a tela (sem o conteúdo inteiro dos arquivos). */
export function displayArgs(name, args = {}) {
  const out = {};
  for (const [key, value] of Object.entries(args || {})) {
    if (['content', 'markdown', 'new_text', 'old_text'].includes(key)) out[key] = `${String(value).length} caracteres`;
    else out[key] = typeof value === 'string' && value.length > 300 ? `${value.slice(0, 300)}…` : value;
  }
  const size = JSON.stringify(out).length;
  return size > 4000 ? { resumo: `${JSON.stringify(out).slice(0, 2000)}…` } : out;
}

/**
 * Executa o agente. onEvent recebe os eventos normais (text, reasoning, usage, model)
 * e também { type: 'tool', step } e { type: 'files' }.
 * ctx.connectors (openConnectorTools) acrescenta as ferramentas dos serviços ligados (Notion, GitHub…).
 */
export async function runAgent({ provider, model, messages, ctx, signal, onEvent: emit, effort = '', toolset = { files: true, web: false }, maxSteps = MAX_STEPS, contextTokens = 0, toolOutputMax = MAX_TOOL_OUTPUT }) {
  // Se o provedor recusar o esforço escolhido, as próximas etapas já vão no padrão do modelo.
  const onEvent = event => { if (event.type === 'effort') effort = ''; emit(event); };
  const conversation = [...messages];
  const tools = [...openAITools(toolset), ...(ctx.connectors?.tools || [])];
  const steps = [];
  let budget = null; // reduzido quando o provedor recusa pedidos grandes
  let wroteText = false;
  for (let round = 0; round < maxSteps; round += 1) {
    if (signal?.aborted) break;
    if (wroteText) onEvent({ type: 'text', delta: '\n\n' });
    let result;
    for (let shrink = 0; ; shrink += 1) {
      try {
        result = await callWithRetry({ provider, model, messages: compact(conversation, budget), tools, signal, onEvent, effort }, onEvent);
        break;
      } catch (error) {
        if (!isTooLarge(error) || shrink >= 3 || signal?.aborted) throw error;
        budget = Math.floor((budget || MAX_TOOL_OUTPUT) / 2);
        onEvent({ type: 'status', status: 'Conteúdo grande demais para o limite do provedor; resumindo e tentando de novo…' });
        await sleep(2000, signal);
        onEvent({ type: 'status', status: '' });
      }
    }
    if (result.text) wroteText = true;
    if (!result.toolCalls.length) return { steps, finished: true };

    conversation.push({
      role: 'assistant',
      content: result.text || null,
      ...(result.reasoningContent ? { reasoning_content: result.reasoningContent } : {}),
      tool_calls: result.toolCalls.map(c => ({
        id: c.id, type: 'function', function: { name: c.name, arguments: c.arguments || '{}' },
        ...(c.extra_content ? { extra_content: c.extra_content } : {})
      }))
    });

    const execute = async call => {
      const args = parseArgs(call.arguments);
      const service = ctx.connectors?.describe(call.name, args || {}) || null;
      const shown = service ? service.args : args || {};
      const step = { id: call.id, name: service ? service.action : call.name, ...(service ? { service: service.name, summary: `${service.name}: ${service.action}` } : {}), args: displayArgs(call.name, shown), status: 'running', startedAt: Date.now() };
      onEvent({ type: 'tool', step });
      let output;
      try {
        if (!args) throw new Error('Argumentos inválidos (JSON malformado). Envie de novo com JSON válido.');
        if (ctx.gate) {
          const verdict = await ctx.gate(call.name, service ? service.args : args, service);
          if (!verdict.allow) throw Object.assign(new Error(verdict.reason || 'Ação não permitida.'), { denied: true });
        }
        const res = service ? await ctx.connectors.run(call.name, args, { signal }) : await runTool(call.name, args, { ...ctx, signal });
        output = res.output;
        Object.assign(step, { status: 'done', summary: res.summary, exitCode: res.exitCode, stdout: res.stdout, stderr: res.stderr, preview: res.preview ?? (res.command ? undefined : String(res.output).slice(0, 1500)) });
        if (res.changed?.length) onEvent({ type: 'files' });
        if (res.todos) onEvent({ type: 'todos', todos: res.todos });
      } catch (error) {
        output = `ERRO: ${error.message}`;
        Object.assign(step, error.denied
          ? { status: 'denied', summary: `${service ? `${service.name}: ${service.action}` : call.name}: não permitido`, error: error.message }
          : { status: 'error', summary: `${service ? `${service.name}: ${service.action}` : call.name}: ${error.message}`, error: error.message });
      }
      step.ms = Date.now() - step.startedAt;
      onEvent({ type: 'tool', step });
      return { call, step, output };
    };
    // Chamadas seguidas de delegate (subagentes) rodam em paralelo; o resto, em ordem.
    const calls = result.toolCalls;
    for (let i = 0; i < calls.length && !signal?.aborted;) {
      let j = i + 1;
      if (calls[i].name === 'delegate') while (j < calls.length && calls[j].name === 'delegate') j += 1;
      const done = await Promise.all(calls.slice(i, j).map(execute));
      for (const { call, step, output } of done) {
        steps.push(step);
        conversation.push({ role: 'tool', tool_call_id: call.id, content: clip(output, toolOutputMax) });
      }
      i = j;
    }
    // Ferramentas não executadas (interrompido) ainda precisam de resposta para a conversa ficar válida.
    for (const call of calls) if (!conversation.some(m => m.role === 'tool' && m.tool_call_id === call.id)) conversation.push({ role: 'tool', tool_call_id: call.id, content: 'Interrompido.' });
    conversation.splice(0, conversation.length, ...(await maybeSummarize({ conversation, base: messages.length, provider, model, signal, onEvent, contextTokens })));
  }
  if (!signal?.aborted) onEvent({ type: 'text', delta: `\n\n_(Parei após ${maxSteps} etapas. Peça para continuar se a tarefa não terminou.)_` });
  return { steps, finished: false };
}
