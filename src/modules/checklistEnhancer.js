/**
 * Real-time table filter for listing pages.
 *
 * Pages differ in how many tables and lists they hold and which one is the
 * listing, so nothing here names a page. `findListings` picks the listing by
 * what its rows contain, using the selectors in `SELECTOR_REGISTRY.checklist`.
 *
 * Where this runs is decided entirely by the module's `urlMatch` rules in
 * Settings. v2.42.0 also re-checked `Routes` here, which meant editing those
 * rules had no effect — the registry would admit the page and the module would
 * then refuse it. The route check is gone; the registry is the only gate.
 */

import { Config } from '../core/config.js';
import { Log } from '../core/log.js';
import { assertContract, recordContract } from '../core/contracts.js';
import { debounce } from '../ui/dom.js';
import { helpTipMarkup, initHelpTip } from '../ui/helpTip.js';
import { icon } from '../ui/icons.js';
import { Routes } from '../core/routes.js';
import { SELECTOR_REGISTRY } from '../core/selectors.js';
import { CardMetadataExtractor } from './cardNameFormatter.js';
import { showToast } from '../ui/toast.js';

/**
 * Return context-specific placeholder message based on page type.
 *
 * @returns {string}
 */
export function getFilterPlaceholder() {
  if (Routes.isViewAll()) {
    return 'Filter sets by name, year, or category...';
  }
  if (Routes.isChecklist() || Routes.isViewSet()) {
    return 'Filter cards by #, player, or team...';
  }
  if (Routes.isCollection() || Routes.isForSaleTrade() || Routes.isWantlist() || Routes.isAddMultiples()) {
    return 'Filter cards by #, player, or team...';
  }
  if (Routes.isPlayerPage() || Routes.isPlayerCollection()) {
    return 'Filter cards by #, set, or year...';
  }
  return 'Filter items by name, number, or keyword...';
}

/**
 * Containers that hold a listing table, most specific first.
 *
 * Only checklist and set-index pages have `#main-content-area`. The for-sale,
 * wantlist, add-multiples, and collection views wrap their table in `#content`
 * instead — so requiring the first selector meant the filter silently never
 * appeared on three of the four routes its own config lists. Confirmed against
 * real captures in `test/fixtures/real/`.
 */
export const FILTER_SCOPES = SELECTOR_REGISTRY.checklist.scopes;

const {
  dataRows: DATA_ROW_SELECTOR,
  listings: LISTING_SELECTOR,
  itemLinks: ITEM_LINK_SELECTOR,
  detailRows: DETAIL_SELECTOR,
  // Navigation, pickers and sidebars: never a listing, never searchable text.
  chrome: CHROME_SELECTOR
} = SELECTOR_REGISTRY.checklist;

/** Applied to filtered-out rows. Defined in `ui/styles.js`. */
const HIDDEN_CLASS = 'tk-hidden';

const WRAP_ID = 'tk-checklist-filter-wrap';
const HELP_ID = 'tk-filter-help';

/** A mutation touching one of these can change what the listing is. */
const LISTING_PART_SELECTOR = `${LISTING_SELECTOR}, tr, li`;

const CARD_LINK_SELECTOR = 'a[href*="ViewCard.cfm"], a[href*="/cid/"], a[href*="CollectionCard.cfm"]';

const ACTION_LINK =
  /Collection(Add|Edit|Want|Status|Move|Remove)|SalesLinks|MODE=|(Team|Person)\.cfm/;

/** Control text (option lists, button captions) is not part of an item. */
const NON_TEXT_TAGS = new Set(['SCRIPT', 'STYLE', 'SELECT', 'BUTTON', 'TEXTAREA', 'TEMPLATE']);
const INLINE_TAGS = new Set(['A', 'B', 'I', 'EM', 'STRONG', 'SPAN', 'SMALL', 'SUP', 'SUB', 'FONT', 'U']);

const FILTER_HELP = `
  <p>Shows rows that match <strong>every</strong> word. Case and accents are ignored.</p>
  <ul>
    <li><code>trout</code><span>Text anywhere in the card name, team, set or notes</span></li>
    <li><code>20</code><span>Card number 20, or 20 as a whole number in the name, team or set</span></li>
    <li><code>#20</code><span>Card number 20 only</span></li>
    <li><code>#PP</code><span>Card numbers with that prefix, such as PP-7</span></li>
    <li><code>"mike trout"</code><span>Exact phrase</span></li>
    <li><code>trout angels</code><span>Both words, in any order</span></li>
    <li><code>20, royals</code><span>Either one. Use , ; or | for OR</span></li>
    <li><code>1 2 3</code><span>Any of these numbers, when there are only numbers</span></li>
  </ul>
  <p>Press Escape in the box to clear the filter.</p>`;

