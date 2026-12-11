/**
 * The settings dialog: sections, search, save state and Reset Section.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { Config, DEFAULT_CONFIG, SettingsStore } from '../src/core/config.js';
import { GLOBAL_SECTIONS, SettingsUI } from '../src/ui/settings.js';
import { PACING_PRESETS, SETTINGS_SECTIONS } from '../src/ui/settingsSections.js';

const GLOBALS = ['window', 'document', 'Event', 'KeyboardEvent', 'HTMLElement', 'Node'];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Boot a bare page with fresh defaults and open the dialog. */
function openDialog() {
  const dom = new JSDOM('<!DOCTYPE html><html><head></head><body><span id="tk-status"></span></body></html>', {
    url: 'https://example.test/Checklist.cfm/sid/4001/',
  });
  GLOBALS.forEach((name) => {
    global[name] = dom.window[name];
  });
  Object.assign(Config, SettingsStore.cloneDefaults());
  Config.global.settingsSaveDebounceMs = 10;
  SettingsUI._saveState = 'idle';
  SettingsUI._pendingApplies = null;
  SettingsUI._stylesInjected = false;
  SettingsUI._rebuildPersist();
  SettingsUI.open();
  const doc = dom.window.document;
  return { dom, doc, panel: doc.getElementById('tk-settings-panel') };
}

/** Let any debounced save finish before the page goes away. */
async function closeDialog(dom) {
  await wait(30);
  SettingsUI.close();
  dom.window.close();
  GLOBALS.forEach((name) => delete global[name]);
}

const saveText = (doc) => doc.querySelector('#tk-settings-save-state .tk-save-text').textContent;

test('every GLOBAL_SECTIONS key renders exactly once', async () => {
  const { dom, doc } = openDialog();
  GLOBAL_SECTIONS.flatMap((g) => g.fields).forEach(({ key }) => {
    const rows = doc.querySelectorAll(`[data-key="${key}"]`);
    assert.equal(rows.length, 1, `${key} rendered ${rows.length} time(s)`);
  });
  await closeDialog(dom);
});

test('every section can be opened from the sidebar and only it shows', async () => {
  const { dom, doc } = openDialog();
  SETTINGS_SECTIONS.forEach(({ id }) => {
    doc.querySelector(`.tk-nav-link[data-section="${id}"]`).click();
    const shown = Array.from(doc.querySelectorAll('.tk-settings-section')).filter((s) => !s.hidden);
    assert.deepEqual(shown.map((s) => s.id), [`tk-settings-section-${id}`]);
    assert.equal(doc.querySelector('.tk-nav-link[aria-current="page"]').dataset.section, id);
    assert.ok(doc.getElementById(`tk-settings-section-${id}`).querySelector('.tk-settings-section-body').children.length > 0, `${id} is empty`);
  });
  await closeDialog(dom);
});

test('the Developer group starts collapsed and opens when one of its sections is shown', async () => {
  const { dom, doc } = openDialog();
  const toggle = doc.getElementById('tk-nav-developer-toggle');
  assert.equal(toggle.getAttribute('aria-expanded'), 'false');
  assert.equal(doc.getElementById('tk-nav-group-developer').hidden, true);
  toggle.click();
  assert.equal(doc.getElementById('tk-nav-group-developer').hidden, false);
  await closeDialog(dom);
});

test('search finds a Developer field, shows its section and opens the group', async () => {
  const { dom, doc } = openDialog();
  SettingsUI._setSearch('set list enhancer');
  const perf = doc.getElementById('tk-settings-section-perf');
  assert.equal(perf.hidden, false, 'Performance shown');
  assert.equal(doc.getElementById('tk-nav-group-developer').hidden, false, 'Developer opened');
  const visible = Array.from(perf.querySelectorAll('[data-key]')).filter((r) => !r.classList.contains('tk-search-miss'));
  assert.deepEqual(visible.map((r) => r.dataset.key), ['setListEnhancerChunkSize']);
  assert.equal(doc.getElementById('tk-settings-section-general').hidden, true, 'General hidden');
  assert.equal(doc.getElementById('tk-settings-empty').hidden, true);

  SettingsUI._setSearch('zzz-no-such-setting');
  assert.equal(doc.getElementById('tk-settings-empty').hidden, false);
  assert.match(doc.getElementById('tk-settings-empty').textContent, /No settings match/);

  SettingsUI._setSearch('');
  assert.equal(doc.getElementById('tk-settings-empty').hidden, true);
  assert.equal(doc.querySelectorAll('.tk-search-miss').length, 0);
  await closeDialog(dom);
});

