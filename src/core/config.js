/**
 * Configuration schema, persistence, migration, and route-pattern matching.
 *
 * `Config` is a live singleton: the settings UI mutates it in place and the
 * running page sees the change immediately, while `SettingsStore.save()`
 * persists it. It is seeded with defaults at import time and re-seeded from
 * storage by `initConfig()`, so importing this module has no side effects
 * beyond object construction — which is what lets the tests load it.
 */

import { Log, RuntimeSettings } from "./log.js";
import { getValue, setValue } from "./storage.js";

/**
 * Runtime export thresholds. Kept as a separate flat object because the fetch
 * loop reads it on every iteration; `syncExportConfig()` is the only writer.
 */
export const EXPORT_CONFIG = {
  baseDelayMs: 1000,
  jitterMaxMs: 700,
  maxRetries: 3,
  backoffBaseMs: 1000,
  backoffCapMs: 15000,
  maxPages: 200,
  requestTimeoutMs: 30000,
  hierarchyMinDelayMs: 10000,
  hierarchyMaxDelayMs: 15000,
};

export const DEFAULT_CONFIG = {
  schemaVersion: 6,
  modules: {
    inputOptimization: { enabled: true, urlMatch: [], actions: {} },
    checklistEnhancer: {
      enabled: true,
      // These patterns are the only gate on where the filter appears. The
      // module does not re-check the route; editing this list in Settings is
      // what moves the feature.
      urlMatch: [
        { pattern: "/checklist\\.cfm", exclude: false },
        { pattern: "/viewcollectionmode\\.cfm", exclude: false },
        { pattern: "/viewcollectionforsaletrade\\.cfm", exclude: false },
        { pattern: "/viewcollectionwantlist\\.cfm", exclude: false },
        { pattern: "/collectionaddmultiples", exclude: false },
        { pattern: "/inserts\\.cfm", exclude: false },
        { pattern: "/viewall\\.cfm", exclude: false },
        { pattern: "/viewallc\\.cfm", exclude: false },
        { pattern: "/viewcollection\\.cfm", exclude: false },
        { pattern: "/collectionbrowse", exclude: false },
        { pattern: "/viewcollectionpwantlist\\.cfm", exclude: false },
      ],
      actions: {
        realtimeFilter: true,
      },
    },
    setListEnhancer: {
      enabled: true,
      urlMatch: [
        { pattern: "/viewall\\.cfm", exclude: false },
        { pattern: "/inserts\\.cfm", exclude: false },
      ],
      actions: {},
    },
    setDropdownSearchEnhancer: {
      enabled: true,
      urlMatch: [
        { pattern: "collectionsummary", exclude: false },
        { pattern: "viewcollection", exclude: false },
        { pattern: "collectionaddcardnumber", exclude: false },
        { pattern: "collectionaddmultiples", exclude: false },
        { pattern: "collectionaddmultiplestext", exclude: false },
        { pattern: "collectiondelmultiples", exclude: false },
      ],
      actions: {
        substringSearch: true,
      },
    },
    addMultiplesEnhancer: {
      enabled: true,
      urlMatch: [
        { pattern: "/collectionaddmultiples", exclude: false },
        { pattern: "/collectionaddm", exclude: false },
      ],
      actions: {},
    },
    csvExportEngine: {
      enabled: true,
      urlMatch: [
        { pattern: "collection", exclude: false },
        { pattern: "(?=.*/person)(?=.*collection)", exclude: false },
        { pattern: "/print\\.cfm", exclude: false },
        { pattern: "printyourcollectionpdf\\.cfm", exclude: false },
        { pattern: "addmultiples", exclude: true },
      ],
      actions: {},
    },
    paginationLoader: {
      enabled: true,
      urlMatch: [{ pattern: "addmultiples", exclude: true }],
      actions: {},
    },
    cardNameFormatter: {
      enabled: true,
      urlMatch: [
        { pattern: "/viewcard\\.cfm", exclude: false },
        { pattern: "/checklist\\.cfm", exclude: false },
        { pattern: "/viewset\\.cfm", exclude: false },
        { pattern: "/viewcollection\\.cfm", exclude: false },
        { pattern: "/viewcollectionmode\\.cfm", exclude: false },
        { pattern: "/viewcollectionforsaletrade\\.cfm", exclude: false },
        { pattern: "/viewcollectionwantlist\\.cfm", exclude: false },
        { pattern: "/collectionaddmultiplestext\\.cfm", exclude: false },
      ],
      actions: {},
    },
    collectionQuantityCounter: {
      enabled: true,
      urlMatch: [
        { pattern: "/viewcollectionmode\\.cfm", exclude: false },
        { pattern: "/viewcollectionforsaletrade\\.cfm", exclude: false },
        { pattern: "/viewcollectionwantlist\\.cfm", exclude: false },
      ],
      actions: {},
    },
    setHierarchyExport: {
      enabled: true,
      urlMatch: [
        { pattern: "/viewall\\.cfm", exclude: false },
        { pattern: "/viewallc\\.cfm", exclude: false },
      ],
      actions: {},
    },
    collectionDefaulter: {
      enabled: true,
      urlMatch: [{ pattern: "/viewcollection\\.cfm", exclude: false }],
      actions: {},
    },
    quickAddGridEnhancer: {
      enabled: true,
      urlMatch: [
        { pattern: "/viewcollection\\.cfm", exclude: false },
        { pattern: "/viewcollectionwantlist\\.cfm", exclude: false },
        { pattern: "/viewcollectionforsaletrade\\.cfm", exclude: false },
      ],
      actions: {},
    },
    collectionAddCardNumberEnhancer: {
      enabled: true,
      urlMatch: [{ pattern: "collectionaddcardnumber", exclude: false }],
      actions: {
        defaultAddToSale: true,
        collectionWarning: true,
        liveCounter: true,
        validateInput: true,
      },
    },
    transactionEnhancer: {
      enabled: true,
      urlMatch: [
        { pattern: "/yourtransactions\\.cfm", exclude: false },
        { pattern: "/memberfeedback\\.cfm", exclude: false },
      ],
      actions: {
        packingSlipControl: true,
        feedbackControl: true,
        conflictHighlighter: true,
        proposedCountryFlag: true,
      },
    },
  },
  global: {
    exportBaseDelayMs: EXPORT_CONFIG.baseDelayMs,
    exportJitterMaxMs: EXPORT_CONFIG.jitterMaxMs,
    exportMaxRetries: EXPORT_CONFIG.maxRetries,
    exportBackoffBaseMs: EXPORT_CONFIG.backoffBaseMs,
    exportBackoffCapMs: EXPORT_CONFIG.backoffCapMs,
    exportMaxPages: EXPORT_CONFIG.maxPages,
    exportRequestTimeoutMs: EXPORT_CONFIG.requestTimeoutMs,
    exportHierarchyMinDelayMs: EXPORT_CONFIG.hierarchyMinDelayMs,
    exportHierarchyMaxDelayMs: EXPORT_CONFIG.hierarchyMaxDelayMs,
    exportBlockCooldownMinutes: 5,
    exportCacheTtlHours: 24,
    toastDurationMs: 4000,
    toastStackLimit: 4,
    checklistFilterDebounceMs: 150,
    paginationLoaderDelayMs: 1000,
    paginationThrottleStartPage: 6,
    pacingPenaltyStepMs: 500,
    pacingPenaltyCapMs: 8000,
    pacingSlowResponseMs: 4000,
    pacingSampleWindow: 10,
    pacingReliefStepMs: 100,
    throttleMaxSliceMs: 250,
    exportCacheMaxEntries: 20,
    exportCacheMaxRows: 20000,
    addMultiplesFocusDeadlineMs: 1200,
    addMultiplesPauseDurationMs: 3000,
    addMultiplesAutoAdvance: true,
    setListEnhancerChunkSize: 25,
    settingsSaveDebounceMs: 400,
    cardFormatterTemplate:
      "{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}",
    cardFormatterTSVTemplate:
      "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}",
    cardFormatterIgnoredTags: "ASR, LL, TC, CL",
    cardFormatterTagSeparator: "",
    cardFormatterTagReplacer: "",
    cardFormatterOutputMode: "popover",
    cardFormatterLinkTarget: "background",
    cardFormatterPopoverDurationMs: 4000,
    cardFormatterShowCopy: true,
    cardFormatterShowTSV: true,
    cardFormatterShowGoogleSheet: false,
    cardFormatterGoogleSheetId: "1E-lfRToeTTXyj8ht6gQVN-0DcKQusN_28U-wNaaOwDI",
    cardFormatterGoogleSheetWorksheet: "Singles & Lots",
    cardFormatterGoogleSheetWebAppUrl:
      "https://script.google.com/macros/s/AKfycbzEDIqbquVj-1G_fmeCUtqNYyX9Z8qyfympeHupi8lbkZZaI2kLcBCnXOZ4pRbTGMUvOA/exec",
    cardFormatterShowBRef: true,
    cardFormatterShowCardLadder: true,
    cardFormatterShowGoogle: true,
    quantityCounterPosition: "bottom-right",
    theme: "auto",
    logLevel: "info",
    timezone: "auto",
    timestampFormat: "HH:mm:ss.SSS TZ",
    toolbarButtonDisplay: "both",
    pinButtonDisplay: "both",
    setButtonDisplay: "both",
    defaultCollectionId: 6,
    positiveFeedbackMessages: [
      "Smooth transaction, cards arrived safely and well-packaged. Thanks!",
      "Great trade! Everything arrived in great shape. Would trade again.",
      "Fast shipping and great communication. Thank you!",
      "Cards arrived quickly and securely packaged. Pleasure trading with you!",
      "Awesome transaction from start to finish. Thanks for the trade!",
      "Everything arrived as described. Would gladly transact again!",
      "Quick, easy trade and careful packaging. Much appreciated!",
      "Great member to deal with — smooth and prompt transaction!",
      "Cards arrived safely. Thanks for another great trade on TCDB!",
      "Prompt shipping and well protected. Thank you for the transaction!",
    ],
    toolbarBadges: [
      { key: "CHECKLIST", enabled: true },
      { key: "YEAR", enabled: true },
      { key: "INSERTS", enabled: true },
      { key: "PARALLELS", enabled: true },
      { key: "FOR_SALE", enabled: true },
      { key: "MULTI", enabled: true },
      { key: "WANTLIST", enabled: true },
      { key: "PIN", enabled: true },
      { key: "CSV", enabled: true },
      { key: "HIERARCHY", enabled: true },
    ],
    setLinkBadges: [
      { key: "CHECKLIST", enabled: true },
      { key: "PIN", enabled: true },
      { key: "CSV", enabled: true },
      { key: "HIERARCHY", enabled: true },
      { key: "YEAR", enabled: true },
      { key: "INSERTS", enabled: true },
      { key: "PARALLELS", enabled: true },
      { key: "FOR_SALE", enabled: true },
      { key: "MULTI", enabled: true },
      { key: "WANTLIST", enabled: true },
    ],
    hotlinks: [
      {
        id: "top",
        url: "#top",
        text: "Top",
        tooltip: "Scroll to top of page",
        placement: 1,
        enabled: true,
        icon: "toTop",
        action: "scrollToTop",
        target: "inline",
      },
      {
        id: "bottom",
        url: "#bottom",
        text: "Bottom",
        tooltip: "Scroll to bottom of page",
        placement: 2,
        enabled: true,
        icon: "toBottom",
        action: "scrollToBottom",
        target: "inline",
      },
      {
        id: "search",
        url: "https://www.tcdb.com/AdvancedSearch.cfm",
        text: "Search",
        tooltip: "Perform Advanced Search",
        placement: 3,
        enabled: true,
        icon: "search",
        target: "inline",
      },
      {
        id: "year",
        url: "/ViewAllC.cfm",
        text: "Year",
        tooltip: "View All Sets for Year in Collection",
        placement: 4,
        enabled: true,
        icon: "calYear",
        action: "viewAllC",
        target: "inline",
      },
    ],
  },
};

