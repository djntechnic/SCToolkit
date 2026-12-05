import test from 'node:test';
import assert from 'node:assert/strict';

import { debounce } from '../src/ui/dom.js';

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

test('debounce: runs once, after the wait, with the last arguments', async () => {
  const calls = [];
  const fn = debounce((x) => calls.push(x), 10);
  fn(1);
  fn(2);
  assert.deepEqual(calls, []);
  await wait(25);
  assert.deepEqual(calls, [2]);
});

test('debounce.flush: runs a pending call at once and only once', async () => {
  const calls = [];
  const fn = debounce((x) => calls.push(x), 10);
  fn('a');
  fn.flush();
  assert.deepEqual(calls, ['a']);
  await wait(25);
  assert.deepEqual(calls, ['a'], 'the timer does not fire a second time');
});

test('debounce.flush: does nothing when no call is pending', () => {
  let count = 0;
  const fn = debounce(() => { count += 1; }, 10);
  fn.flush();
  assert.equal(count, 0);
});

test('debounce.cancel: drops a pending call', async () => {
  let count = 0;
  const fn = debounce(() => { count += 1; }, 10);
  fn();
  fn.cancel();
  await wait(25);
  assert.equal(count, 0);
  fn.flush();
  assert.equal(count, 0);
});
