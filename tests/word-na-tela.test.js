// Word aberto na tela: equações do Word em MathML e o que o servidor entrega ao visualizador.
import test from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { ommlToMathml } from '../src/omml.js';

const { DOMParser } = createRequire(createRequire(import.meta.url).resolve('officeparser'))('@xmldom/xmldom');
const NS = 'xmlns:m="http://schemas.openxmlformats.org/officeDocument/2006/math" xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"';
const math = (body, options) => ommlToMathml(new DOMParser().parseFromString(`<m:oMath ${NS}>${body}</m:oMath>`, 'text/xml').documentElement, options);
const r = text => `<m:r><m:t>${text}</m:t></m:r>`;

test('fração, raiz, índices e expoentes', () => {
  assert.equal(math(`<m:f><m:num>${r('p')}</m:num><m:den>${r('2g')}</m:den></m:f>`), '<math><mrow><mfrac><mrow><mi>p</mi></mrow><mrow><mn>2</mn><mi>g</mi></mrow></mfrac></mrow></math>');
  assert.match(math(`<m:sSubSup><m:e>${r('u')}</m:e><m:sub>${r('ref')}</m:sub><m:sup>${r('2')}</m:sup></m:sSubSup>`), /<msubsup><mrow><mi>u<\/mi><\/mrow><mrow><mi>r<\/mi><mi>e<\/mi><mi>f<\/mi><\/mrow><mrow><mn>2<\/mn><\/mrow><\/msubsup>/);
  assert.match(math(`<m:rad><m:radPr><m:degHide m:val="1"/></m:radPr><m:deg/><m:e>${r('x')}</m:e></m:rad>`), /<msqrt><mi>x<\/mi><\/msqrt>/);
  assert.match(math(`<m:rad><m:deg>${r('3')}</m:deg><m:e>${r('x')}</m:e></m:rad>`), /<mroot><mrow><mi>x<\/mi><\/mrow><mrow><mn>3<\/mn><\/mrow><\/mroot>/);
});

test('integral e somatório com limites, parênteses que crescem e limite em cima', () => {
  const sum = math(`<m:nary><m:naryPr><m:chr m:val="∑"/><m:limLoc m:val="undOvr"/></m:naryPr><m:sub>${r('i')}</m:sub><m:sup>${r('n')}</m:sup><m:e>${r('x')}</m:e></m:nary>`, { display: true });
  assert.match(sum, /^<math displaystyle="true">/);
  assert.match(sum, /<munderover><mo>∑<\/mo><mrow><mi>i<\/mi><\/mrow><mrow><mi>n<\/mi><\/mrow><\/munderover><mrow><mi>x<\/mi><\/mrow>/);
  assert.match(math(`<m:nary><m:sub>${r('V')}</m:sub><m:sup/><m:e>${r('b')}</m:e></m:nary>`), /<msub><mo>∫<\/mo>/);
  assert.match(math(`<m:d><m:dPr><m:begChr m:val="["/><m:endChr m:val=""/></m:dPr><m:e>${r('a')}</m:e></m:d>`), /<mo form="prefix" stretchy="true">\[<\/mo><mrow><mi>a<\/mi><\/mrow><\/mrow><\/mrow><\/math>$/);
  assert.match(math(`<m:limUpp><m:e>${r('=')}</m:e><m:lim>${r('def')}</m:lim></m:limUpp>`), /<mover><mrow><mo>=<\/mo><\/mrow>/);
});

test('letra com ponto ou barra vira acento, número com vírgula fica inteiro e texto não vira código', () => {
  assert.match(math(r('m\u0307')), /<mover accent="true"><mi>m<\/mi><mo [^>]*>˙<\/mo><\/mover>/);
  assert.match(math(r('ū')), /<mover accent="true"><mi>u<\/mi>/);
  const pair = math(`${r('f(')}<m:f><m:num>${r('a')}</m:num><m:den>${r('b')}</m:den></m:f>${r(')')}`);
  assert.match(pair, /<mi>f<\/mi><mrow><mo form="prefix"[^>]*stretchy="true">\(<\/mo><mfrac>.*<\/mfrac><mo form="postfix"[^>]*stretchy="true">\)<\/mo><\/mrow>/, 'parênteses em volta da fração crescem');
  assert.equal((math(r('[0,1)')).match(/stretchy="false"/g) || []).length, 2, 'sem par, ficam do tamanho da letra');
  assert.equal(math(r('a=b, c=d')).split('<math').length - 1, 2, 'fórmulas em sequência podem quebrar de linha');
  assert.equal(math(r('x=1,2,3')).split('<math').length - 1, 1);
  assert.equal(math(r('y=f(a=1,b=2)')).split('<math').length - 1, 1);
  assert.match(math(r('no último')), /<mi>n<\/mi><mi>o<\/mi><mspace[^>]*><\/mspace><mi style=[^>]*>último<\/mi>/);
  assert.match(math(`<m:limUpp><m:e>${r('u')}</m:e><m:lim>${r('ˊ')}</m:lim></m:limUpp>`), /<mi style=[^>]*>ú<\/mi>/, 'acento solto volta para a letra');
  assert.match(math(r('9,81')), /<mn>9,81<\/mn>/);
  assert.match(math(r('a &lt; b')), /<mo>&lt;<\/mo>/);
  assert.match(math('<m:r><m:rPr><m:nor/></m:rPr><m:t>&lt;img src=x onerror=alert(1)&gt;</m:t></m:r>'), /<mtext>&lt;img src=x onerror=alert\(1\)&gt;<\/mtext>/);
  assert.match(math(`<m:novidade>${r('k')}</m:novidade>`), /<mi>k<\/mi>/, 'elemento desconhecido não some');
});