/** v3 → v4 hotlink icon swaps: `[oldDefault, newDefault]` per built-in id. */
const V4_HOTLINK_ICONS = Object.freeze({
  top: ["chevronUp", "toTop"],
  bottom: ["chevronDown", "toBottom"],
  year: ["calendar", "calYear"],
});

/** The v3 default toolbar badge order (PIN second). */
const V3_DEFAULT_BADGE_ORDER = Object.freeze([
  "CHECKLIST", "PIN", "YEAR", "INSERTS", "PARALLELS",
  "FOR_SALE", "MULTI", "WANTLIST", "CSV", "HIERARCHY",
]);

/** Keys that `mergeWithDefaults` appended to older eight-badge lists. */
const HEALABLE_BADGE_KEYS = Object.freeze(["PIN", "YEAR"]);

/** @param {string|{key?: string}} b @returns {string|undefined} */
const badgeKey = (b) => (typeof b === "string" ? b : b?.key);

/**
 * True for the v3 default order, and for that order with PIN and/or YEAR
 * taken out of their slots and appended after HIERARCHY by the auto-heal in
 * `mergeWithDefaults`. Any other order is a user choice.
 *
 * @param {string[]} keys
 * @returns {boolean}
 */
function isUntouchedDefaultOrder(keys) {
  const cut = keys.indexOf("HIERARCHY") + 1;
  if (cut === 0) return false;
  const tail = keys.slice(cut);
  if (!tail.every((k) => HEALABLE_BADGE_KEYS.includes(k))) return false;
  if (new Set(tail).size !== tail.length) return false;
  const expectedHead = V3_DEFAULT_BADGE_ORDER.filter((k) => !tail.includes(k));
  return keys.slice(0, cut).join() === expectedHead.join();
}

