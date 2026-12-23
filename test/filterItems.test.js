/**
 * Filter Items: matching rules, bar placement and load cost.
 *
 * Placement and indexing run against real captures, because every layout bug
 * this covers came from a page whose first table was not its listing.
 */

import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { JSDOM } from 'jsdom';

import {
  applyFilter,
  buildRowIndex,
  disconnectChecklistEnhancer,
  extractCardNo,
  findFilterScope,
  findFilterTarget,
  initChecklistEnhancer
} from '../src/modules/checklistEnhancer.js';
import { initCsvExportEngine } from '../src/modules/csvExportEngine.js';
import { initInputOptimization } from '../src/modules/inputOptimization.js';
import { TOOLBAR_CSS } from '../src/ui/styles.js';
import { Toolbar } from '../src/ui/toolbar.js';

const real = (name) =>
  new JSDOM(readFileSync(fileURLToPath(new URL(`./fixtures/real/${name}.html`, import.meta.url)), 'utf8'));

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Point the ambient globals at `dom`, as the page would, and undo it after. */
function ambient(t, dom) {
  const names = ['document', 'window', 'MutationObserver', 'ResizeObserver'];
  const saved = names.map((name) => [name, Object.getOwnPropertyDescriptor(globalThis, name)]);
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  globalThis.MutationObserver = dom.window.MutationObserver;
  t.after(() => {
    disconnectChecklistEnhancer();
    saved.forEach(([name, desc]) => {
      if (desc) Object.defineProperty(globalThis, name, desc);
      else delete globalThis[name];
    });
  });
  return dom.window.document;
}

const card = (no, name, team, lead = '') => `
  <tr>${lead}
    <td><a href="/ViewCard.cfm/sid/1/cid/${no}/x">${no}</a></td>
    <td><a href="/Person.cfm/pid/1/x">${name}</a></td>
    <td><a href="/Team.cfm/tid/1/x">${team}</a></td>
  </tr>`;

const page = (rows) => new JSDOM(`<body><div id="content"><table id="cards">${rows}</table></div></body>`);

function matches(dom, term) {
  const index = buildRowIndex(findFilterScope(dom.window.document));
  applyFilter(index, term);
  return index
    .filter(({ el }) => !el.classList.contains('tk-hidden'))
    .map(({ el }) => extractCardNo(el));
}

const type = (doc, value) => {
  const input = doc.getElementById('tk-checklist-filter');
  input.value = value;
  input.dispatchEvent(new doc.defaultView.Event('input', { bubbles: true }));
};

// --- matching ----------------------------------------------------------------

const QTY = '<td><a href="/CollectionEdit.cfm?ItemID=1"><span class="badge">3</span></a></td>';
const MENU = `<td><div class="btn-group"><button type="button">Actions</button>
  <ul class="dropdown-menu"><li><a href="/x">View Rainbow</a></li></ul></div></td>`;
const listing = () => page([
  card('2', 'Bo Jackson', 'Kansas City Royals', QTY + MENU),
  card('20', 'NL 2013 Batting Leaders', 'National League', QTY + MENU),
  card('201', 'Ronald Acuña Jr. SN2013', 'Atlanta Braves', QTY + MENU),
  card('PP-7', 'Mike Moustakas', 'Kansas City Royals', QTY + MENU),
  card('PP-70', 'Mike Trout', 'St. Louis Cardinals', QTY + MENU)
].join(''));

const CASES = [
  ['a card number matches exactly', '20', ['20']],
  ['a number also matches a whole word in the card name', '2013', ['20']],
  ['# limits a number to the card number', '#2013', []],
  ['# matches a card number', '#2', ['2']],
  ['# matches an alphanumeric card number exactly', '#pp-7', ['PP-7']],
  ['# matches a card number prefix before its dash', '#pp', ['PP-7', 'PP-70']],
  ['card name', 'moustakas', ['PP-7']],
  ['team', 'royals', ['2', 'PP-7']],
  ['accents are optional', 'acuna', ['201']],
  ['accents typed by the user still match', 'acuña', ['201']],
  ['space means AND', 'jackson trout', []],
  ['words may match in different columns', 'trout cardinals', ['PP-70']],
  ['a second partial word narrows the list', 'royals mo', ['PP-7']],
  ['a dot between words means AND', 'st. louis', ['PP-70']],
  ['comma means OR', 'jackson, trout', ['2', 'PP-70']],
  ['semicolon means OR', 'jackson;trout', ['2', 'PP-70']],
  ['pipe means OR', 'jackson | trout', ['2', 'PP-70']],
  ['AND binds tighter than OR', 'royals jackson, mike cardinals', ['2', 'PP-70']],
  ['a trailing comma adds nothing', 'trout, ', ['PP-70']],
  ['a list of only numbers means OR', '2 20', ['2', '20']],
  ['a list of only # numbers means OR', '#2 #pp-7', ['2', 'PP-7']],
  ['a number beside a word means AND', '2 royals', ['2']],
  ['a quoted phrase beside a word means AND', '"mike trout" royals', []],
  ['quotes keep a phrase together', '"mike trout"', ['PP-70']],
  ['a quoted phrase may contain a separator', '"st. louis"', ['PP-70']],
  ['a quoted phrase combines with other terms', '"mike trout", #20', ['20', 'PP-70']],
  ['an unclosed quote still filters while typing', '"mike tr', ['PP-70']],
  ['the quantity badge is not searchable', '3', []],
  ['action menu text is not searchable', 'rainbow', []]
];