test('the footer says Saved for a live change and asks for a reload after a reload change', async () => {
  const { dom, doc } = openDialog();
  assert.equal(saveText(doc), 'Changes save automatically');
  assert.equal(doc.getElementById('tk-settings-reload').hidden, true);

  const dark = doc.querySelector('#tk-settings-section-general .tk-segment[data-value="dark"]');
  dark.click();
  assert.equal(Config.global.theme, 'dark');
  await wait(30);
  assert.equal(saveText(doc), 'Saved');
  assert.equal(doc.getElementById('tk-settings-reload').hidden, true);

  const moduleSwitch = doc.querySelector('.tk-settings-module-row .tk-switch');
  moduleSwitch.click();
  await wait(30);
  assert.match(saveText(doc), /reload the page to apply/);
  assert.equal(doc.getElementById('tk-settings-reload').hidden, false);

  // A later live change never downgrades the message.
  doc.querySelector('#tk-settings-section-general .tk-segment[data-value="light"]').click();
  await wait(30);
  assert.match(saveText(doc), /reload the page to apply/);
  await closeDialog(dom);
});

test('Reset Section restores only that section, after a confirmation', async () => {
  const { dom, doc } = openDialog();
  Config.global.exportBaseDelayMs = PACING_PRESETS.polite.exportBaseDelayMs;
  Config.global.exportRequestTimeoutMs = DEFAULT_CONFIG.global.exportRequestTimeoutMs + 1000;
  Config.global.theme = 'dark';
  SettingsUI._renderSectionBody('network');

  doc.querySelector('.tk-nav-link[data-section="network"]').click();
  const resetBtn = doc.getElementById('tk-settings-reset');
  assert.equal(resetBtn.hidden, false);
  resetBtn.click();
  assert.equal(doc.getElementById('tk-settings-reset-confirm').hidden, false);
  assert.match(doc.querySelector('.tk-reset-confirm-text').textContent, /^Reset 20 values\?$/);

  doc.getElementById('tk-settings-reset-yes').click();
  assert.equal(Config.global.exportBaseDelayMs, DEFAULT_CONFIG.global.exportBaseDelayMs);
  assert.equal(Config.global.exportRequestTimeoutMs, DEFAULT_CONFIG.global.exportRequestTimeoutMs);
  assert.equal(Config.global.theme, 'dark', 'General is untouched');
  await wait(30);
  assert.match(saveText(doc), /reload the page to apply/);
  await closeDialog(dom);
});

test('Reset Section is not offered where there is nothing to reset', async () => {
  const { dom, doc } = openDialog();
  ['backup', 'regex', 'routetest', 'diagnostics'].forEach((id) => {
    SettingsUI._showSection(id);
    assert.equal(doc.getElementById('tk-settings-reset').hidden, true, `${id} offers reset`);
  });
  await closeDialog(dom);
});

test('choosing a pacing preset writes its four values and marks it selected', async () => {
  const { dom, doc } = openDialog();
  const polite = doc.querySelector('.tk-preset-card[data-preset="polite"]');
  polite.click();
  Object.entries(PACING_PRESETS.polite).forEach(([key, value]) => assert.equal(Config.global[key], value));
  assert.equal(polite.getAttribute('aria-checked'), 'true');
  assert.equal(doc.querySelector('.tk-preset-card[data-preset="balanced"]').getAttribute('aria-checked'), 'false');
  await closeDialog(dom);
});

test('a custom pacing value explains which key made it custom', async () => {
  const { dom, doc } = openDialog();
  Config.global.exportJitterMaxMs = 1200;
  SettingsUI._renderSectionBody('network');
  const notice = doc.querySelector('#tk-settings-section-network .tk-notice');
  assert.equal(notice.hidden, false);
  assert.match(notice.textContent, /^Custom because Export jitter/i);
  assert.equal(doc.querySelector('.tk-preset-card[data-preset="custom"]').getAttribute('aria-checked'), 'true');
  await closeDialog(dom);
});

test('switches toggle with Space and Enter, and segmented controls move with arrow keys', async () => {
  const { dom, doc } = openDialog();
  const sw = doc.querySelector('.tk-settings-module-row .tk-switch');
  const before = sw.getAttribute('aria-checked');
  sw.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: ' ', bubbles: true }));
  assert.notEqual(sw.getAttribute('aria-checked'), before);
  sw.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  assert.equal(sw.getAttribute('aria-checked'), before);

  const auto = doc.querySelector('#tk-settings-section-general .tk-segment[data-value="auto"]');
  auto.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
  assert.equal(Config.global.theme, 'light');
  await closeDialog(dom);
});

test('toast duration offers the six steps and keeps an off-step value', async () => {
  const { dom, doc } = openDialog();
  let select = doc.querySelector('[data-key="toastDurationMs"] select');
  assert.deepEqual(Array.from(select.options, (o) => o.value), ['2000', '3000', '4000', '6000', '8000', '10000']);
  Config.global.toastDurationMs = 5250;
  SettingsUI._renderSectionBody('general');
  select = doc.querySelector('[data-key="toastDurationMs"] select');
  assert.equal(select.value, '5250');
  await closeDialog(dom);
});

test('the open section is remembered for the session', async () => {
  const { dom, doc } = openDialog();
  doc.querySelector('.tk-nav-link[data-section="modules"]').click();
  const stored = dom.window.sessionStorage.getItem('sctk.settings.section');
  await closeDialog(dom);
  assert.equal(stored, 'modules');
});

