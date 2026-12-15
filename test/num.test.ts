import assert from 'node:assert/strict';
import { test } from 'node:test';
import { short } from '../src/core/num.ts';

test('short(): full below 10,000, then 3 significant digits, truncated', () => {
  assert.equal(short(9_999), '9,999');
  assert.equal(short(12_345), '12.3K');
  assert.equal(short(999_999), '999K');
  assert.equal(short(1_999_999), '1.99M');
  assert.equal(short(1_000_000_000), '1.00B');
  assert.equal(short(-25_000), '-25.0K');
});
