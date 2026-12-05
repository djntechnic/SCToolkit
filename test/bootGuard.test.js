import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { BOOT_MARKER_ATTR, claimPage } from '../src/core/bootGuard.js';

const page = (body = '') => new JSDOM(`<!DOCTYPE html><html><head></head><body>${body}</body></html>`).window.document;

test('claimPage: the first copy claims the page and records its version', () => {
  const doc = page();
  assert.deepEqual(claimPage(doc, '0.3.0-beta', ['sctk-toolbar']), { claimed: true });
  assert.equal(doc.documentElement.getAttribute(BOOT_MARKER_ATTR), '0.3.0-beta');
});

test('claimPage: a second copy is refused and told which version is running', () => {
  const doc = page();
  claimPage(doc, '0.3.0-beta', ['sctk-toolbar']);
  assert.deepEqual(claimPage(doc, '0.4.0', ['sctk-toolbar']), { claimed: false, runningVersion: '0.3.0-beta' });
  assert.equal(doc.documentElement.getAttribute(BOOT_MARKER_ATTR), '0.3.0-beta', 'the first claim stands');
});

test('claimPage: an earlier release that sets no claim is detected by its toolbar', () => {
  const doc = page('<div id="sctk-toolbar"></div>');
  assert.deepEqual(claimPage(doc, '0.3.0-beta', ['sctk-toolbar']), { claimed: false, runningVersion: null });
  assert.equal(doc.documentElement.hasAttribute(BOOT_MARKER_ATTR), false, 'no claim is recorded');
});