test('a pending change is written at once when the dialog closes and on pagehide', async () => {
  const { dom, doc } = openDialog();
  SettingsUI.init();
  const realSave = SettingsStore.save;
  let saves = 0;
  SettingsStore.save = () => { saves += 1; };
  // Long enough that only a flush can write within this test.
  Config.global.settingsSaveDebounceMs = 60000;
  SettingsUI._rebuildPersist();
  try {
    doc.querySelector('#tk-settings-section-general .tk-segment[data-value="dark"]').click();
    assert.equal(saves, 0, 'still waiting on the debounce');
    SettingsUI.close();
    assert.equal(saves, 1, 'close wrote the change');

    SettingsUI.open();
    doc.querySelector('#tk-settings-section-general .tk-segment[data-value="light"]').click();
    dom.window.dispatchEvent(new dom.window.Event('pagehide'));
    assert.equal(saves, 2, 'pagehide wrote the change');

    SettingsUI.close();
    assert.equal(saves, 2, 'nothing pending, nothing written');
  } finally {
    SettingsStore.save = realSave;
    Config.global.settingsSaveDebounceMs = 10;
    SettingsUI._rebuildPersist();
  }
  await closeDialog(dom);
});

test('Feedback tab under Toolkit lets users add, edit, remove, and reset positive feedback messages', async () => {
  const { dom, doc } = openDialog();
  doc.querySelector('.tk-nav-link[data-section="feedback"]').click();
  const section = doc.getElementById('tk-settings-section-feedback');
  assert.equal(section.hidden, false);

  const initialCount = DEFAULT_CONFIG.global.positiveFeedbackMessages.length;
  assert.equal(section.querySelectorAll('.tk-feedback-row').length, initialCount);

  section.querySelector('.tk-badge-add').click();
  const inputs = section.querySelectorAll('.tk-feedback-row input.tk-input');
  assert.equal(inputs.length, initialCount + 1);
  inputs[initialCount].value = 'Custom trade message!';
  inputs[initialCount].dispatchEvent(new dom.window.Event('input', { bubbles: true }));
  assert.equal(Config.global.positiveFeedbackMessages[initialCount], 'Custom trade message!');

  section.querySelectorAll('.tk-feedback-remove')[initialCount].click();
  assert.equal(Config.global.positiveFeedbackMessages.length, initialCount);

  section.querySelectorAll('.tk-feedback-remove')[0].click();
  assert.equal(Config.global.positiveFeedbackMessages.length, initialCount - 1);

  SettingsUI._resetSection('feedback');
  assert.deepEqual(Config.global.positiveFeedbackMessages, DEFAULT_CONFIG.global.positiveFeedbackMessages);
  await closeDialog(dom);
});

/** Words Title Case leaves lowercase unless they end the label. */
const MINOR_WORDS = new Set(['a', 'an', 'the', 'and', 'but', 'or', 'nor', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'per', 'to', 'via', 'vs']);

/** Lowercase words in a label that Title Case would capitalize. Sentences (ending in . ? !) are exempt. */
function titleCaseMisses(text) {
  const value = text.replace(/\s+/g, ' ').trim();
  if (!value || /[.?!]$/.test(value)) return [];
  const words = value.split(/[\s/(]+/).filter((w) => /^[A-Za-z]/.test(w));
  return words.filter((word, i) => i > 0 && /^[a-z]/.test(word) && (!MINOR_WORDS.has(word.replace(/\W+$/, '')) || i === words.length - 1));
}

test('dialog labels, headings, buttons, options and accessible names are Title Case', async () => {
  const { dom, doc } = openDialog();
  const dev = doc.querySelector('.tk-nav-group-toggle');
  if (dev && dev.getAttribute('aria-expanded') !== 'true') dev.click();
  const misses = [];
  const selectors = [
    '.tk-nav-label', '.tk-settings-section h3', '.tk-settings-group h4', '.tk-field-label', '.tk-mini-label',
    '.tk-preset-name', '.tk-pill', 'button:not(.tk-preset-card)', 'option', '.tk-tester-label', '.tk-route-editor-title',
  ];
  SETTINGS_SECTIONS.forEach(({ id }) => {
    doc.querySelector(`.tk-nav-link[data-section="${id}"]`).click();
  });
  doc.querySelectorAll(selectors.join(',')).forEach((node) => {
    const text = node.textContent;
    titleCaseMisses(text).forEach((word) => misses.push(`"${text.trim()}" (${word})`));
  });
  doc.querySelectorAll('#tk-settings-panel [aria-label]').forEach((node) => {
    const text = node.getAttribute('aria-label');
    titleCaseMisses(text).forEach((word) => misses.push(`aria-label "${text}" (${word})`));
  });
  assert.deepEqual([...new Set(misses)], []);
  await closeDialog(dom);
});

test('Title Case check flags lowercase words and allows minor ones', () => {
  assert.deepEqual(titleCaseMisses('Toolbar & badges'), ['badges']);
  assert.deepEqual(titleCaseMisses('Maximum Toasts on Screen'), []);
  assert.deepEqual(titleCaseMisses('Search Links Open in'), ['in']);
  assert.deepEqual(titleCaseMisses('Auto follows your operating system.'), []);
});