for (const [name, term, expected] of CASES) {
  test(`matching: ${name} (${term})`, () => {
    assert.deepEqual(matches(listing(), term), expected);
  });
}

test('matching: option text in a quantity picker is not searchable', () => {
  const picker = '<td><select><option>Gem Mint</option></select></td>';
  const dom = page(card('1', 'Bo Jackson', 'Royals', picker) + card('2', 'Mike Trout', 'Angels', picker));
  assert.deepEqual(matches(dom, 'gem'), []);
});

test('matching: number, name and team all work when the row is one title link', () => {
  const row = (no, title) => `<tr>${QTY}<td><a href="/ViewCard.cfm/sid/1/cid/${no}/x">${title}</a></td></tr>`;
  const dom = page(
    row(1, '1981 TCMA Oklahoma City 89ers #17 Ryne Sandberg') + row(2, '2017 Topps #81 Kris Bryant')
  );
  assert.deepEqual(matches(dom, '17'), ['17']);
  assert.deepEqual(matches(dom, '2017'), ['81']);
  assert.deepEqual(matches(dom, 'sandberg'), ['17']);
  assert.deepEqual(matches(dom, '3'), []);
});

// --- placement ---------------------------------------------------------------

/** Fixture -> a link that lives in the listing the bar must sit on top of. */
const PLACEMENT = {
  'checklist': 'a[href*="/ViewCard.cfm"]',
  'checklist-variations': 'a[href*="/ViewCard.cfm"]',
  'checklist-non-sport': 'a[href*="/ViewCard.cfm"]',
  'checklist-var-err-uer-cor': 'a[href*="/ViewCard.cfm"]',
  'add-multiples-text': 'a[href*="/ViewCard.cfm"]',
  'for-sale-trade': 'a[href*="/ViewCard.cfm"]',
  'wantlist': 'a[href*="/ViewCard.cfm"]',
  'collection-browse': 'a[href*="/ViewCard.cfm"]',
  'collection-mode': 'a[href*="/ViewCard.cfm"]',
  'player-collection': 'a[href*="/ViewCard.cfm"]',
  'player-wantlist': 'a[href*="/ViewCard.cfm"]'
};

for (const [name, selector] of Object.entries(PLACEMENT)) {
  test(`placement: ${name} puts the bar directly above the table it filters`, (t) => {
    const doc = ambient(t, real(name));
    initChecklistEnhancer();
    const next = doc.getElementById('tk-checklist-filter-wrap').nextElementSibling;
    assert.equal(next.tagName, 'TABLE');
    assert.ok(next.rows.length > 5, `sits above a ${next.rows.length}-row table`);
    assert.ok(next.querySelector(selector));
    const index = buildRowIndex(findFilterScope(doc));
    assert.ok(index.every(({ el }) => el.closest('table') === next), 'a row outside that table is filtered');
  });
}

test('placement: a single list keeps the bar directly above it, under its heading', () => {
  const doc = real('view-all').window.document;
  const target = findFilterTarget(findFilterScope(doc));
  assert.equal(target.tagName, 'UL');
  assert.ok(target.querySelectorAll('a[href*="ViewSet.cfm"], a[href*="Checklist.cfm"], a[href*="/sid/"]').length > 5);
});

