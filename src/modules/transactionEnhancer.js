/**
 * Transaction Enhancer
 *
 * Features on YourTransactions.cfm:
 *
 *  1. A "Generate Packing Slip" button on the Transactions header line, enabled
 *     when the page offers a "Mailing Info" jump link, opening a printable slip
 *     of the items the signed-in member is sending.
 *  2. Memory of the "already requesting in another proposal" warning, kept in
 *     sessionStorage, so the conflicting cards stand out on the Edit Items (either
 *     side of the trade) and Remove Items steps.
 *  3. On the Proposed and Offers tabs, the trade partner's country, read from
 *     their profile: US partners show the US flag; partners outside the United
 *     States are tinted red and show the country's flag; rows whose country is
 *     unknown are tinted amber.
 */

import { Config, DEFAULT_CONFIG } from '../core/config.js';
import { Log } from '../core/log.js';
import { Routes, resolveTransactionId, transactionMode } from '../core/routes.js';
import { Utils } from '../core/utils.js';
import { detectBlock } from '../net/blockDetect.js';
import { BlockedError, fetchPageWithRetry } from '../net/fetcher.js';
import { cooldownRemainingMinutes, recordBlock } from '../net/setExport.js';
import { icon } from '../ui/icons.js';
import { renderQrSvg } from '../ui/qr.js';
import { TCDB_LOGO_BW_DATA_URI } from '../ui/tcdbLogo.js';
import { showToast } from '../ui/toast.js';

export { resolveTransactionId };

/** Lifetime of the id-less "latest" record used when a page names no transaction. */
export const CONFLICT_TTL_MS = 30 * 60 * 1000;

const KEY_PREFIX = 'sctk_tx_conflicts_';
const LATEST_KEY = `${KEY_PREFIX}latest`;
const WARNING_TEXT = 'warning: this transaction contains';
const CARD_LINK = 'a[href*="ViewCard.cfm"], a[href*="/cid/"]';
const SPORTS = /^(baseball|basketball|football|hockey|soccer|racing|golf|boxing|mma|wrestling|bowling|tennis|multi-sport|non-sport|gaming)\s+-\s+/;

const collapse = (text) => String(text || '').replace(/\s+/g, ' ').trim();

