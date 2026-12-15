import test from 'node:test';
import assert from 'node:assert/strict';
import { tempEnv } from './helpers.js';

tempEnv('intelligence');
const { parseAA, matchAA, rankModels, billingOf } = await import('../server/lib/intelligence.js');

const aa = parseAA({ data: [
  { slug: 'gpt-oss-120b', name: 'gpt-oss-120B', evaluations: { artificial_analysis_intelligence_index: 61 }, pricing: { price_1m_blended_3_to_1: 0.26 } },
  { slug: 'gemini-2-5-flash', name: 'Gemini 2.5 Flash', evaluations: { artificial_analysis_intelligence_index: 47 }, pricing: { price_1m_input_tokens: 0.3, price_1m_output_tokens: 2.5 } },
  { slug: 'sem-nota', name: 'x', evaluations: {} }
] });

test('lê o formato da Artificial Analysis', () => {
  assert.equal(aa.length, 2);
  assert.equal(aa[1].blended, (3 * 0.3 + 2.5) / 4);
});

test('liga nomes de provedores aos da Artificial Analysis', () => {
  assert.equal(matchAA({ id: 'openai/gpt-oss-120b' }, aa).index, 61);
  assert.equal(matchAA({ id: 'gemini-2.5-flash' }, aa).slug, 'gemini-2-5-flash');
  assert.equal(matchAA({ id: 'gemini-2.5-flash-lite' }, aa), null);
  assert.equal(matchAA({ id: 'openai/gpt-oss-20b' }, aa), null);
});

test('cobrança por provedor', () => {
  assert.equal(billingOf({ id: 'chatgpt', type: 'chatgpt' }), 'subscription');
  assert.equal(billingOf({ id: 'groq', baseURL: 'https://api.groq.com' }), 'free');
  assert.equal(billingOf({ id: 'openrouter', baseURL: 'x' }, { id: 'a:free' }), 'free');
  assert.equal(billingOf({ id: 'openai', baseURL: 'x' }), 'paid');
  assert.equal(billingOf({ id: 'groq', billing: 'paid' }), 'paid');
});

const M = (key, index, cost) => ({ key, name: key, intel: { index, cost, source: 'aa' } });
const list = [M('a::caro-genio', 70, 10), M('b::gratis-bom', 50, 0), M('c::barato-medio', 45, 0.1), M('d::gratis-fraco', 20, 0)];

test('estratégias do Automático', () => {
  assert.deepEqual(rankModels(list, 'smart').map(m => m.key), ['a::caro-genio', 'b::gratis-bom', 'c::barato-medio', 'd::gratis-fraco']);
  assert.deepEqual(rankModels(list, 'cheap').map(m => m.key), ['b::gratis-bom', 'd::gratis-fraco', 'c::barato-medio', 'a::caro-genio']);
  assert.equal(rankModels(list, 'value')[0].key, 'b::gratis-bom');
  assert.equal(rankModels(list, 'value').at(-1).key, 'a::caro-genio');
  assert.deepEqual(rankModels(list, 'custom', { order: ['c::barato-medio', 'a::caro-genio'] }).map(m => m.key), ['c::barato-medio', 'a::caro-genio']);
  // Com falha fica de fora; instável vai para o fim.
  const health = { 'b::gratis-bom': { status: 'broken' }, 'a::caro-genio': { status: 'limited' } };
  const ranked = rankModels(list, 'smart', { health }).map(m => m.key);
  assert.ok(!ranked.includes('b::gratis-bom'));
  assert.equal(ranked.at(-1), 'a::caro-genio');
});