test('placement: a page of several headed lists gets one bar above the first heading', () => {
  const list = (n) => `<a name="g${n}"></a><h3>Group ${n}</h3>
    <ul><li><a href="/ViewSet.cfm/sid/${n}1">Set ${n}1</a></li><li><a href="/ViewSet.cfm/sid/${n}2">Set ${n}2</a></li></ul>`;
  const target = (html) =>
    findFilterTarget(findFilterScope(new JSDOM(`<body><div id="content">${html}</div></body>`).window.document));

  const shared = target(`<p>Intro</p><div class="block1">${list(1)}${list(2)}</div>`);
  assert.equal(shared.outerHTML, '<a name="g1"></a>');

  const separate = target(`<p>Intro</p><div class="block1">${list(1)}</div><div class="block1">${list(2)}</div>`);
  assert.equal(separate.className, 'block1');
});

test('placement: header, option and pagination blocks are never filtered', () => {
  const dom = new JSDOM(`<body><div id="content">
    <table id="head"><tr><td><h1><a href="/Person.cfm/pid/1">Bo Jackson</a></h1></td></tr></table>
    <table id="options"><tr><td><a href="/ViewCollection.cfm?MODE=Team">Team</a></td></tr></table>
    <ul class="pagination"><li><a href="/Checklist.cfm/sid/1?PageIndex=1">1</a></li><li><a href="/Checklist.cfm/sid/1?PageIndex=2">2</a></li></ul>
    <table id="cards">${card('1', 'Bo Jackson', 'Royals')}${card('2', 'Mike Trout', 'Angels')}</table>
  </div></body>`);
  const scope = findFilterScope(dom.window.document);
  assert.equal(findFilterTarget(scope).id, 'cards');
  assert.equal(buildRowIndex(scope).length, 2);
});

test('placement: the bar moves when the real listing arrives after a placeholder', async (t) => {
  const doc = ambient(t, new JSDOM(`<body><div id="content">
    <table id="early"><tr><td>Loading</td></tr><tr><td>Please wait</td></tr></table>
  </div></body>`));
  initChecklistEnhancer();
  doc.getElementById('content').insertAdjacentHTML(
    'beforeend', `<table id="cards">${card('1', 'Bo Jackson', 'Royals')}${card('2', 'Mike Trout', 'Angels')}</table>`
  );
  await wait(300);
  assert.equal(doc.getElementById('tk-checklist-filter-wrap').nextElementSibling.id, 'cards');
});

test('Enter in the filter does not submit the form around the table', (t) => {
  const doc = ambient(t, page(card('1', 'A', 'B') + card('2', 'C', 'D')));
  initChecklistEnhancer();
  const event = new doc.defaultView.KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
  doc.getElementById('tk-checklist-filter').dispatchEvent(event);
  assert.equal(event.defaultPrevented, true);
});

// --- detail rows and late rows -----------------------------------------------

const hidden = (doc, id) => doc.getElementById(id).classList.contains('tk-hidden');

for (const [name, detail] of [
  ['expandable collection', '<div id="hideDiv1" style="display:none"></div>'],
  ['checklist variation', '<div class="collapse" id="collapseArea1"><table><tr><td><a href="/ViewCard.cfm/sid/1/cid/9/x">1b</a> Factory set border 1989</td></tr></table></div>']
]) {
  test(`detail rows: an ${name} row follows its card and is not counted`, () => {
    const dom = page(`${card('1', 'Bo Jackson', 'Royals')}<tr id="d"><td colspan="3">${detail}</td></tr>${card('2', 'Mike Trout', 'Angels')}`);
    const doc = dom.window.document;
    const index = buildRowIndex(findFilterScope(doc));
    assert.equal(index.length, 2);
    applyFilter(index, 'trout');
    assert.equal(hidden(doc, 'd'), true);
    applyFilter(index, 'jackson');
    assert.equal(hidden(doc, 'd'), false);
  });
}

test('detail rows: variation text finds its card, but its numbers do not', () => {
  const dom = page(`${card('1', 'Bo Jackson', 'Royals')}
    <tr><td colspan="3"><div class="collapse">Factory set border 1989</div></td></tr>${card('2', 'Mike Trout', 'Angels')}`);
  assert.deepEqual(matches(dom, 'factory'), ['1']);
  assert.deepEqual(matches(dom, '1989'), []);
});