/** Lowercase, accents removed, whitespace collapsed. */
function fold(text) {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

const cleanNumber = (cardNo) => (cardNo || '').replace(/^#/, '').trim().toLowerCase();

/** Text of `node` without menus, dialogs, controls or the `skip` element. */
function visibleText(node, skip = null) {
  let out = '';
  for (let child = node.firstChild; child; child = child.nextSibling) {
    if (child.nodeType === 3) {
      out += child.data;
    } else if (child.nodeType === 1 && child !== skip && !NON_TEXT_TAGS.has(child.tagName)) {
      if ((child.className || child.id) && child.matches(CHROME_SELECTOR)) continue;
      const text = visibleText(child, skip);
      out += INLINE_TAGS.has(child.tagName) ? text : ` ${text} `;
    }
  }
  return out;
}

/**
 * Find a row's card number and the text that follows it.
 *
 * Quantity badges and checkboxes sit before the card number, so only what comes
 * after it is searched for numbers.
 *
 * @param {HTMLElement} el
 * @returns {{cardNo: string, names: string}}
 */
function readItem(el) {
  const cells = el.cells ? Array.from(el.cells) : [el];
  const textFrom = (cell, skip) =>
    cells.slice(Math.max(0, cells.indexOf(cell))).map((c) => visibleText(c, skip)).join(' ');

  const cardLinks = Array.from(el.querySelectorAll(CARD_LINK_SELECTOR)).filter(
    (a) => a.textContent.trim() && !a.querySelector('img, i') && !ACTION_LINK.test(a.href) && !a.closest(CHROME_SELECTOR)
  );
  const [link] = cardLinks;

  if (link) {
    const text = link.textContent.trim();
    const hasOwnName = cardLinks.length > 1 || el.querySelector('a[href*="Person.cfm"]') !== null;
    if (/^\S{1,15}$/.test(text) && (/\d|^nno$/i.test(text) || hasOwnName)) {
      return { cardNo: text, names: textFrom(link.closest('td'), link) };
    }
  }

  const text = link ? textFrom(link.closest('td')) : visibleText(el);
  const titled = text.match(/#\s?([^\s,;]+)/);
  if (titled) return { cardNo: titled[1], names: text.replace(titled[0], ' ') };

  const first = el.cells?.[0];
  const firstText = first ? visibleText(first).trim() : '';
  if (/^(?=.*\d)[A-Z0-9-]{1,10}$/i.test(firstText) && !first.querySelector('img, a[href*="CollectionEdit"]')) {
    return { cardNo: firstText, names: textFrom(cells[1] || first, first) };
  }

  return { cardNo: '', names: text };
}

/**
 * Extract raw card number text from a listing row element.
 *
 * @param {HTMLElement} el
 * @returns {string}
 */
export function extractCardNo(el) {
  return el ? readItem(el).cardNo : '';
}

const rowsOf = (container) =>
  container.rows
    ? Array.from(container.rows)
    : Array.from(container.children).filter((child) => child.tagName === 'LI');

const outsideChrome = (el) => !el.closest(CHROME_SELECTOR);

const holds = (row, selector) => Array.from(row.querySelectorAll(selector)).some(outsideChrome);

/** A full-width row holding an expandable block, or nothing at all. */
function isDetailRow(row) {
  if (row.tagName !== 'TR') return row.matches(DETAIL_SELECTOR);
  if (row.cells.length !== 1) return false;
  const [cell] = row.cells;
  return cell.querySelector(DETAIL_SELECTOR) !== null ||
    (cell.textContent.trim() === '' && !cell.querySelector('img, input, select'));
}

function isDataRow(row) {
  return (
    !Array.from(row.cells || []).some((cell) => cell.tagName === 'TH') &&
    !isDetailRow(row) &&
    holds(row, DATA_ROW_SELECTOR) &&
    // A row wrapping another table is page layout.
    !(row.cells && holds(row, 'table'))
  );
}

/**
 * The tables and lists on the page that hold items, in page order.
 *
 * One item is enough only when it links to a card or a set and is not a
 * heading, because option bars and page titles are one-row tables too. When
 * nothing qualifies, the largest plain table stands in.
 *
 * @param {HTMLElement} scope
 * @returns {Array<{container: HTMLElement, rows: HTMLElement[]}>}
 */
function findListings(scope) {
  const found = [];
  let fallback = null;

  scope.querySelectorAll(LISTING_SELECTOR).forEach((container) => {
    if (!outsideChrome(container)) return;
    if (found.length > 0 && found[found.length - 1].container.contains(container)) return;

    const all = rowsOf(container);
    const rows = all.filter(isDataRow);
    const single = rows.length === 1 && holds(rows[0], ITEM_LINK_SELECTOR) && !rows[0].querySelector('h1, h2, h3');
    if (rows.length > 1 || single) {
      found.push({ container, rows });
      return;
    }

    if (container.rows && all.length > 1 && !container.querySelector('table')) {
      const plain = all.filter((row) => !row.querySelector('th') && row.textContent.trim() !== '');
      if (plain.length > (fallback?.rows.length || 0)) fallback = { container, rows: plain };
    }
  });

  return found.length > 0 || !fallback ? found : [fallback];
}

/** Expandable rows between `row` and the next item; they show and hide with it. */
function detailsOf(row) {
  const details = [];
  let next = row.nextElementSibling;
  while (next && (next.tagName === row.tagName || next.matches(DETAIL_SELECTOR)) && isDetailRow(next)) {
    details.push(next);
    next = next.nextElementSibling;
  }
  return details;
}

function indexListings(listings) {
  return listings.flatMap(({ rows }) =>
    rows.map((el) => {
      const { cardNo, names } = readItem(el);
      const details = detailsOf(el);
      return {
        el,
        details,
        haystack: fold([el, ...details].map((part) => visibleText(part)).join(' ')),
        names: fold(names),
        cardNo,
        cleanCardNo: cleanNumber(cardNo)
      };
    })
  );
}

/**
 * Build the searchable index of data rows and list items.
 *
 * @param {HTMLElement} mainContent
 * @returns {Array<{el: HTMLElement, details: HTMLElement[], haystack: string, names: string, cardNo: string, cleanCardNo: string}>}
 */
export function buildRowIndex(mainContent) {
  return indexListings(findListings(mainContent));
}

/**
 * Turn filter text into row tests. `FILTER_HELP` describes these rules to the
 * user; keep the two in step.
 *
 * A row matches when any group matches. `,` `;` and `|` start a new group, and
 * every term in a group must match. A group of only numbers matches any of
 * them, since an item has one card number.
 *
 * @param {string} term
 * @returns {Array<(row: {haystack: string, names?: string, cleanCardNo: string}) => boolean>}
 */
function parseConditions(term) {
  const groups = [];
  let conditions = [];
  let onlyNumbers = true;
  const endGroup = () => {
    const tests = conditions;
    if (tests.length > 0) {
      groups.push(onlyNumbers ? (row) => tests.some((test) => test(row)) : (row) => tests.every((test) => test(row)));
    }
    conditions = [];
    onlyNumbers = true;
  };

  for (const [token, phrase] of term.matchAll(/"([^"]*)"?|[,;|]|[^,;|.\s"]+/g)) {
    if (/^[,;|]$/.test(token)) {
      endGroup();
      continue;
    }
    if (phrase !== undefined) {
      const text = fold(phrase);
      if (text) {
        conditions.push(({ haystack }) => haystack.includes(text));
        onlyNumbers = false;
      }
      continue;
    }

    const text = fold(token);
    const number = text.replace(/^#/, '');
    if (!number) continue;
    if (!/^(#|\d+[a-z]?$)/.test(text)) onlyNumbers = false;

    if (text.startsWith('#')) {
      conditions.push(({ cleanCardNo, haystack }) =>
        cleanCardNo ? cleanCardNo === number || cleanCardNo.startsWith(`${number}-`) : haystack.includes(text)
      );
    } else if (/^\d+$/.test(number)) {
      const word = new RegExp(`(?<![a-z0-9])${number}(?![a-z0-9])`);
      conditions.push(({ cleanCardNo, names, haystack }) =>
        cleanCardNo === number || word.test(names ?? (cleanCardNo ? '' : haystack))
      );
    } else {
      conditions.push(({ haystack }) => haystack.includes(text));
    }
  }
  endGroup();
  return groups;
}

/**
 * Show rows matching `term`, hide the rest.
 *
 * @param {Array<{el: HTMLElement, haystack: string, details?: HTMLElement[], names?: string, cardNo?: string, cleanCardNo?: string}>} index
 * @param {string} term
 * @returns {number} rows still visible
 */
export function applyFilter(index, term) {
  const conditions = parseConditions(term || '');

  let visible = 0;
  const updates = index.map((row) => {
    const cleanCardNo = row.cleanCardNo ?? cleanNumber(row.cardNo || extractCardNo(row.el));
    const match = conditions.length === 0 || conditions.some((test) => test({ ...row, cleanCardNo }));
    if (match) visible++;
    return { row, match };
  });

  const updateVisibility = () => {
    updates.forEach(({ row, match }) => {
      row.el.classList.toggle(HIDDEN_CLASS, !match);
      row.details?.forEach((detail) => detail.classList.toggle(HIDDEN_CLASS, !match));
    });
  };

  if (typeof requestAnimationFrame === 'function') {
    requestAnimationFrame(updateVisibility);
  } else {
    updateVisibility();
  }

  return visible;
}

/**
 * Find the narrowest container that holds a listing table or list.
 *
 * @param {Document|HTMLElement} [root]
 * @returns {HTMLElement|null}
 */
export function findFilterScope(root = document) {
  for (const selector of FILTER_SCOPES) {
    const el = root.querySelector(selector);
    if (el && el.querySelector(LISTING_SELECTOR)) return el;
  }
  return null;
}

/**
 * The element the bar goes directly above.
 *
 * With one listing that is the listing. With several, each may sit in its own
 * titled block, and a bar inside the first block would read as filtering only
 * that block, so it goes above the block instead, or above the first heading
 * when the groups share one block.
 */
function targetFor(listings, scope) {
  if (listings.length === 0) return null;
  let target = listings[0].container;
  if (listings.length > 1) {
    while (
      target.parentElement &&
      target.parentElement !== scope &&
      !listings.slice(1).some(({ container }) => target.parentElement.contains(container))
    ) {
      target = target.parentElement;
    }
    while (target.previousElementSibling?.matches('h1, h2, h3, h4, h5, h6, a[name]')) {
      target = target.previousElementSibling;
    }
  }
  return target;
}

/**
 * Find the element inside mainContent to position the filter bar above.
 *
 * @param {HTMLElement} mainContent
 * @returns {HTMLElement|null}
 */
export function findFilterTarget(mainContent) {
  return targetFor(findListings(mainContent), mainContent);
}

/** The two copy buttons differ only in template and wording. */
const COPY_FORMATS = [
  {
    id: 'tk-checklist-filter-copy-friendly',
    icon: 'copy',
    title: 'Copy Formatted Text',
    toast: 'Copied',
    enabled: () => Config.global.cardFormatterShowCopy !== false,
    template: () => Config.global.cardFormatterTemplate || '{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}'
  },
  {
    id: 'tk-checklist-filter-copy-tsv',
    icon: 'tsv',
    title: 'Copy Tab-Separated Values (TSV)',
    toast: 'Copied TSV for',
    enabled: () => Config.global.cardFormatterShowTSV !== false,
    template: () =>
      Config.global.cardFormatterTSVTemplate ||
      '{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}'
  }
];

function copyRows(rows, format, button) {
  if (rows.length === 0) {
    showToast({ message: 'No matching items to copy.', variant: 'warning' });
    return;
  }

  const template = format.template();
  const lines = rows
    .map(({ el }) => {
      const tokens = CardMetadataExtractor.extractFromRow(el, document);
      return tokens
        ? CardMetadataExtractor.compile(template, tokens)
        : el.textContent.replace(/\s+/g, ' ').trim();
    })
    .filter(Boolean);

  const clipboard = (document.defaultView || window).navigator?.clipboard;
  const written = clipboard?.writeText ? clipboard.writeText(lines.join('\n')) : Promise.resolve();
  written
    .then(() => {
      button.innerHTML = icon('check');
      showToast({ message: `${format.toast} <b>${lines.length}</b> filtered record(s) to clipboard`, variant: 'success' });
      setTimeout(() => {
        button.innerHTML = icon(format.icon);
      }, 1200);
    })
    .catch((err) => {
      Log(`Clipboard write failed: ${err.message}`, 'error');
    });
}

/** The installed bar, for the observer. @type {{invalidate: () => void, refresh: () => void}|null} */
let activeFilter = null;

/**
 * Insert the filter box above the listing and wire it up.
 *
 * @param {HTMLElement} mainContent
 * @returns {boolean} true if filter was installed or already present
 */
function installFilter(mainContent) {
  if (document.getElementById(WRAP_ID)) return true;

  let listings = findListings(mainContent);
  let target = targetFor(listings, mainContent);
  if (!target) return false;

  const itemCount = listings.reduce((sum, { rows }) => sum + rows.length, 0);
  Log(`Checklist filter indexed ${itemCount} data item(s).`, 'info');
  recordContract('checklistEnhancer', `indexed ${itemCount} data item(s)`, itemCount > 0);

  const copyEnabled = Config.modules.cardNameFormatter?.enabled !== false;
  const copyButtons = COPY_FORMATS.map(
    (format) => `
    <button type="button" id="${format.id}" class="sctk-btn" title="${format.title}" aria-label="${format.title}" style="display: ${copyEnabled && format.enabled() ? 'inline-flex' : 'none'};">
      ${icon(format.icon)}
    </button>`
  ).join('');

  const filterWrap = document.createElement('div');
  filterWrap.id = WRAP_ID;
  filterWrap.innerHTML = `
    <strong>Filter Items</strong>
    ${helpTipMarkup({ id: HELP_ID, label: 'Filter Matching Help', body: FILTER_HELP })}
    <div id="tk-checklist-filter-container">
      <input type="text" id="tk-checklist-filter" placeholder="${getFilterPlaceholder()}" autocomplete="off"
             title="Type to filter active listing items in real time" aria-label="Filter Items">
      <button type="button" id="tk-checklist-filter-clear" title="Clear Filter" aria-label="Clear Filter" style="display: none;">
        ${icon('x')}
      </button>
    </div>
    <button type="button" id="tk-checklist-filter-select-all" class="sctk-btn" title="Select all visible matching items" aria-label="Select All Visible Items" style="display: none;">
      Select All
    </button>
    <span id="tk-filter-count" aria-live="polite"></span>${copyButtons}
  `;
  target.before(filterWrap);
  initHelpTip(filterWrap, HELP_ID);

  const countEl = filterWrap.querySelector('#tk-filter-count');
  const input = filterWrap.querySelector('#tk-checklist-filter');
  const clearBtn = filterWrap.querySelector('#tk-checklist-filter-clear');
  const selectAllBtn = filterWrap.querySelector('#tk-checklist-filter-select-all');

  // Reading every row's text is the expensive part and nothing needs it until
  // the filter is used, so the bar appears first and the index follows.
  let index = null;
  const getIndex = () => {
    index ??= indexListings(listings);
    return index;
  };
  const visibleRows = () => getIndex().filter(({ el }) => !el.classList.contains(HIDDEN_CLASS));
  const currentTerm = () => input.value.toLowerCase().trim();

  const apply = (term) => {
    const rows = getIndex();
    const visible = applyFilter(rows, term);
    countEl.textContent = term === '' ? '' : `${visible} of ${rows.length}`;
    const canSelect = term !== '' && visible > 0 && rows.some(({ el }) => el.querySelector('input[type="checkbox"]'));
    selectAllBtn.style.display = canSelect ? 'inline-flex' : 'none';
    Log(`Checklist filter: applied term "${term}" (${visible} of ${rows.length} visible)`, 'debug');
  };
  const run = debounce(apply, Config.global.checklistFilterDebounceMs);

  const performFilter = () => {
    clearBtn.style.display = input.value.trim() !== '' ? 'inline-flex' : 'none';
    run(currentTerm());
  };

  input.addEventListener('focus', getIndex, { once: true });
  input.addEventListener('input', performFilter);
  input.addEventListener('keydown', (e) => {
    // The listing, and so the bar, can sit inside a form that saves quantities.
    if (e.key === 'Enter') e.preventDefault();
    if (e.key === 'Escape' && input.value !== '') {
      e.stopPropagation();
      input.value = '';
      performFilter();
    }
  });

  clearBtn.addEventListener('click', () => {
    input.value = '';
    input.focus();
    performFilter();
  });

  selectAllBtn.addEventListener('click', () => {
    let count = 0;
    visibleRows().forEach(({ el }) => {
      const cb = el.querySelector('input[type="checkbox"]');
      if (cb && !cb.checked) {
        cb.click();
        count++;
      }
    });
    Log(`Checklist filter: "Select All" clicked, checked ${count} matching item checkbox(es).`, 'debug');
  });

  COPY_FORMATS.forEach((format) => {
    const button = filterWrap.querySelector(`#${format.id}`);
    button.addEventListener('click', () => copyRows(visibleRows(), format, button));
  });

  if (typeof requestIdleCallback === 'function') {
    requestIdleCallback(() => filterWrap.isConnected && getIndex());
  }

  activeFilter = {
    invalidate: () => {
      index = null;
    },
    refresh: () => {
      listings = findListings(mainContent);
      index = null;
      const nextTarget = targetFor(listings, mainContent);
      if (nextTarget && nextTarget !== target) {
        target = nextTarget;
        const hadFocus = document.activeElement === input;
        target.before(filterWrap);
        if (hadFocus) input.focus();
      }
      if (currentTerm() !== '') apply(currentTerm());
    }
  };

  return true;
}

/** Changes the toolkit made to its own bar. */
function isOwnMutation({ target, addedNodes, removedNodes }) {
  if (target.closest?.(`#${WRAP_ID}`)) return true;
  const nodes = [...addedNodes, ...removedNodes];
  return nodes.length > 0 && nodes.every((node) => node.id === WRAP_ID);
}

/** Active observers tracking checklist filter insertion. */
export const ActiveObservers = new Set();

/**
 * Disconnect and clear all active checklistEnhancer observers.
 */
export function disconnectChecklistEnhancer() {
  ActiveObservers.forEach((obs) => {
    try {
      obs.disconnect();
    } catch {
      // Ignore disconnect errors
    }
  });
  ActiveObservers.clear();
}

/**
 * Watch for listing containers or tables that render dynamically or arrive via late DOM updates / AJAX.
 *
 * @param {object} [options]
 * @param {number} [options.timeoutMs] optional timeout to auto-disconnect
 * @returns {MutationObserver|null}
 */
export function observeChecklistFilter(options = {}) {
  disconnectChecklistEnhancer();

  if (typeof MutationObserver !== 'function' || typeof document === 'undefined') return null;

  const target = document.getElementById('main-content-area') || document.getElementById('content') || document.body;
  if (!target) return null;

  let debounceTimer = null;

  const observer = new MutationObserver((mutations) => {
    const outside = mutations.filter((m) => !isOwnMutation(m));
    if (outside.length === 0) return;
    activeFilter?.invalidate();

    // Buttons and badges added to rows by other modules change no listing.
    const listingChanged = outside.some((m) =>
      [...m.addedNodes, ...m.removedNodes].some(
        (node) => node.nodeType === 1 && (node.matches(LISTING_PART_SELECTOR) || node.querySelector(LISTING_PART_SELECTOR))
      )
    );
    if (!listingChanged) return;

    if (debounceTimer) clearTimeout(debounceTimer);
    debounceTimer = setTimeout(() => {
      try {
        if (document.getElementById(WRAP_ID)) {
          activeFilter?.refresh();
          return;
        }
        const scope = findFilterScope();
        if (scope && installFilter(scope)) {
          Log('Checklist Enhancer: Installed filter bar via late DOM update / AJAX observer.', 'info');
        }
      } catch (err) {
        Log(`Checklist Enhancer observer error: ${err.message}`, 'warn');
      }
    }, 150);
  });

  try {
    observer.observe(target, { childList: true, subtree: true });
    ActiveObservers.add(observer);

    if (options.timeoutMs > 0) {
      setTimeout(() => {
        if (debounceTimer) clearTimeout(debounceTimer);
        try {
          observer.disconnect();
        } finally {
          ActiveObservers.delete(observer);
        }
      }, options.timeoutMs);
    }
  } catch (err) {
    Log(`Checklist Enhancer: Failed to observe target element: ${err.message}`, 'warn');
    observer.disconnect();
    return null;
  }

  return observer;
}

export function initChecklistEnhancer() {
  if (!Config.modules.checklistEnhancer.actions.realtimeFilter) return;

  disconnectChecklistEnhancer();

  if (document.getElementById(WRAP_ID)) {
    observeChecklistFilter();
    return;
  }

  const scope = findFilterScope();
  if (!scope) {
    Log('Checklist Enhancer: Waiting for listing container to render...', 'info');
    assertContract('checklistEnhancer', [
      { selector: FILTER_SCOPES.join(', '), label: 'a listing container holding a table or list', optional: true }
    ]);
  } else {
    installFilter(scope);
  }

  observeChecklistFilter();
}

