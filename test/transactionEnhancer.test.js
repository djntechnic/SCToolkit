import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import {
  CONFLICT_TTL_MS,
  COUNTRY_CACHE_KEY,
  COUNTRY_CACHE_TTL_MS,
  COUNTRY_STATUS,
  UNKNOWN_REASON,
  findProposedPartners,
  flagProposedPartners,
  markPartner,
  parseMemberCountry,
  profileHandle,
  readCountryCache,
  captureTransactionWarnings,
  collectPackingSlip,
  draftPositiveFeedback,
  evaluateFeedbackControl,
  evaluatePackingSlipState,
  highlightEditItems,
  highlightRemoveItems,
  hasMailingInfo,
  loadConflicts,
  pickPositiveFeedbackMessage,
  resolvePartnerUsername,
  resolveTransactionId
} from '../src/modules/transactionEnhancer.js';
import { Config, DEFAULT_CONFIG } from '../src/core/config.js';
import { resolveModules } from '../src/core/registry.js';
import { Routes } from '../src/core/routes.js';
import { ModuleRegistry } from '../src/core/registry.js';

const BASE = 'https://www.tcdb.com/YourTransactions.cfm';
const OVERVIEW_URL = `${BASE}?MODE=ViewDetails&TransactionID=1144353`;

const real = (name) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/real/transaction-${name}.html`, import.meta.url)), 'utf8');

function page(html, url = OVERVIEW_URL) {
  const { window } = new JSDOM(html, { url });
  global.window = window;
  global.document = window.document;
  return window.document;
}

function memoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k)
  };
}

/** A completed trade, which shows the Mailing Info section. */
const overviewWithMailingInfo = () =>
  page(real('mailing'), `${BASE}?MODE=ViewDetails&TransactionID=1143344`);

const slipButton = (doc) => doc.getElementById('sctk-packing-slip-btn');
const overlay = (doc) => doc.getElementById('sctk-slip-overlay');

test.afterEach(() => {
  delete global.window;
  delete global.document;
});

// --- routing ----------------------------------------------------------------

test('transaction routes and module resolution', () => {
  page('', `${BASE}?MODE=EditItems1&TransactionID=1`);
  assert.equal(Routes.isTransactions(), true);
  assert.equal(Routes.isTransactionEditItems(), true);
  assert.equal(Routes.isTransactionRemoveItems(), false);

  page('', `${BASE}?MODE=EditItems2&TransactionID=1`);
  assert.equal(Routes.isTransactionEditItems(), true, 'the partner side lists requested cards');

  page('', `${BASE}?MODE=RemoveItems`);
  assert.equal(Routes.isTransactionRemoveItems(), true);

  page('', 'https://www.tcdb.com/Checklist.cfm?MODE=RemoveItems');
  assert.equal(Routes.isTransactions(), false);
  assert.equal(Routes.isTransactionRemoveItems(), false);

  assert.ok(resolveModules(OVERVIEW_URL).some((m) => m.id === 'transactionEnhancer'));
});

test('resolveTransactionId: query string, then hidden input', () => {
  assert.equal(resolveTransactionId(page('', OVERVIEW_URL)), '1144353');
  assert.equal(resolveTransactionId(page(real('remove-items'), `${BASE}?MODE=RemoveItems`)), '1144353');
  assert.equal(resolveTransactionId(page('', BASE)), null);
});

// --- gating -----------------------------------------------------------------

test('hasMailingInfo: only a Mailing Info link inside a card header counts', () => {
  assert.equal(hasMailingInfo(overviewWithMailingInfo()), true);
  const doc = page(real('overview'));
  assert.equal(hasMailingInfo(doc), false);
  doc.body.insertAdjacentHTML('beforeend', '<p><a href="#MailingInfo">Mailing Info</a></p>');
  assert.equal(hasMailingInfo(doc), false);
});

test('packing slip button sits once on the Transactions header line', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  evaluatePackingSlipState(doc);
  assert.equal(doc.querySelectorAll('#sctk-packing-slip-btn').length, 1);
  assert.ok(doc.querySelector('h1.site').closest('tr').contains(slipButton(doc)));
});

test('the button is styled like Options and sits to its right', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  const btn = slipButton(doc);
  assert.deepEqual([...btn.classList], ['btn', 'btn-sm', 'btn-primary']);
  assert.ok(btn.previousElementSibling.matches('.btn-group'));
  assert.match(btn.previousElementSibling.textContent, /Options/);
});

test('no button on a page that is not a transaction overview', () => {
  const doc = page(real('edit-items'), `${BASE}?MODE=EditItems1&TransactionID=1144353`);
  evaluatePackingSlipState(doc);
  assert.equal(slipButton(doc), null);
});

test('Mailing Info in the card header enables the button', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  assert.equal(slipButton(doc).disabled, false);
  assert.equal(slipButton(doc).getAttribute('aria-disabled'), 'false');
});

test('without Mailing Info the button is disabled and explains why', () => {
  const doc = page(real('overview'));
  evaluatePackingSlipState(doc);
  const btn = slipButton(doc);
  assert.equal(btn.disabled, true);
  assert.equal(btn.getAttribute('aria-disabled'), 'true');
  assert.match(btn.title, /Mailing Info/);
  btn.click();
  assert.equal(overlay(doc), null);
});

test('collectPackingSlip reads both addresses and both sides of the trade', () => {
  const slip = collectPackingSlip(overviewWithMailingInfo());
  assert.equal(slip.transactionId, '1143344');
  assert.equal(slip.type, 'Trade');
  assert.equal(slip.accepted, 'Sat, 11/28/2026 9:26 AM');
  assert.deepEqual(slip.from, { user: 'example_user', address: ['Alex Example', '456 Example Ave', 'Sampleton, TX 00002'] });
  assert.deepEqual(slip.to, { user: 'partner_user', address: ['Pat Partner', '123 Sample St', 'Testville, NE 00001-0000'] });
  assert.deepEqual(slip.sending[1], {
    qty: 1, sport: 'Baseball', description: '2022 Donruss - Liberty #251 Bryce Harper', notes: 'R88'
  });
  assert.equal(slip.sending.length, 2);
  assert.equal(slip.receiving.length, 2);
  assert.match(slip.receiving[0].description, /Rob Refsnyder/);
});

test('the slip is laid out as a company packing slip', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();
  const text = (selector) => doc.querySelector(selector).textContent;
  assert.match(text('.sctk-slip-brand'), /Trading Card Database/);
  assert.match(text('.sctk-slip-meta'), /1143344/);
  assert.match(text('.sctk-slip-from'), /Ship From.*Alex Example.*456 Example Ave/);
  assert.match(text('.sctk-slip-to'), /Ship To.*Pat Partner.*123 Sample St/);
  assert.match(text('.sctk-slip-sending'), /Enclosed in This Package: partner_user Receives.*Bryce Harper/);
  assert.match(text('.sctk-slip-sending'), /Line Items: 2 · Total Cards: 2/);
  assert.match(text('.sctk-slip-receiving'), /In Exchange: example_user Receives.*Alex Faedo/);
  assert.doesNotMatch(text('.sctk-slip-sending'), /Alex Faedo/);
});

test('the modal requires Ship Method before printing, then prints and cancels', () => {
  const doc = overviewWithMailingInfo();
  let printed = 0;
  doc.defaultView.print = () => { printed++; };
  evaluatePackingSlipState(doc);
  slipButton(doc).click();

  doc.getElementById('sctk-slip-print').click();
  assert.equal(printed, 0);
  assert.equal(doc.getElementById('sctk-slip-ship-method').classList.contains('is-error'), true);

  doc.querySelector('[data-method="PWE"]').click();
  doc.getElementById('sctk-slip-print').click();
  assert.equal(printed, 1);
  doc.getElementById('sctk-slip-cancel').click();
  assert.equal(overlay(doc), null);
  assert.equal(doc.body.classList.contains('sctk-slip-open'), false);
});

test('sticky header excludes B&W Print Optimized label and footer excludes Packed By and Reference label', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();

  const controls = doc.querySelector('.sctk-slip-controls');
  assert.ok(controls.querySelector('#sctk-slip-print'));
  assert.ok(controls.querySelector('#sctk-slip-cancel'));
  assert.doesNotMatch(controls.textContent, /B&W Print Optimized/i);

  const sheetText = doc.querySelector('.sctk-slip-sheet').textContent;
  assert.doesNotMatch(sheetText, /Packed By/i);
  assert.doesNotMatch(sheetText, /Reference.*Not Enclosed/i);
  assert.ok(doc.querySelector('.sctk-slip-footer'));
});

test('Confirmed Checks and Show Only Sent toggles update the slip sheet', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();

  const confirmAll = doc.getElementById('sctk-slip-confirm-all');
  const boxes = Array.from(doc.querySelectorAll('.sctk-slip-sending .sctk-slip-check'));
  assert.equal(boxes.length, 2);
  assert.equal(boxes.every((b) => !b.checked), true);

  confirmAll.checked = true;
  confirmAll.dispatchEvent(new doc.defaultView.Event('change'));
  assert.equal(boxes.every((b) => b.checked), true);

  boxes[0].checked = false;
  boxes[0].dispatchEvent(new doc.defaultView.Event('change'));
  assert.equal(confirmAll.checked, false);

  const sentOnly = doc.getElementById('sctk-slip-sent-only');
  const receiving = doc.querySelector('.sctk-slip-receiving');
  const footer = doc.querySelector('.sctk-slip-footer');
  assert.equal(receiving.hidden, false);
  assert.equal(footer.hidden, false);

  sentOnly.checked = true;
  sentOnly.dispatchEvent(new doc.defaultView.Event('change'));
  assert.equal(receiving.hidden, true);
  assert.equal(footer.hidden, false);
});

test('Tracking Number and QR code show only for USPS or Global Post with a value, and Ship Date populates footer', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();

  const trackingField = doc.getElementById('sctk-slip-tracking-field');
  const trackingInput = doc.getElementById('sctk-slip-tracking-input');
  const footerTrackingLine = doc.getElementById('sctk-slip-footer-tracking-line');
  const footerQr = doc.getElementById('sctk-slip-footer-qr');
  const footerMethod = doc.getElementById('sctk-slip-footer-method');
  const footerDate = doc.getElementById('sctk-slip-footer-date');
  const shipDate = doc.getElementById('sctk-slip-ship-date');

  // Initially unselected -> tracking hidden everywhere
  assert.equal(trackingField.hidden, true);
  assert.equal(footerTrackingLine.hidden, true);
  assert.equal(footerQr.hidden, true);

  // PWE -> still hidden everywhere
  doc.querySelector('[data-method="PWE"]').click();
  assert.equal(footerMethod.textContent, 'PWE');
  assert.equal(trackingField.hidden, true);
  assert.equal(footerTrackingLine.hidden, true);
  assert.equal(footerQr.hidden, true);

  // USPS with empty tracking -> input visible, footer tracking & QR hidden
  doc.querySelector('[data-method="USPS"]').click();
  assert.equal(footerMethod.textContent, 'USPS');
  assert.equal(trackingField.hidden, false);
  assert.equal(footerTrackingLine.hidden, true);
  assert.equal(footerQr.hidden, true);

  // USPS with valid tracking -> footer tracking & SVG QR visible with "Scan to Track"
  trackingInput.value = '9400 1118 9922 3344 5566 77';
  trackingInput.dispatchEvent(new doc.defaultView.Event('input'));
  assert.equal(footerTrackingLine.hidden, false);
  assert.match(footerTrackingLine.textContent, /9400 1118 9922 3344 5566 77/);
  assert.equal(footerQr.hidden, false);
  assert.ok(footerQr.querySelector('svg.sctk-slip-qr-svg'));
  assert.match(footerQr.textContent, /Scan to Track/);
  assert.match(doc.getElementById('sctk-slip-tracking-hint').textContent, /USPS · 22 Digits Valid/);

  // Switching back to PWE hides header & footer tracking + QR
  doc.querySelector('[data-method="PWE"]').click();
  assert.equal(trackingField.hidden, true);
  assert.equal(footerTrackingLine.hidden, true);
  assert.equal(footerQr.hidden, true);

  // Global Post shows it again with existing value
  doc.querySelector('[data-method="Global Post"]').click();
  assert.equal(trackingField.hidden, false);
  assert.equal(footerTrackingLine.hidden, false);
  assert.equal(footerQr.hidden, false);

  // Ship Date updates footer Date Shipped
  shipDate.value = '2027-01-15';
  shipDate.dispatchEvent(new doc.defaultView.Event('input'));
  assert.equal(footerDate.textContent, '01/15/2027');
});

test('USPS and Global Post tracking validation flags all-letter and short values in red', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();

  const trackingInput = doc.getElementById('sctk-slip-tracking-input');
  const hint = doc.getElementById('sctk-slip-tracking-hint');

  doc.querySelector('[data-method="USPS"]').click();

  // All letters -> red error
  trackingInput.value = 'ddddddddddddddddddddddddd';
  trackingInput.dispatchEvent(new doc.defaultView.Event('input'));
  assert.equal(hint.classList.contains('is-error'), true);
  assert.equal(trackingInput.classList.contains('is-error'), true);
  assert.match(hint.textContent, /Must Contain Digits/);

  // Too short numeric -> red error
  trackingInput.value = '9400111899';
  trackingInput.dispatchEvent(new doc.defaultView.Event('input'));
  assert.equal(hint.classList.contains('is-error'), true);
  assert.match(hint.textContent, /Too Short for USPS/);

  // Valid S10 international -> green valid
  trackingInput.value = 'LZ123456789US';
  trackingInput.dispatchEvent(new doc.defaultView.Event('input'));
  assert.equal(hint.classList.contains('is-valid'), true);
  assert.equal(hint.classList.contains('is-error'), false);

  // Global Post short value -> red error
  doc.querySelector('[data-method="Global Post"]').click();
  trackingInput.value = 'GP12345';
  trackingInput.dispatchEvent(new doc.defaultView.Event('input'));
  assert.equal(hint.classList.contains('is-error'), true);
  assert.match(hint.textContent, /Too Short/);

  // Global Post valid value -> green valid
  trackingInput.value = 'GP12345678901234';
  trackingInput.dispatchEvent(new doc.defaultView.Event('input'));
  assert.equal(hint.classList.contains('is-valid'), true);
  assert.equal(hint.classList.contains('is-error'), false);
});

test('missing addresses report that it cannot generate', () => {
  const doc = overviewWithMailingInfo();
  doc.querySelector('a[name="MailingInfo"]').closest('.accordion-item').querySelector('.accordion-body').remove();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();
  assert.equal(overlay(doc), null);
  assert.match(doc.querySelector('.tk-toast-message').textContent, /Cannot generate.*mailing addresses/);
});

test('Escape closes the modal', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();
  doc.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(overlay(doc), null);
});

test('enabled button with no readable items reports it cannot generate', () => {
  const doc = overviewWithMailingInfo();
  doc.querySelector('a[name="Items"]').closest('.accordion-item').remove();
  evaluatePackingSlipState(doc);
  slipButton(doc).click();
  assert.equal(overlay(doc), null);
  assert.match(doc.querySelector('.tk-toast-message').textContent, /Cannot generate/);
});

// --- conflict memory --------------------------------------------------------

test('captureTransactionWarnings stores card ids and labels from the real warning', () => {
  const storage = memoryStorage();
  const record = captureTransactionWarnings(page(real('overview')), '1144353', storage, 1000);
  assert.ok(record.cardIds.includes('19440119'));
  assert.ok(record.cardLabels.includes('2022 Topps Chrome - 1987 Topps Baseball 35th Anniversary #87BC-1 Mike Trout'));
  assert.equal(record.cardLabels.some((l) => /ID:/.test(l)), false);
  assert.equal(record.cardIds.includes('1922136'), false, 'ordinary trade items are not conflicts');
  assert.deepEqual(loadConflicts('1144353', storage, 1000), record);
});

test('an overview without a warning clears the stored record', () => {
  const storage = memoryStorage();
  captureTransactionWarnings(page(real('overview')), '1144353', storage);
  const doc = page(real('overview'));
  doc.querySelector('.alert-warning').remove();
  captureTransactionWarnings(doc, '1144353', storage);
  assert.equal(loadConflicts('1144353', storage), null);
  assert.equal(loadConflicts(null, storage), null);
});

test('a page that is not the overview leaves the record alone', () => {
  const storage = memoryStorage();
  captureTransactionWarnings(page(real('overview')), '1144353', storage);
  captureTransactionWarnings(page(real('edit-items')), '1144353', storage);
  assert.ok(loadConflicts('1144353', storage));
});

test('the latest fallback expires; the keyed record does not', () => {
  const storage = memoryStorage();
  captureTransactionWarnings(page(real('overview')), '1144353', storage, 0);
  assert.ok(loadConflicts(null, storage, CONFLICT_TTL_MS));
  assert.equal(loadConflicts(null, storage, CONFLICT_TTL_MS + 1), null);
  assert.ok(loadConflicts('1144353', storage, CONFLICT_TTL_MS + 1));
  assert.equal(loadConflicts('999', storage, 0), null, 'never borrows another transaction');
});

test('corrupt storage is ignored', () => {
  const storage = memoryStorage();
  storage.setItem('sctk_tx_conflicts_1', '{nope');
  assert.equal(loadConflicts('1', storage), null);
});

// --- cross-page highlighting ------------------------------------------------

function seeded(cardIds, cardLabels = []) {
  const storage = memoryStorage();
  storage.setItem('sctk_tx_conflicts_1144353', JSON.stringify({
    transactionId: '1144353', timestamp: Date.now(), cardIds, cardLabels
  }));
  return storage;
}

test('highlightEditItems marks matching rows once, by card id', () => {
  const doc = page(real('edit-items'), `${BASE}?MODE=EditItems1&TransactionID=1144353`);
  const storage = seeded(['1922136', '1953533']);
  assert.equal(highlightEditItems(doc, '1144353', storage), 2);
  highlightEditItems(doc, '1144353', storage);
  const rows = doc.querySelectorAll('.sctk-tx-conflict-row');
  assert.equal(rows.length, 2);
  assert.match(rows[0].textContent, /Brad Radke/);
  assert.equal(doc.querySelectorAll('.sctk-tx-conflict-badge').length, 2);
  assert.match(rows[0].querySelector('.sctk-tx-conflict-badge').textContent, /In Other Trade/);
});

test('highlightRemoveItems matches data-value card ids and selects them all', () => {
  const doc = page(real('remove-items'), `${BASE}?MODE=RemoveItems`);
  assert.equal(highlightRemoveItems(doc, seeded(['1922136', '1953533'])), 2);
  const rows = doc.querySelectorAll('.selectable-item.sctk-tx-conflict-row');
  assert.equal(rows.length, 2);
  assert.match(rows[0].textContent, /\[Conflict\]/);

  const all = doc.getElementById('sctk-tx-select-conflicts');
  assert.equal(all.textContent, 'Select All Conflicted (2)');
  assert.equal(all.type, 'button', 'must not submit the removal form');
  rows[0].querySelector('input').checked = true;
  let clicks = 0;
  rows.forEach((r) => r.addEventListener('click', () => clicks++));
  all.click();
  assert.equal(doc.querySelectorAll('input.item-checkbox:checked').length, 2);
  assert.equal(clicks, 1, 'already-checked rows are not toggled off');
});

test('highlightRemoveItems falls back to normalized text when a row has no card id', () => {
  const doc = page(
    '<form name="form1"><div><input type="checkbox" value="x"><span class="item-text">  1998 Pacific  Revolution #85 Brad Radke SN99 </span></div>'
    + '<div><input type="checkbox" value="y"><span class="item-text">1998 Pacific Revolution #8 Brad Radke</span></div></form>',
    `${BASE}?MODE=RemoveItems`
  );
  const storage = memoryStorage();
  storage.setItem('sctk_tx_conflicts_latest', JSON.stringify({
    transactionId: '1', timestamp: Date.now(), cardIds: [], cardLabels: ['1998 pacific revolution #85 brad radke sn99']
  }));
  assert.equal(highlightRemoveItems(doc, storage), 1);
});

test('no stored record means no changes', () => {
  const doc = page(real('remove-items'), `${BASE}?MODE=RemoveItems`);
  assert.equal(highlightRemoveItems(doc, memoryStorage()), 0);
  assert.equal(doc.getElementById('sctk-tx-select-conflicts'), null);
});

// --- give feedback ----------------------------------------------------------

const feedbackButton = (doc) => doc.getElementById('sctk-give-feedback-btn');
const memberFeedbackHtml = () => `
  <form name="CFForm_1" id="CFForm_1" action="?ACTION=ADD" method="post">
    <div class="btn-group" role="group" aria-label="Rating">
      <input type="radio" class="btn-check" name="Rating" id="ratingNegative" value="0">
      <input type="radio" class="btn-check" name="Rating" id="ratingNeutral" value="">
      <input type="radio" class="btn-check" name="Rating" id="ratingPositive" value="100">
    </div>
    <textarea name="Comment" rows="6" class="form-control"></textarea>
    <button type="submit" class="btn btn-primary" id="submit_button" name="submit" disabled>Submit Feedback</button>
  </form>
