/** `requestIdleCallback` where available, a timeout everywhere else. */
export function onIdle(fn) {
  if (typeof requestIdleCallback === 'function') requestIdleCallback(fn, { timeout: 500 });
  else setTimeout(fn, 16);
}
