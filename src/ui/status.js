/**
 * The toolbar's right-hand status readout.
 *
 * Split out from the toolbar itself so that long-running work — the export
 * runner in particular — can report progress without importing the toolbar and
 * creating a cycle back through the badges that started it. `icons.js` and
 * `core/` are leaf modules, so importing them here keeps that guarantee.
 */

import { Log } from '../core/log.js';
import { Utils } from '../core/utils.js';
import { icon } from './icons.js';

/** @typedef {"ready"|"working"|"warn"|"blocked"|"error"} StatusState */

/** Every state the status pill can show. */
export const STATUS_STATES = Object.freeze(['ready', 'working', 'warn', 'blocked', 'error']);

/**
 * Text → state rules, first match wins. A string that matches no rule is
 * `ready`. Patterns are anchored to the start so a word later in a set name
 * ("Processing Plant Blocked Shots") cannot change the state.
 *
 * New call sites whose text fits none of these should pass `state` explicitly.
 *
 * @type {ReadonlyArray<{state: StatusState, pattern: RegExp}>}
 */
export const STATUS_RULES = Object.freeze([
  { state: 'blocked', pattern: /^Export blocked\b/i },
  { state: 'error', pattern: /^Export (failed|timed out)\b/i },
  { state: 'warn', pattern: /^(Pausing|Throttled|Export capped)\b/i },
  { state: 'working', pattern: /^(Initializing|Exporting|Loading|Calculating|Assessing|Parsing|Processing|Fetching)\b/i },
]);

/**
 * Infer a status state from its text. Pure.
 *
 * @param {string} text
 * @returns {StatusState}
 */
export function resolveStatusState(text) {
  const value = String(text ?? '');
  const rule = STATUS_RULES.find(({ pattern }) => pattern.test(value));
  return rule ? rule.state : 'ready';
}

/**
 * @param {string} text
 * @param {string} [tooltipText]
 * @param {string[]} [modulesList]
 * @param {StatusState|null} [state] overrides the text rules; an unknown value
 *   is ignored
 */
export function setStatus(text, tooltipText = '', modulesList = [], state = null) {
  const status = document.getElementById('tk-status');
  if (!status) return;

  if (state !== null && state !== undefined && !STATUS_STATES.includes(state)) {
    Log(`setStatus: unknown state '${state}' ignored; inferring from text.`, 'debug');
  }
  const resolved = STATUS_STATES.includes(state) ? state : resolveStatusState(text);
  const previous = status.dataset.state;
  status.dataset.state = resolved;

  const glyph = resolved === 'working'
    ? icon('loader')
    : '<span class="tk-status-dot" aria-hidden="true"></span>';
  status.innerHTML = `${glyph}<span class="tk-status-text">${Utils.escape.html(text)}</span>`;
  if (tooltipText) status.title = tooltipText;

  // Announce state changes only (a run starting or ending), not every
  // "Loading Page N of M" tick.
  const live = document.getElementById('tk-status-live');
  if (live && resolved !== previous) live.textContent = text;

  const titleEl = document.getElementById('tk-status-popover-title');
  const listEl = document.getElementById('tk-status-popover-list');

  if (titleEl && listEl) {
    const list = Array.isArray(modulesList) && modulesList.length > 0
      ? modulesList
      : [];

    if (list.length > 0) {
      titleEl.textContent = `Active Modules (${list.length})`;
      listEl.innerHTML = list.map((m) => `<li>${Utils.escape.html(m)}</li>`).join('');
    } else {
      titleEl.textContent = 'Status Details';
      listEl.innerHTML = `<li>${Utils.escape.html(text)}</li>`;
    }
  }
}

/** @param {string} id */
export function enableAction(id) {
  const btn = document.getElementById(id);
  if (btn) btn.disabled = false;
}
