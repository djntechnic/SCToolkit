/**
 * Stroke-based SVG icon set, `currentColor`.
 *
 * Icons are injected once as a `<symbol>` sprite and referenced by `<use>`.
 * v2.42.0 returned a complete SVG string per call, so a set-listing page with
 * 200 links parsed ~1,400 full icon markups through `innerHTML` — the gear
 * alone is close to a kilobyte of path data. A `<use>` reference is a dozen
 * bytes and the geometry is parsed once for the whole page.
 *
 * Every string here is a static literal with no page-derived content, which is
 * what makes assigning them via `innerHTML` safe. Do not extend this object
 * with anything built from user or page input.
 */

/**
 * @type {Record<string, {size: number, strokeWidth: number, body: string}>}
 */
export const ICONS = {
  help: {
    size: 12,
    strokeWidth: 2,
    body: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>',
  },
  list: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>',
  },
  bolt: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>',
  },
  gem: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M2 9h20"/><path d="m10 3-2 6 4 13 4-13-2-6"/>',
  },
  tag: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>',
  },
  layers: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>',
  },
  star: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>',
  },
  download: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>',
  },
  calendar: {
    size: 12,
    strokeWidth: 2,
    body: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>',
  },
  pin: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>',
  },
  x: {
    size: 11,
    strokeWidth: 2,
    body: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>',
  },
  chevronUp: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="m18 15-6-6-6 6"/>',
  },
  chevronDown: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="m6 9 6 6 6-6"/>',
  },
  plus: {
    size: 11,
    strokeWidth: 2,
    body: '<path d="M5 12h14"/><path d="M12 5v14"/>',
  },
  gear: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>',
  },
  copy: {
    size: 12,
    strokeWidth: 2,
    body: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>',
  },
  tsv: {
    size: 12,
    strokeWidth: 2,
    body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>',
  },
  sheets: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>',
  },
  bref: {
    size: 12,
    strokeWidth: 2,
    body: '<circle cx="12" cy="12" r="9"/><path d="M8.5 3.5a10.5 10.5 0 0 0 0 17"/><path d="M15.5 3.5a10.5 10.5 0 0 1 0 17"/><path d="M7 7h3M6 10.5h3.5M6 13.5h3.5M7 17h3"/><path d="M14 7h3M14.5 10.5H18M14.5 13.5H18M14 17h3"/>',
  },
  cardladder: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M7 2v20M17 2v20M7 6h10M7 11h10M7 16h10"/>',
  },
  google: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M12 12h8.5A8.5 8.5 0 1 1 17.8 6.2"/><path d="m21 21-4.3-4.3"/>',
  },
  check: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M20 6 9 17l-5-5"/>',
  },
  downloadHierarchy: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M12 12V3"/><path d="m8 8 4 4 4-4"/><path d="M4 16h16"/><path d="M4 16v4"/><path d="M12 16v4"/><path d="M20 16v4"/>',
  },
  search: {
    size: 12,
    strokeWidth: 2,
    body: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>',
  },
  // Toolbar refresh (schema v4). Older names stay: other modules and stored
  // configs may still reference them.
  toTop: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M5 4h14"/><path d="m7 14 5-5 5 5"/><path d="M12 9v11"/>',
  },
  toBottom: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M5 20h14"/><path d="m7 10 5 5 5-5"/><path d="M12 15V4"/>',
  },
  calYear: {
    size: 12,
    strokeWidth: 2,
    body: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>',
  },
  listCheck: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M11 6h10"/><path d="M11 12h10"/><path d="M11 18h10"/><path d="m3 6 1.5 1.5L7 5"/><path d="m3 12 1.5 1.5L7 11"/><path d="m3 18 1.5 1.5L7 17"/>',
  },
  listPlus: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/>',
  },
  fileCsv: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 12v6"/><path d="m9 15 3 3 3-3"/>',
  },
  sitemap: {
    size: 12,
    strokeWidth: 2,
    body: '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="9" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v10"/><path d="M5 17v-3h14v3"/>',
  },
  bookmarks: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M15 4H6a2 2 0 0 0-2 2v15l5.5-3.5L15 21V6"/><path d="M9 2h9a2 2 0 0 1 2 2v14"/>',
  },
  flag: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>',
  },
  loader: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>',
  },
  // Hotlink icon library additions. Custom hotlinks pick from
  // HOTLINK_ICON_LIBRARY below.
  link: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>',
  },
  home: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>',
  },
  user: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>',
  },
  mail: {
    size: 12,
    strokeWidth: 2,
    body: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>',
  },
  transactions: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>',
  },
  compare: {
    size: 12,
    strokeWidth: 2,
    body: '<circle cx="5" cy="6" r="3"/><path d="M12 6h5a2 2 0 0 1 2 2v7"/><path d="m15 9-3-3 3-3"/><circle cx="19" cy="18" r="3"/><path d="M12 18H7a2 2 0 0 1-2-2V9"/><path d="m9 15 3 3-3 3"/>',
  },
  package: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="m7.5 4.27 9 5.15"/>',
  },
  dollar: {
    size: 12,
    strokeWidth: 2,
    body: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>',
  },
  chart: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>',
  },
  heart: {
    size: 12,
    strokeWidth: 2,
    body: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>',
  },
};

