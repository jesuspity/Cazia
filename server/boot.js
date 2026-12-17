// Ponto de entrada usado pelo vigia (launchd, scripts/instalar-servico.sh).
// Antes de carregar o servidor, conta as subidas depois de uma atualização: se a versão nova cair
// 3 vezes seguidas em menos de 2 minutos, volta sozinho para a versão anterior e encerra, para o
// vigia subir a versão boa. Fica separado do index.js para funcionar mesmo se a versão nova
// nem conseguir carregar (erro de sintaxe, dependência faltando).
import { readState, writeState, crashDecision, rollbackTo } from './lib/updater.js';

const before = readState();
const { rollback, state } = crashDecision(before);
if (state !== before) writeState(state);

if (rollback) {
  console.log(`⚠️ A versão ${before.to} caiu ${state.boots.length} vezes seguidas. Voltando para a ${before.from}…`);
  const result = await rollbackTo(before.prev, { depsChanged: before.depsChanged !== false });
  const message = result.ok
    ? `A versão ${before.to} não conseguiu subir (caiu ${state.boots.length} vezes em menos de 2 minutos). Voltei sozinho para a ${before.from}.`
    : `A versão ${before.to} não conseguiu subir e a volta para a ${before.from} falhou: ${result.detail}`;
  writeState({ ...state, pending: false, boots: [], phase: 'rolledback', rolledBackNotice: { from: before.to, to: before.from, at: Date.now(), ok: result.ok, message } });
  try {
    const { logError } = await import('./lib/errorlog.js');
    logError({ kind: 'atualizacao', message, hint: 'Proteção contra versão que não sobe' });
  } catch { /* o registro também pode estar quebrado */ }
  console.log(message);
  process.exit(result.ok ? 0 : 1);
}

try {
  await import('./index.js');
} catch (error) {
  console.error('O servidor não conseguiu carregar:', error);
  process.exit(1);
}