test('rows added after load are filtered by the term already typed', async (t) => {
  const doc = ambient(t, page(card('1', 'Bo Jackson', 'Royals') + card('2', 'Mike Trout', 'Angels')));
  initChecklistEnhancer();
  type(doc, 'royals');
  await wait(250);
  assert.equal(doc.getElementById('tk-filter-count').textContent, '1 of 2');
  doc.querySelector('#cards tbody').insertAdjacentHTML(
    'beforeend', card('3', 'George Brett', 'Royals') + card('4', 'Jim Abbott', 'Angels')
  );
  await wait(350);
  assert.equal(doc.getElementById('tk-filter-count').textContent, '2 of 4');
  assert.equal(doc.getElementById('cards').rows[3].classList.contains('tk-hidden'), true);
});

// --- help --------------------------------------------------------------------

function helpPage(t) {
  const doc = ambient(t, page(card('1', 'A', 'B') + card('2', 'C', 'D')));
  initChecklistEnhancer();
  const button = doc.getElementById('tk-filter-help');
  const fire = (el, name) => el.dispatchEvent(new doc.defaultView.Event(name, { bubbles: true }));
  return { doc, button, tip: doc.getElementById('tk-filter-help-tip'), fire };
}

test('help: hovering ? lists every matching condition', (t) => {
  const { button, tip, fire } = helpPage(t);
  assert.equal(tip.hidden, true);
  assert.equal(button.getAttribute('aria-label'), 'Filter Matching Help');
  fire(button, 'pointerenter');
  assert.equal(tip.hidden, false);
  assert.equal(button.getAttribute('aria-expanded'), 'true');
  for (const part of ['card number', 'name', 'team', '#', '"', 'any']) {
    assert.ok(tip.textContent.toLowerCase().includes(part), `help does not mention ${part}`);
  }
});

test('help: stays open while the pointer is on the tip, closes after it leaves', async (t) => {
  const { button, tip, fire } = helpPage(t);
  fire(button, 'pointerenter');
  fire(button, 'pointerleave');
  fire(tip, 'pointerenter');
  await wait(350);
  assert.equal(tip.hidden, false);
  fire(tip, 'pointerleave');
  await wait(350);
  assert.equal(tip.hidden, true);
  assert.equal(button.getAttribute('aria-expanded'), 'false');
});

test('help: click pins it open and Escape closes it', async (t) => {
  const { doc, button, tip, fire } = helpPage(t);
  fire(button, 'pointerenter');
  fire(button, 'click');
  fire(button, 'pointerleave');
  await wait(350);
  assert.equal(tip.hidden, false);
  doc.dispatchEvent(new doc.defaultView.KeyboardEvent('keydown', { key: 'Escape' }));
  assert.equal(tip.hidden, true);
});

// --- load cost ---------------------------------------------------------------

test('load cost: the toolbar does not force layout when ResizeObserver can report height', (t) => {
  const doc = ambient(t, new JSDOM('<body><div id="bar"></div></body>'));
  const bar = doc.getElementById('bar');
  let reads = 0;
  let notify;
  bar.getBoundingClientRect = () => { reads++; return { height: 41.2 }; };
  globalThis.ResizeObserver = class {
    constructor(cb) { notify = cb; }
    observe() {}
  };
  Toolbar.observeHeight(bar);
  assert.equal(reads, 0, 'measured before the first layout');
  notify([{ borderBoxSize: [{ blockSize: 41.2 }] }]);
  assert.equal(doc.documentElement.style.getPropertyValue('--tk-toolbar-height'), '42px');
});

test('load cost: input optimization does not read layout at startup', (t) => {
  const dom = page('<tr><td><input type="text"></td></tr>');
  const doc = ambient(t, dom);
  let reads = 0;
  Object.defineProperty(dom.window.HTMLElement.prototype, 'offsetParent', {
    configurable: true, get() { reads++; return doc.body; }
  });
  initInputOptimization();
  assert.equal(reads, 0);
});

test('load cost: the CSV exporter does not read rows at startup', (t) => {
  const dom = real('for-sale-trade');
  ambient(t, dom);
  let reads = 0;
  Object.defineProperty(dom.window.HTMLElement.prototype, 'innerText', {
    configurable: true, get() { reads++; return this.textContent; }
  });
  const idle = [];
  globalThis.requestIdleCallback = (fn) => idle.push(fn);
  t.after(() => { delete globalThis.requestIdleCallback; });
  initCsvExportEngine();
  assert.equal(reads, 0);

  idle.forEach((fn) => fn());
  assert.ok(reads > 0, 'the row count is still taken, once the page is idle');
});

test('help button: styled by the stylesheet every page gets, not the Settings one', () => {
  assert.match(TOOLBAR_CSS, /\.tk-help-btn \{[^}]*background: transparent/);
});
