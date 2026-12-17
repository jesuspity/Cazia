// Ranking do modo Automático e do seletor de modelos (src/ranking.js, usado pelos dois lados).
import test from 'node:test';
import assert from 'node:assert/strict';
import { tempEnv } from './helpers.js';

tempEnv('ranking');
const { compareModels, sortModels, effectiveCost, effectiveIndex, valueScore, valueExplain, FREE_COST } = await import('../src/ranking.js');
const { rankModels, billingOf, describeModel } = await import('../server/lib/intelligence.js');

const M = (key, index, { billing = 'paid', cost = null, source = 'aa' } = {}) => ({ key, name: key, intel: { index, billing, cost: billing === 'free' || billing === 'subscription' ? 0 : cost, source } });
const keys = list => list.map(m => m.key);
const sortedBy = (list, strategy, ctx = {}) => keys([...list].sort((a, b) => compareModels(a, b, strategy, ctx)));

test('custo efetivo, nota efetiva e custo-benefício', () => {
  assert.equal(effectiveCost({ billing: 'free', cost: 0 }), FREE_COST);
  assert.equal(effectiveCost({ billing: 'paid', cost: 0 }), FREE_COST);
  assert.equal(effectiveCost({ billing: 'subscription', cost: 0 }), 0.05);
  assert.equal(effectiveCost({ billing: 'subscription', cost: 0 }, { subscriptionCost: 0.2 }), 0.2);
  assert.equal(effectiveCost({ billing: 'paid', cost: 0.52 }), 0.52);
  assert.equal(effectiveCost({ billing: 'paid', cost: null }), null);
  assert.equal(effectiveIndex({ index: 60, source: 'estimate' }), 54);
  assert.equal(effectiveIndex({ index: 60, source: 'aa' }), 60);
  assert.equal(valueScore({ index: 61, billing: 'paid', cost: 0.5, source: 'aa' }), 122);
  assert.equal(valueScore({ index: 61, billing: 'paid', cost: null }), null);
  assert.equal(valueExplain({ index: 57, billing: 'free', cost: 0, source: 'aa' }), '57 ÷ 0,0001 (grátis)');
  assert.equal(valueExplain({ index: 61, billing: 'paid', cost: 0.52, source: 'aa' }), '61 ÷ 0,52 = 117');
});

test('grátis com nota 57 fica à frente de pago com nota 61 a US$ 0,50', () => {
  const list = [M('p::pago61', 61, { cost: 0.5 }), M('freemodel::gpt-6-astra', 57, { billing: 'free' })];
  assert.deepEqual(sortedBy(list, 'value'), ['freemodel::gpt-6-astra', 'p::pago61']);
});

test('entre dois grátis, o de nota maior vem primeiro (Custo-benefício e Econômico)', () => {
  const list = [M('g::fraco', 30, { billing: 'free' }), M('g::forte', 57, { billing: 'free' })];
  assert.deepEqual(sortedBy(list, 'value'), ['g::forte', 'g::fraco']);
  assert.deepEqual(sortedBy(list, 'cheap'), ['g::forte', 'g::fraco']);
});

test('pago sem preço vai para o fim no Custo-benefício e no Econômico, mas não em Inteligência', () => {
  const list = [M('x::sem-preco', 80), M('p::caro', 50, { cost: 9 }), M('g::gratis', 40, { billing: 'free' })];
  assert.equal(sortedBy(list, 'value').at(-1), 'x::sem-preco');
  assert.equal(sortedBy(list, 'cheap').at(-1), 'x::sem-preco');
  assert.equal(sortedBy(list, 'smart')[0], 'x::sem-preco');
});

test('nota estimada 60 perde para nota real 57 no mesmo custo', () => {
  const list = [M('a::estimado', 60, { billing: 'free', source: 'estimate' }), M('b::real', 57, { billing: 'free', source: 'aa' })];
  assert.deepEqual(sortedBy(list, 'value'), ['b::real', 'a::estimado']);
  assert.deepEqual(sortedBy(list, 'cheap'), ['b::real', 'a::estimado']);
  assert.deepEqual(sortedBy(list, 'smart'), ['b::real', 'a::estimado']);
});

test('instável ou com cota 0% vai para o fim; com falha permanente sai', () => {
  const list = [M('g::top', 70, { billing: 'free' }), M('g::cota', 65, { billing: 'free' }), M('g::meio', 50, { billing: 'free' }), M('g::quebrado', 90, { billing: 'free' })];
  const ctx = { health: { 'g::top': { status: 'limited' }, 'g::quebrado': { status: 'broken' } }, quota: { 'g::cota': { percent: 0 } } };
  for (const strategy of ['value', 'cheap', 'smart']) {
    const ranked = keys(sortModels(list, strategy, ctx));
    assert.ok(!ranked.includes('g::quebrado'), strategy);
    assert.equal(ranked[0], 'g::meio', strategy);
  }
  const server = keys(rankModels(list, 'value', ctx));
  assert.deepEqual(server, ['g::meio', 'g::top', 'g::cota']);
});

