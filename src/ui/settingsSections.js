/**
 * Settings dialog registry: which sections exist, in what order, and the
 * pacing presets shown in Network & exports.
 *
 * Data only. `settings.js` imports this file and resolves each `builder` name
 * on `SettingsUI`; nothing here imports UI code, so the import stays one-way
 * (see the cycle rule in docs/architecture.md).
 */

/**
 * @typedef {object} SettingsSection
 * @property {string} id         stable id; the wrapper is section#tk-settings-section-<id>
 * @property {"toolkit"|"developer"} group sidebar group
 * @property {string} label      sidebar and heading text
 * @property {string} summary    one line under the heading
 * @property {string[]} keywords extra search terms that are not field labels
 * @property {string} builder    method name on SettingsUI that returns the content
 * @property {"global"|"modules"|"routes"|null} reset what Reset section restores, or null for none
 * @property {string[]} [keys]   Config.global keys owned by the section besides its GLOBAL_SECTIONS range fields
 */

/** Sidebar groups, in order. Developer starts collapsed. */
export const SETTINGS_GROUPS = Object.freeze([
  { id: "toolkit", label: "Toolkit" },
  { id: "developer", label: "Developer" },
]);

/** @type {ReadonlyArray<SettingsSection>} */
export const SETTINGS_SECTIONS = Object.freeze([
  {
    id: "general",
    group: "toolkit",
    label: "General",
    summary: "Theme, counter position and notifications.",
    keywords: ["appearance", "dark", "light", "notification", "toast", "palette", "ctrl k", "keyboard"],
    builder: "_buildGeneralSection",
    reset: "global",
    keys: ["theme", "quantityCounterPosition"],
  },
  {
    id: "toolbar",
    group: "toolkit",
    label: "Toolbar & badges",
    summary: "Button display, badge order and hotlinks.",
    keywords: ["badge", "hotlink", "icon", "text", "order", "pinned", "set link"],
    builder: "_buildToolbarSection",
    reset: "global",
    keys: [
      "toolbarButtonDisplay",
      "pinButtonDisplay",
      "setButtonDisplay",
      "toolbarBadges",
      "setLinkBadges",
      "hotlinks",
    ],
  },
  {
    id: "quicklinks",
    group: "toolkit",
    label: "Quick links",
    summary: "Player copy templates, output and search buttons.",
    keywords: ["copy", "template", "tsv", "google sheets", "baseball reference", "card ladder", "popover", "formatter"],
    builder: "_buildQuickLinksSection",
    reset: "global",
    keys: [
      "cardFormatterTemplate",
      "cardFormatterTSVTemplate",
      "cardFormatterIgnoredTags",
      "cardFormatterTagSeparator",
      "cardFormatterTagReplacer",
      "cardFormatterOutputMode",
      "cardFormatterLinkTarget",
      "cardFormatterShowCopy",
      "cardFormatterShowTSV",
      "cardFormatterShowGoogleSheet",
      "cardFormatterGoogleSheetId",
      "cardFormatterGoogleSheetWorksheet",
      "cardFormatterGoogleSheetWebAppUrl",
      "cardFormatterShowBRef",
      "cardFormatterShowCardLadder",
      "cardFormatterShowGoogle",
    ],
  },
  {
    id: "feedback",
    group: "toolkit",
    label: "Feedback",
    summary: "Random positive feedback messages drafted on MemberFeedback.",
    keywords: ["feedback", "positive", "comment", "message", "pool", "transaction", "random"],
    builder: "_buildFeedbackSection",
    reset: "global",
    keys: ["positiveFeedbackMessages"],
  },
  {
    id: "modules",
    group: "toolkit",
    label: "Modules",
    summary: "Turn features on or off and see which run on this page.",
    keywords: ["module", "feature", "enable", "disable", "active"],
    builder: "_buildModulesPane",
    reset: "modules",
  },
  {
    id: "network",
    group: "toolkit",
    label: "Network & exports",
    summary: "Request pacing, retries and the export cache.",
    keywords: ["pacing", "preset", "polite", "balanced", "fast", "delay", "retry", "cache", "export", "throttle"],
    builder: "_buildNetworkSection",
    reset: "global",
  },
  {
    id: "backup",
    group: "toolkit",
    label: "Backup & restore",
    summary: "Save every setting to an XML file or load one.",
    keywords: ["xml", "export", "import", "backup", "restore"],
    builder: "_buildBackupSection",
    reset: null,
  },
  {
    id: "routes",
    group: "developer",
    label: "Routes",
    summary: "URL patterns that decide where each module runs.",
    keywords: ["route", "pattern", "regex", "include", "exclude", "url"],
    builder: "_buildRoutesSection",
    reset: "routes",
  },
  {
    id: "regex",
    group: "developer",
    label: "RegEx tester",
    summary: "Try a pattern against sample text.",
    keywords: ["regex", "pattern", "test", "match"],
    builder: "_buildRegexPane",
    reset: null,
  },
  {
    id: "routetest",
    group: "developer",
    label: "Route tester",
    summary: "See which modules a URL would run.",
    keywords: ["route", "url", "match", "test"],
    builder: "_buildRouteTesterPane",
    reset: null,
  },
  {
    id: "logging",
    group: "developer",
    label: "Logging",
    summary: "Console log level and timestamps.",
    keywords: ["log", "console", "debug", "timezone", "timestamp"],
    builder: "_buildLoggingSection",
    reset: "global",
    keys: ["logLevel", "timezone", "timestampFormat"],
  },
  {
    id: "perf",
    group: "developer",
    label: "Performance",
    summary: "Debounce, chunk sizes and timing.",
    keywords: ["performance", "debounce", "chunk", "delay", "timing"],
    builder: "_buildPerfSection",
    reset: "global",
  },
  {
    id: "diagnostics",
    group: "developer",
    label: "Diagnostics",
    summary: "What the toolkit sees on this page.",
    keywords: ["diagnostics", "self-test", "contract", "report", "debug"],
    builder: "_buildDiagnosticsPane",
    reset: null,
  },
]);