`;

test('MemberFeedback.cfm?MODE=ADD route and module resolution', () => {
  const url = 'https://www.tcdb.com/MemberFeedback.cfm/mikerox?MODE=ADD';
  page('', url);
  assert.equal(Routes.isMemberFeedbackAdd(), true);
  assert.ok(resolveModules(url).some((m) => m.id === 'transactionEnhancer'));

  page('', 'https://www.tcdb.com/MemberFeedback.cfm/mikerox');
  assert.equal(Routes.isMemberFeedbackAdd(), false);
});

test('Give Feedback button sits to the right of Generate Packing Slip only when Mailing Info is present', () => {
  const doc = overviewWithMailingInfo();
  evaluatePackingSlipState(doc);
  evaluateFeedbackControl(doc);
  evaluateFeedbackControl(doc);

  assert.equal(doc.querySelectorAll('#sctk-give-feedback-btn').length, 1);
  const btn = feedbackButton(doc);
  assert.deepEqual([...btn.classList], ['btn', 'btn-sm', 'btn-primary']);
  assert.equal(btn.textContent, 'Give Feedback');
  assert.equal(btn.previousElementSibling, slipButton(doc));

  const noMailing = page(real('overview'));
  evaluatePackingSlipState(noMailing);
  evaluateFeedbackControl(noMailing);
  assert.equal(feedbackButton(noMailing), null);

  const editItems = page(real('edit-items'), `${BASE}?MODE=EditItems1&TransactionID=1144353`);
  evaluateFeedbackControl(editItems);
  assert.equal(feedbackButton(editItems), null);
});

test('clicking Give Feedback opens MemberFeedback.cfm/{partner}?MODE=ADD in a background tab', () => {
  const doc = overviewWithMailingInfo();
  assert.equal(resolvePartnerUsername(doc), 'partner_user');
  evaluatePackingSlipState(doc);
  evaluateFeedbackControl(doc);

  const opened = [];
  global.GM_openInTab = (url, opts) => { opened.push({ url, opts }); };
  try {
    feedbackButton(doc).click();
  } finally {
    delete global.GM_openInTab;
  }

  assert.equal(opened.length, 1);
  assert.equal(opened[0].url, 'https://www.tcdb.com/MemberFeedback.cfm/partner_user?MODE=ADD');
  assert.equal(opened[0].opts.active, false);
  assert.equal(opened[0].opts.loadInBackground, true);
});

test('draftPositiveFeedback selects Positive, enables submit, populates comment, and never submits', () => {
  const doc = page(memberFeedbackHtml(), 'https://www.tcdb.com/MemberFeedback.cfm/mikerox?MODE=ADD');
  let submitted = false;
  doc.getElementById('CFForm_1').addEventListener('submit', (e) => {
    e.preventDefault();
    submitted = true;
  });

  const pool = ['Great trade!', 'Smooth transaction!'];
  const drafted = draftPositiveFeedback(doc, pool);
  assert.equal(drafted, true);
  assert.equal(doc.getElementById('ratingPositive').checked, true);
  assert.equal(doc.getElementById('submit_button').disabled, false);
  assert.ok(pool.includes(doc.querySelector('textarea[name="Comment"]').value));
  assert.equal(submitted, false);

  // Calling again does not overwrite existing rating/comment.
  doc.querySelector('textarea[name="Comment"]').value = 'Edited by user';
  assert.equal(draftPositiveFeedback(doc, pool), false);
  assert.equal(doc.querySelector('textarea[name="Comment"]').value, 'Edited by user');
});

test('pickPositiveFeedbackMessage falls back to DEFAULT_CONFIG when configured pool is empty', () => {
  const prev = Config.global.positiveFeedbackMessages;
  try {
    Config.global.positiveFeedbackMessages = ['  ', ''];
    const msg = pickPositiveFeedbackMessage();
    assert.ok(DEFAULT_CONFIG.global.positiveFeedbackMessages.includes(msg));
  } finally {
    Config.global.positiveFeedbackMessages = prev;
  }
});

// --- partner country (Proposed tab) -----------------------------------------

const PROPOSED_URL = `${BASE}?MODE=Proposed`;
const fixture = (name) =>
  readFileSync(fileURLToPath(new URL(`./fixtures/real/${name}.html`, import.meta.url)), 'utf8');

/**
 * The Completed tab capture; the Proposed tab uses the same table. The
 * sanitizer pseudonymises profile links before it rewrites the owner's handle
 * in plain text, so the owner's rows link to collector1 while data-username
 * reads example_user. The test aligns the two, as on the live page.
 */
function proposedPage(html = fixture('transaction-list')) {
  const doc = page(html, PROPOSED_URL);
  doc.querySelector('[data-username]').setAttribute('data-username', 'collector1');
  return doc;
}

const usProfile = () => fixture('member-profile');
const foreignProfile = () => fixture('member-profile-non-us');
const noCountryProfile = () => fixture('member-profile-no-country');
const parse = (html) => new JSDOM(html).window.document;

/** A stand-in for fetchPageWithRetry: profile HTML by handle, US by default. */
function fakeFetch(byHandle = {}) {
  const calls = [];
  const fetchPage = async (url) => {
    calls.push(url);
    const handle = decodeURIComponent(url.replace(/^\/Profile\.cfm\//, ''));
    const body = byHandle[handle];
    if (body instanceof Error) throw body;
    return { text: async () => body ?? usProfile() };
  };
  fetchPage.calls = calls;
  return fetchPage;
}

const run = (doc, fetchPage, storage = memoryStorage(), extra = {}) =>
  flagProposedPartners(doc, { storage, fetchPage, cooldownMinutes: () => 0, ...extra });

const rowOf = (doc, handle) =>
  doc.querySelector(`table.table-hover a[href="/Profile.cfm/${handle}"]`).closest('tr');

test('Proposed and Offers routes: match MODE=Proposed and MODE=Offers only, and the action is on by default', () => {
  page('', PROPOSED_URL);
  assert.equal(Routes.isTransactionProposed(), true);
  assert.equal(Routes.isTransactionOffers(), false);
  page('', `${BASE}?mode=proposed`);
  assert.equal(Routes.isTransactionProposed(), true, 'MODE is case-insensitive');
  page('', `${BASE}?MODE=Offers`);
  assert.equal(Routes.isTransactionOffers(), true);
  assert.equal(Routes.isTransactionProposed(), false);
  page('', `${BASE}?mode=offers`);
  assert.equal(Routes.isTransactionOffers(), true, 'MODE is case-insensitive');
  page('', `${BASE}?MODE=PROPOSE`);
  assert.equal(Routes.isTransactionProposed(), false, 'the Create form is not the Proposed tab');
  assert.equal(Routes.isTransactionOffers(), false);
  page('', `${BASE}?MODE=Completed`);
  assert.equal(Routes.isTransactionProposed(), false);
  assert.equal(Routes.isTransactionOffers(), false);

  assert.equal(DEFAULT_CONFIG.modules.transactionEnhancer.actions.proposedCountryFlag, true);
  const mod = ModuleRegistry.find((m) => m.id === 'transactionEnhancer');
  assert.ok(mod.actionLabels.proposedCountryFlag, 'the toggle is labelled in Settings');
});

test('parseMemberCountry: real profile reads as United States with flagSrc', () => {
  assert.deepEqual(parseMemberCountry(parse(usProfile())), {
    status: COUNTRY_STATUS.US,
    code: 'US',
    name: 'United States',
    flagSrc: '/Images/Flags/32/US-United-States-Flag-icon.png'
  });
});

test('parseMemberCountry: a non-US flag gives code, name and the site flag path', () => {
  assert.deepEqual(parseMemberCountry(parse(foreignProfile())), {
    status: COUNTRY_STATUS.FOREIGN,
    code: 'CA',
    name: 'Canada',
    flagSrc: '/Images/Flags/32/CA-Canada-Flag-icon.png'
  });
});

test('parseMemberCountry: a real profile with no Location row is unknown', () => {
  assert.deepEqual(parseMemberCountry(parse(noCountryProfile())), {
    status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.NONE_LISTED
  });
});

test('parseMemberCountry: a Location row with no flag is unknown', () => {
  const noFlag = usProfile().replace(/<img loading="lazy" src="\/Images\/Flags\/[^>]*>/, '');
  assert.equal(parseMemberCountry(parse(noFlag)).status, COUNTRY_STATUS.UNKNOWN);
});

test('parseMemberCountry: only a flag inside the Location row counts, and only site paths are kept', () => {
  const outside = '<table><tr><td><strong>Location:</strong></td><td>Somewhere</td></tr></table>'
    + '<img src="/Images/Flags/32/CA-Canada-Flag-icon.png" title="Canada">';
  assert.equal(parseMemberCountry(parse(outside)).status, COUNTRY_STATUS.UNKNOWN);

  const offSite = foreignProfile().replace('/Images/Flags/32/CA-Canada-Flag-icon.png', 'https://evil.example/Images/Flags/x.png');
  const result = parseMemberCountry(parse(offSite));
  assert.equal(result.status, COUNTRY_STATUS.FOREIGN);
  assert.equal(result.flagSrc, null, 'an off-site image is never copied into the page');
});

test('findProposedPartners: one partner per row, the signed-in member excluded', () => {
  const doc = proposedPage();
  const partners = findProposedPartners(doc);
  assert.equal(partners.has('collector1'), false, 'the signed-in member is never a partner');
  assert.equal(partners.size, 9);
  const rows = doc.querySelectorAll('table.table-hover tr');
  const dataRows = Array.from(rows).filter((tr) => tr.querySelector('a[href*="/Profile.cfm/"]'));
  assert.equal(dataRows.length, 9);
});

test('findProposedPartners: no signed-in member means nothing is checked', () => {
  const doc = page(fixture('transaction-list'), PROPOSED_URL);
  doc.querySelector('[data-username]').remove();
  assert.equal(findProposedPartners(doc).size, 0);
});

test('profileHandle decodes the path and survives a raw space or a stray %', () => {
  const doc = page('<a id="a" href="/Profile.cfm/Arkansas Traveler">x</a><a id="b" href="/Profile.cfm/odd%zz?MODE=COTD">y</a>');
  assert.equal(profileHandle(doc.getElementById('a')), 'Arkansas Traveler');
  assert.equal(profileHandle(doc.getElementById('b')), 'odd%zz');
});

test('flagProposedPartners: US shows flag without row tint, non-US red with flag, unknown amber with tooltip', async () => {
  const doc = proposedPage();
  const fetchPage = fakeFetch({
    collector3: foreignProfile(),
    collector4: noCountryProfile(),
    collector5: new Error('network down')
  });
  const logged = [];
  const origInfo = console.info;
  console.info = (...args) => logged.push(args.join(' '));
  let summary;
  try {
    summary = await run(doc, fetchPage, memoryStorage(), { tabLabel: 'Offers' });
  } finally {
    console.info = origInfo;
  }

  assert.equal(summary.partners, 9);
  assert.equal(summary.us, 6);
  assert.equal(summary.foreign, 1);
  assert.equal(summary.unknown, 2);
  assert.equal(fetchPage.calls.length, 9);
  assert.ok(!fetchPage.calls.includes('/Profile.cfm/collector1'), 'own profile is never fetched');
  assert.ok(logged.some((line) => line.includes('Offers: 6 US, 1 Non-US, 2 Unknown flagged')), 'logs single-line summary');

  const us = rowOf(doc, 'collector2');
  assert.equal(us.classList.contains('sctk-tx-country-foreign'), false);
  assert.equal(us.classList.contains('sctk-tx-country-unknown'), false);
  const usFlag = us.querySelector('img.sctk-tx-country-flag');
  assert.ok(usFlag, 'US partner displays a flag image');
  assert.equal(usFlag.getAttribute('src'), '/Images/Flags/32/US-United-States-Flag-icon.png');
  assert.equal(usFlag.alt, 'United States');
  assert.equal(usFlag.title, 'United States');
  assert.equal(usFlag.previousElementSibling.getAttribute('href'), '/Profile.cfm/collector2', 'flag sits next to the name');

  const foreign = rowOf(doc, 'collector3');
  assert.equal(foreign.classList.contains('sctk-tx-country-foreign'), true);
  const flag = foreign.querySelector('img.sctk-tx-country-flag');
  assert.equal(flag.getAttribute('src'), '/Images/Flags/32/CA-Canada-Flag-icon.png');
  assert.equal(flag.alt, 'Canada');
  assert.equal(flag.title, 'Canada');
  assert.equal(flag.previousElementSibling.getAttribute('href'), '/Profile.cfm/collector3', 'flag sits next to the name');

  const none = rowOf(doc, 'collector4');
  assert.equal(none.classList.contains('sctk-tx-country-unknown'), true);
  const generic = none.querySelector('.sctk-tx-country-icon');
  assert.equal(generic.title, UNKNOWN_REASON.NONE_LISTED);
  assert.equal(generic.getAttribute('aria-label'), UNKNOWN_REASON.NONE_LISTED);
  assert.equal(generic.getAttribute('role'), 'img');
  assert.ok(generic.innerHTML.includes('tk-i-flag'));

  const failed = rowOf(doc, 'collector5');
  assert.equal(failed.classList.contains('sctk-tx-country-unknown'), true);
  assert.equal(failed.querySelector('.sctk-tx-country-icon').title, UNKNOWN_REASON.LOOKUP_FAILED);
});

test('flagProposedPartners: summary omits Unknown when count is zero and cached US without flagSrc still shows US flag', async () => {
  const storage = memoryStorage();
  storage.setItem(COUNTRY_CACHE_KEY, JSON.stringify({
    collector2: { status: 'us', code: 'US', name: 'United States', at: Date.now() },
    collector3: { status: 'foreign', code: 'CA', name: 'Canada', flagSrc: '/Images/Flags/32/CA-Canada-Flag-icon.png', at: Date.now() }
  }));
  const doc = proposedPage();
  const logged = [];
  const origInfo = console.info;
  console.info = (...args) => logged.push(args.join(' '));
  let summary;
  try {
    summary = await run(doc, fakeFetch(), storage, { tabLabel: 'Offers' });
  } finally {
    console.info = origInfo;
  }

  assert.equal(summary.us, 8);
  assert.equal(summary.foreign, 1);
  assert.equal(summary.unknown, 0);
  assert.ok(logged.some((line) => line.includes('Offers: 8 US, 1 Non-US flagged')), 'omits Unknown when 0');
  const usFlag = rowOf(doc, 'collector2').querySelector('img.sctk-tx-country-flag');
  assert.equal(usFlag.getAttribute('src'), '/Images/Flags/32/US-United-States-Flag-icon.png');
});

test('flagProposedPartners: a member on several rows is fetched once and every row is flagged', async () => {
  const html = fixture('transaction-list')
    .replace(/Profile\.cfm\/collector4"([^>]*)>collector4/g, 'Profile.cfm/collector3"$1>collector3');
  const doc = proposedPage(html);
  const fetchPage = fakeFetch({ collector3: foreignProfile() });
  await run(doc, fetchPage);

  assert.equal(fetchPage.calls.filter((u) => u === '/Profile.cfm/collector3').length, 1);
  const flagged = doc.querySelectorAll('tr.sctk-tx-country-foreign');
  assert.equal(flagged.length, 2);
  flagged.forEach((tr) => assert.equal(tr.querySelectorAll('img.sctk-tx-country-flag').length, 1));
});

test('flagProposedPartners: handles are URL-encoded in the profile request', async () => {
  const html = fixture('transaction-list').replace(/Profile\.cfm\/collector2"/, 'Profile.cfm/Arkansas Traveler"');
  const doc = proposedPage(html);
  const fetchPage = fakeFetch();
  await run(doc, fetchPage);
  assert.ok(fetchPage.calls.includes('/Profile.cfm/Arkansas%20Traveler'));
});

test('flagProposedPartners: results are cached; a reload makes no requests', async () => {
  const storage = memoryStorage();
  const byHandle = { collector3: foreignProfile(), collector4: noCountryProfile() };

  const first = fakeFetch(byHandle);
  await run(proposedPage(), first, storage);
  assert.equal(first.calls.length, 9);

  const second = fakeFetch(byHandle);
  const doc = proposedPage();
  const summary = await run(doc, second, storage);
  assert.equal(second.calls.length, 0);
  assert.equal(summary.cached, 9);
  assert.equal(rowOf(doc, 'collector3').classList.contains('sctk-tx-country-foreign'), true);
  assert.equal(rowOf(doc, 'collector4').classList.contains('sctk-tx-country-unknown'), true);
});

test('flagProposedPartners: failed lookups are not cached, and entries expire after the TTL', async () => {
  const storage = memoryStorage();
  let clock = 1_000_000;
  const now = () => clock;

  await run(proposedPage(), fakeFetch({ collector5: new Error('timeout') }), storage, { now });
  assert.equal(readCountryCache(storage, clock).collector5, undefined);
  assert.equal(Object.keys(readCountryCache(storage, clock)).length, 8);

  const retry = fakeFetch();
  await run(proposedPage(), retry, storage, { now });
  assert.deepEqual(retry.calls, ['/Profile.cfm/collector5'], 'only the failed member is asked again');

  clock += COUNTRY_CACHE_TTL_MS;
  const expired = fakeFetch();
  await run(proposedPage(), expired, storage, { now });
  assert.equal(expired.calls.length, 9);
});

test('readCountryCache: corrupt storage reads as empty', () => {
  const storage = memoryStorage();
  storage.setItem(COUNTRY_CACHE_KEY, '{not json');
  assert.deepEqual(readCountryCache(storage), {});
  storage.setItem(COUNTRY_CACHE_KEY, JSON.stringify({ a: { status: 'bogus', at: Date.now() } }));
  assert.deepEqual(readCountryCache(storage), {});
});

test('flagProposedPartners: a challenge page stops the lookups and leaves the rest unmarked', async () => {
  const doc = proposedPage();
  const challenge = '<html><head><title>Just a moment...</title></head><body></body></html>';
  const fetchPage = fakeFetch({ collector3: challenge });
  const summary = await run(doc, fetchPage);

  assert.equal(summary.stopped, true);
  assert.deepEqual(fetchPage.calls, ['/Profile.cfm/collector2', '/Profile.cfm/collector3']);
  assert.equal(rowOf(doc, 'collector3').className, '', 'the blocked lookup is not shown as unknown');
  assert.equal(doc.querySelectorAll('[data-sctk-country]').length, 1);
});

test('flagProposedPartners: an active cooldown marks cached members and fetches nothing', async () => {
  const storage = memoryStorage();
  storage.setItem(COUNTRY_CACHE_KEY, JSON.stringify({
    collector3: { status: 'foreign', code: 'CA', name: 'Canada', flagSrc: '/Images/Flags/32/CA-Canada-Flag-icon.png', at: Date.now() }
  }));
  const doc = proposedPage();
  const fetchPage = fakeFetch();
  const summary = await run(doc, fetchPage, storage, { cooldownMinutes: () => 3 });

  assert.equal(fetchPage.calls.length, 0);
  assert.equal(summary.stopped, true);
  assert.equal(rowOf(doc, 'collector3').classList.contains('sctk-tx-country-foreign'), true);
});

test('markPartner is idempotent', () => {
  const doc = proposedPage();
  const anchor = doc.querySelector('table.table-hover a[href="/Profile.cfm/collector2"]');
  const result = { status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.NONE_LISTED };
  markPartner(doc, anchor, result);
  markPartner(doc, anchor, result);
  assert.equal(anchor.closest('tr').querySelectorAll('.sctk-tx-country-icon').length, 1);
});
