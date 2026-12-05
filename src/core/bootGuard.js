/**
 * One running copy per page.
 *
 * A second install of the userscript (an old release left enabled beside a new
 * one, or the same script installed twice) would otherwise mount a second
 * toolbar and bind every shortcut twice. Userscripts run in separate sandboxes
 * but share the page's DOM, so the claim is recorded there.
 */

/** Attribute on `<html>` holding the version of the copy that claimed the page. */
export const BOOT_MARKER_ATTR = 'data-sctk-booted';

/**
 * Claim the page for this copy of the script.
 *
 * @param {Document} doc
 * @param {string} version this copy's version, recorded on the claim
 * @param {string[]} [foreignIds] element ids that show an earlier release, which
 *   sets no claim, is already running (its toolbar id)
 * @returns {{claimed: true} | {claimed: false, runningVersion: string|null}}
 *   `runningVersion` is null when only a foreign element showed the other copy
 */
export function claimPage(doc, version, foreignIds = []) {
  const root = doc.documentElement;
  if (root.hasAttribute(BOOT_MARKER_ATTR)) {
    return { claimed: false, runningVersion: root.getAttribute(BOOT_MARKER_ATTR) || null };
  }
  if (foreignIds.some((id) => doc.getElementById(id))) {
    return { claimed: false, runningVersion: null };
  }
  root.setAttribute(BOOT_MARKER_ATTR, version);
  return { claimed: true };
}
