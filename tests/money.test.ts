import assert from 'node:assert/strict';
import { test } from 'node:test';
import { formatBRL, progressPercent, REGULAR_LIMIT_CENTS } from '../src/domain/money.ts';

test('format currency in integer centavos', () => {
  assert.equal(formatBRL(5000), 'R$ 50,00');
  assert.equal(formatBRL(20), 'R$ 0,20');
  assert.equal(formatBRL(0), 'R$ 0,00');
  assert.equal(formatBRL(-100), '−R$ 1,00');
  assert.throws(() => formatBRL(0.1));
});
test('display progress stays between zero and one hundred', () => {
  assert.equal(progressPercent(3250, REGULAR_LIMIT_CENTS), 65);
  assert.equal(progressPercent(0, 5000), 0);
  assert.equal(progressPercent(8000, 5000), 100);
  assert.equal(progressPercent(-5, 5000), 0);
  assert.throws(() => progressPercent(20, 0));
});