/**
 * Schema v3 → v4. Rewrites only values that still equal the v3 defaults, so
 * user customizations survive:
 *  - built-in hotlinks still on the old default icon get the new one;
 *  - an untouched (or auto-healed) default badge order gets the v4 order,
 *    which moves PIN before CSV, keeping each item's `enabled` flag.
 *
 * A value that is not an array (an XML import stringifies arrays) is skipped
 * rather than thrown on.
 *
 * @param {object} global a merged `config.global`; updated in place
 * @returns {object} the same object
 */
export function migrateToV4(global) {
  if (!global || typeof global !== "object") return global;

  if (Array.isArray(global.hotlinks)) {
    global.hotlinks = global.hotlinks.map((hl) => {
      const rule = hl && V4_HOTLINK_ICONS[hl.id];
      return rule && hl.icon === rule[0] ? { ...hl, icon: rule[1] } : hl;
    });
  }

  const list = global.toolbarBadges;
  if (!Array.isArray(list)) return global;

  const keys = list.map(badgeKey);
  const v4Order = DEFAULT_CONFIG.global.toolbarBadges.map(badgeKey);
  if (isUntouchedDefaultOrder(keys)) {
    const byKey = new Map(list.map((b) => [badgeKey(b), b]));
    global.toolbarBadges = v4Order.map((k) => byKey.get(k));
  } else if (keys.join() !== v4Order.join()) {
    Log("Custom toolbar badge order kept; PIN not moved.", "info");
  }
  return global;
}

