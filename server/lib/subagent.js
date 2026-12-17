// Fase 3 do Agente: skills carregadas sob demanda (load_skill) e subagentes (delegate),
// no estilo do Claude Code: o subagente tem contexto próprio, só lê, e devolve um resumo.
import { listSkills, slugName } from './skills.js';
import { runAgent } from './agent.js';
import { streamChatGPT } from './chatgpt.js';

const MAX_SKILLS_LISTED = 40;
const MAX_SKILL_BODY = 30_000;
const MAX_SUMMARY = 8_000;

export const SUBAGENT_PROMPT = `Você é um SUBAGENTE de pesquisa da Cazia. Outro agente delegou uma tarefa a você.
- Você só tem ferramentas de LEITURA (listar, ler e procurar arquivos; pesquisar e ler páginas se a internet estiver ligada). Não tente alterar nada.
- Investigue o necessário, sem conversar: não faça perguntas, decida sozinho.
- Responda em português com um RESUMO objetivo para o agente principal: o que encontrou, caminhos de arquivos e números de linha relevantes, trechos curtos essenciais, fontes (links) e o que ficou em aberto. No máximo ~600 palavras.`;

/** Skills do usuário para o catálogo do prompt (nome e descrição). */
export function skillCatalog(owner) {
  return listSkills(owner).slice(0, MAX_SKILLS_LISTED).map(s => ({ name: s.name, description: s.description || '' }));
}

export function catalogPrompt(catalog) {
  if (!catalog.length) return '';
  return `# Skills disponíveis\nO usuário tem estas skills (instruções especializadas). Quando a tarefa combinar com uma delas, chame load_skill com o nome antes de começar e siga as instruções.\n${catalog.map(s => `- ${s.name}${s.description ? `: ${s.description}` : ''}`).join('\n')}`;
}

/**
 * Ações que o servidor da Cazia executa para o Agente (também pedidas pelo servidor MCP do ChatGPT).
 * Devolve { load_skill, delegate } no formato de runTool: { output, summary }.
 */
export function makeActions({ owner, provider, model, root, scratch, network, webAllowed, signal, onEvent, effort = '', beforeDelegate = null, afterDelegate = null }) {
  const actions = {};
  if (skillCatalog(owner).length) {
    actions.load_skill = async args => {
      const wanted = slugName(args?.name || '');
      const skill = listSkills(owner).find(s => s.name === wanted || slugName(s.name) === wanted);
      if (!skill) throw new Error(`Skill não encontrada: ${args?.name}. Disponíveis: ${skillCatalog(owner).map(s => s.name).join(', ')}`);
      const body = String(skill.body || '');
      return { output: `SKILL "${skill.name}"${skill.description ? ` (${skill.description})` : ''}:\n${body.slice(0, MAX_SKILL_BODY)}`, summary: `Carregou a skill ${skill.name}` };
    };
  }
  let count = 0;
  actions.delegate = async args => {
    const task = String(args?.task || '').trim();
    if (!task) throw new Error('Descreva a tarefa do subagente em task.');
    beforeDelegate?.(); // limite de uso do usuário
    const label = `Subagente ${++count}`;
    const messages = [
      { role: 'system', content: SUBAGENT_PROMPT },
      { role: 'user', content: `${task}${args?.focus ? `\n\nComece por: ${args.focus}` : ''}` }
    ];
    let text = '';
    let tools = 0;
    const status = s => onEvent?.({ type: 'status', status: s ? `${label}: ${s}` : '' });
    status('começando…');
    const listen = event => {
      if (event.type === 'text') text += event.delta;
      if (event.type === 'tool' && event.step?.status !== 'running') { tools += 1; status(event.step.summary || event.step.name); }
    };
    try {
      if (provider.type === 'chatgpt') {
        await streamChatGPT({
          account: provider.id, model, messages, signal, reasoningEffort: effort, web: Boolean(webAllowed), onEvent: listen,
          agent: { root, scratch, network, allowCommands: false, autonomy: 'plan', gateUrl: '', gateToken: '' }
        });
      } else {
        await runAgent({
          provider, model, messages, signal, effort, onEvent: listen, maxSteps: 20,
          ctx: { root, scratch, network, allowCommands: false }, toolset: { files: true, web: Boolean(webAllowed), readOnly: true }
        });
      }
    } finally { status(''); }
    try { afterDelegate?.(task.length + text.length); } catch { /* só contagem */ }
    const summary = text.trim() || '(o subagente não escreveu um resumo)';
    return {
      output: `RESUMO DO ${label.toUpperCase()} (${tools} ferramenta(s) usadas):\n${summary.slice(0, MAX_SUMMARY)}`,
      summary: `${label}: ${task.length > 70 ? `${task.slice(0, 67)}…` : task} (${tools} ações)`,
      preview: summary.slice(0, 1500)
    };
  };
  return actions;
}