test('ChatGPT (assinatura, 0,05) fica depois dos grátis e à frente de pagos mais caros de nota parecida', () => {
  const list = [M('p::pago', 60, { cost: 0.3 }), M('chatgpt::gpt', 62, { billing: 'subscription' }), M('g::gratis', 45, { billing: 'free' })];
  assert.deepEqual(sortedBy(list, 'value'), ['g::gratis', 'chatgpt::gpt', 'p::pago']);
  assert.deepEqual(sortedBy(list, 'cheap'), ['g::gratis', 'chatgpt::gpt', 'p::pago']);
});

test('o seletor e o servidor produzem a mesma ordem', () => {
  const list = [
    M('a::caro', 70, { cost: 10 }), M('b::gratis', 50, { billing: 'free' }), M('c::barato', 45, { cost: 0.1 }),
    M('d::semprecos', 66), M('e::assinatura', 64, { billing: 'subscription' }), M('f::estimado', 55, { billing: 'free', source: 'estimate' })
  ];
  const ctx = { health: { 'a::caro': { status: 'limited' } }, quota: { 'c::barato': { percent: 40 } } };
  for (const strategy of ['value', 'cheap', 'smart']) {
    const picker = keys(list.filter(m => ctx.health[m.key]?.status !== 'broken').sort((a, b) => compareModels(a, b, strategy, { ...ctx, opts: { subscriptionCost: 0.05 } })));
    assert.deepEqual(keys(rankModels(list, strategy, ctx)), picker, strategy);
  }
});

test('cobrança: grátis reconhecidos pelo id e pelo endereço; a opção do provedor tem prioridade', () => {
  assert.equal(billingOf({ id: 'freemodel', baseURL: 'https://api.freemodel.dev/v1' }), 'free');
  assert.equal(billingOf({ id: 'meu-freemodel', baseURL: 'https://api.freemodel.dev/v1' }), 'free');
  assert.equal(billingOf({ id: 'outro', baseURL: 'http://127.0.0.1:31415/v1' }), 'free');
  assert.equal(billingOf({ id: 'google', baseURL: 'https://generativelanguage.googleapis.com/v1beta/openai' }), 'free');
  assert.equal(billingOf({ id: 'openrouter', baseURL: 'https://openrouter.ai/api/v1' }, { id: 'openrouter/free' }), 'free');
  assert.equal(billingOf({ id: 'openrouter', baseURL: 'https://openrouter.ai/api/v1' }, { id: 'openai/gpt-5' }), 'paid');
  assert.equal(billingOf({ id: 'qualquer', baseURL: 'https://x.ai' }, { id: 'm', free: true }), 'free');
  assert.equal(billingOf({ id: 'freemodel', baseURL: 'https://api.freemodel.dev/v1', billing: 'paid' }), 'paid');
  const intel = describeModel({ key: 'freemodel::gpt-6-astra', id: 'gpt-6-astra', name: 'GPT-6 Astra' }, { id: 'freemodel', baseURL: 'https://api.freemodel.dev/v1' });
  assert.equal(intel.billing, 'free');
  assert.ok(intel.value > 100000, 'grátis tem custo-benefício alto');
});

test('seletor: ordenações nos dois sentidos, velocidade e tokens restantes', async () => {
  const { makeSorter, speedOf, SORTS } = await import('../src/ranking.js');
  const mk = (key, index, extra = {}) => ({ key, name: key, id: key, intel: { index, billing: 'paid', cost: extra.cost ?? null, source: 'aa', speed: extra.speed ?? null } });
  const list = [mk('a', 70, { cost: 5, speed: 40 }), mk('b', 50, { cost: 0.5, speed: 200 }), mk('c', 30, { cost: 0.1 }), mk('d', 60)];
  const order = (sort, ctx = {}) => [...list].sort(makeSorter(sort, ctx)).map(m => m.key);
  assert.deepEqual(order('smart'), ['a', 'd', 'b', 'c']);
  assert.deepEqual(order('smart_asc'), ['c', 'b', 'd', 'a']);
  assert.deepEqual(order('cheap'), ['c', 'b', 'a', 'd'], 'sem preço por último');
  assert.deepEqual(order('cost_desc'), ['a', 'b', 'c', 'd'], 'sem preço por último também no maior custo');
  assert.deepEqual(order('value_asc').slice(0, 3), ['a', 'b', 'c']);
  assert.equal(order('value_asc').at(-1), 'd');
  assert.equal(speedOf(list[2]), 150, 'nota 30 = nível rápido, velocidade estimada');
  assert.deepEqual(order('fast'), ['b', 'c', 'a', 'd'], 'd (nota 60) estimado em 40 tok/s, empata com a e desempata pelo nome');
  assert.deepEqual(order('slow'), ['a', 'd', 'c', 'b']);
  const quota = { a: { percent: 10 }, b: { percent: 90 }, c: { percent: 0 } };
  assert.deepEqual(order('quota', { quota }), ['b', 'a', 'd', 'c'], 'sem informação antes de quem acabou (cota 0% vai para o fim)');
  assert.deepEqual(order('name'), ['a', 'b', 'c', 'd']);
  assert.equal(SORTS.length, 10);
});
