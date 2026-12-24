import {test} from 'node:test';
import assert from 'node:assert/strict';
import {updateTarget} from '../updates.js';

const url = 'https://erigrus.github.io/semantio/?source=game#board';

test('An upgrade bypasses cached HTML while keeping the route and existing URL options', () => {
  const target = updateTarget(url, 41, 42);
  assert.equal(target, 'https://erigrus.github.io/semantio/?source=game&semantioUpdate=42#board');
  assert.equal(updateTarget(target, 41, 42), null);
  assert.equal(updateTarget(target, 41, 43), updateTarget(url, 41, 43));
});

test('Do not reload a current build, downgrade, or follow invalid release metadata', () => {
  for (const value of [41, 40, null, '42', undefined, NaN, Infinity, 42.5, 'https://example.org']) {
    assert.equal(updateTarget(url, 41, value), null);
  }
});