/**
 * Bring a v4 config to v5: add the MemberFeedback route rule to
 * transactionEnhancer so existing users' stored urlMatch arrays receive it.
 *
 * @param {object} config
 * @returns {object}
 */
export function migrateToV5(config) {
  const rules = config?.modules?.transactionEnhancer?.urlMatch;
  if (Array.isArray(rules) && !rules.some((r) => r?.pattern === "/memberfeedback\\.cfm")) {
    rules.push({ pattern: "/memberfeedback\\.cfm", exclude: false });
  }
  return config;
}

/**
 * Bring a v5 config to v6: add the listing pages Filter Items did not cover to
 * checklistEnhancer, so existing users' stored urlMatch arrays receive them.
 *
 * @param {object} config
 * @returns {object}
 */
export function migrateToV6(config) {
  const rules = config?.modules?.checklistEnhancer?.urlMatch;
  if (!Array.isArray(rules)) return config;
  for (const pattern of ["/viewcollection\\.cfm", "/collectionbrowse", "/viewcollectionpwantlist\\.cfm"]) {
    if (!rules.some((r) => r?.pattern === pattern)) rules.push({ pattern, exclude: false });
  }
  return config;
}

export const SettingsStore = {
  STORAGE_KEY: "tk_config_v1",

  cloneDefaults: () => JSON.parse(JSON.stringify(DEFAULT_CONFIG)),

  load: () => {
    const stored = getValue(SettingsStore.STORAGE_KEY, null);
    if (!stored) return SettingsStore.cloneDefaults();
    const migrated = SettingsStore.migrate(stored);
    if (stored.schemaVersion !== migrated.schemaVersion) {
      SettingsStore.save(migrated);
    }
    return migrated;
  },

  /**
   * Bring a stored config up to the current schema.
   *
   * Every schema change so far has been expressible as a merge onto fresh
   * defaults: new keys arrive with their default value, removed modules are
   * dropped, and the user's own choices survive. So any older version upgrades
   * by merging, rather than each bump needing its own hardcoded branch — the
   * previous shape of this function knew only about v1 -> v2, which meant the
   * next bump would silently have reset everyone's settings.
   *
   * A version *newer* than this build, or one that is missing or not a
   * positive integer, has no safe interpretation and resets: a wrong config is
   * worse than a default one.
   *
   * @param {object} stored
   * @returns {object} a config conforming to the current schema
   */
  migrate: (stored) => {
    const current = DEFAULT_CONFIG.schemaVersion;
    const version = stored?.schemaVersion;

    if (version === current) {
      return SettingsStore.mergeWithDefaults(stored);
    }

    if (Number.isInteger(version) && version >= 1 && version < current) {
      Log(
        `Migrating stored config from schema v${version} to v${current}.`,
        "info",
      );
      const merged = SettingsStore.mergeWithDefaults(stored);
      if (version < 4) migrateToV4(merged.global);
      if (version < 5) migrateToV5(merged);
      if (version < 6) migrateToV6(merged);
      return merged;
    }

    Log(
      `Stored config schema v${version} has no migration path to v${current}. Resetting to defaults.`,
      "warn",
    );
    return SettingsStore.cloneDefaults();
  },

  /**
   * Overlay stored values onto a fresh default config. Modules and action
   * toggles the current build does not know about are dropped rather than
   * carried forward, so a removed feature's config cannot linger in storage
   * indefinitely, invisible and unreachable from the settings UI.
   *
   * @param {object} stored
   * @returns {object}
   */
  mergeWithDefaults: (stored) => {
    const merged = SettingsStore.cloneDefaults();

    Object.keys(stored.modules || {}).forEach((id) => {
      const defaults = merged.modules[id];
      if (!defaults) {
        Log(
          `Stored config references unknown module '${id}' — dropped.`,
          "warn",
        );
        return;
      }

      const storedActions = stored.modules[id].actions || {};
      const actions = { ...defaults.actions };
      Object.keys(actions).forEach((key) => {
        if (key in storedActions) actions[key] = storedActions[key];
      });

      merged.modules[id] = { ...defaults, ...stored.modules[id], actions };
    });

    const validGlobalKeys = new Set(Object.keys(DEFAULT_CONFIG.global));
    const storedGlobal = stored.global || {};
    const global = { ...merged.global };

    Object.keys(storedGlobal).forEach((key) => {
      if (
        Array.isArray(DEFAULT_CONFIG.global[key]) &&
        !Array.isArray(storedGlobal[key])
      ) {
        // An XML file written before typed values stores lists as
        // "[object Object],…"; keeping that string would break every reader.
        Log(
          `Stored global setting '${key}' is not a list — default kept.`,
          "warn",
        );
      } else if (validGlobalKeys.has(key)) {
        global[key] = storedGlobal[key];
      } else {
        Log(
          `Stored config contains obsolete global setting '${key}' — pruned during migration.`,
          "warn",
        );
      }
    });

    ["toolbarBadges", "setLinkBadges"].forEach((badgeListKey) => {
      if (Array.isArray(global[badgeListKey])) {
        const defaultList = DEFAULT_CONFIG.global[badgeListKey] || [];
        const storedList = global[badgeListKey];
        const storedKeys = new Set(
          storedList.map((item) =>
            typeof item === "string" ? item : item.key,
          ),
        );

        const missingDefaults = defaultList.filter((defaultItem) => {
          const key =
            typeof defaultItem === "string" ? defaultItem : defaultItem.key;
          return !storedKeys.has(key);
        });

        if (missingDefaults.length > 0) {
          global[badgeListKey] = [...storedList, ...missingDefaults];
        }
      }
    });

    merged.global = global;
    return merged;
  },

  save: (config) => {
    setValue(SettingsStore.STORAGE_KEY, config);
  },
};

