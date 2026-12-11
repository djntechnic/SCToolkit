import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import {
  DEFAULT_HOTLINK_ICON, HOTLINK_ICON_LIBRARY, ICONS, SPRITE_ID, buildSprite, icon, installIconSprite, resolveHotlinkIcon, symbolId
} from '../src/ui/icons.js';
import { BADGES } from '../src/ui/badges.js';

test('the sprite defines a symbol for every icon', () => {
  const sprite = buildSprite();
  Object.keys(ICONS).forEach((name) => {
    assert.ok(sprite.includes(`id="${symbolId(name)}"`), `no symbol for '${name}'`);
  });
});

test('every symbol carries a viewBox and inheritable stroke attributes', () => {
  // These live on the symbol precisely so a <use> reference can carry nothing
  // but a size. If they moved onto the children, icons would still render —
  // which is why this is asserted rather than eyeballed.
  const doc = new JSDOM(`<body>${buildSprite()}</body>`).window.document;
  const symbols = doc.querySelectorAll('symbol');

  assert.equal(symbols.length, Object.keys(ICONS).length);
  symbols.forEach((sym) => {
    assert.equal(sym.getAttribute('viewBox'), '0 0 24 24');
    assert.equal(sym.getAttribute('fill'), 'none');
    assert.equal(sym.getAttribute('stroke'), 'currentColor');
    assert.ok(Number(sym.getAttribute('stroke-width')) > 0);
    assert.ok(sym.children.length > 0, `'${sym.id}' has no geometry`);
  });
});

test('icon() references a symbol that exists and sets the declared size', () => {
  const sprite = buildSprite();
  Object.entries(ICONS).forEach(([name, def]) => {
    const markup = icon(name);
    assert.ok(markup.includes(`href="#${symbolId(name)}"`));
    assert.ok(sprite.includes(`id="${symbolId(name)}"`));
    assert.ok(markup.includes(`width="${def.size}"`));
    assert.ok(markup.includes(`height="${def.size}"`));
  });
});

test('icon() degrades to empty markup for an unknown name', () => {
  // A typo should lose the icon, not emit broken markup into innerHTML.
  assert.equal(icon('nope'), '');
  assert.equal(icon(''), '');
  assert.equal(icon(undefined), '');
});

test('every badge names an icon that exists', () => {
  Object.entries(BADGES).forEach(([key, def]) => {
    assert.ok(ICONS[def.icon], `badge '${key}' names missing icon '${def.icon}'`);
  });
});

test('installIconSprite is idempotent', () => {
  const dom = new JSDOM('<!doctype html><body></body>');
  globalThis.document = dom.window.document;

  installIconSprite();
  installIconSprite();

  assert.equal(dom.window.document.querySelectorAll(`#${SPRITE_ID}`).length, 1);
});

test('the sprite is hidden and not exposed to assistive technology', () => {
  const dom = new JSDOM('<!doctype html><body></body>');
  globalThis.document = dom.window.document;
  installIconSprite();

  const sprite = dom.window.document.getElementById(SPRITE_ID);
  assert.equal(sprite.getAttribute('aria-hidden'), 'true');
  assert.match(sprite.getAttribute('style'), /width:0/);
});

test('every symbol reads its stroke width from --tk-icon-stroke, falling back to its own', () => {
  // The toolbar sets the variable to draw thinner strokes; with no variable
  // set, the fallback is exactly the attribute, so other icons do not change.
  const doc = new JSDOM(`<body>${buildSprite()}</body>`).window.document;
  doc.querySelectorAll('symbol').forEach((sym) => {
    const width = sym.getAttribute('stroke-width');
    assert.equal(sym.getAttribute('style'), `stroke-width: var(--tk-icon-stroke, ${width})`, sym.id);
  });
});

test('icon() adds a per-name class and stays aria-hidden', () => {
  const markup = icon('loader');
  assert.match(markup, /class="tk-icon tk-icon-loader"/);
  assert.match(markup, /aria-hidden="true"/);
});

test('the toolbar refresh icons exist alongside the ones they replace', () => {
  ['toTop', 'toBottom', 'calYear', 'listCheck', 'listPlus', 'fileCsv', 'sitemap', 'bookmarks', 'loader',
    'chevronUp', 'chevronDown', 'calendar', 'list', 'layers', 'download', 'downloadHierarchy'].forEach((name) => {
    assert.ok(ICONS[name], `missing icon '${name}'`);
  });
});

test('the hotlink icon library has 10 to 20 distinct icons that exist, with Title Case labels', () => {
  assert.ok(HOTLINK_ICON_LIBRARY.length >= 10 && HOTLINK_ICON_LIBRARY.length <= 20, `${HOTLINK_ICON_LIBRARY.length} icons`);
  const names = HOTLINK_ICON_LIBRARY.map((i) => i.name);
  assert.equal(new Set(names).size, names.length, 'no duplicates');
  HOTLINK_ICON_LIBRARY.forEach(({ name, label }) => {
    assert.ok(ICONS[name], `library names missing icon '${name}'`);
    label.split(' ').forEach((word) => assert.match(word, /^[A-Z]/, `'${label}' is not Title Case`));
  });
  assert.ok(names.includes(DEFAULT_HOTLINK_ICON));
  ['transactions', 'compare', 'mail'].forEach((n) => assert.ok(names.includes(n), `library lacks '${n}'`));
});

test('resolveHotlinkIcon: stored icon, then built-in default, then URL suggestion, then the default', () => {
  assert.equal(resolveHotlinkIcon({ icon: 'star', url: '/Messages.cfm' }), 'star');
  assert.equal(resolveHotlinkIcon({ icon: 'nope', url: '/Messages.cfm' }), 'mail', 'an unknown stored name is ignored');
  assert.equal(resolveHotlinkIcon({ icon: 'constructor' }), DEFAULT_HOTLINK_ICON, 'prototype keys are not icons');
  assert.equal(resolveHotlinkIcon({ url: '#top' }, 'toTop'), 'toTop');
  assert.equal(resolveHotlinkIcon({ url: 'https://www.tcdb.com/YourTransactions.cfm' }), 'transactions');
  assert.equal(resolveHotlinkIcon({ url: 'https://www.tcdb.com/TradeMatching.cfm' }), 'compare');
  assert.equal(resolveHotlinkIcon({ url: 'https://www.tcdb.com/Messages.cfm' }), 'mail');
  assert.equal(resolveHotlinkIcon({ url: '/' }), DEFAULT_HOTLINK_ICON);
  assert.equal(resolveHotlinkIcon(undefined), DEFAULT_HOTLINK_ICON);
});
