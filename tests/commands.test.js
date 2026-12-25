import test from 'node:test';
import assert from 'node:assert/strict';
import { parse, normalize } from '../js/nlu.js';
import { CASES } from './phrases.js';

const subset = (want, got) => Object.entries(want).every(([k, v]) => (typeof v === 'object' ? subset(v, got?.[k] || {}) : got?.[k] === v));

for (const [text, intent, filters] of CASES) {
  test(text, () => {
    const r = parse(text);
    assert.ok([intent].flat().includes(r.intent), `intent ${r.intent}`);
    if (filters) assert.ok(subset(filters, r.filters), JSON.stringify(r.filters));
  });
}

test('numbers', () => {
  const n = { 'пять тысяч': '5000', 'три тысячи девятьсот девяносто': '3990', 'сорок восемь': '48', 'сорок восьмой': '48', 'полторы тысячи': '1500',
    '4 490 рублей': '4490 рублей', '5 тысяч': '5000', '5к': '5000', 'двенадцать тысяч': '12000', 'пять с половиной тысяч': '5500', '4 тысячи 500': '4500' };
  for (const [a, b] of Object.entries(n)) assert.equal(normalize(a), b, a);
});