/** Live configuration singleton. Mutated in place; never reassigned. */
export const Config = SettingsStore.cloneDefaults();

/**
 * Copy the export thresholds out of `Config.global` into `EXPORT_CONFIG`.
 *
 * v2.42.0 duplicated this `Object.assign` verbatim in two places (startup and
 * the settings slider handler); they are the same call now, so the two cannot
 * drift.
 */
export function syncExportConfig() {
  EXPORT_CONFIG.baseDelayMs = Config.global.exportBaseDelayMs ?? 1000;
  EXPORT_CONFIG.jitterMaxMs = Config.global.exportJitterMaxMs ?? 700;
  EXPORT_CONFIG.maxRetries = Config.global.exportMaxRetries ?? 3;
  EXPORT_CONFIG.backoffBaseMs = Config.global.exportBackoffBaseMs ?? 1000;
  EXPORT_CONFIG.backoffCapMs = Config.global.exportBackoffCapMs ?? 15000;
  EXPORT_CONFIG.maxPages = Config.global.exportMaxPages ?? 200;
  EXPORT_CONFIG.requestTimeoutMs =
    Config.global.exportRequestTimeoutMs ?? 30000;
  EXPORT_CONFIG.hierarchyMinDelayMs =
    Config.global.exportHierarchyMinDelayMs ?? 10000;
  EXPORT_CONFIG.hierarchyMaxDelayMs =
    Config.global.exportHierarchyMaxDelayMs ?? 15000;
}

