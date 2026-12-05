import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { STATUS_RULES, STATUS_STATES, resolveStatusState, setStatus } from '../src/ui/status.js';

/**
 * Every status string the codebase sends today, with the state it must show.
 * A new call site whose text is not here should either fit a rule or pass
 * `state` explicitly.
 */
const REAL_STRINGS = [
  ['Initializing...', 'working'],
  ['12 Modules Active', 'ready'],
  ['Calculating page count...', 'working'],
  ['Calculated 3 Page(s) (412 Cards)', 'ready'],
  ['Loading Pagination...', 'working'],
  ['Loading Page 2 of 7...', 'working'],
  ['Exporting Checklist...', 'working'],
  ['Fetching 2023 Topps Chrome...', 'working'],
  ['Processing 2023 Topps Chrome...', 'working'],
  ['Parsing parent sets...', 'working'],
  ['Assessing Part 2...', 'working'],
  ['Pausing for 2 min...', 'warn'],
  ['Throttled — retrying in 8s...', 'warn'],
  ['Export capped at 200 pages (Set has 240)', 'warn'],
  ['Export blocked', 'blocked'],
  ['Export blocked (cooldown)', 'blocked'],
  ['Export blocked (partial delivered)', 'blocked'],
  ['Export Failed', 'error'],
  ['Export timed out', 'error'],
  ['Export Complete', 'ready'],
  ['Export Complete (cached)', 'ready'],
  ['Export cancelled', 'ready'],
  ['Export cancelled (partial delivered)', 'ready'],
  ['Nothing to export', 'ready'],
  ['No parent sets found', 'ready']
];

function page() {
  const dom = new JSDOM(`<!doctype html><body>
    <span id="tk-status-live"></span>
    <button id="tk-status"></button>
    <div id="tk-status-popover-title"></div><ul id="tk-status-popover-list"></ul>
  </body>`);
  globalThis.document = dom.window.document;
  return dom.window.document;
}

test('resolveStatusState: every real status string maps to its state', () => {
  REAL_STRINGS.forEach(([text, state]) => {
    assert.equal(resolveStatusState(text), state, text);
  });
});

test('resolveStatusState: rules are anchored, so a set name cannot change the state', () => {
  assert.equal(resolveStatusState('Fetching Blocked Shots Set...'), 'working');
  assert.equal(resolveStatusState('2023 Failed Prospects'), 'ready');
  assert.equal(resolveStatusState(''), 'ready');
  assert.equal(resolveStatusState(undefined), 'ready');
});

test('STATUS_RULES only name known states', () => {
  STATUS_RULES.forEach(({ state }) => assert.ok(STATUS_STATES.includes(state), state));
});

test('setStatus: renders the state, a glyph and the escaped text', () => {
  const doc = page();
  setStatus('Loading Page 1 of 2...');
  const status = doc.getElementById('tk-status');
  assert.equal(status.dataset.state, 'working');
  assert.ok(status.querySelector('svg.tk-icon-loader'), 'working shows the spinner');

  setStatus('<b>Export Complete</b>');
  assert.equal(status.dataset.state, 'ready');
  assert.ok(status.querySelector('.tk-status-dot'));
  assert.equal(status.querySelector('b'), null, 'text is escaped, not parsed');
  assert.equal(status.querySelector('.tk-status-text').textContent, '<b>Export Complete</b>');
});

test('setStatus: an explicit state wins; an unknown one falls back to the text', () => {
  const doc = page();
  const status = doc.getElementById('tk-status');
  setStatus('Export Complete', '', [], 'warn');
  assert.equal(status.dataset.state, 'warn');
  setStatus('Export Failed', '', [], 'nonsense');
  assert.equal(status.dataset.state, 'error');
});

test('setStatus: the live region announces state changes, not progress ticks', () => {
  const doc = page();
  const live = doc.getElementById('tk-status-live');

  setStatus('Loading Page 1 of 9...');
  assert.equal(live.textContent, 'Loading Page 1 of 9...');
  setStatus('Loading Page 2 of 9...');
  assert.equal(live.textContent, 'Loading Page 1 of 9...', 'same state: no new announcement');
  setStatus('Export Complete');
  assert.equal(live.textContent, 'Export Complete');
});

test('setStatus: the popover still lists modules', () => {
  const doc = page();
  setStatus('2 Modules Active', 'tip', ['A', 'B']);
  assert.equal(doc.getElementById('tk-status-popover-title').textContent, 'Active Modules (2)');
  assert.equal(doc.querySelectorAll('#tk-status-popover-list li').length, 2);
  assert.equal(doc.getElementById('tk-status').title, 'tip');
});