const normalizeCardText = (text) => collapse(text)
  .toLowerCase()
  .replace(/^\d+\.\s*/, '')
  .replace(SPORTS, '')
  .replace(/\s*id:\s*#?\d+$/, '');

const cardIdFromHref = (href) => String(href || '').match(/[/?&]cid[/=](\d+)/i)?.[1] ?? null;

/** Card name plus its trailing notes ("SN99"), stopping before any "ID:" suffix. */
function cardLabel(anchor) {
  let text = anchor.textContent;
  for (let node = anchor.nextSibling; node && node.nodeName !== 'A'; node = node.nextSibling) {
    const part = node.textContent;
    const cut = part.search(/ID:/);
    if (cut !== -1) {
      text += part.slice(0, cut);
      break;
    }
    text += part;
  }
  return collapse(text);
}

// --- packing slip: gate -----------------------------------------------------

/**
 * True once the transaction offers a "Mailing Info" jump link in its card
 * header, which is the site's own signal that there is something to ship to.
 *
 * @param {Document} doc
 */
export function hasMailingInfo(doc) {
  return !!doc.querySelector('.card-header a[href="#MailingInfo"]');
}

// --- packing slip: content --------------------------------------------------

const PLATFORM_NAME = 'Trading Card Database';

function signedInUser(doc) {
  return doc.querySelector('[data-username]')?.getAttribute('data-username') || '';
}

/** The accordion panel headed by the named jump anchor. */
const panel = (doc, name) => doc.querySelector(`a[name="${name}"]`)?.closest('.accordion-item');

/** Lines of a block whose text is separated by `<br>`. */
function brLines(node) {
  const lines = [''];
  node?.childNodes.forEach((child) => {
    if (child.nodeName === 'BR') lines.push('');
    else lines[lines.length - 1] += child.textContent;
  });
  return lines.map(collapse).filter(Boolean);
}

/**
 * Both addresses from the Mailing Info panel. The signed-in member's cell is
 * the one offering "Edit Info"; the other is the trade partner's.
 */
function readAddresses(doc) {
  const cells = Array.from(panel(doc, 'MailingInfo')?.querySelectorAll('.accordion-body td') || []);
  const own = cells.find((td) => td.querySelector('a[href*="EditProfile.cfm"]'));
  const other = cells.find((td) => td !== own);
  const address = (cell) => brLines(cell?.querySelector('p'));
  const from = address(own);
  const to = address(other);
  return from.length >= 2 && to.length >= 2 ? { from, to } : null;
}

function readItems(column) {
  return Array.from(column?.querySelectorAll(CARD_LINK) || [])
    .filter((anchor) => !anchor.closest('.modal'))
    .map((anchor) => {
      const row = anchor.closest('tr, li');
      const qty = parseInt(row?.querySelector('[title="Quantity"]')?.textContent, 10);
      const full = collapse((anchor.closest('td, li') || anchor.parentElement).textContent);
      const description = collapse(anchor.textContent);
      const [before, ...after] = full.split(description);
      return {
        qty: Number.isFinite(qty) ? qty : 1,
        sport: collapse(before.replace(/\s*-\s*$/, '')),
        description,
        notes: collapse(after.join(description))
      };
    });
}

/**
 * Everything the slip prints, or `{ missing }` naming what the page lacks.
 *
 * @param {Document} doc
 */
export function collectPackingSlip(doc) {
  const me = signedInUser(doc).toLowerCase();
  const sides = Array.from(doc.querySelectorAll('strong'))
    .map((strong) => ({ strong, user: collapse(strong.textContent).match(/^(.+?) sending:$/i)?.[1] }))
    .filter((side) => side.user);
  const mine = sides.find((side) => side.user.toLowerCase() === me);
  const theirs = sides.find((side) => side !== mine);
  const itemsOf = (side) => readItems(side?.strong.closest('[class*="col-"]'));

  const sending = mine ? itemsOf(mine) : [];
  if (sending.length === 0) return { missing: 'the list of items you are sending' };
  const addresses = readAddresses(doc);
  if (!addresses) return { missing: 'the mailing addresses' };

  const idLabel = Array.from(doc.querySelectorAll('strong')).find((s) => collapse(s.textContent) === 'ID:');
  const accepted = Array.from(panel(doc, 'Logs')?.querySelectorAll('li') || [])
    .map((li) => collapse(li.textContent).match(/^(.*?) - Accepted \(/)?.[1])
    .find(Boolean);

  return {
    transactionId: resolveTransactionId(doc),
    type: collapse(idLabel?.nextSibling?.textContent).split(' - ')[1] || 'Transaction',
    accepted: accepted || '',
    from: { user: mine.user, address: addresses.from },
    to: { user: theirs?.user || '', address: addresses.to },
    sending,
    receiving: itemsOf(theirs)
  };
}

function el(doc, tag, props = {}, children = []) {
  const node = Object.assign(doc.createElement(tag), props);
  children.forEach((child) => node.appendChild(child));
  return node;
}

const line = (doc, textContent, className = '') => el(doc, 'div', { textContent, className });

const SHIP_METHODS = ['PWE', 'USPS', 'Global Post'];
const tracksMethod = (method) => method === 'USPS' || method === 'Global Post';

function todayIso() {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function formatAcceptedDate(raw) {
  const match = String(raw || '').match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
  return match ? match[1] : collapse(raw);
}

function formatIsoDate(iso) {
  const match = String(iso || '').match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return match ? `${match[2]}/${match[3]}/${match[1]}` : '';
}

function trackingUrl(method, raw) {
  const clean = String(raw || '').replace(/\s+/g, '');
  if (!clean) return '';
  if (method === 'USPS') return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(clean)}`;
  if (method === 'Global Post') return `https://www.goglobalpost.com/track/?t=${encodeURIComponent(clean)}`;
  return '';
}

const USPS_S10 = /^[A-Z]{2}\d{9}[A-Z]{2}$/i;
const USPS_DIGIT_LENGTHS = new Set([20, 22, 26, 30, 34]);

function trackingStatus(method, raw) {
  const clean = String(raw || '').replace(/[\s-]+/g, '').toUpperCase();
  if (!clean) return { text: `Enter ${method} Tracking #`, valid: false, error: false };
  if (/[^A-Z0-9]/.test(clean)) return { text: 'Invalid Characters', valid: false, error: true };
  if (/^[A-Z]+$/.test(clean)) return { text: 'Must Contain Digits', valid: false, error: true };

  if (method === 'USPS') {
    if (USPS_S10.test(clean)) return { text: 'USPS · Valid S10', valid: true, error: false };
    if (/[A-Z]/.test(clean)) return { text: 'USPS Must Be Digits or S10 Format', valid: false, error: true };
    if (clean.length < 20) return { text: `Too Short for USPS (${clean.length}/20–22 Digits)`, valid: false, error: true };
    if (clean.length > 34) return { text: `Too Long for USPS (${clean.length} Digits)`, valid: false, error: true };
    if (USPS_DIGIT_LENGTHS.has(clean.length)) return { text: `USPS · ${clean.length} Digits Valid`, valid: true, error: false };
    return { text: `Unexpected USPS Length (${clean.length} Digits)`, valid: false, error: true };
  }

  // Global Post
  if (clean.length < 12) return { text: `Too Short (${clean.length} Chars, Min 12)`, valid: false, error: true };
  if (clean.length > 34) return { text: `Too Long (${clean.length} Chars, Max 34)`, valid: false, error: true };
  if (USPS_S10.test(clean)) return { text: 'Global Post · Valid S10', valid: true, error: false };
  if (/^GP[A-Z0-9]{10,20}$/.test(clean)) return { text: 'Global Post · Valid', valid: true, error: false };
  if (/^\d{20,22}$/.test(clean)) return { text: `Global Post · ${clean.length} Digits Valid`, valid: true, error: false };
  return { text: 'Global Post · Valid Format', valid: true, error: false };
}

function addressBox(doc, className, title, party) {
  return el(doc, 'div', { className: `sctk-slip-party ${className}` }, [
    el(doc, 'h3', { textContent: title }),
    el(doc, 'div', { className: 'sctk-slip-address' }, party.address.map((text) => line(doc, text))),
    line(doc, `Member: ${party.user}`, 'sctk-slip-member')
  ]);
}

function itemSection(doc, className, title, items, { interactive = false } = {}) {
  const total = items.reduce((sum, item) => sum + item.qty, 0);
  const checkboxes = [];
  const headerRow = el(doc, 'tr', {}, ['✓', '#', 'Qty', 'Sport', 'Card', 'Notes'].map((label) => el(doc, 'th', { textContent: label })));
  const bodyRows = items.map((item, index) => {
    const checkCell = el(doc, 'td', { className: 'sctk-slip-check-cell' });
    if (interactive) {
      const box = el(doc, 'input', {
        type: 'checkbox',
        className: 'sctk-slip-check',
        ariaLabel: `Confirm ${item.description}`
      });
      checkboxes.push(box);
      checkCell.appendChild(box);
    } else {
      checkCell.textContent = '☐';
    }
    return el(doc, 'tr', {}, [
      checkCell,
      el(doc, 'td', { className: 'sctk-slip-num', textContent: String(index + 1) }),
      el(doc, 'td', { className: 'sctk-slip-num', textContent: String(item.qty) }),
      el(doc, 'td', { textContent: item.sport }),
      el(doc, 'td', { textContent: item.description }),
      el(doc, 'td', { className: 'sctk-slip-notes', textContent: item.notes })
    ]);
  });
  const table = el(doc, 'table', {}, [
    el(doc, 'thead', {}, [headerRow]),
    el(doc, 'tbody', {}, bodyRows)
  ]);
  const countBadge = el(doc, 'span', {
    className: 'sctk-slip-count-badge',
    textContent: `${items.length} ${items.length === 1 ? 'Item' : 'Items'} · ${total} ${total === 1 ? 'Card' : 'Cards'}`
  });
  const section = el(doc, 'section', { className }, [
    el(doc, 'div', { className: 'sctk-slip-section-head' }, [
      el(doc, 'h3', { textContent: title }),
      countBadge
    ]),
    items.length ? table : line(doc, 'No Cards Listed.'),
    line(doc, `Line Items: ${items.length} · Total Cards: ${total}`, 'sctk-slip-total')
  ]);
  return { section, checkboxes };
}

function buildToggle(doc, id, labelText, helperText) {
  const input = el(doc, 'input', { type: 'checkbox', id, className: 'sctk-slip-toggle-input' });
  const track = el(doc, 'span', { className: 'sctk-slip-toggle-track' }, [
    el(doc, 'span', { className: 'sctk-slip-toggle-thumb' })
  ]);
  const wrapper = el(doc, 'label', { className: 'sctk-slip-toggle', htmlFor: id }, [
    input,
    track,
    el(doc, 'span', { className: 'sctk-slip-toggle-text' }, [
      el(doc, 'span', { className: 'sctk-slip-toggle-label', textContent: labelText }),
      el(doc, 'span', { className: 'sctk-slip-toggle-helper', textContent: helperText })
    ])
  ]);
  return { wrapper, input };
}

function openPackingSlip(doc, slip, opener) {
  doc.getElementById('sctk-slip-overlay')?.remove();

  let selectedMethod = '';
  const initialDate = todayIso();

  // --- Sticky top controls (non-printable chrome) ---
  const wordmark = el(doc, 'span', { className: 'sctk-slip-wordmark', textContent: 'SCToolkit' });
  const modalTitle = el(doc, 'span', {
    className: 'sctk-slip-bar-title',
    textContent: `Packing Slip — #${slip.transactionId}`
  });
  const print = el(doc, 'button', {
    type: 'button',
    id: 'sctk-slip-print',
    className: 'sctk-btn sctk-slip-btn-print',
    textContent: 'Print'
  });
  const cancel = el(doc, 'button', {
    type: 'button',
    id: 'sctk-slip-cancel',
    className: 'sctk-btn sctk-slip-btn-cancel',
    textContent: 'Cancel'
  });

  const confirmedToggle = buildToggle(doc, 'sctk-slip-confirm-all', 'Confirmed Checks', 'Check All Enclosed');
  const sentOnlyToggle = buildToggle(doc, 'sctk-slip-sent-only', 'Show Only Sent', 'Hide In Exchange');

  const methodButtons = SHIP_METHODS.map((method) => el(doc, 'button', {
    type: 'button',
    className: 'sctk-slip-method-btn',
    textContent: method
  }));
  methodButtons.forEach((btn, i) => {
    btn.dataset.method = SHIP_METHODS[i];
    btn.setAttribute('aria-pressed', 'false');
  });
  const methodGroup = el(doc, 'div', {
    id: 'sctk-slip-ship-method',
    className: 'sctk-slip-method-group',
    role: 'group'
  }, methodButtons);
  methodGroup.setAttribute('aria-label', 'Ship Method');

  const methodField = el(doc, 'div', { className: 'sctk-slip-field' }, [
    el(doc, 'span', { className: 'sctk-slip-field-label' }, [
      doc.createTextNode('Ship Method '),
      el(doc, 'span', { className: 'sctk-slip-required', textContent: '*' })
    ]),
    methodGroup
  ]);

  const trackingInput = el(doc, 'input', {
    type: 'text',
    id: 'sctk-slip-tracking-input',
    className: 'sctk-slip-input sctk-slip-tracking-input',
    placeholder: 'Enter Tracking Number',
    autocomplete: 'off'
  });
  trackingInput.setAttribute('aria-label', 'Tracking Number');
  const clearTrackingBtn = el(doc, 'button', {
    type: 'button',
    id: 'sctk-slip-tracking-clear',
    className: 'sctk-slip-tracking-clear',
    textContent: '×',
    title: 'Clear Tracking Number'
  });
  clearTrackingBtn.setAttribute('aria-label', 'Clear Tracking Number');
  const trackingHint = el(doc, 'span', { id: 'sctk-slip-tracking-hint', className: 'sctk-slip-tracking-hint' });
  const trackingField = el(doc, 'div', { id: 'sctk-slip-tracking-field', className: 'sctk-slip-field sctk-slip-tracking-field', hidden: true }, [
    el(doc, 'span', { className: 'sctk-slip-field-label', textContent: 'Tracking Number' }),
    el(doc, 'div', { className: 'sctk-slip-tracking-wrap' }, [trackingInput, clearTrackingBtn]),
    trackingHint
  ]);

  const shipDateInput = el(doc, 'input', {
    type: 'date',
    id: 'sctk-slip-ship-date',
    className: 'sctk-slip-input sctk-slip-date-input',
    value: initialDate
  });
  shipDateInput.setAttribute('aria-label', 'Ship Date');
  const dateField = el(doc, 'div', { className: 'sctk-slip-field' }, [
    el(doc, 'label', { className: 'sctk-slip-field-label', htmlFor: 'sctk-slip-ship-date', textContent: 'Ship Date' }),
    shipDateInput
  ]);

  const controls = el(doc, 'div', { className: 'sctk-slip-controls' }, [
    el(doc, 'div', { className: 'sctk-slip-controls-top' }, [
      el(doc, 'div', { className: 'sctk-slip-controls-left' }, [wordmark, modalTitle]),
      el(doc, 'div', { className: 'sctk-slip-actions' }, [print, cancel])
    ]),
    el(doc, 'div', { className: 'sctk-slip-controls-row' }, [
      el(doc, 'div', { className: 'sctk-slip-toggles' }, [confirmedToggle.wrapper, sentOnlyToggle.wrapper]),
      dateField
    ]),
    el(doc, 'div', { className: 'sctk-slip-controls-row sctk-slip-shipping-row' }, [
      methodField,
      trackingField
    ])
  ]);

  // --- Printable packing slip sheet ---
  const meta = [
    ['Transaction #', slip.transactionId],
    ['Type', slip.type],
    ['Accepted', formatAcceptedDate(slip.accepted)],
    ['Printed', new Date().toLocaleDateString()]
  ].filter(([, value]) => value);

  const sendingSection = itemSection(
    doc,
    'sctk-slip-sending',
    `Enclosed in This Package: ${slip.to.user} Receives`,
    slip.sending,
    { interactive: true }
  );
  const receivingSection = itemSection(
    doc,
    'sctk-slip-receiving',
    `In Exchange: ${slip.from.user} Receives`,
    slip.receiving
  );

  const footerShipMethodVal = el(doc, 'span', { id: 'sctk-slip-footer-method', className: 'sctk-slip-footer-val', textContent: '—' });
  const footerShipDateVal = el(doc, 'span', { id: 'sctk-slip-footer-date', className: 'sctk-slip-footer-val', textContent: formatIsoDate(initialDate) || '—' });
  const footerTrackingVal = el(doc, 'span', { id: 'sctk-slip-footer-tracking', className: 'sctk-slip-footer-val' });
  const footerTrackingLine = el(doc, 'div', { id: 'sctk-slip-footer-tracking-line', className: 'sctk-slip-footer-meta-item', hidden: true }, [
    doc.createTextNode('Tracking #: '),
    footerTrackingVal
  ]);

  const qrFrame = el(doc, 'div', { id: 'sctk-slip-qr-frame', className: 'sctk-slip-qr-frame' });
  const qrBlock = el(doc, 'div', { id: 'sctk-slip-footer-qr', className: 'sctk-slip-qr', hidden: true }, [
    qrFrame,
    el(doc, 'span', { className: 'sctk-slip-qr-caption', textContent: 'Scan to Track' })
  ]);

  const footer = el(doc, 'footer', { className: 'sctk-slip-footer' }, [
    el(doc, 'div', { className: 'sctk-slip-footer-text' }, [
      el(doc, 'div', { className: 'sctk-slip-footer-meta' }, [
        el(doc, 'div', { className: 'sctk-slip-footer-meta-item' }, [
          doc.createTextNode('Ship Method: '),
          footerShipMethodVal
        ]),
        el(doc, 'div', { className: 'sctk-slip-footer-meta-item' }, [
          doc.createTextNode('Date Shipped: '),
          footerShipDateVal
        ]),
        footerTrackingLine
      ]),
      line(doc, `When the package arrives, please update transaction #${slip.transactionId} on ${PLATFORM_NAME}. Thank you for the trade!`, 'sctk-slip-footer-note')
    ]),
    qrBlock
  ]);

  const metaCells = meta.flatMap(([label, value]) => [
    el(doc, 'span', { className: 'sctk-slip-meta-label', textContent: `${label}:` }),
    el(doc, 'span', { className: 'sctk-slip-meta-value', textContent: value })
  ]);

  const logoImg = el(doc, 'img', {
    className: 'sctk-slip-logo',
    src: TCDB_LOGO_BW_DATA_URI,
    alt: ''
  });
  logoImg.setAttribute('aria-hidden', 'true');

  const sheet = el(doc, 'div', { className: 'sctk-slip-sheet' }, [
    el(doc, 'header', { className: 'sctk-slip-header' }, [
      el(doc, 'div', { className: 'sctk-slip-brand-wrap' }, [
        el(doc, 'div', { className: 'sctk-slip-brand' }, [
          logoImg,
          el(doc, 'span', { className: 'sctk-slip-sr-only', textContent: PLATFORM_NAME })
        ]),
        line(doc, 'www.tcdb.com', 'sctk-slip-url')
      ]),
      el(doc, 'div', { className: 'sctk-slip-meta' }, [
        el(doc, 'h2', { id: 'sctk-slip-title', textContent: 'Packing Slip' }),
        el(doc, 'div', { className: 'sctk-slip-meta-grid' }, metaCells)
      ])
    ]),
    el(doc, 'div', { className: 'sctk-slip-parties' }, [
      addressBox(doc, 'sctk-slip-from', 'Ship From', slip.from),
      addressBox(doc, 'sctk-slip-to', 'Ship To', slip.to)
    ]),
    sendingSection.section,
    receivingSection.section,
    footer
  ]);

  const dialog = el(doc, 'div', { className: 'sctk-slip-dialog' }, [controls, sheet]);
  dialog.setAttribute('role', 'dialog');
  dialog.setAttribute('aria-modal', 'true');
  dialog.setAttribute('aria-labelledby', 'sctk-slip-title');

  const overlay = el(doc, 'div', { id: 'sctk-slip-overlay' }, [dialog]);

  // --- Reactive state wiring ---
  const syncTracking = () => {
    const showInput = tracksMethod(selectedMethod);
    trackingField.hidden = !showInput;
    const raw = trackingInput.value.trim();
    const hasTracking = showInput && raw.length > 0;

    if (showInput) {
      const status = trackingStatus(selectedMethod, raw);
      trackingHint.textContent = status.text;
      trackingHint.classList.toggle('is-valid', status.valid);
      trackingHint.classList.toggle('is-error', status.error);
      trackingInput.classList.toggle('is-error', status.error);
      clearTrackingBtn.hidden = raw.length === 0;
    } else {
      trackingInput.classList.remove('is-error');
      trackingHint.classList.remove('is-error', 'is-valid');
    }

    footerTrackingLine.hidden = !hasTracking;
    footerTrackingVal.textContent = hasTracking ? raw : '';

    qrFrame.textContent = '';
    if (hasTracking) {
      const svg = renderQrSvg(doc, trackingUrl(selectedMethod, raw));
      if (svg) qrFrame.appendChild(svg);
      qrBlock.hidden = !svg;
    } else {
      qrBlock.hidden = true;
    }
  };

  methodButtons.forEach((btn) => {
    btn.addEventListener('click', () => {
      selectedMethod = btn.dataset.method;
      methodGroup.classList.remove('is-error');
      methodButtons.forEach((other) => {
        const active = other === btn;
        other.classList.toggle('is-active', active);
        other.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      footerShipMethodVal.textContent = selectedMethod;
      syncTracking();
    });
  });

  trackingInput.addEventListener('input', syncTracking);
  clearTrackingBtn.addEventListener('click', () => {
    trackingInput.value = '';
    syncTracking();
    trackingInput.focus();
  });

  shipDateInput.addEventListener('input', () => {
    footerShipDateVal.textContent = formatIsoDate(shipDateInput.value) || '—';
  });

  confirmedToggle.input.addEventListener('change', () => {
    const checked = confirmedToggle.input.checked;
    sendingSection.checkboxes.forEach((box) => { box.checked = checked; });
  });
  sendingSection.checkboxes.forEach((box) => {
    box.addEventListener('change', () => {
      confirmedToggle.input.checked = sendingSection.checkboxes.length > 0
        && sendingSection.checkboxes.every((b) => b.checked);
    });
  });

  sentOnlyToggle.input.addEventListener('change', () => {
    receivingSection.section.hidden = sentOnlyToggle.input.checked;
  });

  const close = () => {
    overlay.remove();
    doc.body.classList.remove('sctk-slip-open');
    doc.removeEventListener('keydown', onKey);
    opener?.focus();
  };
  function onKey(event) {
    if (event.key === 'Escape') close();
  }

  print.addEventListener('click', () => {
    if (!selectedMethod) {
      methodGroup.classList.add('is-error');
      showToast({ message: 'Please select a Ship Method before printing.', variant: 'error' });
      methodButtons[0]?.focus();
      return;
    }
    doc.defaultView.print();
  });
  cancel.addEventListener('click', close);
  overlay.addEventListener('click', (event) => { if (event.target === overlay) close(); });
  doc.addEventListener('keydown', onKey);

  doc.body.classList.add('sctk-slip-open');
  doc.body.appendChild(overlay);
  methodButtons[0]?.focus();
}

function cannotGenerate(reason) {
  Log(`Transaction Enhancer: packing slip not generated — ${reason}`, 'warn');
  showToast({ message: `Cannot generate packing slip: ${reason}`, variant: 'error' });
}

// --- packing slip: button ---------------------------------------------------

/** True on a single transaction's overview, the only page with an Actions panel. */
function isOverview(doc) {
  const mode = transactionMode(doc);
  if (mode && mode !== 'viewdetails' && !doc.querySelector('#accordionPanels')) return false;
  return !!doc.querySelector('#accordionPanels, a[name="Actions"]');
}

function headerCell(doc) {
  const heading = Array.from(doc.querySelectorAll('h1.site'))
    .find((h) => /^transactions/i.test(collapse(h.textContent)));
  if (!heading) return null;
  const row = heading.closest('tr');
  if (!row) return heading.parentElement;
  if (row.cells.length > 1) return row.cells[row.cells.length - 1];
  return row.appendChild(el(doc, 'td', { align: 'right' }));
}

/**
 * Add the Generate Packing Slip button and enable it if "Mailing Info" is offered.
 *
 * @param {Document} doc
 */
export function evaluatePackingSlipState(doc) {
  if (!isOverview(doc) || !resolveTransactionId(doc)) return;
  const cell = headerCell(doc);
  if (!cell) {
    Log('Transaction Enhancer: Transactions header line not found.', 'warn');
    return;
  }

  let button = doc.getElementById('sctk-packing-slip-btn');
  if (!button) {
    button = el(doc, 'button', {
      type: 'button',
      id: 'sctk-packing-slip-btn',
      // The site's own classes, so it matches the neighbouring Options button.
      className: 'btn btn-sm btn-primary',
      textContent: 'Generate Packing Slip'
    });
    button.addEventListener('click', () => {
      const slip = collectPackingSlip(doc);
      if (slip.missing) {
        cannotGenerate(`${slip.missing} could not be found on this page.`);
        return;
      }
      openPackingSlip(doc, slip, button);
    });
    cell.append(button);
  }

  const blocked = !hasMailingInfo(doc);
  button.disabled = blocked;
  button.setAttribute('aria-disabled', String(blocked));
  button.title = blocked
    ? 'The packing slip unlocks when this transaction shows Mailing Info.'
    : 'Preview and print a packing slip for the items you are sending';
}

// --- give feedback ----------------------------------------------------------

/**
 * Resolve the trade partner's username from the transaction overview page.
 *
 * @param {Document} doc
 * @returns {string|null}
 */
export function resolvePartnerUsername(doc) {
  const me = signedInUser(doc).toLowerCase();
  const sendingSide = Array.from(doc.querySelectorAll('strong'))
    .map((strong) => collapse(strong.textContent).match(/^(.+?) sending:$/i)?.[1])
    .find((user) => user && (!me || user.toLowerCase() !== me));
  if (sendingSide) return sendingSide;

  for (const anchor of doc.querySelectorAll('a[href*="/MemberFeedback.cfm/"]')) {
    if (anchor.closest('.modal')) continue;
    const match = anchor.getAttribute('href')?.match(/\/MemberFeedback\.cfm\/([^/?#]+)/i);
    if (!match) continue;
    const user = decodeURIComponent(match[1]);
    if (user && (!me || user.toLowerCase() !== me)) return user;
  }
  return null;
}

/**
 * Add the Give Feedback button to the right of Generate Packing Slip when
 * Mailing Info is present on the transaction overview.
 *
 * @param {Document} doc
 */
export function evaluateFeedbackControl(doc) {
  if (!isOverview(doc) || !resolveTransactionId(doc)) return;

  const existing = doc.getElementById('sctk-give-feedback-btn');
  if (!hasMailingInfo(doc)) {
    existing?.remove();
    return;
  }
  if (existing) return;

  const cell = headerCell(doc);
  if (!cell) {
    Log('Transaction Enhancer: Transactions header line not found.', 'warn');
    return;
  }

  const button = el(doc, 'button', {
    type: 'button',
    id: 'sctk-give-feedback-btn',
    className: 'btn btn-sm btn-primary',
    textContent: 'Give Feedback',
    title: 'Open Member Feedback for your trade partner in a background tab'
  });
  button.addEventListener('click', () => {
    const username = resolvePartnerUsername(doc);
    if (!username) {
      Log('Transaction Enhancer: partner username not found for feedback.', 'warn');
      showToast({ message: 'Cannot open feedback: partner username not found.', variant: 'error' });
      return;
    }
    Utils.openInTab(`https://www.tcdb.com/MemberFeedback.cfm/${encodeURIComponent(username)}?MODE=ADD`, true);
  });
  cell.append(' ', button);
}

/**
 * Pick a random non-empty positive feedback message, falling back to defaults.
 *
 * @param {string[]} [messages]
 * @returns {string}
 */
export function pickPositiveFeedbackMessage(messages = Config.global.positiveFeedbackMessages) {
  const configured = Array.isArray(messages)
    ? messages.map((m) => String(m || '').trim()).filter(Boolean)
    : [];
  const pool = configured.length > 0 ? configured : DEFAULT_CONFIG.global.positiveFeedbackMessages;
  return pool[Math.floor(Math.random() * pool.length)];
}

/**
 * Pre-select Positive and draft a random comment on MemberFeedback.cfm?MODE=ADD
 * without submitting the form.
 *
 * @param {Document} doc
 * @param {string[]} [messages]
 * @returns {boolean} true if a draft was applied
 */
export function draftPositiveFeedback(doc, messages = Config.global.positiveFeedbackMessages) {
  if (transactionMode(doc) !== 'add') return false;

  const positiveRadio = doc.getElementById('ratingPositive');
  const commentBox = doc.querySelector('textarea[name="Comment"]');
  if (!positiveRadio || !commentBox) return false;

  if (doc.querySelector('input[name="Rating"]:checked') || commentBox.value.trim().length > 0) {
    return false;
  }

  positiveRadio.click();
  if (!positiveRadio.checked) positiveRadio.checked = true;

  const submitBtn = doc.getElementById('submit_button');
  if (submitBtn) submitBtn.disabled = false;

  commentBox.value = pickPositiveFeedbackMessage(messages);
  const EventCtor = doc.defaultView?.Event || Event;
  commentBox.dispatchEvent(new EventCtor('input', { bubbles: true }));
  return true;
}

// --- conflict memory --------------------------------------------------------

function sessionStore() {
  try {
    return window.sessionStorage;
  } catch (error) {
    Log(`Transaction Enhancer: sessionStorage unavailable: ${error.message}`, 'warn');
    return null;
  }
}

function readRecord(storage, key) {
  try {
    const record = JSON.parse(storage.getItem(key));
    return record && Array.isArray(record.cardIds) && Array.isArray(record.cardLabels) ? record : null;
  } catch {
    return null;
  }
}

/**
 * The stored conflicts for a transaction. With no id, the most recent record is
 * used if it is younger than the TTL.
 */
export function loadConflicts(txId, storage = sessionStore(), now = Date.now()) {
  if (!storage) return null;
  if (txId) return readRecord(storage, KEY_PREFIX + txId);
  const latest = readRecord(storage, LATEST_KEY);
  return latest && now - latest.timestamp <= CONFLICT_TTL_MS ? latest : null;
}

/**
 * Record the cards named in the overview's warning banner. An overview with no
 * warning clears what was stored; any other page leaves it alone.
 */
export function captureTransactionWarnings(doc, txId, storage = sessionStore(), now = Date.now()) {
  if (!storage || !txId || !isOverview(doc)) return null;

  const anchors = Array.from(doc.querySelectorAll('.alert.alert-warning'))
    .filter((alert) => collapse(alert.textContent).toLowerCase().includes(WARNING_TEXT))
    .flatMap((alert) => Array.from(alert.querySelectorAll(CARD_LINK)))
    .filter((a) => !a.closest('.modal'));

  try {
    if (anchors.length === 0) {
      storage.removeItem(KEY_PREFIX + txId);
      if (readRecord(storage, LATEST_KEY)?.transactionId === txId) storage.removeItem(LATEST_KEY);
      return null;
    }
    const record = {
      transactionId: txId,
      timestamp: now,
      cardIds: [...new Set(anchors.map((a) => cardIdFromHref(a.getAttribute('href'))).filter(Boolean))],
      cardLabels: [...new Set(anchors.map(cardLabel).filter(Boolean))]
    };
    storage.setItem(KEY_PREFIX + txId, JSON.stringify(record));
    storage.setItem(LATEST_KEY, JSON.stringify(record));
    return record;
  } catch (error) {
    Log(`Transaction Enhancer: could not store conflicts: ${error.message}`, 'warn');
    return null;
  }
}

// --- highlighting -----------------------------------------------------------

/** Match on card id; fall back to the card's text only when a row has no id. */
function matcher(record) {
  const ids = new Set(record.cardIds);
  const labels = new Set(record.cardLabels.map(normalizeCardText));
  return (cardId, text) => (cardId ? ids.has(cardId) : labels.has(normalizeCardText(text)));
}

function flagRow(doc, row, badgeText, host = row) {
  if (row.classList.contains('sctk-tx-conflict-row')) return;
  row.classList.add('sctk-tx-conflict-row');
  host.appendChild(el(doc, 'span', { className: 'sctk-tx-conflict-badge', textContent: badgeText }));
}

/**
 * @returns {number} rows highlighted
 */
export function highlightEditItems(doc, txId, storage = sessionStore(), now = Date.now()) {
  const record = loadConflicts(txId, storage, now);
  if (!record) return 0;
  const matches = matcher(record);

  const rows = new Set(doc.querySelectorAll('ol > li'));
  doc.querySelectorAll(CARD_LINK).forEach((a) => {
    if (a.closest('.alert, .modal, #sctk-toolbar')) return;
    const row = a.closest('li, tr');
    if (row) rows.add(row);
  });

  let count = 0;
  rows.forEach((row) => {
    const anchor = row.querySelector(CARD_LINK);
    const cardId = anchor ? cardIdFromHref(anchor.getAttribute('href')) : null;
    const text = anchor ? cardLabel(anchor) : row.textContent.replace(/\[In Other Trade\]$/, '');
    if (!matches(cardId, text)) return;
    flagRow(doc, row, '[In Other Trade]', anchor?.closest('td') || row);
    count++;
  });
  return count;
}

function addSelectAllButton(doc, form, rows) {
  if (doc.getElementById('sctk-tx-select-conflicts')) return;
  const button = el(doc, 'button', {
    type: 'button',
    id: 'sctk-tx-select-conflicts',
    className: 'sctk-btn',
    textContent: `Select All Conflicted (${rows.length})`
  });
  // click() rather than setting `checked`: the page mirrors row clicks into a
  // hidden <select>, which is what the form actually submits.
  button.addEventListener('click', () => {
    rows.forEach(({ box }) => { if (!box.checked) box.click(); });
  });

  const prompt = Array.from(doc.querySelectorAll('strong'))
    .find((s) => /^select the item\(s\) you'd like to remove/i.test(collapse(s.textContent)));
  if (prompt) prompt.after(' ', button);
  else form.before(button);
}

/**
 * @returns {number} rows highlighted
 */
export function highlightRemoveItems(doc, storage = sessionStore(), now = Date.now()) {
  const record = loadConflicts(resolveTransactionId(doc), storage, now);
  if (!record) return 0;
  const matches = matcher(record);

  const flagged = [];
  doc.querySelectorAll('form[name="form1"] input[type="checkbox"]').forEach((box) => {
    const row = box.closest('.selectable-item, label, li, tr') || box.parentElement;
    const anchor = row.querySelector(CARD_LINK);
    // The live page carries "<cardId>_<itemId>" on the row.
    const cardId = row.getAttribute('data-value')?.match(/^(\d+)/)?.[1]
      || (anchor && cardIdFromHref(anchor.getAttribute('href')))
      || box.getAttribute('value')?.match(/^(\d+)/)?.[1]
      || null;
    const textNode = row.querySelector('.item-text') || anchor || row;
    const text = textNode.textContent.replace(/\[Conflict\]$/, '');
    if (!matches(cardId, text)) return;
    flagRow(doc, row, '[Conflict]');
    flagged.push({ row, box });
  });

  if (flagged.length > 0) addSelectAllButton(doc, flagged[0].box.closest('form'), flagged);
  return flagged.length;
}

// --- partner country (Proposed tab) -----------------------------------------

/** localStorage key holding `{ [handleLowerCase]: CountryResult & { at } }`. */
export const COUNTRY_CACHE_KEY = 'sctk_member_country_v1';
/** How long a looked-up country is trusted before the profile is read again. */
export const COUNTRY_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Oldest entries are dropped past this many members. */
export const COUNTRY_CACHE_MAX_ENTRIES = 500;

export const COUNTRY_STATUS = Object.freeze({ US: 'us', FOREIGN: 'foreign', UNKNOWN: 'unknown' });

/** Why a country is unknown; shown in the row's tooltip. */
export const UNKNOWN_REASON = Object.freeze({
  NONE_LISTED: 'Country unknown: this member’s profile lists no country.',
  LOOKUP_FAILED: 'Country unknown: this member’s profile could not be loaded.'
});

const TRANSACTION_LIST = 'table.table.table-sm.table-striped.table-hover';
const PROFILE_LINK = 'a[href*="/Profile.cfm/"]';
/** Only the site's own flag images are copied into the page. */
const FLAG_SRC = /^(?:https:\/\/www\.tcdb\.com)?\/Images\/Flags\/[\w./-]+\.png$/i;
const US_NAME = 'united states';
const US_FLAG_SRC = '/Images/Flags/32/US-United-States-Flag-icon.png';

/**
 * @typedef {object} CountryResult
 * @property {'us'|'foreign'|'unknown'} status
 * @property {string} [code] two-letter code from the flag's file name
 * @property {string} [name] country name from the flag's title/alt
 * @property {string|null} [flagSrc] validated site-relative flag path
 * @property {string} [reason] tooltip text when `status` is unknown
 */

/**
 * The member handle a profile link points at, decoded, or null.
 *
 * @param {Element} anchor
 * @returns {string|null}
 */
export function profileHandle(anchor) {
  const raw = anchor?.getAttribute('href')?.match(/\/Profile\.cfm\/([^/?#]+)/i)?.[1];
  if (!raw) return null;
  let handle = raw;
  try {
    handle = decodeURIComponent(raw);
  } catch {
    // A stray % in a raw href: keep it as written.
  }
  return collapse(handle) || null;
}

/**
 * Trade partners listed on the transactions table, one entry per member, each
 * with every link to them. The signed-in member is never a partner.
 *
 * @param {Document} doc
 * @returns {Map<string, {handle: string, anchors: Element[]}>} keyed by lower-cased handle
 */
export function findProposedPartners(doc) {
  const partners = new Map();
  const me = signedInUser(doc).toLowerCase();
  if (!me) {
    Log('Transaction Enhancer: signed-in member not found; partner countries not checked.', 'warn');
    return partners;
  }

  doc.querySelectorAll(TRANSACTION_LIST).forEach((table) => {
    Array.from(table.rows).forEach((row) => {
      row.querySelectorAll(PROFILE_LINK).forEach((anchor) => {
        const handle = profileHandle(anchor);
        const key = handle?.toLowerCase();
        if (!key || key === me) return;
        if (!partners.has(key)) partners.set(key, { handle, anchors: [] });
        partners.get(key).anchors.push(anchor);
      });
    });
  });
  return partners;
}

/**
 * Read the member's country from the flag in their profile's Location row.
 *
 * @param {Document} doc a parsed Profile.cfm page
 * @returns {CountryResult}
 */
export function parseMemberCountry(doc) {
  const locationRow = Array.from(doc.querySelectorAll('tr'))
    .find((tr) => collapse(tr.querySelector('strong')?.textContent) === 'Location:');
  const flag = locationRow?.querySelector('img[src*="/Images/Flags/"]');
  if (!flag) return { status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.NONE_LISTED };

  const src = flag.getAttribute('src') || '';
  const flagSrc = FLAG_SRC.test(src) ? src.replace(/^https:\/\/www\.tcdb\.com/i, '') : null;
  const code = (src.match(/\/([A-Za-z]{2})-[^/]*$/)?.[1] || '').toUpperCase();
  const name = collapse(flag.getAttribute('title') || flag.getAttribute('alt'));

  if (code === 'US' || name.toLowerCase() === US_NAME) return { status: COUNTRY_STATUS.US, code: 'US', name: name || 'United States', flagSrc: flagSrc || US_FLAG_SRC };
  if (!code && !name) return { status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.NONE_LISTED };
  return { status: COUNTRY_STATUS.FOREIGN, code, name: name || code, flagSrc };
}

function localStore() {
  try {
    return window.localStorage;
  } catch (error) {
    Log(`Transaction Enhancer: localStorage unavailable: ${error.message}`, 'warn');
    return null;
  }
}

/**
 * Cached countries younger than the TTL.
 *
 * @returns {Record<string, CountryResult & {at: number}>}
 */
export function readCountryCache(storage = localStore(), now = Date.now()) {
  if (!storage) return {};
  try {
    const stored = JSON.parse(storage.getItem(COUNTRY_CACHE_KEY));
    if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
    const fresh = {};
    Object.entries(stored).forEach(([key, entry]) => {
      if (entry && Object.values(COUNTRY_STATUS).includes(entry.status) && now - entry.at < COUNTRY_CACHE_TTL_MS) {
        fresh[key] = entry;
      }
    });
    return fresh;
  } catch {
    return {};
  }
}

/** Persist the cache, keeping the newest entries when over the cap. */
export function writeCountryCache(cache, storage = localStore()) {
  if (!storage) return;
  const kept = Object.entries(cache)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, COUNTRY_CACHE_MAX_ENTRIES);
  try {
    storage.setItem(COUNTRY_CACHE_KEY, JSON.stringify(Object.fromEntries(kept)));
  } catch (error) {
    Log(`Transaction Enhancer: could not store partner countries: ${error.message}`, 'warn');
  }
}

/**
 * Mark one partner link and its row. US partners show the US flag without a
 * row tint; non-US and unknown partners also tint the row.
 *
 * @param {Document} doc
 * @param {Element} anchor
 * @param {CountryResult} result
 */
export function markPartner(doc, anchor, result) {
  if (anchor.dataset.sctkCountry) return;
  anchor.dataset.sctkCountry = result.status;

  const row = anchor.closest('tr');
  let marker;
  if (result.status === COUNTRY_STATUS.US) {
    const label = result.name || 'United States';
    marker = el(doc, 'img', {
      className: 'sctk-tx-country-flag',
      src: result.flagSrc || US_FLAG_SRC,
      alt: label,
      title: label,
      width: 20,
      height: 20
    });
    anchor.after(marker);
    return;
  }

  if (result.status === COUNTRY_STATUS.FOREIGN && result.flagSrc) {
    marker = el(doc, 'img', {
      className: 'sctk-tx-country-flag',
      src: result.flagSrc,
      alt: result.name,
      title: result.name,
      width: 20,
      height: 20
    });
  } else {
    const label = result.status === COUNTRY_STATUS.FOREIGN
      ? result.name
      : (result.reason || UNKNOWN_REASON.NONE_LISTED);
    marker = el(doc, 'span', { className: 'sctk-tx-country-icon', title: label });
    marker.setAttribute('role', 'img');
    marker.setAttribute('aria-label', label);
    // A static literal from the icon set, so innerHTML is safe here.
    marker.innerHTML = icon('flag');
  }
  anchor.after(marker);

  if (row) {
    row.classList.add(result.status === COUNTRY_STATUS.FOREIGN ? 'sctk-tx-country-foreign' : 'sctk-tx-country-unknown');
  }
}

async function lookUpCountry(doc, handle, index, fetchPage) {
  const url = `/Profile.cfm/${encodeURIComponent(handle)}`;
  const response = await fetchPage(url, index);
  const html = await response.text();
  const marker = detectBlock(html);
  if (marker) throw new BlockedError(`Challenge page received instead of ${handle}'s profile (matched '${marker}').`);
  const Parser = doc.defaultView?.DOMParser || DOMParser;
  return parseMemberCountry(new Parser().parseFromString(html, 'text/html'));
}

function logCountrySummary(tabLabel, summary) {
  const parts = [`${summary.us} US`, `${summary.foreign} Non-US`];
  if (summary.unknown > 0) parts.push(`${summary.unknown} Unknown`);
  Log(`${tabLabel}: ${parts.join(', ')} flagged`, 'info', 'client');
}

/**
 * Flag each trade partner on the Proposed or Offers tab by country. Cached
 * members are marked at once; the rest are read one profile at a time through
 * the paced fetcher. A block stops the lookups and starts the export cooldown.
 *
 * @param {Document} doc
 * @param {object} [options]
 * @param {Storage|null} [options.storage]
 * @param {typeof fetchPageWithRetry} [options.fetchPage]
 * @param {() => number} [options.now]
 * @param {() => number} [options.cooldownMinutes]
 * @param {string} [options.tabLabel]
 * @returns {Promise<{partners: number, fetched: number, cached: number, stopped: boolean, us: number, foreign: number, unknown: number}>}
 */
export async function flagProposedPartners(doc, {
  storage = localStore(),
  fetchPage = fetchPageWithRetry,
  now = Date.now,
  cooldownMinutes = cooldownRemainingMinutes,
  tabLabel = Routes.isTransactionOffers() ? 'Offers' : 'Proposed'
} = {}) {
  const partners = findProposedPartners(doc);
  const summary = { partners: partners.size, fetched: 0, cached: 0, stopped: false, us: 0, foreign: 0, unknown: 0 };
  const tally = (status) => {
    if (status === COUNTRY_STATUS.US) summary.us++;
    else if (status === COUNTRY_STATUS.FOREIGN) summary.foreign++;
    else summary.unknown++;
  };
  if (partners.size === 0) {
    logCountrySummary(tabLabel, summary);
    return summary;
  }

  const cache = readCountryCache(storage, now());
  const pending = [];
  partners.forEach((partner, key) => {
    const hit = cache[key];
    if (!hit) {
      pending.push([key, partner]);
      return;
    }
    summary.cached++;
    tally(hit.status);
    partner.anchors.forEach((anchor) => markPartner(doc, anchor, hit));
  });
  if (pending.length === 0) {
    logCountrySummary(tabLabel, summary);
    return summary;
  }

  const remaining = cooldownMinutes();
  if (remaining > 0) {
    Log(`Transaction Enhancer: partner country lookups skipped, cooldown active (${remaining} min remaining).`, 'warn', 'client');
    summary.stopped = true;
    logCountrySummary(tabLabel, summary);
    return summary;
  }

  for (const [key, partner] of pending) {
    let result;
    try {
      result = await lookUpCountry(doc, partner.handle, summary.fetched + 1, fetchPage);
      summary.fetched++;
      cache[key] = { ...result, at: now() };
      writeCountryCache(cache, storage);
    } catch (error) {
      if (error instanceof BlockedError) {
        recordBlock(error.message, `/Profile.cfm/${encodeURIComponent(partner.handle)}`);
        showToast({ message: 'TCDB refused a profile lookup, so partner country checks stopped.', variant: 'warn' });
        summary.stopped = true;
        break;
      }
      Log(`Transaction Enhancer: country lookup failed for ${partner.handle}: ${error.message}`, 'warn', 'server');
      result = { status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.LOOKUP_FAILED };
    }
    tally(result.status);
    partner.anchors.forEach((anchor) => markPartner(doc, anchor, result));
  }
  logCountrySummary(tabLabel, summary);
  return summary;
}

export function initTransactionEnhancer() {
  const actions = Config.modules.transactionEnhancer?.actions || {};
  const txId = resolveTransactionId(document);

  if (Routes.isMemberFeedbackAdd()) {
    if (actions.feedbackControl) draftPositiveFeedback(document);
    return;
  }

  if (Routes.isTransactionEditItems()) {
    if (actions.conflictHighlighter) highlightEditItems(document, txId);
  } else if (Routes.isTransactionRemoveItems()) {
    if (actions.conflictHighlighter) highlightRemoveItems(document);
  } else {
    if (actions.conflictHighlighter) captureTransactionWarnings(document, txId);
    if (actions.packingSlipControl) evaluatePackingSlipState(document);
    if (actions.feedbackControl) evaluateFeedbackControl(document);
    if (actions.proposedCountryFlag && (Routes.isTransactionProposed() || Routes.isTransactionOffers())) {
      const tabLabel = Routes.isTransactionOffers() ? 'Offers' : 'Proposed';
      flagProposedPartners(document, { tabLabel }).catch((error) => {
        Log(`Transaction Enhancer: partner country check failed: ${error.message}`, 'error');
      });
    }
  }
}