/**
 * Load persisted settings over the defaults and apply the derived runtime
 * state. Called once, from the bootstrap.
 */
export function initConfig() {
  const loaded = SettingsStore.load();
  Config.schemaVersion = loaded.schemaVersion;
  Config.modules = loaded.modules;
  Config.global = loaded.global;
  RuntimeSettings.logLevel = Config.global.logLevel || "info";
  RuntimeSettings.timezone = Config.global.timezone || "auto";
  RuntimeSettings.timestampFormat =
    Config.global.timestampFormat || "HH:mm:ss.SSS TZ";
  syncExportConfig();
}

/**
 * Decide whether a URL is in scope for a set of route rules.
 *
 * Semantics: with no rules at all, everything matches. Otherwise a URL must
 * match at least one include rule (or there must be none) and must match no
 * exclude rule. An unparseable pattern never matches — it cannot accidentally
 * widen scope, and it cannot silently exclude everything either.
 *
 * @param {Array<{pattern: string, exclude?: boolean}>} rules
 * @param {string} url
 * @returns {boolean}
 */
export function testUrlMatch(rules, url) {
  if (!rules || rules.length === 0) return true;

  const safeTest = (pattern) => {
    try {
      return new RegExp(pattern, "i").test(url);
    } catch (error) {
      Log(`Invalid urlMatch pattern '${pattern}': ${error.message}`, "warn");
      return false;
    }
  };

  const includeRules = rules.filter((r) => !r.exclude);
  const excludeRules = rules.filter((r) => r.exclude);
  const included =
    includeRules.length === 0
      ? true
      : includeRules.some((r) => safeTest(r.pattern));
  const excluded = excludeRules.some((r) => safeTest(r.pattern));
  return included && !excluded;
}

