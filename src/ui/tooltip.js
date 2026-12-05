/**
 * One shared tooltip for icon-only toolbar controls.
 *
 * In icon-only mode a control's name is otherwise visible only through the
 * browser's delayed `title` popup, which never appears on keyboard focus. This
 * shows the name at once, on hover and on focus. In "both" and "text" modes it
 * does nothing and the native `title` stays.
 *
 * Behavior only: the CSS lives in `TOOLBAR_CSS` (styles.js). The text is set
 * with `textContent`, never `innerHTML`.
 */

export const TOOLTIP_ID = 'tk-tooltip';

/** Direct toolbar controls. Nothing inside a dropdown menu. */
const TARGET_SELECTOR = [
  '#tk-center-context > .sctk-badge',
  '#tk-center-context > .tk-hotlink-btn',
  '#tk-pinned .tk-dropbtn',
  '#tk-settings-trigger',
].join(', ');

/** Gap between the control and the tooltip, in px. */
const GAP = 6;
/** Minimum distance from the viewport edge, in px. */
const EDGE = 4;

const attachedRoots = new WeakSet();
/** @type {HTMLElement|null} */
let current = null;

/** @returns {HTMLElement} */
function tooltipElement() {
  let el = document.getElementById(TOOLTIP_ID);
  if (!el) {
    el = document.createElement('div');
    el.id = TOOLTIP_ID;
    el.setAttribute('role', 'tooltip');
    el.hidden = true;
    document.body.appendChild(el);
  }
  return el;
}

/**
 * @param {HTMLElement} root
 * @param {EventTarget|null} node
 * @returns {HTMLElement|null}
 */
function findTarget(root, node) {
  if (!node || typeof node.closest !== 'function') return null;
  const target = node.closest(TARGET_SELECTOR);
  if (!target || !root.contains(target) || target.closest('.tk-dropdown-content')) return null;
  return target;
}

/** @param {HTMLElement} root */
const isIconMode = (root) => root.dataset.display === 'icon';

/**
 * Put back a `title` that an earlier icon-mode show moved aside, so a control
 * that survives a switch to "both" or "text" keeps its native tooltip.
 *
 * @param {HTMLElement} target
 */
function restoreTitle(target) {
  if (target.dataset.tkTip && !target.getAttribute('title')) {
    target.setAttribute('title', target.dataset.tkTip);
  }
}

/** @param {HTMLElement} target @param {HTMLElement} el */
function place(target, el) {
  const anchor = target.getBoundingClientRect();
  const tip = el.getBoundingClientRect();
  const viewportW = document.documentElement.clientWidth || window.innerWidth || 0;
  const viewportH = window.innerHeight || 0;

  let left = anchor.left + anchor.width / 2 - tip.width / 2;
  left = Math.max(EDGE, Math.min(left, viewportW - tip.width - EDGE));

  let top = anchor.bottom + GAP;
  if (viewportH && top + tip.height > viewportH - EDGE) top = anchor.top - GAP - tip.height;

  el.style.left = `${Math.round(left)}px`;
  el.style.top = `${Math.round(Math.max(EDGE, top))}px`;
}

/** @param {HTMLElement} root @param {HTMLElement} target */
function show(root, target) {
  if (!isIconMode(root)) {
    restoreTitle(target);
    return;
  }

  const title = target.getAttribute('title');
  if (title) {
    target.dataset.tkTip = title;
    target.removeAttribute('title');
  }
  const text = target.dataset.tkTip;
  if (!text) return;

  if (current && current !== target) current.removeAttribute('aria-describedby');
  const el = tooltipElement();
  el.textContent = text;
  el.hidden = false;
  current = target;
  target.setAttribute('aria-describedby', TOOLTIP_ID);
  place(target, el);
}

function hide() {
  const el = document.getElementById(TOOLTIP_ID);
  if (el) el.hidden = true;
  if (current) current.removeAttribute('aria-describedby');
  current = null;
}

export const Tooltip = {
  /**
   * Wire delegated listeners on `root`. Safe to call more than once.
   *
   * @param {HTMLElement} root the toolbar
   */
  attach(root) {
    if (!root || attachedRoots.has(root)) return;
    attachedRoots.add(root);

    const onEnter = (e) => {
      const target = findTarget(root, e.target);
      if (target) show(root, target);
    };
    const onLeave = (e) => {
      if (!current) return;
      const next = e.relatedTarget;
      if (next && typeof next.closest === 'function' && current.contains(next)) return;
      hide();
    };

    root.addEventListener('pointerover', onEnter);
    root.addEventListener('focusin', onEnter);
    root.addEventListener('pointerout', onLeave);
    root.addEventListener('focusout', onLeave);
    // Opening a dropdown (pins, status) replaces the label with the menu.
    root.addEventListener('click', hide);

    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') hide();
    });
    window.addEventListener('scroll', hide, { passive: true, capture: true });
  },

  hide,
};
