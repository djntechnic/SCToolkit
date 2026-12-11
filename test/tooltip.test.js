import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { Tooltip, TOOLTIP_ID } from '../src/ui/tooltip.js';

/** A fresh toolbar per test; tooltip.js reads the ambient document. */
function toolbar(display) {
  const dom = new JSDOM(`<!doctype html><body>
    <div id="sctk-toolbar" data-display="${display}">
      <div id="tk-pinned"><div class="tk-dropdown"><button class="tk-dropbtn" title="View Pinned Sets for 2024"></button>
        <div class="tk-dropdown-content"><a class="sctk-badge" title="In a menu">x</a></div></div></div>
      <div id="tk-center-context">
        <a class="sctk-badge" title="View Set Checklist" aria-label="View Set Checklist"></a>
      </div>
      <button id="tk-settings-trigger" title="SCToolkit Settings"></button>
    </div>
  </body>`);
  globalThis.document = dom.window.document;
  globalThis.window = dom.window;
  const bar = dom.window.document.getElementById('sctk-toolbar');
  Tooltip.attach(bar);
  return { dom, doc: dom.window.document, bar };
}

const fire = (dom, el, type, init = {}) => el.dispatchEvent(new dom.window.Event(type, { bubbles: true, ...init }));

test('icon-only mode: focus shows the tooltip at once and moves title aside', () => {
  const { dom, doc } = toolbar('icon');
  const badge = doc.querySelector('#tk-center-context > .sctk-badge');

  fire(dom, badge, 'focusin');
  const tip = doc.getElementById(TOOLTIP_ID);
  assert.ok(tip, 'tooltip mounted');
  assert.equal(tip.hidden, false);
  assert.equal(tip.getAttribute('role'), 'tooltip');
  assert.equal(tip.textContent, 'View Set Checklist');
  assert.equal(badge.hasAttribute('title'), false, 'no native popup');
  assert.equal(badge.getAttribute('aria-describedby'), TOOLTIP_ID);
  assert.equal(badge.getAttribute('aria-label'), 'View Set Checklist', 'name kept');

  fire(dom, badge, 'focusout');
  assert.equal(tip.hidden, true);
  assert.equal(badge.hasAttribute('aria-describedby'), false);
});

test('icon-only mode: hover shows it; Escape hides it', () => {
  const { dom, doc } = toolbar('icon');
  const gear = doc.getElementById('tk-settings-trigger');

  fire(dom, gear, 'pointerover');
  const tip = doc.getElementById(TOOLTIP_ID);
  assert.equal(tip.textContent, 'SCToolkit Settings');
  assert.equal(tip.hidden, false);

  doc.dispatchEvent(new dom.window.KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
  assert.equal(tip.hidden, true);
});

test('icon-only mode: opening a dropdown hides it', () => {
  const { dom, doc } = toolbar('icon');
  const pins = doc.querySelector('#tk-pinned .tk-dropbtn');
  fire(dom, pins, 'pointerover');
  assert.equal(doc.getElementById(TOOLTIP_ID).hidden, false);
  fire(dom, pins, 'click');
  assert.equal(doc.getElementById(TOOLTIP_ID).hidden, true);
});

test('nothing inside a dropdown menu gets the tooltip', () => {
  const { dom, doc } = toolbar('icon');
  const inMenu = doc.querySelector('.tk-dropdown-content .sctk-badge');
  fire(dom, inMenu, 'pointerover');
  assert.equal(doc.getElementById(TOOLTIP_ID), null);
  assert.equal(inMenu.getAttribute('title'), 'In a menu');
});

test('both and text modes: no custom tooltip, native title stays', () => {
  ['both', 'text'].forEach((mode) => {
    const { dom, doc } = toolbar(mode);
    const badge = doc.querySelector('#tk-center-context > .sctk-badge');
    fire(dom, badge, 'focusin');
    assert.equal(doc.getElementById(TOOLTIP_ID), null, mode);
    assert.equal(badge.getAttribute('title'), 'View Set Checklist', mode);
  });
});

test('switching back from icon-only restores a moved title', () => {
  const { dom, doc, bar } = toolbar('icon');
  const gear = doc.getElementById('tk-settings-trigger');
  fire(dom, gear, 'focusin');
  assert.equal(gear.hasAttribute('title'), false);

  bar.dataset.display = 'both';
  fire(dom, gear, 'focusin');
  assert.equal(gear.getAttribute('title'), 'SCToolkit Settings');
});

test('attach is idempotent', () => {
  const { dom, doc, bar } = toolbar('icon');
  Tooltip.attach(bar);
  fire(dom, doc.getElementById('tk-settings-trigger'), 'focusin');
  assert.equal(doc.querySelectorAll(`#${TOOLTIP_ID}`).length, 1);
});