/** The four keys a pacing preset sets, in the order the notice checks them. */
export const PACING_KEYS = Object.freeze([
  "exportBaseDelayMs",
  "exportJitterMaxMs",
  "exportHierarchyMinDelayMs",
  "exportHierarchyMaxDelayMs",
]);

/**
 * Named request-spacing presets. Balanced equals the EXPORT_CONFIG defaults.
 * A preset is derived from these four keys, never stored.
 */
export const PACING_PRESETS = Object.freeze({
  polite: Object.freeze({ exportBaseDelayMs: 2000, exportJitterMaxMs: 1000, exportHierarchyMinDelayMs: 15000, exportHierarchyMaxDelayMs: 25000 }),
  balanced: Object.freeze({ exportBaseDelayMs: 1000, exportJitterMaxMs: 700, exportHierarchyMinDelayMs: 10000, exportHierarchyMaxDelayMs: 15000 }),
  fast: Object.freeze({ exportBaseDelayMs: 600, exportJitterMaxMs: 300, exportHierarchyMinDelayMs: 6000, exportHierarchyMaxDelayMs: 9000 }),
});

/** Display labels, including the derived Custom state. */
export const PACING_PRESET_LABELS = Object.freeze({
  polite: "Polite",
  balanced: "Balanced",
  fast: "Fast",
  custom: "Custom",
});

/**
 * Which preset the current values match.
 *
 * @param {Record<string, unknown>} global Config.global or any object with the four keys
 * @returns {"polite"|"balanced"|"fast"|"custom"}
 */
export function detectPacingPreset(global) {
  const match = Object.entries(PACING_PRESETS).find(([, values]) =>
    PACING_KEYS.every((key) => Number(global?.[key]) === values[key]),
  );
  return match ? /** @type {"polite"|"balanced"|"fast"} */ (match[0]) : "custom";
}

/**
 * The first pacing key whose value matches no preset, for the Custom notice.
 * Falls back to the first key that differs from Balanced (values can each
 * match some preset yet mix presets).
 *
 * @param {Record<string, unknown>} global
 * @returns {string|null} null when a preset matches
 */
export function firstCustomPacingKey(global) {
  if (detectPacingPreset(global) !== "custom") return null;
  const presets = Object.values(PACING_PRESETS);
  const unmatched = PACING_KEYS.find(
    (key) => !presets.some((p) => p[key] === Number(global?.[key])),
  );
  return (
    unmatched ??
    PACING_KEYS.find((key) => Number(global?.[key]) !== PACING_PRESETS.balanced[key]) ??
    PACING_KEYS[0]
  );
}

/** Toast duration choices in General (ms). A stored value off this list is shown as its own option. */
export const TOAST_DURATION_STEPS_MS = Object.freeze([2000, 3000, 4000, 6000, 8000, 10000]);

/** sessionStorage keys for the dialog's per-session state. */
export const SESSION_KEYS = Object.freeze({
  section: "sctk.settings.section",
  devOpen: "sctk.settings.devOpen",
});