/**
 * Icons a custom hotlink can use, in picker order. `name` is a key of
 * `ICONS` and is what `hotlink.icon` stores; `label` is the Title Case name
 * shown as the picker button's tooltip and accessible name.
 *
 * @type {ReadonlyArray<{name: string, label: string}>}
 */
export const HOTLINK_ICON_LIBRARY = Object.freeze([
  { name: "bookmarks", label: "Bookmark" },
  { name: "link", label: "Link" },
  { name: "home", label: "Home" },
  { name: "user", label: "Profile" },
  { name: "mail", label: "Messages" },
  { name: "transactions", label: "Transactions" },
  { name: "compare", label: "Matching" },
  { name: "package", label: "Package" },
  { name: "dollar", label: "Prices" },
  { name: "chart", label: "Report" },
  { name: "listCheck", label: "Checklist" },
  { name: "star", label: "Star" },
  { name: "heart", label: "Heart" },
  { name: "tag", label: "Tag" },
  { name: "layers", label: "Layers" },
  { name: "flag", label: "Flag" },
  { name: "calYear", label: "Calendar" },
  { name: "search", label: "Search" },
  { name: "toTop", label: "To Top" },
  { name: "toBottom", label: "To Bottom" },
].map(Object.freeze));

/** Icon for a custom hotlink whose URL suggests nothing more specific. */
export const DEFAULT_HOTLINK_ICON = "bookmarks";

/**
 * URL patterns that pick a starting icon for a custom hotlink saved without
 * one. First match wins; tested against the URL only.
 */
const HOTLINK_URL_ICONS = Object.freeze([
  [/TradeMatching/i, "compare"],
  [/Transaction/i, "transactions"],
  [/Message|Mail/i, "mail"],
  [/Profile|Member/i, "user"],
  [/Price|ForSale|Sale/i, "dollar"],
  [/WantList/i, "star"],
  [/Search/i, "search"],
]);

/**
 * The icon a hotlink shows: its stored `icon` when that names a real icon,
 * else `builtinDefault`, else one suggested by its URL, else
 * `DEFAULT_HOTLINK_ICON`. Nothing is written back to the config.
 *
 * @param {{icon?: string, url?: string}|null|undefined} hotlink
 * @param {string|null} [builtinDefault] default for a built-in hotlink id
 * @returns {string} a key of `ICONS`
 */
export function resolveHotlinkIcon(hotlink, builtinDefault = null) {
  const stored = hotlink?.icon;
  if (typeof stored === "string" && Object.hasOwn(ICONS, stored)) return stored;
  if (builtinDefault && Object.hasOwn(ICONS, builtinDefault)) return builtinDefault;
  const url = typeof hotlink?.url === "string" ? hotlink.url : "";
  const match = HOTLINK_URL_ICONS.find(([pattern]) => pattern.test(url));
  return match ? match[1] : DEFAULT_HOTLINK_ICON;
}

/** DOM id of the injected sprite, so a second injection can be skipped. */
export const SPRITE_ID = "sctk-icon-sprite";

/** @param {string} name @returns {string} the symbol's element id */
export const symbolId = (name) => `tk-i-${name}`;

/**
 * The sprite markup: one hidden `<svg>` holding every icon as a `<symbol>`.
 *
 * Presentation attributes sit on the `<symbol>` because stroke, fill, and the
 * stroke-* properties all inherit — a `<use>` reference therefore needs to
 * carry nothing but the size.
 *
 * The inline `stroke-width` style outranks the attribute and reads
 * `--tk-icon-stroke`, which inherits into the `<use>` shadow tree. A CSS scope
 * that sets the variable (the toolbar) changes the stroke; everywhere else the
 * fallback is the icon's own width. The attribute stays for renderers that
 * ignore the style.
 *
 * @returns {string}
 */
export function buildSprite() {
  const symbols = Object.entries(ICONS)
    .map(
      ([name, { strokeWidth, body }]) =>
        `<symbol id="${symbolId(name)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
        `stroke-width="${strokeWidth}" style="stroke-width: var(--tk-icon-stroke, ${strokeWidth})" ` +
        `stroke-linecap="round" stroke-linejoin="round">${body}</symbol>`,
    )
    .join("");

  return `<svg id="${SPRITE_ID}" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">${symbols}</svg>`;
}

/**
 * Add the sprite to the page. Safe to call more than once.
 *
 * Must run before any icon is rendered; the bootstrap does it first thing.
 */
export function installIconSprite() {
  const existing = document.getElementById(SPRITE_ID);
  if (existing) existing.remove();
  const holder = document.createElement("div");
  holder.innerHTML = buildSprite();
  document.body.prepend(holder.firstChild);
}

/**
 * Markup for one icon, as a `<use>` reference into the sprite.
 *
 * @param {keyof ICONS} name
 * @returns {string} empty string for an unknown name, so a typo degrades to a
 *   missing icon rather than broken markup
 */
export function icon(name) {
  const def = ICONS[name];
  if (!def) return "";
  return `<svg class="tk-icon tk-icon-${name}" width="${def.size}" height="${def.size}" aria-hidden="true"><use href="#${symbolId(name)}"/></svg>`;
}