function escapeXml(str) {
  return String(str)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

/**
 * The `type` attribute a global value needs so `xmlToConfig` reads it back
 * unchanged, or `null` when the untyped inference already gets it right.
 *
 * Arrays and objects are written as JSON: `String()` turned the badge and
 * hotlink lists into "[object Object],…", which no import could restore.
 * Strings that would be inferred as a number or boolean, or that carry
 * leading/trailing whitespace the reader trims, are marked as strings.
 *
 * @param {*} value
 * @returns {"json"|"string"|null}
 */
function xmlValueType(value) {
  if (value !== null && typeof value === "object") return "json";
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (trimmed !== value) return "string";
  if (trimmed === "true" || trimmed === "false") return "string";
  if (trimmed !== "" && !isNaN(Number(trimmed))) return "string";
  return null;
}

/**
 * Serialize configuration object to XML string.
 * @param {object} config
 * @returns {string}
 */
export function configToXml(config) {
  let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
  xml += `<sctoolkit-settings schemaVersion="${config.schemaVersion || DEFAULT_CONFIG.schemaVersion}">\n`;

  // Global settings
  xml += "  <global>\n";
  if (config.global) {
    Object.entries(config.global).forEach(([k, v]) => {
      const type = xmlValueType(v);
      const text = type === "json" ? JSON.stringify(v) : String(v);
      const attr = type ? ` type="${type}"` : "";
      xml += `    <${k}${attr}>${escapeXml(text)}</${k}>\n`;
    });
  }
  xml += "  </global>\n";

  // Modules settings
  xml += "  <modules>\n";
  if (config.modules) {
    Object.entries(config.modules).forEach(([id, modCfg]) => {
      xml += `    <module id="${escapeXml(id)}" enabled="${!!modCfg.enabled}">\n`;
      xml += "      <urlMatch>\n";
      (modCfg.urlMatch || []).forEach((rule) => {
        xml += `        <rule pattern="${escapeXml(rule.pattern)}" exclude="${!!rule.exclude}" />\n`;
      });
      xml += "      </urlMatch>\n";
      xml += "      <actions>\n";
      Object.entries(modCfg.actions || {}).forEach(([actionKey, actionVal]) => {
        xml += `        <action key="${escapeXml(actionKey)}" enabled="${!!actionVal}" />\n`;
      });
      xml += "      </actions>\n";
      xml += "    </module>\n";
    });
  }
  xml += "  </modules>\n";
  xml += "</sctoolkit-settings>";
  return xml;
}

/**
 * Parse XML string into configuration object and migrate to current schema.
 * @param {string} xmlText
 * @returns {object}
 */
export function xmlToConfig(xmlText) {
  const ParserClass =
    typeof DOMParser !== "undefined"
      ? DOMParser
      : typeof globalThis !== "undefined" && globalThis.DOMParser
        ? globalThis.DOMParser
        : typeof window !== "undefined" && window.DOMParser
          ? window.DOMParser
          : null;

  if (!ParserClass) {
    throw new Error("DOMParser is not available in this environment");
  }

  const parser = new ParserClass();
  const doc = parser.parseFromString(xmlText, "text/xml");
  const errorNode = doc.querySelector("parsererror");
  if (errorNode) {
    throw new Error(`XML Parse Error: ${errorNode.textContent}`);
  }

  const root = doc.querySelector("sctoolkit-settings") || doc.documentElement;
  if (!root || root.nodeName !== "sctoolkit-settings") {
    throw new Error("Invalid XML: Root element must be <sctoolkit-settings>");
  }

  const schemaVersion = parseInt(root.getAttribute("schemaVersion") || "3", 10);
  const config = {
    schemaVersion,
    global: {},
    modules: {},
  };

  const globalNode = root.querySelector("global");
  if (globalNode) {
    Array.from(globalNode.children).forEach((child) => {
      const key = child.tagName;
      const type = child.getAttribute("type");
      if (type === "json") {
        try {
          config.global[key] = JSON.parse(child.textContent);
        } catch {
          Log(
            `XML import: '${key}' is not valid JSON — default kept.`,
            "warn",
          );
        }
        return;
      }
      if (type === "string") {
        config.global[key] = child.textContent;
        return;
      }
      // Untyped: files written before typed values, or plain scalars.
      const valText = child.textContent.trim();
      if (valText === "true" || valText === "false") {
        config.global[key] = valText === "true";
      } else if (!isNaN(Number(valText)) && valText !== "") {
        config.global[key] = Number(valText);
      } else {
        config.global[key] = valText;
      }
    });
  }

  const modulesNode = root.querySelector("modules");
  if (modulesNode) {
    const modNodes = modulesNode.querySelectorAll("module");
    modNodes.forEach((modNode) => {
      const id = modNode.getAttribute("id");
      if (!id) return;
      const enabled = modNode.getAttribute("enabled") === "true";

      const urlMatch = [];
      modNode.querySelectorAll("urlMatch rule").forEach((ruleNode) => {
        const pattern = ruleNode.getAttribute("pattern") || "";
        const exclude = ruleNode.getAttribute("exclude") === "true";
        urlMatch.push({ pattern, exclude });
      });

      const actions = {};
      modNode.querySelectorAll("actions action").forEach((actNode) => {
        const actKey = actNode.getAttribute("key");
        if (actKey) {
          actions[actKey] = actNode.getAttribute("enabled") === "true";
        }
      });

      config.modules[id] = { enabled, urlMatch, actions };
    });
  }

  return SettingsStore.migrate(config);
}
