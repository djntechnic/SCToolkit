/**
 * A "?" button that shows supporting text on hover, focus or click.
 *
 * Uses the native popover for the top layer and light dismiss, and falls back
 * to the `hidden` attribute where popovers are missing. Hover is wired here
 * rather than through `interestfor`, which only Chromium supports. Hover and
 * focus open it until the pointer or focus leaves; a click pins it open.
 */

import { icon } from './icons.js';

/** Gap between the button and the tip, in px. */
const GAP = 6;
/** Minimum distance from the viewport edge, in px. */
const EDGE = 8;
/** Time to cross from the button to the tip before it closes, in ms. */
const LEAVE_DELAY_MS = 200;

/**
 * Markup for the button and its tip. The tip directly follows the button so it
 * is next in reading order.
 *
 * @param {{id: string, label: string, body: string}} options `body` is trusted static markup
 * @returns {string}
 */
export function helpTipMarkup({ id, label, body }) {
  return `<button type="button" id="${id}" class="tk-help-btn" aria-label="${label}" aria-expanded="false" popovertarget="${id}-tip" popovertargetaction="show">${icon('help')}</button>
    <div id="${id}-tip" class="tk-help-tip" role="tooltip" popover="auto">${body}</div>`;
}

/**
 * Wire up markup from `helpTipMarkup`.
 *
 * @param {HTMLElement} root element containing the button and tip
 * @param {string} id
 */
export function initHelpTip(root, id) {
  const button = root.querySelector(`#${id}`);
  const tip = root.querySelector(`#${id}-tip`);
  if (!button || !tip) return;

  const doc = root.ownerDocument;
  const win = doc.defaultView || window;
  const native = typeof tip.showPopover === 'function';
  if (!native) tip.hidden = true;

  let open = false;
  let pinned = false;
  let timer = null;

  const place = () => {
    const anchor = button.getBoundingClientRect();
    const box = tip.getBoundingClientRect();
    const viewportW = doc.documentElement.clientWidth || win.innerWidth;
    const left = Math.max(EDGE, Math.min(anchor.left, viewportW - box.width - EDGE));
    const below = anchor.bottom + GAP;
    const above = anchor.top - GAP - box.height;
    const top = below + box.height > win.innerHeight - EDGE && above >= EDGE ? above : below;
    Object.assign(tip.style, { inset: 'auto', margin: '0', left: `${left}px`, top: `${top}px` });
  };

  const onScroll = (e) => {
    if (e.target !== tip) hide();
  };
  const onKeydown = (e) => {
    if (e.key === 'Escape') hide();
  };

  const setOpen = (next) => {
    if (open === next) return;
    open = next;
    if (!next) pinned = false;
    button.setAttribute('aria-expanded', String(next));
    const method = next ? 'addEventListener' : 'removeEventListener';
    win[method]('scroll', onScroll, { capture: true, passive: true });
    doc[method]('keydown', onKeydown);
    if (next) place();
  };

  function show() {
    clearTimeout(timer);
    if (open) return;
    if (native) tip.showPopover();
    else tip.hidden = false;
    setOpen(true);
  }

  function hide() {
    clearTimeout(timer);
    if (!open) return;
    if (native) tip.hidePopover();
    else tip.hidden = true;
    setOpen(false);
  }

  const hideSoon = () => {
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (!pinned) hide();
    }, LEAVE_DELAY_MS);
  };

  // A tap is a click; its synthetic leave must not close what it just opened.
  const byMouse = (fn) => (e) => {
    if (e.pointerType !== 'touch') fn();
  };

  [button, tip].forEach((el) => {
    el.addEventListener('pointerenter', byMouse(show));
    el.addEventListener('pointerleave', byMouse(hideSoon));
  });
  button.addEventListener('focus', show);
  button.addEventListener('blur', () => {
    if (!pinned) hideSoon();
  });
  button.addEventListener('click', () => {
    show();
    pinned = true;
  });
  // Light dismiss and Escape close a native popover without going through hide().
  tip.addEventListener('toggle', (e) => setOpen(e.newState === 'open'));
}
