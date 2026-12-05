/**
 * Small DOM helpers shared across the UI layer.
 */



import { Utils } from '../core/utils.js';

// Re-exported so UI code keeps a single import surface; the implementation and
// its result log live in core/, which the DOM layer sits above.
export { assertContract } from '../core/contracts.js';

/**
 * Append a `<style>` element to the document head.
 *
 * A raw element rather than `GM_addStyle`: the grant is one fewer permission to
 * request, and the behaviour is identical.
 *
 * @param {string} css
 * @returns {HTMLStyleElement}
 */
export function injectStyle(css) {
  const style = document.createElement('style');
  style.textContent = css;
  document.head.appendChild(style);
  return style;
}

/**
 * Create a toolbar button.
 *
 * v2.42.0 took a fifth `icon` argument that no caller ever passed, so every
 * button rendered an empty icon slot. It is gone; a button that needs an icon
 * can have one added deliberately.
 *
 * @param {string} id
 * @param {string} text
 * @param {(e: Event) => void} onClick
 * @param {boolean} [disabled]
 * @returns {HTMLButtonElement}
 */
export function createBtn(id, text, onClick, disabled = false) {
  const btn = document.createElement('button');
  btn.id = id;
  btn.type = 'button';
  btn.className = 'sctk-btn';
  btn.textContent = text;
  btn.disabled = disabled;
  btn.addEventListener('click', onClick);
  return btn;
}

/**
 * Trailing-edge debounce.
 *
 * The returned function also has `flush()`, which runs a pending call at once
 * (and does nothing when none is pending), and `cancel()`, which drops it.
 *
 * @param {Function} fn
 * @param {number} waitMs
 * @returns {((...args: any[]) => void) & {flush: () => void, cancel: () => void}}
 */
export function debounce(fn, waitMs) {
  let timer = null;
  let pendingArgs = null;
  const debounced = (...args) => {
    clearTimeout(timer);
    pendingArgs = args;
    timer = setTimeout(() => {
      const callArgs = pendingArgs;
      timer = null;
      pendingArgs = null;
      fn(...callArgs);
    }, waitMs);
  };
  debounced.flush = () => {
    if (timer === null) return;
    clearTimeout(timer);
    const callArgs = pendingArgs;
    timer = null;
    pendingArgs = null;
    fn(...callArgs);
  };
  debounced.cancel = () => {
    clearTimeout(timer);
    timer = null;
    pendingArgs = null;
  };
  return debounced;
}

/**
 * Escape a string for interpolation into `innerHTML`.
 *
 * @param {*} str
 * @returns {string}
 */
export function escapeHtml(str) {
  return Utils.escape.html(str);
}

