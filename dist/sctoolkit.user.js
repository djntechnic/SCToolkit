// ==UserScript==
// @name         SCToolkit
// @namespace    https://github.com/djntechnic/SCToolkit
// @version      0.4.0-beta
// @description  Userscript toolkit for sports card database browsing: filtering, shortcuts, and polite CSV export.
// @author       djntechnic
// @license      MIT
// @homepageURL  https://github.com/djntechnic/SCToolkit
// @supportURL   https://github.com/djntechnic/SCToolkit/issues
// @updateURL    https://raw.githubusercontent.com/djntechnic/SCToolkit/master/dist/sctoolkit.user.js
// @downloadURL  https://raw.githubusercontent.com/djntechnic/SCToolkit/master/dist/sctoolkit.user.js
// @match        *://*.tcdb.com/*
// @match        *://tcdb.com/*
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_info
// @grant        GM_openInTab
// @run-at       document-end
// ==/UserScript==

(() => {
  // src/core/bootGuard.js
  var BOOT_MARKER_ATTR = "data-sctk-booted";
  function claimPage(doc, version, foreignIds = []) {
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

  // src/core/log.js
  var LOG_LEVELS = ["debug", "info", "warn", "error"];
  var RuntimeSettings = {
    logLevel: "info",
    timezone: "auto",
    timestampFormat: "HH:mm:ss.SSS TZ"
  };
  var LOG_STYLES = {
    prefix: "color:#6c757d",
    source: {
      client: "color:#6c757d; font-weight:bold",
      server: "color:#0d6efd; font-weight:bold"
    },
    level: {
      debug: "color:#6c757d",
      info: "color:inherit",
      warn: "color:#d97706; font-weight:bold",
      error: "color:#dc3545; font-weight:bold"
    }
  };
  function resolveTimezone(preferredZone = RuntimeSettings.timezone) {
    if (preferredZone && preferredZone !== "auto") {
      try {
        new Intl.DateTimeFormat("en-US", { timeZone: preferredZone });
        return preferredZone;
      } catch {
      }
    }
    try {
      if (typeof Intl !== "undefined" && Intl.DateTimeFormat) {
        const clientZone = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (clientZone && typeof clientZone === "string") {
          new Intl.DateTimeFormat("en-US", { timeZone: clientZone });
          return clientZone;
        }
      }
    } catch {
    }
    return "America/Chicago";
  }
  function getZonedDateParts(date = /* @__PURE__ */ new Date(), timeZone = "America/Chicago") {
    try {
      const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        hour12: false,
        timeZoneName: "short"
      });
      const parts = formatter.formatToParts(date);
      const getPart = (type) => parts.find((p) => p.type === type)?.value || "";
      const year = getPart("year");
      const month = getPart("month");
      const day = getPart("day");
      let hour24 = parseInt(getPart("hour"), 10);
      if (isNaN(hour24)) hour24 = date.getHours();
      if (hour24 === 24) hour24 = 0;
      const minute = getPart("minute");
      const second = getPart("second");
      const ms = String(date.getMilliseconds()).padStart(3, "0");
      const hour12Num = hour24 % 12 || 12;
      const hour12 = String(hour12Num).padStart(2, "0");
      const hour24Str = String(hour24).padStart(2, "0");
      const ampm = hour24 >= 12 ? "PM" : "AM";
      const tzName = getPart("timeZoneName") || "UTC";
      return {
        YYYY: year,
        YY: year.slice(-2),
        MM: month,
        DD: day,
        HH: hour24Str,
        hh: hour12,
        mm: minute,
        ss: second,
        SSS: ms,
        mmm: ms,
        A: ampm,
        a: ampm.toLowerCase(),
        TZ: tzName,
        Z: tzName
      };
    } catch {
      const year = String(date.getUTCFullYear());
      const month = String(date.getUTCMonth() + 1).padStart(2, "0");
      const day = String(date.getUTCDate()).padStart(2, "0");
      const hour24 = String(date.getUTCHours()).padStart(2, "0");
      const minute = String(date.getUTCMinutes()).padStart(2, "0");
      const second = String(date.getUTCSeconds()).padStart(2, "0");
      const ms = String(date.getUTCMilliseconds()).padStart(3, "0");
      return {
        YYYY: year,
        YY: year.slice(-2),
        MM: month,
        DD: day,
        HH: hour24,
        hh: hour24,
        mm: minute,
        ss: second,
        SSS: ms,
        mmm: ms,
        A: "UTC",
        a: "utc",
        TZ: "UTC",
        Z: "UTC"
      };
    }
  }
  function formatLogTimestamp(date = /* @__PURE__ */ new Date(), formatPattern = RuntimeSettings.timestampFormat || "HH:mm:ss.SSS TZ", preferredZone = RuntimeSettings.timezone || "auto") {
    const zone = resolveTimezone(preferredZone);
    const parts = getZonedDateParts(date, zone);
    let pattern = formatPattern || "HH:mm:ss.SSS TZ";
    if (/YYYYmmDD/i.test(pattern)) {
      pattern = pattern.replace(/YYYY/g, parts.YYYY).replace(/YY/g, parts.YY).replace(/mm/g, parts.MM).replace(/DD/gi, parts.DD).replace(/HH/gi, parts.HH).replace(/MM/g, parts.mm).replace(/SS/gi, parts.ss);
    } else {
      pattern = pattern.replace(/YYYY/g, parts.YYYY).replace(/YY/g, parts.YY).replace(/MM/g, parts.MM).replace(/DD/gi, parts.DD).replace(/HH/g, parts.HH).replace(/hh/g, parts.hh).replace(/mm/g, parts.mm).replace(/SSS/g, parts.SSS).replace(/ss/gi, parts.ss).replace(/\bTZ\b|\bZ\b/g, parts.TZ).replace(/\bA\b/g, parts.A).replace(/\ba\b/g, parts.a);
    }
    return pattern;
  }
  function Log(msg, level = "info", source = "client") {
    if (LOG_LEVELS.indexOf(level) < LOG_LEVELS.indexOf(RuntimeSettings.logLevel)) return;
    const consoleMethod = level === "debug" ? "log" : level;
    const timestamp = formatLogTimestamp();
    const cleanMsg = String(msg || "").replace(/^\[(CLIENT|SERVER)\]\s*/i, "");
    if (level === "error") {
      const sourceTag = source === "server" ? "[SERVER]" : "[CLIENT]";
      const sourceStyle = source === "server" ? LOG_STYLES.source.server : LOG_STYLES.source.client;
      console.error(
        `%c[SCToolkit | ${timestamp}] %c${sourceTag}%c ${cleanMsg}`,
        LOG_STYLES.prefix,
        sourceStyle,
        "color:#dc3545; font-weight:bold"
      );
      return;
    }
    if (source === "server") {
      console[consoleMethod](
        `%c[SCToolkit | ${timestamp}] %c[SERVER]%c ${cleanMsg}`,
        LOG_STYLES.prefix,
        LOG_STYLES.source.server,
        "color:#0d6efd; font-weight:bold"
      );
      return;
    }
    const levelStyle = LOG_STYLES.level[level] || LOG_STYLES.level.info;
    console[consoleMethod](
      `%c[SCToolkit | ${timestamp}] %c[CLIENT]%c ${cleanMsg}`,
      LOG_STYLES.prefix,
      LOG_STYLES.source.client,
      levelStyle
    );
  }

  // src/core/utils.js
  var LEADING_YEAR_REGEX = /^(\d{4})/;
  var Utils = {
    /**
     * Extract a four-digit year from a text label or URL href.
     *
     * @param {string} [text] e.g. "2024 Topps Chrome"
     * @param {string} [href] e.g. "/Checklist.cfm/sid/123/2024"
     * @returns {string|null} four-digit year string, or null
     */
    extractYear(text = "", href = "") {
      if (href) {
        const fromHref = href.match(/\/sid\/\d+\/(\d{4})/i) || href.match(/sid=\d+.*?(\d{4})/i) || href.match(/[?&]year=(\d{4})/i) || href.match(/\/(\d{4})(?:[/-]|\b)/);
        if (fromHref) return fromHref[1];
      }
      const match = String(text || "").match(LEADING_YEAR_REGEX);
      return match ? match[1] : null;
    },
    /**
     * Convert a path or relative URL to a complete absolute URL.
     *
     * @param {string} [path] e.g. "/Checklist.cfm/sid/311171/"
     * @returns {string} full URL e.g. "https://www.tcdb.com/Checklist.cfm/sid/311171/"
     */
    toFullUrl(path2 = "") {
      if (!path2) return "";
      if (path2.startsWith("http://") || path2.startsWith("https://")) return path2;
      const origin = typeof window !== "undefined" && window.location && window.location.origin ? window.location.origin : "https://www.tcdb.com";
      return `${origin}${path2.startsWith("/") ? "" : "/"}${path2}`;
    },
    /**
     * Open a URL in a new background tab (or foreground tab if requested).
     * Falls back to window.open if GM_openInTab is unavailable.
     *
     * @param {string} url
     * @param {boolean} [inBackground=true]
     */
    openInTab(url, inBackground = true, winContext = null) {
      const win = winContext || (typeof window !== "undefined" ? window : null);
      const fullUrl = Utils.toFullUrl(url);
      const gmType = typeof GM_openInTab;
      const winType = typeof win;
      const grants = typeof GM_info !== "undefined" ? GM_info?.script?.grant?.join(", ") : "undefined";
      Log(`Granted APIs: ${grants}`, "debug");
      Log(
        `openInTab called: url='${url}', fullUrl='${fullUrl}', inBackground=${inBackground}, typeof GM_openInTab='${gmType}', typeof window='${winType}'`,
        "debug"
      );
      if (typeof GM_openInTab === "function") {
        try {
          Log(
            "openInTab: attempting GM_openInTab(url, { active, loadInBackground, insert })",
            "debug"
          );
          GM_openInTab(fullUrl, {
            active: !inBackground,
            loadInBackground: inBackground,
            insert: true
          });
          return;
        } catch (err) {
          Log(
            `openInTab: GM_openInTab(options) failed: ${err?.message || err}`,
            "debug"
          );
          try {
            Log("openInTab: attempting GM_openInTab(url, inBackground)", "debug");
            GM_openInTab(fullUrl, inBackground);
            return;
          } catch (err2) {
            Log(
              `openInTab: GM_openInTab(url, bool) failed: ${err2?.message || err2}`,
              "debug"
            );
          }
        }
      } else if (typeof GM !== "undefined" && typeof GM.openInTab === "function") {
        try {
          Log("openInTab: attempting GM.openInTab(url, !inBackground)", "debug");
          GM.openInTab(fullUrl, inBackground);
          return;
        } catch (err) {
          Log(`openInTab: GM.openInTab failed: ${err?.message || err}`, "debug");
        }
      }
      if (win && win.open) {
        Log("openInTab: falling back to window.open", "debug");
        const openedWin = win.open(fullUrl, "_blank");
        if (openedWin && inBackground) {
          try {
            openedWin.blur();
            if (typeof win.focus === "function") win.focus();
          } catch (err) {
            Log(
              `openInTab: window.blur/focus failed: ${err?.message || err}`,
              "debug"
            );
          }
        }
      } else {
        Log("openInTab: no window or tab API available", "warn");
      }
    },
    /**
     * Format a URL into a concise, readable string for console logging.
     * Prevents long URLs from causing ugly line wrapping in developer tools.
     *
     * @param {string} [url]
     * @returns {string} e.g. "ViewCollectionMode.cfm?PageIndex=2"
     */
    formatLogUrl(url = "") {
      if (!url) return "";
      try {
        const parsed = new URL(
          url,
          typeof window !== "undefined" && window.location ? window.location.href : "https://www.tcdb.com"
        );
        const filename = parsed.pathname.split("/").pop() || parsed.pathname;
        const partParam = parsed.searchParams.get("Part");
        if (partParam) {
          return `${filename}?Part=${partParam}`;
        }
        const pageIndex = parsed.searchParams.get("PageIndex") || parsed.searchParams.get("page");
        if (pageIndex) {
          return `${filename}?PageIndex=${pageIndex}`;
        }
        const search = parsed.search;
        if (search && search.length > 40) {
          return `${filename}${search.slice(0, 37)}...`;
        }
        return `${filename}${search}`;
      } catch {
        return url;
      }
    },
    escape: {
      /**
       * Escape a string for safe HTML interpolation.
       *
       * @param {*} str
       * @returns {string}
       */
      html(str) {
        if (str === null || str === void 0) return "";
        return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
      },
      /**
       * Escape a string for safe XML interpolation.
       *
       * @param {*} str
       * @returns {string}
       */
      xml(str) {
        if (str === null || str === void 0) return "";
        return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
      },
      /**
       * Escape a field for RFC 4180 CSV serialization.
       *
       * @param {*} value
       * @returns {string}
       */
      csv(value) {
        const str = value === null || value === void 0 ? "" : String(value);
        if (str.includes(",") || str.includes('"') || str.includes("\n") || str.includes("\r")) {
          return `"${str.replace(/"/g, '""')}"`;
        }
        return str;
      }
    }
  };

  // src/core/storage.js
  function getValue(key, fallback) {
    if (typeof GM_getValue !== "function") return fallback;
    try {
      return GM_getValue(key, fallback);
    } catch (error) {
      Log(`Storage read failed for '${key}': ${error.message}`, "warn");
      return fallback;
    }
  }
  function setValue(key, value) {
    if (typeof GM_setValue !== "function") return;
    try {
      GM_setValue(key, value);
    } catch (error) {
      Log(`Storage write failed for '${key}': ${error.message}`, "warn");
    }
  }
  var BLOCK_TS_KEY = "tk_last_block_ts";
  var PINNED_SETS_KEY = "tk_pinned_sets";
  var Pins = {
    /**
     * All stored pins in their persisted order.
     *
     * The `enabled` field is optional — pins created before this field was added
     * have no `enabled` key, which is treated the same as `enabled: true`.
     *
     * @returns {Array<{id: string, name: string, url: string, year: string, enabled?: boolean}>}
     */
    all: () => getValue(PINNED_SETS_KEY, []),
    /**
     * Sort an array of pins (or the persisted list) by Year (newest first),
     * then by Set Name (alphabetical A-Z).
     *
     * @param {Array<{id: string, name: string, url: string, year: string, enabled?: boolean}>} [pins]
     * @returns {Array<{id: string, name: string, url: string, year: string, enabled?: boolean}>}
     */
    sort: (pins) => {
      const list = pins || Pins.all();
      list.sort((a, b) => {
        const yearA = a.year && SET_YEAR_REGEX.test(a.year) ? a.year : Utils.extractYear(a.name, a.url) || "Misc";
        const yearB = b.year && SET_YEAR_REGEX.test(b.year) ? b.year : Utils.extractYear(b.name, b.url) || "Misc";
        if (yearA !== yearB) {
          if (yearA === "Misc") return 1;
          if (yearB === "Misc") return -1;
          const numA = parseInt(yearA, 10);
          const numB = parseInt(yearB, 10);
          if (!isNaN(numA) && !isNaN(numB)) {
            return numA - numB;
          }
          return yearA.localeCompare(yearB);
        }
        const nameA = (a.name || "").trim();
        const nameB = (b.name || "").trim();
        return nameA.localeCompare(nameB, void 0, { numeric: true, sensitivity: "base" });
      });
      return list;
    },
    /** @param {{id: string, name: string, url: string, year: string}} pin */
    add: (pin) => {
      const pins = Pins.all();
      if (pins.find((p) => p.id === pin.id)) return false;
      pins.push(pin);
      Pins.sort(pins);
      setValue(PINNED_SETS_KEY, pins);
      return true;
    },
    /** @param {string} id */
    remove: (id) => {
      setValue(PINNED_SETS_KEY, Pins.all().filter((p) => p.id !== id));
    }
  };
  var SET_YEAR_REGEX = /^(\d{4})/;
  function deriveSetYear(name, href = "") {
    return Utils.extractYear(name, href) || "Misc";
  }

  // src/core/config.js
  var EXPORT_CONFIG = {
    baseDelayMs: 1e3,
    jitterMaxMs: 700,
    maxRetries: 3,
    backoffBaseMs: 1e3,
    backoffCapMs: 15e3,
    maxPages: 200,
    requestTimeoutMs: 3e4,
    hierarchyMinDelayMs: 1e4,
    hierarchyMaxDelayMs: 15e3
  };
  var DEFAULT_CONFIG = {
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
          { pattern: "/viewcollectionpwantlist\\.cfm", exclude: false }
        ],
        actions: {
          realtimeFilter: true
        }
      },
      setListEnhancer: {
        enabled: true,
        urlMatch: [
          { pattern: "/viewall\\.cfm", exclude: false },
          { pattern: "/inserts\\.cfm", exclude: false }
        ],
        actions: {}
      },
      setDropdownSearchEnhancer: {
        enabled: true,
        urlMatch: [
          { pattern: "collectionsummary", exclude: false },
          { pattern: "viewcollection", exclude: false },
          { pattern: "collectionaddcardnumber", exclude: false },
          { pattern: "collectionaddmultiples", exclude: false },
          { pattern: "collectionaddmultiplestext", exclude: false },
          { pattern: "collectiondelmultiples", exclude: false }
        ],
        actions: {
          substringSearch: true
        }
      },
      addMultiplesEnhancer: {
        enabled: true,
        urlMatch: [
          { pattern: "/collectionaddmultiples", exclude: false },
          { pattern: "/collectionaddm", exclude: false }
        ],
        actions: {}
      },
      csvExportEngine: {
        enabled: true,
        urlMatch: [
          { pattern: "collection", exclude: false },
          { pattern: "(?=.*/person)(?=.*collection)", exclude: false },
          { pattern: "/print\\.cfm", exclude: false },
          { pattern: "printyourcollectionpdf\\.cfm", exclude: false },
          { pattern: "addmultiples", exclude: true }
        ],
        actions: {}
      },
      paginationLoader: {
        enabled: true,
        urlMatch: [{ pattern: "addmultiples", exclude: true }],
        actions: {}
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
          { pattern: "/collectionaddmultiplestext\\.cfm", exclude: false }
        ],
        actions: {}
      },
      collectionQuantityCounter: {
        enabled: true,
        urlMatch: [
          { pattern: "/viewcollectionmode\\.cfm", exclude: false },
          { pattern: "/viewcollectionforsaletrade\\.cfm", exclude: false },
          { pattern: "/viewcollectionwantlist\\.cfm", exclude: false }
        ],
        actions: {}
      },
      setHierarchyExport: {
        enabled: true,
        urlMatch: [
          { pattern: "/viewall\\.cfm", exclude: false },
          { pattern: "/viewallc\\.cfm", exclude: false }
        ],
        actions: {}
      },
      collectionDefaulter: {
        enabled: true,
        urlMatch: [{ pattern: "/viewcollection\\.cfm", exclude: false }],
        actions: {}
      },
      quickAddGridEnhancer: {
        enabled: true,
        urlMatch: [
          { pattern: "/viewcollection\\.cfm", exclude: false },
          { pattern: "/viewcollectionwantlist\\.cfm", exclude: false },
          { pattern: "/viewcollectionforsaletrade\\.cfm", exclude: false }
        ],
        actions: {}
      },
      collectionAddCardNumberEnhancer: {
        enabled: true,
        urlMatch: [{ pattern: "collectionaddcardnumber", exclude: false }],
        actions: {
          defaultAddToSale: true,
          collectionWarning: true,
          liveCounter: true,
          validateInput: true
        }
      },
      transactionEnhancer: {
        enabled: true,
        urlMatch: [
          { pattern: "/yourtransactions\\.cfm", exclude: false },
          { pattern: "/memberfeedback\\.cfm", exclude: false }
        ],
        actions: {
          packingSlipControl: true,
          feedbackControl: true,
          conflictHighlighter: true,
          proposedCountryFlag: true
        }
      }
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
      toastDurationMs: 4e3,
      toastStackLimit: 4,
      checklistFilterDebounceMs: 150,
      paginationLoaderDelayMs: 1e3,
      paginationThrottleStartPage: 6,
      pacingPenaltyStepMs: 500,
      pacingPenaltyCapMs: 8e3,
      pacingSlowResponseMs: 4e3,
      pacingSampleWindow: 10,
      pacingReliefStepMs: 100,
      throttleMaxSliceMs: 250,
      exportCacheMaxEntries: 20,
      exportCacheMaxRows: 2e4,
      addMultiplesFocusDeadlineMs: 1200,
      addMultiplesPauseDurationMs: 3e3,
      addMultiplesAutoAdvance: true,
      setListEnhancerChunkSize: 25,
      settingsSaveDebounceMs: 400,
      cardFormatterTemplate: "{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}",
      cardFormatterTSVTemplate: "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}",
      cardFormatterIgnoredTags: "ASR, LL, TC, CL",
      cardFormatterTagSeparator: "",
      cardFormatterTagReplacer: "",
      cardFormatterOutputMode: "popover",
      cardFormatterLinkTarget: "background",
      cardFormatterPopoverDurationMs: 4e3,
      cardFormatterShowCopy: true,
      cardFormatterShowTSV: true,
      cardFormatterShowGoogleSheet: false,
      cardFormatterGoogleSheetId: "1E-lfRToeTTXyj8ht6gQVN-0DcKQusN_28U-wNaaOwDI",
      cardFormatterGoogleSheetWorksheet: "Singles & Lots",
      cardFormatterGoogleSheetWebAppUrl: "https://script.google.com/macros/s/AKfycbzEDIqbquVj-1G_fmeCUtqNYyX9Z8qyfympeHupi8lbkZZaI2kLcBCnXOZ4pRbTGMUvOA/exec",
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
        "Prompt shipping and well protected. Thank you for the transaction!"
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
        { key: "HIERARCHY", enabled: true }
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
        { key: "WANTLIST", enabled: true }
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
          target: "inline"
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
          target: "inline"
        },
        {
          id: "search",
          url: "https://www.tcdb.com/AdvancedSearch.cfm",
          text: "Search",
          tooltip: "Perform Advanced Search",
          placement: 3,
          enabled: true,
          icon: "search",
          target: "inline"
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
          target: "inline"
        }
      ]
    }
  };
  var V4_HOTLINK_ICONS = Object.freeze({
    top: ["chevronUp", "toTop"],
    bottom: ["chevronDown", "toBottom"],
    year: ["calendar", "calYear"]
  });
  var V3_DEFAULT_BADGE_ORDER = Object.freeze([
    "CHECKLIST",
    "PIN",
    "YEAR",
    "INSERTS",
    "PARALLELS",
    "FOR_SALE",
    "MULTI",
    "WANTLIST",
    "CSV",
    "HIERARCHY"
  ]);
  var HEALABLE_BADGE_KEYS = Object.freeze(["PIN", "YEAR"]);
  var badgeKey = (b) => typeof b === "string" ? b : b?.key;
  function isUntouchedDefaultOrder(keys) {
    const cut = keys.indexOf("HIERARCHY") + 1;
    if (cut === 0) return false;
    const tail = keys.slice(cut);
    if (!tail.every((k) => HEALABLE_BADGE_KEYS.includes(k))) return false;
    if (new Set(tail).size !== tail.length) return false;
    const expectedHead = V3_DEFAULT_BADGE_ORDER.filter((k) => !tail.includes(k));
    return keys.slice(0, cut).join() === expectedHead.join();
  }
  function migrateToV4(global) {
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
  function migrateToV5(config) {
    const rules = config?.modules?.transactionEnhancer?.urlMatch;
    if (Array.isArray(rules) && !rules.some((r) => r?.pattern === "/memberfeedback\\.cfm")) {
      rules.push({ pattern: "/memberfeedback\\.cfm", exclude: false });
    }
    return config;
  }
  function migrateToV6(config) {
    const rules = config?.modules?.checklistEnhancer?.urlMatch;
    if (!Array.isArray(rules)) return config;
    for (const pattern of ["/viewcollection\\.cfm", "/collectionbrowse", "/viewcollectionpwantlist\\.cfm"]) {
      if (!rules.some((r) => r?.pattern === pattern)) rules.push({ pattern, exclude: false });
    }
    return config;
  }
  var SettingsStore = {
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
      const current2 = DEFAULT_CONFIG.schemaVersion;
      const version = stored?.schemaVersion;
      if (version === current2) {
        return SettingsStore.mergeWithDefaults(stored);
      }
      if (Number.isInteger(version) && version >= 1 && version < current2) {
        Log(
          `Migrating stored config from schema v${version} to v${current2}.`,
          "info"
        );
        const merged = SettingsStore.mergeWithDefaults(stored);
        if (version < 4) migrateToV4(merged.global);
        if (version < 5) migrateToV5(merged);
        if (version < 6) migrateToV6(merged);
        return merged;
      }
      Log(
        `Stored config schema v${version} has no migration path to v${current2}. Resetting to defaults.`,
        "warn"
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
            "warn"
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
        if (Array.isArray(DEFAULT_CONFIG.global[key]) && !Array.isArray(storedGlobal[key])) {
          Log(
            `Stored global setting '${key}' is not a list — default kept.`,
            "warn"
          );
        } else if (validGlobalKeys.has(key)) {
          global[key] = storedGlobal[key];
        } else {
          Log(
            `Stored config contains obsolete global setting '${key}' — pruned during migration.`,
            "warn"
          );
        }
      });
      ["toolbarBadges", "setLinkBadges"].forEach((badgeListKey) => {
        if (Array.isArray(global[badgeListKey])) {
          const defaultList = DEFAULT_CONFIG.global[badgeListKey] || [];
          const storedList = global[badgeListKey];
          const storedKeys = new Set(
            storedList.map(
              (item) => typeof item === "string" ? item : item.key
            )
          );
          const missingDefaults = defaultList.filter((defaultItem) => {
            const key = typeof defaultItem === "string" ? defaultItem : defaultItem.key;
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
    }
  };
  var Config = SettingsStore.cloneDefaults();
  function syncExportConfig() {
    EXPORT_CONFIG.baseDelayMs = Config.global.exportBaseDelayMs ?? 1e3;
    EXPORT_CONFIG.jitterMaxMs = Config.global.exportJitterMaxMs ?? 700;
    EXPORT_CONFIG.maxRetries = Config.global.exportMaxRetries ?? 3;
    EXPORT_CONFIG.backoffBaseMs = Config.global.exportBackoffBaseMs ?? 1e3;
    EXPORT_CONFIG.backoffCapMs = Config.global.exportBackoffCapMs ?? 15e3;
    EXPORT_CONFIG.maxPages = Config.global.exportMaxPages ?? 200;
    EXPORT_CONFIG.requestTimeoutMs = Config.global.exportRequestTimeoutMs ?? 3e4;
    EXPORT_CONFIG.hierarchyMinDelayMs = Config.global.exportHierarchyMinDelayMs ?? 1e4;
    EXPORT_CONFIG.hierarchyMaxDelayMs = Config.global.exportHierarchyMaxDelayMs ?? 15e3;
  }
  function initConfig() {
    const loaded = SettingsStore.load();
    Config.schemaVersion = loaded.schemaVersion;
    Config.modules = loaded.modules;
    Config.global = loaded.global;
    RuntimeSettings.logLevel = Config.global.logLevel || "info";
    RuntimeSettings.timezone = Config.global.timezone || "auto";
    RuntimeSettings.timestampFormat = Config.global.timestampFormat || "HH:mm:ss.SSS TZ";
    syncExportConfig();
  }
  function testUrlMatch(rules, url) {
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
    const included = includeRules.length === 0 ? true : includeRules.some((r) => safeTest(r.pattern));
    const excluded = excludeRules.some((r) => safeTest(r.pattern));
    return included && !excluded;
  }
  function escapeXml(str) {
    return String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
  }
  function xmlValueType(value) {
    if (value !== null && typeof value === "object") return "json";
    if (typeof value !== "string") return null;
    const trimmed = value.trim();
    if (trimmed !== value) return "string";
    if (trimmed === "true" || trimmed === "false") return "string";
    if (trimmed !== "" && !isNaN(Number(trimmed))) return "string";
    return null;
  }
  function configToXml(config) {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += `<sctoolkit-settings schemaVersion="${config.schemaVersion || DEFAULT_CONFIG.schemaVersion}">
`;
    xml += "  <global>\n";
    if (config.global) {
      Object.entries(config.global).forEach(([k, v]) => {
        const type = xmlValueType(v);
        const text = type === "json" ? JSON.stringify(v) : String(v);
        const attr = type ? ` type="${type}"` : "";
        xml += `    <${k}${attr}>${escapeXml(text)}</${k}>
`;
      });
    }
    xml += "  </global>\n";
    xml += "  <modules>\n";
    if (config.modules) {
      Object.entries(config.modules).forEach(([id, modCfg]) => {
        xml += `    <module id="${escapeXml(id)}" enabled="${!!modCfg.enabled}">
`;
        xml += "      <urlMatch>\n";
        (modCfg.urlMatch || []).forEach((rule) => {
          xml += `        <rule pattern="${escapeXml(rule.pattern)}" exclude="${!!rule.exclude}" />
`;
        });
        xml += "      </urlMatch>\n";
        xml += "      <actions>\n";
        Object.entries(modCfg.actions || {}).forEach(([actionKey, actionVal]) => {
          xml += `        <action key="${escapeXml(actionKey)}" enabled="${!!actionVal}" />
`;
        });
        xml += "      </actions>\n";
        xml += "    </module>\n";
      });
    }
    xml += "  </modules>\n";
    xml += "</sctoolkit-settings>";
    return xml;
  }
  function xmlToConfig(xmlText) {
    const ParserClass = typeof DOMParser !== "undefined" ? DOMParser : typeof globalThis !== "undefined" && globalThis.DOMParser ? globalThis.DOMParser : typeof window !== "undefined" && window.DOMParser ? window.DOMParser : null;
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
      modules: {}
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
              "warn"
            );
          }
          return;
        }
        if (type === "string") {
          config.global[key] = child.textContent;
          return;
        }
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

  // src/core/contracts.js
  var results = [];
  var getContractResults = () => results.slice();
  function assertContract(moduleId, checks) {
    const failures = [];
    checks.forEach(({ selector, context = document, label, optional = false }) => {
      let found;
      try {
        found = context.querySelector(selector);
      } catch {
        found = null;
      }
      results.push({ moduleId, label: label || selector, selector, ok: !!found });
      if (!found && !optional) failures.push(label || selector);
    });
    if (failures.length === 0) return true;
    Log(
      `[Contract] '${moduleId}' — selector(s) not found: ${failures.join("; ")}. Site markup may have changed; affected functionality may silently no-op. Settings → Diagnostics lists every check.`,
      "warn"
    );
    return false;
  }
  function recordContract(moduleId, label, ok) {
    results.push({ moduleId, label, selector: "(runtime check)", ok });
  }

  // src/ui/dom.js
  function injectStyle(css) {
    const style = document.createElement("style");
    style.textContent = css;
    document.head.appendChild(style);
    return style;
  }
  function createBtn(id, text, onClick, disabled = false) {
    const btn = document.createElement("button");
    btn.id = id;
    btn.type = "button";
    btn.className = "sctk-btn";
    btn.textContent = text;
    btn.disabled = disabled;
    btn.addEventListener("click", onClick);
    return btn;
  }
  function debounce(fn, waitMs) {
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

  // src/modules/inputOptimization.js
  var InputIndex = {
    /** @type {() => HTMLInputElement[]} */
    getValidInputs: () => []
  };
  var INPUT_SELECTOR = "input[type='text' i], input[type='number' i], input:not([type])";
  function isEligibleInput(el3) {
    if (!el3) return false;
    const type = el3.type ? el3.type.toLowerCase() : "text";
    if (type !== "text" && type !== "number") return false;
    if (el3.readOnly || el3.disabled || el3.hidden || el3.getAttribute("hidden") !== null) return false;
    if (el3.name && el3.name.toLowerCase() === "pageindex") return false;
    if (el3.id && el3.id.toLowerCase() === "pageindex") return false;
    return el3.offsetParent !== null || el3.value === "0" || el3.name === "Quantity" || el3.id === "Quantity";
  }
  var cache = { inputs: null };
  function invalidateInputCache() {
    cache.inputs = null;
  }
  function getValidInputs() {
    if (cache.inputs === null) {
      const root = typeof document !== "undefined" && document.getElementById("main-content-area") || (typeof document !== "undefined" ? document.body : null);
      cache.inputs = root ? Array.from(root.querySelectorAll(INPUT_SELECTOR)).filter(isEligibleInput) : [];
    }
    return cache.inputs;
  }
  function initInputOptimization() {
    const root = document.getElementById("main-content-area") || document.body;
    recordContract(
      "inputOptimization",
      `${root ? root.querySelectorAll(INPUT_SELECTOR).length : 0} text input(s)`,
      true
    );
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.code !== "NumpadEnter") return;
      const active = document.activeElement;
      if (!active || active.tagName !== "INPUT" || active.id === "tk-checklist-filter" || active.name?.toLowerCase() === "pageindex" || active.id?.toLowerCase() === "pageindex") return;
      const inputs = getValidInputs();
      const index = inputs.indexOf(active);
      if (index === -1) return;
      e.preventDefault();
      if (index < inputs.length - 1) {
        const nextInput = inputs[index + 1];
        nextInput.focus({ preventScroll: true });
        setTimeout(() => nextInput.select(), 20);
      } else if (index === inputs.length - 1) {
        const form = active.closest ? active.closest("form") : typeof document !== "undefined" ? document.querySelector("form#add, form") : null;
        const submitBtn = form ? form.querySelector('button[type="submit"]') || form.querySelector('input[type="submit"]') || form.querySelector(".btn-primary") : typeof document !== "undefined" ? document.querySelector('button[type="submit"], input[type="submit"], .btn-primary') : null;
        if (submitBtn && typeof submitBtn.focus === "function") {
          submitBtn.focus({ preventScroll: true });
        }
      }
    });
    const target = typeof document !== "undefined" && document.getElementById("main-content-area") || (typeof document !== "undefined" ? document.body : null);
    if (target && typeof MutationObserver === "function") {
      const debouncedInvalidate = debounce(invalidateInputCache, 200);
      const observer = new MutationObserver(debouncedInvalidate);
      observer.observe(target, { childList: true, subtree: true });
    }
    if (typeof window !== "undefined") {
      window.addEventListener("resize", invalidateInputCache, { passive: true });
    }
    InputIndex.getValidInputs = getValidInputs;
  }

  // src/ui/icons.js
  var ICONS = {
    help: {
      size: 12,
      strokeWidth: 2,
      body: '<circle cx="12" cy="12" r="10"/><path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3"/><path d="M12 17h.01"/>'
    },
    list: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M8 6h13"/><path d="M8 12h13"/><path d="M8 18h13"/><path d="M3 6h.01"/><path d="M3 12h.01"/><path d="M3 18h.01"/>'
    },
    bolt: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M13 2 4 14h7l-1 8 9-12h-7z"/>'
    },
    gem: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M6 3h12l4 6-10 13L2 9Z"/><path d="M2 9h20"/><path d="m10 3-2 6 4 13 4-13-2-6"/>'
    },
    tag: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M12.586 2.586A2 2 0 0 0 11.172 2H4a2 2 0 0 0-2 2v7.172a2 2 0 0 0 .586 1.414l8.704 8.704a2.426 2.426 0 0 0 3.42 0l6.58-6.58a2.426 2.426 0 0 0 0-3.42z"/><circle cx="7.5" cy="7.5" r=".5" fill="currentColor"/>'
    },
    layers: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M12.83 2.18a2 2 0 0 0-1.66 0L2.6 6.08a1 1 0 0 0 0 1.83l8.58 3.91a2 2 0 0 0 1.66 0l8.58-3.9a1 1 0 0 0 0-1.83z"/><path d="M2 12a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 12"/><path d="M2 17a1 1 0 0 0 .58.91l8.6 3.91a2 2 0 0 0 1.65 0l8.58-3.9A1 1 0 0 0 22 17"/>'
    },
    star: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M11.525 2.295a.53.53 0 0 1 .95 0l2.31 4.679a2.123 2.123 0 0 0 1.595 1.16l5.166.756a.53.53 0 0 1 .294.904l-3.736 3.638a2.123 2.123 0 0 0-.611 1.878l.882 5.14a.53.53 0 0 1-.771.56l-4.618-2.428a2.122 2.122 0 0 0-1.973 0L6.396 21.01a.53.53 0 0 1-.77-.56l.881-5.139a2.122 2.122 0 0 0-.611-1.879L2.16 9.795a.53.53 0 0 1 .294-.906l5.165-.755a2.122 2.122 0 0 0 1.597-1.16z"/>'
    },
    download: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M12 15V3"/><path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4"/><path d="m7 10 5 5 5-5"/>'
    },
    calendar: {
      size: 12,
      strokeWidth: 2,
      body: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/>'
    },
    pin: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M12 17v5"/><path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z"/>'
    },
    x: {
      size: 11,
      strokeWidth: 2,
      body: '<path d="M18 6 6 18"/><path d="m6 6 12 12"/>'
    },
    chevronUp: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="m18 15-6-6-6 6"/>'
    },
    chevronDown: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="m6 9 6 6 6-6"/>'
    },
    plus: {
      size: 11,
      strokeWidth: 2,
      body: '<path d="M5 12h14"/><path d="M12 5v14"/>'
    },
    gear: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M9.671 4.136a2.34 2.34 0 0 1 4.659 0 2.34 2.34 0 0 0 3.319 1.915 2.34 2.34 0 0 1 2.33 4.033 2.34 2.34 0 0 0 0 3.831 2.34 2.34 0 0 1-2.33 4.033 2.34 2.34 0 0 0-3.319 1.915 2.34 2.34 0 0 1-4.659 0 2.34 2.34 0 0 0-3.32-1.915 2.34 2.34 0 0 1-2.33-4.033 2.34 2.34 0 0 0 0-3.831A2.34 2.34 0 0 1 6.35 6.051a2.34 2.34 0 0 0 3.319-1.915"/><circle cx="12" cy="12" r="3"/>'
    },
    copy: {
      size: 12,
      strokeWidth: 2,
      body: '<rect width="14" height="14" x="8" y="8" rx="2" ry="2"/><path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2"/>'
    },
    tsv: {
      size: 12,
      strokeWidth: 2,
      body: '<rect width="18" height="18" x="3" y="3" rx="2"/><path d="M3 9h18"/><path d="M3 15h18"/><path d="M9 3v18"/>'
    },
    sheets: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="m22 2-7 20-4-9-9-4Z"/><path d="M22 2 11 13"/>'
    },
    bref: {
      size: 12,
      strokeWidth: 2,
      body: '<circle cx="12" cy="12" r="9"/><path d="M8.5 3.5a10.5 10.5 0 0 0 0 17"/><path d="M15.5 3.5a10.5 10.5 0 0 1 0 17"/><path d="M7 7h3M6 10.5h3.5M6 13.5h3.5M7 17h3"/><path d="M14 7h3M14.5 10.5H18M14.5 13.5H18M14 17h3"/>'
    },
    cardladder: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M7 2v20M17 2v20M7 6h10M7 11h10M7 16h10"/>'
    },
    google: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M12 12h8.5A8.5 8.5 0 1 1 17.8 6.2"/><path d="m21 21-4.3-4.3"/>'
    },
    check: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M20 6 9 17l-5-5"/>'
    },
    downloadHierarchy: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M12 12V3"/><path d="m8 8 4 4 4-4"/><path d="M4 16h16"/><path d="M4 16v4"/><path d="M12 16v4"/><path d="M20 16v4"/>'
    },
    search: {
      size: 12,
      strokeWidth: 2,
      body: '<circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/>'
    },
    // Toolbar refresh (schema v4). Older names stay: other modules and stored
    // configs may still reference them.
    toTop: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M5 4h14"/><path d="m7 14 5-5 5 5"/><path d="M12 9v11"/>'
    },
    toBottom: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M5 20h14"/><path d="m7 10 5 5 5-5"/><path d="M12 15V4"/>'
    },
    calYear: {
      size: 12,
      strokeWidth: 2,
      body: '<rect width="18" height="18" x="3" y="4" rx="2" ry="2"/><path d="M16 2v4"/><path d="M8 2v4"/><path d="M3 10h18"/><path d="M8 14h.01M12 14h.01M16 14h.01M8 18h.01M12 18h.01M16 18h.01"/>'
    },
    listCheck: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M11 6h10"/><path d="M11 12h10"/><path d="M11 18h10"/><path d="m3 6 1.5 1.5L7 5"/><path d="m3 12 1.5 1.5L7 11"/><path d="m3 18 1.5 1.5L7 17"/>'
    },
    listPlus: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M11 12H3"/><path d="M16 6H3"/><path d="M16 18H3"/><path d="M18 9v6"/><path d="M21 12h-6"/>'
    },
    fileCsv: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6"/><path d="M12 12v6"/><path d="m9 15 3 3 3-3"/>'
    },
    sitemap: {
      size: 12,
      strokeWidth: 2,
      body: '<rect x="9" y="2" width="6" height="5" rx="1"/><rect x="2" y="17" width="6" height="5" rx="1"/><rect x="9" y="17" width="6" height="5" rx="1"/><rect x="16" y="17" width="6" height="5" rx="1"/><path d="M12 7v10"/><path d="M5 17v-3h14v3"/>'
    },
    bookmarks: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M15 4H6a2 2 0 0 0-2 2v15l5.5-3.5L15 21V6"/><path d="M9 2h9a2 2 0 0 1 2 2v14"/>'
    },
    flag: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z"/><path d="M4 22v-7"/>'
    },
    loader: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>'
    },
    // Hotlink icon library additions. Custom hotlinks pick from
    // HOTLINK_ICON_LIBRARY below.
    link: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/>'
    },
    home: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M15 21v-8a1 1 0 0 0-1-1h-4a1 1 0 0 0-1 1v8"/><path d="M3 10a2 2 0 0 1 .709-1.528l7-5.999a2 2 0 0 1 2.582 0l7 5.999A2 2 0 0 1 21 10v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/>'
    },
    user: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>'
    },
    mail: {
      size: 12,
      strokeWidth: 2,
      body: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-8.97 5.7a1.94 1.94 0 0 1-2.06 0L2 7"/>'
    },
    transactions: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M8 3 4 7l4 4"/><path d="M4 7h16"/><path d="m16 21 4-4-4-4"/><path d="M20 17H4"/>'
    },
    compare: {
      size: 12,
      strokeWidth: 2,
      body: '<circle cx="5" cy="6" r="3"/><path d="M12 6h5a2 2 0 0 1 2 2v7"/><path d="m15 9-3-3 3-3"/><circle cx="19" cy="18" r="3"/><path d="M12 18H7a2 2 0 0 1-2-2V9"/><path d="m9 15 3 3-3 3"/>'
    },
    package: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M11 21.73a2 2 0 0 0 2 0l7-4A2 2 0 0 0 21 16V8a2 2 0 0 0-1-1.73l-7-4a2 2 0 0 0-2 0l-7 4A2 2 0 0 0 3 8v8a2 2 0 0 0 1 1.73z"/><path d="M12 22V12"/><path d="m3.3 7 8.7 5 8.7-5"/><path d="m7.5 4.27 9 5.15"/>'
    },
    dollar: {
      size: 12,
      strokeWidth: 2,
      body: '<circle cx="12" cy="12" r="10"/><path d="M16 8h-6a2 2 0 1 0 0 4h4a2 2 0 1 1 0 4H8"/><path d="M12 18V6"/>'
    },
    chart: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M3 3v16a2 2 0 0 0 2 2h16"/><path d="M18 17V9"/><path d="M13 17V5"/><path d="M8 17v-3"/>'
    },
    heart: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M19 14c1.49-1.46 3-3.21 3-5.5A5.5 5.5 0 0 0 16.5 3c-1.76 0-3 .5-4.5 2-1.5-1.5-2.74-2-4.5-2A5.5 5.5 0 0 0 2 8.5c0 2.3 1.5 4.05 3 5.5l7 7Z"/>'
    }
  };
  var HOTLINK_ICON_LIBRARY = Object.freeze([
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
    { name: "toBottom", label: "To Bottom" }
  ].map(Object.freeze));
  var DEFAULT_HOTLINK_ICON = "bookmarks";
  var HOTLINK_URL_ICONS = Object.freeze([
    [/TradeMatching/i, "compare"],
    [/Transaction/i, "transactions"],
    [/Message|Mail/i, "mail"],
    [/Profile|Member/i, "user"],
    [/Price|ForSale|Sale/i, "dollar"],
    [/WantList/i, "star"],
    [/Search/i, "search"]
  ]);
  function resolveHotlinkIcon(hotlink, builtinDefault = null) {
    const stored = hotlink?.icon;
    if (typeof stored === "string" && Object.hasOwn(ICONS, stored)) return stored;
    if (builtinDefault && Object.hasOwn(ICONS, builtinDefault)) return builtinDefault;
    const url = typeof hotlink?.url === "string" ? hotlink.url : "";
    const match = HOTLINK_URL_ICONS.find(([pattern]) => pattern.test(url));
    return match ? match[1] : DEFAULT_HOTLINK_ICON;
  }
  var SPRITE_ID = "sctk-icon-sprite";
  var symbolId = (name) => `tk-i-${name}`;
  function buildSprite() {
    const symbols = Object.entries(ICONS).map(
      ([name, { strokeWidth, body }]) => `<symbol id="${symbolId(name)}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${strokeWidth}" style="stroke-width: var(--tk-icon-stroke, ${strokeWidth})" stroke-linecap="round" stroke-linejoin="round">${body}</symbol>`
    ).join("");
    return `<svg id="${SPRITE_ID}" aria-hidden="true" style="position:absolute;width:0;height:0;overflow:hidden">${symbols}</svg>`;
  }
  function installIconSprite() {
    const existing = document.getElementById(SPRITE_ID);
    if (existing) existing.remove();
    const holder = document.createElement("div");
    holder.innerHTML = buildSprite();
    document.body.prepend(holder.firstChild);
  }
  function icon(name) {
    const def = ICONS[name];
    if (!def) return "";
    return `<svg class="tk-icon tk-icon-${name}" width="${def.size}" height="${def.size}" aria-hidden="true"><use href="#${symbolId(name)}"/></svg>`;
  }

  // src/ui/helpTip.js
  var GAP = 6;
  var EDGE = 8;
  var LEAVE_DELAY_MS = 200;
  function helpTipMarkup({ id, label, body }) {
    return `<button type="button" id="${id}" class="tk-help-btn" aria-label="${label}" aria-expanded="false" popovertarget="${id}-tip" popovertargetaction="show">${icon("help")}</button>
    <div id="${id}-tip" class="tk-help-tip" role="tooltip" popover="auto">${body}</div>`;
  }
  function initHelpTip(root, id) {
    const button = root.querySelector(`#${id}`);
    const tip = root.querySelector(`#${id}-tip`);
    if (!button || !tip) return;
    const doc = root.ownerDocument;
    const win = doc.defaultView || window;
    const native = typeof tip.showPopover === "function";
    if (!native) tip.hidden = true;
    let open = false;
    let pinned = false;
    let timer = null;
    const place2 = () => {
      const anchor = button.getBoundingClientRect();
      const box = tip.getBoundingClientRect();
      const viewportW = doc.documentElement.clientWidth || win.innerWidth;
      const left = Math.max(EDGE, Math.min(anchor.left, viewportW - box.width - EDGE));
      const below = anchor.bottom + GAP;
      const above = anchor.top - GAP - box.height;
      const top = below + box.height > win.innerHeight - EDGE && above >= EDGE ? above : below;
      Object.assign(tip.style, { inset: "auto", margin: "0", left: `${left}px`, top: `${top}px` });
    };
    const onScroll = (e) => {
      if (e.target !== tip) hide2();
    };
    const onKeydown = (e) => {
      if (e.key === "Escape") hide2();
    };
    const setOpen = (next) => {
      if (open === next) return;
      open = next;
      if (!next) pinned = false;
      button.setAttribute("aria-expanded", String(next));
      const method = next ? "addEventListener" : "removeEventListener";
      win[method]("scroll", onScroll, { capture: true, passive: true });
      doc[method]("keydown", onKeydown);
      if (next) place2();
    };
    function show2() {
      clearTimeout(timer);
      if (open) return;
      if (native) tip.showPopover();
      else tip.hidden = false;
      setOpen(true);
    }
    function hide2() {
      clearTimeout(timer);
      if (!open) return;
      if (native) tip.hidePopover();
      else tip.hidden = true;
      setOpen(false);
    }
    const hideSoon = () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        if (!pinned) hide2();
      }, LEAVE_DELAY_MS);
    };
    const byMouse = (fn) => (e) => {
      if (e.pointerType !== "touch") fn();
    };
    [button, tip].forEach((el3) => {
      el3.addEventListener("pointerenter", byMouse(show2));
      el3.addEventListener("pointerleave", byMouse(hideSoon));
    });
    button.addEventListener("focus", show2);
    button.addEventListener("blur", () => {
      if (!pinned) hideSoon();
    });
    button.addEventListener("click", () => {
      show2();
      pinned = true;
    });
    tip.addEventListener("toggle", (e) => setOpen(e.newState === "open"));
  }

  // src/core/sid.js
  function extractSid(url) {
    if (!url) return null;
    const str = String(url);
    const match = str.match(/(?:sid|setid)[=/](\d+)/i) || str.match(/\/(?:page\/s|s)\/id\/(\d+)/i);
    return match ? match[1] : null;
  }
  function extractParentSid(doc = document, currentSid = null) {
    if (!doc || typeof doc.querySelector !== "function") return null;
    const getHref = (el3) => (el3 ? el3.getAttribute ? el3.getAttribute("href") || el3.href : el3.href : "") || "";
    const isToolkitEl = (el3) => !!(el3 && el3.closest && el3.closest("#sctk-toolbar, [data-sctk], .sctk-element, .tk-dropdown, .tk-pin-item, .tk-injected-badge-group"));
    const candidateAnchors = Array.from(
      doc.querySelectorAll(
        '.menu-linksV a, .menu-listV a, #offcanvas a, #content a[href*="ViewSet.cfm/sid/"], a[href*="ViewSet.cfm/sid/"]'
      )
    ).filter((a) => !isToolkitEl(a));
    const overviewLink = candidateAnchors.find((a) => {
      const text = (a.textContent || "").trim().toLowerCase();
      const href = getHref(a).toLowerCase();
      return text.includes("overview") && (href.includes("viewset.cfm/sid/") || href.includes("viewset.cfm?sid="));
    });
    if (overviewLink) {
      const sid = extractSid(getHref(overviewLink));
      if (sid && sid !== currentSid) return sid;
    }
    const menuAnchors = Array.from(
      doc.querySelectorAll(".menu-linksV a, .menu-listV a, #offcanvas a")
    ).filter((a) => !isToolkitEl(a));
    for (const link of menuAnchors) {
      const sid = extractSid(getHref(link));
      if (sid && sid !== currentSid) return sid;
    }
    const breadcrumbLinks = Array.from(
      doc.querySelectorAll(
        '.breadcrumb a[href*="/sid/"], .breadcrumb a[href*="sid="], ol.breadcrumb a[href*="/sid/"], ul.breadcrumb a[href*="/sid/"], nav a[href*="/sid/"]'
      )
    ).filter((a) => !isToolkitEl(a));
    for (const link of breadcrumbLinks) {
      const sid = extractSid(getHref(link));
      if (sid && sid !== currentSid) return sid;
    }
    const headerLink = doc.querySelector(
      '#setname-content h1 a[href*="/sid/"], #main-content-area h1 a[href*="/sid/"]'
    );
    if (headerLink && !isToolkitEl(headerLink)) {
      const sid = extractSid(getHref(headerLink));
      if (sid && sid !== currentSid) return sid;
    }
    return null;
  }

  // src/core/routes.js
  var path = () => window.location.pathname.toLowerCase();
  var SET_PAGE_PREDICATES = [
    "isChecklist",
    "isViewSet",
    "isViewAll",
    "isInserts",
    "isForSaleTrade",
    "isWantlist",
    "isAddMultiples"
  ];
  function transactionMode(doc = document) {
    const params = new URLSearchParams((doc.location?.search || "").toLowerCase());
    return params.get("mode") || "";
  }
  function resolveTransactionId(doc = document) {
    const params = new URLSearchParams((doc.location?.search || "").toLowerCase());
    const id = params.get("transactionid") || doc.querySelector('input[name="TransactionID"]')?.value;
    return /^\d+$/.test(id || "") ? id : null;
  }
  var Routes = {
    isTransactions: () => path().includes("/yourtransactions.cfm"),
    // EditItems1 is the signed-in member's side of a trade, EditItems2 the partner's.
    isTransactionEditItems: () => Routes.isTransactions() && /^edititems[12]$/.test(transactionMode(window)),
    isTransactionRemoveItems: () => Routes.isTransactions() && transactionMode(window) === "removeitems",
    // "Proposed" is the list tab; "Propose" (no d) is the Create form.
    isTransactionProposed: () => Routes.isTransactions() && transactionMode(window) === "proposed",
    isTransactionOffers: () => Routes.isTransactions() && transactionMode(window) === "offers",
    isMemberFeedbackAdd: () => path().includes("/memberfeedback.cfm") && transactionMode(window) === "add",
    isCollection: () => path().includes("collection") && !path().includes("addmultiples") && !path().includes("printyourcollection") && !window.location.search.toLowerCase().includes("mode=print"),
    isCollectionBrowse: () => path().includes("collectionbrowse.cfm") && !path().includes("collectionbrowsep.cfm") && !path().includes("collectionbrowset.cfm"),
    isCollectionBrowseP: () => path().includes("collectionbrowsep.cfm"),
    isCollectionBrowseT: () => path().includes("collectionbrowset.cfm"),
    isPlayerCollection: () => path().includes("/person") && window.location.search.toLowerCase().includes("collection"),
    isPlayerPage: () => path().includes("/person.cfm"),
    isCardPage: () => path().includes("/viewcard.cfm"),
    isChecklist: () => path().includes("/checklist.cfm"),
    isViewSet: () => path().includes("/viewset.cfm"),
    isInserts: () => path().includes("/inserts.cfm"),
    isPrintPDF: () => path().includes("/print.cfm") || path().includes("printyourcollectionpdf.cfm") || path().includes("printyourcollection") || path().includes("collection") && window.location.search.toLowerCase().includes("mode=print"),
    isViewAll: () => path().includes("/viewall.cfm") || path().includes("/inserts.cfm"),
    isViewAllSets: () => (path().includes("/viewall.cfm") || path().includes("/viewallc.cfm")) && path().includes("/sp/") && path().includes("/year/"),
    isForSaleTrade: () => path().includes("/viewcollectionforsaletrade.cfm"),
    isWantlist: () => path().includes("/viewcollectionwantlist.cfm"),
    isAddMultiples: () => path().includes("/collectionaddmultiples") || path().includes("/collectionaddm"),
    /**
     * True on any page scoped to one set. Composed from the individual
     * predicates rather than re-listing the same seven path fragments, so adding
     * a set-scoped route cannot leave this out of date.
     */
    isSetPage: () => SET_PAGE_PREDICATES.some((key) => Routes[key]()) || !!extractSid(typeof window !== "undefined" ? window.location.href : ""),
    hasPagination: (root = document) => !path().includes("addmultiples") && (!!root.querySelector(".pagination") || Routes.isSetPage() || Routes.isCollection() || Routes.isPlayerCollection())
  };

  // src/core/selectors.js
  var SELECTOR_REGISTRY = {
    checklist: {
      scopes: ["#main-content-area", "#content"],
      dataRows: 'a[href*="ViewCard" i], a[href*="Checklist" i], a[href*="ViewSet" i], a[href*="/sid/" i], a[href*="ViewAll" i], a[href*="ViewAllC" i], a[href*="Person" i], a[href*="Team" i], input, select',
      // Elements that can be a listing. The rows decide whether one is.
      listings: "table, ul, ol",
      // A lone row still counts as a listing when it links to a card or a set.
      itemLinks: 'a[href*="ViewCard" i], a[href*="Checklist" i], a[href*="ViewSet" i], a[href*="/sid/" i]',
      // Content that belongs to the row above it: expanded copies, variations.
      detailRows: '[id^="hideDiv"], .collapse',
      chrome: ".col-md-3, .col-md-4, nav, .breadcrumb, .navbar, #topnav, #sctk-toolbar, .menu-linksV, .list-unstyled, .set-wrapper, .set-dropdown, #setDropdown, #setList, .offcanvas, .dropdown-menu, .dropdown, .modal, .btn-group, .nav, .pagination, #collapseSets"
    },
    setDropdown: {
      wrapper: "#setWrapper",
      dropdown: "#setDropdown",
      search: "#setSearch",
      list: "#setList"
    },
    setLinks: [
      'a[href*="ViewSet" i]',
      'a[href*="CollectionSummary" i]',
      'a[href*="Checklist" i]',
      'a[href*="sid=" i]',
      'a[href*="/sid/" i]'
    ]
  };

  // src/net/googleSheets.js
  function sanitizeSheetId(inputStr) {
    if (!inputStr || typeof inputStr !== "string") return "";
    const trimmed = inputStr.trim().replace(/^['"]|['"]$/g, "");
    if (!trimmed) return "";
    const urlMatch = trimmed.match(/\/d\/([a-zA-Z0-9_-]{25,})/i);
    if (urlMatch && urlMatch[1]) {
      return urlMatch[1];
    }
    const cleanMatch = trimmed.match(/^(?:\/)?([a-zA-Z0-9_-]{25,})(?:\/|\?|#|$)/);
    if (cleanMatch && cleanMatch[1]) {
      return cleanMatch[1];
    }
    return trimmed.replace(/^\//, "");
  }
  async function sendToGoogleSheet({ sheetId, worksheet, tsvLine, webAppUrl }) {
    const cleanSheetId = sanitizeSheetId(sheetId);
    const targetWorksheet = (worksheet || "Singles & Lots").trim();
    const endpoint = (webAppUrl || "").trim();
    if (!cleanSheetId) {
      const err = "Google Sheet ID is not configured or is invalid.";
      Log(err, "error", "client");
      return { success: false, message: err };
    }
    if (!endpoint) {
      const err = "Google Apps Script Web App URL is not configured.";
      Log(err, "error", "client");
      return { success: false, message: err };
    }
    if (!tsvLine) {
      const err = "No TSV data provided to send.";
      Log(err, "error", "client");
      return { success: false, message: err };
    }
    const values = tsvLine.split("	");
    if (values.length === 8) {
      values.push("1");
    }
    const payload = {
      sheetId: cleanSheetId,
      worksheet: targetWorksheet,
      values,
      rawTsv: tsvLine,
      targetCol: 9
      // Explicitly target column I (column 9)
    };
    Log(
      `Sending row (${values.length} fields) to Google Sheet '${cleanSheetId}' worksheet '${targetWorksheet}' via Web App...`,
      "info",
      "network"
    );
    try {
      const response = await fetch(endpoint, {
        method: "POST",
        headers: {
          "Content-Type": "text/plain;charset=utf-8"
        },
        body: JSON.stringify(payload)
      });
      if (!response.ok) {
        const err = `HTTP ${response.status} ${response.statusText} from Google Apps Script Web App.`;
        Log(err, "error", "network");
        return { success: false, message: err };
      }
      const resData = await response.json();
      if (resData.status === "success") {
        const row = resData.row;
        const colLetter = resData.colLetter || "I";
        const cellRef = resData.cellRef || `${colLetter}${row}`;
        const fallbackUrl = `https://docs.google.com/spreadsheets/d/${cleanSheetId}/edit#range=${cellRef}`;
        const sheetUrl = resData.sheetUrl || fallbackUrl;
        const msg = `Successfully pasted row into '${targetWorksheet}' at cell ${cellRef}`;
        Log(msg, "info", "network");
        return {
          success: true,
          message: msg,
          row,
          colLetter,
          cellRef,
          sheetUrl
        };
      } else {
        const err = resData.message || "Unknown error returned from Google Apps Script Web App.";
        Log(`Google Apps Script error: ${err}`, "error", "network");
        return { success: false, message: err };
      }
    } catch (error) {
      const err = `Failed to send row to Google Sheet: ${error.message}`;
      Log(err, "error", "network");
      return { success: false, message: err };
    }
  }

  // src/ui/toast.js
  var TOAST_VARIANTS = {
    info: "var(--tk-teal)",
    success: "var(--tk-green)",
    warn: "var(--tk-accent)",
    error: "var(--tk-red)",
    progress: "var(--tk-blue)",
    muted: "var(--tk-text-muted)"
  };
  var STACK_LIMIT = 4;
  function containerFor(location) {
    const id = `tk-toast-container-${location}`;
    let container = document.getElementById(id);
    if (!container) {
      container = document.createElement("div");
      container.id = id;
      container.className = `tk-toast-container tk-toast-${location}`;
      container.setAttribute("aria-live", "polite");
      container.setAttribute("role", "status");
      document.body.appendChild(container);
    }
    return container;
  }
  function showToast({
    message = "",
    variant = "info",
    location = "bottom-right",
    duration = Config.global.toastDurationMs,
    accent
  } = {}) {
    const container = containerFor(location);
    const toasts = Array.from(container.querySelectorAll(".tk-toast-message"));
    const stackLimit = Config.global?.toastStackLimit ?? STACK_LIMIT;
    while (toasts.length >= stackLimit) {
      const oldest = toasts.shift();
      oldest.remove();
    }
    const toast = document.createElement("div");
    toast.className = "tk-toast-message";
    toast.style.borderLeftColor = accent ?? TOAST_VARIANTS[variant] ?? TOAST_VARIANTS.info;
    toast.innerHTML = message;
    const widget = container.querySelector(".sctk-qty-counter");
    if (widget) {
      container.insertBefore(toast, widget);
    } else {
      container.appendChild(toast);
    }
    setTimeout(() => toast.classList.add("tk-toast-show"), 10);
    if (duration !== Infinity) scheduleDismiss(toast, container, duration);
    return toast;
  }
  function scheduleDismiss(toast, container, delay) {
    setTimeout(() => {
      toast.classList.remove("tk-toast-show");
      setTimeout(() => {
        toast.remove();
        if (container.children.length === 0) container.remove();
      }, 300);
    }, delay);
  }
  function showProgressToast({ title = "Working", onCancel = null } = {}) {
    const toast = showToast({ variant: "progress", duration: Infinity, message: "" });
    const heading = document.createElement("b");
    heading.textContent = title;
    const detail = document.createElement("div");
    detail.className = "tk-toast-detail";
    toast.append(heading, detail);
    if (onCancel) {
      const cancel = document.createElement("button");
      cancel.type = "button";
      cancel.className = "tk-toast-cancel";
      cancel.textContent = "Cancel";
      cancel.addEventListener("click", () => {
        cancel.disabled = true;
        onCancel();
      });
      toast.appendChild(cancel);
    }
    return {
      update: (message) => {
        detail.textContent = message;
      },
      finish: (message, variant = "success") => {
        detail.textContent = message;
        toast.querySelector(".tk-toast-cancel")?.remove();
        toast.style.borderLeftColor = TOAST_VARIANTS[variant] ?? TOAST_VARIANTS.info;
        scheduleDismiss(toast, toast.parentElement, Config.global.toastDurationMs);
      }
    };
  }

  // src/data/csv.js
  function escapeField(value) {
    return Utils.escape.csv(value);
  }
  function buildRow(fields) {
    return fields.map(Utils.escape.csv).join(",");
  }
  function toCSV(rows) {
    return rows.map(buildRow).join("\n");
  }
  function download(csvContent, filename) {
    const bom = new Uint8Array([239, 187, 191]);
    const blob = new Blob([bom, csvContent], { type: "text/csv;charset=utf-8;" });
    const link = document.createElement("a");
    const url = URL.createObjectURL(blob);
    link.setAttribute("href", url);
    link.setAttribute("download", filename);
    link.style.visibility = "hidden";
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  }
  var CSV = { escapeField, buildRow, toCSV, download };

  // src/data/filename.js
  function sanitizeSegment(str) {
    return String(str || "").replace(/[^a-z0-9]+/gi, "_").replace(/^_+|_+$/g, "");
  }
  function compactSegment(str) {
    return String(str || "").replace(/[^a-z0-9]/gi, "");
  }
  function underscoreSegment(str) {
    return String(str || "").replace(/[^a-z0-9]/gi, "_");
  }
  var EXPORT_KIND_SUFFIX = {
    checklist: "_Checklist",
    forSale: "_ForSale",
    wantlist: "_Wantlist",
    addMultiples: "_AddMultiples"
  };
  function buildExportFilename({
    year = "",
    baseSet = "",
    setName = "",
    fallbackLabel = "",
    kind = "checklist"
  } = {}) {
    const cleanYear = year || Utils.extractYear(fallbackLabel) || "";
    const cleanBaseSet = sanitizeSegment(baseSet);
    const cleanSubSet = setName ? `_${compactSegment(setName)}` : "";
    const suffix = EXPORT_KIND_SUFFIX[kind] ?? EXPORT_KIND_SUFFIX.checklist;
    return cleanYear ? `${cleanYear}_${cleanBaseSet}${cleanSubSet}${suffix}.csv` : `${cleanBaseSet}${cleanSubSet}${suffix}.csv`;
  }
  function formatDateYYYYMMDD(date = /* @__PURE__ */ new Date()) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    return `${yyyy}${mm}${dd}`;
  }
  function buildSettingsExportFilename(date = /* @__PURE__ */ new Date()) {
    return `sctoolkit-settings-${formatDateYYYYMMDD(date)}.xml`;
  }
  function buildPrintCollectionFilename({
    includePrice = false,
    part = null,
    date = /* @__PURE__ */ new Date()
  } = {}) {
    const dateStr = formatDateYYYYMMDD(date);
    const priceSuffix = includePrice ? "WithPrice" : "";
    const pageSegment = part ? `Page${part}` : "Full";
    return `${dateStr}_TCDBCollection${pageSegment}${priceSuffix}.csv`;
  }

  // src/data/checklistParser.js
  var CHECKLIST_HEADER = [
    "Year",
    "Base Set",
    "Set Name",
    "Card No",
    "Subject",
    "Tags",
    "Print Run",
    "Team",
    "Variations"
  ];
  var NAME_SUFFIX = /^(Jr\.?|Sr\.?|II|III|IV|V)$/i;
  var PRINT_RUN = /^SN\d+$/i;
  var KNOWN_TAGS = /* @__PURE__ */ new Set([
    "RC",
    "AU",
    "AUTO",
    "MEM",
    "MEMO",
    "FS",
    "DP",
    "SP",
    "SSP",
    "VAR",
    "ERR",
    "UER",
    "COR",
    "SN",
    "HL",
    "CL",
    "TL",
    "LL",
    "ROY",
    "MVP",
    "HOF",
    "AS",
    "CY",
    "SH",
    "CO",
    "MGR",
    "TC",
    "FC",
    "1ST",
    "RET",
    "DK",
    "IN",
    "PR",
    "BC",
    "NNO",
    "PUP",
    "IA",
    "ASG",
    "GL",
    "MG",
    "FF",
    "AL",
    "NL",
    "TR",
    "FB",
    "BB",
    "BK",
    "HK",
    "PAR",
    "INS",
    "REF",
    "FOIL",
    "EXCH",
    "RED",
    "PROMO"
  ]);
  function isTagToken(token) {
    if (!token || token.includes(".")) return false;
    if (/[a-z]/.test(token)) return false;
    if (NAME_SUFFIX.test(token)) return false;
    const upper = token.toUpperCase();
    if (KNOWN_TAGS.has(upper)) return true;
    return /^[A-Z0-9]{1,3}$/.test(upper);
  }
  var CAPTION_TAGS = ["VAR", "ERR", "UER", "COR"];
  var CAPTION_SEGMENT = new RegExp(`^(${CAPTION_TAGS.join("|")}):\\s*`, "i");
  var DESCRIBABLE_TAG = new RegExp(`^(${CAPTION_TAGS.join("|")})$`, "i");
  var TAG_CELL = /^[A-Z0-9]{1,6}(\s*,\s*[A-Z0-9]{1,6})*$/;
  var VARIATION_CARD_NO = /\d+[a-z]$/i;
  var norm = (node) => node ? node.textContent.replace(/\s+/g, " ").trim() : "";
  function parseSubjectCell(rawSubject, caption = {}) {
    const tokens = String(rawSubject || "").split(" ");
    const subjectParts = [];
    let tagParts = [];
    let printRun = "";
    let foundNonTag = false;
    for (let i = tokens.length - 1; i >= 0; i--) {
      const token = tokens[i].trim();
      if (!token) continue;
      const cleanToken = token.replace(/,/g, "").trim();
      if (!foundNonTag && PRINT_RUN.test(cleanToken)) {
        printRun = cleanToken.replace(/^SN/i, "");
      } else if (!foundNonTag && NAME_SUFFIX.test(cleanToken)) {
        foundNonTag = true;
        subjectParts.unshift(token);
      } else if (!foundNonTag && isTagToken(cleanToken)) {
        tagParts.unshift(cleanToken);
      } else {
        foundNonTag = true;
        subjectParts.unshift(token);
      }
    }
    (caption.extraTags ?? []).forEach((tag) => {
      if (!tagParts.some((t) => t.toUpperCase() === tag.toUpperCase())) tagParts.push(tag);
    });
    tagParts = mergeCaption(tagParts, caption);
    return {
      subject: subjectParts.join(" ").replace(/,\s*$/, "").trim(),
      tags: tagParts.join(", "),
      printRun
    };
  }
  function parseCaptionSegments(raw) {
    const text = String(raw || "").replace(/\s+/g, " ").trim();
    if (!text) return [];
    const segments = [];
    text.split(";").forEach((piece) => {
      const part = piece.trim();
      if (!part) return;
      const match = part.match(CAPTION_SEGMENT);
      if (match) {
        segments.push({ tag: match[1].toUpperCase(), desc: part.slice(match[0].length).trim() });
      } else if (segments.length > 0) {
        segments[segments.length - 1].desc += `; ${part}`;
      } else {
        segments.push({ tag: null, desc: part });
      }
    });
    return segments.filter((s) => s.desc !== "" || s.tag);
  }
  function mergeCaption(tagParts, caption) {
    const segments = caption.segments ?? [];
    if (segments.length === 0) return tagParts;
    let tags = [...tagParts];
    segments.forEach(({ tag, desc }) => {
      if (!desc) return;
      if (tag) {
        const at = tags.findIndex((t) => t.toUpperCase() === tag);
        if (at >= 0) tags[at] = `${tag} (${desc})`;
        else tags.push(`${tag} (${desc})`);
        return;
      }
      const attached = tags.some((t) => DESCRIBABLE_TAG.test(t));
      if (!attached && !caption.variantCardNo) return;
      tags = tags.map((t) => DESCRIBABLE_TAG.test(t) ? `${t} (${desc})` : t);
      if (!tags.some((t) => t.includes(desc))) tags.push(`VAR (${desc})`);
    });
    return tags;
  }
  function findSubjectCell(row, cardNoLink) {
    const personLink = row.querySelector('a[href*="Person.cfm"]');
    if (personLink) return personLink.closest("td");
    const cardTd = cardNoLink.closest("td");
    let cell = cardTd ? cardTd.nextElementSibling : null;
    while (cell && !cell.textContent.trim()) {
      cell = cell.nextElementSibling;
    }
    return cell;
  }
  function parseChecklistRow(row) {
    const cardLinks = Array.from(row.querySelectorAll('a[href*="ViewCard.cfm"]'));
    const cardNoLink = cardLinks.find((a) => a.textContent.trim().length > 0);
    if (!cardNoLink) return null;
    const teamLink = row.querySelector('a[href*="Team.cfm"]');
    const subjectTd = findSubjectCell(row, cardNoLink);
    const cardNo = cardNoLink.textContent.trim();
    let rawSubject = "";
    let segments = [];
    if (subjectTd) {
      const figcaptionEl = subjectTd.querySelector("figcaption, .figure-caption");
      if (figcaptionEl) segments = parseCaptionSegments(norm(figcaptionEl));
      const cloneTd = subjectTd.cloneNode(true);
      cloneTd.querySelectorAll("figcaption, .figure-caption").forEach((el3) => el3.remove());
      rawSubject = norm(cloneTd);
    }
    const variations = parseVariationPanel(row);
    const panelTags = [...new Set(variations.flatMap((v) => v.tags))];
    const { subject, tags, printRun } = parseSubjectCell(rawSubject, {
      segments,
      variantCardNo: VARIATION_CARD_NO.test(cardNo),
      extraTags: panelTags
    });
    return {
      cardNo,
      subject,
      tags,
      printRun,
      team: teamLink ? teamLink.textContent.trim() : "",
      variations: variations.map((v) => v.desc).filter(Boolean).join(" | ")
    };
  }
  function parseVariationPanel(row) {
    const toggle = row.querySelector('a[aria-controls], [data-bs-toggle="collapse"][aria-controls]');
    const panelId = toggle?.getAttribute("aria-controls");
    if (!panelId) return [];
    const panel2 = row.ownerDocument.getElementById(panelId);
    if (!panel2) return [];
    return Array.from(panel2.querySelectorAll("tr")).map((tr) => {
      const cells = Array.from(tr.querySelectorAll("td")).map((td) => norm(td)).filter((text) => text !== "" && text !== " ");
      const tags = [];
      const description = [];
      cells.forEach((text) => {
        if (TAG_CELL.test(text)) tags.push(...text.split(",").map((t) => t.trim()));
        else description.push(text);
      });
      return { tags, desc: description.join(" ") };
    }).filter((v) => v.tags.length > 0 || v.desc !== "");
  }
  function parseSetIdentity(doc) {
    let year = "";
    let baseSet = "";
    let setName = "";
    const setnameContent = doc.getElementById("setname-content");
    if (setnameContent) {
      const h1 = setnameContent.querySelector("h1");
      if (h1) {
        const h1Text = norm(h1).replace(/\s*-\s*Cards$/i, "").trim();
        const yearStr = Utils.extractYear(h1Text);
        if (yearStr && h1Text.startsWith(yearStr)) {
          year = yearStr;
          baseSet = h1Text.slice(yearStr.length).trim();
        } else {
          baseSet = h1Text;
        }
      }
      const h3 = setnameContent.querySelector("h3");
      if (h3) setName = norm(h3);
    }
    return { year, baseSet, setName };
  }
  function parseTotalPages(doc) {
    let totalPages = 1;
    doc.querySelectorAll('.pagination a[href*="PageIndex="]').forEach((link) => {
      const href = link.getAttribute("href") || "";
      const pMatch = href.match(/PageIndex=(\d+)/i);
      if (pMatch) {
        const pNum = parseInt(pMatch[1], 10);
        if (pNum > totalPages) totalPages = pNum;
      }
    });
    return totalPages;
  }
  function parseChecklistDocument(doc) {
    const identity = parseSetIdentity(doc);
    const totalPages = parseTotalPages(doc);
    const rows = [];
    const mainContent = doc.getElementById("main-content-area");
    if (mainContent) {
      const tables = Array.from(mainContent.querySelectorAll("table")).filter((tbl) => {
        if (tbl.closest(".col-md-3, .col-md-4, nav, .navbar, #topnav, .ad-container, .banner-ad")) return false;
        if (tbl.classList.contains("checklist-table") || tbl.classList.contains("table-striped")) return true;
        return tbl.querySelector('a[href*="ViewCard.cfm"]') !== null;
      });
      tables.forEach((tbl) => {
        tbl.querySelectorAll("tr").forEach((row) => {
          const parsed = parseChecklistRow(row);
          if (parsed) rows.push(parsed);
        });
      });
    }
    return { ...identity, totalPages, rows };
  }
  function toChecklistTable(identity, rows) {
    return [
      CHECKLIST_HEADER,
      ...rows.map((r) => [
        identity.year,
        identity.baseSet,
        identity.setName,
        r.cardNo,
        r.subject,
        r.tags,
        r.printRun,
        r.team,
        r.variations ?? ""
      ])
    ];
  }

  // src/ui/status.js
  var STATUS_STATES = Object.freeze(["ready", "working", "warn", "blocked", "error"]);
  var STATUS_RULES = Object.freeze([
    { state: "blocked", pattern: /^Export blocked\b/i },
    { state: "error", pattern: /^Export (failed|timed out)\b/i },
    { state: "warn", pattern: /^(Pausing|Throttled|Export capped)\b/i },
    { state: "working", pattern: /^(Initializing|Exporting|Loading|Calculating|Assessing|Parsing|Processing|Fetching)\b/i }
  ]);
  function resolveStatusState(text) {
    const value = String(text ?? "");
    const rule = STATUS_RULES.find(({ pattern }) => pattern.test(value));
    return rule ? rule.state : "ready";
  }
  function setStatus(text, tooltipText = "", modulesList = [], state = null) {
    const status = document.getElementById("tk-status");
    if (!status) return;
    if (state !== null && state !== void 0 && !STATUS_STATES.includes(state)) {
      Log(`setStatus: unknown state '${state}' ignored; inferring from text.`, "debug");
    }
    const resolved = STATUS_STATES.includes(state) ? state : resolveStatusState(text);
    const previous = status.dataset.state;
    status.dataset.state = resolved;
    const glyph = resolved === "working" ? icon("loader") : '<span class="tk-status-dot" aria-hidden="true"></span>';
    status.innerHTML = `${glyph}<span class="tk-status-text">${Utils.escape.html(text)}</span>`;
    if (tooltipText) status.title = tooltipText;
    const live = document.getElementById("tk-status-live");
    if (live && resolved !== previous) live.textContent = text;
    const titleEl = document.getElementById("tk-status-popover-title");
    const listEl = document.getElementById("tk-status-popover-list");
    if (titleEl && listEl) {
      const list = Array.isArray(modulesList) && modulesList.length > 0 ? modulesList : [];
      if (list.length > 0) {
        titleEl.textContent = `Active Modules (${list.length})`;
        listEl.innerHTML = list.map((m) => `<li>${Utils.escape.html(m)}</li>`).join("");
      } else {
        titleEl.textContent = "Status Details";
        listEl.innerHTML = `<li>${Utils.escape.html(text)}</li>`;
      }
    }
  }
  function enableAction(id) {
    const btn = document.getElementById(id);
    if (btn) btn.disabled = false;
  }

  // src/net/cache.js
  var CACHE_KEY = "tk_export_cache_v1";
  var MAX_ENTRIES = 20;
  var MAX_ROWS = 2e4;
  function readAll() {
    const raw = getValue(CACHE_KEY, {});
    return raw && typeof raw === "object" ? raw : {};
  }
  function prune(entries, ttlMs2, now) {
    const maxEntries = Config.global?.exportCacheMaxEntries ?? MAX_ENTRIES;
    const live = Object.entries(entries).filter(([, entry]) => entry && typeof entry.ts === "number" && now - entry.ts < ttlMs2).sort(([, a], [, b]) => b.ts - a.ts).slice(0, maxEntries);
    return Object.fromEntries(live);
  }
  var ttlMs = (ttlHours) => ttlHours * 36e5;
  function read(sid, ttlHours, now = Date.now()) {
    if (ttlHours <= 0) return null;
    const entry = readAll()[sid];
    if (!entry || typeof entry.ts !== "number") return null;
    if (now - entry.ts >= ttlMs(ttlHours)) return null;
    return entry.payload;
  }
  function write(sid, payload, ttlHours, now = Date.now()) {
    if (ttlHours <= 0) return false;
    const maxRows = Config.global?.exportCacheMaxRows ?? MAX_ROWS;
    if (payload.rows.length > maxRows) {
      Log(`Export of ${payload.rows.length} rows exceeds the cache limit (${maxRows}) — not cached.`, "debug");
      return false;
    }
    const entries = prune(readAll(), ttlMs(ttlHours), now);
    entries[sid] = { ts: now, payload };
    setValue(CACHE_KEY, prune(entries, ttlMs(ttlHours), now));
    return true;
  }
  function stats(ttlHours, now = Date.now()) {
    const entries = ttlHours > 0 ? prune(readAll(), ttlMs(ttlHours), now) : {};
    const values = Object.values(entries);
    return {
      sets: values.length,
      rows: values.reduce((total, e) => total + (e.payload?.rows?.length ?? 0), 0)
    };
  }
  function clear() {
    setValue(CACHE_KEY, {});
    Log("Export cache cleared.", "info");
  }

  // src/net/blockDetect.js
  var BLOCK_MARKERS = [
    "g-recaptcha",
    "cf-browser-verification",
    "cf-challenge",
    "__cf_chl",
    "challenge-platform",
    "Just a moment",
    "hcaptcha",
    "h-captcha"
  ];
  var DENIAL_HEADINGS = [
    /<title[^>]*>[^<]*\b(access denied|forbidden|blocked|rate limited)\b/i,
    /<h1[^>]*>\s*(access denied|forbidden|blocked|rate limited)\b/i
  ];
  var BLOCK_STATUSES = [401, 403];
  function detectBlock(html) {
    if (!html) return null;
    const marker = BLOCK_MARKERS.find((m) => html.includes(m));
    if (marker) return marker;
    const denial = DENIAL_HEADINGS.find((re) => re.test(html));
    return denial ? "denial page heading" : null;
  }
  function isBlockedStatus(status) {
    return BLOCK_STATUSES.includes(status);
  }

  // src/net/pacing.js
  var PENALTY_STEP_MS = 500;
  var PENALTY_CAP_MS = 8e3;
  var RELIEF_STEP_MS = 100;
  var SAMPLE_WINDOW = 10;
  var SLOW_RESPONSE_MS = 4e3;
  function median(values) {
    if (values.length === 0) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 === 1 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  }
  function nextPenalty(current2, signal) {
    const step = Config.global?.pacingPenaltyStepMs ?? PENALTY_STEP_MS;
    const cap = Config.global?.pacingPenaltyCapMs ?? PENALTY_CAP_MS;
    const relief = Config.global?.pacingReliefStepMs ?? RELIEF_STEP_MS;
    if (signal === "throttled" || signal === "slow") {
      return Math.min(current2 + step, cap);
    }
    return Math.max(current2 - relief, 0);
  }
  var Pacing = {
    penaltyMs: 0,
    /** Latency of the most recent response in ms. */
    lastLatencyMs: 0,
    /** @type {number[]} */
    samples: [],
    reset() {
      Pacing.penaltyMs = 0;
      Pacing.lastLatencyMs = 0;
      Pacing.samples = [];
    },
    /**
     * Record a completed response.
     *
     * @param {number} latencyMs
     * @param {boolean} [throttled] true when the response was an HTTP 429/503
     */
    record(latencyMs, throttled = false) {
      const sampleWindow = Config.global?.pacingSampleWindow ?? SAMPLE_WINDOW;
      Pacing.lastLatencyMs = latencyMs;
      Pacing.samples.push(latencyMs);
      if (Pacing.samples.length > sampleWindow) Pacing.samples.shift();
      const slowThreshold = Config.global?.pacingSlowResponseMs ?? SLOW_RESPONSE_MS;
      const signal = throttled ? "throttled" : median(Pacing.samples) > slowThreshold ? "slow" : "ok";
      Pacing.penaltyMs = nextPenalty(Pacing.penaltyMs, signal);
      return signal;
    },
    /** Raise the penalty without a latency sample, for a signal that is not a response. */
    penalize() {
      Pacing.penaltyMs = nextPenalty(Pacing.penaltyMs, "throttled");
    },
    /** @returns {number} rolling median latency in ms */
    medianLatencyMs: () => median(Pacing.samples),
    /**
     * Human-readable pacing state for the status readout, so a slowdown is
     * visible rather than mysterious.
     *
     * @returns {string} empty when pacing is nominal
     */
    describe: () => Pacing.penaltyMs > 0 ? ` (Pacing +${Pacing.penaltyMs}ms)` : ""
  };

  // src/net/throttle.js
  var LAST_REQUEST_KEY = "tk_last_request_ts";
  var MAX_SLICE_MS = 250;
  function computeSlotWait(lastTs, intervalMs, now) {
    if (!lastTs || lastTs > now) return lastTs > now ? intervalMs : 0;
    const elapsed = now - lastTs;
    return elapsed >= intervalMs ? 0 : intervalMs - elapsed;
  }
  async function waitForSlot(intervalMs, deps = {}) {
    const {
      now = () => Date.now(),
      sleep: sleep2 = (ms) => new Promise((r) => setTimeout(r, ms)),
      read: read2 = () => getValue(LAST_REQUEST_KEY, 0),
      write: write2 = (ts) => setValue(LAST_REQUEST_KEY, ts),
      jitter = deps.jitter ?? (deps.now || deps.sleep ? () => 0 : () => Math.floor(20 + Math.random() * 60))
    } = deps;
    let waited = 0;
    for (; ; ) {
      const current2 = now();
      const wait = computeSlotWait(read2(), intervalMs, current2);
      if (wait === 0) {
        const offset = jitter();
        if (offset > 0) {
          await sleep2(offset);
          waited += offset;
          const recheckNow = now();
          if (computeSlotWait(read2(), intervalMs, recheckNow) > 0) {
            continue;
          }
        }
        const claimTs = now();
        write2(claimTs);
        return waited;
      }
      const maxSlice = Config.global?.throttleMaxSliceMs ?? MAX_SLICE_MS;
      const slice = Math.min(wait, maxSlice);
      await sleep2(slice);
      waited += slice;
    }
  }

  // src/net/fetcher.js
  var THROTTLE_STATUSES = [429, 503];
  var AbortedError = class extends Error {
    /** @param {string} message @param {boolean} byUser */
    constructor(message, byUser) {
      super(message);
      this.name = "AbortedError";
      this.byUser = byUser;
    }
  };
  var BlockedError = class extends Error {
    constructor(message) {
      super(message);
      this.name = "BlockedError";
    }
  };
  var sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
  function currentDelayMs() {
    return EXPORT_CONFIG.baseDelayMs + Pacing.penaltyMs + Math.random() * EXPORT_CONFIG.jitterMaxMs;
  }
  function jitteredDelay() {
    return sleep(currentDelayMs());
  }
  function computeBackoff(attempt, baseMs, capMs) {
    return Math.min(baseMs * Math.pow(2, attempt - 1), capMs);
  }
  function parseRetryAfter(header, now = Date.now()) {
    if (!header) return 0;
    const asSeconds = Number(header);
    if (!Number.isNaN(asSeconds)) {
      return asSeconds > 0 ? asSeconds * 1e3 : 0;
    }
    const asDate = new Date(header).getTime();
    if (Number.isNaN(asDate)) return 0;
    return Math.max(0, asDate - now);
  }
  function interruptibleSleep(ms, signal) {
    if (!signal) return sleep(ms);
    if (signal.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = setTimeout(finish, ms);
      function finish() {
        clearTimeout(timer);
        signal.removeEventListener("abort", finish);
        resolve();
      }
      signal.addEventListener("abort", finish, { once: true });
    });
  }
  async function timedFetch(url, runSignal) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort("timeout"), EXPORT_CONFIG.requestTimeoutMs);
    const forward = () => controller.abort("cancelled");
    if (runSignal) {
      if (runSignal.aborted) throw new AbortedError("Export cancelled.", true);
      runSignal.addEventListener("abort", forward, { once: true });
    }
    const startedAt = Date.now();
    try {
      return await fetch(url, { signal: controller.signal });
    } catch (error) {
      if (error.name === "AbortError") {
        throw runSignal?.aborted ? new AbortedError("Export cancelled.", true) : new AbortedError(
          `Request timed out after ${Math.round(EXPORT_CONFIG.requestTimeoutMs / 1e3)}s for ${Utils.toFullUrl(url)}.`,
          false
        );
      }
      throw error;
    } finally {
      clearTimeout(timeout);
      runSignal?.removeEventListener("abort", forward);
      Pacing.lastLatencyMs = Date.now() - startedAt;
    }
  }
  async function fetchPageWithRetry(fetchUrl, pageIndex, { onStatus = () => {
  }, signal } = {}) {
    const fullUrl = Utils.toFullUrl(fetchUrl);
    let attempt = 0;
    for (; ; ) {
      attempt++;
      if (signal?.aborted) throw new AbortedError("Export cancelled.", true);
      const slotWaitMs = EXPORT_CONFIG.baseDelayMs + Pacing.penaltyMs;
      Log(`Reserving request slot for ${Utils.formatLogUrl(fullUrl)} (base delay ${EXPORT_CONFIG.baseDelayMs}ms, pacing penalty ${Pacing.penaltyMs}ms)...`, "debug", "client");
      await waitForSlot(slotWaitMs);
      let response;
      try {
        response = await timedFetch(fullUrl, signal);
      } catch (error) {
        if (error instanceof AbortedError) throw error;
        if (attempt > EXPORT_CONFIG.maxRetries) {
          throw new Error(
            `Network error fetching page ${pageIndex} (${fullUrl}) after ${attempt - 1} retries: ${error.message}`
          );
        }
        const backoff = computeBackoff(attempt, EXPORT_CONFIG.backoffBaseMs, EXPORT_CONFIG.backoffCapMs);
        Log(`Network error on page ${pageIndex} (${fullUrl}) (attempt ${attempt}): ${error.message}. Retrying in ${backoff}ms.`, "warn", "server");
        await interruptibleSleep(backoff, signal);
        continue;
      }
      if (isBlockedStatus(response.status)) {
        Pacing.penalize();
        throw new BlockedError(`Server refused the request for ${fullUrl} (HTTP ${response.status}).`);
      }
      if (THROTTLE_STATUSES.includes(response.status)) {
        Pacing.record(Pacing.lastLatencyMs ?? 0, true);
        if (attempt > EXPORT_CONFIG.maxRetries) {
          throw new Error(
            `Server rate limit persisted on page ${pageIndex} (${fullUrl}) after ${attempt - 1} retries (HTTP ${response.status}).`
          );
        }
        let backoff = parseRetryAfter(response.headers.get("Retry-After"));
        if (backoff <= 0) {
          backoff = computeBackoff(attempt, EXPORT_CONFIG.backoffBaseMs, EXPORT_CONFIG.backoffCapMs);
        }
        Log(`HTTP ${response.status} rate limit on page ${pageIndex} (${fullUrl}) (attempt ${attempt}). Backing off ${backoff}ms.`, "warn", "server");
        onStatus(`Throttled — Retrying in ${Math.round(backoff / 1e3)}s...`);
        await interruptibleSleep(backoff, signal);
        continue;
      }
      if (!response.ok) {
        throw new Error(`Server returned status HTTP ${response.status} on page ${pageIndex} for ${fullUrl}`);
      }
      Pacing.record(Pacing.lastLatencyMs ?? 0, false);
      return response;
    }
  }

  // src/net/queue.js
  var ExportQueue = {
    queue: [],
    active: false,
    /**
     * @param {string} label human-readable job name, shown in toasts
     * @param {() => Promise<void>} task
     */
    enqueue: (label, task) => {
      ExportQueue.queue.push({ label, task });
      const position = ExportQueue.queue.length;
      if (ExportQueue.active) {
        Log(`[CLIENT] Export job queued behind ${position - 1} pending job(s): '${label}' (Queue position: #${position})`, "info", "client");
        showToast({
          message: `Queued: <b>${Utils.escape.html(label)}</b> (position ${position})`,
          variant: "muted"
        });
        return;
      }
      ExportQueue.processNext();
    },
    processNext: async () => {
      if (ExportQueue.queue.length === 0) {
        ExportQueue.active = false;
        return;
      }
      ExportQueue.active = true;
      const { label, task } = ExportQueue.queue.shift();
      const remaining = ExportQueue.queue.length;
      Log(`[CLIENT] Export job starting: '${label}' (${remaining} job(s) remaining in queue)`, "info", "client");
      try {
        await task();
      } catch (error) {
        Log(`[CLIENT] Export job threw uncaught error for '${label}': ${error.message}`, "error", "client");
      }
      ExportQueue.processNext();
    }
  };

  // src/net/setExport.js
  var CurrentRun = {
    /** @type {AbortController|null} */
    controller: null,
    /** @type {(() => void)|null} set by the toolbar to show/hide its Cancel button */
    onStart: null,
    /** @type {(() => void)|null} */
    onEnd: null
  };
  function cancelCurrentExport() {
    if (!CurrentRun.controller) return false;
    Log("Export cancelled by user.", "info");
    CurrentRun.controller.abort();
    return true;
  }
  function cooldownRemainingMinutes(now = Date.now()) {
    const cooldownMs = (Config.global.exportBlockCooldownMinutes || 0) * 6e4;
    if (cooldownMs <= 0) return 0;
    const lastBlockTs = getValue(BLOCK_TS_KEY, 0);
    if (!lastBlockTs) return 0;
    const elapsed = now - lastBlockTs;
    if (elapsed >= cooldownMs) return 0;
    return Math.ceil((cooldownMs - elapsed) / 6e4);
  }
  function recordBlock(detail, targetUrl = "") {
    setValue(BLOCK_TS_KEY, Date.now());
    const fullUrl = targetUrl ? Utils.toFullUrl(targetUrl) : "";
    const urlLabel = fullUrl ? ` for ${fullUrl}` : "";
    Log(`Anti-scraping block detected${urlLabel} (${detail}). Cooldown started.`, "warn", "server");
  }
  function exportSetCSV(setId, setName) {
    const fullUrl = Utils.toFullUrl(`/Checklist.cfm/sid/${setId}/`);
    Log(`[CLIENT] Checklist CSV Export queued for set ID ${setId} (${setName}) — ${fullUrl}`, "debug", "client");
    ExportQueue.enqueue(setName || `Set ${setId}`, () => runExportSetCSV(setId, setName));
  }
  function downloadResult({ identity, rows }, fallbackLabel) {
    const filename = buildExportFilename({
      year: identity.year,
      baseSet: identity.baseSet,
      setName: identity.setName,
      fallbackLabel,
      kind: "checklist"
    });
    CSV.download(CSV.toCSV(toChecklistTable(identity, rows)), filename);
    return filename;
  }
  async function fetchAllPages(setId, signal, progress) {
    let pageIndex = 1;
    let totalPages = 1;
    let totalDiscoveredPages = 1;
    let identity = { year: "", baseSet: "", setName: "" };
    const rows = [];
    try {
      do {
        if (signal.aborted) throw new AbortedError("Export cancelled.", true);
        if (pageIndex > 1) await jitteredDelay();
        const fetchUrl = `/Checklist.cfm/sid/${setId}/?PageIndex=${pageIndex}`;
        const fullFetchUrl = Utils.toFullUrl(fetchUrl);
        fetchAllPages.lastRequestedUrl = fullFetchUrl;
        const label = `Page ${pageIndex}${totalPages > 1 ? " of " + totalPages : ""}${Pacing.describe()}`;
        setStatus(`Fetching ${label}...`);
        progress?.update(label);
        Log(`HTTP GET Request -> ${fullFetchUrl}`, "info", "server");
        const response = await fetchPageWithRetry(fetchUrl, pageIndex, { onStatus: setStatus, signal });
        const html = await response.text();
        Log(
          `[CLIENT] HTTP ${response.status} response received for ${fullFetchUrl} (${Math.round(html.length / 1024)} KB, latency ${Pacing.lastLatencyMs || 0}ms)`,
          "debug",
          "client"
        );
        const blockMarker = detectBlock(html);
        if (blockMarker) {
          throw new BlockedError(`Challenge page received instead of content (matched '${blockMarker}').`);
        }
        const doc = new DOMParser().parseFromString(html, "text/html");
        const parsed = parseChecklistDocument(doc);
        if (pageIndex === 1) {
          identity = { year: parsed.year, baseSet: parsed.baseSet, setName: parsed.setName };
          totalDiscoveredPages = parsed.totalPages;
          if (totalDiscoveredPages > EXPORT_CONFIG.maxPages) {
            totalPages = EXPORT_CONFIG.maxPages;
            const cappedStatus = `Export Capped at ${EXPORT_CONFIG.maxPages} Pages (Set Has ${totalDiscoveredPages})`;
            setStatus(cappedStatus);
            Log(
              `[CLIENT] Discovered page count (${totalDiscoveredPages}) for ${fullFetchUrl} exceeds safety ceiling (${EXPORT_CONFIG.maxPages}). Capping fetch to ${EXPORT_CONFIG.maxPages} pages.`,
              "warn",
              "client"
            );
            showToast({
              message: `Set has <b>${totalDiscoveredPages}</b> pages, exceeding max limit (${EXPORT_CONFIG.maxPages}). Exporting first ${EXPORT_CONFIG.maxPages} pages only.`,
              variant: "warn"
            });
          } else {
            totalPages = totalDiscoveredPages;
            Log(`[CLIENT] Discovered ${totalPages} total page(s) for set ID ${setId} (${fullFetchUrl})`, "info", "client");
          }
        }
        rows.push(...parsed.rows);
        Log(`[CLIENT] Page ${pageIndex}/${totalPages} parsed successfully for ${fullFetchUrl}. ${parsed.rows.length} rows retrieved (Total accumulated: ${rows.length}).`, "info", "client");
        pageIndex++;
      } while (pageIndex <= totalPages);
    } catch (error) {
      if (error instanceof AbortedError && rows.length > 0) {
        Log(`[CLIENT] Fetch loop aborted. Delivering ${rows.length} partially extracted rows.`, "warn", "client");
        return { identity, rows, totalPages, totalDiscoveredPages, isPartial: true, originalError: error };
      }
      throw error;
    }
    return { identity, rows, totalPages, totalDiscoveredPages };
  }
  async function runExportSetCSV(setId, setName) {
    const fullTargetUrl = Utils.toFullUrl(`/Checklist.cfm/sid/${setId}/`);
    Log(`[CLIENT] Step 1/4: Checking anti-scraping cooldown status for ${fullTargetUrl}...`, "debug", "client");
    const remainingMin = cooldownRemainingMinutes();
    if (remainingMin > 0) {
      Log(`Export refused: anti-scraping cooldown active (${remainingMin} min remaining) for ${fullTargetUrl}.`, "warn", "client");
      setStatus("Export Blocked (Cooldown)");
      showToast({
        message: `Export paused — an anti-scraping block was detected recently. Try again in ~${remainingMin} min, or adjust the cooldown in Settings.`,
        variant: "error"
      });
      return;
    }
    Log(`[CLIENT] Cooldown check passed for ${fullTargetUrl}.`, "debug", "client");
    Log(`[CLIENT] Step 2/4: Checking export cache for ${fullTargetUrl}...`, "debug", "client");
    const ttlHours = Config.global.exportCacheTtlHours;
    const cached = read(setId, ttlHours);
    if (cached) {
      const filename = downloadResult(cached, setName);
      Log(`Export served from cache for ${fullTargetUrl}: ${filename} (${cached.rows.length} rows, 0 network requests).`, "info", "client");
      setStatus("Export Complete (Cached)");
      showToast({
        message: `Exported <b>${cached.rows.length}</b> cards from cache — no requests made.`,
        variant: "success"
      });
      return;
    }
    Log(`[CLIENT] Cache miss for ${fullTargetUrl}. Initializing network fetch...`, "debug", "client");
    Log(`[CLIENT] Step 3/4: Starting checklist fetch for set ID ${setId} (${setName}) at ${fullTargetUrl}...`, "info", "client");
    const controller = new AbortController();
    CurrentRun.controller = controller;
    CurrentRun.onStart?.();
    setStatus(`Fetching ${setName}...`);
    const progress = showProgressToast({
      title: `Exporting ${setName}`,
      onCancel: () => cancelCurrentExport()
    });
    try {
      const result = await fetchAllPages(setId, controller.signal, progress);
      if (result.rows.length === 0) throw new Error(`No valid checklist rows identified within tables at ${fullTargetUrl}.`);
      let label = result.identity.baseSet;
      if (result.identity.setName) label += ` - ${result.identity.setName}`;
      Log(
        `[CLIENT] Step 4/4: Export complete for ${fullTargetUrl}: ${label} (${result.rows.length} cards across ${result.totalPages} page(s), median latency ${Math.round(Pacing.medianLatencyMs())}ms)`,
        "info",
        "client"
      );
      write(setId, result, ttlHours);
      const filename = downloadResult(result, setName);
      Log(`[CLIENT] CSV file generated and download triggered: ${filename} (${result.rows.length} rows).`, "info", "client");
      if (result.isPartial) {
        setStatus("Export Cancelled (Partial Delivered)");
        progress.finish(`Cancelled — ${result.rows.length} cards downloaded.`, "warning");
        return;
      }
      if (result.totalDiscoveredPages > EXPORT_CONFIG.maxPages) {
        const cappedStatus = `Export capped at ${EXPORT_CONFIG.maxPages} pages (Set has ${result.totalDiscoveredPages})`;
        setStatus(cappedStatus);
        progress.finish(`${result.rows.length} cards exported (capped at ${EXPORT_CONFIG.maxPages} pages).`, "warning");
      } else {
        setStatus("Export Complete");
        progress.finish(`${result.rows.length} cards exported.`, "success");
      }
    } catch (error) {
      if (error instanceof BlockedError) {
        const lastUrl = fetchAllPages.lastRequestedUrl || fullTargetUrl;
        recordBlock(error.message, lastUrl);
        progress.finish("Stopped — the site returned a challenge.", "error");
        setStatus("Export Blocked");
      } else if (error instanceof AbortedError) {
        Log(`Export stopped for ${fullTargetUrl}: ${error.message}`, error.byUser ? "info" : "warn", "client");
        progress.finish(error.byUser ? "Cancelled." : "Timed out.", error.byUser ? "muted" : "error");
        setStatus(error.byUser ? "Export Cancelled" : "Export Timed Out");
      } else {
        Log(`CSV Export Failed for ${fullTargetUrl}: ${error.message}`, "error", "client");
        progress.finish(`Failed: ${error.message}`, "error");
        setStatus("Export Failed");
      }
    } finally {
      CurrentRun.controller = null;
      CurrentRun.onEnd?.();
    }
  }

  // src/data/setHierarchyParser.js
  function parseViewAllSets(doc, year) {
    const parentSets = [];
    const h3Elements = doc.querySelectorAll("h3.site");
    h3Elements.forEach((h3) => {
      if (h3.classList.contains("bottomnav") || h3.closest(".bottomnav") || h3.closest("footer") || h3.closest("#footer")) {
        return;
      }
      const categoryName = h3.textContent.trim();
      let next = h3.nextElementSibling;
      while (next && next.tagName !== "UL" && next.tagName !== "H3") {
        next = next.nextElementSibling;
      }
      if (next && next.tagName === "UL") {
        const liElements = next.querySelectorAll("li");
        liElements.forEach((li) => {
          const primaryAnchor = li.querySelector('a[href*="/sid/"]');
          if (!primaryAnchor) return;
          const href = primaryAnchor.getAttribute("href") || "";
          const setId = extractSid(href);
          if (!setId) return;
          let setName = primaryAnchor.textContent.trim();
          const yearRegex = new RegExp(`^${year}\\s+`);
          setName = setName.replace(yearRegex, "").trim();
          const nextEl = li.nextElementSibling;
          const hasHideDiv = !!(nextEl && nextEl.tagName === "DIV" && nextEl.id.startsWith("hideDiv"));
          parentSets.push({
            category: categoryName,
            setId,
            setName,
            hasHideDiv
          });
        });
      }
    });
    return parentSets;
  }
  function parseChildSets(doc) {
    const childSets = [];
    const h3Elements = doc.querySelectorAll("h3.site");
    h3Elements.forEach((h3) => {
      if (h3.classList.contains("bottomnav") || h3.closest(".bottomnav") || h3.closest("footer") || h3.closest("#footer")) {
        return;
      }
      const categoryName = h3.textContent.trim().replace(/\s*\(\d+\)$/, "");
      if (categoryName.toLowerCase() === "inserts") {
        return;
      }
      const insideTable = h3.closest("table");
      const startElement = insideTable || h3;
      let next = startElement.nextElementSibling;
      let table = null;
      while (next) {
        if (next.tagName === "TABLE") {
          table = next;
          break;
        }
        if (next.querySelector("h3.site") || next.tagName === "H3") {
          break;
        }
        next = next.nextElementSibling;
      }
      if (table) {
        const rows = table.querySelectorAll("tr");
        rows.forEach((tr) => {
          const anchors = Array.from(tr.querySelectorAll('a[href*="/sid/"]'));
          const setAnchor = anchors.find((a) => {
            const href = a.getAttribute("href") || "";
            const text = a.textContent.trim();
            return text.length > 0 && extractSid(href) && (href.includes("/Checklist.cfm/") || href.includes("/ViewSet.cfm/") || href.includes("Checklist.cfm?") || href.includes("ViewSet.cfm?"));
          });
          if (setAnchor) {
            const href = setAnchor.getAttribute("href") || "";
            const childSetId = extractSid(href);
            const childSetName = setAnchor.textContent.trim();
            const figcaptionEl = tr.querySelector("figcaption.figure-caption") || tr.querySelector("figcaption");
            const childSetNotes = figcaptionEl ? figcaptionEl.textContent.trim() : "";
            if (childSetId) {
              childSets.push({
                childCategory: categoryName,
                childSetId,
                childSetName,
                childSetNotes
              });
            }
          }
        });
      }
    });
    return childSets;
  }

  // src/net/setHierarchyExport.js
  function exportSetHierarchyCSV(url) {
    Log(`[CLIENT] Set Hierarchy CSV Export queued for URL: ${url}`, "debug", "client");
    ExportQueue.enqueue("Set Hierarchy Export", () => runExportSetHierarchyCSV(url));
  }
  async function runExportSetHierarchyCSV(url) {
    const remainingMin = cooldownRemainingMinutes();
    if (remainingMin > 0) {
      Log(`Export refused: anti-scraping cooldown active (${remainingMin} min remaining).`, "warn", "client");
      setStatus("Export Blocked (Cooldown)");
      showToast({
        message: `Export paused — an anti-scraping block was detected recently. Try again in ~${remainingMin} min.`,
        variant: "error"
      });
      return;
    }
    const sportMatch = url.match(/\/sp\/([^/]+)/i);
    const yearMatch = url.match(/\/year\/([^/]+)/i);
    if (!sportMatch || !yearMatch) {
      Log(`Failed to parse Sport and Year from URL: ${url}`, "error", "client");
      setStatus("Export Failed");
      showToast({ message: "Failed to parse Sport and Year from current URL.", variant: "error" });
      return;
    }
    const rawSport = decodeURIComponent(sportMatch[1]);
    const sport = rawSport.charAt(0).toUpperCase() + rawSport.slice(1);
    const year = decodeURIComponent(yearMatch[1]);
    setStatus("Parsing Parent Sets...");
    const parentSets = parseViewAllSets(document, year);
    if (parentSets.length === 0) {
      setStatus("No Parent Sets Found");
      showToast({ message: "No parent sets matching hierarchy requirements found on this page.", variant: "warn" });
      return;
    }
    Log(`[CLIENT] Extracted ${parentSets.length} parent set(s) from current page`, "info", "client");
    const controller = new AbortController();
    CurrentRun.controller = controller;
    CurrentRun.onStart?.();
    const progress = showProgressToast({
      title: "Exporting Set Hierarchy",
      onCancel: () => {
        controller.abort();
      }
    });
    const csvRows = [
      ["Sport", "Year", "Set Category", "Set ID", "Set Name", "Child Set Category", "Child Set ID", "Child Set Name", "Child Set Notes", "Full Set Name", "Full Set Name (Trunc)"]
    ];
    let isPartial = false;
    let networkRequestsMade = 0;
    try {
      for (let i = 0; i < parentSets.length; i++) {
        if (controller.signal.aborted) {
          throw new AbortedError("Export cancelled.", true);
        }
        const parent = parentSets[i];
        const parentLabel = `Parent ${i + 1}/${parentSets.length}: ${parent.setName}`;
        setStatus(`Processing ${parent.setName}...`);
        progress.update(parentLabel);
        const parentLogMsg = `Processing Parent Set [${i + 1}/${parentSets.length}]: ${parent.setName} (ID: ${parent.setId})`;
        Log(parentLogMsg, "info");
        if (!parent.hasHideDiv) {
          const fullName = buildFullSetName(year, parent.setName, "");
          const fullNameTrunc = buildFullSetNameTrunc(year, parent.setName, "");
          csvRows.push([sport, year, parent.category, parent.setId, parent.setName, "", "", "", "", fullName, fullNameTrunc]);
          continue;
        }
        if (networkRequestsMade > 0) {
          const min = EXPORT_CONFIG.hierarchyMinDelayMs ?? 1e4;
          const max = Math.max(min, EXPORT_CONFIG.hierarchyMaxDelayMs ?? 15e3);
          let sleepMs = 0;
          if (parentSets.length > 50) {
            if (networkRequestsMade % 15 === 0) {
              const longPauseMinMs = 3e5;
              const longPauseMaxMs = 42e4;
              sleepMs = longPauseMinMs + Math.random() * (longPauseMaxMs - longPauseMinMs);
              const longPauseMinText = Math.round(sleepMs / 1e3 / 60);
              const logMsg = `Pacing safeguard: Triggering a long pause of ${longPauseMinText} minutes to prevent rate-limiting...`;
              Log(logMsg, "warn");
              setStatus(`Pausing for ${longPauseMinText} Min...`);
              progress.update(`Pause (${longPauseMinText}m)`);
            } else {
              const scale = 1 + networkRequestsMade * 0.02;
              const scaledMin = min * scale;
              const scaledMax = max * scale;
              sleepMs = scaledMin + Math.random() * (scaledMax - scaledMin);
              Log(`[CLIENT] Scaled pacing: Sleeping ${Math.round(sleepMs / 1e3)} seconds (scale: ${scale.toFixed(2)}x)...`, "debug", "client");
            }
          } else {
            sleepMs = min + Math.random() * (max - min);
            Log(`[CLIENT] Sleeping ${Math.round(sleepMs / 1e3)} seconds before next parent set request...`, "debug", "client");
          }
          await interruptibleSleep(sleepMs, controller.signal);
        }
        networkRequestsMade++;
        const fetchUrl = `/Inserts.cfm/sid/${parent.setId}/`;
        const fullFetchUrl = Utils.toFullUrl(fetchUrl);
        Log(`HTTP GET Request -> ${fullFetchUrl}`, "info", "server");
        try {
          const response = await fetchPageWithRetry(fetchUrl, i + 1, { onStatus: setStatus, signal: controller.signal });
          const html = await response.text();
          Log(
            `[CLIENT] HTTP ${response.status} response received for ${fullFetchUrl} (${Math.round(html.length / 1024)} KB)`,
            "debug",
            "client"
          );
          const blockMarker = detectBlock(html);
          if (blockMarker) {
            throw new BlockedError(`Challenge page received instead of content (matched '${blockMarker}').`);
          }
          const doc = new DOMParser().parseFromString(html, "text/html");
          const childSets = parseChildSets(doc);
          const countLogMsg = `Found ${childSets.length} child sets on Inserts.cfm for Set ID ${parent.setId}`;
          Log(countLogMsg, "info");
          const fullNameBase = buildFullSetName(year, parent.setName, "");
          const fullNameTruncBase = buildFullSetNameTrunc(year, parent.setName, "");
          csvRows.push([sport, year, parent.category, parent.setId, parent.setName, "", "", "", "", fullNameBase, fullNameTruncBase]);
          childSets.forEach((child, j) => {
            const childLogMsg = `Processing Child Set [${j + 1}/${childSets.length}]: ${child.childSetName} (ID: ${child.childSetId})`;
            Log(childLogMsg, "debug", "client");
            const fullNameChild = buildFullSetName(year, parent.setName, child.childSetName);
            const fullNameTruncChild = buildFullSetNameTrunc(year, parent.setName, child.childSetName);
            csvRows.push([sport, year, parent.category, parent.setId, parent.setName, child.childCategory, child.childSetId, child.childSetName, child.childSetNotes || "", fullNameChild, fullNameTruncChild]);
          });
        } catch (err) {
          if (err instanceof AbortedError) {
            if (csvRows.length > 1) {
              isPartial = true;
              break;
            }
          }
          throw err;
        }
      }
      const filename = `${year}_${sport}_SetHierarchy.csv`;
      CSV.download(CSV.toCSV(csvRows), filename);
      setStatus("Export Complete");
      progress.finish(`${parentSets.length} sets exported successfully.`, "success");
    } catch (error) {
      if (isPartial || error instanceof AbortedError || controller.signal.aborted) {
        const filename = `${year}_${sport}_SetHierarchy.csv`;
        CSV.download(CSV.toCSV(csvRows), filename);
        setStatus("Export Cancelled (Partial Delivered)");
        progress.finish(`Cancelled — ${csvRows.length - 1} records downloaded.`, "warning");
      } else if (error instanceof BlockedError) {
        const parentId = parentSets[networkRequestsMade - 1]?.setId || "";
        const lastUrl = `/Inserts.cfm/sid/${parentId}/`;
        recordBlock(error.message, lastUrl);
        if (csvRows.length > 1) {
          const filename = `${year}_${sport}_SetHierarchy.csv`;
          CSV.download(CSV.toCSV(csvRows), filename);
          setStatus("Export Blocked (Partial Delivered)");
          progress.finish(`Blocked — ${csvRows.length - 1} records downloaded.`, "error");
        } else {
          progress.finish("Stopped — the site returned a challenge.", "error");
          setStatus("Export Blocked");
        }
      } else {
        Log(`Set Hierarchy Export Failed: ${error.message}`, "error", "client");
        progress.finish(`Failed: ${error.message}`, "error");
        setStatus("Export Failed");
      }
    } finally {
      CurrentRun.controller = null;
      CurrentRun.onEnd?.();
    }
  }
  function buildFullSetName(year, setName, childSetName) {
    if (childSetName) {
      return `${year} ${setName} - ${childSetName}`;
    }
    return `${year} ${setName}`;
  }
  function buildFullSetNameTrunc(year, setName, childSetName) {
    const pName = setName || "";
    const cName = childSetName || "";
    if (pName.length >= 31) {
      const truncatedParent = pName.slice(0, 32).trimEnd();
      return `${year} ${truncatedParent}`;
    }
    if (cName) {
      const combined = `${pName} - ${cName}`;
      if (combined.length >= 30) {
        const truncatedCombined = combined.slice(0, 30).trimEnd();
        return `${year} ${truncatedCombined}`;
      }
      return `${year} ${combined}`;
    }
    return `${year} ${pName}`;
  }
  function resolveSportFromDocument(doc = typeof document !== "undefined" ? document : null) {
    if (!doc) return "Baseball";
    const sportBreadcrumb = doc.querySelector('.breadcrumb a[href*="/sp/"], ol.breadcrumb li a[href*="/sp/"]');
    if (sportBreadcrumb) {
      const href = sportBreadcrumb.getAttribute("href") || "";
      const match2 = href.match(/\/sp\/([^/?#]+)/i);
      if (match2) return decodeURIComponent(match2[1]);
      const text = sportBreadcrumb.textContent.trim();
      if (text) return text;
    }
    const url = doc.URL || doc.location?.href || "";
    const match = url.match(/\/sp\/([^/?#]+)/i);
    if (match) return decodeURIComponent(match[1]);
    return "Baseball";
  }
  function resolveYearFromDocument(setName = "", doc = typeof document !== "undefined" ? document : null) {
    if (doc) {
      const yearBreadcrumb = doc.querySelector('.breadcrumb a[href*="/year/"], ol.breadcrumb li a[href*="/year/"]');
      if (yearBreadcrumb) {
        const href = yearBreadcrumb.getAttribute("href") || "";
        const match2 = href.match(/\/year\/([^/?#]+)/i);
        if (match2) return decodeURIComponent(match2[1]);
        const textYear = yearBreadcrumb.textContent.trim().match(/\b(18|19|20)\d{2}\b/);
        if (textYear) return textYear[0];
      }
      const url = doc.URL || doc.location?.href || "";
      const match = url.match(/\/year\/([^/?#]+)/i);
      if (match) return decodeURIComponent(match[1]);
      const docTitle = doc.title || "";
      const titleYear = docTitle.match(/\b(18|19|20)\d{2}\b/);
      if (titleYear) return titleYear[0];
    }
    if (setName) {
      const nameYear = setName.match(/\b(18|19|20)\d{2}\b/);
      if (nameYear) return nameYear[0];
    }
    return "Misc";
  }
  function stripYearPrefix(setName, year) {
    if (!setName || !year) return setName;
    const yearRegex = new RegExp(`^${year}\\s+`);
    return setName.replace(yearRegex, "").trim();
  }
  function exportSingleParentSetHierarchy(setId, setName, options = {}) {
    const sport = options.sport || resolveSportFromDocument();
    const year = options.year || resolveYearFromDocument(setName);
    const cleanSetName = stripYearPrefix(setName, year);
    const category = options.category || "Major Releases";
    const hasHideDiv = options.hasHideDiv !== void 0 ? options.hasHideDiv : true;
    Log(`[CLIENT] Single Set Hierarchy CSV Export queued for Set ID: ${setId} (${cleanSetName})`, "debug", "client");
    ExportQueue.enqueue(
      `Set Hierarchy Export: ${cleanSetName}`,
      () => runExportSingleParentSetHierarchy(setId, cleanSetName, { sport, year, category, hasHideDiv })
    );
  }
  async function runExportSingleParentSetHierarchy(setId, setName, { sport, year, category, hasHideDiv }) {
    const remainingMin = cooldownRemainingMinutes();
    if (remainingMin > 0) {
      Log(`Export refused: anti-scraping cooldown active (${remainingMin} min remaining).`, "warn", "client");
      setStatus("Export Blocked (Cooldown)");
      showToast({
        message: `Export paused — an anti-scraping block was detected recently. Try again in ~${remainingMin} min.`,
        variant: "error"
      });
      return;
    }
    const controller = new AbortController();
    CurrentRun.controller = controller;
    CurrentRun.onStart?.();
    const progress = showProgressToast({
      title: "Exporting Set Hierarchy",
      onCancel: () => {
        controller.abort();
      }
    });
    const csvRows = [
      ["Sport", "Year", "Set Category", "Set ID", "Set Name", "Child Set Category", "Child Set ID", "Child Set Name", "Child Set Notes", "Full Set Name", "Full Set Name (Trunc)"]
    ];
    try {
      setStatus(`Processing ${setName}...`);
      progress.update(`Exporting ${setName}`);
      if (hasHideDiv === false) {
        const fullName = buildFullSetName(year, setName, "");
        const fullNameTrunc = buildFullSetNameTrunc(year, setName, "");
        csvRows.push([sport, year, category, setId, setName, "", "", "", "", fullName, fullNameTrunc]);
      } else {
        const fetchUrl = `/Inserts.cfm/sid/${setId}/`;
        const fullFetchUrl = Utils.toFullUrl(fetchUrl);
        Log(`HTTP GET Request -> ${fullFetchUrl}`, "info", "server");
        const response = await fetchPageWithRetry(fetchUrl, 1, { onStatus: setStatus, signal: controller.signal });
        const html = await response.text();
        const blockMarker = detectBlock(html);
        if (blockMarker) {
          throw new BlockedError(`Challenge page received instead of content (matched '${blockMarker}').`);
        }
        const doc = new DOMParser().parseFromString(html, "text/html");
        const childSets = parseChildSets(doc);
        Log(`Found ${childSets.length} child sets on Inserts.cfm for Set ID ${setId}`, "info");
        const fullNameBase = buildFullSetName(year, setName, "");
        const fullNameTruncBase = buildFullSetNameTrunc(year, setName, "");
        csvRows.push([sport, year, category, setId, setName, "", "", "", "", fullNameBase, fullNameTruncBase]);
        childSets.forEach((child) => {
          const fullNameChild = buildFullSetName(year, setName, child.childSetName);
          const fullNameTruncChild = buildFullSetNameTrunc(year, setName, child.childSetName);
          csvRows.push([sport, year, category, setId, setName, child.childCategory, child.childSetId, child.childSetName, child.childSetNotes || "", fullNameChild, fullNameTruncChild]);
        });
      }
      const setNameNoSpaces = setName.replace(/\s+/g, "");
      const filename = `${year}_${sport}_${setNameNoSpaces}_SetHierarchy.csv`;
      CSV.download(CSV.toCSV(csvRows), filename);
      setStatus("Export Complete");
      progress.finish(`Exported ${setName} successfully.`, "success");
    } catch (error) {
      if (error instanceof AbortedError || controller.signal.aborted) {
        const setNameNoSpaces = setName.replace(/\s+/g, "");
        const filename = `${year}_${sport}_${setNameNoSpaces}_SetHierarchy.csv`;
        CSV.download(CSV.toCSV(csvRows), filename);
        setStatus("Export Cancelled (Partial Delivered)");
        progress.finish("Cancelled — partial downloaded.", "warning");
      } else if (error instanceof BlockedError) {
        const lastUrl = `/Inserts.cfm/sid/${setId}/`;
        recordBlock(error.message, lastUrl);
        if (csvRows.length > 1) {
          const setNameNoSpaces = setName.replace(/\s+/g, "");
          const filename = `${year}_${sport}_${setNameNoSpaces}_SetHierarchy.csv`;
          CSV.download(CSV.toCSV(csvRows), filename);
          setStatus("Export Blocked (Partial Delivered)");
          progress.finish("Blocked — partial downloaded.", "error");
        } else {
          progress.finish("Stopped — the site returned a challenge.", "error");
          setStatus("Export Blocked");
        }
      } else {
        Log(`Set Hierarchy Export Failed: ${error.message}`, "error", "client");
        progress.finish(`Failed: ${error.message}`, "error");
        setStatus("Export Failed");
      }
    } finally {
      CurrentRun.controller = null;
      CurrentRun.onEnd?.();
    }
  }

  // src/ui/badges.js
  var BADGES = {
    CHECKLIST: {
      icon: "listCheck",
      cluster: "nav",
      text: "CHK",
      cssClass: "tk-badge-link-c",
      title: "View Set Checklist",
      getUrl: (sid) => `/Checklist.cfm/sid/${sid}`
    },
    YEAR: {
      icon: "calYear",
      cluster: "nav",
      text: "YEAR",
      cssClass: "tk-badge-link-y",
      title: "View All Sets for Year in Collection",
      getUrl: (sid, parentSid, doc = typeof document !== "undefined" ? document : null) => {
        const sport = resolveSportFromDocument(doc);
        const year = resolveYearFromDocument("", doc);
        return `/ViewAllC.cfm/sp/${encodeURIComponent(sport)}/year/${encodeURIComponent(year)}`;
      }
    },
    INSERTS: {
      icon: "bolt",
      cluster: "nav",
      text: "INS",
      cssClass: "tk-badge-link-i",
      title: "View Insert Sets",
      getUrl: (sid, parentSid) => `/Inserts.cfm/sid/${parentSid || sid}/#InsertSets`
    },
    PARALLELS: {
      icon: "gem",
      cluster: "nav",
      text: "PAR",
      cssClass: "tk-badge-link-p",
      title: "View Parallel Sets",
      getUrl: (sid, parentSid) => `/Inserts.cfm/sid/${parentSid || sid}/#ParallelSets`
    },
    FOR_SALE: {
      icon: "tag",
      cluster: "collect",
      text: "FS",
      cssClass: "tk-badge-link-fs",
      title: "Add For Sale / For Trade Items",
      getUrl: (sid) => `/ViewCollectionForSaleTrade.cfm/sid/${sid}`
    },
    MULTI: {
      icon: "listPlus",
      cluster: "collect",
      text: "MULTI",
      cssClass: "tk-badge-link-fsm",
      title: "Add For Sale / For Trade Items",
      getUrl: (sid) => `/CollectionAddMultiplesText.cfm/sid/${sid}`
    },
    WANTLIST: {
      icon: "star",
      cluster: "collect",
      text: "WANT",
      cssClass: "tk-badge-link-w",
      title: "View Collection Wantlist",
      getUrl: (sid) => `/ViewCollectionWantlist.cfm/sid/${sid}`
    },
    CSV: {
      icon: "fileCsv",
      cluster: "action",
      text: "CSV",
      cssClass: "tk-badge-action",
      title: "Export Set Checklist to CSV"
    },
    PIN: {
      icon: "pin",
      cluster: "action",
      text: "PIN",
      cssClass: "tk-badge-action",
      title: "Pin This Set to the Global Toolbar"
    },
    REMOVE_PIN: {
      icon: "x",
      text: "",
      cssClass: "tk-pin-remove",
      title: "Remove Pin"
    },
    HIERARCHY: {
      icon: "sitemap",
      cluster: "action",
      text: "HIERARCHY",
      cssClass: "tk-badge-action-h",
      title: "Export Set Hierarchy"
    }
  };
  var SHORTCUT_KEYS = ["CHECKLIST", "YEAR", "INSERTS", "PARALLELS", "FOR_SALE", "MULTI", "WANTLIST"];
  var TOOLBAR_BADGES = ["CHECKLIST", "YEAR", "INSERTS", "PARALLELS", "FOR_SALE", "MULTI", "WANTLIST", "PIN", "CSV", "HIERARCHY"];
  var SET_LINK_BADGES = ["CHECKLIST", "PIN", "CSV", "HIERARCHY", "YEAR", "INSERTS", "PARALLELS", "FOR_SALE", "MULTI", "WANTLIST"];
  function getToolbarBadges() {
    const cfg = Config.global?.toolbarBadges;
    if (!Array.isArray(cfg) || cfg.length === 0) return TOOLBAR_BADGES;
    return cfg.filter((b) => b.enabled !== false);
  }
  function getSetLinkBadges() {
    const cfg = Config.global?.setLinkBadges;
    if (!Array.isArray(cfg) || cfg.length === 0) return SET_LINK_BADGES;
    return cfg.filter((b) => b.enabled !== false);
  }
  function createBadge(badgeKey2, sid = null, onClickOverride = null, displayMode = "both", parentSid = null, overrides = {}) {
    const config = BADGES[badgeKey2];
    if (!config) return null;
    const textLabel = overrides.text !== void 0 && overrides.text !== null && overrides.text !== "" ? overrides.text : config.text;
    const badgeTitle = overrides.tooltip || overrides.title || config.title;
    const targetMode = overrides.target || "inline";
    const showIcon = displayMode === "both" || displayMode === "icon";
    const showText = (displayMode === "both" || displayMode === "text") && !!textLabel;
    const actualShowIcon = showIcon || !showText && !textLabel;
    const iconSvg = actualShowIcon ? icon(config.icon) : "";
    const textSpan = showText ? `<span class="tk-badge-label">${Utils.escape.html(textLabel)}</span>` : "";
    const inner = `${iconSvg}${textSpan}`;
    if (config.getUrl && !onClickOverride) {
      const link = document.createElement("a");
      link.href = config.getUrl(sid, parentSid);
      link.innerHTML = inner;
      link.className = `sctk-badge ${config.cssClass}`;
      link.title = badgeTitle;
      if (!showText) link.setAttribute("aria-label", badgeTitle);
      if (targetMode === "background") {
        link.target = "_blank";
        link.addEventListener("click", (e) => {
          e.preventDefault();
          Utils.openInTab(link.href, true);
        });
      }
      return link;
    }
    const btn = document.createElement("span");
    btn.innerHTML = inner;
    btn.className = `sctk-badge ${config.cssClass}`;
    btn.title = badgeTitle;
    btn.tabIndex = 0;
    btn.setAttribute("role", "button");
    btn.setAttribute("aria-label", badgeTitle);
    if (onClickOverride) {
      btn.addEventListener("click", onClickOverride);
      btn.addEventListener("keydown", (e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onClickOverride(e);
        }
      });
    }
    return btn;
  }
  function renderBadgeSet(container, sid, {
    include = TOOLBAR_BADGES,
    onExport = null,
    onExportHierarchy = null,
    onPin = null,
    displayMode = "both",
    parentSid = null
  } = {}) {
    const handlers = { CSV: onExport, PIN: onPin, HIERARCHY: onExportHierarchy };
    include.forEach((item) => {
      const key = typeof item === "string" ? item : item?.key;
      if (!key) return;
      if (typeof item === "object" && item.enabled === false) return;
      const isAction = key in handlers;
      if (isAction && !handlers[key]) return;
      const overrides = typeof item === "object" ? item : {};
      const badge = createBadge(key, sid, isAction ? handlers[key] : null, displayMode, parentSid, overrides);
      if (!badge) return;
      if (BADGES[key].cluster) badge.dataset.cluster = BADGES[key].cluster;
      container.appendChild(badge);
    });
    return container;
  }

  // src/ui/styles.js
  var TOOLBAR_CSS = `
/* ---- Design tokens ----
   Kept on :root rather than a scoping class because the toolbar, toasts,
   settings modal, and filter bar mount in four different places in the page.
   The --tk- prefix is specific enough that collision with the site's own
   variables is not a real risk. Dark values override by attribute below. */
:root {
    /* Surfaces & Neutrals (Light Mode - Deep Blue Slate Tint) */
    --tk-bg-base: #f0f4f8;
    --tk-bg-elevated: #ffffff;
    --tk-bg-hover: #e2e8f0;
    --tk-border: #7d8597;
    --tk-border-strong: #5c677d;
    --tk-text: #001233;
    --tk-text-muted: #33415c;

    /* Accents & Signals (Palette: #0466c8, #0353a4, #023e7d) */
    --tk-accent: #0466c8;
    --tk-teal: #0e7490;
    --tk-blue: #0353a4;
    --tk-violet: #6d28d9;
    --tk-indigo: #6366f1;
    --tk-magenta: #be185d;
    --tk-amber: #b45309;
    --tk-green: #047857;
    --tk-red: #b91c1c;

    /* Typography & Elevation */
    --tk-font-ui: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    --tk-font-mono: "JetBrains Mono", "Geist Mono", "SF Mono", "Cascadia Code", monospace;
    --tk-radius-sm: 4px;
    --tk-radius-md: 6px;
    --tk-shadow-elevated: 0 10px 25px -5px rgba(2, 62, 125, 0.15), 0 8px 10px -6px rgba(2, 62, 125, 0.08);

    /* Text roles. --tk-accent is for fills, borders and the focus ring;
       --tk-accent-text is the accent when it is the text color. */
    --tk-accent-text: #0353a4;
    --tk-border-subtle: #dbe1ea; /* dividers, resting borders: decorative */
    --tk-tint: 10%;              /* hover tint strength, used in color-mix() */

    /* Type, spacing and control sizes */
    --tk-text-xs: 11px;  --tk-text-sm: 12px;  --tk-text-md: 13px;
    --tk-text-lg: 15px;  --tk-text-xl: 18px;
    --tk-space-1: 4px;   --tk-space-2: 8px;   --tk-space-3: 12px;
    --tk-space-4: 16px;  --tk-space-5: 24px;
    --tk-control-h: 28px;    /* toolbar buttons */
    --tk-control-h-lg: 32px; /* dialogs */
    --tk-hit-min: 24px;      /* WCAG 2.2 target size */
    --tk-icon: 12px;         /* default, unchanged elsewhere */
    --tk-icon-toolbar: 16px;
    --tk-icon-stroke-toolbar: 1.75; /* applied via --tk-icon-stroke in the toolbar scope only */
    --tk-toolbar-h: 44px;

    /* Layers */
    --tk-z-toolbar: 99999;   /* the bar */
    --tk-z-overlay: 100000;  /* dropdown menus, toasts, slip overlay */
    --tk-z-modal: 200000;    /* formatter popover, settings overlay */
    --tk-z-top: 200001;      /* command palette, tooltip */
}

/* Icons are <use> references into the injected sprite. */
.tk-icon { flex-shrink: 0; display: block; align-self: center; }

/* Filter hiding. A class rather than an inline style so the filter never has
   to read or restore a row's own display value. */
.tk-hidden { display: none !important; }

/* Dark palette. Only the values change; every rule below is theme-agnostic. */
:root[data-sctk-theme="dark"] {
    /* Surfaces & Neutrals (Dark Mode - Midnight Navy Deep) */
    --tk-bg-base: #001233;
    --tk-bg-elevated: #001845;
    --tk-bg-hover: #002855;
    --tk-border: #5470a0;
    --tk-border-strong: #33415c;
    --tk-text: #f1f5f9;
    --tk-text-muted: #979dac;

    /* Accents & Signals */
    --tk-accent: #0466c8;
    --tk-teal: #2dd4bf;
    --tk-blue: #5aa9ff;
    --tk-violet: #c084fc;
    --tk-indigo: #818cf8;
    --tk-magenta: #f472b6;
    --tk-amber: #fbbf24;
    --tk-green: #34d399;
    --tk-red: #f87171;

    --tk-shadow-elevated: 0 20px 25px -5px rgba(0, 18, 51, 0.7), 0 8px 10px -6px rgba(0, 18, 51, 0.5);

    --tk-accent-text: #5aa9ff;
    --tk-border-subtle: #33415c;
    --tk-tint: 16%;
}

:root[data-sctk-theme="dark"] .sctk-btn:hover:not(:disabled) { color: #ffffff; }

/* Visually hidden, still announced. */
.tk-sr-only { position: absolute !important; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }

#sctk-toolbar { position: fixed; top: 0; left: 0; width: 100%; z-index: var(--tk-z-toolbar); background: var(--tk-bg-elevated); color: var(--tk-text); display: flex; align-items: center; min-height: var(--tk-toolbar-h); padding: 0 var(--tk-space-3); gap: var(--tk-space-1); font-family: var(--tk-font-ui); font-size: var(--tk-text-sm); border-bottom: 2px solid var(--tk-accent); box-shadow: 0 3px 10px rgba(4, 102, 200, 0.18); box-sizing: border-box; flex-wrap: nowrap; }

/* Wordmark */
#sctk-toolbar .tk-wordmark { display: flex; flex-direction: column; justify-content: center; align-items: center; text-align: center; padding: 2px 6px; margin-right: 8px; flex-shrink: 0; background: var(--tk-bg-elevated); border: 1px solid var(--tk-border-strong); border-top: 2px solid var(--tk-accent); border-radius: 0 0 3px 3px; line-height: 1.1; }
#sctk-toolbar .tk-wordmark-title { font-family: var(--tk-font-mono); font-weight: 700; font-size: 11px; letter-spacing: 0.02em; color: var(--tk-text); text-align: center; display: block; width: 100%; }
#sctk-toolbar .tk-wordmark-sub { font-family: var(--tk-font-mono); font-size: 7.5px; letter-spacing: 0.14em; color: var(--tk-text-muted); text-transform: uppercase; text-align: center; display: block; width: 100%; }

#sctk-toolbar .toolbar-group { display: flex; gap: 4px; margin-right: 8px; border-right: 1px solid var(--tk-border); padding-right: 8px; flex-shrink: 0; align-items: center; }

/* Responsive Center Context Bar */
/* Width: nothing wraps. The label gives way first (down to 6ch), then the
   centre scrolls sideways; status and settings sit outside it and stay put.
   "safe center" keeps the first control reachable when the row overflows. */
#tk-center-context { flex-grow: 1; flex-shrink: 1; display: flex; align-items: center; justify-content: center; justify-content: safe center; gap: var(--tk-space-1); overflow-x: auto; overflow-y: hidden; scrollbar-width: thin; min-width: 120px; padding: 0 var(--tk-space-1); }
#tk-center-context > :not(.context-label) { flex-shrink: 0; }
#tk-center-context .context-label { display: block; flex: 0 1 auto; min-width: 6ch; height: auto; font: 700 var(--tk-text-md) var(--tk-font-mono); color: var(--tk-text); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; line-height: var(--tk-control-h); margin: 0; padding: 0 var(--tk-space-1); box-sizing: border-box; }

/* Shared neutral look: action buttons, hotlinks, pins button, settings trigger. */
#tk-actions .sctk-btn, #tk-actions .sctk-btn:visited,
#tk-center-context > .tk-hotlink-btn, #tk-center-context > .tk-hotlink-btn:visited,
#tk-pinned .tk-dropbtn,
#tk-settings-trigger { display: inline-flex; align-items: center; justify-content: center; gap: var(--tk-space-1); margin: 0; box-sizing: border-box; flex-shrink: 0; cursor: pointer; user-select: none; line-height: 1; white-space: nowrap; text-decoration: none !important; font-family: var(--tk-font-mono); font-weight: 700; letter-spacing: 0.02em; background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border-subtle); }
#tk-actions .sctk-btn .tk-icon,
#tk-center-context > .tk-hotlink-btn .tk-icon,
#tk-pinned .tk-dropbtn .tk-icon,
#tk-settings-trigger .tk-icon { color: var(--tk-text-muted); }
#tk-actions .sctk-btn:hover:not(:disabled), #tk-actions .sctk-btn:hover:not(:disabled):visited, #tk-actions .sctk-btn:focus-visible,
#tk-center-context > .tk-hotlink-btn:hover, #tk-center-context > .tk-hotlink-btn:focus-visible,
#tk-pinned .tk-dropbtn:hover, #tk-pinned .tk-dropbtn:focus-visible,
#tk-settings-trigger:hover, #tk-settings-trigger:focus-visible { background: var(--tk-bg-hover); border-color: var(--tk-accent); color: var(--tk-text); }
#tk-actions .sctk-btn.sctk-btn-danger { border-color: var(--tk-red); color: var(--tk-red); }
#tk-actions .sctk-btn.sctk-btn-danger:hover:not(:disabled), #tk-actions .sctk-btn.sctk-btn-danger:focus-visible { background: var(--tk-red); border-color: var(--tk-red); color: #ffffff; }
#tk-actions .sctk-btn:disabled { background: var(--tk-bg-base); border-color: var(--tk-border); color: var(--tk-text-muted); cursor: not-allowed; opacity: 0.7; }

/* Size: toolbar controls only. Pin menus and set-link badges keep 20 px. */
#tk-actions .sctk-btn, #tk-center-context > :is(.sctk-badge, .tk-hotlink-btn), #tk-pinned .tk-dropbtn, #tk-settings-trigger { height: var(--tk-control-h); min-width: var(--tk-control-h); padding: 0 var(--tk-space-2); font-size: var(--tk-text-sm); border-radius: var(--tk-radius-md); }

/* Icons: 16 px at 1.75 stroke on toolbar controls only. Dropdown menus also sit
   inside #sctk-toolbar, so a plain "#sctk-toolbar .tk-icon" would resize them. */
#tk-actions .sctk-btn .tk-icon,
#tk-center-context > :is(.sctk-badge, .tk-hotlink-btn) .tk-icon,
#tk-pinned .tk-dropbtn .tk-icon,
#tk-status .tk-icon,
#tk-settings-trigger .tk-icon { width: var(--tk-icon-toolbar); height: var(--tk-icon-toolbar); --tk-icon-stroke: var(--tk-icon-stroke-toolbar); }

/* Dividers between clusters (hotlinks | label | nav | collect | action). */
#tk-center-context > .tk-cluster-start { margin-left: var(--tk-space-2); position: relative; }
#tk-center-context > .tk-cluster-start::before { content: ""; position: absolute; left: calc(-1 * var(--tk-space-2) / 2 - 3px); top: 4px; bottom: 4px; width: 1px; background: var(--tk-border-subtle); }

/* Icon-only display: Settings drops its word (it keeps its aria-label). */
#tk-settings-trigger { order: 2; }
#sctk-toolbar[data-display="icon"] #tk-settings-trigger > span { display: none; }

/* Right-Aligned Status Bar */
#tk-status-wrap { position: relative; display: inline-flex; flex-shrink: 0; align-items: center; gap: var(--tk-space-1); }

/* Status pill: state comes from data-state (status.js). */
#tk-status { --tk-status-hue: var(--tk-green); flex-shrink: 0; display: inline-flex; align-items: center; gap: 6px; height: var(--tk-control-h); padding: 0 var(--tk-space-3); margin: 0; border-radius: 14px; border: 1px solid var(--tk-border-subtle); background: var(--tk-bg-elevated); color: var(--tk-text); font: 500 var(--tk-text-sm) var(--tk-font-ui); white-space: nowrap; cursor: pointer; box-sizing: border-box; }
#tk-status:hover { background: var(--tk-bg-hover); }
#tk-status .tk-status-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tk-status-hue); flex-shrink: 0; }
#tk-status[data-state="working"] { border-color: var(--tk-border-subtle); background: color-mix(in srgb, var(--tk-accent) var(--tk-tint), var(--tk-bg-elevated)); color: var(--tk-accent-text); }
#tk-status[data-state="warn"] { --tk-status-hue: var(--tk-amber); border-color: var(--tk-amber); background: color-mix(in srgb, var(--tk-amber) var(--tk-tint), var(--tk-bg-elevated)); color: var(--tk-amber); }
#tk-status[data-state="blocked"], #tk-status[data-state="error"] { --tk-status-hue: var(--tk-red); border-color: var(--tk-red); background: color-mix(in srgb, var(--tk-red) var(--tk-tint), var(--tk-bg-elevated)); color: var(--tk-red); }
@media (prefers-reduced-motion: no-preference) {
    #tk-status .tk-icon-loader { animation: tk-spin 0.9s linear infinite; }
}
@keyframes tk-spin { to { transform: rotate(360deg); } }

/* Custom tooltip (tooltip.js), icon-only mode only. */
#tk-tooltip { position: fixed; z-index: var(--tk-z-top); pointer-events: none; max-width: 280px; padding: 4px 8px; border-radius: var(--tk-radius-md); background: var(--tk-text); color: var(--tk-bg-base); font: 500 var(--tk-text-sm) var(--tk-font-ui); line-height: 1.3; white-space: nowrap; box-shadow: var(--tk-shadow-elevated); }
#tk-tooltip[hidden] { display: none; }

.sctk-btn, .sctk-btn:visited { display: inline-flex; align-items: center; justify-content: center; gap: 4px; background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); padding: 1px 7px 0 7px; height: 22px; cursor: pointer; font-family: var(--tk-font-ui); font-size: 10.5px; font-weight: 600; white-space: nowrap; line-height: 1; box-sizing: border-box; text-decoration: none !important; }
.sctk-btn svg { flex-shrink: 0; }
.sctk-btn:hover:not(:disabled), .sctk-btn:hover:not(:disabled):visited { background: var(--tk-bg-hover); border-color: var(--tk-accent); color: #000000; text-decoration: none !important; }
.sctk-btn-danger { border-color: var(--tk-red); color: var(--tk-red); }
.sctk-btn-danger:hover:not(:disabled) { background: var(--tk-red); border-color: var(--tk-red); color: #ffffff; }
.sctk-btn[hidden] { display: none; }
.sctk-btn:disabled { background: var(--tk-bg-base); border-color: var(--tk-border); color: var(--tk-text-muted); cursor: not-allowed; opacity: 0.7; }

/* Visible keyboard focus */
#sctk-toolbar button:focus-visible,
#sctk-toolbar a:focus-visible,
#sctk-toolbar span[role="button"]:focus-visible,
#sctk-toolbar input:focus-visible,
.tk-dropdown-content a:focus-visible,
.tk-dropdown-content span[role="button"]:focus-visible {
    outline: 2px solid var(--tk-accent); outline-offset: 1px; border-radius: var(--tk-radius-sm);
}

@media (prefers-reduced-motion: no-preference) {
    .tk-hotlink-btn, #tk-settings-trigger, #tk-status, .sctk-btn, .sctk-badge, .tk-dropbtn, .tk-pin-remove {
        transition: background-color .15s ease, border-color .15s ease, color .15s ease, box-shadow .15s ease;
    }
}

/* Dropdown Styling for Pins */
.tk-dropdown { position: relative; display: inline-block; }
.tk-dropdown-content { display: none; position: absolute; left: 0; top: 100%; margin-top: 2px; background-color: var(--tk-bg-elevated); min-width: 460px; max-width: 640px; box-shadow: var(--tk-shadow-elevated); z-index: var(--tk-z-overlay); border-radius: var(--tk-radius-md); border: 1px solid var(--tk-border-strong); max-height: 450px; overflow-y: auto; text-align: left; }
/* Click-only. Hover-open cannot be dismissed on a touch device and fires by
   accident on the way to something else on desktop. */
.tk-dropdown.tk-show .tk-dropdown-content { display: block; }

.tk-dropdown-content .tk-pin-item { color: var(--tk-text); padding: 5px 8px; display: flex; flex-direction: column; gap: 1.5px; font-size: 10.5px; border-bottom: 1px solid var(--tk-border); }
.tk-dropdown-content .tk-pin-item:last-child { border-bottom: none; }
.tk-dropdown-content .tk-pin-item:hover { background-color: var(--tk-bg-hover); }
.tk-dropdown-content .tk-pin-header { display: flex; justify-content: space-between; align-items: flex-start; width: 100%; gap: 6px; }
.tk-dropdown-content .tk-pin-title { font-family: var(--tk-font-mono); font-weight: 700; font-size: 10.5px; color: var(--tk-accent); text-decoration: none; flex: 1 1 auto; min-width: 0; word-break: break-word; text-align: left; line-height: 1.2; white-space: normal; }
.tk-dropdown-content .tk-pin-title:hover { text-decoration: underline; color: var(--tk-blue); }

.tk-dropdown-content .tk-pin-actions { display: flex; gap: 3px; align-items: center; flex-wrap: wrap; margin-top: 0; }
.tk-dropdown-content .tk-pin-actions .sctk-badge { margin-left: 0; margin-right: 0; flex-shrink: 0; }

.tk-pin-remove { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border: 1px solid var(--tk-red); background: transparent; color: var(--tk-red); border-radius: var(--tk-radius-sm); cursor: pointer; flex-shrink: 0; }
.tk-pin-remove:hover { background: var(--tk-red); color: #fff; }

.tk-dropbtn { display: inline-flex; align-items: center; gap: 3px; background: var(--tk-bg-elevated); border: 1px solid var(--tk-border-strong); color: var(--tk-text); border-radius: var(--tk-radius-sm); padding: 1px 6px 0 6px; height: 20px; cursor: pointer; font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; line-height: 1; box-sizing: border-box; }
.tk-dropbtn:hover { border-color: var(--tk-accent); color: var(--tk-accent); background: var(--tk-bg-hover); }
.tk-dropbtn:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }

/* Injected Badge Group Container */
.tk-injected-badge-group { margin-left: 8px; vertical-align: middle; }

/* Overflow menu — the toolbar no longer wraps, so anything that does not fit
   moves in here rather than pushing page content down. */
#tk-overflow { flex-shrink: 0; }
#tk-overflow[hidden] { display: none; }
#tk-overflow .tk-dropdown-content { right: 0; left: auto; min-width: 220px; padding: 4px; }
#tk-overflow .tk-dropdown-content .sctk-btn { width: 100%; justify-content: flex-start; margin: 2px 0; }

/* Compact Badge Styles */
/* Hue lives on the icon at rest; each badge class sets only --tk-badge-hue.
   Applies everywhere (toolbar, pin menus, set-link badges); size is unchanged
   here and only grows for toolbar controls (see the size rule above). */
.sctk-badge, .sctk-badge:visited { display: inline-flex; align-items: center; justify-content: center; gap: 3px; font-family: var(--tk-font-mono); padding: 1px 5px 0 5px; height: 20px; margin: 0; text-decoration: none !important; font-size: 9.5px; font-weight: 700; letter-spacing: 0.01em; border-radius: var(--tk-radius-sm); line-height: 1; box-sizing: border-box; cursor: pointer; white-space: nowrap; background: var(--tk-bg-elevated); border: 1px solid var(--tk-border-subtle); color: var(--tk-text); }
.sctk-badge .tk-icon { color: var(--tk-badge-hue); }
.sctk-badge:hover, .sctk-badge:hover:visited, .sctk-badge:focus-visible { background: color-mix(in srgb, var(--tk-badge-hue) var(--tk-tint), var(--tk-bg-elevated)); border-color: var(--tk-badge-hue); color: var(--tk-text); text-decoration: none !important; }

/* Custom properties are ignored inside :visited, so the hue is set on plain selectors. */
.sctk-badge { --tk-badge-hue: var(--tk-accent-text); }
.tk-badge-link-c { --tk-badge-hue: var(--tk-blue); }
.tk-badge-link-y { --tk-badge-hue: var(--tk-amber); }
.tk-badge-link-i { --tk-badge-hue: var(--tk-violet); }
.tk-badge-link-p { --tk-badge-hue: var(--tk-magenta); }
.tk-badge-link-fs { --tk-badge-hue: var(--tk-green); }
.tk-badge-link-fsm { --tk-badge-hue: var(--tk-green); }
.tk-badge-link-w { --tk-badge-hue: var(--tk-red); }
.tk-badge-action { --tk-badge-hue: var(--tk-blue); }
.tk-badge-action-h { --tk-badge-hue: var(--tk-teal); }
.sctk-badge.tk-pin-remove { --tk-badge-hue: var(--tk-red); }










/* Filter Bar CSS */
#tk-checklist-filter-wrap { margin: var(--tk-space-2) 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--tk-space-2); background: var(--tk-bg-elevated); border: 1px solid var(--tk-border); padding: var(--tk-space-2) var(--tk-space-3); border-radius: var(--tk-radius-md); font-family: var(--tk-font-ui); font-size: var(--tk-text-sm); line-height: 1.3; color: var(--tk-text); text-align: left; box-sizing: border-box; }
#tk-checklist-filter-wrap .tk-icon { width: var(--tk-icon-toolbar); height: var(--tk-icon-toolbar); --tk-icon-stroke: var(--tk-icon-stroke-toolbar); }
#tk-checklist-filter-wrap strong { font-weight: 600; flex-shrink: 0; }
#tk-filter-help { margin-left: calc(-1 * var(--tk-space-1)); }
#tk-checklist-filter-container { position: relative; display: inline-flex; align-items: center; flex: 1 1 160px; max-width: 360px; min-width: 0; }
#tk-checklist-filter { width: 100%; height: var(--tk-control-h); margin: 0; padding: 0 28px 0 var(--tk-space-2); border: 1px solid var(--tk-border-strong); background: var(--tk-bg-base); color: var(--tk-text); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-ui); font-size: var(--tk-text-md); box-sizing: border-box; }
#tk-checklist-filter::placeholder { color: var(--tk-text-muted); opacity: 1; }
#tk-checklist-filter-clear { position: absolute; right: 2px; width: var(--tk-hit-min); height: var(--tk-hit-min); margin: 0; padding: 0; display: inline-flex; align-items: center; justify-content: center; background: transparent; border: none; border-radius: var(--tk-radius-sm); color: var(--tk-text-muted); cursor: pointer; }
#tk-checklist-filter-clear:hover { color: var(--tk-text); background: var(--tk-bg-hover); }
#tk-checklist-filter-wrap .sctk-btn { height: var(--tk-control-h); min-width: var(--tk-control-h); margin: 0; padding: 0 var(--tk-space-2); border-color: var(--tk-border-subtle); border-radius: var(--tk-radius-md); font-size: var(--tk-text-sm); flex-shrink: 0; }
#tk-checklist-filter-wrap .sctk-btn:hover:not(:disabled) { border-color: var(--tk-accent); color: var(--tk-text); }
#tk-checklist-filter-wrap .sctk-btn .tk-icon { color: var(--tk-text-muted); }
#tk-checklist-filter-wrap .sctk-btn:hover .tk-icon { color: var(--tk-text); }
#tk-checklist-filter-copy-friendly, #tk-checklist-filter-copy-tsv { width: var(--tk-control-h); padding: 0 !important; }
#tk-filter-count { font-size: var(--tk-text-sm); font-variant-numeric: tabular-nums; color: var(--tk-text-muted); white-space: nowrap; flex-shrink: 0; margin-right: auto; }
#tk-checklist-filter-wrap :is(input, button):focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }

/* Help tip (helpTip.js) */
.tk-help-btn { display: inline-flex; align-items: center; justify-content: center; flex-shrink: 0; width: var(--tk-hit-min); height: var(--tk-hit-min); margin: 0; padding: 0; background: transparent; border: none; border-radius: var(--tk-radius-sm); color: var(--tk-text-muted); cursor: pointer; }
.tk-help-btn:hover, .tk-help-btn[aria-expanded="true"] { color: var(--tk-text); background: var(--tk-bg-hover); }
.tk-help-tip { position: fixed; z-index: var(--tk-z-top); box-sizing: border-box; width: max-content; max-width: min(420px, calc(100vw - 16px)); padding: var(--tk-space-3); border: 1px solid var(--tk-border); border-radius: var(--tk-radius-md); background: var(--tk-bg-elevated); color: var(--tk-text); box-shadow: var(--tk-shadow-elevated); font: 400 var(--tk-text-sm)/1.4 var(--tk-font-ui); text-align: left; }
.tk-help-tip[hidden] { display: none; }
.tk-help-tip p { margin: 0 0 var(--tk-space-2); }
.tk-help-tip p:last-child { margin: var(--tk-space-2) 0 0; color: var(--tk-text-muted); }
.tk-help-tip ul { list-style: none; margin: 0; padding: 0; display: grid; gap: var(--tk-space-1); }
.tk-help-tip li { display: grid; grid-template-columns: 96px 1fr; gap: var(--tk-space-2); margin: 0; }
.tk-help-tip code { font: 500 var(--tk-text-sm)/1.4 var(--tk-font-mono); color: var(--tk-accent-text); background: none; padding: 0; }

/* Responsive Breakpoints */
@media (max-width: 900px) {
    #sctk-toolbar .tk-wordmark { display: none; }
    #tk-center-context .context-label { max-width: 160px; }
}

@media (max-width: 650px) {
    #tk-center-context .context-label { display: none; }
    #tk-center-context { justify-content: flex-start; }
}

/* Command palette */
#tk-palette-overlay { position: fixed; inset: 0; z-index: var(--tk-z-top); background: rgba(0,0,0,0.45); display: flex; align-items: flex-start; justify-content: center; padding-top: 12vh; font-family: var(--tk-font-ui); }
#tk-palette-panel { background: var(--tk-bg-elevated); color: var(--tk-text); width: min(560px, 92vw); border-radius: var(--tk-radius-md); border: 1px solid var(--tk-border-strong); box-shadow: var(--tk-shadow-elevated); overflow: hidden; }
#tk-palette-input { width: 100%; box-sizing: border-box; padding: 10px 12px; border: none; border-bottom: 1px solid var(--tk-border); background: var(--tk-bg-elevated); color: var(--tk-text); font-family: var(--tk-font-ui); font-size: 13px; }
#tk-palette-input:focus { outline: none; }
#tk-palette-results { max-height: 46vh; overflow-y: auto; }
.tk-palette-item { display: flex; align-items: center; justify-content: space-between; gap: 10px; padding: 7px 12px; cursor: pointer; font-size: 11.5px; border-left: 2px solid transparent; }
.tk-palette-item:hover { background: var(--tk-bg-hover); }
.tk-palette-item.active { background: var(--tk-bg-hover); border-left-color: var(--tk-accent); }
.tk-palette-label { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tk-palette-hint { flex-shrink: 0; font-family: var(--tk-font-mono); font-size: 9.5px; color: var(--tk-text-muted); text-transform: uppercase; letter-spacing: 0.04em; }
.tk-palette-empty { padding: 12px; color: var(--tk-text-muted); font-size: 11.5px; }

/* Toast System */
.tk-toast-container { position: fixed; z-index: var(--tk-z-overlay); display: flex; flex-direction: column; gap: 6px; pointer-events: none; font-family: var(--tk-font-ui); }
.tk-toast-bottom-right { bottom: 16px; right: 16px; align-items: flex-end; }
.tk-toast-bottom-left { bottom: 16px; left: 16px; align-items: flex-start; }
.tk-toast-top-right { top: 44px; right: 16px; align-items: flex-end; }
.tk-toast-top-left { top: 44px; left: 16px; align-items: flex-start; }
.tk-toast-message { padding: 8px 12px; border-radius: var(--tk-radius-sm); background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border); border-left: 3px solid var(--tk-teal); box-shadow: var(--tk-shadow-elevated); opacity: 0; pointer-events: auto; line-height: 1.35; max-width: 320px; word-wrap: break-word; text-align: left; font-size: 11.5px; }
.tk-toast-message.tk-toast-show { opacity: 1; }
@media (prefers-reduced-motion: no-preference) {
    .tk-toast-message, .sctk-qty-counter { transition: opacity 0.25s ease, transform 0.25s ease; }
    .tk-toast-message { transform: translateY(8px); }
    .tk-toast-message.tk-toast-show { transform: translateY(0); }
}
.tk-toast-hint { font-family: var(--tk-font-mono); font-size: 9px; color: var(--tk-text-muted); border: 1px solid var(--tk-border-strong); border-radius: 3px; padding: 0 3px; }
.tk-toast-detail { color: var(--tk-text-muted); margin-top: 3px; font-variant-numeric: tabular-nums; }
.tk-toast-cancel { margin-top: 6px; background: transparent; border: 1px solid var(--tk-border-strong); color: var(--tk-text); border-radius: var(--tk-radius-sm); padding: 2px 8px; font-family: var(--tk-font-ui); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.tk-toast-cancel:hover:not(:disabled) { background: var(--tk-red); border-color: var(--tk-red); color: #fff; }
.tk-toast-cancel:disabled { opacity: 0.6; cursor: default; }
.tk-toast-cancel:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-toast-message ul, .tk-toast-message ol { text-align: left; margin: 3px 0 0 0; padding-left: 16px; }
.tk-toast-message li { text-align: left; margin-bottom: 2px; }

/* Player Quick Links / Card Name Formatter */
.tk-formatter-popover { position: absolute; z-index: var(--tk-z-modal); background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); padding: 4px 8px; box-shadow: var(--tk-shadow-elevated); font-family: var(--tk-font-ui); font-size: 11px; display: flex; align-items: center; gap: 8px; }
.tk-popover-label { font-family: var(--tk-font-mono); white-space: nowrap; max-width: 300px; overflow: hidden; text-overflow: ellipsis; }
.tk-formatter-popover .sctk-btn { height: 20px; padding: 0 6px; }

.tk-player-quick-links-inline { display: flex; flex-wrap: nowrap; align-items: center; gap: 2px; margin-top: 3px; line-height: 1; width: fit-content; }
.sctk-inline-btn, .sctk-inline-btn:visited { --tk-inline-accent: var(--tk-accent); display: inline-flex; align-items: center; justify-content: center; gap: 2px; background: color-mix(in srgb, var(--tk-inline-accent) 8%, var(--tk-bg-elevated)); color: color-mix(in srgb, var(--tk-inline-accent) 75%, var(--tk-text-muted)); border: 1px solid color-mix(in srgb, var(--tk-inline-accent) 32%, var(--tk-border-strong)); border-radius: 2px; padding: 0 2px; height: 12px; min-width: 12px; cursor: pointer; font-family: var(--tk-font-mono); font-size: 8px; font-weight: 600; white-space: nowrap; line-height: 1; box-sizing: border-box; text-decoration: none !important; }
.sctk-inline-btn:hover:not(:disabled), .sctk-inline-btn:hover:not(:disabled):visited { background: color-mix(in srgb, var(--tk-inline-accent) 16%, var(--tk-bg-hover)); border-color: var(--tk-inline-accent); color: var(--tk-inline-accent); text-decoration: none !important; }
.sctk-inline-btn-copy { --tk-inline-accent: var(--tk-accent); }
.sctk-inline-btn-tsv { --tk-inline-accent: var(--tk-teal); }
.sctk-inline-btn-sheets { --tk-inline-accent: var(--tk-green); }
.sctk-inline-btn-bref { --tk-inline-accent: var(--tk-amber); }
.sctk-inline-btn-ladder { --tk-inline-accent: var(--tk-indigo); }
.sctk-inline-btn-google { --tk-inline-accent: var(--tk-red); }
.sctk-inline-btn svg { width: 8px; height: 8px; flex-shrink: 0; }

/* Quantity Counter Widget */
.sctk-qty-counter { font-family: var(--tk-font-ui); font-size: 11.5px; color: var(--tk-text); background: var(--tk-bg-elevated); border: 1px solid var(--tk-border-strong); border-left: 3px solid var(--tk-accent); border-radius: var(--tk-radius-sm); padding: 5px 10px; box-shadow: var(--tk-shadow-elevated); display: inline-flex; align-items: center; gap: 4px; white-space: nowrap; user-select: none; pointer-events: auto; }
.sctk-qty-counter-bottom-right { position: relative; inset: auto; z-index: auto; }
.sctk-qty-counter-bottom-left { position: relative; inset: auto; z-index: auto; }
.sctk-qty-counter-toolbar { position: relative; z-index: auto; border-radius: var(--tk-radius-sm); margin-left: 6px; padding: 2px 8px; height: 22px; box-shadow: none; }
.sctk-qty-counter .tk-qty-label { font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; color: var(--tk-accent); text-transform: uppercase; }
.sctk-qty-counter .tk-qty-val { font-family: var(--tk-font-mono); font-size: 12px; font-weight: 700; color: var(--tk-text); }
.sctk-qty-counter .tk-qty-sep, .sctk-qty-counter .tk-qty-total { font-family: var(--tk-font-mono); font-size: 11px; color: var(--tk-text-muted); }
.sctk-qty-counter .tk-qty-sub { font-size: 10.5px; color: var(--tk-text-muted); margin-left: 4px; }

/* Height is measured and written to this variable by a ResizeObserver. The
   old fixed 38px was wrong the moment the toolbar wrapped to a second row, and
   the toolbar covered the top of the page. */
body { padding-top: var(--tk-toolbar-height, 38px) !important; }
/* --- transaction enhancer --------------------------------------------------- */
#sctk-packing-slip-btn { margin-left: 6px; vertical-align: middle; white-space: nowrap; }
/* Bootstrap drops pointer events on disabled buttons, which would hide the tooltip explaining why. */
#sctk-packing-slip-btn:disabled { opacity: 0.65; cursor: not-allowed; pointer-events: auto; }
.sctk-tx-conflict-row, tr.sctk-tx-conflict-row > td { background: color-mix(in srgb, var(--tk-amber) 18%, transparent) !important; }
li.sctk-tx-conflict-row, div.sctk-tx-conflict-row, label.sctk-tx-conflict-row, tr.sctk-tx-conflict-row > td:first-child { border-left: 3px solid var(--tk-amber) !important; }
li.sctk-tx-conflict-row { padding-left: 6px; }
.sctk-tx-conflict-badge { display: inline-block; margin-left: 6px; padding: 0 4px; border: 1px solid var(--tk-amber); border-radius: var(--tk-radius-sm); background: var(--tk-bg-elevated); color: var(--tk-text); font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; white-space: nowrap; flex-shrink: 0; }
#sctk-tx-select-conflicts { margin-left: 6px; }
/* Proposed tab: partner country. Same tr > td override as the conflict row, so Bootstrap's striping and hover do not win. */
tr.sctk-tx-country-foreign > td { background: color-mix(in srgb, var(--tk-red) 15%, transparent) !important; }
tr.sctk-tx-country-foreign > td:first-child { border-left: 3px solid var(--tk-red) !important; }
tr.sctk-tx-country-unknown > td { background: color-mix(in srgb, var(--tk-amber) 18%, transparent) !important; }
tr.sctk-tx-country-unknown > td:first-child { border-left: 3px solid var(--tk-amber) !important; }
.sctk-tx-country-flag { margin-left: 4px; vertical-align: text-bottom; }
.sctk-tx-country-icon { display: inline-flex; margin-left: 4px; vertical-align: text-bottom; cursor: help; }
.sctk-tx-country-icon .tk-icon { width: 14px; height: 14px; }
tr.sctk-tx-country-unknown .sctk-tx-country-icon { color: var(--tk-amber); }
tr.sctk-tx-country-foreign .sctk-tx-country-icon { color: var(--tk-red); }
#sctk-slip-overlay { position: fixed; inset: 0; z-index: var(--tk-z-overlay); display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(0, 18, 51, 0.65); }
.sctk-slip-dialog { display: flex; flex-direction: column; width: min(920px, 100%); max-height: 92vh; background: #ffffff; color: #001233; border: 1px solid #002855; border-radius: var(--tk-radius-md); overflow: hidden; box-shadow: 0 20px 25px -5px rgba(0, 18, 51, 0.5), 0 8px 10px -6px rgba(0, 18, 51, 0.35); font-family: var(--tk-font-ui); }
.sctk-slip-controls { flex-shrink: 0; position: sticky; top: 0; z-index: 2; background: linear-gradient(180deg, #001845 0%, #001233 100%); color: #f1f5f9; border-bottom: 2px solid #0466c8; padding: 8px 14px; display: flex; flex-direction: column; gap: 8px; }
.sctk-slip-controls-top { display: flex; align-items: center; justify-content: space-between; gap: 12px; }
.sctk-slip-controls-left { display: flex; align-items: center; gap: 8px; min-width: 0; }
.sctk-slip-wordmark { display: inline-flex; align-items: center; padding: 2px 7px; border-radius: 4px; background: #0466c8; color: #ffffff; font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; letter-spacing: 0.04em; }
.sctk-slip-bar-title { font-family: var(--tk-font-mono); font-size: 12px; font-weight: 700; letter-spacing: 0.02em; color: #ffffff; white-space: nowrap; }
.sctk-slip-actions { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.sctk-slip-btn-print { height: 24px; padding: 0 12px; background: #0466c8; border: 1px solid #0466c8; color: #ffffff; border-radius: 4px; font-size: 11px; font-weight: 600; cursor: pointer; }
.sctk-slip-btn-print:hover { background: #0353a4; border-color: #0353a4; }
.sctk-slip-btn-cancel { height: 24px; padding: 0 10px; background: transparent; border: 1px solid #5c677d; color: #e2e8f0; border-radius: 4px; font-size: 11px; font-weight: 600; cursor: pointer; }
.sctk-slip-btn-cancel:hover { background: #002855; color: #ffffff; }
.sctk-slip-controls-row { display: flex; flex-wrap: nowrap; align-items: center; justify-content: space-between; gap: 10px 14px; padding-top: 6px; border-top: 1px solid #002855; }
.sctk-slip-shipping-row { justify-content: flex-start; min-height: 24px; flex-wrap: wrap; }
.sctk-slip-toggles { display: flex; align-items: center; gap: 14px; flex-wrap: nowrap; }
.sctk-slip-toggle { display: inline-flex; align-items: center; gap: 7px; cursor: pointer; user-select: none; margin: 0; }
.sctk-slip-toggle-input { position: absolute; opacity: 0; width: 0; height: 0; pointer-events: none; }
.sctk-slip-toggle-track { position: relative; width: 30px; height: 16px; border-radius: 999px; background: #5c677d; border: 1px solid #7d8597; transition: background 0.15s ease; flex-shrink: 0; }
.sctk-slip-toggle-thumb { position: absolute; top: 2px; left: 2px; width: 10px; height: 10px; border-radius: 50%; background: #ffffff; transition: transform 0.15s ease; }
.sctk-slip-toggle-input:checked + .sctk-slip-toggle-track { background: #059669; border-color: #34d399; }
.sctk-slip-toggle-input:checked + .sctk-slip-toggle-track .sctk-slip-toggle-thumb { transform: translateX(14px); }
.sctk-slip-toggle-input:focus-visible + .sctk-slip-toggle-track { outline: 2px solid #0466c8; outline-offset: 2px; }
.sctk-slip-toggle-text { display: flex; flex-direction: column; line-height: 1.15; }
.sctk-slip-toggle-label { font-size: 10.5px; font-weight: 600; color: #f8fafc; }
.sctk-slip-toggle-helper { font-size: 9px; color: #979dac; }
.sctk-slip-field { display: inline-flex; align-items: center; gap: 6px; flex-shrink: 0; }
.sctk-slip-field[hidden] { display: none !important; }
.sctk-slip-field-label { font-size: 10px; font-weight: 600; color: #cbd5e1; white-space: nowrap; }
.sctk-slip-required { color: #f87171; }
.sctk-slip-method-group { display: inline-flex; border: 1px solid #5c677d; border-radius: 4px; overflow: hidden; }
.sctk-slip-method-group.is-error { border-color: #f87171; box-shadow: 0 0 0 2px rgba(248, 113, 113, 0.35); }
.sctk-slip-method-btn { height: 22px; padding: 0 8px; border: 0; border-right: 1px solid #5c677d; background: #001845; color: #e2e8f0; font-size: 10px; font-weight: 600; cursor: pointer; white-space: nowrap; }
.sctk-slip-method-btn:last-child { border-right: 0; }
.sctk-slip-method-btn:hover { background: #002855; color: #ffffff; }
.sctk-slip-method-btn.is-active { background: #0466c8; color: #ffffff; }
.sctk-slip-method-btn:focus-visible { outline: 2px solid #93c5fd; outline-offset: -2px; }
.sctk-slip-tracking-wrap { position: relative; display: inline-flex; align-items: center; }
.sctk-slip-input { height: 22px; padding: 0 6px; border: 1px solid #5c677d; border-radius: 4px; background: #ffffff; color: #001233; font-family: var(--tk-font-mono); font-size: 10.5px; }
.sctk-slip-input:focus { outline: none; border-color: #0466c8; box-shadow: 0 0 0 2px rgba(4, 102, 200, 0.3); }
.sctk-slip-input.is-error { border-color: #f87171; box-shadow: 0 0 0 2px rgba(248, 113, 113, 0.3); }
.sctk-slip-tracking-input { width: 205px; padding-right: 20px; font-variant-numeric: tabular-nums; }
.sctk-slip-tracking-clear { position: absolute; right: 2px; top: 50%; transform: translateY(-50%); width: 16px; height: 16px; border: 0; background: transparent; color: #5c677d; font-size: 13px; line-height: 1; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; padding: 0; }
.sctk-slip-tracking-clear[hidden] { display: none; }
.sctk-slip-tracking-clear:hover { color: #001233; }
.sctk-slip-tracking-hint { font-family: var(--tk-font-mono); font-size: 9.5px; color: #cbd5e1; white-space: nowrap; }
.sctk-slip-tracking-hint.is-valid { color: #34d399; }
.sctk-slip-tracking-hint.is-error { color: #f87171; font-weight: 600; }
.sctk-slip-date-input { width: 122px; }
/* The sheet is a preview of paper, so it stays crisp monochrome dark-on-white in both themes. */
.sctk-slip-sheet { --sctk-paper: #ffffff; --sctk-ink: #111111; --sctk-muted: #444444; --sctk-rule: #999999; --sctk-rule-light: #d0d0d0; flex: 1 1 auto; display: flex; flex-direction: column; overflow-y: auto; padding: 24px 28px; background: var(--sctk-paper); color: var(--sctk-ink); text-align: left; font-size: 11.5px; line-height: 1.4; }
.sctk-slip-sheet h2, .sctk-slip-sheet h3 { margin: 0; color: inherit; font-family: inherit; }
.sctk-slip-header { display: flex; justify-content: space-between; align-items: flex-start; gap: 16px; padding-bottom: 10px; border-bottom: 2px solid var(--sctk-ink); flex-shrink: 0; }
.sctk-slip-brand-wrap { display: flex; flex-direction: column; align-items: flex-start; gap: 4px; }
.sctk-slip-brand { display: block; line-height: 0; }
.sctk-slip-logo { display: block; height: 50px; width: auto; }
.sctk-slip-sr-only { position: absolute; width: 1px; height: 1px; padding: 0; margin: -1px; overflow: hidden; clip: rect(0, 0, 0, 0); white-space: nowrap; border: 0; }
.sctk-slip-url { font-family: var(--tk-font-mono); font-size: 10.5px; color: var(--sctk-muted); }
.sctk-slip-meta { text-align: right; flex-shrink: 0; }
.sctk-slip-meta h2 { font-family: var(--tk-font-mono); font-size: 18px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; margin-bottom: 3px; line-height: 1.05; }
.sctk-slip-meta-grid { display: grid; grid-template-columns: auto auto; justify-content: end; column-gap: 6px; row-gap: 1px; font-family: var(--tk-font-mono); font-size: 10px; line-height: 1.25; font-variant-numeric: tabular-nums; }
.sctk-slip-meta-label { color: var(--sctk-muted); text-align: right; white-space: nowrap; }
.sctk-slip-meta-value { font-weight: 600; text-align: left; white-space: nowrap; }
.sctk-slip-parties { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin: 14px 0; flex-shrink: 0; }
.sctk-slip-party { border: 1px solid var(--sctk-ink); padding: 8px 10px; font-size: 11.5px; background: #ffffff; }
.sctk-slip-party h3 { margin: 0 0 6px; padding-bottom: 4px; border-bottom: 1px solid var(--sctk-rule-light); font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; }
.sctk-slip-address { line-height: 1.4; }
.sctk-slip-member { margin-top: 8px; padding-top: 4px; border-top: 1px solid var(--sctk-rule-light); font-size: 10.5px; font-family: var(--tk-font-mono); font-weight: 600; }
.sctk-slip-sheet section { margin-bottom: 14px; flex-shrink: 0; }
.sctk-slip-sheet section[hidden] { display: none !important; }
.sctk-slip-section-head { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin-bottom: 5px; }
.sctk-slip-sheet section h3 { font-size: 12px; font-weight: 700; }
.sctk-slip-count-badge { font-family: var(--tk-font-mono); font-size: 9.5px; font-weight: 600; padding: 1px 6px; border: 1px solid var(--sctk-rule); border-radius: 3px; color: var(--sctk-ink); background: #ffffff; white-space: nowrap; }
.sctk-slip-sheet table { width: 100%; border-collapse: collapse; color: inherit; font-size: 11px; background: #ffffff; }
.sctk-slip-sheet th, .sctk-slip-sheet td { padding: 3px 6px; border: 1px solid var(--sctk-rule); text-align: left; vertical-align: middle; }
.sctk-slip-sheet th { font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; border-bottom: 1.5px solid var(--sctk-ink); background: #ffffff; }
.sctk-slip-sheet tr > :nth-child(-n+4) { width: 1%; white-space: nowrap; }
.sctk-slip-check-cell { text-align: center !important; }
.sctk-slip-check { width: 13px; height: 13px; margin: 0; accent-color: #111111; vertical-align: middle; cursor: pointer; }
.sctk-slip-num { font-family: var(--tk-font-mono); font-variant-numeric: tabular-nums; text-align: right !important; }
.sctk-slip-notes { font-family: var(--tk-font-mono); font-size: 10px; }
.sctk-slip-total { margin-top: 4px; text-align: right; font-family: var(--tk-font-mono); font-size: 10.5px; font-weight: 700; }
.sctk-slip-footer { margin-top: auto; padding-top: 12px; border-top: 2px solid var(--sctk-ink); display: flex; align-items: center; justify-content: space-between; gap: 16px; flex-shrink: 0; }
.sctk-slip-footer-text { flex: 1 1 auto; display: flex; flex-direction: column; justify-content: center; gap: 6px; font-size: 11px; }
.sctk-slip-footer-meta { display: flex; flex-wrap: wrap; gap: 6px 18px; font-family: var(--tk-font-mono); font-size: 10.5px; font-variant-numeric: tabular-nums; }
.sctk-slip-footer-meta-item[hidden] { display: none !important; }
.sctk-slip-footer-val { font-weight: 700; }
.sctk-slip-footer-note { color: var(--sctk-ink); font-size: 11px; }
.sctk-slip-qr { flex-shrink: 0; display: flex; flex-direction: column; align-items: center; gap: 3px; }
.sctk-slip-qr[hidden] { display: none !important; }
.sctk-slip-qr-frame { width: 72px; height: 72px; padding: 3px; border: 1px solid var(--sctk-ink); background: #ffffff; display: flex; align-items: center; justify-content: center; }
.sctk-slip-qr-svg { width: 100%; height: 100%; display: block; }
.sctk-slip-qr-caption { font-family: var(--tk-font-mono); font-size: 8.5px; font-weight: 700; letter-spacing: 0.04em; color: var(--sctk-ink); white-space: nowrap; }
@media print {
  body.sctk-slip-open { padding: 0 !important; background: #ffffff !important; }
  body.sctk-slip-open > *:not(#sctk-slip-overlay), body.sctk-slip-open .sctk-slip-controls { display: none !important; }
  body.sctk-slip-open #sctk-slip-overlay { position: static; display: block; padding: 0; background: none; }
  body.sctk-slip-open .sctk-slip-dialog { display: block; width: 100%; max-height: none; border: 0; box-shadow: none; overflow: visible; }
  body.sctk-slip-open .sctk-slip-sheet { display: block; overflow: visible; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sctk-slip-sheet tr, .sctk-slip-party, .sctk-slip-footer { break-inside: avoid; }
  .sctk-slip-footer { margin-top: 16px; }
}

/* Quick Add Grid Enhancer. Lives here, not in SETTINGS_CSS: the grid renders on
   page load, and SETTINGS_CSS is only injected once the settings dialog opens. */
table tr td .tk-inline-add,
.table tr td .tk-inline-add,
.table td .tk-inline-add,
.tk-inline-add {
    display: inline-flex !important;
    flex-direction: row !important;
    align-items: center !important;
    flex-wrap: nowrap !important;
    margin-top: 4px !important;
    margin-bottom: 2px !important;
    width: max-content !important;
    min-width: 0 !important;
    max-width: 100% !important;
    vertical-align: middle !important;
    opacity: 0.95;
    transition: opacity 0.2s ease-in-out;
}
.tk-inline-add:hover {
    opacity: 1;
}
table tr td input.tk-qty-input,
.table tr td input.tk-qty-input,
.table td input.tk-qty-input,
input.tk-qty-input {
    width: 28px !important;
    min-width: 28px !important;
    max-width: 28px !important;
    flex: 0 0 28px !important;
    height: 22px !important;
    text-align: center !important;
    border: 1px solid var(--tk-border-strong) !important;
    border-right: none !important;
    border-radius: var(--tk-radius-sm) 0 0 var(--tk-radius-sm) !important;
    font-size: 11px !important;
    font-family: var(--tk-font-mono) !important;
    padding: 0 !important;
    margin: 0 !important;
    outline: none !important;
    background: var(--tk-bg-elevated) !important;
    color: var(--tk-text) !important;
    box-sizing: border-box !important;
    line-height: 20px !important;
    -moz-appearance: textfield;
}
.tk-qty-input::-webkit-outer-spin-button,
.tk-qty-input::-webkit-inner-spin-button {
    -webkit-appearance: none;
    margin: 0;
}
.tk-qty-input:focus {
    border-color: var(--tk-accent) !important;
}
table tr td button.tk-add-btn,
.table tr td button.tk-add-btn,
.table td button.tk-add-btn,
button.tk-add-btn {
    width: 24px !important;
    min-width: 24px !important;
    max-width: 24px !important;
    flex: 0 0 24px !important;
    height: 22px !important;
    background: var(--tk-accent) !important;
    color: #ffffff !important;
    border: 1px solid var(--tk-accent) !important;
    border-radius: 0 var(--tk-radius-sm) var(--tk-radius-sm) 0 !important;
    padding: 0 !important;
    margin: 0 !important;
    font-size: 12px !important;
    font-family: var(--tk-font-ui) !important;
    font-weight: 700 !important;
    cursor: pointer !important;
    transition: background-color 0.2s ease-in-out, border-color 0.2s ease-in-out !important;
    box-sizing: border-box !important;
    display: inline-flex !important;
    align-items: center !important;
    justify-content: center !important;
    line-height: 1 !important;
    user-select: none !important;
}
.tk-add-btn:hover:not(:disabled) {
    background: var(--tk-blue) !important;
    border-color: var(--tk-blue) !important;
}
.tk-add-btn:disabled {
    background: var(--tk-border-strong) !important;
    border-color: var(--tk-border-strong) !important;
    color: var(--tk-text-muted) !important;
    cursor: not-allowed !important;
}
.tk-add-btn.tk-add-btn-success {
    background: var(--tk-green) !important;
    border-color: var(--tk-green) !important;
    color: #ffffff !important;
}
.tk-add-btn.tk-add-btn-error {
    background: var(--tk-red) !important;
    border-color: var(--tk-red) !important;
    color: #ffffff !important;
}
`;
  var SETTINGS_CSS = `
/* ---- Settings dialog ----
   Tokens only: every colour, size and radius comes from :root, so light and
   dark need no rules of their own here. */
#tk-settings-overlay { position: fixed; inset: 0; z-index: var(--tk-z-modal); background: rgba(0, 18, 51, 0.45); display: flex; align-items: center; justify-content: center; font-family: var(--tk-font-ui); }
#tk-settings-panel { box-sizing: border-box; background: var(--tk-bg-elevated); color: var(--tk-text); width: min(880px, 94vw); height: min(640px, 88vh); border-radius: var(--tk-radius-md); border: 1px solid var(--tk-border-strong); box-shadow: var(--tk-shadow-elevated); display: flex; flex-direction: column; overflow: hidden; text-align: left; font-size: var(--tk-text-md); line-height: 1.4; }
#tk-settings-panel *, #tk-settings-panel *::before, #tk-settings-panel *::after { box-sizing: border-box; }
#tk-settings-panel [hidden] { display: none !important; }
#tk-settings-panel :focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
#tk-settings-panel h2, #tk-settings-panel h3, #tk-settings-panel h4, #tk-settings-panel p { margin: 0; text-align: left; }

/* Header */
#tk-settings-header { display: flex; align-items: center; gap: var(--tk-space-2); padding: var(--tk-space-2) var(--tk-space-4); border-bottom: 1px solid var(--tk-border-subtle, var(--tk-border)); background: var(--tk-bg-base); flex-shrink: 0; }
.tk-settings-mark { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: var(--tk-radius-sm); background: var(--tk-accent); color: #ffffff; font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); font-weight: 700; }
#tk-settings-title { font-size: var(--tk-text-lg); font-weight: 700; color: var(--tk-text); }
.tk-settings-version { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); color: var(--tk-text-muted); }
#tk-settings-close { margin-left: auto; display: inline-flex; align-items: center; justify-content: center; width: var(--tk-control-h); height: var(--tk-control-h); background: transparent; border: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); cursor: pointer; }
#tk-settings-close:hover { background: var(--tk-red); border-color: var(--tk-red); color: #ffffff; }

/* Body: sidebar + content */
#tk-settings-body { display: grid; grid-template-columns: 216px minmax(0, 1fr); flex: 1 1 auto; min-height: 0; }
#tk-settings-nav { display: flex; flex-direction: column; gap: var(--tk-space-1); padding: var(--tk-space-3); border-right: 1px solid var(--tk-border-subtle, var(--tk-border)); background: var(--tk-bg-base); overflow-y: auto; }
.tk-nav-search { position: relative; margin-bottom: var(--tk-space-2); }
.tk-nav-search .tk-input { width: 100%; padding-right: 28px; }
.tk-nav-search .tk-kbd { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); pointer-events: none; }
.tk-nav-group-label, .tk-nav-group-toggle { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tk-text-muted); padding: var(--tk-space-2) var(--tk-space-2) var(--tk-space-1); }
.tk-nav-group-toggle { display: flex; align-items: center; justify-content: space-between; width: 100%; background: transparent; border: none; border-top: 1px solid var(--tk-border-subtle, var(--tk-border)); margin-top: var(--tk-space-2); padding-top: var(--tk-space-3); cursor: pointer; text-align: left; }
.tk-nav-group-toggle:hover { color: var(--tk-text); }
.tk-nav-group-toggle .tk-icon { transition: transform 0.15s ease; }
.tk-nav-group-toggle[aria-expanded="true"] .tk-icon { transform: rotate(180deg); }
.tk-nav-list { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 1px; }
.tk-nav-link, .tk-nav-link:visited { display: flex; align-items: center; gap: var(--tk-space-2); min-height: var(--tk-control-h); padding: 0 var(--tk-space-2); border-radius: var(--tk-radius-sm); color: var(--tk-text); text-decoration: none; font-size: var(--tk-text-md); border-left: 2px solid transparent; }
.tk-nav-link:hover { background: var(--tk-bg-hover); text-decoration: none; }
.tk-nav-link[aria-current="page"] { background: var(--tk-bg-elevated); border-left-color: var(--tk-accent); color: var(--tk-accent-text, var(--tk-accent)); font-weight: 600; }
.tk-nav-link.tk-nav-dim { opacity: 0.45; }
.tk-nav-label { flex: 1 1 auto; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tk-nav-count, .tk-nav-badge { flex-shrink: 0; font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); color: var(--tk-text-muted); padding: 0 6px; border-radius: 9px; border: 1px solid var(--tk-border-subtle, var(--tk-border)); line-height: 16px; }
.tk-nav-count { color: var(--tk-accent-text, var(--tk-accent)); border-color: var(--tk-accent); }

#tk-settings-content { overflow-y: auto; padding: var(--tk-space-4) var(--tk-space-5) var(--tk-space-5); min-width: 0; }
.tk-settings-section + .tk-settings-section { margin-top: var(--tk-space-5); }
.tk-section-head { margin-bottom: var(--tk-space-4); }
.tk-section-head h3 { font-size: var(--tk-text-xl); font-weight: 700; color: var(--tk-text); }
.tk-section-head h3:focus { outline: none; }
.tk-section-summary { color: var(--tk-text-muted); font-size: var(--tk-text-sm); margin-top: 2px; }
.tk-settings-empty { display: flex; flex-direction: column; align-items: flex-start; gap: var(--tk-space-2); padding: var(--tk-space-5) 0; color: var(--tk-text-muted); }

/* Search: hide misses, reveal collapsed content */
#tk-settings-content.tk-searching .tk-pane-inactive,
#tk-settings-content.tk-searching .tk-collapsed,
#tk-settings-content.tk-searching .tk-cond-hidden,
#tk-settings-content.tk-searching .tk-filter-hidden { display: block !important; }
.tk-pane-inactive, .tk-collapsed, .tk-cond-hidden, .tk-filter-hidden { display: none !important; }
#tk-settings-content.tk-searching .tk-search-miss { display: none !important; }

/* Groups and rows */
.tk-settings-group { margin-bottom: var(--tk-space-5); }
.tk-group-head { display: flex; align-items: center; justify-content: space-between; gap: var(--tk-space-2); margin-bottom: var(--tk-space-1); }
.tk-group-head h4 { font-size: var(--tk-text-sm); font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; color: var(--tk-text-muted); font-family: var(--tk-font-mono); }
.tk-group-desc { font-size: var(--tk-text-sm); color: var(--tk-text-muted); margin-bottom: var(--tk-space-2) !important; }
.tk-group-card { border: 1px solid var(--tk-border-subtle, var(--tk-border)); border-radius: var(--tk-radius-md); background: var(--tk-bg-elevated); }
.tk-group-card > * { padding: var(--tk-space-3); }
.tk-group-card > * + * { border-top: 1px solid var(--tk-border-subtle, var(--tk-border)); }
.tk-field-row { display: grid; grid-template-columns: minmax(0, 1fr) minmax(200px, 300px); gap: var(--tk-space-4); align-items: center; }
.tk-field-label { display: block; font-size: var(--tk-text-md); font-weight: 600; color: var(--tk-text); margin: 0; }
.tk-field-hint { font-size: var(--tk-text-sm); color: var(--tk-text-muted); margin-top: 2px; }
.tk-field-control { display: flex; justify-content: flex-end; align-items: center; min-width: 0; }
.tk-field-control > .tk-input, .tk-field-control > .tk-select { width: 100%; }
.tk-subhead { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tk-text-muted); margin-bottom: var(--tk-space-1); }

/* Controls */
#tk-settings-panel .tk-input, #tk-settings-panel .tk-select { height: var(--tk-control-h); padding: 0 var(--tk-space-2); background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-ui); font-size: var(--tk-text-md); min-width: 0; }
#tk-settings-panel .tk-input-mono { font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); }
#tk-settings-panel .tk-input:disabled, #tk-settings-panel .tk-select:disabled { opacity: 0.55; cursor: not-allowed; }
#tk-settings-panel .tk-btn { display: inline-flex; align-items: center; justify-content: center; gap: var(--tk-space-1); height: var(--tk-control-h); padding: 0 var(--tk-space-3); background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-ui); font-size: var(--tk-text-sm); font-weight: 600; cursor: pointer; white-space: nowrap; }
#tk-settings-panel .tk-btn:hover:not(:disabled) { background: var(--tk-bg-hover); border-color: var(--tk-accent); color: var(--tk-text); }
#tk-settings-panel .tk-btn-primary { background: var(--tk-accent); border-color: var(--tk-accent); color: #ffffff; }
#tk-settings-panel .tk-btn-primary:hover:not(:disabled) { background: var(--tk-blue); border-color: var(--tk-blue); color: #ffffff; }
#tk-settings-panel .tk-btn-danger { border-color: var(--tk-red); color: var(--tk-red); }
#tk-settings-panel .tk-btn-danger:hover:not(:disabled) { background: var(--tk-red); border-color: var(--tk-red); color: #ffffff; }
.tk-icon-btn, .tk-link-btn { display: inline-flex; align-items: center; justify-content: center; background: transparent; border: 1px solid transparent; color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); cursor: pointer; font-family: var(--tk-font-ui); }
.tk-icon-btn { width: var(--tk-hit-min); height: var(--tk-hit-min); padding: 0; }
.tk-icon-btn:hover { color: var(--tk-text); border-color: var(--tk-border-strong); }
.tk-link-btn { padding: 0; color: var(--tk-accent-text, var(--tk-accent)); font-size: var(--tk-text-sm); margin-top: var(--tk-space-2); }
.tk-link-btn:hover { text-decoration: underline; }
.tk-kbd { display: inline-flex; align-items: center; justify-content: center; min-width: 18px; height: 18px; padding: 0 4px; border: 1px solid var(--tk-border-strong); border-bottom-width: 2px; border-radius: var(--tk-radius-sm); background: var(--tk-bg-elevated); color: var(--tk-text-muted); font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); line-height: 1; }
.tk-keycap { display: inline-flex; gap: 4px; }

.tk-switch { position: relative; flex-shrink: 0; width: 34px; height: 20px; padding: 0; border-radius: 10px; border: 1px solid var(--tk-border-strong); background: var(--tk-bg-hover); cursor: pointer; transition: background 0.15s ease, border-color 0.15s ease; }
.tk-switch-thumb { position: absolute; top: 2px; left: 2px; width: 14px; height: 14px; border-radius: 50%; background: var(--tk-text-muted); transition: transform 0.15s ease, background 0.15s ease; }
.tk-switch[aria-checked="true"] { background: var(--tk-accent); border-color: var(--tk-accent); }
.tk-switch[aria-checked="true"] .tk-switch-thumb { transform: translateX(14px); background: #ffffff; }

.tk-segmented { display: inline-flex; flex-wrap: wrap; padding: 2px; gap: 2px; border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); background: var(--tk-bg-base); }
.tk-segment { display: inline-flex; align-items: center; gap: 4px; height: calc(var(--tk-control-h) - 6px); padding: 0 var(--tk-space-2); border: none; border-radius: 3px; background: transparent; color: var(--tk-text-muted); font-family: var(--tk-font-ui); font-size: var(--tk-text-sm); font-weight: 600; cursor: pointer; white-space: nowrap; }
.tk-segment:hover { color: var(--tk-text); }
.tk-segment[aria-checked="true"] { background: var(--tk-bg-elevated); color: var(--tk-accent-text, var(--tk-accent)); box-shadow: 0 0 0 1px var(--tk-border-strong); }

.tk-pill { display: inline-flex; align-items: center; height: 18px; padding: 0 8px; border-radius: 9px; font-size: var(--tk-text-xs); font-weight: 700; white-space: nowrap; border: 1px solid currentColor; }
.tk-pill-muted { color: var(--tk-text-muted); }
.tk-pill-green { color: var(--tk-green); background: color-mix(in srgb, var(--tk-green) var(--tk-tint), transparent); }
.tk-pill-amber { color: var(--tk-amber); background: color-mix(in srgb, var(--tk-amber) var(--tk-tint), transparent); }
.tk-pill-red { color: var(--tk-red); background: color-mix(in srgb, var(--tk-red) var(--tk-tint), transparent); }
.tk-pill-blue { color: var(--tk-accent-text, var(--tk-accent)); background: color-mix(in srgb, var(--tk-accent) var(--tk-tint), transparent); }

.tk-range { display: flex; align-items: center; gap: var(--tk-space-2); width: 100%; }
.tk-range input[type="range"] { flex: 1 1 auto; min-width: 0; accent-color: var(--tk-accent); margin: 0; }
#tk-settings-panel .tk-range-number { width: 76px; flex-shrink: 0; text-align: right; font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); }
.tk-range-unit { flex-shrink: 0; width: 22px; font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); color: var(--tk-text-muted); }
.tk-modified-dot { flex-shrink: 0; width: 8px; height: 8px; border-radius: 50%; background: var(--tk-amber); }
#tk-settings-panel .tk-range .tk-modified-dot[hidden] { display: inline-block !important; visibility: hidden; }

/* Footer */
#tk-settings-footer { display: flex; align-items: center; justify-content: space-between; gap: var(--tk-space-3); padding: var(--tk-space-2) var(--tk-space-4); border-top: 1px solid var(--tk-border-subtle, var(--tk-border)); background: var(--tk-bg-base); flex-shrink: 0; }
.tk-save-state { display: inline-flex; align-items: center; gap: var(--tk-space-2); font-size: var(--tk-text-sm); color: var(--tk-text-muted); }
.tk-save-dot { width: 8px; height: 8px; border-radius: 50%; background: var(--tk-border-strong); }
.tk-save-state[data-state="live"] .tk-save-dot { background: var(--tk-green); }
.tk-save-state[data-state="reload"] .tk-save-dot { background: var(--tk-amber); }
.tk-save-state[data-state="reload"] { color: var(--tk-text); }
.tk-footer-actions, .tk-reset-confirm { display: inline-flex; align-items: center; gap: var(--tk-space-2); }
.tk-reset-confirm-text { font-size: var(--tk-text-sm); font-weight: 600; }

/* Toolbar & Badges */
.tk-badge-list { display: flex; flex-direction: column; }
.tk-group-card > .tk-badge-list { padding: var(--tk-space-1) 0; }
.tk-badge-rows { display: flex; flex-direction: column; }
.tk-badge-cluster { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tk-text-muted); padding: var(--tk-space-2) var(--tk-space-3) 2px; }
.tk-badge-row { border-top: 1px solid transparent; border-bottom: 1px solid transparent; }
.tk-badge-row.tk-badge-dragging { opacity: 0.4; }
.tk-badge-row.tk-badge-drop { border-top-color: var(--tk-accent); background: var(--tk-bg-hover); }
.tk-badge-main { display: flex; align-items: center; gap: var(--tk-space-2); min-height: 36px; padding: 0 var(--tk-space-3) 0 var(--tk-space-1); }
.tk-badge-off .tk-badge-preview, .tk-badge-off .tk-badge-name, .tk-badge-off .tk-badge-code { opacity: 0.5; }
.tk-badge-grip { width: var(--tk-hit-min); height: var(--tk-hit-min); padding: 0; background: transparent; border: none; border-radius: var(--tk-radius-sm); color: var(--tk-text-muted); cursor: grab; font-size: 10px; letter-spacing: -3px; line-height: 1; flex-shrink: 0; }
.tk-badge-grip:hover { color: var(--tk-text); background: var(--tk-bg-hover); }
.tk-badge-preview { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; flex-shrink: 0; border-radius: var(--tk-radius-sm); --tk-badge-hue: var(--tk-accent-text, var(--tk-accent)); color: var(--tk-badge-hue); background: color-mix(in srgb, var(--tk-badge-hue) var(--tk-tint), transparent); }
.tk-badge-preview.tk-badge-link-c { --tk-badge-hue: var(--tk-blue); }
.tk-badge-preview.tk-badge-link-y { --tk-badge-hue: var(--tk-amber); }
.tk-badge-preview.tk-badge-link-i { --tk-badge-hue: var(--tk-violet); }
.tk-badge-preview.tk-badge-link-p { --tk-badge-hue: var(--tk-magenta); }
.tk-badge-name { flex: 1 1 auto; min-width: 0; font-weight: 600; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tk-badge-code { flex: 0 1 auto; min-width: 0; max-width: 40%; font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); color: var(--tk-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tk-badge-expand .tk-icon { transition: transform 0.15s ease; }
.tk-badge-expanded .tk-badge-expand .tk-icon { transform: rotate(180deg); }
.tk-badge-details { display: grid; grid-template-columns: 1fr 1fr; gap: var(--tk-space-2) var(--tk-space-3); padding: var(--tk-space-2) var(--tk-space-3) var(--tk-space-3) calc(var(--tk-hit-min) + var(--tk-space-3)); background: var(--tk-bg-base); }
.tk-mini-field { display: flex; flex-direction: column; gap: 2px; min-width: 0; }
.tk-icon-field { grid-column: 1 / -1; }
.tk-icon-picker { display: flex; flex-wrap: wrap; gap: var(--tk-space-1); }
.tk-icon-choice { display: inline-flex; align-items: center; justify-content: center; width: var(--tk-control-h); height: var(--tk-control-h); padding: 0; border: 1px solid var(--tk-border); border-radius: var(--tk-radius-sm); background: var(--tk-bg-elevated); color: var(--tk-text-muted); cursor: pointer; }
.tk-icon-choice:hover { background: var(--tk-bg-hover); color: var(--tk-text); }
.tk-icon-choice.tk-icon-choice-on { border-color: var(--tk-accent); color: var(--tk-accent-text, var(--tk-accent)); background: color-mix(in srgb, var(--tk-accent) var(--tk-tint), transparent); }
.tk-icon-choice:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-icon-choice .tk-icon { width: 16px; height: 16px; }
.tk-mini-label { font-size: var(--tk-text-xs); font-weight: 600; color: var(--tk-text-muted); }
.tk-badge-add { align-self: flex-start; margin: var(--tk-space-2) var(--tk-space-3); }
.tk-feedback-row { display: flex; align-items: center; gap: var(--tk-space-2); padding: var(--tk-space-2) var(--tk-space-3); border-bottom: 1px solid var(--tk-border-subtle); }
.tk-feedback-row .tk-input { flex: 1; }
.tk-feedback-remove { flex-shrink: 0; padding: 0 var(--tk-space-2); }

/* Modules */
.tk-modules-filter { margin-bottom: var(--tk-space-3); }
.tk-modules-list { border: 1px solid var(--tk-border-subtle, var(--tk-border)); border-radius: var(--tk-radius-md); }
.tk-settings-module-row + .tk-settings-module-row { border-top: 1px solid var(--tk-border-subtle, var(--tk-border)); }
.tk-accordion-header { display: flex; align-items: center; gap: var(--tk-space-3); padding: var(--tk-space-2) var(--tk-space-3); cursor: pointer; user-select: none; }
.tk-accordion-header:hover { background: var(--tk-bg-hover); }
.tk-accordion-header-left { display: flex; flex-direction: column; gap: 2px; flex: 1 1 auto; min-width: 0; }
.tk-module-title { display: flex; align-items: center; gap: var(--tk-space-2); flex-wrap: wrap; }
.tk-module-name { font-weight: 600; }
.tk-settings-module-desc { font-size: var(--tk-text-sm); color: var(--tk-text-muted); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.tk-module-meta { flex-shrink: 0; font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); color: var(--tk-text-muted); }
.tk-accordion-toggle-btn { display: inline-flex; align-items: center; justify-content: center; width: var(--tk-hit-min); height: var(--tk-hit-min); background: transparent; border: none; color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); cursor: pointer; flex-shrink: 0; transition: transform 0.15s ease; }
.tk-accordion-open .tk-accordion-toggle-btn { transform: rotate(180deg); color: var(--tk-accent-text, var(--tk-accent)); }
.tk-accordion-body { padding: var(--tk-space-2) var(--tk-space-3) var(--tk-space-3) calc(34px + var(--tk-space-3) * 2); background: var(--tk-bg-base); }
.tk-settings-actions { display: flex; flex-direction: column; gap: var(--tk-space-1); margin-bottom: var(--tk-space-3); }
.tk-action-row { display: flex; align-items: center; gap: var(--tk-space-2); font-size: var(--tk-text-sm); }
.tk-route-preview { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: 2px; }
.tk-route-preview code { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); color: var(--tk-text); }

/* Network */
.tk-preset-wrap { display: flex; flex-direction: column; gap: var(--tk-space-2); }
.tk-preset-cards { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: var(--tk-space-2); }
.tk-preset-card { display: flex; flex-direction: column; align-items: flex-start; gap: 2px; padding: var(--tk-space-2) var(--tk-space-3); background: var(--tk-bg-base); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-md); color: var(--tk-text); cursor: pointer; text-align: left; font-family: var(--tk-font-ui); }
.tk-preset-card:hover { border-color: var(--tk-accent); }
.tk-preset-card[aria-checked="true"] { border-color: var(--tk-accent); box-shadow: inset 0 0 0 1px var(--tk-accent); background: color-mix(in srgb, var(--tk-accent) var(--tk-tint), var(--tk-bg-elevated)); }
.tk-preset-name { font-weight: 700; font-size: var(--tk-text-md); }
.tk-preset-detail { font-size: var(--tk-text-xs); color: var(--tk-text-muted); }
.tk-notice { font-size: var(--tk-text-sm); padding: var(--tk-space-2) var(--tk-space-3); border-left: 3px solid var(--tk-amber); background: color-mix(in srgb, var(--tk-amber) var(--tk-tint), transparent); border-radius: var(--tk-radius-sm); }
.tk-disclosure { display: inline-flex; align-items: center; gap: var(--tk-space-1); margin: 0 0 var(--tk-space-3); padding: 0; background: transparent; border: none; color: var(--tk-accent-text, var(--tk-accent)); font-family: var(--tk-font-ui); font-size: var(--tk-text-md); font-weight: 600; cursor: pointer; }
.tk-disclosure .tk-icon { transition: transform 0.15s ease; }
.tk-disclosure[aria-expanded="true"] .tk-icon { transform: rotate(180deg); }
.tk-custom-body > .tk-segmented { margin-bottom: var(--tk-space-3); }
.tk-cache-row, .tk-copy-row { display: flex; align-items: center; justify-content: space-between; gap: var(--tk-space-3); flex-wrap: wrap; }
.tk-button-row { display: flex; gap: var(--tk-space-2); flex-wrap: wrap; }
.tk-routes-filter { margin-bottom: var(--tk-space-3); }
.tk-help { margin-top: var(--tk-space-2) !important; }
.tk-help a { color: var(--tk-accent-text, var(--tk-accent)); }

/* Diagnostics */
.tk-diag-list { display: grid; grid-template-columns: 150px 1fr; gap: 6px var(--tk-space-4); margin: 0; font-size: var(--tk-text-sm); align-items: baseline; }
.tk-diag-list dt { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--tk-text-muted); }
.tk-diag-list dd { margin: 0; word-break: break-word; color: var(--tk-text); }
.tk-contract-list { list-style: none; margin: 0; padding: 0; font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); line-height: 1.6; }
.tk-contract-list li { display: flex; align-items: center; gap: 4px; }
.tk-contract-list li.ok { color: var(--tk-text-muted); }
.tk-contract-list li.ok .tk-icon { color: var(--tk-green); }
.tk-contract-list li.bad { color: var(--tk-red); font-weight: 700; }
.tk-report-fallback { flex-basis: 100%; }

.tk-settings-hint { font-size: var(--tk-text-sm); color: var(--tk-text-muted); margin-top: 2px; line-height: 1.35; }
.tk-settings-field { margin-bottom: var(--tk-space-3); }
.tk-settings-field label { display: block; font-size: var(--tk-text-sm); font-weight: 600; margin-bottom: 3px; }

/* Route editor */
.tk-route-editor { text-align: left; }
.tk-route-editor-title { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); letter-spacing: 0.06em; text-transform: uppercase; color: var(--tk-text-muted); margin-bottom: var(--tk-space-1); }
.tk-route-rows { display: flex; flex-direction: column; gap: var(--tk-space-1); }
.tk-route-row { display: flex; gap: var(--tk-space-1); align-items: center; }
.tk-route-row input[type="text"] { flex: 1 1 auto; min-width: 0; height: var(--tk-control-h); padding: 0 var(--tk-space-2); background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); }
.tk-route-row.tk-route-row-invalid input[type="text"] { border-color: var(--tk-red); }
.tk-route-row select { flex-shrink: 0; height: var(--tk-control-h); padding: 0 var(--tk-space-1); background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-size: var(--tk-text-sm); font-family: var(--tk-font-ui); }
.tk-route-remove-btn { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: var(--tk-control-h); height: var(--tk-control-h); background: transparent; border: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); cursor: pointer; }
.tk-route-remove-btn:hover { background: var(--tk-red); border-color: var(--tk-red); color: #ffffff; }
.tk-route-add-btn { display: inline-flex; align-items: center; gap: 4px; margin-top: var(--tk-space-2); height: var(--tk-control-h); padding: 0 var(--tk-space-2); background: var(--tk-bg-elevated); border: 1px solid var(--tk-border-strong); color: var(--tk-accent-text, var(--tk-accent)); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-ui); font-size: var(--tk-text-sm); font-weight: 600; cursor: pointer; }
.tk-route-add-btn:hover { border-color: var(--tk-accent); background: var(--tk-bg-hover); }
.tk-route-error { font-size: var(--tk-text-xs); color: var(--tk-red); margin-top: 3px; line-height: 1.3; }

/* RegEx & Route testers */
.tk-tester-pane { display: flex; flex-direction: column; gap: var(--tk-space-3); width: 100%; }
.tk-tester-row { display: flex; gap: var(--tk-space-2); align-items: center; flex-wrap: wrap; }
.tk-tester-row-input { flex: 1 1 auto; min-width: 0; }
.tk-tester-input { width: 100%; height: var(--tk-control-h-lg); padding: 0 var(--tk-space-2); background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); }
.tk-tester-textarea { width: 100%; min-height: 80px; padding: var(--tk-space-2); background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); resize: vertical; line-height: 1.4; }
.tk-regex-flags { display: flex; gap: var(--tk-space-2); align-items: center; user-select: none; }
.tk-regex-flag-label { display: inline-flex; align-items: center; gap: 3px; font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); cursor: pointer; color: var(--tk-text-muted); }
.tk-regex-flag-label input { accent-color: var(--tk-accent); margin: 0; }
.tk-preset-chips { display: flex; gap: var(--tk-space-1); flex-wrap: wrap; margin-top: var(--tk-space-1); }
.tk-preset-chip { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); background: var(--tk-bg-base); color: var(--tk-text-muted); border: 1px solid var(--tk-border-strong); border-radius: 12px; padding: 2px 8px; cursor: pointer; user-select: none; }
.tk-preset-chip:hover { border-color: var(--tk-accent); color: var(--tk-accent-text, var(--tk-accent)); background: var(--tk-bg-hover); }
.tk-tester-status-bar { display: flex; align-items: center; justify-content: space-between; gap: var(--tk-space-2); padding: var(--tk-space-2) var(--tk-space-3); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); font-weight: 700; background: var(--tk-bg-base); border: 1px solid var(--tk-border-strong); }
.tk-status-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: var(--tk-radius-sm); font-size: var(--tk-text-xs); font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; border: 1px solid currentColor; }
.tk-status-badge.matched { color: var(--tk-green); background: color-mix(in srgb, var(--tk-green) var(--tk-tint), transparent); }
.tk-status-badge.unmatched, .tk-status-badge.error { color: var(--tk-red); background: color-mix(in srgb, var(--tk-red) var(--tk-tint), transparent); }
.tk-status-badge.disabled { color: var(--tk-text-muted); }
.tk-regex-highlight-box { background: var(--tk-bg-base); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); padding: var(--tk-space-2) var(--tk-space-3); font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); line-height: 1.5; max-height: 160px; overflow-y: auto; white-space: pre-wrap; word-break: break-all; }
.tk-regex-match-hl { background: color-mix(in srgb, var(--tk-accent) 30%, transparent); color: var(--tk-text); border-bottom: 2px solid var(--tk-accent); border-radius: 2px; padding: 0 1px; font-weight: 700; }
.tk-regex-groups-table { width: 100%; border-collapse: collapse; font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); margin-top: var(--tk-space-1); }
.tk-regex-groups-table th { text-align: left; padding: 4px 6px; border-bottom: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); font-size: var(--tk-text-xs); text-transform: uppercase; }
.tk-regex-groups-table td { padding: 4px 6px; border-bottom: 1px solid var(--tk-border-subtle, var(--tk-border)); color: var(--tk-text); word-break: break-all; }
.tk-route-card { border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); padding: var(--tk-space-2) var(--tk-space-3); background: var(--tk-bg-base); display: flex; flex-direction: column; gap: 4px; }
.tk-route-card-header { display: flex; align-items: center; justify-content: space-between; gap: var(--tk-space-2); }
.tk-route-card-title { font-weight: 700; font-size: var(--tk-text-md); color: var(--tk-text); }
.tk-route-rules-list { font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); margin-top: 4px; display: flex; flex-direction: column; gap: 2px; }
.tk-route-rule-item { display: flex; align-items: center; gap: 6px; color: var(--tk-text-muted); }
.tk-route-rule-item.pass { color: var(--tk-green); }
.tk-route-rule-item.fail { color: var(--tk-red); }

@media (prefers-reduced-motion: reduce) {
    #tk-settings-panel * { transition: none !important; }
}

/* Narrow: sidebar stacks above the content */
@media (max-width: 720px) {
    #tk-settings-panel { width: 100vw; height: 100vh; border-radius: 0; }
    #tk-settings-body { grid-template-columns: minmax(0, 1fr); grid-template-rows: auto minmax(0, 1fr); }
    #tk-settings-nav { border-right: none; border-bottom: 1px solid var(--tk-border-subtle, var(--tk-border)); max-height: 38vh; }
    .tk-field-row { grid-template-columns: minmax(0, 1fr); gap: var(--tk-space-2); }
    .tk-field-control { justify-content: flex-start; }
    .tk-preset-cards { grid-template-columns: repeat(2, minmax(0, 1fr)); }
    .tk-badge-details { grid-template-columns: minmax(0, 1fr); padding-left: var(--tk-space-3); }
    .tk-route-row { flex-wrap: wrap; }
    .tk-route-row input[type="text"] { flex-basis: 100%; }
    #tk-settings-footer { flex-wrap: wrap; }
}
`;

  // src/ui/dropdown.js
  function closeAllDropdowns(except = null) {
    document.querySelectorAll(".tk-dropdown.tk-show").forEach((el3) => {
      if (el3 === except) return;
      el3.classList.remove("tk-show");
      el3.querySelector("[aria-expanded]")?.setAttribute("aria-expanded", "false");
    });
  }
  var itemsOf = (dropdown) => Array.from(dropdown.querySelectorAll('.tk-dropdown-content a, .tk-dropdown-content button, .tk-dropdown-content [role="button"]')).filter((el3) => el3.offsetParent !== null || el3.hidden === false);
  function initDropdown(dropdown, trigger) {
    trigger.setAttribute("aria-expanded", "false");
    trigger.setAttribute("aria-haspopup", "true");
    const setOpen = (open) => {
      dropdown.classList.toggle("tk-show", open);
      trigger.setAttribute("aria-expanded", String(open));
    };
    trigger.addEventListener("click", (e) => {
      e.preventDefault();
      const willOpen = !dropdown.classList.contains("tk-show");
      closeAllDropdowns(dropdown);
      setOpen(willOpen);
      if (willOpen) itemsOf(dropdown)[0]?.focus();
    });
    dropdown.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        setOpen(false);
        trigger.focus();
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp" && e.key !== "Home" && e.key !== "End") return;
      const items = itemsOf(dropdown);
      if (items.length === 0) return;
      e.preventDefault();
      const current2 = items.indexOf(document.activeElement);
      const next = {
        ArrowDown: current2 < 0 ? 0 : (current2 + 1) % items.length,
        ArrowUp: current2 < 0 ? items.length - 1 : (current2 - 1 + items.length) % items.length,
        Home: 0,
        End: items.length - 1
      }[e.key];
      items[next].focus();
    });
  }
  function initDropdownDismissal() {
    document.addEventListener("click", (e) => {
      if (!e.target.closest(".tk-dropdown")) closeAllDropdowns();
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") closeAllDropdowns();
    });
  }

  // src/ui/tooltip.js
  var TOOLTIP_ID = "tk-tooltip";
  var TARGET_SELECTOR = [
    "#tk-center-context > .sctk-badge",
    "#tk-center-context > .tk-hotlink-btn",
    "#tk-pinned .tk-dropbtn",
    "#tk-settings-trigger"
  ].join(", ");
  var GAP2 = 6;
  var EDGE2 = 4;
  var attachedRoots = /* @__PURE__ */ new WeakSet();
  var current = null;
  function tooltipElement() {
    let el3 = document.getElementById(TOOLTIP_ID);
    if (!el3) {
      el3 = document.createElement("div");
      el3.id = TOOLTIP_ID;
      el3.setAttribute("role", "tooltip");
      el3.hidden = true;
      document.body.appendChild(el3);
    }
    return el3;
  }
  function findTarget(root, node) {
    if (!node || typeof node.closest !== "function") return null;
    const target = node.closest(TARGET_SELECTOR);
    if (!target || !root.contains(target) || target.closest(".tk-dropdown-content")) return null;
    return target;
  }
  var isIconMode = (root) => root.dataset.display === "icon";
  function restoreTitle(target) {
    if (target.dataset.tkTip && !target.getAttribute("title")) {
      target.setAttribute("title", target.dataset.tkTip);
    }
  }
  function place(target, el3) {
    const anchor = target.getBoundingClientRect();
    const tip = el3.getBoundingClientRect();
    const viewportW = document.documentElement.clientWidth || window.innerWidth || 0;
    const viewportH = window.innerHeight || 0;
    let left = anchor.left + anchor.width / 2 - tip.width / 2;
    left = Math.max(EDGE2, Math.min(left, viewportW - tip.width - EDGE2));
    let top = anchor.bottom + GAP2;
    if (viewportH && top + tip.height > viewportH - EDGE2) top = anchor.top - GAP2 - tip.height;
    el3.style.left = `${Math.round(left)}px`;
    el3.style.top = `${Math.round(Math.max(EDGE2, top))}px`;
  }
  function show(root, target) {
    if (!isIconMode(root)) {
      restoreTitle(target);
      return;
    }
    const title = target.getAttribute("title");
    if (title) {
      target.dataset.tkTip = title;
      target.removeAttribute("title");
    }
    const text = target.dataset.tkTip;
    if (!text) return;
    if (current && current !== target) current.removeAttribute("aria-describedby");
    const el3 = tooltipElement();
    el3.textContent = text;
    el3.hidden = false;
    current = target;
    target.setAttribute("aria-describedby", TOOLTIP_ID);
    place(target, el3);
  }
  function hide() {
    const el3 = document.getElementById(TOOLTIP_ID);
    if (el3) el3.hidden = true;
    if (current) current.removeAttribute("aria-describedby");
    current = null;
  }
  var Tooltip = {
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
        if (next && typeof next.closest === "function" && current.contains(next)) return;
        hide();
      };
      root.addEventListener("pointerover", onEnter);
      root.addEventListener("focusin", onEnter);
      root.addEventListener("pointerout", onLeave);
      root.addEventListener("focusout", onLeave);
      root.addEventListener("click", hide);
      document.addEventListener("keydown", (e) => {
        if (e.key === "Escape") hide();
      });
      window.addEventListener("scroll", hide, { passive: true, capture: true });
    },
    hide
  };

  // src/ui/toolbar.js
  var HOTLINK_ICON_DEFAULTS = Object.freeze({
    top: "toTop",
    bottom: "toBottom",
    search: "search",
    year: "calYear"
  });
  function markClusterStarts(container) {
    let previous = null;
    Array.from(container.children).forEach((child, index) => {
      const cluster = child.dataset.cluster || null;
      child.classList.toggle("tk-cluster-start", index > 0 && cluster !== previous);
      previous = cluster;
    });
  }
  function appendShortcutBadges(container, sid, label = "Set", displayMode = Config.global?.toolbarButtonDisplay || "both", parentSid = null) {
    renderBadgeSet(container, sid, {
      include: getToolbarBadges(),
      onPin: (e) => {
        e.preventDefault();
        const pageUrl = window.location.href;
        const added = Pins.add({
          id: sid,
          name: label,
          url: pageUrl,
          year: Utils.extractYear(label, pageUrl)
        });
        if (!added) return;
        Toolbar.renderPins();
        showToast({ message: `Pinned: <b>${Utils.escape.html(label)}</b>` });
      },
      onExport: (e) => {
        e.preventDefault();
        const fullUrl = Utils.toFullUrl(`/Checklist.cfm/sid/${sid}/`);
        Log(`[CLIENT] Toolbar CSV Export button clicked for set ID ${sid} (${label}) — ${fullUrl}`, "info", "client");
        exportSetCSV(sid, label);
      },
      onExportHierarchy: (e) => {
        e.preventDefault();
        Log(`[CLIENT] Toolbar Hierarchy CSV Export button clicked for set ID ${sid} (${label})`, "info", "client");
        exportSingleParentSetHierarchy(sid, label);
      },
      displayMode,
      parentSid
    });
  }
  function cleanDocTitle(rawTitle) {
    let t = (rawTitle !== void 0 ? rawTitle : typeof document !== "undefined" ? document.title : "") || "";
    t = t.replace(/\s*([|-])\s*(Trading Card Database|TCDB).*/i, "");
    t = t.replace(
      /^(Collection(\s+[^-\n]+)?|.*?'s\s+Collection|Rookies|Errors(\s*\/\s*Variations)?|Gallery|Packaging|Trivia|Comments|Member\s+Ratings|Ratings|Price\s+Guide|Pricing|Overview|Hall\s+of\s+(?:Famers|Teams|Fame)|Teams|Coaches|Umpires|External\s+Links|Contributors|Sell\s+Sheets(\s*\/\s*Ads)?|Videos|Glossary|Card\s+Rankings)\s*-\s*/i,
      ""
    );
    t = t.replace(
      /\s*(?:-\s*|\b(?:Baseball|Basketball|Football|Hockey|Soccer|Racing|Golf|Boxing|MMA|Wrestling|Bowling|Tennis|Track\s+(?:&|and)\s+Field|Multi-Sport|Non-Sport|Gaming|College)\s+)?(Inserts and Related Sets|Inserts & Related Sets|Inserts|Checklist|Overview|Cards|For Sale\/Trade|For Sale|Trade|Wantlist|Add Multiples(\s+Text)?|Add\/Edit|Member Ratings|Ratings|User Comments|Comments|Price Guide|Pricing|Trivia|Gallery|Errors\s*\/\s*Variations|Packaging|Documentation|Teams|External Links|Contributors|Sell Sheets(\s*\/\s*Ads)?|Videos|Glossary|Card Rankings|Forum)\s*$/i,
      ""
    );
    t = t.replace(
      /\s+\b(Baseball|Basketball|Football|Hockey|Soccer|Racing|Golf|Boxing|MMA|Wrestling|Bowling|Tennis|Track\s+(?:&|and)\s+Field|Multi-Sport|Non-Sport|Gaming|College)\b(?=\s*-|\s*$)(?!\s+Sets\b)/i,
      ""
    );
    t = t.replace(/\s*[-|:/]\s*$/g, "");
    return t.trim();
  }
  function appendContextLabel(container, text) {
    const label = document.createElement("span");
    label.className = "context-label";
    label.textContent = text;
    label.title = text;
    label.dataset.cluster = "label";
    container.appendChild(label);
    return label;
  }
  var TOOLBAR_ID = "sctk-toolbar";
  var Toolbar = {
    init: () => {
      injectStyle(TOOLBAR_CSS);
      installIconSprite();
      const bar = document.createElement("div");
      bar.id = TOOLBAR_ID;
      bar.innerHTML = `
      <div class="tk-wordmark"><span class="tk-wordmark-title">SC</span><span class="tk-wordmark-sub">Toolkit</span></div>
      <div id="tk-actions" class="toolbar-group"></div>
      <div id="tk-pinned" class="toolbar-group"></div>
      <div id="tk-center-context"></div>
      <div id="tk-status-wrap" class="tk-dropdown">
        <span id="tk-status-live" class="tk-sr-only" role="status" aria-live="polite"></span>
        <button id="tk-status" type="button" class="tk-status-btn" data-state="working" aria-haspopup="true" aria-expanded="false">${icon("loader")}<span class="tk-status-text">Initializing...</span></button>
        <div id="tk-status-dropdown" class="tk-dropdown-content" style="right: 0; left: auto; padding: 8px 12px; min-width: 220px; text-align: left;">
          <div id="tk-status-popover-title" style="font-weight: 700; font-family: var(--tk-font-mono); font-size: var(--tk-text-xs); color: var(--tk-accent-text); border-bottom: 1px solid var(--tk-border); padding-bottom: 4px; margin-bottom: 6px;">
            Active Modules
          </div>
          <ul id="tk-status-popover-list" style="margin: 0; padding-left: 16px; font-family: var(--tk-font-mono); font-size: var(--tk-text-sm); color: var(--tk-text); line-height: 1.5;">
          </ul>
        </div>
      </div>
    `;
      document.body.prepend(bar);
      Toolbar.applyDisplayMode();
      Tooltip.attach(bar);
      const wrap = bar.querySelector("#tk-status-wrap");
      const statusBtn = bar.querySelector("#tk-status");
      if (wrap && statusBtn) {
        initDropdown(wrap, statusBtn);
      }
      initDropdownDismissal();
      Toolbar.observeHeight(bar);
      Toolbar.renderPins();
      Toolbar.renderCenterContext();
      Toolbar.installCancelControl();
    },
    /**
     * Mirror the Toolbar Button Display setting onto the bar, so CSS (icon-only
     * Settings trigger) and the tooltip can follow it. Called at init and
     * whenever the setting changes.
     */
    applyDisplayMode: () => {
      const bar = document.getElementById("sctk-toolbar");
      if (!bar) return;
      bar.dataset.display = Config.global?.toolbarButtonDisplay || "both";
      Tooltip.hide();
    },
    /**
     * Wire a Cancel button that appears only while an export is running.
     *
     * A 200-page run is three minutes or more of requests. Until now the only way
     * to stop one was to close the tab, which is not a control — it is a
     * workaround for the absence of one.
     */
    installCancelControl: () => {
      const container = document.getElementById("tk-actions");
      if (!container) return;
      const btn = createBtn("tk-cancel-export", "Cancel Export", () => {
        if (cancelCurrentExport()) btn.disabled = true;
      });
      btn.hidden = true;
      btn.classList.add("sctk-btn-danger");
      container.appendChild(btn);
      CurrentRun.onStart = () => {
        btn.hidden = false;
        btn.disabled = false;
        const hierarchyBtn = document.getElementById("btn-export-hierarchy");
        if (hierarchyBtn) hierarchyBtn.hidden = true;
      };
      CurrentRun.onEnd = () => {
        btn.hidden = true;
        const hierarchyBtn = document.getElementById("btn-export-hierarchy");
        if (hierarchyBtn) hierarchyBtn.hidden = false;
      };
    },
    /**
     * Publish the toolbar's real height so the page can be offset by exactly it.
     *
     * The old rule was a fixed `body { padding-top: 38px }`. The toolbar was
     * `flex-wrap: wrap`, so the moment it wrapped to a second row it covered the
     * top of the page — the compensation and the thing it compensated for were
     * free to disagree. The toolbar no longer wraps, and the offset is measured
     * rather than assumed.
     *
     * @param {HTMLElement} bar
     */
    observeHeight: (bar) => {
      let published = 0;
      const publish = (measured) => {
        const height = Math.ceil(measured);
        if (height <= 0 || height === published) return;
        published = height;
        document.documentElement.style.setProperty("--tk-toolbar-height", `${height}px`);
      };
      const measure = () => publish(bar.getBoundingClientRect().height);
      if (typeof ResizeObserver === "function") {
        new ResizeObserver(([entry]) => {
          const box = entry?.borderBoxSize?.[0];
          if (box) publish(box.blockSize);
          else measure();
        }).observe(bar);
        return;
      }
      measure();
      window.addEventListener("resize", measure, { passive: true });
    },
    /**
     * @param {string} id
     * @param {string} text
     * @param {(e: Event) => void} onClick
     * @param {boolean} [disabled]
     */
    addAction: (id, text, onClick, disabled = false) => {
      const container = document.getElementById("tk-actions");
      if (container) container.appendChild(createBtn(id, text, onClick, disabled));
    },
    /** Rebuild the pinned-set dropdowns, grouped by year, newest first. */
    renderPins: () => {
      const container = document.getElementById("tk-pinned");
      if (!container) return;
      container.innerHTML = "";
      const pins = Pins.all().filter((p) => p.enabled !== false);
      if (pins.length === 0) return;
      const grouped = pins.reduce((acc, pin) => {
        const year = SET_YEAR_REGEX.test(pin.year) ? pin.year : Utils.extractYear(pin.name, pin.url) || "Misc";
        (acc[year] ||= []).push(pin);
        return acc;
      }, {});
      const sortedYears = Object.keys(grouped).sort((a, b) => {
        if (a === "Misc") return 1;
        if (b === "Misc") return -1;
        const numA = parseInt(a, 10);
        const numB = parseInt(b, 10);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numA - numB;
        }
        return a.localeCompare(b);
      });
      sortedYears.forEach((year) => {
        const dropDiv = document.createElement("div");
        dropDiv.className = "tk-dropdown";
        const dropBtn = document.createElement("button");
        dropBtn.type = "button";
        dropBtn.className = "tk-dropbtn";
        const pinsDisplay = Config.global?.toolbarButtonDisplay || "both";
        if (pinsDisplay === "text") {
          dropBtn.textContent = `${year} ▾`;
        } else {
          dropBtn.innerHTML = `${icon("bookmarks")}<span>${Utils.escape.html(year)}</span>${icon("chevronDown")}`;
        }
        dropBtn.title = `View Pinned Sets for ${year}`;
        dropBtn.setAttribute("aria-label", dropBtn.title);
        dropDiv.appendChild(dropBtn);
        initDropdown(dropDiv, dropBtn);
        const dropContent = document.createElement("div");
        dropContent.className = "tk-dropdown-content";
        grouped[year].forEach((pin) => {
          const itemDiv = document.createElement("div");
          itemDiv.className = "tk-pin-item";
          const headerDiv = document.createElement("div");
          headerDiv.className = "tk-pin-header";
          const itemLink = document.createElement("a");
          itemLink.className = "tk-pin-title";
          itemLink.href = pin.url;
          itemLink.textContent = pin.name;
          itemLink.title = `Navigate to ${pin.name}`;
          const removeBtn = createBadge("REMOVE_PIN", null, (e) => {
            e.preventDefault();
            e.stopPropagation();
            Pins.remove(pin.id);
            Toolbar.renderPins();
            Log(`Removed Pin: ${pin.name}`);
          });
          headerDiv.appendChild(itemLink);
          headerDiv.appendChild(removeBtn);
          const actionsDiv = document.createElement("div");
          actionsDiv.className = "tk-pin-actions";
          appendShortcutBadges(actionsDiv, pin.id, pin.name, Config.global?.pinButtonDisplay || "both");
          itemDiv.appendChild(headerDiv);
          itemDiv.appendChild(actionsDiv);
          dropContent.appendChild(itemDiv);
        });
        dropDiv.appendChild(dropContent);
        container.appendChild(dropDiv);
      });
    },
    /**
     * Fill the centre of the toolbar with hotlinks, a label describing the
     * current page, and that page's set badges; then mark cluster dividers.
     */
    renderCenterContext: () => {
      const container = document.getElementById("tk-center-context");
      if (!container) return;
      container.innerHTML = "";
      fillCenterContext(container);
      markClusterStarts(container);
    }
  };
  function fillCenterContext(container) {
    const currentSid = extractSid(window.location.href);
    const displayMode = Config.global?.toolbarButtonDisplay || "both";
    const rawHotlinks = Config.global?.hotlinks || [];
    const hotlinks = Array.isArray(rawHotlinks) ? [...rawHotlinks] : [];
    hotlinks.filter((hl) => hl.enabled !== false).sort((a, b) => Number(a.placement || 0) - Number(b.placement || 0)).forEach((hl) => {
      const isViewAllC = hl.action === "viewAllC" || hl.id === "year" || hl.url && hl.url.includes("ViewAllC.cfm");
      const isAction = hl.action || hl.url === "#top" || hl.url === "#bottom" || isViewAllC;
      const targetMode = hl.target || "inline";
      const el3 = document.createElement(isAction ? "button" : "a");
      el3.className = "tk-scroll-btn tk-hotlink-btn";
      el3.title = hl.tooltip || hl.text || "";
      el3.dataset.cluster = "hotlinks";
      if (isAction) {
        el3.type = "button";
        el3.addEventListener("click", (e) => {
          e.preventDefault();
          if (hl.action === "scrollToTop" || hl.url === "#top") {
            window.scrollTo({ top: 0, behavior: "smooth" });
          } else if (hl.action === "scrollToBottom" || hl.url === "#bottom") {
            const footer = document.querySelector("#bottomnav, footer, #footer, .footer");
            if (footer) {
              footer.scrollIntoView({ behavior: "smooth", block: "start" });
            } else {
              window.scrollTo({ top: document.body.scrollHeight, behavior: "smooth" });
            }
          } else if (isViewAllC) {
            const sport = resolveSportFromDocument(document);
            const year = resolveYearFromDocument("", document);
            const targetUrl = `/ViewAllC.cfm/sp/${encodeURIComponent(sport)}/year/${encodeURIComponent(year)}`;
            if (targetMode === "background") {
              Utils.openInTab(targetUrl, true);
            } else {
              window.location.href = Utils.toFullUrl(targetUrl);
            }
          } else if (hl.url) {
            if (targetMode === "background") {
              Utils.openInTab(hl.url, true);
            } else {
              window.location.href = Utils.toFullUrl(hl.url);
            }
          }
        });
      } else {
        el3.href = Utils.toFullUrl(hl.url);
        if (targetMode === "background") {
          el3.target = "_blank";
          el3.addEventListener("click", (e) => {
            e.preventDefault();
            Utils.openInTab(hl.url, true);
          });
        }
      }
      const iconName = resolveHotlinkIcon(hl, HOTLINK_ICON_DEFAULTS[hl.id]);
      const hasIcon = Boolean(iconName);
      const hasText = Boolean(hl.text && hl.text.trim());
      let renderIcon = false;
      let renderText = false;
      if (displayMode === "both") {
        renderIcon = hasIcon;
        renderText = hasText;
      } else if (displayMode === "icon") {
        renderIcon = hasIcon;
        renderText = !hasIcon && hasText;
      } else if (displayMode === "text") {
        renderText = hasText;
        renderIcon = !hasText && hasIcon;
      }
      if (!renderIcon && !renderText) {
        renderIcon = hasIcon;
        renderText = hasText;
      }
      const iconHtml = renderIcon ? icon(iconName) : "";
      const textHtml = renderText ? `<span>${Utils.escape.html(hl.text || "")}</span>` : "";
      el3.innerHTML = `${iconHtml}${textHtml}`;
      if (!renderText) {
        const name = hl.tooltip || hl.text || "";
        if (name) el3.setAttribute("aria-label", name);
      }
      container.appendChild(el3);
    });
    const transactionId = Routes.isTransactions() ? resolveTransactionId(document) : null;
    if (transactionId) {
      appendContextLabel(container, `Transaction #${transactionId}`);
      return;
    }
    if (Routes.isCardPage()) {
      const titleNode = document.querySelector("#setname-content h1") || document.querySelector("#main-content-area h1");
      const subTitleNode = document.querySelector("#setname-content h3") || document.querySelector("#main-content-area h3");
      const playerNode = document.querySelector("#main-content-area h2");
      const yearSet = titleNode ? titleNode.innerText.replace(/\s*-\s*Cards$/i, "").trim() : "";
      const cardNo = subTitleNode ? subTitleNode.innerText.trim() : "";
      const player = playerNode ? playerNode.innerText.trim() : "";
      const cardSummary = `${player ? player + " - " : ""}${yearSet}${cardNo ? " " + cardNo : ""}`.trim();
      appendContextLabel(container, cardSummary || cleanDocTitle() || "Card View");
      if (currentSid) {
        const parentSid = extractParentSid(document, currentSid);
        if (parentSid) {
          Log(`Determined parent set ID ${parentSid} for set ID ${currentSid}`, "debug");
        } else {
          Log(`No parent set ID found for set ID ${currentSid}`, "debug");
        }
        appendShortcutBadges(container, currentSid, cardSummary || "Set", Config.global?.toolbarButtonDisplay || "both", parentSid);
      }
      return;
    }
    if (currentSid && Routes.isSetPage()) {
      let setName = cleanDocTitle();
      const genericLabels = [
        "change log",
        "forum",
        "change log prices",
        "recently added",
        "inaccuracy reports",
        "sctoolkit active",
        "set view"
      ];
      if (!setName || genericLabels.includes(setName.toLowerCase())) {
        const setHeader = document.querySelector("#setname-content h1") || document.querySelector("#main-content-area h2") || document.querySelector("#main-content-area h1") || document.querySelector("h1.site");
        const subHeader = document.querySelector("#setname-content h3") || document.querySelector("#main-content-area h3");
        if (setHeader && !setHeader.innerText.toLowerCase().includes("set links") && !setHeader.innerText.toLowerCase().includes("change log")) {
          setName = setHeader.innerText.replace(/\s*-\s*Cards$/i, "").trim();
        }
        if (!setName || genericLabels.includes(setName.toLowerCase())) {
          const viewSetLink = document.querySelector(`a[href*="ViewSet.cfm/sid/${currentSid}"], a[href*="ViewSet.cfm?sid=${currentSid}"], a[href*="/sid/${currentSid}/"]`);
          if (viewSetLink) {
            const titleAttr = viewSetLink.getAttribute("title");
            if (titleAttr && titleAttr.toLowerCase().startsWith("navigate to ")) {
              setName = titleAttr.replace(/^navigate to /i, "").trim();
            } else {
              const linkText = viewSetLink.innerText.trim();
              if (linkText && !genericLabels.includes(linkText.toLowerCase()) && linkText !== "View") {
                setName = cleanDocTitle(linkText);
              }
            }
          }
        }
        if (subHeader && setName && !setName.includes(subHeader.innerText.trim())) {
          setName += (setName ? " - " : "") + subHeader.innerText.trim();
        }
      }
      const parentSid = extractParentSid(document, currentSid);
      if (parentSid) {
        Log(`Determined parent set ID ${parentSid} for set ID ${currentSid}`, "debug");
      } else {
        Log(`No parent set ID found for set ID ${currentSid}`, "debug");
      }
      appendContextLabel(container, setName || "Set View");
      appendShortcutBadges(container, currentSid, setName || "Set", Config.global?.toolbarButtonDisplay || "both", parentSid);
      return;
    }
    if (Routes.isPlayerPage()) {
      const playerHeader = document.querySelector("#main-content-area h1") || document.querySelector("h1");
      appendContextLabel(container, playerHeader ? playerHeader.innerText.trim() : "Player Profile");
      return;
    }
    appendContextLabel(container, cleanDocTitle() || "SCToolkit Active");
  }

  // src/modules/cardNameFormatter.js
  function getCardLadderDate(refDate = /* @__PURE__ */ new Date()) {
    const d = new Date(refDate.getFullYear(), refDate.getMonth() - 2, 1);
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${year}-${month}-${day}`;
  }
  function buildCardLadderUrl(tokens, refDate = /* @__PURE__ */ new Date(), fallbackPlayerName = "") {
    const year = (tokens?.Year || "").trim();
    const setParts = [tokens?.SetName, tokens?.InsertSetName].filter(Boolean).map((s) => s.trim()).filter(Boolean).join(" ");
    const rawCardNo = (tokens?.CardNo || "").trim().replace(/^#/, "");
    const terms = [
      year,
      setParts || (tokens?.Set || "").trim(),
      rawCardNo
    ].filter(Boolean);
    let searchTerm = "";
    if (terms.length > 0) {
      searchTerm = terms.map((t) => encodeURIComponent(t)).join("%20");
    } else if (tokens?.PlayerName || fallbackPlayerName) {
      searchTerm = encodeURIComponent(
        (tokens?.PlayerName || fallbackPlayerName).trim()
      );
    }
    const dateStr = getCardLadderDate(refDate);
    return `https://app.cardladder.com/sales-history?sort=date&direction=desc&filters=date%3Agte%3D${dateStr}&q=${searchTerm}`;
  }
  function getToolbarTitle(doc = document) {
    const rawTitle = doc ? doc.title : "";
    let title = cleanDocTitle(rawTitle);
    const genericLabels = [
      "",
      "collection",
      "change log",
      "forum",
      "change log prices",
      "recently added",
      "inaccuracy reports",
      "sctoolkit active",
      "set view",
      "browse"
    ];
    if (!title || genericLabels.includes(title.toLowerCase())) {
      const setWrapperTitle = doc.querySelector?.(
        ".set-title, #setHeader .set-title"
      );
      if (setWrapperTitle && setWrapperTitle.textContent.trim()) {
        title = cleanDocTitle(setWrapperTitle.textContent.trim());
      }
    }
    if (!title || genericLabels.includes(title.toLowerCase())) {
      const setHeader = doc.querySelector?.("#setname-content h1") || doc.querySelector?.("#main-content-area h2") || doc.querySelector?.("#main-content-area h1") || doc.querySelector?.("h1.site");
      const subHeader = doc.querySelector?.("#setname-content h3") || doc.querySelector?.("#main-content-area h3");
      if (setHeader && !setHeader.textContent.toLowerCase().includes("set links") && !setHeader.textContent.toLowerCase().includes("change log")) {
        title = setHeader.textContent.replace(/\s*-\s*Cards$/i, "").trim();
      }
      if (subHeader && title && !title.toLowerCase().includes(subHeader.textContent.trim().toLowerCase())) {
        title += ` - ${subHeader.textContent.trim()}`;
      }
    }
    return title;
  }
  function isActionLink(a) {
    const href = a?.href || "";
    return href.includes("CollectionAdd") || href.includes("CollectionEdit") || href.includes("CollectionWant") || href.includes("CollectionStatus") || href.includes("CollectionMove") || href.includes("CollectionRemove") || href.includes("SalesLinks") || href.includes("Rainbow.cfm") || href.includes("MODE=") || href.includes("Team.cfm") || href.includes("Person.cfm") || Boolean(a?.closest?.(".dropdown-menu"));
  }
  function getCleanCellText(cell) {
    if (!cell) return "";
    const doc = cell.ownerDocument || (typeof document !== "undefined" ? document : null);
    const clone2 = cell.cloneNode(true);
    clone2.querySelectorAll(
      ".tk-player-quick-links-inline, figcaption, .figure-caption"
    ).forEach((el3) => el3.remove());
    if (doc) {
      clone2.querySelectorAll("br").forEach((br) => {
        const space = doc.createTextNode(" ");
        br.parentNode?.replaceChild(space, br);
      });
    }
    return clone2.textContent.replace(/\s+/g, " ").trim();
  }
  function getNextNonEmptyCell(startTd) {
    let cell = startTd ? startTd.nextElementSibling : null;
    while (cell) {
      const raw = cell.textContent.replace(/\u00a0/g, "").trim();
      if (raw) {
        if (cell.querySelector(".tk-player-quick-links-inline")) {
          const clone2 = cell.cloneNode(true);
          clone2.querySelectorAll(".tk-player-quick-links-inline").forEach((el3) => el3.remove());
          if (clone2.textContent.replace(/\u00a0/g, "").trim()) {
            return cell;
          }
        } else {
          return cell;
        }
      }
      cell = cell.nextElementSibling;
    }
    return null;
  }
  var CARET_ONLY_REGEX = /^[▼▲►◄▾▸\s-]+$/;
  var CARD_NO_ANCHOR_REGEX = /^#?[A-Z0-9-]{1,10}$/i;
  function getTextCardLinks(container) {
    if (!container) return [];
    return Array.from(
      container.querySelectorAll(
        'a[href*="ViewCard.cfm"], a[href*="/cid/"], a[href*="CollectionCard.cfm"]'
      )
    ).filter((a) => {
      if (a.querySelector("img, i, svg") || isActionLink(a)) return false;
      const txt = a.textContent.replace(/\u00a0/g, "").trim();
      return txt.length > 0 && !CARET_ONLY_REGEX.test(txt);
    });
  }
  function getNextSubjectCell(cardNoTd) {
    let nextCell = getNextNonEmptyCell(cardNoTd);
    while (nextCell && CARET_ONLY_REGEX.test(nextCell.textContent.replace(/\u00a0/g, "").trim())) {
      nextCell = getNextNonEmptyCell(nextCell);
    }
    return nextCell;
  }
  function resolveRowCardAnchors(row) {
    const textCardLinks = getTextCardLinks(row);
    if (!row.querySelector('a[href*="Person.cfm"]')) {
      const tds = Array.from(row.querySelectorAll(":scope > td"));
      if (tds.length >= 8) {
        const col6Text = tds[6].textContent.replace(/\u00a0/g, "").trim();
        if (col6Text.length > 0 && !CARET_ONLY_REGEX.test(col6Text) && !tds[6].querySelector('a[href*="Team.cfm"]')) {
          const cardNoTd2 = tds[5];
          const subjectTd = tds[6];
          return {
            textCardLinks,
            cardNoLink: getTextCardLinks(cardNoTd2)[0] || null,
            cardNoTd: cardNoTd2,
            subjectLink: getTextCardLinks(subjectTd)[0] || null,
            subjectTd
          };
        }
      }
    }
    if (textCardLinks.length === 0) {
      return {
        textCardLinks,
        cardNoLink: null,
        cardNoTd: null,
        subjectLink: null,
        subjectTd: null
      };
    }
    const cardNoLink = textCardLinks.find(
      (a) => CARD_NO_ANCHOR_REGEX.test(a.textContent.trim())
    ) || textCardLinks[0];
    const cardNoTd = cardNoLink.closest("td");
    const subjectLink = textCardLinks.find((a) => {
      const td = a.closest("td");
      return td && td !== cardNoTd && Boolean(cardNoTd.compareDocumentPosition(td) & 4) && !td.querySelector('a[href*="Team.cfm"]');
    }) || null;
    return {
      textCardLinks,
      cardNoLink,
      cardNoTd,
      subjectLink,
      subjectTd: subjectLink ? subjectLink.closest("td") : null
    };
  }
  function findPlayerTargetCell(row) {
    const personLink = row.querySelector('a[href*="Person.cfm"]');
    if (personLink) {
      return {
        targetCell: personLink.closest("td"),
        targetNode: personLink
      };
    }
    const { textCardLinks, cardNoLink, cardNoTd, subjectLink, subjectTd } = resolveRowCardAnchors(row);
    if (subjectTd) {
      return {
        targetCell: subjectTd,
        targetNode: subjectLink || subjectTd
      };
    }
    if (textCardLinks.length === 0) {
      return { targetCell: null, targetNode: null };
    }
    const nextCell = getNextSubjectCell(cardNoTd);
    if (nextCell && !nextCell.querySelector('a[href*="Team.cfm"]')) {
      const link = Array.from(nextCell.querySelectorAll("a")).find(
        (a) => !isActionLink(a)
      );
      return {
        targetCell: nextCell,
        targetNode: link || nextCell
      };
    }
    if (textCardLinks.length === 1 && cardNoLink && !CARD_NO_ANCHOR_REGEX.test(cardNoLink.textContent.trim()) && cardNoTd && !cardNoTd.querySelector('a[href*="Team.cfm"]')) {
      return {
        targetCell: cardNoTd,
        targetNode: cardNoLink
      };
    }
    return { targetCell: null, targetNode: null };
  }
  var CardMetadataExtractor = {
    /**
     * Extract token values for a given window Selection
     * @param {Selection} selection
     * @param {Document} [doc=document] - Document object (supports mock DOM in tests)
     * @returns {Object|null} Token dictionary or null if invalid
     */
    extract: function(selection, doc = document) {
      if (!selection || selection.isCollapsed) return null;
      const anchorNode = selection.anchorNode;
      if (!anchorNode) return null;
      const containerEl = anchorNode.nodeType === 1 ? anchorNode : anchorNode.parentElement;
      if (!containerEl) return null;
      const row = containerEl.closest("tr, .yourcol-item, #main-content-area");
      if (!row) return null;
      const selectedText = selection.toString().trim();
      if (!selectedText) return null;
      const toolbarTitle = getToolbarTitle(doc);
      let year = "";
      let setName = "";
      let insertSetName = "";
      if (toolbarTitle) {
        const yearMatch = toolbarTitle.match(/^(\d{4}(?:-\d{2,4})?)\s+(.+)/);
        if (yearMatch) {
          year = yearMatch[1];
          const rest = yearMatch[2];
          const dashIdx = rest.indexOf("-");
          if (dashIdx !== -1) {
            setName = rest.slice(0, dashIdx).trim();
            insertSetName = rest.slice(dashIdx + 1).trim();
          } else {
            setName = rest.trim();
          }
        } else {
          const dashIdx = toolbarTitle.indexOf("-");
          if (dashIdx !== -1) {
            setName = toolbarTitle.slice(0, dashIdx).trim();
            insertSetName = toolbarTitle.slice(dashIdx + 1).trim();
          } else {
            setName = toolbarTitle.trim();
          }
        }
      }
      let cardNo = "";
      const {
        textCardLinks: cardLinks,
        cardNoLink,
        cardNoTd: resolvedCardNoTd,
        subjectLink,
        subjectTd: resolvedSubjectTd
      } = resolveRowCardAnchors(row);
      if (cardNoLink) {
        cardNo = cardNoLink.textContent.trim();
      } else {
        const firstTd = row.querySelector("td");
        if (firstTd) {
          const text = firstTd.textContent.trim();
          if (/^#?[A-Z0-9-]{1,10}$/i.test(text) && !firstTd.querySelector("img")) {
            cardNo = text;
          }
        }
      }
      let tags = "";
      let printRun = "";
      const personLink = row.querySelector('a[href*="Person.cfm"]');
      const teamLink = row.querySelector('a[href*="Team.cfm"]');
      const ignoredTagsRaw = Config.global.cardFormatterIgnoredTags ?? "ASR, LL, TC, CL";
      const ignoredTagsSet = new Set(
        String(ignoredTagsRaw).split(",").map((t) => t.trim().toUpperCase()).filter(Boolean)
      );
      const tagSeparatorRaw = Config.global.cardFormatterTagSeparator;
      const tagSeparator = tagSeparatorRaw !== void 0 && tagSeparatorRaw !== null && String(tagSeparatorRaw) !== "" ? String(tagSeparatorRaw) : " ";
      const tagReplacerRaw = Config.global.cardFormatterTagReplacer ?? "";
      const tagReplacements = /* @__PURE__ */ new Map();
      if (tagReplacerRaw) {
        String(tagReplacerRaw).split(/,|\n/).forEach((pair) => {
          const colonIdx = pair.indexOf(":");
          if (colonIdx !== -1) {
            const key = pair.slice(0, colonIdx).trim().toUpperCase();
            const val = pair.slice(colonIdx + 1).trim();
            if (key && val) {
              tagReplacements.set(key, val);
            }
          }
        });
      }
      const cardNoTd = resolvedCardNoTd || (cardNo ? row.querySelector("td") : null);
      const subjectTd = personLink ? personLink.closest("td") : resolvedSubjectTd || (cardNoTd ? getNextSubjectCell(cardNoTd) : null);
      if (subjectTd) {
        const rawSubject = getCleanCellText(subjectTd);
        const tokens = rawSubject.split(" ");
        const tagParts = [];
        tokens.forEach((token) => {
          const clean = token.replace(/,/g, "").trim();
          if (/^(?:SN|PR)\d+$/i.test(clean)) {
            printRun = clean.replace(/^(?:SN|PR)/i, "");
          } else if (/^[A-Z0-9]{2,4}$/.test(clean) && !/^(Jr|Sr|II|III|IV|V)$/i.test(clean)) {
            const upperClean = clean.toUpperCase();
            let targetTag = clean;
            if (tagReplacements.has(upperClean)) {
              targetTag = tagReplacements.get(upperClean);
            }
            if (targetTag && !ignoredTagsSet.has(targetTag.toUpperCase())) {
              tagParts.push(targetTag);
            }
          }
        });
        tags = tagParts.join(tagSeparator);
      }
      let playerName = "";
      if (personLink) {
        playerName = personLink.textContent.trim();
      } else if (subjectLink) {
        playerName = subjectLink.textContent.trim();
      }
      if (!playerName && subjectTd) {
        let rawName = getCleanCellText(subjectTd);
        if (printRun) {
          rawName = rawName.replace(
            new RegExp(`\\b(?:SN|PR)${printRun}\\b`, "i"),
            ""
          );
        }
        if (tags) {
          const tagList = tags.split(tagSeparator);
          tagList.forEach((t) => {
            const trimmedTag = String(t).trim();
            if (!trimmedTag) return;
            const escT = trimmedTag.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
            rawName = rawName.replace(new RegExp(`\\b${escT}\\b`, "g"), "");
          });
        }
        playerName = rawName.replace(/\s+/g, " ").trim();
      }
      if (!playerName) {
        playerName = selectedText;
        if (cardNo) {
          const cleanCardNo = cardNo.replace(/^#/, "");
          const escapeRegExp = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
          const prefixRegex = new RegExp(
            `^(?:#?${escapeRegExp(cardNo)}|#?${escapeRegExp(cleanCardNo)})\\b\\s*`,
            "i"
          );
          playerName = playerName.replace(prefixRegex, "").trim();
        }
        if (/^#?\d+[a-z]?\s+/i.test(playerName) && cardNo) {
          playerName = playerName.replace(/^#?\d+[a-z]?\s+/i, "").trim();
        }
        if (!playerName) playerName = selectedText;
      }
      let playerTeam = "";
      if (teamLink) {
        playerTeam = teamLink.textContent.trim();
      } else {
        const teamCandidate = cardLinks.find((a) => {
          const td = a.closest("td");
          return td && td !== cardNoTd && td !== subjectTd && !a.querySelector("img");
        });
        if (teamCandidate) {
          const candidateText = teamCandidate.textContent.trim();
          if (candidateText && candidateText !== cardNo) {
            playerTeam = candidateText;
          }
        }
        if (!playerTeam && subjectTd) {
          const nextTd = getNextNonEmptyCell(subjectTd);
          if (nextTd) {
            const linkInNext = nextTd.querySelector("a");
            if (linkInNext) {
              playerTeam = linkInNext.textContent.trim();
            } else {
              playerTeam = getCleanCellText(nextTd);
            }
          }
        }
      }
      return {
        Year: year,
        SetName: setName,
        InsertSetName: insertSetName,
        PlayerName: playerName,
        PlayerTeam: playerTeam,
        CardNo: cardNo,
        Tags: tags,
        PR: printRun ? String(printRun).replace(/^\//, "") : "",
        Quantity: "1",
        Qty: "1"
      };
    },
    /**
     * Extract token values directly from a row element.
     * @param {HTMLElement} row
     * @param {Document} [doc=document]
     * @returns {Object|null} Token dictionary or null if invalid
     */
    extractFromRow: function(row, doc = document) {
      if (!row) return null;
      const targetNode = row.querySelector("a") || row.firstChild || row;
      const fakeSelection = {
        isCollapsed: false,
        anchorNode: targetNode,
        toString: () => row.textContent.trim()
      };
      return this.extract(fakeSelection, doc);
    },
    /**
     * Replace tokens in template string with extracted values
     * @param {string} template - Tokenized template (e.g. "{PlayerName} - {Year}")
     * @param {Object} tokens - Extracted token dictionary
     * @returns {string} Formatted output string
     */
    compile: function(template, tokens) {
      if (!tokens || !template) return "";
      const isTSV = template.includes("	") || template.includes("\\t");
      let result = template.replace(/\\t/g, "	");
      if (!tokens.CardNo) {
        result = result.replace(/#\{CardNo\}/g, "{CardNo}");
      }
      Object.keys(tokens).forEach((key) => {
        const pattern = new RegExp(`\\{${key}\\}`, "g");
        const val = (tokens[key] || "").trim();
        result = result.replace(pattern, val);
      });
      if (isTSV) {
        return result;
      }
      return result.replace(/\s+/g, " ").replace(/\s+#$/, "").replace(/\s+-\s+$/, "").replace(/^\s+-\s+/, "").replace(/\s+-\s+(?=-|\s|$)/g, " ").trim();
    }
  };
  var FormattedCopyPopover = {
    elementId: "tk-card-formatter-popover",
    _dismissTimer: null,
    /**
     * Render popover near user selection coordinates
     * @param {Selection} selection
     * @param {string} formattedText
     * @param {Object|Document} [tokensOrDoc=document] - Tokens dictionary or Document object
     * @param {Document} [doc=document] - Document object
     */
    show: function(selection, formattedText, tokensOrDoc, doc) {
      const defaultDoc = typeof document !== "undefined" ? document : null;
      let tokens = null;
      let targetDoc = doc || defaultDoc;
      if (tokensOrDoc && (tokensOrDoc.nodeType === 9 || tokensOrDoc.defaultView)) {
        targetDoc = tokensOrDoc;
        tokens = null;
      } else if (tokensOrDoc && typeof tokensOrDoc === "object") {
        tokens = tokensOrDoc;
        if (!doc) targetDoc = defaultDoc;
      }
      if (!targetDoc) return;
      this.hide(targetDoc);
      if (!selection || selection.rangeCount === 0) return;
      let rect;
      try {
        const range = selection.getRangeAt(0);
        rect = range.getBoundingClientRect();
      } catch {
        return;
      }
      const win = targetDoc.defaultView || window;
      const top = (win.scrollY || 0) + rect.bottom + 6;
      const left = Math.max(10, (win.scrollX || 0) + rect.left);
      const popover = targetDoc.createElement("div");
      popover.id = this.elementId;
      popover.className = "tk-formatter-popover";
      popover.style.top = `${top}px`;
      popover.style.left = `${left}px`;
      const label = targetDoc.createElement("span");
      label.className = "tk-popover-label";
      label.textContent = formattedText;
      label.title = formattedText;
      popover.appendChild(label);
      if (Config.global.cardFormatterShowCopy !== false) {
        const copyBtn = targetDoc.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "sctk-btn";
        copyBtn.innerHTML = icon("copy");
        copyBtn.title = "Copy Formatted Text";
        copyBtn.setAttribute("aria-label", "Copy Formatted Text");
        copyBtn.addEventListener("click", () => {
          const writePromise = win.navigator?.clipboard?.writeText ? win.navigator.clipboard.writeText(formattedText) : Promise.resolve();
          writePromise.then(() => {
            copyBtn.innerHTML = icon("check");
            showToast({
              message: `Copied: <b>${Utils.escape.html(formattedText)}</b>`,
              variant: "success"
            });
            setTimeout(() => this.hide(targetDoc), 1e3);
          }).catch((err) => {
            Log(`Clipboard write failed: ${err.message}`, "error");
          });
        });
        popover.appendChild(copyBtn);
      }
      if (Config.global.cardFormatterShowTSV !== false) {
        const tsvBtn = targetDoc.createElement("button");
        tsvBtn.type = "button";
        tsvBtn.className = "sctk-btn";
        tsvBtn.innerHTML = icon("tsv");
        tsvBtn.title = "Copy Tab-Separated Values (TSV)";
        tsvBtn.setAttribute("aria-label", "Copy Tab-Separated Values (TSV)");
        tsvBtn.addEventListener("click", () => {
          const tsvTemplate = Config.global.cardFormatterTSVTemplate || "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}";
          const tsvLine = CardMetadataExtractor.compile(
            tsvTemplate,
            tokens || {}
          );
          const writePromise = win.navigator?.clipboard?.writeText ? win.navigator.clipboard.writeText(tsvLine) : Promise.resolve();
          writePromise.then(() => {
            tsvBtn.innerHTML = icon("check");
            showToast({
              message: `Copied TSV: <b>${Utils.escape.html(tsvLine)}</b>`,
              variant: "success"
            });
            setTimeout(() => this.hide(targetDoc), 1e3);
          }).catch((err) => {
            Log(`Clipboard write failed: ${err.message}`, "error");
          });
        });
        popover.appendChild(tsvBtn);
      }
      if (Config.global.cardFormatterShowGoogleSheet) {
        const sheetsBtn = targetDoc.createElement("button");
        sheetsBtn.type = "button";
        sheetsBtn.className = "sctk-btn";
        sheetsBtn.innerHTML = icon("sheets");
        sheetsBtn.title = "Send to Google Sheet";
        sheetsBtn.setAttribute("aria-label", "Send to Google Sheet");
        sheetsBtn.addEventListener("click", async () => {
          const tsvTemplate = Config.global.cardFormatterTSVTemplate || "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}";
          const tsvLine = CardMetadataExtractor.compile(
            tsvTemplate,
            tokens || {}
          );
          sheetsBtn.disabled = true;
          showToast({
            message: "Sending row to Google Sheet...",
            variant: "info"
          });
          const res = await sendToGoogleSheet({
            sheetId: Config.global.cardFormatterGoogleSheetId,
            worksheet: Config.global.cardFormatterGoogleSheetWorksheet,
            tsvLine,
            webAppUrl: Config.global.cardFormatterGoogleSheetWebAppUrl
          });
          sheetsBtn.disabled = false;
          if (res.success) {
            sheetsBtn.innerHTML = icon("check");
            showToast({
              message: `Pasted into <b>${Utils.escape.html(res.sheetName || Config.global.cardFormatterGoogleSheetWorksheet || "Google Sheet")}</b> at cell <b>${Utils.escape.html(res.cellRef || "")}</b>`,
              variant: "success"
            });
            setTimeout(() => {
              sheetsBtn.innerHTML = icon("sheets");
              this.hide(targetDoc);
            }, 1200);
          } else {
            showToast({
              message: `Google Sheet Error: <b>${Utils.escape.html(res.message)}</b>`,
              variant: "error"
            });
          }
        });
        popover.appendChild(sheetsBtn);
      }
      const playerName = tokens?.PlayerName || "";
      if (playerName) {
        const searchQuery = encodeURIComponent(playerName.trim()).replace(
          /%20/g,
          "+"
        );
        if (Config.global.cardFormatterShowBRef !== false) {
          const brefBtn = targetDoc.createElement("button");
          brefBtn.type = "button";
          brefBtn.className = "sctk-btn";
          brefBtn.innerHTML = icon("bref");
          brefBtn.title = "Search Baseball Reference";
          brefBtn.setAttribute("aria-label", "Search Baseball Reference");
          brefBtn.addEventListener("click", () => {
            const brefUrl = `https://www.baseball-reference.com/search/search.fcgi?search=${searchQuery}`;
            const inBackground = Config.global.cardFormatterLinkTarget !== "focus";
            Utils.openInTab(brefUrl, inBackground, win);
          });
          popover.appendChild(brefBtn);
        }
        if (Config.global.cardFormatterShowCardLadder !== false) {
          const ladderBtn = targetDoc.createElement("button");
          ladderBtn.type = "button";
          ladderBtn.className = "sctk-btn";
          ladderBtn.innerHTML = icon("cardladder");
          ladderBtn.title = "Search Card Ladder";
          ladderBtn.setAttribute("aria-label", "Search Card Ladder");
          ladderBtn.addEventListener("click", () => {
            const ladderUrl = buildCardLadderUrl(tokens, /* @__PURE__ */ new Date(), playerName);
            const inBackground = Config.global.cardFormatterLinkTarget !== "focus";
            Utils.openInTab(ladderUrl, inBackground, win);
          });
          popover.appendChild(ladderBtn);
        }
        if (Config.global.cardFormatterShowGoogle !== false) {
          const googleBtn = targetDoc.createElement("button");
          googleBtn.type = "button";
          googleBtn.className = "sctk-btn";
          googleBtn.innerHTML = icon("google");
          googleBtn.title = "Search Google";
          googleBtn.setAttribute("aria-label", "Search Google");
          googleBtn.addEventListener("click", () => {
            const googleUrl = `https://www.google.com/search?q=${searchQuery}`;
            const inBackground = Config.global.cardFormatterLinkTarget !== "focus";
            Utils.openInTab(googleUrl, inBackground, win);
          });
          popover.appendChild(googleBtn);
        }
      }
      targetDoc.body.appendChild(popover);
      const duration = Config.global.cardFormatterPopoverDurationMs || 4e3;
      this._dismissTimer = setTimeout(() => {
        this.hide(targetDoc);
      }, duration);
    },
    /**
     * Remove popover element if present
     * @param {Document} [doc=document]
     */
    hide: function(doc) {
      const targetDoc = doc || (typeof document !== "undefined" ? document : null);
      if (!targetDoc) return;
      if (this._dismissTimer) {
        clearTimeout(this._dismissTimer);
        this._dismissTimer = null;
      }
      const existing = targetDoc.getElementById(this.elementId);
      if (existing) existing.remove();
    }
  };
  function renderInlineQuickLinks(doc = document) {
    const targetDoc = doc || (typeof document !== "undefined" ? document : null);
    if (!targetDoc) return;
    const showCopy = Config.global.cardFormatterShowCopy !== false;
    const showTSV = Config.global.cardFormatterShowTSV !== false;
    const showGoogleSheet = !!Config.global.cardFormatterShowGoogleSheet;
    const showBRef = Config.global.cardFormatterShowBRef !== false;
    const showCardLadder = Config.global.cardFormatterShowCardLadder !== false;
    const showGoogle = Config.global.cardFormatterShowGoogle !== false;
    if (!showCopy && !showTSV && !showGoogleSheet && !showBRef && !showCardLadder && !showGoogle)
      return;
    const win = targetDoc.defaultView || (typeof window !== "undefined" ? window : null);
    const rows = targetDoc.querySelectorAll("tr, .yourcol-item");
    rows.forEach((row) => {
      if (row.querySelector("th")) return;
      if (row.closest?.(
        ".col-md-3, .col-md-4, nav, #topnav, #sctk-toolbar, .menu-linksV, .dropdown-menu, .modal"
      ))
        return;
      const existingContainers = row.querySelectorAll(
        ".tk-player-quick-links-inline"
      );
      existingContainers.forEach((c) => c.remove());
      const { targetCell, targetNode } = findPlayerTargetCell(row);
      if (!targetCell) return;
      const evalNode = targetNode || targetCell;
      const fakeSelection = {
        isCollapsed: false,
        anchorNode: evalNode.firstChild || evalNode,
        toString: () => evalNode.textContent.trim()
      };
      const tokens = CardMetadataExtractor.extract(fakeSelection, targetDoc);
      if (!tokens || !tokens.PlayerName) return;
      const template = Config.global.cardFormatterTemplate || "{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}";
      const formatted = CardMetadataExtractor.compile(template, tokens);
      const inlineContainer = targetDoc.createElement("div");
      inlineContainer.className = "tk-player-quick-links-inline";
      if (showCopy && formatted) {
        const copyBtn = targetDoc.createElement("button");
        copyBtn.type = "button";
        copyBtn.className = "sctk-inline-btn sctk-inline-btn-copy";
        copyBtn.innerHTML = icon("copy");
        copyBtn.title = "Copy Formatted Text";
        copyBtn.setAttribute("aria-label", "Copy Formatted Text");
        copyBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const writePromise = win?.navigator?.clipboard?.writeText ? win.navigator.clipboard.writeText(formatted) : Promise.resolve();
          writePromise.then(() => {
            copyBtn.innerHTML = icon("check");
            showToast({
              message: `Copied: <b>${Utils.escape.html(formatted)}</b>`,
              variant: "success"
            });
            setTimeout(() => {
              copyBtn.innerHTML = icon("copy");
            }, 1200);
          }).catch((err) => {
            Log(`Clipboard write failed: ${err.message}`, "error");
          });
        });
        inlineContainer.appendChild(copyBtn);
      }
      if (showTSV) {
        const tsvBtn = targetDoc.createElement("button");
        tsvBtn.type = "button";
        tsvBtn.className = "sctk-inline-btn sctk-inline-btn-tsv";
        tsvBtn.innerHTML = icon("tsv");
        tsvBtn.title = "Copy Tab-Separated Values (TSV)";
        tsvBtn.setAttribute("aria-label", "Copy Tab-Separated Values (TSV)");
        tsvBtn.addEventListener("click", (e) => {
          e.stopPropagation();
          const tsvTemplate = Config.global.cardFormatterTSVTemplate || "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}";
          const tsvLine = CardMetadataExtractor.compile(tsvTemplate, tokens);
          const writePromise = win?.navigator?.clipboard?.writeText ? win.navigator.clipboard.writeText(tsvLine) : Promise.resolve();
          writePromise.then(() => {
            tsvBtn.innerHTML = icon("check");
            showToast({
              message: `Copied TSV: <b>${Utils.escape.html(tsvLine)}</b>`,
              variant: "success"
            });
            setTimeout(() => {
              tsvBtn.innerHTML = icon("tsv");
            }, 1200);
          }).catch((err) => {
            Log(`Clipboard write failed: ${err.message}`, "error");
          });
        });
        inlineContainer.appendChild(tsvBtn);
      }
      if (showGoogleSheet) {
        const sheetsBtn = targetDoc.createElement("button");
        sheetsBtn.type = "button";
        sheetsBtn.className = "sctk-inline-btn sctk-inline-btn-sheets";
        sheetsBtn.innerHTML = icon("sheets");
        sheetsBtn.title = "Send to Google Sheet";
        sheetsBtn.setAttribute("aria-label", "Send to Google Sheet");
        sheetsBtn.addEventListener("click", async (e) => {
          e.stopPropagation();
          const tsvTemplate = Config.global.cardFormatterTSVTemplate || "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}";
          const tsvLine = CardMetadataExtractor.compile(tsvTemplate, tokens);
          sheetsBtn.disabled = true;
          showToast({
            message: "Sending row to Google Sheet...",
            variant: "info"
          });
          const res = await sendToGoogleSheet({
            sheetId: Config.global.cardFormatterGoogleSheetId,
            worksheet: Config.global.cardFormatterGoogleSheetWorksheet,
            tsvLine,
            webAppUrl: Config.global.cardFormatterGoogleSheetWebAppUrl
          });
          sheetsBtn.disabled = false;
          if (res.success) {
            sheetsBtn.innerHTML = icon("check");
            showToast({
              message: `Pasted into <b>${Utils.escape.html(res.sheetName || Config.global.cardFormatterGoogleSheetWorksheet || "Google Sheet")}</b> at cell <b>${Utils.escape.html(res.cellRef || "")}</b>`,
              variant: "success"
            });
            setTimeout(() => {
              sheetsBtn.innerHTML = icon("sheets");
            }, 1200);
          } else {
            showToast({
              message: `Google Sheet Error: <b>${Utils.escape.html(res.message)}</b>`,
              variant: "error"
            });
          }
        });
        inlineContainer.appendChild(sheetsBtn);
      }
      const playerName = tokens.PlayerName;
      if (playerName) {
        const searchQuery = encodeURIComponent(playerName.trim()).replace(
          /%20/g,
          "+"
        );
        if (showBRef) {
          const brefBtn = targetDoc.createElement("button");
          brefBtn.type = "button";
          brefBtn.className = "sctk-inline-btn sctk-inline-btn-bref";
          brefBtn.innerHTML = icon("bref");
          brefBtn.title = "Search Baseball Reference";
          brefBtn.setAttribute("aria-label", "Search Baseball Reference");
          brefBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const brefUrl = `https://www.baseball-reference.com/search/search.fcgi?search=${searchQuery}`;
            const inBackground = Config.global.cardFormatterLinkTarget !== "focus";
            Utils.openInTab(brefUrl, inBackground, win);
          });
          inlineContainer.appendChild(brefBtn);
        }
        if (showCardLadder) {
          const ladderBtn = targetDoc.createElement("button");
          ladderBtn.type = "button";
          ladderBtn.className = "sctk-inline-btn sctk-inline-btn-ladder";
          ladderBtn.innerHTML = icon("cardladder");
          ladderBtn.title = "Search Card Ladder";
          ladderBtn.setAttribute("aria-label", "Search Card Ladder");
          ladderBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const ladderUrl = buildCardLadderUrl(tokens, /* @__PURE__ */ new Date(), playerName);
            const inBackground = Config.global.cardFormatterLinkTarget !== "focus";
            Utils.openInTab(ladderUrl, inBackground, win);
          });
          inlineContainer.appendChild(ladderBtn);
        }
        if (showGoogle) {
          const googleBtn = targetDoc.createElement("button");
          googleBtn.type = "button";
          googleBtn.className = "sctk-inline-btn sctk-inline-btn-google";
          googleBtn.innerHTML = icon("google");
          googleBtn.title = "Search Google";
          googleBtn.setAttribute("aria-label", "Search Google");
          googleBtn.addEventListener("click", (e) => {
            e.stopPropagation();
            const googleUrl = `https://www.google.com/search?q=${searchQuery}`;
            const inBackground = Config.global.cardFormatterLinkTarget !== "focus";
            Utils.openInTab(googleUrl, inBackground, win);
          });
          inlineContainer.appendChild(googleBtn);
        }
      }
      if (inlineContainer.childElementCount > 0) {
        targetCell.appendChild(inlineContainer);
      }
    });
  }
  var activeObserver = null;
  function initCardNameFormatter() {
    Log("Initializing Player Quick Links module", "info");
    if (activeObserver) {
      activeObserver.disconnect();
      activeObserver = null;
    }
    if (Config.global.cardFormatterOutputMode === "inline") {
      renderInlineQuickLinks(document);
      const targetArea = document.querySelector("#main-content-area") || document.querySelector("#content") || document.body;
      if (targetArea && typeof MutationObserver !== "undefined") {
        const debouncedRender = debounce(() => {
          renderInlineQuickLinks(document);
        }, 150);
        activeObserver = new MutationObserver(debouncedRender);
        activeObserver.observe(targetArea, { childList: true, subtree: true });
      }
      return;
    }
    const handleSelection = debounce(() => {
      if (Config.global.cardFormatterOutputMode === "inline") {
        FormattedCopyPopover.hide();
        return;
      }
      const selection = window.getSelection();
      if (!selection || selection.isCollapsed) {
        FormattedCopyPopover.hide();
        return;
      }
      const tokens = CardMetadataExtractor.extract(selection);
      if (!tokens || !tokens.PlayerName) {
        FormattedCopyPopover.hide();
        return;
      }
      const template = Config.global.cardFormatterTemplate || "{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}";
      const formatted = CardMetadataExtractor.compile(template, tokens);
      if (!formatted) {
        FormattedCopyPopover.hide();
        return;
      }
      const showCopy = Config.global.cardFormatterShowCopy !== false;
      const showTSV = Config.global.cardFormatterShowTSV !== false;
      const showBRef = Config.global.cardFormatterShowBRef !== false;
      const showCardLadder = Config.global.cardFormatterShowCardLadder !== false;
      const showGoogle = Config.global.cardFormatterShowGoogle !== false;
      const hasSearch = showBRef || showCardLadder || showGoogle;
      if (!showCopy && !showTSV && !hasSearch) {
        FormattedCopyPopover.hide();
        return;
      }
      if (!hasSearch && !showTSV && showCopy && Config.global.cardFormatterOutputMode === "clipboard") {
        if (window.navigator?.clipboard?.writeText) {
          window.navigator.clipboard.writeText(formatted).then(() => {
            showToast({
              message: `Copied: <b>${Utils.escape.html(formatted)}</b>`,
              variant: "success"
            });
          });
        }
      } else {
        FormattedCopyPopover.show(selection, formatted, tokens);
      }
    }, 250);
    document.addEventListener("selectionchange", handleSelection);
    document.addEventListener("mousedown", (e) => {
      const popover = document.getElementById(FormattedCopyPopover.elementId);
      if (popover && !popover.contains(e.target)) {
        FormattedCopyPopover.hide();
      }
    });
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        FormattedCopyPopover.hide();
      }
    });
  }

  // src/modules/checklistEnhancer.js
  function getFilterPlaceholder() {
    if (Routes.isViewAll()) {
      return "Filter sets by name, year, or category...";
    }
    if (Routes.isChecklist() || Routes.isViewSet()) {
      return "Filter cards by #, player, or team...";
    }
    if (Routes.isCollection() || Routes.isForSaleTrade() || Routes.isWantlist() || Routes.isAddMultiples()) {
      return "Filter cards by #, player, or team...";
    }
    if (Routes.isPlayerPage() || Routes.isPlayerCollection()) {
      return "Filter cards by #, set, or year...";
    }
    return "Filter items by name, number, or keyword...";
  }
  var FILTER_SCOPES = SELECTOR_REGISTRY.checklist.scopes;
  var {
    dataRows: DATA_ROW_SELECTOR,
    listings: LISTING_SELECTOR,
    itemLinks: ITEM_LINK_SELECTOR,
    detailRows: DETAIL_SELECTOR,
    // Navigation, pickers and sidebars: never a listing, never searchable text.
    chrome: CHROME_SELECTOR
  } = SELECTOR_REGISTRY.checklist;
  var HIDDEN_CLASS = "tk-hidden";
  var WRAP_ID = "tk-checklist-filter-wrap";
  var HELP_ID = "tk-filter-help";
  var LISTING_PART_SELECTOR = `${LISTING_SELECTOR}, tr, li`;
  var CARD_LINK_SELECTOR = 'a[href*="ViewCard.cfm"], a[href*="/cid/"], a[href*="CollectionCard.cfm"]';
  var ACTION_LINK = /Collection(Add|Edit|Want|Status|Move|Remove)|SalesLinks|MODE=|(Team|Person)\.cfm/;
  var NON_TEXT_TAGS = /* @__PURE__ */ new Set(["SCRIPT", "STYLE", "SELECT", "BUTTON", "TEXTAREA", "TEMPLATE"]);
  var INLINE_TAGS = /* @__PURE__ */ new Set(["A", "B", "I", "EM", "STRONG", "SPAN", "SMALL", "SUP", "SUB", "FONT", "U"]);
  var FILTER_HELP = `
  <p>Shows rows that match <strong>every</strong> word. Case and accents are ignored.</p>
  <ul>
    <li><code>trout</code><span>Text anywhere in the card name, team, set or notes</span></li>
    <li><code>20</code><span>Card number 20, or 20 as a whole number in the name, team or set</span></li>
    <li><code>#20</code><span>Card number 20 only</span></li>
    <li><code>#PP</code><span>Card numbers with that prefix, such as PP-7</span></li>
    <li><code>"mike trout"</code><span>Exact phrase</span></li>
    <li><code>trout angels</code><span>Both words, in any order</span></li>
    <li><code>20, royals</code><span>Either one. Use , ; or | for OR</span></li>
    <li><code>1 2 3</code><span>Any of these numbers, when there are only numbers</span></li>
  </ul>
  <p>Press Escape in the box to clear the filter.</p>`;
  function fold(text) {
    return text.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim();
  }
  var cleanNumber = (cardNo) => (cardNo || "").replace(/^#/, "").trim().toLowerCase();
  function visibleText(node, skip = null) {
    let out = "";
    for (let child = node.firstChild; child; child = child.nextSibling) {
      if (child.nodeType === 3) {
        out += child.data;
      } else if (child.nodeType === 1 && child !== skip && !NON_TEXT_TAGS.has(child.tagName)) {
        if ((child.className || child.id) && child.matches(CHROME_SELECTOR)) continue;
        const text = visibleText(child, skip);
        out += INLINE_TAGS.has(child.tagName) ? text : ` ${text} `;
      }
    }
    return out;
  }
  function readItem(el3) {
    const cells = el3.cells ? Array.from(el3.cells) : [el3];
    const textFrom = (cell, skip) => cells.slice(Math.max(0, cells.indexOf(cell))).map((c) => visibleText(c, skip)).join(" ");
    const cardLinks = Array.from(el3.querySelectorAll(CARD_LINK_SELECTOR)).filter(
      (a) => a.textContent.trim() && !a.querySelector("img, i") && !ACTION_LINK.test(a.href) && !a.closest(CHROME_SELECTOR)
    );
    const [link] = cardLinks;
    if (link) {
      const text2 = link.textContent.trim();
      const hasOwnName = cardLinks.length > 1 || el3.querySelector('a[href*="Person.cfm"]') !== null;
      if (/^\S{1,15}$/.test(text2) && (/\d|^nno$/i.test(text2) || hasOwnName)) {
        return { cardNo: text2, names: textFrom(link.closest("td"), link) };
      }
    }
    const text = link ? textFrom(link.closest("td")) : visibleText(el3);
    const titled = text.match(/#\s?([^\s,;]+)/);
    if (titled) return { cardNo: titled[1], names: text.replace(titled[0], " ") };
    const first = el3.cells?.[0];
    const firstText = first ? visibleText(first).trim() : "";
    if (/^(?=.*\d)[A-Z0-9-]{1,10}$/i.test(firstText) && !first.querySelector('img, a[href*="CollectionEdit"]')) {
      return { cardNo: firstText, names: textFrom(cells[1] || first, first) };
    }
    return { cardNo: "", names: text };
  }
  function extractCardNo(el3) {
    return el3 ? readItem(el3).cardNo : "";
  }
  var rowsOf = (container) => container.rows ? Array.from(container.rows) : Array.from(container.children).filter((child) => child.tagName === "LI");
  var outsideChrome = (el3) => !el3.closest(CHROME_SELECTOR);
  var holds = (row, selector) => Array.from(row.querySelectorAll(selector)).some(outsideChrome);
  function isDetailRow(row) {
    if (row.tagName !== "TR") return row.matches(DETAIL_SELECTOR);
    if (row.cells.length !== 1) return false;
    const [cell] = row.cells;
    return cell.querySelector(DETAIL_SELECTOR) !== null || cell.textContent.trim() === "" && !cell.querySelector("img, input, select");
  }
  function isDataRow(row) {
    return !Array.from(row.cells || []).some((cell) => cell.tagName === "TH") && !isDetailRow(row) && holds(row, DATA_ROW_SELECTOR) && // A row wrapping another table is page layout.
    !(row.cells && holds(row, "table"));
  }
  function findListings(scope) {
    const found = [];
    let fallback = null;
    scope.querySelectorAll(LISTING_SELECTOR).forEach((container) => {
      if (!outsideChrome(container)) return;
      if (found.length > 0 && found[found.length - 1].container.contains(container)) return;
      const all = rowsOf(container);
      const rows = all.filter(isDataRow);
      const single = rows.length === 1 && holds(rows[0], ITEM_LINK_SELECTOR) && !rows[0].querySelector("h1, h2, h3");
      if (rows.length > 1 || single) {
        found.push({ container, rows });
        return;
      }
      if (container.rows && all.length > 1 && !container.querySelector("table")) {
        const plain = all.filter((row) => !row.querySelector("th") && row.textContent.trim() !== "");
        if (plain.length > (fallback?.rows.length || 0)) fallback = { container, rows: plain };
      }
    });
    return found.length > 0 || !fallback ? found : [fallback];
  }
  function detailsOf(row) {
    const details = [];
    let next = row.nextElementSibling;
    while (next && (next.tagName === row.tagName || next.matches(DETAIL_SELECTOR)) && isDetailRow(next)) {
      details.push(next);
      next = next.nextElementSibling;
    }
    return details;
  }
  function indexListings(listings) {
    return listings.flatMap(
      ({ rows }) => rows.map((el3) => {
        const { cardNo, names } = readItem(el3);
        const details = detailsOf(el3);
        return {
          el: el3,
          details,
          haystack: fold([el3, ...details].map((part) => visibleText(part)).join(" ")),
          names: fold(names),
          cardNo,
          cleanCardNo: cleanNumber(cardNo)
        };
      })
    );
  }
  function parseConditions(term) {
    const groups = [];
    let conditions = [];
    let onlyNumbers = true;
    const endGroup = () => {
      const tests = conditions;
      if (tests.length > 0) {
        groups.push(onlyNumbers ? (row) => tests.some((test) => test(row)) : (row) => tests.every((test) => test(row)));
      }
      conditions = [];
      onlyNumbers = true;
    };
    for (const [token, phrase] of term.matchAll(/"([^"]*)"?|[,;|]|[^,;|.\s"]+/g)) {
      if (/^[,;|]$/.test(token)) {
        endGroup();
        continue;
      }
      if (phrase !== void 0) {
        const text2 = fold(phrase);
        if (text2) {
          conditions.push(({ haystack }) => haystack.includes(text2));
          onlyNumbers = false;
        }
        continue;
      }
      const text = fold(token);
      const number = text.replace(/^#/, "");
      if (!number) continue;
      if (!/^(#|\d+[a-z]?$)/.test(text)) onlyNumbers = false;
      if (text.startsWith("#")) {
        conditions.push(
          ({ cleanCardNo, haystack }) => cleanCardNo ? cleanCardNo === number || cleanCardNo.startsWith(`${number}-`) : haystack.includes(text)
        );
      } else if (/^\d+$/.test(number)) {
        const word = new RegExp(`(?<![a-z0-9])${number}(?![a-z0-9])`);
        conditions.push(
          ({ cleanCardNo, names, haystack }) => cleanCardNo === number || word.test(names ?? (cleanCardNo ? "" : haystack))
        );
      } else {
        conditions.push(({ haystack }) => haystack.includes(text));
      }
    }
    endGroup();
    return groups;
  }
  function applyFilter(index, term) {
    const conditions = parseConditions(term || "");
    let visible = 0;
    const updates = index.map((row) => {
      const cleanCardNo = row.cleanCardNo ?? cleanNumber(row.cardNo || extractCardNo(row.el));
      const match = conditions.length === 0 || conditions.some((test) => test({ ...row, cleanCardNo }));
      if (match) visible++;
      return { row, match };
    });
    const updateVisibility = () => {
      updates.forEach(({ row, match }) => {
        row.el.classList.toggle(HIDDEN_CLASS, !match);
        row.details?.forEach((detail) => detail.classList.toggle(HIDDEN_CLASS, !match));
      });
    };
    if (typeof requestAnimationFrame === "function") {
      requestAnimationFrame(updateVisibility);
    } else {
      updateVisibility();
    }
    return visible;
  }
  function findFilterScope(root = document) {
    for (const selector of FILTER_SCOPES) {
      const el3 = root.querySelector(selector);
      if (el3 && el3.querySelector(LISTING_SELECTOR)) return el3;
    }
    return null;
  }
  function targetFor(listings, scope) {
    if (listings.length === 0) return null;
    let target = listings[0].container;
    if (listings.length > 1) {
      while (target.parentElement && target.parentElement !== scope && !listings.slice(1).some(({ container }) => target.parentElement.contains(container))) {
        target = target.parentElement;
      }
      while (target.previousElementSibling?.matches("h1, h2, h3, h4, h5, h6, a[name]")) {
        target = target.previousElementSibling;
      }
    }
    return target;
  }
  var COPY_FORMATS = [
    {
      id: "tk-checklist-filter-copy-friendly",
      icon: "copy",
      title: "Copy Formatted Text",
      toast: "Copied",
      enabled: () => Config.global.cardFormatterShowCopy !== false,
      template: () => Config.global.cardFormatterTemplate || "{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}"
    },
    {
      id: "tk-checklist-filter-copy-tsv",
      icon: "tsv",
      title: "Copy Tab-Separated Values (TSV)",
      toast: "Copied TSV for",
      enabled: () => Config.global.cardFormatterShowTSV !== false,
      template: () => Config.global.cardFormatterTSVTemplate || "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}"
    }
  ];
  function copyRows(rows, format, button) {
    if (rows.length === 0) {
      showToast({ message: "No matching items to copy.", variant: "warning" });
      return;
    }
    const template = format.template();
    const lines = rows.map(({ el: el3 }) => {
      const tokens = CardMetadataExtractor.extractFromRow(el3, document);
      return tokens ? CardMetadataExtractor.compile(template, tokens) : el3.textContent.replace(/\s+/g, " ").trim();
    }).filter(Boolean);
    const clipboard = (document.defaultView || window).navigator?.clipboard;
    const written = clipboard?.writeText ? clipboard.writeText(lines.join("\n")) : Promise.resolve();
    written.then(() => {
      button.innerHTML = icon("check");
      showToast({ message: `${format.toast} <b>${lines.length}</b> filtered record(s) to clipboard`, variant: "success" });
      setTimeout(() => {
        button.innerHTML = icon(format.icon);
      }, 1200);
    }).catch((err) => {
      Log(`Clipboard write failed: ${err.message}`, "error");
    });
  }
  var activeFilter = null;
  function installFilter(mainContent) {
    if (document.getElementById(WRAP_ID)) return true;
    let listings = findListings(mainContent);
    let target = targetFor(listings, mainContent);
    if (!target) return false;
    const itemCount = listings.reduce((sum, { rows }) => sum + rows.length, 0);
    Log(`Checklist filter indexed ${itemCount} data item(s).`, "info");
    recordContract("checklistEnhancer", `indexed ${itemCount} data item(s)`, itemCount > 0);
    const copyEnabled = Config.modules.cardNameFormatter?.enabled !== false;
    const copyButtons = COPY_FORMATS.map(
      (format) => `
    <button type="button" id="${format.id}" class="sctk-btn" title="${format.title}" aria-label="${format.title}" style="display: ${copyEnabled && format.enabled() ? "inline-flex" : "none"};">
      ${icon(format.icon)}
    </button>`
    ).join("");
    const filterWrap = document.createElement("div");
    filterWrap.id = WRAP_ID;
    filterWrap.innerHTML = `
    <strong>Filter Items</strong>
    ${helpTipMarkup({ id: HELP_ID, label: "Filter Matching Help", body: FILTER_HELP })}
    <div id="tk-checklist-filter-container">
      <input type="text" id="tk-checklist-filter" placeholder="${getFilterPlaceholder()}" autocomplete="off"
             title="Type to filter active listing items in real time" aria-label="Filter Items">
      <button type="button" id="tk-checklist-filter-clear" title="Clear Filter" aria-label="Clear Filter" style="display: none;">
        ${icon("x")}
      </button>
    </div>
    <button type="button" id="tk-checklist-filter-select-all" class="sctk-btn" title="Select all visible matching items" aria-label="Select All Visible Items" style="display: none;">
      Select All
    </button>
    <span id="tk-filter-count" aria-live="polite"></span>${copyButtons}
  `;
    target.before(filterWrap);
    initHelpTip(filterWrap, HELP_ID);
    const countEl = filterWrap.querySelector("#tk-filter-count");
    const input = filterWrap.querySelector("#tk-checklist-filter");
    const clearBtn = filterWrap.querySelector("#tk-checklist-filter-clear");
    const selectAllBtn = filterWrap.querySelector("#tk-checklist-filter-select-all");
    let index = null;
    const getIndex = () => {
      index ??= indexListings(listings);
      return index;
    };
    const visibleRows = () => getIndex().filter(({ el: el3 }) => !el3.classList.contains(HIDDEN_CLASS));
    const currentTerm = () => input.value.toLowerCase().trim();
    const apply = (term) => {
      const rows = getIndex();
      const visible = applyFilter(rows, term);
      countEl.textContent = term === "" ? "" : `${visible} of ${rows.length}`;
      const canSelect = term !== "" && visible > 0 && rows.some(({ el: el3 }) => el3.querySelector('input[type="checkbox"]'));
      selectAllBtn.style.display = canSelect ? "inline-flex" : "none";
      Log(`Checklist filter: applied term "${term}" (${visible} of ${rows.length} visible)`, "debug");
    };
    const run = debounce(apply, Config.global.checklistFilterDebounceMs);
    const performFilter = () => {
      clearBtn.style.display = input.value.trim() !== "" ? "inline-flex" : "none";
      run(currentTerm());
    };
    input.addEventListener("focus", getIndex, { once: true });
    input.addEventListener("input", performFilter);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") e.preventDefault();
      if (e.key === "Escape" && input.value !== "") {
        e.stopPropagation();
        input.value = "";
        performFilter();
      }
    });
    clearBtn.addEventListener("click", () => {
      input.value = "";
      input.focus();
      performFilter();
    });
    selectAllBtn.addEventListener("click", () => {
      let count = 0;
      visibleRows().forEach(({ el: el3 }) => {
        const cb = el3.querySelector('input[type="checkbox"]');
        if (cb && !cb.checked) {
          cb.click();
          count++;
        }
      });
      Log(`Checklist filter: "Select All" clicked, checked ${count} matching item checkbox(es).`, "debug");
    });
    COPY_FORMATS.forEach((format) => {
      const button = filterWrap.querySelector(`#${format.id}`);
      button.addEventListener("click", () => copyRows(visibleRows(), format, button));
    });
    if (typeof requestIdleCallback === "function") {
      requestIdleCallback(() => filterWrap.isConnected && getIndex());
    }
    activeFilter = {
      invalidate: () => {
        index = null;
      },
      refresh: () => {
        listings = findListings(mainContent);
        index = null;
        const nextTarget = targetFor(listings, mainContent);
        if (nextTarget && nextTarget !== target) {
          target = nextTarget;
          const hadFocus = document.activeElement === input;
          target.before(filterWrap);
          if (hadFocus) input.focus();
        }
        if (currentTerm() !== "") apply(currentTerm());
      }
    };
    return true;
  }
  function isOwnMutation({ target, addedNodes, removedNodes }) {
    if (target.closest?.(`#${WRAP_ID}`)) return true;
    const nodes = [...addedNodes, ...removedNodes];
    return nodes.length > 0 && nodes.every((node) => node.id === WRAP_ID);
  }
  var ActiveObservers = /* @__PURE__ */ new Set();
  function disconnectChecklistEnhancer() {
    ActiveObservers.forEach((obs) => {
      try {
        obs.disconnect();
      } catch {
      }
    });
    ActiveObservers.clear();
  }
  function observeChecklistFilter(options = {}) {
    disconnectChecklistEnhancer();
    if (typeof MutationObserver !== "function" || typeof document === "undefined") return null;
    const target = document.getElementById("main-content-area") || document.getElementById("content") || document.body;
    if (!target) return null;
    let debounceTimer = null;
    const observer = new MutationObserver((mutations) => {
      const outside = mutations.filter((m) => !isOwnMutation(m));
      if (outside.length === 0) return;
      activeFilter?.invalidate();
      const listingChanged = outside.some(
        (m) => [...m.addedNodes, ...m.removedNodes].some(
          (node) => node.nodeType === 1 && (node.matches(LISTING_PART_SELECTOR) || node.querySelector(LISTING_PART_SELECTOR))
        )
      );
      if (!listingChanged) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        try {
          if (document.getElementById(WRAP_ID)) {
            activeFilter?.refresh();
            return;
          }
          const scope = findFilterScope();
          if (scope && installFilter(scope)) {
            Log("Checklist Enhancer: Installed filter bar via late DOM update / AJAX observer.", "info");
          }
        } catch (err) {
          Log(`Checklist Enhancer observer error: ${err.message}`, "warn");
        }
      }, 150);
    });
    try {
      observer.observe(target, { childList: true, subtree: true });
      ActiveObservers.add(observer);
      if (options.timeoutMs > 0) {
        setTimeout(() => {
          if (debounceTimer) clearTimeout(debounceTimer);
          try {
            observer.disconnect();
          } finally {
            ActiveObservers.delete(observer);
          }
        }, options.timeoutMs);
      }
    } catch (err) {
      Log(`Checklist Enhancer: Failed to observe target element: ${err.message}`, "warn");
      observer.disconnect();
      return null;
    }
    return observer;
  }
  function initChecklistEnhancer() {
    if (!Config.modules.checklistEnhancer.actions.realtimeFilter) return;
    disconnectChecklistEnhancer();
    if (document.getElementById(WRAP_ID)) {
      observeChecklistFilter();
      return;
    }
    const scope = findFilterScope();
    if (!scope) {
      Log("Checklist Enhancer: Waiting for listing container to render...", "info");
      assertContract("checklistEnhancer", [
        { selector: FILTER_SCOPES.join(", "), label: "a listing container holding a table or list", optional: true }
      ]);
    } else {
      installFilter(scope);
    }
    observeChecklistFilter();
  }

  // src/core/idle.js
  function onIdle(fn) {
    if (typeof requestIdleCallback === "function") requestIdleCallback(fn, { timeout: 500 });
    else setTimeout(fn, 16);
  }

  // src/modules/setListEnhancer.js
  var CHUNK_SIZE = Config.global?.setListEnhancerChunkSize ?? 25;
  var SET_LINK_SELECTOR = SELECTOR_REGISTRY.setLinks.join(", ");
  function findSetLinks(root = document) {
    return Array.from(root.querySelectorAll(SET_LINK_SELECTOR)).filter((link) => {
      if (link.closest("#sctk-toolbar")) return false;
      if (!extractSid(link.href)) return false;
      if (link.hasAttribute("data-bs-toggle") || link.hasAttribute("data-toggle")) return false;
      if (/#offcanvas/i.test(link.href) || /#menu/i.test(link.href)) return false;
      if (link.querySelector("h1, h2, h3, h4, h5, h6, .site, .offcanvas-title")) return false;
      if (link.closest(".offcanvas-header, .navbar-header")) return false;
      const text = link.textContent.trim();
      if (text.length === 0) return false;
      if (/^[\u25B6\u25C0\u25BC\u25B2►◄▼▲\s+-]+$/.test(text)) return false;
      return true;
    });
  }
  function findUninjectedSetLinks(root = document) {
    return findSetLinks(root).filter((link) => !link.dataset.tkInjected);
  }
  function isExpandableParent(link) {
    const parentLi = link.closest("li");
    if (!parentLi) return false;
    if (parentLi.querySelector("ul") !== null) return true;
    let prev = link.previousElementSibling;
    while (prev) {
      const isToggleImage = prev.tagName === "IMG" && (prev.src.includes("plus") || prev.src.includes("minus") || prev.hasAttribute("onclick"));
      const isCaret = prev.tagName === "I" && prev.className.includes("caret");
      if (isToggleImage || isCaret || prev.hasAttribute("onclick")) return true;
      prev = prev.previousElementSibling;
    }
    return false;
  }
  function buildBadgeGroup(link, setId, currentPageSid) {
    if (currentPageSid && setId === currentPageSid) return null;
    const setName = link.textContent.trim();
    const container = document.createElement("span");
    container.className = "tk-injected-badge-group";
    container.style.display = "inline-flex";
    container.style.alignItems = "center";
    container.style.marginLeft = "8px";
    const expandable = isExpandableParent(link);
    const include = getSetLinkBadges().filter(
      (key) => expandable || key !== "INSERTS" && key !== "PARALLELS"
    );
    renderBadgeSet(container, setId, {
      include,
      onPin: (e) => {
        e.preventDefault();
        const added = Pins.add({
          id: setId,
          name: setName,
          url: link.href,
          year: deriveSetYear(setName, link.href)
        });
        if (!added) return;
        Toolbar.renderPins();
        showToast({ message: `Pinned: <b>${Utils.escape.html(setName)}</b>` });
      },
      onExport: (e) => {
        e.preventDefault();
        const fullUrl = Utils.toFullUrl(link.getAttribute("href") || `/Checklist.cfm/sid/${setId}/`);
        Log(`[CLIENT] Set list badge CSV Export requested for set ID ${setId} (${setName}) — ${fullUrl}`, "info", "client");
        exportSetCSV(setId, setName);
      },
      onExportHierarchy: (e) => {
        e.preventDefault();
        const parentLi = link.closest("li");
        let category = "Major Releases";
        if (parentLi) {
          let prev = parentLi.previousElementSibling;
          while (prev) {
            if (prev.tagName === "H3" && prev.classList.contains("site")) {
              category = prev.textContent.trim().replace(/\s*\(\d+\)$/, "");
              break;
            }
            prev = prev.previousElementSibling;
          }
        }
        const nextEl = parentLi ? parentLi.nextElementSibling : null;
        const hasHideDiv = !!(nextEl && nextEl.tagName === "DIV" && nextEl.id.startsWith("hideDiv"));
        const sport = resolveSportFromDocument();
        const year = resolveYearFromDocument(setName);
        exportSingleParentSetHierarchy(setId, setName, { sport, year, category, hasHideDiv });
      },
      displayMode: Config.global?.setButtonDisplay || "both"
    });
    return container;
  }
  function reinjectSetActions() {
    document.querySelectorAll(".tk-injected-badge-group").forEach((el3) => el3.remove());
    document.querySelectorAll("[data-tk-injected]").forEach((el3) => {
      delete el3.dataset.tkInjected;
    });
    const links = findSetLinks();
    injectSetActions(links);
  }
  function injectSetActions(links) {
    const currentPageSid = extractSid(window.location.href);
    let injected = 0;
    links.forEach((link) => {
      if (link.dataset.tkInjected) return;
      const setId = extractSid(link.href);
      if (!setId) return;
      link.dataset.tkInjected = "true";
      const group = buildBadgeGroup(link, setId, currentPageSid);
      if (!group) return;
      const fragment = document.createDocumentFragment();
      fragment.appendChild(group);
      link.after(fragment);
      injected++;
    });
    return injected;
  }
  function injectInChunks(links, onDone = () => {
  }) {
    let cursor = 0;
    let total = 0;
    const chunkSize = Config.global?.setListEnhancerChunkSize ?? CHUNK_SIZE;
    const step = () => {
      const slice = links.slice(cursor, cursor + chunkSize);
      cursor += chunkSize;
      total += injectSetActions(slice);
      if (cursor < links.length) {
        onIdle(step);
      } else {
        onDone(total);
      }
    };
    step();
  }
  var ActiveObservers2 = /* @__PURE__ */ new Set();
  function disconnectSetListEnhancer() {
    ActiveObservers2.forEach((obs) => {
      try {
        obs.disconnect();
      } catch {
      }
    });
    ActiveObservers2.clear();
  }
  function observeSetLinks(options = {}) {
    disconnectSetListEnhancer();
    if (typeof MutationObserver !== "function" || typeof document === "undefined") return null;
    const target = document.getElementById("main-content-area") || document.body;
    if (!target) return null;
    let debounceTimer = null;
    const observer = new MutationObserver((mutations) => {
      const isSelfMutation = mutations.every((m) => Array.from(m.addedNodes).every((node) => node.nodeType === 1 && (node.classList?.contains("tk-injected-badge-group") || node.querySelector?.(".tk-injected-badge-group") !== null)));
      if (isSelfMutation) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        try {
          const pending = findUninjectedSetLinks();
          if (pending.length > 0) {
            injectInChunks(pending, (n) => {
              if (n > 0) {
                Log(`Set List Enhancer: Enhanced ${n} late-rendered / dynamic set link(s).`, "info");
              }
            });
          }
        } catch (err) {
          Log(`Set List Enhancer observer error: ${err.message}`, "warn");
        }
      }, 150);
    });
    try {
      observer.observe(target, { childList: true, subtree: true });
      ActiveObservers2.add(observer);
      if (options.timeoutMs > 0) {
        setTimeout(() => {
          if (debounceTimer) clearTimeout(debounceTimer);
          try {
            observer.disconnect();
          } finally {
            ActiveObservers2.delete(observer);
          }
        }, options.timeoutMs);
      }
    } catch (err) {
      Log(`Set List Enhancer: Failed to observe target element: ${err.message}`, "warn");
      observer.disconnect();
      return null;
    }
    return observer;
  }
  function initSetListEnhancer() {
    disconnectSetListEnhancer();
    const setLinks = findSetLinks();
    if (setLinks.length === 0) {
      Log("Set List Enhancer: Waiting for set links to render...", "info");
      assertContract("setListEnhancer", [
        { selector: SET_LINK_SELECTOR, label: "set links (pin/export badge anchors)", optional: true }
      ]);
    } else {
      const pending = findUninjectedSetLinks();
      injectInChunks(pending, () => {
        const injectedCount = setLinks.filter((link) => link.dataset.tkInjected).length;
        Log(`Set List Enhancer: Enhanced ${injectedCount} of ${setLinks.length} set link(s).`, "info");
        recordContract("setListEnhancer", `badges on ${injectedCount} of ${setLinks.length} set link(s)`, injectedCount > 0);
      });
    }
    observeSetLinks();
  }

  // src/modules/addMultiplesEnhancer.js
  var FOCUS_DEADLINE_MS = 1200;
  var STORAGE_BATCH_KEY = "sctoolkit_add_multiples_batch";
  var USER_INTENT_EVENTS = ["keydown", "pointerdown", "wheel"];
  var isSubmitting = false;
  var currentDirtyState = { isDirty: false, distinctRows: 0, totalQuantity: 0 };
  var activePauseInterval = null;
  function getStorage(root = document, win = null) {
    const targetWin = win || root && root.defaultView || (typeof window !== "undefined" ? window : null);
    return targetWin && targetWin.sessionStorage ? targetWin.sessionStorage : typeof globalThis !== "undefined" && globalThis.sessionStorage ? globalThis.sessionStorage : null;
  }
  function escapeHtml(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function applySaleTypeDefaults(root = document) {
    let changed = 0;
    root.querySelectorAll("select").forEach((select) => {
      const fsOpt = Array.from(select.options).find((opt) => opt.text.includes("For Sale/Trade"));
      if (!fsOpt || select.value === fsOpt.value) return;
      select.value = fsOpt.value;
      changed++;
    });
    return changed;
  }
  function autoScrollIfOutsideMiddle80(el3) {
    if (!el3 || typeof el3.getBoundingClientRect !== "function") return false;
    const viewportHeight = typeof window !== "undefined" && window.innerHeight || (typeof document !== "undefined" && document.documentElement ? document.documentElement.clientHeight : 0);
    if (!viewportHeight) return false;
    const rect = el3.getBoundingClientRect();
    const topThreshold = viewportHeight * 0.1;
    const bottomThreshold = viewportHeight * 0.9;
    if (rect.top < topThreshold || rect.bottom > bottomThreshold) {
      if (typeof el3.scrollIntoView === "function") {
        el3.scrollIntoView({ block: "center", inline: "nearest" });
      }
      return true;
    }
    return false;
  }
  function getPageIndex(url = typeof window !== "undefined" ? window.location.href : "", root = document) {
    if (url) {
      const match = /[?&]PageIndex=(\d+)/i.exec(url);
      if (match && match[1]) {
        const idx = parseInt(match[1], 10);
        if (!isNaN(idx) && idx > 0) return idx;
      }
    }
    if (root && typeof root.querySelector === "function") {
      const input = root.querySelector('input[name="PageIndex"]');
      if (input && input.value) {
        const idx = parseInt(input.value.trim(), 10);
        if (!isNaN(idx) && idx > 0) return idx;
      }
    }
    return 1;
  }
  function getNextPageUrl(currentPageIndex, root = document, baseUrl = typeof window !== "undefined" ? window.location.href : "") {
    if (!root || typeof root.querySelectorAll !== "function") return null;
    const links = Array.from(root.querySelectorAll(".pagination .page-item a.page-link"));
    const targetPageIndex = currentPageIndex + 1;
    for (const link of links) {
      const href = link.getAttribute("href");
      if (!href) continue;
      const pageMatch = /[?&]PageIndex=(\d+)/i.exec(href);
      if (pageMatch && pageMatch[1]) {
        const idx = parseInt(pageMatch[1], 10);
        if (idx === targetPageIndex) {
          return resolveUrl(href, baseUrl);
        }
      }
    }
    return null;
  }
  function resolveUrl(relativeOrAbsolute, base) {
    try {
      if (typeof URL !== "undefined" && base) {
        return new URL(relativeOrAbsolute, base).href;
      }
    } catch {
    }
    return relativeOrAbsolute;
  }
  function getDirtyQuantityInputs(root = document) {
    if (!root || typeof root.querySelectorAll !== "function") return [];
    const inputs = Array.from(root.querySelectorAll('input[name^="Quantity_"]'));
    return inputs.filter((el3) => {
      const val = (el3.value || "").trim();
      if (val === "" || val === "0") return false;
      const num = parseInt(val, 10);
      return !isNaN(num) && num > 0;
    });
  }
  function getDirtyCardDetails(root = document) {
    const dirtyInputs = getDirtyQuantityInputs(root);
    return dirtyInputs.map((input) => {
      const qty = parseInt((input.value || "").trim(), 10) || 0;
      const tr = input.closest ? input.closest("tr") : null;
      let cardNo = "";
      let player = "";
      if (tr && tr.querySelectorAll) {
        const cells = Array.from(tr.querySelectorAll("td"));
        const qtyTdIndex = cells.findIndex((td) => td.contains(input));
        if (qtyTdIndex !== -1) {
          if (cells[qtyTdIndex + 1]) {
            cardNo = (cells[qtyTdIndex + 1].textContent || "").trim();
          }
          if (cells[qtyTdIndex + 2]) {
            const playerLink = cells[qtyTdIndex + 2].querySelector("a");
            player = playerLink ? (playerLink.textContent || "").trim() : (cells[qtyTdIndex + 2].textContent || "").trim();
          }
        }
      }
      return {
        name: input.name,
        cardNo: cardNo || "N/A",
        player: player || "Unknown",
        qty
      };
    });
  }
  function getDirtyState(root = document) {
    const dirtyInputs = getDirtyQuantityInputs(root);
    let totalQty = 0;
    dirtyInputs.forEach((input) => {
      const qty = parseInt((input.value || "").trim(), 10);
      if (!isNaN(qty) && qty > 0) totalQty += qty;
    });
    return {
      isDirty: dirtyInputs.length > 0,
      distinctRows: dirtyInputs.length,
      totalQuantity: totalQty
    };
  }
  function setupDirtyTracking(root = document) {
    if (!root || typeof root.addEventListener !== "function") return;
    const updateState = () => {
      const nextState = getDirtyState(root);
      if (nextState.isDirty !== currentDirtyState.isDirty || nextState.distinctRows !== currentDirtyState.distinctRows || nextState.totalQuantity !== currentDirtyState.totalQuantity) {
        currentDirtyState = nextState;
        Log(
          `Add Multiples: Dirty state updated (isDirty: ${nextState.isDirty}, distinctRows: ${nextState.distinctRows}, totalQty: ${nextState.totalQuantity}).`,
          "debug"
        );
      }
    };
    root.addEventListener("input", (e) => {
      if (e.target && e.target.name && e.target.name.startsWith("Quantity_")) {
        updateState();
      }
    });
    root.addEventListener("change", (e) => {
      if (e.target && e.target.name && e.target.name.startsWith("Quantity_")) {
        updateState();
      }
    });
    updateState();
  }
  function setupBeforeUnloadWarning(win = typeof window !== "undefined" ? window : null, root = document) {
    const targetWin = win || root && root.defaultView || (typeof window !== "undefined" ? window : null);
    if (!targetWin || targetWin._sctoolkit_beforeunload_attached) return;
    targetWin._sctoolkit_beforeunload_attached = true;
    targetWin.addEventListener("beforeunload", (e) => {
      const dirty = getDirtyState(root);
      if (dirty.isDirty && !isSubmitting) {
        Log("Add Multiples: User attempted to leave page with unsaved changes.", "warn");
        const msg = "You have unsaved quantity changes. Are you sure you want to leave?";
        e.preventDefault();
        e.returnValue = msg;
        return msg;
      }
    });
  }
  function setupSubmitHandler(root = document) {
    if (!root || typeof root.querySelector !== "function") return;
    const form = root.querySelector("form#add") || root.querySelector('form[name="add"]') || root.querySelector('form[action*="CollectionAddMultiples"]');
    if (!form) {
      Log("Add Multiples: Add form element not found on page.", "warn");
      return;
    }
    form.addEventListener("submit", (e) => {
      if (isSubmitting) return;
      const dirtyState = getDirtyState(root);
      if (!dirtyState.isDirty || dirtyState.distinctRows === 0) {
        Log("Add Multiples: Submitting form with no quantity changes.", "info");
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      const pauseMs = Config.global?.addMultiplesPauseDurationMs ?? 3e3;
      if (pauseMs <= 0) {
        executeFormSubmit(form, dirtyState, root);
        return;
      }
      startPauseCountdown(form, dirtyState, pauseMs, root);
    });
  }
  function startPauseCountdown(form, dirtyState, pauseMs, root) {
    if (activePauseInterval) {
      clearInterval(activePauseInterval);
      activePauseInterval = null;
    }
    let remainingMs = pauseMs;
    let remainingSec = Math.ceil(remainingMs / 1e3);
    const warningAlert = form.querySelector(".alert.alert-warning") || form.querySelector(".alert-warning") || root.querySelector("#add .alert-warning");
    let originalHtml = "";
    if (warningAlert) {
      originalHtml = warningAlert.innerHTML;
    }
    const renderContent = (sec) => `
    <i class="fa-solid fa-circle-info me-2"></i>
    Adding <strong>${dirtyState.distinctRows}</strong> distinct card(s) (Total Quantity: <strong>${dirtyState.totalQuantity}</strong>).
    Processing in <span id="sctoolkit-pause-timer" class="fw-bold">${sec}</span>s...
    <button type="button" id="sctoolkit-cancel-add-btn" class="btn btn-sm btn-outline-danger ms-3">Cancel</button>
  `;
    if (warningAlert) {
      warningAlert.innerHTML = renderContent(remainingSec);
      autoScrollIfOutsideMiddle80(warningAlert);
    } else {
      const existingBanner = root.querySelector("#sctoolkit-add-pause-banner");
      if (existingBanner) existingBanner.remove();
      const banner = document.createElement("div");
      banner.id = "sctoolkit-add-pause-banner";
      banner.className = "alert alert-warning d-flex align-items-center justify-content-between my-3 shadow-sm";
      banner.role = "alert";
      banner.innerHTML = renderContent(remainingSec);
      if (form.parentNode) {
        form.parentNode.insertBefore(banner, form);
      }
      autoScrollIfOutsideMiddle80(banner);
    }
    Log(
      `Add Multiples: Pause initiated. Adding ${dirtyState.distinctRows} distinct card(s) (${dirtyState.totalQuantity} total qty). Countdown: ${remainingSec}s.`,
      "info"
    );
    const targetContainer = warningAlert || root.querySelector("#sctoolkit-add-pause-banner");
    const timerSpan = targetContainer ? targetContainer.querySelector("#sctoolkit-pause-timer") : null;
    const cancelBtn = targetContainer ? targetContainer.querySelector("#sctoolkit-cancel-add-btn") : null;
    const cleanup = () => {
      if (activePauseInterval) {
        clearInterval(activePauseInterval);
        activePauseInterval = null;
      }
      if (warningAlert && originalHtml) {
        warningAlert.innerHTML = originalHtml;
      } else {
        const banner = root.querySelector("#sctoolkit-add-pause-banner");
        if (banner) banner.remove();
      }
    };
    if (cancelBtn) {
      cancelBtn.addEventListener("click", () => {
        cleanup();
        isSubmitting = false;
        Log("Add Multiples: Addition process cancelled by user.", "info");
      });
    }
    activePauseInterval = setInterval(() => {
      remainingMs -= 1e3;
      remainingSec = Math.ceil(remainingMs / 1e3);
      if (remainingSec > 0) {
        if (timerSpan) timerSpan.textContent = String(remainingSec);
        Log(`Add Multiples: Countdown ${remainingSec}s remaining...`, "debug");
      } else {
        cleanup();
        executeFormSubmit(form, dirtyState, root);
      }
    }, 1e3);
  }
  function executeFormSubmit(form, dirtyState, root) {
    const targetWin = root && root.defaultView || (typeof window !== "undefined" ? window : null);
    const currentUrl = targetWin && targetWin.location ? targetWin.location.href : "";
    const currentPageIndex = getPageIndex(currentUrl, root);
    const nextPageUrl = getNextPageUrl(currentPageIndex, root, currentUrl);
    const autoAdvance = Config.global?.addMultiplesAutoAdvance ?? true;
    if (autoAdvance && nextPageUrl) {
      const nextPageIndex = currentPageIndex + 1;
      if (form.action) {
        if (/[?&]PageIndex=\d+/i.test(form.action)) {
          form.action = form.action.replace(/([?&]PageIndex=)\d+/i, `$1${nextPageIndex}`);
        } else {
          form.action += (form.action.includes("?") ? "&" : "?") + `PageIndex=${nextPageIndex}`;
        }
      }
      const pageIndexInput = form.querySelector('input[name="PageIndex"]');
      if (pageIndexInput) {
        pageIndexInput.value = String(nextPageIndex);
      }
    }
    const batchData = {
      distinctRows: dirtyState.distinctRows,
      totalQuantity: dirtyState.totalQuantity,
      pageIndex: currentPageIndex,
      items: getDirtyCardDetails(root),
      timestamp: Date.now()
    };
    try {
      const storage = getStorage(root);
      if (storage) {
        storage.setItem(STORAGE_BATCH_KEY, JSON.stringify(batchData));
      }
    } catch (err) {
      Log(`Add Multiples: Failed to save batch data to sessionStorage: ${err.message}`, "error");
    }
    isSubmitting = true;
    Log(
      `Add Multiples: Countdown complete. Submitting ${dirtyState.distinctRows} card(s) (${dirtyState.totalQuantity} total qty) from Page ${currentPageIndex}...`,
      "info"
    );
    if (typeof form.submit === "function") {
      form.submit();
    }
  }
  function checkAndHandlePostReloadSuccess(root = document) {
    if (!root || typeof root.querySelector !== "function") return;
    let batchData = null;
    const storage = getStorage(root);
    try {
      if (storage) {
        const stored = storage.getItem(STORAGE_BATCH_KEY);
        if (stored) {
          batchData = JSON.parse(stored);
          storage.removeItem(STORAGE_BATCH_KEY);
        }
      }
    } catch (err) {
      Log(`Add Multiples: Failed to read batch data from sessionStorage: ${err.message}`, "error");
    }
    if (!batchData) return;
    const targetWin = root && root.defaultView || (typeof window !== "undefined" ? window : null);
    const currentUrl = targetWin && targetWin.location ? targetWin.location.href : "";
    const currentPageIndex = getPageIndex(currentUrl, root);
    let successAlert = root.querySelector("#content > div.col-md-6.nopadding > div > div.alert.alert-success") || root.querySelector("#content .alert-success") || root.querySelector(".alert.alert-success");
    if (!successAlert) {
      successAlert = document.createElement("div");
      successAlert.className = "alert alert-success mt-2 mb-3";
      successAlert.role = "alert";
      const container = root.querySelector("#content > div.col-md-6.nopadding > div") || root.querySelector("#content") || root.body;
      if (container && container.firstChild) {
        container.insertBefore(successAlert, container.firstChild);
      } else if (container) {
        container.appendChild(successAlert);
      }
    }
    const { distinctRows, totalQuantity, pageIndex, items } = batchData;
    const isDifferentPage = currentPageIndex !== pageIndex;
    const pageLabel = isDifferentPage ? `from Page ${pageIndex}` : `(from Page ${pageIndex})`;
    successAlert.innerHTML = `
    <div class="d-flex align-items-center justify-content-between w-100 flex-wrap gap-2">
      <div>
        <i class="fa-solid fa-circle-check me-1"></i>
        The cards have been added ${pageLabel}: <strong>${distinctRows}</strong> distinct card(s), <strong>${totalQuantity}</strong> total item(s).
      </div>
      ${items && items.length > 0 ? `
        <div>
          <button type="button" id="sctoolkit-added-details-btn" class="btn btn-sm btn-outline-success">
            <i class="fa-solid fa-list me-1"></i> Details
          </button>
        </div>
      ` : ""}
    </div>
  `;
    const detailsBtn = successAlert.querySelector("#sctoolkit-added-details-btn");
    if (detailsBtn && items && items.length > 0) {
      detailsBtn.addEventListener("click", () => {
        showAddedDetailsModal(batchData, root);
      });
    }
    Log(
      `Add Multiples: Enhanced success message rendered on Page ${currentPageIndex} (${distinctRows} card(s), ${totalQuantity} total qty added from Page ${pageIndex}).`,
      "info"
    );
  }
  function showAddedDetailsModal(batchData, root = document) {
    const existingModal = root.querySelector("#sctoolkit-added-details-modal");
    if (existingModal) existingModal.remove();
    const modal = document.createElement("div");
    modal.id = "sctoolkit-added-details-modal";
    modal.className = "modal fade show";
    modal.tabIndex = -1;
    modal.style.cssText = "display: block; background: rgba(0, 0, 0, 0.5); z-index: 1060;";
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("role", "dialog");
    const itemsHtml = (batchData.items || []).map((item, idx) => `
    <tr>
      <td>${idx + 1}</td>
      <td><strong>${escapeHtml(item.cardNo)}</strong></td>
      <td>${escapeHtml(item.player)}</td>
      <td class="text-end"><span class="badge bg-primary fs-6">${item.qty}</span></td>
    </tr>
  `).join("");
    modal.innerHTML = `
    <div class="modal-dialog modal-lg modal-dialog-centered">
      <div class="modal-content shadow-lg">
        <div class="modal-header">
          <h5 class="modal-title">
            <i class="fa-solid fa-layer-group me-2"></i> Cards Added Details (Page ${batchData.pageIndex})
          </h5>
          <button type="button" class="btn-close" id="sctoolkit-details-modal-close-x" aria-label="Close"></button>
        </div>
        <div class="modal-body" style="max-height: 60vh; overflow-y: auto;">
          <table class="table table-striped table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>#</th>
                <th>Card No</th>
                <th>Player</th>
                <th class="text-end">Quantity</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>
        </div>
        <div class="modal-footer d-flex justify-content-between align-items-center">
          <div class="text-muted small">Total: ${batchData.distinctRows} card(s), ${batchData.totalQuantity} total item(s)</div>
          <button type="button" class="btn btn-secondary" id="sctoolkit-details-modal-close-btn">Close</button>
        </div>
      </div>
    </div>
  `;
    const docBody = root.body || (root.ownerDocument ? root.ownerDocument.body : root);
    docBody.appendChild(modal);
    const closeModal = () => {
      modal.remove();
      Log("Add Multiples: Details modal closed.", "debug");
    };
    const closeBtn = modal.querySelector("#sctoolkit-details-modal-close-btn");
    const closeX = modal.querySelector("#sctoolkit-details-modal-close-x");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (closeX) closeX.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }
  function focusFirstQuantityField(root = typeof document !== "undefined" ? document : null) {
    if (!root) return;
    const doc = root.ownerDocument || (root.nodeType === 9 ? root : typeof document !== "undefined" ? document : null);
    if (!doc) return;
    const target = (() => {
      const singleQtyInput = root.querySelector ? root.querySelector('input#Quantity, input[name="Quantity"]') : null;
      if (singleQtyInput && isEligibleInput(singleQtyInput)) return singleQtyInput;
      const inputs = InputIndex.getValidInputs();
      return inputs.find((el3) => el3.value === "0") || inputs[0] || null;
    })();
    if (!target) return;
    let cancelled = false;
    const focusDeadlineMs = Config.global?.addMultiplesFocusDeadlineMs ?? FOCUS_DEADLINE_MS;
    const deadline = Date.now() + focusDeadlineMs;
    const stop = () => {
      if (cancelled) return;
      cancelled = true;
      USER_INTENT_EVENTS.forEach((type) => doc.removeEventListener(type, stop, true));
    };
    USER_INTENT_EVENTS.forEach((type) => doc.addEventListener(type, stop, true));
    const assert = () => {
      if (cancelled) return;
      if (doc.activeElement !== target) {
        if (typeof target.focus === "function") {
          target.focus({ preventScroll: true });
        }
        if (typeof target.select === "function") {
          target.select();
        }
      }
      autoScrollIfOutsideMiddle80(target);
      if (Date.now() < deadline) {
        const raf = typeof requestAnimationFrame === "function" ? requestAnimationFrame : typeof window !== "undefined" && typeof window.requestAnimationFrame === "function" ? window.requestAnimationFrame : null;
        if (raf) raf(assert);
      } else {
        stop();
      }
    };
    assert();
  }
  function getSubmitButton(root = typeof document !== "undefined" ? document : null) {
    if (!root || typeof root.querySelector !== "function") return null;
    const form = root.querySelector ? root.querySelector("form#add") || root.querySelector('form[name="add"]') || root.querySelector('form[action*="CollectionAddMultiples"]') || root.querySelector("form") : null;
    const scope = form || root;
    let btn = scope.querySelector('button[type="submit"].btn-primary, button[type="submit"]');
    if (btn) return btn;
    btn = scope.querySelector('input[type="submit"]');
    if (btn) return btn;
    btn = scope.querySelector(".btn-primary");
    if (btn) return btn;
    const buttons = Array.from(scope.querySelectorAll("button"));
    btn = buttons.find((b) => (b.textContent || "").trim().toLowerCase().includes("add"));
    if (btn) return btn;
    return null;
  }
  function setupLastRowEnterHandler(root = typeof document !== "undefined" ? document : null) {
    if (!root || typeof root.addEventListener !== "function") return;
    root.addEventListener("keydown", (e) => {
      if (e.key !== "Enter" && e.code !== "NumpadEnter") return;
      const doc = root.ownerDocument || (root.nodeType === 9 ? root : typeof document !== "undefined" ? document : null);
      const active = doc && doc.activeElement || (typeof document !== "undefined" ? document.activeElement : null);
      if (!active || active.tagName !== "INPUT") return;
      if (active.id === "tk-checklist-filter" || active.name?.toLowerCase() === "pageindex" || active.id?.toLowerCase() === "pageindex") return;
      const inputs = InputIndex.getValidInputs();
      if (!inputs || inputs.length === 0) return;
      const index = inputs.indexOf(active);
      if (index === -1) return;
      if (index === inputs.length - 1) {
        const submitBtn = getSubmitButton(root);
        if (submitBtn) {
          e.preventDefault();
          e.stopPropagation();
          if (typeof submitBtn.focus === "function") {
            try {
              submitBtn.focus({ preventScroll: true });
            } catch {
              submitBtn.focus();
            }
            if (doc && doc.activeElement !== submitBtn) {
              submitBtn.focus();
            }
          }
          autoScrollIfOutsideMiddle80(submitBtn);
          Log("Add Multiples: Focus moved from last quantity input row to Add button.", "info");
        }
      }
    }, true);
  }
  function initAddMultiplesEnhancer(root = typeof document !== "undefined" ? document : null) {
    if (!root) return;
    if (typeof document !== "undefined") {
      document.addEventListener("focusin", (e) => {
        if (e.target && (e.target.tagName === "INPUT" || e.target.tagName === "SELECT" || e.target.tagName === "TEXTAREA")) {
          autoScrollIfOutsideMiddle80(e.target);
        }
      });
    }
    const changed = applySaleTypeDefaults(root);
    if (changed > 0) Log(`Add Multiples: defaulted ${changed} sale-type select(s).`, "debug");
    recordContract(
      "addMultiplesEnhancer",
      `${changed} sale-type select(s) defaulted`,
      root.querySelectorAll("select").length > 0
    );
    isSubmitting = false;
    setupDirtyTracking(root);
    setupBeforeUnloadWarning(typeof window !== "undefined" ? window : null, root);
    setupSubmitHandler(root);
    setupLastRowEnterHandler(root);
    checkAndHandlePostReloadSuccess(root);
    focusFirstQuantityField(root);
  }

  // src/data/collectionBrowseParser.js
  var COLLECTION_BROWSE_HEADER = [
    "Sport",
    "Year",
    "Set Name",
    "Child Set",
    "Card No",
    "Player Name",
    "Tags",
    "Print Run",
    "Qty"
  ];
  function parseSetAndChildSet(setDetails) {
    const clean = String(setDetails || "").trim();
    if (!clean) return { setName: "Unknown", childSet: "" };
    const setParts = clean.split(" - ");
    const setName = setParts[0].trim();
    const childSet = setParts.length > 1 ? setParts.slice(1).join(" - ").trim() : "";
    return { setName, childSet };
  }
  function parseQuantity(cell) {
    if (!cell) return "1";
    const badge = cell.querySelector(".badge, span.badge");
    if (badge && badge.textContent.trim()) {
      const bMatch = badge.textContent.trim().match(/^(\d+)/);
      if (bMatch) return bMatch[1];
    }
    const raw = (cell.innerText || cell.textContent || "").replace(/(\r\n|\n|\r|,|\[|\])/gm, " ").trim();
    const match = raw.match(/^(\d+)/);
    return match ? match[1] : raw || "1";
  }
  function detectPageSport(root) {
    const text = root.body ? root.body.textContent || "" : root.textContent || "";
    if (text.includes("Baseball")) return "Baseball";
    if (text.includes("Basketball")) return "Basketball";
    if (text.includes("Football")) return "Football";
    if (text.includes("Hockey")) return "Hockey";
    return "Unknown";
  }
  function normalizeListType(root = document) {
    let rawText = "";
    const filterSelect = root.querySelector ? root.querySelector('select[name="Filter"]') : null;
    if (filterSelect && filterSelect.options && filterSelect.options.length > 0) {
      const selected = filterSelect.options[filterSelect.selectedIndex];
      if (selected) {
        rawText = (selected.text || selected.value || "").trim();
      }
    }
    let href = "";
    if (root.defaultView && root.defaultView.location) {
      href = root.defaultView.location.href || "";
    } else if (typeof window !== "undefined" && window.location) {
      href = window.location.href || "";
    }
    if (root.childNodes) {
      Array.from(root.childNodes).forEach((node) => {
        if (node.nodeType === 8) {
          href += ` ${node.nodeValue || ""}`;
        }
      });
    }
    const strongHeaders = Array.from(root.querySelectorAll ? root.querySelectorAll("td strong, h3, h4") : []);
    const headerTexts = strongHeaders.map((el3) => el3.textContent.trim()).join(" ");
    const scriptsText = Array.from(root.querySelectorAll ? root.querySelectorAll("script") : []).map((s) => s.textContent).join(" ");
    const combined = `${rawText} ${href} ${headerTexts} ${scriptsText}`.toLowerCase();
    if (combined.includes("/col/wantlist") || combined.includes("wantlist6") || combined.includes("status=w") || combined.includes("wantlist") || combined.includes("wants") || combined.includes("filter=w")) {
      return "Wantlist";
    }
    if (combined.includes("/col/forsale") || combined.includes("forsale-trade") || combined.includes("status=s") || combined.includes("status=f") || combined.includes("forsale") || combined.includes("for sale") || combined.includes("trade") || combined.includes("filter=fs") || combined.includes("filter=s") || combined.includes("filter=f") || combined.includes("filter=t")) {
      return "ForSale";
    }
    return "Collection";
  }
  function parseCollectionBrowseSet(root) {
    let year = "Unknown";
    let sport = "Unknown";
    let setName = "Unknown";
    let childSet = "";
    const listType = normalizeListType(root);
    const docTitle = root.title || "";
    try {
      const titleData = docTitle.split("|")[0].trim();
      const prefixMatch = titleData.match(/^Collection\s+-\s+.*?\s+-\s+(\d{4}.*)$/);
      if (prefixMatch) {
        let details = prefixMatch[1];
        const sportMatch = details.match(/(.*)\s+([a-zA-Z-]+)$/);
        if (sportMatch) {
          sport = sportMatch[2];
          details = sportMatch[1];
        }
        const yearMatch = details.match(/^(\d{4}(?:-\d{2})?)\s+(.*)$/);
        if (yearMatch) {
          year = yearMatch[1];
          details = yearMatch[2];
        }
        const setInfo = parseSetAndChildSet(details);
        setName = setInfo.setName;
        childSet = setInfo.childSet;
      }
    } catch (e) {
      Log(`Title parsing failed for CollectionBrowse: ${e.message}`, "error");
    }
    Log(
      `[CLIENT] Parsed CollectionBrowse set context: Sport='${sport}', Year='${year}', SetName='${setName}', ChildSet='${childSet}', ListType='${listType}'`,
      "debug",
      "client"
    );
    const rowEls = Array.from(
      root.querySelectorAll('tr.collection_row, tr[class*="collection_row"], tr.collection.row')
    );
    const dataRows = [];
    rowEls.forEach((tr) => {
      const cells = Array.from(tr.querySelectorAll("td"));
      if (cells.length >= 5) {
        const qty = parseQuantity(cells[0]);
        const cardNo = (cells[2] ? cells[2].innerText || cells[2].textContent : "").replace(/(\r\n|\n|\r|,)/gm, " ").trim();
        const rawPlayerText = (cells[4] ? cells[4].innerText || cells[4].textContent : "").replace(/(\r\n|\n|\r|,)/gm, " ").trim();
        const { subject: playerName, tags, printRun } = parseSubjectCell(rawPlayerText);
        dataRows.push([sport, year, setName, childSet, cardNo, playerName, tags, printRun, qty]);
      }
    });
    const listSuffix = listType === "Collection" ? "" : `_${listType}`;
    const filename = `${compactSegment(sport)}_${compactSegment(year)}${compactSegment(setName)}${compactSegment(childSet)}${listSuffix}.csv`;
    Log(`[CLIENT] Extracted ${dataRows.length} data rows for CollectionBrowse set export: ${filename}`, "debug", "client");
    return {
      type: "set",
      sport,
      year,
      setName,
      childSet,
      listType,
      rows: dataRows,
      filename
    };
  }
  function parseCollectionBrowsePlayer(root) {
    let globalPlayer = "Unknown";
    const globalSport = detectPageSport(root);
    const listType = normalizeListType(root);
    const docTitle = root.title || "";
    try {
      const titleData = docTitle.split("|")[0].replace("Trading Card Database", "").trim();
      const titleMatch = titleData.match(/^Collection\s+-\s+.*?\s+-\s+(.*)$/);
      if (titleMatch) {
        globalPlayer = titleMatch[1].trim();
      }
    } catch (e) {
      Log(`Title parsing failed for CollectionBrowseP: ${e.message}`, "error");
    }
    Log(
      `[CLIENT] Parsed CollectionBrowseP player context: Player='${globalPlayer}', Sport='${globalSport}', ListType='${listType}'`,
      "debug",
      "client"
    );
    const rowEls = Array.from(
      root.querySelectorAll('tr.collection.row, tr[class*="collection row"], tr.collection_row')
    );
    const dataRows = [];
    rowEls.forEach((tr) => {
      const cells = Array.from(tr.querySelectorAll("td"));
      if (cells.length >= 2) {
        const qtyRaw = (cells[0] ? cells[0].innerText || cells[0].textContent : "").replace(/(\r\n|\n|\r|,|\[|\])/gm, " ").trim();
        const qtyMatch = qtyRaw.match(/^(\d+)/);
        if (!qtyMatch) return;
        const qty = qtyMatch[1];
        const cardCell = cells[1] && (cells[1].innerText || cells[1].textContent || "").includes("#") ? cells[1] : cells[2] || cells[1];
        if (!cardCell) return;
        const cardText = (cardCell.innerText || cardCell.textContent || "").replace(/(\r\n|\n|\r|,)/gm, " ").trim();
        const cardMatch = cardText.match(/^(\d{4}(?:-\d{2})?)\s+(.*?)\s+#([^\s]+)\s+(.*)$/);
        let year = "Unknown";
        let setName = "Unknown";
        let childSet = "";
        let cardNo = "Unknown";
        let playerName = globalPlayer;
        let tags = "";
        let printRun = "";
        if (cardMatch) {
          year = cardMatch[1];
          const setDetails = cardMatch[2];
          cardNo = cardMatch[3];
          const setInfo = parseSetAndChildSet(setDetails);
          setName = setInfo.setName;
          childSet = setInfo.childSet;
          const parsedSubject = parseSubjectCell(cardMatch[4].trim());
          playerName = parsedSubject.subject || globalPlayer;
          tags = parsedSubject.tags;
          printRun = parsedSubject.printRun;
        } else {
          setName = cardText;
          const parsedSubject = parseSubjectCell(globalPlayer);
          playerName = parsedSubject.subject || globalPlayer;
          tags = parsedSubject.tags;
          printRun = parsedSubject.printRun;
        }
        dataRows.push([globalSport, year, setName, childSet, cardNo, playerName, tags, printRun, qty]);
      }
    });
    const filename = `${compactSegment(globalPlayer)}_${compactSegment(listType)}.csv`;
    Log(`[CLIENT] Extracted ${dataRows.length} data rows for CollectionBrowseP player export: ${filename}`, "debug", "client");
    return {
      type: "player",
      globalPlayer,
      globalSport,
      listType,
      rows: dataRows,
      filename
    };
  }
  function parseCollectionBrowseTeam(root) {
    let globalTeam = "Unknown";
    const globalSport = detectPageSport(root);
    const listType = normalizeListType(root);
    const docTitle = root.title || "";
    try {
      const titleData = docTitle.split("|")[0].replace("Trading Card Database", "").trim();
      const titleMatch = titleData.match(/^Collection\s+-\s+.*?\s+-\s+(.*)$/);
      if (titleMatch) {
        globalTeam = titleMatch[1].trim();
      }
    } catch (e) {
      Log(`Title parsing failed for CollectionBrowseT: ${e.message}`, "error");
    }
    Log(
      `[CLIENT] Parsed CollectionBrowseT team context: Team='${globalTeam}', Sport='${globalSport}', ListType='${listType}'`,
      "debug",
      "client"
    );
    const playerResult = parseCollectionBrowsePlayer(root);
    const filename = `${compactSegment(globalTeam)}_${compactSegment(listType)}.csv`;
    Log(`[CLIENT] Extracted ${playerResult.rows.length} data rows for CollectionBrowseT team export: ${filename}`, "debug", "client");
    return {
      type: "team",
      globalTeam,
      globalSport,
      listType,
      rows: playerResult.rows,
      filename
    };
  }
  function parseCollectionBrowseDocument(root = document) {
    let isTeamBrowse = false;
    let isPlayerBrowse = false;
    let href = "";
    if (root.defaultView && root.defaultView.location) {
      href = root.defaultView.location.href || "";
    } else if (typeof window !== "undefined" && window.location) {
      href = window.location.href || "";
    }
    if (root.childNodes) {
      Array.from(root.childNodes).forEach((node) => {
        if (node.nodeType === 8) {
          href += ` ${node.nodeValue || ""}`;
        }
      });
    }
    const hrefLower = href.toLowerCase();
    if (hrefLower.includes("collectionbrowset.cfm")) {
      isTeamBrowse = true;
    } else if (hrefLower.includes("collectionbrowsep.cfm")) {
      isPlayerBrowse = true;
    } else {
      const docTitle = root.title || "";
      const titleData = docTitle.split("|")[0].trim();
      if (/^Collection\s+-\s+.*?\s+-\s+[^\d]/i.test(titleData)) {
        isPlayerBrowse = true;
      }
    }
    const result = isTeamBrowse ? parseCollectionBrowseTeam(root) : isPlayerBrowse ? parseCollectionBrowsePlayer(root) : parseCollectionBrowseSet(root);
    return {
      header: COLLECTION_BROWSE_HEADER,
      rows: [COLLECTION_BROWSE_HEADER, ...result.rows],
      filename: result.filename,
      type: result.type,
      meta: result
    };
  }

  // src/data/printCollectionParser.js
  var PRINT_COLLECTION_HEADER = [
    "Sport",
    "Year",
    "Set Name",
    "Child Set",
    "Card No",
    "Player Name",
    "Tags",
    "Print Run",
    "Qty"
  ];
  function checkIncludePrice(doc = document) {
    let search = "";
    if (doc.defaultView && doc.defaultView.location) {
      search = doc.defaultView.location.search || "";
    } else if (typeof window !== "undefined" && window.location) {
      search = window.location.search || "";
    }
    const partLink = doc.querySelector?.('a[href*="PrintYourCollectionPDF"], a[href*="PrintCenter.cfm"], a[href*="prices="]');
    if (partLink && partLink.href) {
      search += (search ? "&" : "?") + (partLink.href.split("?")[1] || "");
    }
    const params = new URLSearchParams(search);
    return params.get("prices") === "Y" || params.get("prices") === "y";
  }
  function getSportFromDoc(doc = document) {
    let search = "";
    if (doc.defaultView && doc.defaultView.location) {
      search = doc.defaultView.location.search || "";
    } else if (typeof window !== "undefined" && window.location) {
      search = window.location.search || "";
    }
    const partLink = doc.querySelector?.('a[href*="PrintYourCollectionPDF"], a[href*="PrintCenter.cfm"], a[href*="Type="]');
    if (partLink && partLink.href) {
      search += (search ? "&" : "?") + (partLink.href.split("?")[1] || "");
    }
    const params = new URLSearchParams(search);
    const type = params.get("Type");
    if (type) return type;
    const headerTitle = doc.querySelector?.(".yourcol-title h4");
    if (headerTitle) {
      const text = headerTitle.textContent.trim();
      const parts = text.split("-");
      if (parts.length > 1) {
        return parts[parts.length - 1].trim();
      }
    }
    return "Unknown";
  }
  function buildPrintCollectionUrlFromDoc(doc = document, part = 1) {
    const currentUrl = typeof window !== "undefined" && window.location ? window.location.href : "";
    const searchParams = new URLSearchParams(typeof window !== "undefined" && window.location ? window.location.search : "");
    const existingLink = doc.querySelector?.('a[href*="PrintYourCollectionPDF"], a[href*="PrintCenter.cfm"], a[href*="Part="]');
    let linkParams = new URLSearchParams();
    if (existingLink && existingLink.href) {
      try {
        const q = existingLink.href.split("?")[1];
        if (q) linkParams = new URLSearchParams(q);
      } catch {
      }
    }
    const memberMatch = currentUrl.match(/\/member\/([^/?]+)/i);
    const member = memberMatch ? memberMatch[1] : linkParams.get("Member") || searchParams.get("Member") || "";
    const collectionMatch = currentUrl.match(/\/collection\/(\d+)/i);
    const collectionId = collectionMatch ? collectionMatch[1] : linkParams.get("CollectionID") || searchParams.get("CollectionID") || "";
    let sport = searchParams.get("Type") || linkParams.get("Type") || "";
    if (!sport && doc.querySelector) {
      const strongEl = doc.querySelector("#content div.col-md-8 p strong, .block1 p strong, p strong");
      if (strongEl) {
        sport = strongEl.textContent.trim();
      }
    }
    if (!sport) sport = "Baseball";
    let filter = searchParams.get("Filter") || linkParams.get("Filter") || "";
    if (!filter && doc.querySelector) {
      const h3El = doc.querySelector("#content div.col-md-8 h3, .block1 h3, h3");
      const h3Text = h3El ? h3El.textContent.trim().toLowerCase() : "";
      if (h3Text.includes("wantlist")) {
        filter = "W";
      } else if (h3Text.includes("for sale") || h3Text.includes("trade")) {
        filter = "FS";
      } else {
        filter = "S";
      }
    }
    if (!filter) filter = "S";
    const prices = searchParams.get("prices") === "Y" || linkParams.get("prices") === "Y" ? "Y" : "N";
    return `PrintYourCollectionPDF.cfm?Type=${encodeURIComponent(sport)}&CollectionID=${encodeURIComponent(collectionId)}&Part=${part}&columns=2&fontsize=1&prices=${prices}&SetID=&Member=${encodeURIComponent(member)}&Filter=${encodeURIComponent(filter)}&sTeamID=`;
  }
  function parsePrintItem(item, options = {}) {
    const sport = options.sport || "Unknown";
    const includePrice = !!options.includePrice;
    const textSpan = item.querySelector(".yourcol-text");
    if (!textSpan) return null;
    let qty = 1;
    const qtySpan = item.querySelector(".yourcol-qty");
    if (qtySpan) {
      const qtyMatch = qtySpan.textContent.match(/\d+/);
      if (qtyMatch) {
        qty = parseInt(qtyMatch[0], 10);
      }
    }
    let entry = textSpan.textContent.replace(/\s+/g, " ").trim();
    let price = "";
    if (includePrice) {
      const dollarParts = entry.split("$");
      if (dollarParts.length > 1) {
        let lastPart = dollarParts.pop().trim();
        lastPart = lastPart.replace(/\$/g, "").trim();
        if (lastPart.length > 0) {
          const num = parseFloat(lastPart.replace(/,/g, ""));
          if (!isNaN(num)) {
            price = num.toFixed(2);
          } else {
            price = lastPart;
          }
        }
        entry = dollarParts.join("$").trim();
      }
    }
    entry = entry.replace(/(?:\s*\$)+$/, "").trim();
    if (!entry) return null;
    let year = "";
    const yearMatch = entry.match(/^(\d{4})\s+/);
    if (yearMatch) {
      year = yearMatch[1];
      entry = entry.substring(yearMatch[0].length).trim();
    }
    const childSet = "";
    const tokens = entry.split(" ");
    let cardIdx = -1;
    for (let i = tokens.length - 2; i >= 0; i--) {
      const part = tokens[i];
      if (/\d/.test(part) || /^[A-Z0-9-]+$/.test(part) && (part.length >= 3 || /-/.test(part))) {
        cardIdx = i;
        break;
      }
    }
    let setName = "";
    let cardNo = "";
    let remainingSubject = "";
    if (cardIdx !== -1) {
      setName = tokens.slice(0, cardIdx).join(" ");
      cardNo = tokens[cardIdx];
      remainingSubject = tokens.slice(cardIdx + 1).join(" ");
    } else {
      setName = entry;
    }
    const subTokens = remainingSubject.split(" ");
    const playerParts = [];
    const tagParts = [];
    let printRun = "";
    let foundNonTag = false;
    for (let i = subTokens.length - 1; i >= 0; i--) {
      const token = subTokens[i].trim();
      if (!token) continue;
      const cleanToken = token.replace(/,/g, "").trim();
      if (!foundNonTag && PRINT_RUN.test(cleanToken)) {
        printRun = cleanToken.replace(/^SN/i, "");
      } else if (!foundNonTag && NAME_SUFFIX.test(cleanToken)) {
        foundNonTag = true;
        playerParts.unshift(token);
      } else if (!foundNonTag && isTagToken(cleanToken)) {
        tagParts.unshift(cleanToken);
      } else {
        foundNonTag = true;
        playerParts.unshift(token);
      }
    }
    const playerName = playerParts.join(" ").replace(/,\s*$/, "").trim();
    const tags = tagParts.join(", ");
    const row = [
      sport,
      year,
      setName,
      childSet,
      cardNo,
      playerName,
      tags,
      printRun,
      qty
    ];
    if (includePrice) {
      row.push(price);
    }
    return { row, qty };
  }
  function parsePrintCollectionDocument(doc = document, options = {}) {
    const includePrice = options.includePrice !== void 0 ? options.includePrice : checkIncludePrice(doc);
    const sport = options.sport || getSportFromDoc(doc);
    const items = Array.from(doc.querySelectorAll(".yourcol-item"));
    const header = [...PRINT_COLLECTION_HEADER];
    if (includePrice) {
      header.push("Price");
    }
    const rows = options.includeHeader !== false ? [header] : [];
    let count = 0;
    let quantity = 0;
    let skipped = 0;
    items.forEach((item) => {
      try {
        const parsed = parsePrintItem(item, { sport, includePrice });
        if (parsed) {
          rows.push(parsed.row);
          count++;
          quantity += parsed.qty;
        } else {
          skipped++;
        }
      } catch {
        skipped++;
      }
    });
    return { rows, count, quantity, skipped, header };
  }

  // src/net/printCollectionExport.js
  var assessmentCache = null;
  var CurrentPrintRun = {
    /** @type {AbortController|null} */
    controller: null
  };
  async function assessPrintCollectionPageCount(doc = document, callbacks = {}, signal = null) {
    const remainingMin = cooldownRemainingMinutes();
    if (remainingMin > 0) {
      setStatus("Export Blocked (Cooldown)");
      showToast({
        message: `Assessment paused — an anti-scraping block was detected recently. Try again in ~${remainingMin} min.`,
        variant: "error"
      });
      return null;
    }
    const includePrice = checkIncludePrice(doc);
    const sport = getSportFromDoc(doc);
    const initialUrlStr = buildPrintCollectionUrlFromDoc(doc, 1);
    const baseUrl = new URL(initialUrlStr, typeof window !== "undefined" && window.location ? window.location.href : "https://www.tcdb.com");
    let part = 1;
    let hasData = true;
    const maxParts = EXPORT_CONFIG.maxPages || 20;
    const aggregatedRows = [];
    let totalCards = 0;
    let totalQuantity = 0;
    setStatus("Calculating Page Count...");
    Log("[CLIENT] Starting Print Collection page count assessment...", "info", "client");
    while (hasData) {
      if (part > maxParts) {
        Log(`[CLIENT] Assessment safeguard: hit max limit of ${maxParts} parts.`, "warn", "client");
        break;
      }
      if (signal?.aborted) throw new AbortedError("Export cancelled.", true);
      if (part > 1) {
        callbacks.onProgress?.(`Waiting anti-scraping delay...`);
        await jitteredDelay();
      }
      baseUrl.searchParams.set("Part", part);
      const fetchUrl = baseUrl.pathname + baseUrl.search;
      const fullFetchUrl = Utils.toFullUrl(fetchUrl);
      callbacks.onProgress?.(`Probing Part ${part}...`);
      setStatus(`Assessing Part ${part}...`);
      Log(`Assessment fetching Part ${part}: ${Utils.formatLogUrl(fullFetchUrl)}`, "info", "server");
      try {
        let pageDoc = doc;
        if (part > 1 || !doc.querySelector(".yourcol-item")) {
          const response = await fetchPageWithRetry(fetchUrl, part, { onStatus: setStatus, signal });
          const html = await response.text();
          const blockMarker = detectBlock(html);
          if (blockMarker) {
            throw new BlockedError(`Challenge page received instead of content (matched '${blockMarker}').`);
          }
          pageDoc = new DOMParser().parseFromString(html, "text/html");
        }
        const parsed = parsePrintCollectionDocument(pageDoc, {
          includeHeader: part === 1,
          includePrice,
          sport
        });
        if (parsed.count === 0) {
          Log(`[CLIENT] Page Part ${part} contains 0 items. Stopping assessment.`, "info", "client");
          hasData = false;
        } else {
          const dataRows = part === 1 ? parsed.rows : parsed.rows;
          aggregatedRows.push(...dataRows);
          totalCards += parsed.count;
          totalQuantity += parsed.quantity;
          part++;
        }
      } catch (err) {
        if (err instanceof AbortedError && aggregatedRows.length > 0) {
          assessmentCache = {
            totalPages: part - 1,
            totalCards,
            totalQuantity,
            rows: aggregatedRows,
            includePrice,
            sport,
            isPartial: true
          };
          return assessmentCache;
        }
        Log(`[CLIENT] Assessment halted at Part ${part}: ${err.message}`, "error", "client");
        if (part === 1) throw err;
        break;
      }
    }
    const totalPages = part - 1;
    assessmentCache = {
      totalPages,
      totalCards,
      totalQuantity,
      rows: aggregatedRows,
      includePrice,
      sport
    };
    Log(
      `[CLIENT] Page count assessment complete: ${totalPages} page(s), ${totalCards.toLocaleString()} card(s), ${totalQuantity.toLocaleString()} total qty.`,
      "info",
      "client"
    );
    setStatus(`Calculated ${totalPages} Page(s) (${totalCards.toLocaleString()} Cards)`);
    return assessmentCache;
  }
  function exportPrintCollectionCSV(doc = document) {
    const sport = getSportFromDoc(doc);
    const label = `Print Collection (${sport})`;
    Log(`[CLIENT] Enqueuing Print Collection CSV Export for ${label}`, "info", "client");
    ExportQueue.enqueue(label, () => runExportPrintCollectionCSV(doc));
  }
  async function runExportPrintCollectionCSV(doc = document) {
    const remainingMin = cooldownRemainingMinutes();
    if (remainingMin > 0) {
      setStatus("Export Blocked (Cooldown)");
      showToast({
        message: `Export paused — anti-scraping cooldown active (~${remainingMin} min left).`,
        variant: "error"
      });
      return;
    }
    const controller = new AbortController();
    CurrentPrintRun.controller = controller;
    const progress = showProgressToast({
      title: "Exporting Print Collection",
      onCancel: () => {
        controller.abort();
        Log("[CLIENT] Print Collection Export cancelled by user.", "info", "client");
      }
    });
    try {
      let data = assessmentCache;
      if (!data || !data.rows || data.rows.length === 0) {
        progress.update("Calculating page count...");
        data = await assessPrintCollectionPageCount(doc, {
          onProgress: (msg) => progress.update(msg)
        }, controller.signal);
      }
      if (!data || !data.rows || data.rows.length === 0) {
        throw new Error("No printable card data found across pages.");
      }
      if (data.isPartial || controller.signal.aborted) {
        const filename2 = buildPrintCollectionFilename({
          includePrice: data.includePrice
        });
        const csvContent2 = CSV.toCSV(data.rows);
        CSV.download(csvContent2, filename2);
        setStatus("Export Cancelled (Partial Delivered)");
        progress.finish(`Cancelled — ${data.totalCards.toLocaleString()} cards downloaded.`, "warning");
        return;
      }
      progress.update(`Compiling ${data.totalCards.toLocaleString()} cards...`);
      const filename = buildPrintCollectionFilename({
        includePrice: data.includePrice
      });
      const csvContent = CSV.toCSV(data.rows);
      CSV.download(csvContent, filename);
      setStatus("Export Complete");
      progress.finish(`Exported ${data.totalCards.toLocaleString()} cards (${data.totalQuantity.toLocaleString()} total qty) to ${filename}`, "success");
      Log(`[CLIENT] Exported Print Collection CSV successfully: ${filename}`, "info", "client");
    } catch (error) {
      if (error instanceof BlockedError) {
        progress.finish("Stopped — anti-scraping challenge page received.", "error");
        setStatus("Export Blocked");
      } else if (error instanceof AbortedError || controller.signal.aborted) {
        progress.finish("Cancelled.", "muted");
        setStatus("Export Cancelled");
      } else {
        progress.finish(`Export failed: ${error.message}`, "error");
        setStatus("Export Failed");
        Log(`[CLIENT] Print Collection CSV Export failed: ${error.message}`, "error", "client");
      }
    } finally {
      CurrentPrintRun.controller = null;
    }
  }

  // src/modules/csvExportEngine.js
  var PRINT_ITEM_SELECTOR = ".yourcol-item";
  function collectRows(root = document) {
    let href = "";
    if (root.defaultView && root.defaultView.location) {
      href = root.defaultView.location.href || "";
    } else if (typeof window !== "undefined" && window.location) {
      href = window.location.href || "";
    }
    const docTitle = root.title || "";
    const titleData = docTitle.split("|")[0].trim();
    const isCollBrowse = href.toLowerCase().includes("collectionbrowse.cfm") || href.toLowerCase().includes("collectionbrowsep.cfm") || /^Collection\s+-\s+/i.test(titleData);
    if (isCollBrowse) {
      const parsed = parseCollectionBrowseDocument(root);
      return parsed.rows;
    }
    const collectionRows = Array.from(root.querySelectorAll("tr.collection_row"));
    if (collectionRows.length > 0) {
      const rows = [["Qty", "Status", "Card Description", "Notes"]];
      collectionRows.forEach((tr) => {
        let qty = "1";
        const badge = tr.querySelector(".badge, span.badge");
        if (badge) {
          const text = badge.textContent.trim();
          if (text) qty = text;
        }
        let status = "";
        const statusIcon = tr.querySelector("i[title], img[title]");
        if (statusIcon) {
          status = statusIcon.getAttribute("title") || "";
        }
        let cardText = "";
        const cardLink = tr.querySelector('a[href*="ViewCard.cfm"], a[href*="CollectionEdit.cfm"]');
        if (cardLink) {
          cardText = cardLink.textContent.trim();
        }
        const cells = Array.from(tr.children);
        const notes = [];
        cells.forEach((td, idx) => {
          if (td.querySelector(".dropdown-menu, .btn-group, button")) return;
          if (idx === 0) return;
          const text = td.textContent.replace(/\s+/g, " ").trim();
          if (text && text !== cardText && !text.includes(cardText)) {
            notes.push(text);
          }
        });
        rows.push([qty, status, cardText, notes.join(" ")]);
      });
      return rows;
    }
    const rawTables = Array.from(
      root.querySelectorAll("#main-content-area table tr, #content table tr, table tr")
    ).filter((tr) => {
      if (tr.closest("#sctk-toolbar") || tr.closest("#topnav") || tr.closest("#cse-search-box") || tr.closest(".col-md-3") || tr.closest(".col-md-4") || tr.closest("#offcanvas") || tr.closest(".sidebar") || tr.closest(".dropdown-menu")) {
        return false;
      }
      return tr.querySelector('a[href*="ViewCard.cfm"], a[href*="CollectionEdit.cfm"], a[href*="Checklist.cfm"]') !== null;
    });
    if (rawTables.length > 0) {
      const tableRows = rawTables.map((tr) => {
        const cloned = tr.cloneNode(true);
        cloned.querySelectorAll(".dropdown-menu, .btn-group, button, select, form, script, style").forEach((el3) => el3.remove());
        const cells = Array.from(cloned.querySelectorAll("td, th")).map((c) => c.textContent.replace(/\s+/g, " ").trim()).filter((text) => text.length > 0);
        return cells;
      }).filter((cells) => cells.length > 0);
      if (tableRows.length > 0) return tableRows;
    }
    if (root.querySelector(PRINT_ITEM_SELECTOR)) {
      const parsed = parsePrintCollectionDocument(root);
      return parsed.rows;
    }
    return [];
  }
  function generateCSV(type) {
    setStatus(`Exporting ${type}...`);
    Log(`[CLIENT] Exporting ${type} CSV...`, "info", "client");
    if (Routes.isCollectionBrowse() || Routes.isCollectionBrowseP() || Routes.isCollectionBrowseT()) {
      const parsed = parseCollectionBrowseDocument();
      if (parsed.rows.length <= 1) {
        setStatus("Nothing to Export");
        showToast({ message: "Nothing to export — no rows found on this page.", variant: "error" });
        Log(`[CLIENT] Export aborted: no rows found for ${type}.`, "warn", "client");
        return;
      }
      CSV.download(CSV.toCSV(parsed.rows), parsed.filename);
      setStatus("Export Complete");
      showToast({ message: `Exported ${type} CSV successfully.` });
      Log(`[CLIENT] Exported ${type} CSV successfully: ${parsed.filename} (${parsed.rows.length - 1} data rows).`, "info", "client");
      return;
    }
    const csvRows = collectRows();
    if (csvRows.length === 0) {
      setStatus("Nothing to Export");
      showToast({ message: "Nothing to export — no rows found on this page.", variant: "error" });
      Log(`[CLIENT] Export aborted: no rows found for ${type}.`, "warn", "client");
      return;
    }
    let filename = `SCToolkit_${type}_Export_${(/* @__PURE__ */ new Date()).toISOString().slice(0, 10)}.csv`;
    if (Routes.isPlayerCollection()) {
      const playerHeader = document.querySelector("#main-content-area h1") || document.querySelector("h1");
      const rawPlayerName = (playerHeader ? playerHeader.innerText.trim() : "Player").replace(/\s*Collection$/i, "").trim();
      const href = window.location.href.toLowerCase();
      let subType = "Collection";
      if (href.includes("wantlist")) subType = "Wantlist";
      else if (href.includes("forsale")) subType = "ForSale";
      filename = `${underscoreSegment(rawPlayerName)}_${subType}.csv`;
    }
    CSV.download(CSV.toCSV(csvRows), filename);
    setStatus("Export Complete");
    showToast({ message: `Exported ${type} CSV successfully.` });
    Log(`[CLIENT] Exported ${type} CSV successfully: ${filename} (${csvRows.length - 1} data rows).`, "info", "client");
  }
  function initCsvExportEngine() {
    onIdle(() => {
      const count = collectRows().length;
      recordContract("csvExportEngine", `${count} exportable row(s)`, count > 0);
    });
    if (Routes.isPrintPDF()) {
      Toolbar.addAction("btn-calc-pages", "Calculate Page Count", async () => {
        const btnCalc2 = document.querySelector("#btn-calc-pages");
        if (btnCalc2) {
          btnCalc2.disabled = true;
          btnCalc2.textContent = "Calculating...";
        }
        const assessment = await assessPrintCollectionPageCount(document);
        if (assessment && assessment.totalPages > 0) {
          if (btnCalc2) btnCalc2.remove();
          Toolbar.addAction("btn-csv-pdf-all", `Export All Parts (1 - ${assessment.totalPages})`, () => {
            exportPrintCollectionCSV(document);
          }, false);
        } else if (btnCalc2) {
          btnCalc2.disabled = false;
          btnCalc2.textContent = "Calculate Page Count";
        }
      }, false);
      const btnCalc = document.querySelector("#btn-calc-pages");
      if (btnCalc) {
        btnCalc.title = "Calculate total pages prior to exporting";
      }
    } else if (Routes.isCollection()) {
      Toolbar.addAction("btn-csv-coll", "Export Collection", () => generateCSV("Collection"), true);
    } else if (Routes.isPlayerCollection()) {
      Toolbar.addAction("btn-csv-player", "Export Player Collection", () => generateCSV("Player_Collection"), true);
    }
  }
  var EXPORT_BUTTON_IDS = ["btn-csv-coll", "btn-csv-player", "btn-calc-pages", "btn-csv-pdf-all", "btn-export-hierarchy"];

  // src/modules/paginationLoader.js
  function normalizePaginationForms(root = document) {
    if (typeof root.querySelectorAll !== "function") return;
    const forms = root.querySelectorAll("form");
    forms.forEach((form) => {
      const hasPaginationInput = form.querySelector(
        'input[name*="PageIndex" i], select[name*="Filter" i], input[name="Submit"][validate="submitonce" i]'
      );
      if (!hasPaginationInput) return;
      form.removeAttribute("onsubmit");
      form.onsubmit = null;
      const rawAction = form.getAttribute("action") || "";
      if (rawAction) {
        try {
          const baseOrigin = typeof window !== "undefined" ? window.location.href : "http://localhost";
          const actionUrl = new URL(rawAction, baseOrigin);
          actionUrl.searchParams.forEach((val, key) => {
            const existing = form.querySelector(`[name="${key}"]`);
            if (!existing && form.ownerDocument) {
              const hidden = form.ownerDocument.createElement("input");
              hidden.type = "hidden";
              hidden.name = key;
              hidden.value = val;
              form.appendChild(hidden);
            }
          });
          actionUrl.search = "";
          form.setAttribute("action", actionUrl.toString());
        } catch {
        }
      }
      form.setAttribute("method", "get");
      if (form.dataset?.sctkNormalized) return;
      if (form.dataset) form.dataset.sctkNormalized = "true";
      form.addEventListener("submit", (e) => {
        try {
          const actionAttr = form.getAttribute("action") || (typeof window !== "undefined" ? window.location.href : "");
          if (!actionAttr) return;
          const baseOrigin = typeof window !== "undefined" ? window.location.href : "http://localhost";
          const targetUrl = new URL(actionAttr, baseOrigin);
          const inputs = form.querySelectorAll("input[name], select[name], textarea[name]");
          inputs.forEach((el3) => {
            if (el3.disabled) return;
            if ((el3.type === "checkbox" || el3.type === "radio") && !el3.checked) return;
            if (el3.type === "submit" || el3.type === "button") return;
            const val = el3.value;
            if (val !== void 0 && val !== null) {
              targetUrl.searchParams.set(el3.name, String(val).trim());
            }
          });
          e.preventDefault();
          if (typeof window !== "undefined") {
            window.location.href = targetUrl.toString();
          }
        } catch {
        }
      });
    });
  }
  function initPaginationLoader(root = document) {
    if (!Routes.hasPagination(root)) return Promise.resolve();
    setStatus("Loading Pagination...");
    normalizePaginationForms(root);
    const delayMs = Config.global.paginationLoaderDelayMs || 1e3;
    const pollIntervalMs = 50;
    return new Promise((resolve) => {
      const startTime = Date.now();
      const timer = setInterval(() => {
        const elapsed = Date.now() - startTime;
        if (root.querySelector(".pagination") || elapsed >= delayMs) {
          clearInterval(timer);
          const getMainTable = (context) => {
            const tables = Array.from(context.querySelectorAll("table"));
            if (!tables.length) return null;
            return tables.reduce((largest, current2) => current2.rows.length > largest.rows.length ? current2 : largest);
          };
          const targetTable = getMainTable(root);
          if (!targetTable) {
            Log("[PaginationLoader] No target table found. Resolving immediately.", "debug", "client");
            return resolve();
          }
          const targetBody = targetTable.querySelector("tbody") || targetTable;
          let maxPage = 1;
          const currentUrl = new URL(window.location.href);
          const currentPageIndex = parseInt(currentUrl.searchParams.get("PageIndex") || currentUrl.searchParams.get("page")) || 1;
          root.querySelectorAll('a[href*="PageIndex=" i], a[href*="page=" i]').forEach((link) => {
            try {
              const url = new URL(link.getAttribute("href"), window.location.href);
              const page = parseInt(url.searchParams.get("PageIndex") || url.searchParams.get("page"));
              if (page && page > maxPage) maxPage = page;
            } catch {
            }
          });
          Log(`[PaginationLoader] Detected currentPage: ${currentPageIndex}, maxPage: ${maxPage}`, "info", "client");
          if (maxPage <= currentPageIndex) {
            Log("[PaginationLoader] No subsequent pages to load.", "info", "client");
            return resolve();
          }
          const targetMaxPage = Math.min(maxPage, EXPORT_CONFIG.maxPages || 200);
          if (targetMaxPage < maxPage) {
            Log(
              `[PaginationLoader] Discovered maxPage (${maxPage}) exceeds safety ceiling (${targetMaxPage}). Capping auto-fetch to ${targetMaxPage}.`,
              "warn",
              "client"
            );
          }
          const urlsToFetch = [];
          for (let i = currentPageIndex + 1; i <= targetMaxPage; i++) {
            const nextUrl = new URL(window.location.href);
            nextUrl.searchParams.set("PageIndex", i);
            urlsToFetch.push({ pageIndex: i, href: nextUrl.href });
          }
          root.querySelectorAll('ul.pagination, .pagination, [class*="pagination"]').forEach((el3) => el3.remove());
          root.querySelectorAll("form").forEach((form) => {
            if (form.querySelector('input[name*="PageIndex" i]')) form.remove();
          });
          (async () => {
            for (let i = 0; i < urlsToFetch.length; i++) {
              const item = urlsToFetch[i];
              const pageNum = item.pageIndex;
              const nextUrl = item.href;
              const shortUrl = Utils.formatLogUrl(nextUrl);
              const throttleThreshold = Math.max(1, Config.global.paginationThrottleStartPage || 6);
              const shouldThrottle = pageNum >= throttleThreshold;
              if (shouldThrottle) {
                const pacedMs = Math.round(EXPORT_CONFIG.baseDelayMs + (Pacing.penaltyMs || 0) + Math.random() * EXPORT_CONFIG.jitterMaxMs);
                Log(`[PaginationLoader] Page ${pageNum}/${targetMaxPage} reached threshold (${throttleThreshold}+). Applying pacing delay (~${pacedMs}ms)...`, "debug", "client");
                await jitteredDelay();
              }
              Log(`HTTP GET Request -> ${shortUrl}`, "info", "server");
              setStatus(`Loading Page ${pageNum} of ${targetMaxPage}...`);
              try {
                const response = await fetchPageWithRetry(nextUrl, pageNum, { onStatus: setStatus });
                const html = await response.text();
                Log(`HTTP ${response.status} response received for ${shortUrl} (${Math.round(html.length / 1024)} KB)`, "debug", "client");
                const parser = new DOMParser();
                const doc = parser.parseFromString(html, "text/html");
                const incomingTable = getMainTable(doc);
                if (incomingTable) {
                  const incomingRows = incomingTable.querySelectorAll("tr");
                  let rowsAdded = 0;
                  incomingRows.forEach((row) => {
                    const rowText = row.textContent.trim();
                    if (!row.querySelector("th") && !row.querySelector(".pagination") && rowText.length > 0 && rowText !== "Quantity") {
                      targetBody.appendChild(row.cloneNode(true));
                      rowsAdded++;
                    }
                  });
                  Log(`[PaginationLoader] Appended ${rowsAdded} rows from page ${pageNum}/${targetMaxPage}`, "info", "client");
                } else {
                  Log(`[PaginationLoader] No main table found on page ${pageNum}/${targetMaxPage}`, "warn", "client");
                }
              } catch (err) {
                Log(`Network error fetching page ${pageNum} (${shortUrl}): ${err.message}`, "error", "server");
              }
            }
            Log("[PaginationLoader] All pages loaded successfully.", "info", "client");
            resolve();
          })();
        }
      }, pollIntervalMs);
    });
  }

  // src/modules/collectionQuantityCounter.js
  var activeObserver2 = null;
  var boundListeners = [];
  function countCollectionQuantities(root = document) {
    let distinctQtyCount = 0;
    let totalCardRows = 0;
    let totalQuantitySum = 0;
    let cardRows = Array.from(root.querySelectorAll("tr.collection_row"));
    if (cardRows.length === 0) {
      cardRows = Array.from(
        root.querySelectorAll("#main-content-area table tr, #content table tr")
      ).filter((tr) => {
        if (tr.closest("#sctk-toolbar") || tr.closest("#tk-checklist-filter-wrap") || tr.closest(".col-md-3") || tr.closest(".col-lg-3") || tr.closest("#offcanvas") || tr.closest(".sidebar")) {
          return false;
        }
        return !!tr.querySelector('a[href*="ViewCard.cfm"], a[href*="CollectionEdit.cfm"]');
      });
    }
    totalCardRows = cardRows.length;
    cardRows.forEach((row) => {
      let qty = 0;
      const badge = row.querySelector('.badge, span.badge, a[href*="CollectionEdit.cfm"] .badge');
      if (badge) {
        const parsed = parseInt(badge.textContent.trim(), 10);
        if (!isNaN(parsed)) qty = Math.max(0, parsed);
      }
      if (qty === 0) {
        const qtyInput = row.querySelector('input[name*="QTY" i], input[type="number"]:not(.tk-qty-input)');
        if (qtyInput && qtyInput.value) {
          const parsed = parseInt(qtyInput.value.trim(), 10);
          if (!isNaN(parsed)) qty = Math.max(0, parsed);
        } else {
          const checkbox = row.querySelector('input[type="checkbox"]');
          if (checkbox && checkbox.checked) {
            qty = 1;
          }
        }
      }
      if (qty >= 1) {
        distinctQtyCount++;
        totalQuantitySum += qty;
      }
    });
    return { distinctQtyCount, totalCardRows, totalQuantitySum };
  }
  function escapeHtml2(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function getCollectionCardDetails(root = document) {
    let cardRows = Array.from(root.querySelectorAll("tr.collection_row"));
    if (cardRows.length === 0) {
      cardRows = Array.from(
        root.querySelectorAll("#main-content-area table tr, #content table tr")
      ).filter((tr) => {
        if (tr.closest("#sctk-toolbar") || tr.closest("#tk-checklist-filter-wrap") || tr.closest(".col-md-3") || tr.closest(".col-lg-3") || tr.closest("#offcanvas") || tr.closest(".sidebar")) {
          return false;
        }
        return !!tr.querySelector('a[href*="ViewCard.cfm"], a[href*="CollectionEdit.cfm"]');
      });
    }
    const items = [];
    cardRows.forEach((row) => {
      let qty = 0;
      const badge = row.querySelector('.badge, span.badge, a[href*="CollectionEdit.cfm"] .badge');
      if (badge) {
        const parsed = parseInt(badge.textContent.trim(), 10);
        if (!isNaN(parsed)) qty = Math.max(0, parsed);
      }
      if (qty === 0) {
        const qtyInput = row.querySelector('input[name*="QTY" i], input[type="number"]:not(.tk-qty-input)');
        if (qtyInput && qtyInput.value) {
          const parsed = parseInt(qtyInput.value.trim(), 10);
          if (!isNaN(parsed)) qty = Math.max(0, parsed);
        } else {
          const checkbox = row.querySelector('input[type="checkbox"]');
          if (checkbox && checkbox.checked) {
            qty = 1;
          }
        }
      }
      if (qty < 1) return;
      let cardNo = "";
      let player = "";
      let tags = "";
      let team = "";
      const tds = Array.from(row.querySelectorAll("td"));
      if (tds.length >= 8) {
        const cardNoLink = tds[5].querySelector('a[href*="ViewCard.cfm"]');
        cardNo = (cardNoLink ? cardNoLink.textContent : tds[5].textContent).trim();
        const playerLink = tds[6].querySelector('a[href*="ViewCard.cfm"], a[href*="Person.cfm"]');
        player = (playerLink ? playerLink.textContent : tds[6].textContent).trim();
        const playerTdClone = tds[6].cloneNode(true);
        playerTdClone.querySelectorAll("a").forEach((a) => a.remove());
        tags = playerTdClone.textContent.trim();
        const teamLink = tds[7].querySelector('a[href*="ViewCard.cfm"], a[href*="Team.cfm"]');
        team = (teamLink ? teamLink.textContent : tds[7].textContent).trim();
      } else {
        const viewCardLinks = Array.from(row.querySelectorAll('a[href*="ViewCard.cfm"]'));
        if (viewCardLinks.length >= 2) {
          cardNo = viewCardLinks[0].textContent.trim();
          player = viewCardLinks[1].textContent.trim();
          if (viewCardLinks.length >= 3) {
            team = viewCardLinks[2].textContent.trim();
          }
          const playerTd = viewCardLinks[1].closest("td");
          if (playerTd) {
            const playerTdClone = playerTd.cloneNode(true);
            playerTdClone.querySelectorAll("a").forEach((a) => a.remove());
            tags = playerTdClone.textContent.trim();
          }
        } else if (viewCardLinks.length === 1) {
          cardNo = viewCardLinks[0].textContent.trim();
          const cardTd = viewCardLinks[0].closest("td");
          const nextTd = cardTd ? cardTd.nextElementSibling : null;
          if (nextTd) {
            const playerLink = nextTd.querySelector("a");
            player = playerLink ? playerLink.textContent.trim() : nextTd.textContent.trim();
            const playerClone = nextTd.cloneNode(true);
            playerClone.querySelectorAll("a").forEach((a) => a.remove());
            tags = playerClone.textContent.trim();
            const teamTd = nextTd.nextElementSibling;
            if (teamTd) {
              team = teamTd.textContent.trim();
            }
          }
        }
      }
      if (!team) {
        const teamLink = row.querySelector('a[href*="Team.cfm"], a[href*="ViewTeams.cfm"]');
        if (teamLink) team = teamLink.textContent.trim();
      }
      items.push({
        cardNo: cardNo || "N/A",
        player: player || "Unknown",
        tags: tags || "",
        team: team || "",
        qty
      });
    });
    return items;
  }
  function showCollectionQuantityDetailsModal(counts = {}, root = document) {
    const doc = root.ownerDocument || root;
    const docBody = doc.body || root;
    const existingModal = docBody.querySelector("#sctk-qty-details-modal");
    if (existingModal) existingModal.remove();
    const items = getCollectionCardDetails(root);
    const distinctCount = counts.distinctQtyCount ?? items.length;
    const totalQuantity = counts.totalQuantitySum ?? items.reduce((sum, item) => sum + item.qty, 0);
    const itemsHtml = items.length > 0 ? items.map((item) => `
        <tr>
          <td><strong>${escapeHtml2(item.cardNo)}</strong></td>
          <td>${escapeHtml2(item.player)}</td>
          <td>${item.tags ? `<span class="badge bg-secondary">${escapeHtml2(item.tags)}</span>` : ""}</td>
          <td>${escapeHtml2(item.team)}</td>
          <td class="text-end"><span class="badge bg-primary fs-6">${item.qty}</span></td>
        </tr>
      `).join("") : `<tr><td colspan="5" class="text-center text-muted py-4">No added items found (Qty >= 1).</td></tr>`;
    const modal = document.createElement("div");
    modal.id = "sctk-qty-details-modal";
    modal.className = "modal fade show";
    modal.tabIndex = -1;
    modal.style.cssText = "display: block; background: rgba(0, 0, 0, 0.5); z-index: 1060;";
    modal.setAttribute("aria-modal", "true");
    modal.setAttribute("role", "dialog");
    modal.innerHTML = `
    <div class="modal-dialog modal-lg modal-dialog-centered">
      <div class="modal-content shadow-lg">
        <div class="modal-header">
          <h5 class="modal-title">
            <i class="fa-solid fa-list-check me-2"></i> Collection Card Totals & Details
          </h5>
          <button type="button" class="btn-close" id="sctk-qty-modal-close-x" aria-label="Close"></button>
        </div>
        <div class="modal-body" style="max-height: 60vh; overflow-y: auto;">
          <table class="table table-striped table-hover align-middle mb-0">
            <thead>
              <tr>
                <th>Card No</th>
                <th>Player</th>
                <th>Tags</th>
                <th>Team</th>
                <th class="text-end">Qty</th>
              </tr>
            </thead>
            <tbody>
              ${itemsHtml}
            </tbody>
          </table>
        </div>
        <div class="modal-footer d-flex justify-content-between align-items-center">
          <div class="text-muted small">Total: <strong>${distinctCount}</strong> distinct card(s), <strong>${totalQuantity}</strong> total item(s)</div>
          <button type="button" class="btn btn-secondary" id="sctk-qty-modal-close-btn">Close</button>
        </div>
      </div>
    </div>
  `;
    docBody.appendChild(modal);
    Log(`Collection Quantity Counter: Details modal opened showing ${items.length} card(s).`, "info");
    const closeModal = () => {
      modal.remove();
      Log("Collection Quantity Counter: Details modal closed.", "debug");
    };
    const closeBtn = modal.querySelector("#sctk-qty-modal-close-btn");
    const closeX = modal.querySelector("#sctk-qty-modal-close-x");
    if (closeBtn) closeBtn.addEventListener("click", closeModal);
    if (closeX) closeX.addEventListener("click", closeModal);
    modal.addEventListener("click", (e) => {
      if (e.target === modal) closeModal();
    });
  }
  function updateQuantityCounterWidget(counts) {
    let widget = document.getElementById("sctk-qty-counter");
    if (!widget) {
      widget = document.createElement("div");
      widget.id = "sctk-qty-counter";
    }
    const position = Config.global?.quantityCounterPosition || "bottom-right";
    widget.className = `sctk-qty-counter sctk-qty-counter-${position}`;
    const html = `
    <span class="tk-qty-label">Card Count:</span>
    <strong class="tk-qty-val">${counts.distinctQtyCount}</strong>
    <span class="tk-qty-sep">/</span>
    <span class="tk-qty-total">${counts.totalCardRows}</span>
    <span class="tk-qty-sub">(Total Count: <strong>${counts.totalQuantitySum}</strong>)</span>
    <button type="button" id="sctk-qty-details-btn" class="btn btn-sm btn-outline-primary ms-2 tk-qty-details-btn" style="padding: 1px 6px; font-size: 11px; margin-left: 6px;">
      <i class="fa-solid fa-list me-1"></i> Details
    </button>
  `;
    widget.innerHTML = html;
    widget.title = `Card Count: ${counts.distinctQtyCount} / ${counts.totalCardRows} (Total Count: ${counts.totalQuantitySum})`;
    const detailsBtn = widget.querySelector("#sctk-qty-details-btn");
    if (detailsBtn) {
      detailsBtn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        showCollectionQuantityDetailsModal(counts, widget.ownerDocument || document);
      });
    }
    if (position === "toolbar") {
      const toolbarCenter = document.getElementById("tk-center-context") || document.getElementById("tk-actions");
      if (toolbarCenter && widget.parentElement !== toolbarCenter) {
        toolbarCenter.appendChild(widget);
      }
    } else {
      const container = containerFor(position);
      if (widget.parentElement !== container) {
        container.appendChild(widget);
      }
    }
  }
  function initCollectionQuantityCounter() {
    Log("Initializing Collection Quantity Counter module", "debug");
    const update = () => {
      const counts = countCollectionQuantities(document);
      updateQuantityCounterWidget(counts);
    };
    update();
    cleanupCollectionQuantityCounter();
    const handleEvent = (e) => {
      const target = e.target;
      if (target && (target.tagName === "INPUT" || target.tagName === "SELECT" || target.classList?.contains("badge") || target.closest?.(".badge"))) {
        setTimeout(update, 50);
      }
    };
    const handleCustomEvent = () => setTimeout(update, 50);
    document.addEventListener("change", handleEvent, true);
    document.addEventListener("input", handleEvent, true);
    document.addEventListener("click", handleEvent, true);
    document.addEventListener("sctk:collection-changed", handleCustomEvent, true);
    boundListeners.push(
      { type: "change", fn: handleEvent },
      { type: "input", fn: handleEvent },
      { type: "click", fn: handleEvent },
      { type: "sctk:collection-changed", fn: handleCustomEvent }
    );
    const targetArea = document.querySelector("#main-content-area") || document.querySelector("#content") || document.body;
    if (targetArea && typeof MutationObserver !== "undefined") {
      let debounceTimer = null;
      activeObserver2 = new MutationObserver(() => {
        clearTimeout(debounceTimer);
        debounceTimer = setTimeout(update, 100);
      });
      activeObserver2.observe(targetArea, { childList: true, subtree: true, attributes: true });
    }
  }
  function cleanupCollectionQuantityCounter() {
    if (activeObserver2) {
      activeObserver2.disconnect();
      activeObserver2 = null;
    }
    boundListeners.forEach(({ type, fn }) => {
      document.removeEventListener(type, fn, true);
    });
    boundListeners = [];
  }

  // src/modules/setHierarchyExport.js
  function initSetHierarchyExport() {
    if (Routes.isViewAllSets()) {
      Toolbar.addAction(
        "btn-export-hierarchy",
        "Export Set Hierarchy",
        () => {
          exportSetHierarchyCSV(window.location.href);
        },
        true
      );
    }
  }

  // src/modules/collectionDefaulter.js
  var COLLECTION_SELECT_SELECTOR = "#CFForm_1 > select";
  function getDefaultCollectionId() {
    const id = Config.global?.defaultCollectionId;
    if (!id && id !== 0) return null;
    return String(id);
  }
  function applyCollectionDefault(select, targetId = getDefaultCollectionId()) {
    if (!select || !targetId) return false;
    const optionExists = Array.from(select.options).some((o) => o.value === targetId);
    if (!optionExists) {
      Log(
        `Collection Defaulter: option value="${targetId}" not found in #CFForm_1 select — skipping.`,
        "warn"
      );
      return false;
    }
    if (select.value === targetId) {
      Log(`Collection Defaulter: already on collection ${targetId} — no change needed.`, "debug");
      return false;
    }
    Log(`Collection Defaulter: switching collection from "${select.value}" → "${targetId}".`, "debug");
    select.value = targetId;
    select.dispatchEvent(new Event("change", { bubbles: true }));
    return true;
  }
  function initCollectionDefaulter() {
    const ok = assertContract("collectionDefaulter", [
      { selector: COLLECTION_SELECT_SELECTOR, label: "#CFForm_1 > select (collection picker)" }
    ]);
    if (!ok) return;
    const select = document.querySelector(COLLECTION_SELECT_SELECTOR);
    const changed = applyCollectionDefault(select);
    if (changed) {
      Log("Collection Defaulter: collection redirect triggered.", "info");
    }
  }

  // src/modules/setDropdownSearchEnhancer.js
  function enhanceSetDropdownSearch(doc = document) {
    if (Config.modules.setDropdownSearchEnhancer?.actions?.substringSearch === false) return false;
    const searchInput = doc.querySelector(SELECTOR_REGISTRY.setDropdown.search);
    const setList = doc.querySelector(SELECTOR_REGISTRY.setDropdown.list);
    if (!searchInput || !setList) return false;
    if (searchInput.dataset.tkEnhanced) return true;
    searchInput.dataset.tkEnhanced = "true";
    searchInput.addEventListener(
      "input",
      (e) => {
        e.stopImmediatePropagation();
        const term = searchInput.value.trim().toLowerCase();
        const conditions = term ? term.split(/[,;|\s]+/).filter(Boolean) : [];
        const listItems = setList.querySelectorAll("li");
        listItems.forEach((li) => {
          const link = li.querySelector("a");
          if (!link) return;
          const text = link.textContent.trim().toLowerCase();
          const match = conditions.length === 0 || conditions.some((cond) => text.includes(cond));
          li.classList.toggle("hidden", !match);
        });
      },
      true
      // capture phase to intercept native TCDB startsWith listener
    );
    Log("Set Dropdown Search Enhancer: Enhanced set dropdown search with substring and OR matching.", "info");
    recordContract("setDropdownSearchEnhancer", "enhanced set dropdown search", true);
    return true;
  }
  function initSetDropdownSearchEnhancer() {
    if (!Config.modules.setDropdownSearchEnhancer?.enabled) return;
    const success = enhanceSetDropdownSearch();
    if (!success) {
      assertContract("setDropdownSearchEnhancer", [
        { selector: SELECTOR_REGISTRY.setDropdown.search, label: "set dropdown search input (#setSearch)", optional: true }
      ]);
    }
  }

  // src/modules/quickAddGridEnhancer.js
  function getListContext(pathname = window.location.pathname) {
    const lowerPath = pathname.toLowerCase();
    if (lowerPath.includes("wantlist")) return "W";
    if (lowerPath.includes("forsaletrade")) return "S";
    return "G";
  }
  function getContextSetId(pathname = window.location.pathname, search = window.location.search) {
    const pathMatch = pathname.match(/\/sid\/(\d+)/i);
    if (pathMatch) return pathMatch[1];
    const urlParams = new URLSearchParams(search);
    return urlParams.get("SetID") || "";
  }
  function getSportType(search = window.location.search) {
    const breadcrumb = document.querySelector(".breadcrumb, #topnav");
    if (breadcrumb) {
      const typeMatch = breadcrumb.textContent.match(
        /(Baseball|Basketball|Football|Hockey|Soccer|Racing|Non-Sport)/i
      );
      if (typeMatch) return typeMatch[1];
    }
    const urlParams = new URLSearchParams(search);
    return urlParams.get("sp") || "Baseball";
  }
  function buildQuickAddPayload({
    cardId,
    quantity,
    listContext = getListContext(),
    contextSetId = getContextSetId(),
    sportType = getSportType(),
    search = window.location.search,
    href = window.location.href
  }) {
    const urlParams = new URLSearchParams(search);
    const refererUrl = href.split("?")[0];
    return new URLSearchParams({
      SetID: contextSetId,
      CardID: cardId,
      iID: "",
      Type: sportType,
      sReferer: refererUrl,
      ReturnRow: "0",
      Filter: urlParams.get("Filter") || "",
      sTeamID: urlParams.get("sTeamID") || "",
      PageIndex: urlParams.get("PageIndex") || "1",
      ColType: "1",
      sYear: "0",
      sTeam: "",
      sCardNum: "",
      sNote: "",
      sSetName: "",
      BasicID: urlParams.get("BasicID") || "",
      MultiID: urlParams.get("MultiID") || "",
      AddTo: listContext,
      Quantity: quantity
    });
  }
  function isRowCollected(row) {
    if (!row) return false;
    const qtyCell = row.querySelector("td:nth-child(1)");
    if (qtyCell?.querySelector(".badge")) return true;
    const statusCell = row.querySelector("td:nth-child(4)");
    if (statusCell) {
      if (statusCell.querySelector("img, svg, .fa-handshake, .fa-heart, .fa-box")) return true;
      const checkbox = statusCell.querySelector('input[type="checkbox"]');
      if (checkbox?.checked) return true;
    }
    if (row.classList.contains("table-success") || row.classList.contains("table-info") || row.classList.contains("table-danger")) {
      return true;
    }
    const bg = (row.getAttribute("bgcolor") || row.style.backgroundColor || "").toLowerCase();
    if (bg && bg !== "#ffffff" && bg !== "#f7f9f9" && bg !== "rgb(247, 249, 249)" && bg !== "transparent") {
      return true;
    }
    return false;
  }
  function syncRowControlVisibility(row) {
    if (!row) return;
    const customUI = row.querySelector(".tk-inline-add");
    const nativeCheckbox = row.querySelector('td:nth-child(4) input[type="checkbox"]');
    const nativeLabel = nativeCheckbox?.closest("label") || nativeCheckbox;
    const collected = isRowCollected(row);
    if (collected) {
      if (nativeLabel) nativeLabel.style.display = "none";
      if (customUI) customUI.style.display = "inline-flex";
    } else {
      if (nativeLabel) nativeLabel.style.display = "";
      if (customUI) customUI.style.display = "none";
    }
  }
  function injectRowQuickAdd(row, context = {}) {
    const cardLink = row.querySelector('a[href*="/cid/"]');
    if (!cardLink) return false;
    const href = cardLink.getAttribute("href") || "";
    const cidMatch = href.match(/\/cid\/(\d+)/i);
    if (!cidMatch) return false;
    const cardId = cidMatch[1];
    const targetCell = row.querySelector("td:nth-child(4)") || cardLink.closest("td");
    if (!targetCell || targetCell.querySelector(".tk-inline-add")) return false;
    const container = document.createElement("div");
    container.className = "tk-inline-add";
    container.style.cssText = "display: inline-flex !important; flex-direction: row !important; align-items: center !important; flex-wrap: nowrap !important; margin-top: 4px !important; margin-bottom: 2px !important; width: max-content !important; min-width: 0 !important; max-width: 100% !important; vertical-align: middle !important;";
    const qtyInput = document.createElement("input");
    qtyInput.type = "number";
    qtyInput.className = "tk-qty-input";
    qtyInput.value = "1";
    qtyInput.min = "1";
    qtyInput.style.cssText = "width: 28px !important; min-width: 28px !important; max-width: 28px !important; flex: 0 0 28px !important; height: 22px !important; text-align: center !important; border: 1px solid var(--tk-border-strong, #ccc) !important; border-right: none !important; border-radius: 3px 0 0 3px !important; font-size: 11px !important; font-family: monospace !important; padding: 0 !important; margin: 0 !important; outline: none !important; background: var(--tk-bg-elevated, #ffffff) !important; color: var(--tk-text, #000000) !important; box-sizing: border-box !important; line-height: 20px !important; -moz-appearance: textfield;";
    const actionBtn = document.createElement("button");
    actionBtn.type = "button";
    actionBtn.className = "tk-add-btn";
    actionBtn.textContent = "+";
    actionBtn.style.cssText = "width: 24px !important; min-width: 24px !important; max-width: 24px !important; flex: 0 0 24px !important; height: 22px !important; background: var(--tk-accent, #0d6efd) !important; color: #ffffff !important; border: 1px solid var(--tk-accent, #0d6efd) !important; border-radius: 0 3px 3px 0 !important; padding: 0 !important; margin: 0 !important; font-size: 12px !important; font-weight: 700 !important; cursor: pointer !important; display: inline-flex !important; align-items: center !important; justify-content: center !important; box-sizing: border-box !important; line-height: 1 !important; user-select: none !important;";
    actionBtn.addEventListener("click", async (e) => {
      e.preventDefault();
      const addQty = qtyInput.value || "1";
      const listContext = context.listContext || getListContext();
      Log(
        `Quick Add Grid: Executing POST for CardID: ${cardId} | Qty: ${addQty} | List: ${listContext}`,
        "info",
        "server"
      );
      const payload = buildQuickAddPayload({
        cardId,
        quantity: addQty,
        listContext,
        contextSetId: context.contextSetId || getContextSetId(),
        sportType: context.sportType || getSportType()
      });
      actionBtn.disabled = true;
      actionBtn.textContent = "...";
      actionBtn.classList.remove("tk-add-btn-success", "tk-add-btn-error");
      try {
        const response = await fetch("/CollectionAddM2.cfm", {
          method: "POST",
          credentials: "same-origin",
          headers: {
            "Content-Type": "application/x-www-form-urlencoded",
            "X-Requested-With": "XMLHttpRequest",
            Referer: window.location.href
          },
          body: payload.toString()
        });
        const responseText = await response.text();
        if (response.ok && !responseText.includes("<title>Error") && !responseText.includes("Login")) {
          Log(`Quick Add Grid: Server response 200 OK for CardID: ${cardId}. Parsing response DOM...`, "info", "server");
          const virtualDOM = new DOMParser().parseFromString(responseText, "text/html");
          const backgroundCardLink = virtualDOM.querySelector(`a[href*="/cid/${cardId}"]`);
          if (backgroundCardLink) {
            const backgroundRow = backgroundCardLink.closest("tr");
            if (backgroundRow) {
              updateRowFromBackground(row, backgroundRow, cardId, addQty, listContext);
            }
          } else {
            Log(`Quick Add Grid: CardID ${cardId} not found in response DOM.`, "warn", "server");
          }
          actionBtn.classList.add("tk-add-btn-success");
          setTimeout(() => {
            actionBtn.disabled = false;
            actionBtn.textContent = "+";
            actionBtn.classList.remove("tk-add-btn-success");
          }, 1200);
        } else {
          throw new Error(`HTTP ${response.status} or error page returned`);
        }
      } catch (err) {
        Log(`Quick Add Grid: Error submitting quick add for CardID ${cardId}: ${err.message}`, "error", "server");
        actionBtn.classList.add("tk-add-btn-error");
        actionBtn.textContent = "!";
        setTimeout(() => {
          actionBtn.disabled = false;
          actionBtn.textContent = "+";
          actionBtn.classList.remove("tk-add-btn-error");
        }, 2e3);
      }
    });
    container.appendChild(qtyInput);
    container.appendChild(actionBtn);
    targetCell.appendChild(container);
    const nativeCheckbox = targetCell.querySelector('input[type="checkbox"]');
    if (nativeCheckbox && !nativeCheckbox.dataset.sctkVisWired) {
      nativeCheckbox.dataset.sctkVisWired = "true";
      nativeCheckbox.addEventListener("change", () => {
        if (nativeCheckbox.checked) {
          Log(`Quick Add Grid [Card ${cardId}]: Native checkbox checked. Toggling control visibility...`, "info", "server");
          setTimeout(() => {
            syncRowControlVisibility(row);
            if (window.SCToolkit?.modules?.collectionQuantityCounter?.init) {
              window.SCToolkit.modules.collectionQuantityCounter.init();
            } else if (typeof window !== "undefined" && typeof window.CustomEvent !== "undefined") {
              document.dispatchEvent(new window.CustomEvent("sctk:collection-changed"));
            }
          }, 350);
        }
      });
    }
    row.dataset.quickAddInjected = "true";
    syncRowControlVisibility(row);
    return true;
  }
  function updateRowFromBackground(row, backgroundRow, cardId, addQty, listContext) {
    if (!row || !backgroundRow) {
      Log(`Quick Add Grid: updateRowFromBackground missing row or backgroundRow for CardID ${cardId}`, "warn", "server");
      return;
    }
    if (backgroundRow.getAttribute("class")) {
      row.className = backgroundRow.className;
    }
    if (backgroundRow.hasAttribute("bgcolor")) {
      const bg = backgroundRow.getAttribute("bgcolor");
      row.setAttribute("bgcolor", bg);
      row.style.backgroundColor = bg;
      row.setAttribute("onmouseout", `this.bgColor='${bg}';`);
    } else if (row.hasAttribute("bgcolor")) {
      row.removeAttribute("bgcolor");
    }
    if (backgroundRow.hasAttribute("style")) {
      row.setAttribute("style", backgroundRow.getAttribute("style"));
    }
    if (backgroundRow.hasAttribute("onmouseout")) {
      row.setAttribute("onmouseout", backgroundRow.getAttribute("onmouseout"));
    }
    if (backgroundRow.hasAttribute("onmouseover")) {
      row.setAttribute("onmouseover", backgroundRow.getAttribute("onmouseover"));
    }
    Log(
      `Quick Add Grid [Card ${cardId}]: Updated row styling (class: '${row.className}', bgcolor: '${row.getAttribute(
        "bgcolor"
      )}').`,
      "info",
      "server"
    );
    const serverQtyCell = backgroundRow.querySelector("td:nth-child(1)");
    const liveQtyCell = row.querySelector("td:nth-child(1)");
    if (liveQtyCell) {
      const serverBadge = serverQtyCell?.querySelector(".badge");
      if (serverBadge) {
        liveQtyCell.innerHTML = serverQtyCell.innerHTML;
        Log(`Quick Add Grid [Card ${cardId}]: Synced Column 1 badge from server response: ${liveQtyCell.innerHTML}`, "info", "server");
      } else {
        const existingBadge = liveQtyCell.querySelector(".badge");
        const addedNum = parseInt(addQty, 10) || 1;
        if (existingBadge) {
          const currentQty = parseInt(existingBadge.textContent.trim(), 10) || 0;
          existingBadge.textContent = String(currentQty + addedNum);
        } else {
          liveQtyCell.innerHTML = `<span class="badge bg-primary">${addedNum}</span>`;
        }
        Log(`Quick Add Grid [Card ${cardId}]: Injected Column 1 quantity badge: ${liveQtyCell.innerHTML}`, "info", "server");
      }
    }
    const liveStatusCell = row.querySelector(".tk-inline-add")?.parentElement || row.querySelector("td:nth-child(4)");
    const serverStatusCell = backgroundRow.querySelector("td:nth-child(4)");
    if (liveStatusCell) {
      const customUI = liveStatusCell.querySelector(".tk-inline-add");
      const hasStatusIcon = serverStatusCell && (serverStatusCell.querySelector("img, i, svg, .fa-handshake, .fa-heart, .fa-box") || !serverStatusCell.querySelector('input[type="checkbox"]') && serverStatusCell.textContent.trim() !== "");
      if (hasStatusIcon) {
        liveStatusCell.innerHTML = serverStatusCell.innerHTML;
        Log(`Quick Add Grid [Card ${cardId}]: Synced Column 4 status icon from server response.`, "info", "server");
      } else {
        let iconHtml = '<i class="fa-solid fa-box text-primary" title="In Collection"></i>';
        if (listContext === "S") {
          iconHtml = '<i class="fa-solid fa-handshake text-success" title="For Sale / Trade"></i>';
        } else if (listContext === "W") {
          iconHtml = '<i class="fa-solid fa-heart text-danger" title="On Wantlist"></i>';
        }
        liveStatusCell.innerHTML = iconHtml;
        Log(`Quick Add Grid [Card ${cardId}]: Injected Column 4 status icon '${iconHtml}'.`, "info", "server");
      }
      if (customUI) {
        liveStatusCell.appendChild(customUI);
      }
    }
    const serverActions = backgroundRow.querySelector('div[id^="nActions"]') || backgroundRow.querySelector(`#nActions${cardId}`) || backgroundRow.querySelector(".btn-group");
    const liveActions = row.querySelector('div[id^="nActions"]') || row.querySelector(`#nActions${cardId}`) || row.querySelector(".btn-group");
    if (serverActions && liveActions) {
      if (serverActions.id) {
        liveActions.id = serverActions.id;
      }
      liveActions.innerHTML = serverActions.innerHTML;
      Log(`Quick Add Grid [Card ${cardId}]: Synced context menu element ID '${liveActions.id}'.`, "info", "server");
    } else {
      Log(`Quick Add Grid [Card ${cardId}]: Could not locate serverActions or liveActions container.`, "warn", "server");
    }
    syncRowControlVisibility(row);
  }
  function resetRowToUncollected(row, cardId) {
    if (!row) return;
    row.className = "collection_row";
    row.removeAttribute("bgcolor");
    row.style.backgroundColor = "";
    row.setAttribute("onmouseout", "this.bgColor='#F7F9F9';");
    row.setAttribute("onmouseover", "this.bgColor='#FFCC00';");
    const liveQtyCell = row.querySelector("td:nth-child(1)");
    if (liveQtyCell) {
      liveQtyCell.innerHTML = "";
    }
    const liveStatusCell = row.querySelector(".tk-inline-add")?.parentElement || row.querySelector("td:nth-child(4)");
    if (liveStatusCell) {
      const customUI = liveStatusCell.querySelector(".tk-inline-add");
      const checkboxHtml = `<label><input type="checkbox" class="form-check-input" style="transform: scale(1.4); margin: 3px;"></label>`;
      liveStatusCell.innerHTML = checkboxHtml;
      if (customUI) {
        liveStatusCell.appendChild(customUI);
        const qtyInput = customUI.querySelector(".tk-qty-input");
        if (qtyInput) qtyInput.value = "1";
      }
    }
    syncRowControlVisibility(row);
    if (window.SCToolkit?.modules?.collectionQuantityCounter?.init) {
      try {
        window.SCToolkit.modules.collectionQuantityCounter.init();
      } catch (err) {
        Log(`Quick Add Grid: Could not update counter: ${err.message}`, "debug");
      }
    } else if (typeof window !== "undefined" && typeof window.CustomEvent !== "undefined") {
      document.dispatchEvent(new window.CustomEvent("sctk:collection-changed"));
    }
    Log(`Quick Add Grid [Card ${cardId}]: Row reset to uncollected state.`, "info", "server");
  }
  function patchNativeChange2() {
    if (typeof window !== "undefined" && typeof window.change2 === "function" && !window.change2._sctkWrapped) {
      const originalChange2 = window.change2;
      window.change2 = function(...args) {
        try {
          return originalChange2.apply(this, args);
        } catch (err) {
          Log(`Quick Add Grid: Suppressed native change2 error (checkbox missing from DOM): ${err.message}`, "debug", "server");
        }
      };
      window.change2._sctkWrapped = true;
      Log("Quick Add Grid: Patched window.change2 error handler.", "debug", "server");
    }
  }
  function handleCardRemoval(row, cardId) {
    if (!row) return;
    const liveQtyCell = row.querySelector("td:nth-child(1)");
    const existingBadge = liveQtyCell?.querySelector(".badge");
    if (existingBadge) {
      const currentQty = parseInt(existingBadge.textContent.trim(), 10) || 1;
      if (currentQty > 1) {
        existingBadge.textContent = String(currentQty - 1);
        Log(`Quick Add Grid [Card ${cardId}]: Decremented quantity badge to ${currentQty - 1}.`, "info", "server");
      } else {
        resetRowToUncollected(row, cardId);
      }
    } else {
      resetRowToUncollected(row, cardId);
    }
  }
  function setupRemoveListener() {
    if (typeof document !== "undefined" && !document._sctkRemoveListenerWired) {
      document._sctkRemoveListenerWired = true;
      document.addEventListener("click", (e) => {
        patchNativeChange2();
        const removeLink = e.target?.closest?.('a[href*="CollectionRemove"], a[onclick*="CollectionRemove"], a[href*="RemoveQ"]');
        if (removeLink) {
          const row = removeLink.closest("tr");
          if (row) {
            const cardLink = row.querySelector('a[href*="/cid/"]');
            const cardIdMatch = cardLink?.href.match(/\/cid\/(\d+)/i);
            const cardId = cardIdMatch ? cardIdMatch[1] : "";
            Log(`Quick Add Grid: Detected Remove click for CardID ${cardId}. Scheduling row cleanup...`, "info", "server");
            setTimeout(() => {
              handleCardRemoval(row, cardId);
            }, 300);
          }
        }
      });
    }
  }
  function initQuickAddGridEnhancer() {
    const ok = assertContract("quickAddGridEnhancer", [
      { selector: "table tr", label: "table rows" },
      { selector: 'a[href*="/cid/"]', label: "card links", optional: true }
    ]);
    if (!ok) return;
    patchNativeChange2();
    setupRemoveListener();
    const listContext = getListContext();
    const contextSetId = getContextSetId();
    const sportType = getSportType();
    Log(
      `Quick Add Grid Enhancer initialized (Context: ${listContext}, SetID: ${contextSetId || "N/A"}, Sport: ${sportType})`,
      "info"
    );
    const rows = document.querySelectorAll("table tr");
    let injectedCount = 0;
    rows.forEach((row) => {
      if (injectRowQuickAdd(row, { listContext, contextSetId, sportType })) {
        injectedCount++;
      }
    });
    Log(`Quick Add Grid Enhancer: Injected quick-add controls into ${injectedCount} row(s).`, "debug");
  }

  // src/modules/collectionAddCardNumberEnhancer.js
  var BREADCRUMB_SELECTOR = "#content > div.col-md-6.nopadding > div > div.d-none.d-md-block > nav > ol > li:nth-child(3)";
  var FALLBACK_BREADCRUMB_SELECTOR = 'nav[aria-label="breadcrumb"] ol.breadcrumb > li:nth-child(3)';
  var ADD_TO_SELECT_SELECTOR = 'form[name="CFForm_1"] select[name="AddTo"], #CFForm_1 select[name="AddTo"]';
  var TEXTAREA_SELECTOR = 'form[name="CFForm_1"] textarea[name="sText"], #CFForm_1 textarea[name="sText"]';
  var FORM_SELECTOR = 'form[name="CFForm_1"], #CFForm_1';
  function defaultAddToSelect(root = document) {
    const select = root.querySelector(ADD_TO_SELECT_SELECTOR);
    if (!select) return false;
    const targetValue = "S";
    if (select.value === targetValue) {
      Log('Collection Add Card Number: "Add To" dropdown already on "S".', "debug");
      return false;
    }
    const optionExists = Array.from(select.options).some((o) => o.value === targetValue);
    if (!optionExists) {
      Log('Collection Add Card Number: option "S" not found in "Add To" select.', "warn");
      return false;
    }
    select.value = targetValue;
    const EventCtor = select.ownerDocument?.defaultView?.Event || Event;
    select.dispatchEvent(new EventCtor("change", { bubbles: true }));
    Log('Collection Add Card Number: defaulted "Add To" dropdown to "S" (For Sale/Trade).', "info");
    return true;
  }
  function checkCollectionMismatch(root = document, preferredId = getDefaultCollectionId()) {
    const result = {
      isMismatch: false,
      pageCollectionId: null,
      preferredCollectionId: preferredId ? String(preferredId) : null,
      collectionName: ""
    };
    if (!preferredId) return result;
    const breadcrumbLi = root.querySelector(BREADCRUMB_SELECTOR) || root.querySelector(FALLBACK_BREADCRUMB_SELECTOR);
    if (!breadcrumbLi) {
      Log("Collection Add Card Number: breadcrumb li:nth-child(3) element not found.", "debug");
      return result;
    }
    const link = breadcrumbLi.querySelector("a");
    const collectionName = (link ? link.textContent : breadcrumbLi.textContent).trim();
    result.collectionName = collectionName;
    const href = link ? link.getAttribute("href") || "" : "";
    const match = href.match(/collection\/(\d+)|CollectionID=(\d+)/i);
    if (match) {
      result.pageCollectionId = match[1] || match[2];
    }
    if (result.pageCollectionId && result.pageCollectionId !== result.preferredCollectionId) {
      result.isMismatch = true;
      Log(
        `Collection Add Card Number: Preferred collection mismatch. Current page collection ID: "${result.pageCollectionId}" ("${collectionName}"), Preferred ID: "${result.preferredCollectionId}".`,
        "warn"
      );
      const form = root.querySelector(FORM_SELECTOR);
      const existingWarning = root.querySelector("#sctk-collection-mismatch-warning");
      if (!existingWarning && form) {
        const warningDiv = document.createElement("div");
        warningDiv.id = "sctk-collection-mismatch-warning";
        warningDiv.className = "alert alert-warning d-flex align-items-center my-2";
        warningDiv.setAttribute("role", "alert");
        warningDiv.innerHTML = `
        <i class="fa-solid fa-triangle-exclamation me-2 fs-5"></i>
        <div>
          <strong>Collection Mismatch Warning:</strong> Current collection (<strong>${escapeHtml3(collectionName)}</strong>) does not match your preferred collection (ID: <strong>${escapeHtml3(result.preferredCollectionId)}</strong>).
        </div>
      `;
        form.parentNode.insertBefore(warningDiv, form);
      }
      showToast({
        message: `<b>Collection Warning:</b> Current collection ("${escapeHtml3(collectionName)}") does not match your preferred collection.`,
        variant: "warn",
        location: "bottom-right"
      });
    }
    return result;
  }
  function countTextareaCards(text = "") {
    const rawLines = text.split(/\r?\n/);
    const nonEmptyLines = [];
    rawLines.forEach((line2) => {
      if (line2.trim() !== "") {
        nonEmptyLines.push(line2);
      }
    });
    const totalCount = nonEmptyLines.length;
    const distinctSet = new Set(nonEmptyLines.map((l) => l.trim()));
    const distinctCount = distinctSet.size;
    return { distinctCount, totalCount, lines: nonEmptyLines };
  }
  function validateCardNumbers(text = "") {
    const rawLines = text.split(/\r?\n/);
    const errors = [];
    rawLines.forEach((line2, idx) => {
      const lineNum = idx + 1;
      if (line2 === "" && idx === rawLines.length - 1) return;
      if (line2 !== "") {
        if (line2.trimStart() !== line2 || line2.trimEnd() !== line2) {
          errors.push({
            lineNum,
            lineText: line2,
            message: `Line ${lineNum} has leading or trailing whitespace ("${line2}")`
          });
        }
        const trimmed = line2.trim();
        if (/[^\w\s\-/.#&]/i.test(trimmed)) {
          errors.push({
            lineNum,
            lineText: line2,
            message: `Line ${lineNum} contains illegal characters ("${trimmed}")`
          });
        }
      }
    });
    return {
      isValid: errors.length === 0,
      errors
    };
  }
  function updateCardCounterWidget(counts, root = document) {
    let widget = root.querySelector("#sctk-card-number-counter");
    if (!widget) {
      widget = document.createElement("div");
      widget.id = "sctk-card-number-counter";
      widget.className = "sctk-qty-counter ms-2 align-top";
      widget.style.cssText = "margin-left: 10px; vertical-align: top; display: inline-flex;";
      const textarea = root.querySelector(TEXTAREA_SELECTOR);
      if (textarea && textarea.parentNode) {
        if (textarea.nextSibling) {
          textarea.parentNode.insertBefore(widget, textarea.nextSibling);
        } else {
          textarea.parentNode.appendChild(widget);
        }
      } else {
        const form = root.querySelector(FORM_SELECTOR);
        if (form) form.appendChild(widget);
      }
    }
    widget.innerHTML = `
    <span class="tk-qty-label">Distinct Cards:</span>
    <strong class="tk-qty-val">${counts.distinctCount}</strong>
    <span class="tk-qty-sep">/</span>
    <span class="tk-qty-sub">Total Cards: <strong>${counts.totalCount}</strong></span>
  `;
    widget.title = `Distinct Cards: ${counts.distinctCount}, Total Lines: ${counts.totalCount}`;
  }
  function escapeHtml3(str) {
    return String(str || "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#039;");
  }
  function initCollectionAddCardNumberEnhancer() {
    Log("Initializing Collection Add Card Number Enhancer module", "debug");
    const ok = assertContract("collectionAddCardNumberEnhancer", [
      { selector: FORM_SELECTOR, label: "#CFForm_1 (Add Card Number Form)" },
      { selector: TEXTAREA_SELECTOR, label: 'textarea[name="sText"] (Card Numbers Input)' }
    ]);
    if (!ok) return;
    const form = document.querySelector(FORM_SELECTOR);
    const textarea = document.querySelector(TEXTAREA_SELECTOR);
    const modConfig = Config.modules.collectionAddCardNumberEnhancer;
    const actions = modConfig?.actions || {};
    if (actions.defaultAddToSale !== false) {
      defaultAddToSelect(document);
    }
    if (actions.collectionWarning !== false) {
      checkCollectionMismatch(document);
    }
    if (actions.liveCounter !== false && textarea) {
      const updateCounter = () => {
        const counts = countTextareaCards(textarea.value);
        updateCardCounterWidget(counts, document);
      };
      updateCounter();
      textarea.addEventListener("input", updateCounter);
      textarea.addEventListener("change", updateCounter);
      textarea.addEventListener("keyup", updateCounter);
    }
    if (actions.validateInput !== false && form && textarea) {
      form.addEventListener("submit", (e) => {
        const validation = validateCardNumbers(textarea.value);
        const existingAlert = form.querySelector("#sctk-validation-error-alert");
        if (existingAlert) existingAlert.remove();
        if (!validation.isValid) {
          e.preventDefault();
          e.stopPropagation();
          Log(`Collection Add Card Number: validation failed with ${validation.errors.length} error(s).`, "warn");
          const alertDiv = document.createElement("div");
          alertDiv.id = "sctk-validation-error-alert";
          alertDiv.className = "alert alert-danger my-2";
          alertDiv.setAttribute("role", "alert");
          const errorItems = validation.errors.map((err) => `<li>${escapeHtml3(err.message)}</li>`).join("");
          alertDiv.innerHTML = `
          <i class="fa-solid fa-triangle-exclamation me-2"></i>
          <strong>Validation Error:</strong> Card numbers cannot contain illegal characters or whitespace on either side.
          <ul class="mb-0 mt-1 ps-3">
            ${errorItems}
          </ul>
        `;
          textarea.parentNode.insertBefore(alertDiv, textarea);
          showToast({
            message: `<b>Validation Error:</b> Please fix ${validation.errors.length} issue(s) before submitting.`,
            variant: "error",
            location: "bottom-right"
          });
          textarea.focus();
          return false;
        }
      });
    }
  }

  // src/ui/qr.js
  var VERSION_TABLE = [
    null,
    [26, 19, 7, 1, []],
    [44, 34, 10, 1, [6, 18]],
    [70, 55, 15, 1, [6, 22]],
    [100, 80, 20, 1, [6, 26]],
    [134, 108, 26, 1, [6, 30]],
    [172, 136, 18, 2, [6, 34]]
  ];
  var GF_EXP = new Uint8Array(512);
  var GF_LOG = new Uint8Array(256);
  (() => {
    let x = 1;
    for (let i = 0; i < 255; i++) {
      GF_EXP[i] = x;
      GF_LOG[x] = i;
      x <<= 1;
      if (x & 256) x ^= 285;
    }
    for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
  })();
  var gfMul = (a, b) => a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
  function rsGenerator(degree) {
    let poly = [1];
    for (let i = 0; i < degree; i++) {
      const next = new Array(poly.length + 1).fill(0);
      const factor = GF_EXP[i];
      for (let j = 0; j < poly.length; j++) {
        next[j] ^= poly[j];
        next[j + 1] ^= gfMul(poly[j], factor);
      }
      poly = next;
    }
    return poly;
  }
  function rsRemainder(data, ecCount) {
    const gen = rsGenerator(ecCount);
    const res = new Uint8Array(ecCount);
    for (let i = 0; i < data.length; i++) {
      const factor = data[i] ^ res[0];
      res.copyWithin(0, 1);
      res[ecCount - 1] = 0;
      for (let j = 0; j < ecCount; j++) {
        res[j] ^= gfMul(gen[j + 1], factor);
      }
    }
    return Array.from(res);
  }
  function pickVersion(byteLength) {
    for (let v = 1; v < VERSION_TABLE.length; v++) {
      const dataBytes = VERSION_TABLE[v][1];
      if (Math.ceil((12 + byteLength * 8) / 8) <= dataBytes) return v;
    }
    return null;
  }
  function encodeData(bytes, version) {
    const [, dataCodewords, ecPerBlock, numBlocks] = VERSION_TABLE[version];
    const bits = [];
    const push = (val, len) => {
      for (let i = len - 1; i >= 0; i--) bits.push(val >> i & 1);
    };
    push(4, 4);
    push(bytes.length, 8);
    for (const b of bytes) push(b, 8);
    const maxBits = dataCodewords * 8;
    const term = Math.min(4, maxBits - bits.length);
    for (let i = 0; i < term; i++) bits.push(0);
    while (bits.length % 8 !== 0) bits.push(0);
    const data = [];
    for (let i = 0; i < bits.length; i += 8) {
      let byte = 0;
      for (let j = 0; j < 8; j++) byte = byte << 1 | bits[i + j];
      data.push(byte);
    }
    const pads = [236, 17];
    for (let i = 0; data.length < dataCodewords; i++) data.push(pads[i % 2]);
    const blockSize = dataCodewords / numBlocks;
    const dataBlocks = [];
    const ecBlocks = [];
    for (let b = 0; b < numBlocks; b++) {
      const slice = data.slice(b * blockSize, (b + 1) * blockSize);
      dataBlocks.push(slice);
      ecBlocks.push(rsRemainder(slice, ecPerBlock));
    }
    const out = [];
    for (let i = 0; i < blockSize; i++) {
      for (let b = 0; b < numBlocks; b++) out.push(dataBlocks[b][i]);
    }
    for (let i = 0; i < ecPerBlock; i++) {
      for (let b = 0; b < numBlocks; b++) out.push(ecBlocks[b][i]);
    }
    return out;
  }
  function formatBits(mask) {
    const data = 1 << 3 | mask;
    let rem = data << 10;
    for (let i = 14; i >= 10; i--) {
      if (rem >> i & 1) rem ^= 1335 << i - 10;
    }
    return (data << 10 | rem) ^ 21522;
  }
  function buildMatrix(version, codewords, mask) {
    const size = version * 4 + 17;
    const grid = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
    const reserved = Array.from({ length: size }, () => new Uint8Array(size));
    const set = (r, c, val, isFunc = true) => {
      if (r < 0 || c < 0 || r >= size || c >= size) return;
      grid[r][c] = val ? 1 : 0;
      if (isFunc) reserved[r][c] = 1;
    };
    const drawFinder = (r0, c0) => {
      for (let dr = -1; dr <= 7; dr++) {
        for (let dc = -1; dc <= 7; dc++) {
          const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
          const dark = inside && (dr === 0 || dr === 6 || dc === 0 || dc === 6 || dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4);
          set(r0 + dr, c0 + dc, dark);
        }
      }
    };
    drawFinder(0, 0);
    drawFinder(0, size - 7);
    drawFinder(size - 7, 0);
    for (let i = 8; i < size - 8; i++) {
      set(6, i, i % 2 === 0);
      set(i, 6, i % 2 === 0);
    }
    const coords = VERSION_TABLE[version][4];
    for (const r of coords) {
      for (const c of coords) {
        if (reserved[r][c]) continue;
        for (let dr = -2; dr <= 2; dr++) {
          for (let dc = -2; dc <= 2; dc++) {
            const dark = Math.max(Math.abs(dr), Math.abs(dc)) !== 1;
            set(r + dr, c + dc, dark);
          }
        }
      }
    }
    set(size - 8, 8, true);
    for (let i = 0; i < 9; i++) {
      if (!reserved[8][i]) set(8, i, false);
      if (!reserved[i][8]) set(i, 8, false);
    }
    for (let i = 0; i < 8; i++) {
      if (!reserved[8][size - 1 - i]) set(8, size - 1 - i, false);
      if (!reserved[size - 1 - i][8]) set(size - 1 - i, 8, false);
    }
    const bits = [];
    for (const cw of codewords) {
      for (let i = 7; i >= 0; i--) bits.push(cw >> i & 1);
    }
    let idx = 0;
    let upward = true;
    for (let c = size - 1; c > 0; c -= 2) {
      if (c === 6) c--;
      for (let step = 0; step < size; step++) {
        const r = upward ? size - 1 - step : step;
        for (let dc = 0; dc < 2; dc++) {
          const cc = c - dc;
          if (reserved[r][cc]) continue;
          const bit = idx < bits.length ? bits[idx++] : 0;
          const invert = maskBit(mask, r, cc);
          grid[r][cc] = invert ? bit ^ 1 : bit;
        }
      }
      upward = !upward;
    }
    const fmt = formatBits(mask);
    for (let i = 0; i <= 5; i++) set(8, i, fmt >> i & 1);
    set(8, 7, fmt >> 6 & 1);
    set(8, 8, fmt >> 7 & 1);
    set(7, 8, fmt >> 8 & 1);
    for (let i = 9; i <= 14; i++) set(14 - i, 8, fmt >> i & 1);
    for (let i = 0; i <= 7; i++) set(size - 1 - i, 8, fmt >> i & 1);
    for (let i = 8; i <= 14; i++) set(8, size - 15 + i, fmt >> i & 1);
    return grid;
  }
  function maskBit(mask, r, c) {
    switch (mask) {
      case 0:
        return (r + c) % 2 === 0;
      case 1:
        return r % 2 === 0;
      case 2:
        return c % 3 === 0;
      case 3:
        return (r + c) % 3 === 0;
      case 4:
        return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
      case 5:
        return r * c % 2 + r * c % 3 === 0;
      case 6:
        return (r * c % 2 + r * c % 3) % 2 === 0;
      default:
        return ((r + c) % 2 + r * c % 3) % 2 === 0;
    }
  }
  function penalty(grid) {
    const n = grid.length;
    let score = 0;
    for (let r = 0; r < n; r++) {
      let run = 1;
      for (let c = 1; c < n; c++) {
        if (grid[r][c] === grid[r][c - 1]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let c = 0; c < n; c++) {
      let run = 1;
      for (let r = 1; r < n; r++) {
        if (grid[r][c] === grid[r - 1][c]) run++;
        else {
          if (run >= 5) score += 3 + (run - 5);
          run = 1;
        }
      }
      if (run >= 5) score += 3 + (run - 5);
    }
    for (let r = 0; r < n - 1; r++) {
      for (let c = 0; c < n - 1; c++) {
        const v = grid[r][c];
        if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
      }
    }
    return score;
  }
  function utf8Bytes(str) {
    const bytes = [];
    for (let i = 0; i < str.length; i++) {
      let cp = str.charCodeAt(i);
      if (cp < 128) bytes.push(cp);
      else if (cp < 2048) bytes.push(192 | cp >> 6, 128 | cp & 63);
      else if (cp >= 55296 && cp <= 56319 && i + 1 < str.length) {
        cp = 65536 + ((cp & 1023) << 10 | str.charCodeAt(++i) & 1023);
        bytes.push(240 | cp >> 18, 128 | cp >> 12 & 63, 128 | cp >> 6 & 63, 128 | cp & 63);
      } else bytes.push(224 | cp >> 12, 128 | cp >> 6 & 63, 128 | cp & 63);
    }
    return bytes;
  }
  function renderQrSvg(doc, text, quiet = 2) {
    const value = String(text || "").trim();
    if (!value) return null;
    const bytes = utf8Bytes(value);
    const version = pickVersion(bytes.length);
    if (!version) return null;
    const codewords = encodeData(bytes, version);
    let best = null;
    let bestScore = Infinity;
    for (let m = 0; m < 8; m++) {
      const candidate = buildMatrix(version, codewords, m);
      const s = penalty(candidate);
      if (s < bestScore) {
        bestScore = s;
        best = candidate;
      }
    }
    const size = best.length;
    const total = size + quiet * 2;
    const NS = "http://www.w3.org/2000/svg";
    const svg = doc.createElementNS(NS, "svg");
    svg.setAttribute("viewBox", `0 0 ${total} ${total}`);
    svg.setAttribute("shape-rendering", "crispEdges");
    svg.setAttribute("role", "img");
    svg.setAttribute("aria-label", "Tracking QR Code");
    svg.classList.add("sctk-slip-qr-svg");
    const bg = doc.createElementNS(NS, "rect");
    bg.setAttribute("width", String(total));
    bg.setAttribute("height", String(total));
    bg.setAttribute("fill", "#ffffff");
    svg.appendChild(bg);
    let d = "";
    for (let r = 0; r < size; r++) {
      for (let c = 0; c < size; c++) {
        if (best[r][c] === 1) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
      }
    }
    const path2 = doc.createElementNS(NS, "path");
    path2.setAttribute("d", d);
    path2.setAttribute("fill", "#111111");
    svg.appendChild(path2);
    return svg;
  }

  // src/ui/tcdbLogo.js
  var TCDB_LOGO_BW_DATA_URI = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAANMAAABLCAYAAADqMrL3AAAHLElEQVR42u2dPWwURxiG30VOk+7OQEyapDBBiiKZs6sI+vNPkUQCRRgKE1FFESlSQRwJRQmujUKqyLYUYwqQ0gSDe1JQ4B8pihTjAosoICxfSwHSpfCsPJ7M7O3szt7O3L6PNLq7vbnZmW/nne+b3bndqFarAUAd4dDyoA51yzrWA7JdvYDyQ+pfmdveB6ABYDWgSkcp8pTdpmEAa+J92yPbbQI4kfB9u4Dj00Y1GI5qtdo9AOM9IiZfDtwrAG+LEXk3IFu6sJ88kFRJTJuHeqgxPh20ZwHZrC2FYcMOytxGNdnqo5CI8J6R8ChRgfacFK8XSmzrIoAl6fOyeJ1WpgabAK4BWNFEF5O67aGLyfcwKkQaBZZ9W3ktq8/ITBjaHc8tzxtCY3U7Qg/zWuz7Tr17XXinzR5up6nPrBm23zcMNvd7TUwM74rpaCdoCntCFlOdhy+oEI9iIpVilQNVNcXE+RI9vndimihhv8td/p3Kq4Lb52LOscnuGaZnijKkfqRb2qNjKeM+XQj/AvZWJ0QFprxEAD7Osf9h7F/TodcPIMxr5QgJbpXY5lsBHJdzOTv0Grs250zEHR/RBBQTCZsx6X1Dc3KjTjERko5F7C+gVf8GsytSW5P+RuDXuSgm4gsfCPHJAmuE5Mn6eAyJx8SeLQqhsvRMJATaFBMhbgVVp5gIcUOTYiLEDUs+eyeKiYRGi2IipMehmEhoMMwjleEC0q1sz3qHom8oJlIV7qfM91fG8s9QTIQcpOduVkkxEUIxEUIxEUIxEUIoJkIoJkIoJkIoJkIIxUQIxUQIxUQIoZgIoZgIoZgIoZhIiPxJE3SXKt7R9TzS/4EtK3lv+nE7Zz3HkO/5TN3gPYopfBa7sI/+nIIq+w6mee6zMIZ0z8D6MGP5WwzzqsU/FW67/BSMpLSYo3x6pgrxLOC6+/4Iztv0TO5pULPOmXQQ5lWWkMXE57YWN+r77J1437yCiNj/C+mo9xiGVk9MDEfcMSw6agPAeAUHT9O0QT2Fv23YHryYWvROztiuePistvucYfuvJjv1yqnx69RCLvolr+TzU/rajpKpTJklw/Zxw/aeEdO39FCZmMTBC8yrNElmBvNeZ/JtMhh3jLJH12seT5Y3AZwQ880WNeDumLu4aOuTR2gl1KkOd+vBti3E4oN96hobtQx1rZc0eIZ+MqkV1Wo1jimEOCC05URHxOuOR/V5V7N9g12rmmIaArDuUUgnz3cuAljQbH8D4K2Sbdf2wFa6ukQO6u5bCN/2sE7Be6aYp54LiQQiAJccEiHJSZHURm+JbaNdMshwh1EyTsc9s2Mk2TBOobCl1F8XVhd5XHtKTHGMv4G9U8sy8SMPVzSjjpyeJHxnuigGAE3l+8cJdX0i5WtK2x9a7nOqQ37bDnRV2G1DSchoE139hqTvr6Qow4YzSh8w0Uxog1y/WU2dHmu2vbawSZItZ1PkidNDi7xti7xNWUwxu8rnRsoQZzBjePTA4qDL+/hden/Kcp/zHfJPW3bGAY3d8oSMuvrdFIJtwv1qj7R/Zfkp4bt4zt0P4HIHQaaZYtgMEJfFAJSGU0od2jmO0//6sas50w1lpJ6QRqRxg9juFDRnugvzQ4RnNSGOKtQXBUQAFwFc0hxYnVfS8VmGwcc1x0V0EAtnVRH2kPBsRwG8VH77hybCGRUCXdd4SVvmsX+iKu4DMNTzgWHK8gbAz+L9CIBfEvZ3UhlEAGAor5giMRrJI/OMSLHrn4P+bOEx5fOIJMCsvBH7+lJzQHV87mCfaVgQaUgzmicxguQlPiNdqr8sKPnyhM5L7oh+IY/kn2jyrYjyhizFFIk52KMEZ3BWCdfTePOn2F+8+nWHvNpw2IVn2lUmrC9T/u658tnFurA+7N3RZyJl/m6tRcs6r1n1pP62bTjSYfqQxyZxu01993XGfj0ohdjzknDT2mLA9ULXlwiLfs1JF1teFCSkbvG8hH0+KbBsGyFFIpoxMWVR1kqRq8YjMZk3qfuYBx1pN+fJAwD43qFNyuBSht9MZzhRI/O+MseelkJWl4yIsi8m5BkAcFikaYv2H1ZSoRdt4xH5B8P395RJeDdG8DkcPNvkYp99hnIijdfrZJNuhY9Q5immckzLtjrVf8dQz7tiPv1IOvbXLW1i0+bHOctaS2i/Wt/ItWeyGXFnUuRx7b1crZkbtfB8NjY55tC+PvKpmO+cLrDfbZXVX/oMHSV2/Qua76+maNgs9PcR+EqT9wqALzR51xXBHcX+qcuzHbavYv/6yXKKDmk7wq+Icu5Av9ph2cImPyoDzIChjDRlLVsMBpcA/Jsw8u5o9tsE8B2AdzTHakOTf0oJI09nsEnc5+JVFCeV/Z5V8sarYx5q6il/H/ed3zT55jSDfYS9M483NfmXAaDqf8GIrztdVg7cDAixdY8VF1O7B0MpUhK81/hBbtAEJCv/AZjsxz3S6hBwAAAAAElFTkSuQmCC";

  // src/modules/transactionEnhancer.js
  var CONFLICT_TTL_MS = 30 * 60 * 1e3;
  var KEY_PREFIX = "sctk_tx_conflicts_";
  var LATEST_KEY = `${KEY_PREFIX}latest`;
  var WARNING_TEXT = "warning: this transaction contains";
  var CARD_LINK = 'a[href*="ViewCard.cfm"], a[href*="/cid/"]';
  var SPORTS = /^(baseball|basketball|football|hockey|soccer|racing|golf|boxing|mma|wrestling|bowling|tennis|multi-sport|non-sport|gaming)\s+-\s+/;
  var collapse = (text) => String(text || "").replace(/\s+/g, " ").trim();
  var normalizeCardText = (text) => collapse(text).toLowerCase().replace(/^\d+\.\s*/, "").replace(SPORTS, "").replace(/\s*id:\s*#?\d+$/, "");
  var cardIdFromHref = (href) => String(href || "").match(/[/?&]cid[/=](\d+)/i)?.[1] ?? null;
  function cardLabel(anchor) {
    let text = anchor.textContent;
    for (let node = anchor.nextSibling; node && node.nodeName !== "A"; node = node.nextSibling) {
      const part = node.textContent;
      const cut = part.search(/ID:/);
      if (cut !== -1) {
        text += part.slice(0, cut);
        break;
      }
      text += part;
    }
    return collapse(text);
  }
  function hasMailingInfo(doc) {
    return !!doc.querySelector('.card-header a[href="#MailingInfo"]');
  }
  var PLATFORM_NAME = "Trading Card Database";
  function signedInUser(doc) {
    return doc.querySelector("[data-username]")?.getAttribute("data-username") || "";
  }
  var panel = (doc, name) => doc.querySelector(`a[name="${name}"]`)?.closest(".accordion-item");
  function brLines(node) {
    const lines = [""];
    node?.childNodes.forEach((child) => {
      if (child.nodeName === "BR") lines.push("");
      else lines[lines.length - 1] += child.textContent;
    });
    return lines.map(collapse).filter(Boolean);
  }
  function readAddresses(doc) {
    const cells = Array.from(panel(doc, "MailingInfo")?.querySelectorAll(".accordion-body td") || []);
    const own = cells.find((td) => td.querySelector('a[href*="EditProfile.cfm"]'));
    const other = cells.find((td) => td !== own);
    const address = (cell) => brLines(cell?.querySelector("p"));
    const from = address(own);
    const to = address(other);
    return from.length >= 2 && to.length >= 2 ? { from, to } : null;
  }
  function readItems(column) {
    return Array.from(column?.querySelectorAll(CARD_LINK) || []).filter((anchor) => !anchor.closest(".modal")).map((anchor) => {
      const row = anchor.closest("tr, li");
      const qty = parseInt(row?.querySelector('[title="Quantity"]')?.textContent, 10);
      const full = collapse((anchor.closest("td, li") || anchor.parentElement).textContent);
      const description = collapse(anchor.textContent);
      const [before, ...after] = full.split(description);
      return {
        qty: Number.isFinite(qty) ? qty : 1,
        sport: collapse(before.replace(/\s*-\s*$/, "")),
        description,
        notes: collapse(after.join(description))
      };
    });
  }
  function collectPackingSlip(doc) {
    const me = signedInUser(doc).toLowerCase();
    const sides = Array.from(doc.querySelectorAll("strong")).map((strong) => ({ strong, user: collapse(strong.textContent).match(/^(.+?) sending:$/i)?.[1] })).filter((side) => side.user);
    const mine = sides.find((side) => side.user.toLowerCase() === me);
    const theirs = sides.find((side) => side !== mine);
    const itemsOf2 = (side) => readItems(side?.strong.closest('[class*="col-"]'));
    const sending = mine ? itemsOf2(mine) : [];
    if (sending.length === 0) return { missing: "the list of items you are sending" };
    const addresses = readAddresses(doc);
    if (!addresses) return { missing: "the mailing addresses" };
    const idLabel = Array.from(doc.querySelectorAll("strong")).find((s) => collapse(s.textContent) === "ID:");
    const accepted = Array.from(panel(doc, "Logs")?.querySelectorAll("li") || []).map((li) => collapse(li.textContent).match(/^(.*?) - Accepted \(/)?.[1]).find(Boolean);
    return {
      transactionId: resolveTransactionId(doc),
      type: collapse(idLabel?.nextSibling?.textContent).split(" - ")[1] || "Transaction",
      accepted: accepted || "",
      from: { user: mine.user, address: addresses.from },
      to: { user: theirs?.user || "", address: addresses.to },
      sending,
      receiving: itemsOf2(theirs)
    };
  }
  function el(doc, tag, props = {}, children = []) {
    const node = Object.assign(doc.createElement(tag), props);
    children.forEach((child) => node.appendChild(child));
    return node;
  }
  var line = (doc, textContent, className = "") => el(doc, "div", { textContent, className });
  var SHIP_METHODS = ["PWE", "USPS", "Global Post"];
  var tracksMethod = (method) => method === "USPS" || method === "Global Post";
  function todayIso() {
    const now = /* @__PURE__ */ new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }
  function formatAcceptedDate(raw) {
    const match = String(raw || "").match(/(\d{1,2}\/\d{1,2}\/\d{4})/);
    return match ? match[1] : collapse(raw);
  }
  function formatIsoDate(iso) {
    const match = String(iso || "").match(/^(\d{4})-(\d{2})-(\d{2})$/);
    return match ? `${match[2]}/${match[3]}/${match[1]}` : "";
  }
  function trackingUrl(method, raw) {
    const clean = String(raw || "").replace(/\s+/g, "");
    if (!clean) return "";
    if (method === "USPS") return `https://tools.usps.com/go/TrackConfirmAction?tLabels=${encodeURIComponent(clean)}`;
    if (method === "Global Post") return `https://www.goglobalpost.com/track/?t=${encodeURIComponent(clean)}`;
    return "";
  }
  var USPS_S10 = /^[A-Z]{2}\d{9}[A-Z]{2}$/i;
  var USPS_DIGIT_LENGTHS = /* @__PURE__ */ new Set([20, 22, 26, 30, 34]);
  function trackingStatus(method, raw) {
    const clean = String(raw || "").replace(/[\s-]+/g, "").toUpperCase();
    if (!clean) return { text: `Enter ${method} Tracking #`, valid: false, error: false };
    if (/[^A-Z0-9]/.test(clean)) return { text: "Invalid Characters", valid: false, error: true };
    if (/^[A-Z]+$/.test(clean)) return { text: "Must Contain Digits", valid: false, error: true };
    if (method === "USPS") {
      if (USPS_S10.test(clean)) return { text: "USPS · Valid S10", valid: true, error: false };
      if (/[A-Z]/.test(clean)) return { text: "USPS Must Be Digits or S10 Format", valid: false, error: true };
      if (clean.length < 20) return { text: `Too Short for USPS (${clean.length}/20–22 Digits)`, valid: false, error: true };
      if (clean.length > 34) return { text: `Too Long for USPS (${clean.length} Digits)`, valid: false, error: true };
      if (USPS_DIGIT_LENGTHS.has(clean.length)) return { text: `USPS · ${clean.length} Digits Valid`, valid: true, error: false };
      return { text: `Unexpected USPS Length (${clean.length} Digits)`, valid: false, error: true };
    }
    if (clean.length < 12) return { text: `Too Short (${clean.length} Chars, Min 12)`, valid: false, error: true };
    if (clean.length > 34) return { text: `Too Long (${clean.length} Chars, Max 34)`, valid: false, error: true };
    if (USPS_S10.test(clean)) return { text: "Global Post · Valid S10", valid: true, error: false };
    if (/^GP[A-Z0-9]{10,20}$/.test(clean)) return { text: "Global Post · Valid", valid: true, error: false };
    if (/^\d{20,22}$/.test(clean)) return { text: `Global Post · ${clean.length} Digits Valid`, valid: true, error: false };
    return { text: "Global Post · Valid Format", valid: true, error: false };
  }
  function addressBox(doc, className, title, party) {
    return el(doc, "div", { className: `sctk-slip-party ${className}` }, [
      el(doc, "h3", { textContent: title }),
      el(doc, "div", { className: "sctk-slip-address" }, party.address.map((text) => line(doc, text))),
      line(doc, `Member: ${party.user}`, "sctk-slip-member")
    ]);
  }
  function itemSection(doc, className, title, items, { interactive = false } = {}) {
    const total = items.reduce((sum, item) => sum + item.qty, 0);
    const checkboxes = [];
    const headerRow = el(doc, "tr", {}, ["✓", "#", "Qty", "Sport", "Card", "Notes"].map((label) => el(doc, "th", { textContent: label })));
    const bodyRows = items.map((item, index) => {
      const checkCell = el(doc, "td", { className: "sctk-slip-check-cell" });
      if (interactive) {
        const box = el(doc, "input", {
          type: "checkbox",
          className: "sctk-slip-check",
          ariaLabel: `Confirm ${item.description}`
        });
        checkboxes.push(box);
        checkCell.appendChild(box);
      } else {
        checkCell.textContent = "☐";
      }
      return el(doc, "tr", {}, [
        checkCell,
        el(doc, "td", { className: "sctk-slip-num", textContent: String(index + 1) }),
        el(doc, "td", { className: "sctk-slip-num", textContent: String(item.qty) }),
        el(doc, "td", { textContent: item.sport }),
        el(doc, "td", { textContent: item.description }),
        el(doc, "td", { className: "sctk-slip-notes", textContent: item.notes })
      ]);
    });
    const table = el(doc, "table", {}, [
      el(doc, "thead", {}, [headerRow]),
      el(doc, "tbody", {}, bodyRows)
    ]);
    const countBadge = el(doc, "span", {
      className: "sctk-slip-count-badge",
      textContent: `${items.length} ${items.length === 1 ? "Item" : "Items"} · ${total} ${total === 1 ? "Card" : "Cards"}`
    });
    const section = el(doc, "section", { className }, [
      el(doc, "div", { className: "sctk-slip-section-head" }, [
        el(doc, "h3", { textContent: title }),
        countBadge
      ]),
      items.length ? table : line(doc, "No Cards Listed."),
      line(doc, `Line Items: ${items.length} · Total Cards: ${total}`, "sctk-slip-total")
    ]);
    return { section, checkboxes };
  }
  function buildToggle(doc, id, labelText, helperText) {
    const input = el(doc, "input", { type: "checkbox", id, className: "sctk-slip-toggle-input" });
    const track = el(doc, "span", { className: "sctk-slip-toggle-track" }, [
      el(doc, "span", { className: "sctk-slip-toggle-thumb" })
    ]);
    const wrapper = el(doc, "label", { className: "sctk-slip-toggle", htmlFor: id }, [
      input,
      track,
      el(doc, "span", { className: "sctk-slip-toggle-text" }, [
        el(doc, "span", { className: "sctk-slip-toggle-label", textContent: labelText }),
        el(doc, "span", { className: "sctk-slip-toggle-helper", textContent: helperText })
      ])
    ]);
    return { wrapper, input };
  }
  function openPackingSlip(doc, slip, opener) {
    doc.getElementById("sctk-slip-overlay")?.remove();
    let selectedMethod = "";
    const initialDate = todayIso();
    const wordmark = el(doc, "span", { className: "sctk-slip-wordmark", textContent: "SCToolkit" });
    const modalTitle = el(doc, "span", {
      className: "sctk-slip-bar-title",
      textContent: `Packing Slip — #${slip.transactionId}`
    });
    const print = el(doc, "button", {
      type: "button",
      id: "sctk-slip-print",
      className: "sctk-btn sctk-slip-btn-print",
      textContent: "Print"
    });
    const cancel = el(doc, "button", {
      type: "button",
      id: "sctk-slip-cancel",
      className: "sctk-btn sctk-slip-btn-cancel",
      textContent: "Cancel"
    });
    const confirmedToggle = buildToggle(doc, "sctk-slip-confirm-all", "Confirmed Checks", "Check All Enclosed");
    const sentOnlyToggle = buildToggle(doc, "sctk-slip-sent-only", "Show Only Sent", "Hide In Exchange");
    const methodButtons = SHIP_METHODS.map((method) => el(doc, "button", {
      type: "button",
      className: "sctk-slip-method-btn",
      textContent: method
    }));
    methodButtons.forEach((btn, i) => {
      btn.dataset.method = SHIP_METHODS[i];
      btn.setAttribute("aria-pressed", "false");
    });
    const methodGroup = el(doc, "div", {
      id: "sctk-slip-ship-method",
      className: "sctk-slip-method-group",
      role: "group"
    }, methodButtons);
    methodGroup.setAttribute("aria-label", "Ship Method");
    const methodField = el(doc, "div", { className: "sctk-slip-field" }, [
      el(doc, "span", { className: "sctk-slip-field-label" }, [
        doc.createTextNode("Ship Method "),
        el(doc, "span", { className: "sctk-slip-required", textContent: "*" })
      ]),
      methodGroup
    ]);
    const trackingInput = el(doc, "input", {
      type: "text",
      id: "sctk-slip-tracking-input",
      className: "sctk-slip-input sctk-slip-tracking-input",
      placeholder: "Enter Tracking Number",
      autocomplete: "off"
    });
    trackingInput.setAttribute("aria-label", "Tracking Number");
    const clearTrackingBtn = el(doc, "button", {
      type: "button",
      id: "sctk-slip-tracking-clear",
      className: "sctk-slip-tracking-clear",
      textContent: "×",
      title: "Clear Tracking Number"
    });
    clearTrackingBtn.setAttribute("aria-label", "Clear Tracking Number");
    const trackingHint = el(doc, "span", { id: "sctk-slip-tracking-hint", className: "sctk-slip-tracking-hint" });
    const trackingField = el(doc, "div", { id: "sctk-slip-tracking-field", className: "sctk-slip-field sctk-slip-tracking-field", hidden: true }, [
      el(doc, "span", { className: "sctk-slip-field-label", textContent: "Tracking Number" }),
      el(doc, "div", { className: "sctk-slip-tracking-wrap" }, [trackingInput, clearTrackingBtn]),
      trackingHint
    ]);
    const shipDateInput = el(doc, "input", {
      type: "date",
      id: "sctk-slip-ship-date",
      className: "sctk-slip-input sctk-slip-date-input",
      value: initialDate
    });
    shipDateInput.setAttribute("aria-label", "Ship Date");
    const dateField = el(doc, "div", { className: "sctk-slip-field" }, [
      el(doc, "label", { className: "sctk-slip-field-label", htmlFor: "sctk-slip-ship-date", textContent: "Ship Date" }),
      shipDateInput
    ]);
    const controls = el(doc, "div", { className: "sctk-slip-controls" }, [
      el(doc, "div", { className: "sctk-slip-controls-top" }, [
        el(doc, "div", { className: "sctk-slip-controls-left" }, [wordmark, modalTitle]),
        el(doc, "div", { className: "sctk-slip-actions" }, [print, cancel])
      ]),
      el(doc, "div", { className: "sctk-slip-controls-row" }, [
        el(doc, "div", { className: "sctk-slip-toggles" }, [confirmedToggle.wrapper, sentOnlyToggle.wrapper]),
        dateField
      ]),
      el(doc, "div", { className: "sctk-slip-controls-row sctk-slip-shipping-row" }, [
        methodField,
        trackingField
      ])
    ]);
    const meta = [
      ["Transaction #", slip.transactionId],
      ["Type", slip.type],
      ["Accepted", formatAcceptedDate(slip.accepted)],
      ["Printed", (/* @__PURE__ */ new Date()).toLocaleDateString()]
    ].filter(([, value]) => value);
    const sendingSection = itemSection(
      doc,
      "sctk-slip-sending",
      `Enclosed in This Package: ${slip.to.user} Receives`,
      slip.sending,
      { interactive: true }
    );
    const receivingSection = itemSection(
      doc,
      "sctk-slip-receiving",
      `In Exchange: ${slip.from.user} Receives`,
      slip.receiving
    );
    const footerShipMethodVal = el(doc, "span", { id: "sctk-slip-footer-method", className: "sctk-slip-footer-val", textContent: "—" });
    const footerShipDateVal = el(doc, "span", { id: "sctk-slip-footer-date", className: "sctk-slip-footer-val", textContent: formatIsoDate(initialDate) || "—" });
    const footerTrackingVal = el(doc, "span", { id: "sctk-slip-footer-tracking", className: "sctk-slip-footer-val" });
    const footerTrackingLine = el(doc, "div", { id: "sctk-slip-footer-tracking-line", className: "sctk-slip-footer-meta-item", hidden: true }, [
      doc.createTextNode("Tracking #: "),
      footerTrackingVal
    ]);
    const qrFrame = el(doc, "div", { id: "sctk-slip-qr-frame", className: "sctk-slip-qr-frame" });
    const qrBlock = el(doc, "div", { id: "sctk-slip-footer-qr", className: "sctk-slip-qr", hidden: true }, [
      qrFrame,
      el(doc, "span", { className: "sctk-slip-qr-caption", textContent: "Scan to Track" })
    ]);
    const footer = el(doc, "footer", { className: "sctk-slip-footer" }, [
      el(doc, "div", { className: "sctk-slip-footer-text" }, [
        el(doc, "div", { className: "sctk-slip-footer-meta" }, [
          el(doc, "div", { className: "sctk-slip-footer-meta-item" }, [
            doc.createTextNode("Ship Method: "),
            footerShipMethodVal
          ]),
          el(doc, "div", { className: "sctk-slip-footer-meta-item" }, [
            doc.createTextNode("Date Shipped: "),
            footerShipDateVal
          ]),
          footerTrackingLine
        ]),
        line(doc, `When the package arrives, please update transaction #${slip.transactionId} on ${PLATFORM_NAME}. Thank you for the trade!`, "sctk-slip-footer-note")
      ]),
      qrBlock
    ]);
    const metaCells = meta.flatMap(([label, value]) => [
      el(doc, "span", { className: "sctk-slip-meta-label", textContent: `${label}:` }),
      el(doc, "span", { className: "sctk-slip-meta-value", textContent: value })
    ]);
    const logoImg = el(doc, "img", {
      className: "sctk-slip-logo",
      src: TCDB_LOGO_BW_DATA_URI,
      alt: ""
    });
    logoImg.setAttribute("aria-hidden", "true");
    const sheet = el(doc, "div", { className: "sctk-slip-sheet" }, [
      el(doc, "header", { className: "sctk-slip-header" }, [
        el(doc, "div", { className: "sctk-slip-brand-wrap" }, [
          el(doc, "div", { className: "sctk-slip-brand" }, [
            logoImg,
            el(doc, "span", { className: "sctk-slip-sr-only", textContent: PLATFORM_NAME })
          ]),
          line(doc, "www.tcdb.com", "sctk-slip-url")
        ]),
        el(doc, "div", { className: "sctk-slip-meta" }, [
          el(doc, "h2", { id: "sctk-slip-title", textContent: "Packing Slip" }),
          el(doc, "div", { className: "sctk-slip-meta-grid" }, metaCells)
        ])
      ]),
      el(doc, "div", { className: "sctk-slip-parties" }, [
        addressBox(doc, "sctk-slip-from", "Ship From", slip.from),
        addressBox(doc, "sctk-slip-to", "Ship To", slip.to)
      ]),
      sendingSection.section,
      receivingSection.section,
      footer
    ]);
    const dialog = el(doc, "div", { className: "sctk-slip-dialog" }, [controls, sheet]);
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "sctk-slip-title");
    const overlay = el(doc, "div", { id: "sctk-slip-overlay" }, [dialog]);
    const syncTracking = () => {
      const showInput = tracksMethod(selectedMethod);
      trackingField.hidden = !showInput;
      const raw = trackingInput.value.trim();
      const hasTracking = showInput && raw.length > 0;
      if (showInput) {
        const status = trackingStatus(selectedMethod, raw);
        trackingHint.textContent = status.text;
        trackingHint.classList.toggle("is-valid", status.valid);
        trackingHint.classList.toggle("is-error", status.error);
        trackingInput.classList.toggle("is-error", status.error);
        clearTrackingBtn.hidden = raw.length === 0;
      } else {
        trackingInput.classList.remove("is-error");
        trackingHint.classList.remove("is-error", "is-valid");
      }
      footerTrackingLine.hidden = !hasTracking;
      footerTrackingVal.textContent = hasTracking ? raw : "";
      qrFrame.textContent = "";
      if (hasTracking) {
        const svg = renderQrSvg(doc, trackingUrl(selectedMethod, raw));
        if (svg) qrFrame.appendChild(svg);
        qrBlock.hidden = !svg;
      } else {
        qrBlock.hidden = true;
      }
    };
    methodButtons.forEach((btn) => {
      btn.addEventListener("click", () => {
        selectedMethod = btn.dataset.method;
        methodGroup.classList.remove("is-error");
        methodButtons.forEach((other) => {
          const active = other === btn;
          other.classList.toggle("is-active", active);
          other.setAttribute("aria-pressed", active ? "true" : "false");
        });
        footerShipMethodVal.textContent = selectedMethod;
        syncTracking();
      });
    });
    trackingInput.addEventListener("input", syncTracking);
    clearTrackingBtn.addEventListener("click", () => {
      trackingInput.value = "";
      syncTracking();
      trackingInput.focus();
    });
    shipDateInput.addEventListener("input", () => {
      footerShipDateVal.textContent = formatIsoDate(shipDateInput.value) || "—";
    });
    confirmedToggle.input.addEventListener("change", () => {
      const checked = confirmedToggle.input.checked;
      sendingSection.checkboxes.forEach((box) => {
        box.checked = checked;
      });
    });
    sendingSection.checkboxes.forEach((box) => {
      box.addEventListener("change", () => {
        confirmedToggle.input.checked = sendingSection.checkboxes.length > 0 && sendingSection.checkboxes.every((b) => b.checked);
      });
    });
    sentOnlyToggle.input.addEventListener("change", () => {
      receivingSection.section.hidden = sentOnlyToggle.input.checked;
    });
    const close = () => {
      overlay.remove();
      doc.body.classList.remove("sctk-slip-open");
      doc.removeEventListener("keydown", onKey);
      opener?.focus();
    };
    function onKey(event) {
      if (event.key === "Escape") close();
    }
    print.addEventListener("click", () => {
      if (!selectedMethod) {
        methodGroup.classList.add("is-error");
        showToast({ message: "Please select a Ship Method before printing.", variant: "error" });
        methodButtons[0]?.focus();
        return;
      }
      doc.defaultView.print();
    });
    cancel.addEventListener("click", close);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    doc.addEventListener("keydown", onKey);
    doc.body.classList.add("sctk-slip-open");
    doc.body.appendChild(overlay);
    methodButtons[0]?.focus();
  }
  function cannotGenerate(reason) {
    Log(`Transaction Enhancer: packing slip not generated — ${reason}`, "warn");
    showToast({ message: `Cannot generate packing slip: ${reason}`, variant: "error" });
  }
  function isOverview(doc) {
    const mode = transactionMode(doc);
    if (mode && mode !== "viewdetails" && !doc.querySelector("#accordionPanels")) return false;
    return !!doc.querySelector('#accordionPanels, a[name="Actions"]');
  }
  function headerCell(doc) {
    const heading = Array.from(doc.querySelectorAll("h1.site")).find((h) => /^transactions/i.test(collapse(h.textContent)));
    if (!heading) return null;
    const row = heading.closest("tr");
    if (!row) return heading.parentElement;
    if (row.cells.length > 1) return row.cells[row.cells.length - 1];
    return row.appendChild(el(doc, "td", { align: "right" }));
  }
  function evaluatePackingSlipState(doc) {
    if (!isOverview(doc) || !resolveTransactionId(doc)) return;
    const cell = headerCell(doc);
    if (!cell) {
      Log("Transaction Enhancer: Transactions header line not found.", "warn");
      return;
    }
    let button = doc.getElementById("sctk-packing-slip-btn");
    if (!button) {
      button = el(doc, "button", {
        type: "button",
        id: "sctk-packing-slip-btn",
        // The site's own classes, so it matches the neighbouring Options button.
        className: "btn btn-sm btn-primary",
        textContent: "Generate Packing Slip"
      });
      button.addEventListener("click", () => {
        const slip = collectPackingSlip(doc);
        if (slip.missing) {
          cannotGenerate(`${slip.missing} could not be found on this page.`);
          return;
        }
        openPackingSlip(doc, slip, button);
      });
      cell.append(button);
    }
    const blocked = !hasMailingInfo(doc);
    button.disabled = blocked;
    button.setAttribute("aria-disabled", String(blocked));
    button.title = blocked ? "The packing slip unlocks when this transaction shows Mailing Info." : "Preview and print a packing slip for the items you are sending";
  }
  function resolvePartnerUsername(doc) {
    const me = signedInUser(doc).toLowerCase();
    const sendingSide = Array.from(doc.querySelectorAll("strong")).map((strong) => collapse(strong.textContent).match(/^(.+?) sending:$/i)?.[1]).find((user) => user && (!me || user.toLowerCase() !== me));
    if (sendingSide) return sendingSide;
    for (const anchor of doc.querySelectorAll('a[href*="/MemberFeedback.cfm/"]')) {
      if (anchor.closest(".modal")) continue;
      const match = anchor.getAttribute("href")?.match(/\/MemberFeedback\.cfm\/([^/?#]+)/i);
      if (!match) continue;
      const user = decodeURIComponent(match[1]);
      if (user && (!me || user.toLowerCase() !== me)) return user;
    }
    return null;
  }
  function evaluateFeedbackControl(doc) {
    if (!isOverview(doc) || !resolveTransactionId(doc)) return;
    const existing = doc.getElementById("sctk-give-feedback-btn");
    if (!hasMailingInfo(doc)) {
      existing?.remove();
      return;
    }
    if (existing) return;
    const cell = headerCell(doc);
    if (!cell) {
      Log("Transaction Enhancer: Transactions header line not found.", "warn");
      return;
    }
    const button = el(doc, "button", {
      type: "button",
      id: "sctk-give-feedback-btn",
      className: "btn btn-sm btn-primary",
      textContent: "Give Feedback",
      title: "Open Member Feedback for your trade partner in a background tab"
    });
    button.addEventListener("click", () => {
      const username = resolvePartnerUsername(doc);
      if (!username) {
        Log("Transaction Enhancer: partner username not found for feedback.", "warn");
        showToast({ message: "Cannot open feedback: partner username not found.", variant: "error" });
        return;
      }
      Utils.openInTab(`https://www.tcdb.com/MemberFeedback.cfm/${encodeURIComponent(username)}?MODE=ADD`, true);
    });
    cell.append(" ", button);
  }
  function pickPositiveFeedbackMessage(messages = Config.global.positiveFeedbackMessages) {
    const configured = Array.isArray(messages) ? messages.map((m) => String(m || "").trim()).filter(Boolean) : [];
    const pool = configured.length > 0 ? configured : DEFAULT_CONFIG.global.positiveFeedbackMessages;
    return pool[Math.floor(Math.random() * pool.length)];
  }
  function draftPositiveFeedback(doc, messages = Config.global.positiveFeedbackMessages) {
    if (transactionMode(doc) !== "add") return false;
    const positiveRadio = doc.getElementById("ratingPositive");
    const commentBox = doc.querySelector('textarea[name="Comment"]');
    if (!positiveRadio || !commentBox) return false;
    if (doc.querySelector('input[name="Rating"]:checked') || commentBox.value.trim().length > 0) {
      return false;
    }
    positiveRadio.click();
    if (!positiveRadio.checked) positiveRadio.checked = true;
    const submitBtn = doc.getElementById("submit_button");
    if (submitBtn) submitBtn.disabled = false;
    commentBox.value = pickPositiveFeedbackMessage(messages);
    const EventCtor = doc.defaultView?.Event || Event;
    commentBox.dispatchEvent(new EventCtor("input", { bubbles: true }));
    return true;
  }
  function sessionStore() {
    try {
      return window.sessionStorage;
    } catch (error) {
      Log(`Transaction Enhancer: sessionStorage unavailable: ${error.message}`, "warn");
      return null;
    }
  }
  function readRecord(storage, key) {
    try {
      const record = JSON.parse(storage.getItem(key));
      return record && Array.isArray(record.cardIds) && Array.isArray(record.cardLabels) ? record : null;
    } catch {
      return null;
    }
  }
  function loadConflicts(txId, storage = sessionStore(), now = Date.now()) {
    if (!storage) return null;
    if (txId) return readRecord(storage, KEY_PREFIX + txId);
    const latest = readRecord(storage, LATEST_KEY);
    return latest && now - latest.timestamp <= CONFLICT_TTL_MS ? latest : null;
  }
  function captureTransactionWarnings(doc, txId, storage = sessionStore(), now = Date.now()) {
    if (!storage || !txId || !isOverview(doc)) return null;
    const anchors = Array.from(doc.querySelectorAll(".alert.alert-warning")).filter((alert) => collapse(alert.textContent).toLowerCase().includes(WARNING_TEXT)).flatMap((alert) => Array.from(alert.querySelectorAll(CARD_LINK))).filter((a) => !a.closest(".modal"));
    try {
      if (anchors.length === 0) {
        storage.removeItem(KEY_PREFIX + txId);
        if (readRecord(storage, LATEST_KEY)?.transactionId === txId) storage.removeItem(LATEST_KEY);
        return null;
      }
      const record = {
        transactionId: txId,
        timestamp: now,
        cardIds: [...new Set(anchors.map((a) => cardIdFromHref(a.getAttribute("href"))).filter(Boolean))],
        cardLabels: [...new Set(anchors.map(cardLabel).filter(Boolean))]
      };
      storage.setItem(KEY_PREFIX + txId, JSON.stringify(record));
      storage.setItem(LATEST_KEY, JSON.stringify(record));
      return record;
    } catch (error) {
      Log(`Transaction Enhancer: could not store conflicts: ${error.message}`, "warn");
      return null;
    }
  }
  function matcher(record) {
    const ids = new Set(record.cardIds);
    const labels = new Set(record.cardLabels.map(normalizeCardText));
    return (cardId, text) => cardId ? ids.has(cardId) : labels.has(normalizeCardText(text));
  }
  function flagRow(doc, row, badgeText, host = row) {
    if (row.classList.contains("sctk-tx-conflict-row")) return;
    row.classList.add("sctk-tx-conflict-row");
    host.appendChild(el(doc, "span", { className: "sctk-tx-conflict-badge", textContent: badgeText }));
  }
  function highlightEditItems(doc, txId, storage = sessionStore(), now = Date.now()) {
    const record = loadConflicts(txId, storage, now);
    if (!record) return 0;
    const matches = matcher(record);
    const rows = new Set(doc.querySelectorAll("ol > li"));
    doc.querySelectorAll(CARD_LINK).forEach((a) => {
      if (a.closest(".alert, .modal, #sctk-toolbar")) return;
      const row = a.closest("li, tr");
      if (row) rows.add(row);
    });
    let count = 0;
    rows.forEach((row) => {
      const anchor = row.querySelector(CARD_LINK);
      const cardId = anchor ? cardIdFromHref(anchor.getAttribute("href")) : null;
      const text = anchor ? cardLabel(anchor) : row.textContent.replace(/\[In Other Trade\]$/, "");
      if (!matches(cardId, text)) return;
      flagRow(doc, row, "[In Other Trade]", anchor?.closest("td") || row);
      count++;
    });
    return count;
  }
  function addSelectAllButton(doc, form, rows) {
    if (doc.getElementById("sctk-tx-select-conflicts")) return;
    const button = el(doc, "button", {
      type: "button",
      id: "sctk-tx-select-conflicts",
      className: "sctk-btn",
      textContent: `Select All Conflicted (${rows.length})`
    });
    button.addEventListener("click", () => {
      rows.forEach(({ box }) => {
        if (!box.checked) box.click();
      });
    });
    const prompt = Array.from(doc.querySelectorAll("strong")).find((s) => /^select the item\(s\) you'd like to remove/i.test(collapse(s.textContent)));
    if (prompt) prompt.after(" ", button);
    else form.before(button);
  }
  function highlightRemoveItems(doc, storage = sessionStore(), now = Date.now()) {
    const record = loadConflicts(resolveTransactionId(doc), storage, now);
    if (!record) return 0;
    const matches = matcher(record);
    const flagged = [];
    doc.querySelectorAll('form[name="form1"] input[type="checkbox"]').forEach((box) => {
      const row = box.closest(".selectable-item, label, li, tr") || box.parentElement;
      const anchor = row.querySelector(CARD_LINK);
      const cardId = row.getAttribute("data-value")?.match(/^(\d+)/)?.[1] || anchor && cardIdFromHref(anchor.getAttribute("href")) || box.getAttribute("value")?.match(/^(\d+)/)?.[1] || null;
      const textNode = row.querySelector(".item-text") || anchor || row;
      const text = textNode.textContent.replace(/\[Conflict\]$/, "");
      if (!matches(cardId, text)) return;
      flagRow(doc, row, "[Conflict]");
      flagged.push({ row, box });
    });
    if (flagged.length > 0) addSelectAllButton(doc, flagged[0].box.closest("form"), flagged);
    return flagged.length;
  }
  var COUNTRY_CACHE_KEY = "sctk_member_country_v1";
  var COUNTRY_CACHE_TTL_MS = 7 * 24 * 60 * 60 * 1e3;
  var COUNTRY_CACHE_MAX_ENTRIES = 500;
  var COUNTRY_STATUS = Object.freeze({ US: "us", FOREIGN: "foreign", UNKNOWN: "unknown" });
  var UNKNOWN_REASON = Object.freeze({
    NONE_LISTED: "Country unknown: this member’s profile lists no country.",
    LOOKUP_FAILED: "Country unknown: this member’s profile could not be loaded."
  });
  var TRANSACTION_LIST = "table.table.table-sm.table-striped.table-hover";
  var PROFILE_LINK = 'a[href*="/Profile.cfm/"]';
  var FLAG_SRC = /^(?:https:\/\/www\.tcdb\.com)?\/Images\/Flags\/[\w./-]+\.png$/i;
  var US_NAME = "united states";
  var US_FLAG_SRC = "/Images/Flags/32/US-United-States-Flag-icon.png";
  function profileHandle(anchor) {
    const raw = anchor?.getAttribute("href")?.match(/\/Profile\.cfm\/([^/?#]+)/i)?.[1];
    if (!raw) return null;
    let handle = raw;
    try {
      handle = decodeURIComponent(raw);
    } catch {
    }
    return collapse(handle) || null;
  }
  function findProposedPartners(doc) {
    const partners = /* @__PURE__ */ new Map();
    const me = signedInUser(doc).toLowerCase();
    if (!me) {
      Log("Transaction Enhancer: signed-in member not found; partner countries not checked.", "warn");
      return partners;
    }
    doc.querySelectorAll(TRANSACTION_LIST).forEach((table) => {
      Array.from(table.rows).forEach((row) => {
        row.querySelectorAll(PROFILE_LINK).forEach((anchor) => {
          const handle = profileHandle(anchor);
          const key = handle?.toLowerCase();
          if (!key || key === me) return;
          if (!partners.has(key)) partners.set(key, { handle, anchors: [] });
          partners.get(key).anchors.push(anchor);
        });
      });
    });
    return partners;
  }
  function parseMemberCountry(doc) {
    const locationRow = Array.from(doc.querySelectorAll("tr")).find((tr) => collapse(tr.querySelector("strong")?.textContent) === "Location:");
    const flag = locationRow?.querySelector('img[src*="/Images/Flags/"]');
    if (!flag) return { status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.NONE_LISTED };
    const src = flag.getAttribute("src") || "";
    const flagSrc = FLAG_SRC.test(src) ? src.replace(/^https:\/\/www\.tcdb\.com/i, "") : null;
    const code = (src.match(/\/([A-Za-z]{2})-[^/]*$/)?.[1] || "").toUpperCase();
    const name = collapse(flag.getAttribute("title") || flag.getAttribute("alt"));
    if (code === "US" || name.toLowerCase() === US_NAME) return { status: COUNTRY_STATUS.US, code: "US", name: name || "United States", flagSrc: flagSrc || US_FLAG_SRC };
    if (!code && !name) return { status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.NONE_LISTED };
    return { status: COUNTRY_STATUS.FOREIGN, code, name: name || code, flagSrc };
  }
  function localStore() {
    try {
      return window.localStorage;
    } catch (error) {
      Log(`Transaction Enhancer: localStorage unavailable: ${error.message}`, "warn");
      return null;
    }
  }
  function readCountryCache(storage = localStore(), now = Date.now()) {
    if (!storage) return {};
    try {
      const stored = JSON.parse(storage.getItem(COUNTRY_CACHE_KEY));
      if (!stored || typeof stored !== "object" || Array.isArray(stored)) return {};
      const fresh = {};
      Object.entries(stored).forEach(([key, entry]) => {
        if (entry && Object.values(COUNTRY_STATUS).includes(entry.status) && now - entry.at < COUNTRY_CACHE_TTL_MS) {
          fresh[key] = entry;
        }
      });
      return fresh;
    } catch {
      return {};
    }
  }
  function writeCountryCache(cache2, storage = localStore()) {
    if (!storage) return;
    const kept = Object.entries(cache2).sort(([, a], [, b]) => b.at - a.at).slice(0, COUNTRY_CACHE_MAX_ENTRIES);
    try {
      storage.setItem(COUNTRY_CACHE_KEY, JSON.stringify(Object.fromEntries(kept)));
    } catch (error) {
      Log(`Transaction Enhancer: could not store partner countries: ${error.message}`, "warn");
    }
  }
  function markPartner(doc, anchor, result) {
    if (anchor.dataset.sctkCountry) return;
    anchor.dataset.sctkCountry = result.status;
    const row = anchor.closest("tr");
    let marker;
    if (result.status === COUNTRY_STATUS.US) {
      const label = result.name || "United States";
      marker = el(doc, "img", {
        className: "sctk-tx-country-flag",
        src: result.flagSrc || US_FLAG_SRC,
        alt: label,
        title: label,
        width: 20,
        height: 20
      });
      anchor.after(marker);
      return;
    }
    if (result.status === COUNTRY_STATUS.FOREIGN && result.flagSrc) {
      marker = el(doc, "img", {
        className: "sctk-tx-country-flag",
        src: result.flagSrc,
        alt: result.name,
        title: result.name,
        width: 20,
        height: 20
      });
    } else {
      const label = result.status === COUNTRY_STATUS.FOREIGN ? result.name : result.reason || UNKNOWN_REASON.NONE_LISTED;
      marker = el(doc, "span", { className: "sctk-tx-country-icon", title: label });
      marker.setAttribute("role", "img");
      marker.setAttribute("aria-label", label);
      marker.innerHTML = icon("flag");
    }
    anchor.after(marker);
    if (row) {
      row.classList.add(result.status === COUNTRY_STATUS.FOREIGN ? "sctk-tx-country-foreign" : "sctk-tx-country-unknown");
    }
  }
  async function lookUpCountry(doc, handle, index, fetchPage) {
    const url = `/Profile.cfm/${encodeURIComponent(handle)}`;
    const response = await fetchPage(url, index);
    const html = await response.text();
    const marker = detectBlock(html);
    if (marker) throw new BlockedError(`Challenge page received instead of ${handle}'s profile (matched '${marker}').`);
    const Parser = doc.defaultView?.DOMParser || DOMParser;
    return parseMemberCountry(new Parser().parseFromString(html, "text/html"));
  }
  function logCountrySummary(tabLabel, summary) {
    const parts = [`${summary.us} US`, `${summary.foreign} Non-US`];
    if (summary.unknown > 0) parts.push(`${summary.unknown} Unknown`);
    Log(`${tabLabel}: ${parts.join(", ")} flagged`, "info", "client");
  }
  async function flagProposedPartners(doc, {
    storage = localStore(),
    fetchPage = fetchPageWithRetry,
    now = Date.now,
    cooldownMinutes = cooldownRemainingMinutes,
    tabLabel = Routes.isTransactionOffers() ? "Offers" : "Proposed"
  } = {}) {
    const partners = findProposedPartners(doc);
    const summary = { partners: partners.size, fetched: 0, cached: 0, stopped: false, us: 0, foreign: 0, unknown: 0 };
    const tally = (status) => {
      if (status === COUNTRY_STATUS.US) summary.us++;
      else if (status === COUNTRY_STATUS.FOREIGN) summary.foreign++;
      else summary.unknown++;
    };
    if (partners.size === 0) {
      logCountrySummary(tabLabel, summary);
      return summary;
    }
    const cache2 = readCountryCache(storage, now());
    const pending = [];
    partners.forEach((partner, key) => {
      const hit = cache2[key];
      if (!hit) {
        pending.push([key, partner]);
        return;
      }
      summary.cached++;
      tally(hit.status);
      partner.anchors.forEach((anchor) => markPartner(doc, anchor, hit));
    });
    if (pending.length === 0) {
      logCountrySummary(tabLabel, summary);
      return summary;
    }
    const remaining = cooldownMinutes();
    if (remaining > 0) {
      Log(`Transaction Enhancer: partner country lookups skipped, cooldown active (${remaining} min remaining).`, "warn", "client");
      summary.stopped = true;
      logCountrySummary(tabLabel, summary);
      return summary;
    }
    for (const [key, partner] of pending) {
      let result;
      try {
        result = await lookUpCountry(doc, partner.handle, summary.fetched + 1, fetchPage);
        summary.fetched++;
        cache2[key] = { ...result, at: now() };
        writeCountryCache(cache2, storage);
      } catch (error) {
        if (error instanceof BlockedError) {
          recordBlock(error.message, `/Profile.cfm/${encodeURIComponent(partner.handle)}`);
          showToast({ message: "TCDB refused a profile lookup, so partner country checks stopped.", variant: "warn" });
          summary.stopped = true;
          break;
        }
        Log(`Transaction Enhancer: country lookup failed for ${partner.handle}: ${error.message}`, "warn", "server");
        result = { status: COUNTRY_STATUS.UNKNOWN, reason: UNKNOWN_REASON.LOOKUP_FAILED };
      }
      tally(result.status);
      partner.anchors.forEach((anchor) => markPartner(doc, anchor, result));
    }
    logCountrySummary(tabLabel, summary);
    return summary;
  }
  function initTransactionEnhancer() {
    const actions = Config.modules.transactionEnhancer?.actions || {};
    const txId = resolveTransactionId(document);
    if (Routes.isMemberFeedbackAdd()) {
      if (actions.feedbackControl) draftPositiveFeedback(document);
      return;
    }
    if (Routes.isTransactionEditItems()) {
      if (actions.conflictHighlighter) highlightEditItems(document, txId);
    } else if (Routes.isTransactionRemoveItems()) {
      if (actions.conflictHighlighter) highlightRemoveItems(document);
    } else {
      if (actions.conflictHighlighter) captureTransactionWarnings(document, txId);
      if (actions.packingSlipControl) evaluatePackingSlipState(document);
      if (actions.feedbackControl) evaluateFeedbackControl(document);
      if (actions.proposedCountryFlag && (Routes.isTransactionProposed() || Routes.isTransactionOffers())) {
        const tabLabel = Routes.isTransactionOffers() ? "Offers" : "Proposed";
        flagProposedPartners(document, { tabLabel }).catch((error) => {
          Log(`Transaction Enhancer: partner country check failed: ${error.message}`, "error");
        });
      }
    }
  }

  // src/core/registry.js
  var ModuleRegistry = [
    {
      id: "inputOptimization",
      name: "Input Optimization",
      description: "Enter-to-Tab across visible number/text inputs, for keyboard-only bulk entry.",
      init: initInputOptimization,
      isAsync: false
    },
    {
      id: "checklistEnhancer",
      name: "Checklist Enhancer",
      description: "Real-time table filter bar on listing pages.",
      init: initChecklistEnhancer,
      isAsync: false,
      actionLabels: {
        realtimeFilter: "Real-Time Table Filter Bar"
      }
    },
    {
      id: "setListEnhancer",
      name: "Set List Enhancer",
      description: "Injects pin/CSV/shortcut badges next to set links on set-listing pages.",
      init: initSetListEnhancer,
      isAsync: false
    },
    {
      id: "setDropdownSearchEnhancer",
      name: "Set Dropdown Search Enhancer",
      description: "Enhances the set selection dropdown search (#setSearch) on collection pages with substring and OR condition matching.",
      init: initSetDropdownSearchEnhancer,
      isAsync: false,
      actionLabels: {
        substringSearch: "Substring & OR Condition Matching"
      }
    },
    {
      id: "addMultiplesEnhancer",
      name: "Add Multiples Enhancer",
      description: "Defaults sale-type dropdown and focuses the first zero-qty input for bulk entry.",
      init: initAddMultiplesEnhancer,
      isAsync: false
    },
    {
      id: "csvExportEngine",
      name: "CSV Export Engine",
      description: "Adds a raw-table-dump CSV export button on Collection/Player Collection/Print pages.",
      init: initCsvExportEngine,
      isAsync: false
    },
    {
      id: "paginationLoader",
      name: "Pagination Loader",
      description: "Async gate that defers CSV-export-button enablement until pagination is ready. Route pattern only excludes Add Multiples — the real gate is a DOM check for a pagination element, done inside the module itself, because it is not expressible as a URL pattern.",
      init: initPaginationLoader,
      isAsync: true
    },
    {
      id: "cardNameFormatter",
      name: "Player Quick Links",
      description: "Dynamically extracts card metadata and adds quick copy/search links (Baseball Reference, Google) via floating popover, inline buttons, or direct copy.",
      init: initCardNameFormatter,
      isAsync: false
    },
    {
      id: "collectionQuantityCounter",
      name: "Collection Quantity Counter",
      description: "Counts distinct cards with Qty >= 1, total cards, and total item quantity on For Sale/Trade and Wantlist pages.",
      init: initCollectionQuantityCounter,
      isAsync: false
    },
    {
      id: "setHierarchyExport",
      name: "Set Hierarchy Export",
      description: "Extract set hierarchies from ViewAll pages and output a CSV.",
      init: initSetHierarchyExport,
      isAsync: false
    },
    {
      id: "collectionDefaulter",
      name: "Collection Defaulter",
      description: "Automatically selects a preferred Collection on the ViewCollection (Add / Update) page.",
      init: initCollectionDefaulter,
      isAsync: false
    },
    {
      id: "quickAddGridEnhancer",
      name: "Quick Add Grid Enhancer",
      description: "Injects styled inline quantity inputs and quick-add buttons across Collection, Wantlist, and For Sale/Trade views.",
      init: initQuickAddGridEnhancer,
      isAsync: false
    },
    {
      id: "collectionAddCardNumberEnhancer",
      name: "Collection Add Card Number Enhancer",
      description: "Supports multi-card additions with default sale option, collection mismatch warnings, card counter, and input validation on CollectionAddCardNumber.cfm.",
      init: initCollectionAddCardNumberEnhancer,
      isAsync: false,
      actionLabels: {
        defaultAddToSale: "Default Add To Dropdown to For Sale/Trade",
        collectionWarning: "Preferred Collection Mismatch Warning",
        liveCounter: "Live Card Counter",
        validateInput: "Input Validation on Submit"
      }
    },
    {
      id: "transactionEnhancer",
      name: "Transaction Enhancer",
      description: "Packing slip and Give Feedback button (when Mailing Info appears) on transaction pages, positive feedback auto-drafting on MemberFeedback, highlighting of conflicting trade items, and partner country flags on Proposed and Offers transactions.",
      init: initTransactionEnhancer,
      isAsync: false,
      actionLabels: {
        packingSlipControl: "Generate Packing Slip Button",
        feedbackControl: "Give Feedback Button & Auto-Draft",
        conflictHighlighter: "Highlight Conflicting Trade Items",
        proposedCountryFlag: "Flag Partner Country on Proposed & Offers Transactions"
      }
    }
  ];
  function resolveModules(url = window.location.href) {
    return ModuleRegistry.filter((mod) => {
      const cfg = Config.modules[mod.id];
      if (!cfg || !cfg.enabled) return false;
      try {
        return testUrlMatch(cfg.urlMatch, url);
      } catch (error) {
        Log(`urlMatch resolution threw for module '${mod.id}': ${error.message}`, "error");
        return false;
      }
    });
  }

  // src/core/version.js
  var APP_VERSION = "0.4.0-beta";
  function getAppVersion() {
    return APP_VERSION;
  }

  // src/core/diagnostics.js
  var DiagnosticTests = {
    /**
     * Run lightweight self-tests on key runtime systems.
     *
     * @returns {Array<{ name: string, pass: boolean, detail: string }>}
     */
    run: () => {
      const results2 = [];
      try {
        const quoted = Utils.escape.csv("hello, world");
        const plain = Utils.escape.csv("plain");
        const pass = quoted === '"hello, world"' && plain === "plain";
        results2.push({
          name: "CSV Field Escaping",
          pass,
          detail: pass ? "RFC 4180 escaping operational" : `Unexpected result: ${quoted}`
        });
      } catch (err) {
        results2.push({ name: "CSV Field Escaping", pass: false, detail: err.message });
      }
      try {
        const yearFromUrl = Utils.extractYear("", "/Checklist.cfm/sid/123/2024");
        const yearFromText = Utils.extractYear("2024 Topps Chrome", "");
        const pass = yearFromUrl === "2024" && yearFromText === "2024";
        results2.push({
          name: "Year Extraction (Utils)",
          pass,
          detail: pass ? "Year parsing operational" : `Unexpected results: url=${yearFromUrl}, text=${yearFromText}`
        });
      } catch (err) {
        results2.push({ name: "Year Extraction (Utils)", pass: false, detail: err.message });
      }
      try {
        const pass = typeof Pacing.penaltyMs === "number" && typeof Pacing.lastLatencyMs === "number" && Array.isArray(Pacing.samples);
        results2.push({
          name: "Pacing State Initialization",
          pass,
          detail: pass ? `Penalty ${Pacing.penaltyMs}ms, Latency ${Pacing.lastLatencyMs}ms` : "Pacing state structure invalid"
        });
      } catch (err) {
        results2.push({ name: "Pacing State Initialization", pass: false, detail: err.message });
      }
      try {
        const pass = testUrlMatch(
          [{ pattern: "/checklist\\.cfm", exclude: false }],
          "https://www.tcdb.com/Checklist.cfm/sid/1/"
        );
        results2.push({
          name: "Route Pattern Matching",
          pass,
          detail: pass ? "Pattern resolution operational" : "URL pattern matching failed"
        });
      } catch (err) {
        results2.push({ name: "Route Pattern Matching", pass: false, detail: err.message });
      }
      try {
        const ver = getAppVersion();
        const pass = Boolean(ver && ver !== "unknown");
        results2.push({
          name: "Version Reporting",
          pass,
          detail: pass ? `SCToolkit v${ver}` : "Version string invalid"
        });
      } catch (err) {
        results2.push({ name: "Version Reporting", pass: false, detail: err.message });
      }
      try {
        const ts = formatLogTimestamp(/* @__PURE__ */ new Date(), "YYYYmmDDHHMMSS", "auto");
        const pass = Boolean(ts && /^\d{14}$/.test(ts));
        results2.push({
          name: "Log Timestamp Formatting",
          pass,
          detail: pass ? `Operational (${ts})` : `Unexpected timestamp output: ${ts}`
        });
      } catch (err) {
        results2.push({ name: "Log Timestamp Formatting", pass: false, detail: err.message });
      }
      return results2;
    }
  };

  // src/ui/settingsSections.js
  var SETTINGS_GROUPS = Object.freeze([
    { id: "toolkit", label: "Toolkit" },
    { id: "developer", label: "Developer" }
  ]);
  var SETTINGS_SECTIONS = Object.freeze([
    {
      id: "general",
      group: "toolkit",
      label: "General",
      summary: "Theme, counter position and notifications.",
      keywords: ["appearance", "dark", "light", "notification", "toast", "palette", "ctrl k", "keyboard"],
      builder: "_buildGeneralSection",
      reset: "global",
      keys: ["theme", "quantityCounterPosition"]
    },
    {
      id: "toolbar",
      group: "toolkit",
      label: "Toolbar & Badges",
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
        "hotlinks"
      ]
    },
    {
      id: "quicklinks",
      group: "toolkit",
      label: "Quick Links",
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
        "cardFormatterShowGoogle"
      ]
    },
    {
      id: "feedback",
      group: "toolkit",
      label: "Feedback",
      summary: "Random positive feedback messages drafted on MemberFeedback.",
      keywords: ["feedback", "positive", "comment", "message", "pool", "transaction", "random"],
      builder: "_buildFeedbackSection",
      reset: "global",
      keys: ["positiveFeedbackMessages"]
    },
    {
      id: "modules",
      group: "toolkit",
      label: "Modules",
      summary: "Turn features on or off and see which run on this page.",
      keywords: ["module", "feature", "enable", "disable", "active"],
      builder: "_buildModulesPane",
      reset: "modules"
    },
    {
      id: "network",
      group: "toolkit",
      label: "Network & Exports",
      summary: "Request pacing, retries and the export cache.",
      keywords: ["pacing", "preset", "polite", "balanced", "fast", "delay", "retry", "cache", "export", "throttle"],
      builder: "_buildNetworkSection",
      reset: "global"
    },
    {
      id: "backup",
      group: "toolkit",
      label: "Backup & Restore",
      summary: "Save every setting to an XML file or load one.",
      keywords: ["xml", "export", "import", "backup", "restore"],
      builder: "_buildBackupSection",
      reset: null
    },
    {
      id: "routes",
      group: "developer",
      label: "Routes",
      summary: "URL patterns that decide where each module runs.",
      keywords: ["route", "pattern", "regex", "include", "exclude", "url"],
      builder: "_buildRoutesSection",
      reset: "routes"
    },
    {
      id: "regex",
      group: "developer",
      label: "RegEx Tester",
      summary: "Try a pattern against sample text.",
      keywords: ["regex", "pattern", "test", "match"],
      builder: "_buildRegexPane",
      reset: null
    },
    {
      id: "routetest",
      group: "developer",
      label: "Route Tester",
      summary: "See which modules a URL would run.",
      keywords: ["route", "url", "match", "test"],
      builder: "_buildRouteTesterPane",
      reset: null
    },
    {
      id: "logging",
      group: "developer",
      label: "Logging",
      summary: "Console log level and timestamps.",
      keywords: ["log", "console", "debug", "timezone", "timestamp"],
      builder: "_buildLoggingSection",
      reset: "global",
      keys: ["logLevel", "timezone", "timestampFormat"]
    },
    {
      id: "perf",
      group: "developer",
      label: "Performance",
      summary: "Debounce, chunk sizes and timing.",
      keywords: ["performance", "debounce", "chunk", "delay", "timing"],
      builder: "_buildPerfSection",
      reset: "global"
    },
    {
      id: "diagnostics",
      group: "developer",
      label: "Diagnostics",
      summary: "What the toolkit sees on this page.",
      keywords: ["diagnostics", "self-test", "contract", "report", "debug"],
      builder: "_buildDiagnosticsPane",
      reset: null
    }
  ]);
  var PACING_KEYS = Object.freeze([
    "exportBaseDelayMs",
    "exportJitterMaxMs",
    "exportHierarchyMinDelayMs",
    "exportHierarchyMaxDelayMs"
  ]);
  var PACING_PRESETS = Object.freeze({
    polite: Object.freeze({ exportBaseDelayMs: 2e3, exportJitterMaxMs: 1e3, exportHierarchyMinDelayMs: 15e3, exportHierarchyMaxDelayMs: 25e3 }),
    balanced: Object.freeze({ exportBaseDelayMs: 1e3, exportJitterMaxMs: 700, exportHierarchyMinDelayMs: 1e4, exportHierarchyMaxDelayMs: 15e3 }),
    fast: Object.freeze({ exportBaseDelayMs: 600, exportJitterMaxMs: 300, exportHierarchyMinDelayMs: 6e3, exportHierarchyMaxDelayMs: 9e3 })
  });
  var PACING_PRESET_LABELS = Object.freeze({
    polite: "Polite",
    balanced: "Balanced",
    fast: "Fast",
    custom: "Custom"
  });
  function detectPacingPreset(global) {
    const match = Object.entries(PACING_PRESETS).find(
      ([, values]) => PACING_KEYS.every((key) => Number(global?.[key]) === values[key])
    );
    return match ? (
      /** @type {"polite"|"balanced"|"fast"} */
      match[0]
    ) : "custom";
  }
  function firstCustomPacingKey(global) {
    if (detectPacingPreset(global) !== "custom") return null;
    const presets = Object.values(PACING_PRESETS);
    const unmatched = PACING_KEYS.find(
      (key) => !presets.some((p) => p[key] === Number(global?.[key]))
    );
    return unmatched ?? PACING_KEYS.find((key) => Number(global?.[key]) !== PACING_PRESETS.balanced[key]) ?? PACING_KEYS[0];
  }
  var TOAST_DURATION_STEPS_MS = Object.freeze([2e3, 3e3, 4e3, 6e3, 8e3, 1e4]);
  var SESSION_KEYS = Object.freeze({
    section: "sctk.settings.section",
    devOpen: "sctk.settings.devOpen"
  });

  // src/ui/theme.js
  var THEME_ATTR = "data-sctk-theme";
  var THEMES = ["auto", "light", "dark"];
  function resolveTheme(preference, prefersDark) {
    if (preference === "light" || preference === "dark") return preference;
    return prefersDark ? "dark" : "light";
  }
  function osPrefersDark() {
    return typeof matchMedia === "function" && matchMedia("(prefers-color-scheme: dark)").matches;
  }
  function applyTheme() {
    const resolved = resolveTheme(Config.global.theme, osPrefersDark());
    document.documentElement.setAttribute(THEME_ATTR, resolved);
    return resolved;
  }
  function initTheme() {
    const resolved = applyTheme();
    Log(`Theme resolved to '${resolved}' from preference '${Config.global.theme}'.`, "debug");
    if (typeof matchMedia !== "function") return;
    matchMedia("(prefers-color-scheme: dark)").addEventListener("change", () => {
      if (Config.global.theme === "auto") applyTheme();
    });
  }

  // src/ui/settings.js
  var SEARCH_DEBOUNCE_MS = 120;
  var COPIED_LABEL_MS = 2e3;
  var SAVE_STATE_RANK = { idle: 0, live: 1, reload: 2 };
  var LIVE_KEYS = /* @__PURE__ */ new Set([
    "theme",
    "toolbarButtonDisplay",
    "pinButtonDisplay",
    "setButtonDisplay",
    "toolbarBadges",
    "setLinkBadges",
    "hotlinks",
    "logLevel",
    "timezone",
    "timestampFormat"
  ]);
  var DISPLAY_MODES = [
    { value: "icon", label: "Icon" },
    { value: "text", label: "Text" },
    { value: "both", label: "Both" }
  ];
  var CLUSTER_LABELS = { nav: "Navigate", collect: "Collection", action: "Actions" };
  var BUILTIN_HOTLINKS = /* @__PURE__ */ new Set(["top", "bottom", "search"]);
  var NO_DRAG_SELECTOR = "input, select, textarea, [contenteditable], .tk-badge-details";
  var TOKEN_HINT = "Tokens: {Year}, {SetName}, {InsertSetName}, {PlayerName}, {PlayerTeam}, {Tags}, {PR}, {CardNo}";
  function sessionGet(key) {
    try {
      return window.sessionStorage.getItem(key);
    } catch {
      return null;
    }
  }
  function sessionSet(key, value) {
    try {
      window.sessionStorage.setItem(key, value);
    } catch {
    }
  }
  function el2(tag, className, text) {
    const node = document.createElement(tag);
    if (className) node.className = className;
    if (text !== void 0) node.textContent = text;
    return node;
  }
  function formatSeconds(ms) {
    return `${Number((ms / 1e3).toFixed(2))} s`;
  }
  function clone(value) {
    return value === void 0 ? void 0 : JSON.parse(JSON.stringify(value));
  }
  function safely(label, fn) {
    try {
      fn();
    } catch (error) {
      Log(`Settings: ${label} failed: ${error.message}`, "warn");
    }
  }
  var uidCounter = 0;
  function uid(prefix) {
    uidCounter += 1;
    return `${prefix}-${uidCounter}`;
  }
  var SettingsUI = {
    overlayId: "tk-settings-overlay",
    /** Debounced writer, rebuilt whenever the debounce interval itself changes. */
    _persist: () => {
    },
    /** Whether the modal's stylesheet has been added to the page yet. */
    _stylesInjected: false,
    /** What the footer reports: idle, live (saved) or reload (saved, reload needed). */
    _saveState: "idle",
    /** Highest `applies` among changes waiting for the debounced save. */
    _pendingApplies: null,
    /** Range fields by key, so pacing presets and resets can move their sliders. */
    _rangeRefs: {},
    /** Rendered sections by id: { entry, section, body, link, count }. */
    _sections: {},
    _activeSection: null,
    _searchQuery: "",
    /** Set by the Network builder; re-reads the preset after a pacing change. */
    _pacingRefresh: null,
    init: () => {
      SettingsUI._rebuildPersist();
      window.addEventListener("pagehide", () => SettingsUI.flushSave());
      const trigger = document.createElement("button");
      trigger.id = "tk-settings-trigger";
      trigger.type = "button";
      trigger.className = "tk-scroll-btn";
      trigger.innerHTML = `${icon("gear")}<span>SETTINGS</span>`;
      trigger.title = "SCToolkit Settings";
      trigger.setAttribute("aria-label", "SCToolkit Settings");
      trigger.addEventListener("click", () => SettingsUI.open());
      const statusEl = document.getElementById("tk-status");
      if (statusEl && statusEl.parentNode) {
        statusEl.parentNode.insertBefore(trigger, statusEl);
      }
    },
    /**
     * Rebuild the debounced save.
     *
     * v2.42.0 built this once at startup, so changing the debounce slider had no
     * effect until the next page load. The footer replaces the old success
     * toast; a failed write still toasts.
     */
    _rebuildPersist: () => {
      SettingsUI._persist?.flush?.();
      SettingsUI._persist = debounce(() => {
        try {
          SettingsStore.save(Config);
        } catch (error) {
          Log(`Settings save failed: ${error.message}`, "error");
          showToast({ message: `Settings were not saved: ${error.message}`, variant: "error" });
          return;
        }
        Log("Settings saved to GM storage.", "info");
        const pending = SettingsUI._pendingApplies || "reload";
        SettingsUI._pendingApplies = null;
        if (SAVE_STATE_RANK[pending] > SAVE_STATE_RANK[SettingsUI._saveState]) {
          SettingsUI._saveState = pending;
        }
        SettingsUI._renderSaveState();
      }, Config.global.settingsSaveDebounceMs);
    },
    /** Write any pending change now instead of waiting out the debounce. */
    flushSave: () => {
      SettingsUI._persist?.flush?.();
    },
    /**
     * Record a change and schedule the save.
     *
     * @param {"live"|"reload"} [applies] reload when unknown, so the footer can
     *   only over-warn
     */
    _commit: (applies = "reload") => {
      const next = applies === "live" ? "live" : "reload";
      const current2 = SettingsUI._pendingApplies;
      if (!current2 || SAVE_STATE_RANK[next] > SAVE_STATE_RANK[current2]) {
        SettingsUI._pendingApplies = next;
      }
      SettingsUI._persist();
    },
    /** @param {string} key @returns {"live"|"reload"} */
    _appliesFor: (key) => {
      const spec = SettingsUI._fieldSpec(key);
      if (spec) return spec.applies === "live" ? "live" : "reload";
      return LIVE_KEYS.has(key) ? "live" : "reload";
    },
    /** @param {string} key */
    _fieldSpec: (key) => {
      for (const group of GLOBAL_SECTIONS) {
        const found = group.fields.find((f) => f.key === key);
        if (found) return found;
      }
      return null;
    },
    /** @param {string} sectionId @param {string} [groupId] */
    _rangeSpecsFor: (sectionId, groupId) => GLOBAL_SECTIONS.filter((g) => !groupId || g.id === groupId).flatMap(
      (g) => g.fields.filter((f) => f.section === sectionId)
    ),
    open: () => {
      if (document.getElementById(SettingsUI.overlayId)) return;
      if (!SettingsUI._stylesInjected) {
        injectStyle(SETTINGS_CSS);
        SettingsUI._stylesInjected = true;
      }
      SettingsUI._rangeRefs = {};
      SettingsUI._sections = {};
      SettingsUI._searchQuery = "";
      SettingsUI._pacingRefresh = null;
      const overlay = document.createElement("div");
      overlay.id = SettingsUI.overlayId;
      const panel2 = document.createElement("div");
      panel2.id = "tk-settings-panel";
      panel2.setAttribute("role", "dialog");
      panel2.setAttribute("aria-modal", "true");
      panel2.setAttribute("aria-labelledby", "tk-settings-title");
      panel2.appendChild(SettingsUI._buildHeader());
      panel2.appendChild(SettingsUI._buildShell());
      panel2.appendChild(SettingsUI._buildFooter());
      overlay.appendChild(panel2);
      document.body.appendChild(overlay);
      const remembered = sessionGet(SESSION_KEYS.section);
      const start = SETTINGS_SECTIONS.some((s) => s.id === remembered) ? remembered : "general";
      SettingsUI._setDeveloperOpen(sessionGet(SESSION_KEYS.devOpen) === "1", false);
      SettingsUI._showSection(start, { focus: false });
      SettingsUI._renderSaveState();
      SettingsUI._updateModulesBadge();
      SettingsUI._returnFocusTo = document.activeElement;
      SettingsUI._trapFocus(panel2);
      (document.getElementById("tk-settings-search") || panel2.querySelector("button, input, select"))?.focus();
    },
    /**
     * Keep Tab inside the dialog, close on Escape, and handle the "/" shortcut.
     *
     * Without the trap the keyboard walks straight out of a modal that is still
     * covering the page.
     *
     * @param {HTMLElement} panel
     */
    _trapFocus: (panel2) => {
      panel2.addEventListener("keydown", (e) => {
        if (e.key === "Escape") {
          e.stopPropagation();
          SettingsUI.close();
          return;
        }
        if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
          const target = (
            /** @type {HTMLElement} */
            e.target
          );
          const typing = target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName);
          if (!typing) {
            e.preventDefault();
            document.getElementById("tk-settings-search")?.focus();
          }
          return;
        }
        if (e.key !== "Tab") return;
        const isVisible = (node) => typeof node.checkVisibility === "function" ? node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : node.offsetWidth > 0 || node.offsetHeight > 0 || node.style.display !== "none";
        const focusable = Array.from(
          panel2.querySelectorAll(
            'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((node) => !node.disabled && isVisible(node));
        if (focusable.length === 0) return;
        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      });
    },
    close: () => {
      SettingsUI.flushSave();
      const overlay = document.getElementById(SettingsUI.overlayId);
      if (overlay) overlay.remove();
      SettingsUI._pacingRefresh = null;
      SettingsUI._returnFocusTo?.focus?.();
      SettingsUI._returnFocusTo = null;
    },
    _buildHeader: () => {
      const header = el2("div");
      header.id = "tk-settings-header";
      const mark = el2("span", "tk-settings-mark", "SC");
      mark.setAttribute("aria-hidden", "true");
      const title = el2("h2", "", "Settings");
      title.id = "tk-settings-title";
      const version = el2("span", "tk-settings-version", `v${SettingsUI._version()}`);
      const closeBtn = document.createElement("button");
      closeBtn.id = "tk-settings-close";
      closeBtn.type = "button";
      closeBtn.innerHTML = icon("x");
      closeBtn.title = "Close";
      closeBtn.setAttribute("aria-label", "Close Settings");
      closeBtn.addEventListener("click", () => SettingsUI.close());
      header.append(mark, title, version, closeBtn);
      return header;
    },
    // --- shell: sidebar, content, search -----------------------------------
    _buildShell: () => {
      const body = el2("div");
      body.id = "tk-settings-body";
      const content = el2("div");
      content.id = "tk-settings-content";
      const empty = el2("div", "tk-settings-empty");
      empty.id = "tk-settings-empty";
      empty.hidden = true;
      const emptyText = el2("p");
      const clearBtn = el2("button", "tk-btn", "Clear Search");
      clearBtn.type = "button";
      clearBtn.addEventListener("click", () => {
        SettingsUI._setSearch("");
        document.getElementById("tk-settings-search")?.focus();
      });
      empty.append(emptyText, clearBtn);
      content.appendChild(empty);
      SETTINGS_SECTIONS.forEach((entry) => {
        const section = el2("section", "tk-settings-section");
        section.id = `tk-settings-section-${entry.id}`;
        section.hidden = true;
        section.setAttribute("aria-labelledby", `tk-settings-heading-${entry.id}`);
        const head = el2("div", "tk-section-head");
        const heading = el2("h3", "", entry.label);
        heading.id = `tk-settings-heading-${entry.id}`;
        heading.tabIndex = -1;
        head.append(heading, el2("p", "tk-section-summary", entry.summary));
        const sectionBody = el2("div", "tk-settings-section-body");
        section.append(head, sectionBody);
        content.appendChild(section);
        SettingsUI._sections[entry.id] = { entry, section, body: sectionBody, link: null, count: null };
        SettingsUI._renderSectionBody(entry.id);
      });
      body.append(SettingsUI._buildNav(), content);
      return body;
    },
    /** Build (or rebuild after a reset) one section's content from its builder. */
    _renderSectionBody: (id) => {
      const record = SettingsUI._sections[id];
      if (!record) return;
      record.body.replaceChildren();
      const builder = SettingsUI[record.entry.builder];
      if (typeof builder !== "function") {
        Log(`Settings: section '${id}' names a missing builder '${record.entry.builder}'.`, "error");
        return;
      }
      try {
        record.body.appendChild(builder());
      } catch (error) {
        Log(`Settings: section '${id}' failed to build: ${error.message}`, "error");
        record.body.appendChild(el2("p", "tk-settings-hint", "This section could not be shown. See the console for details."));
      }
    },
    _buildNav: () => {
      const nav = el2("nav");
      nav.id = "tk-settings-nav";
      nav.setAttribute("aria-label", "Settings Sections");
      const searchWrap = el2("div", "tk-nav-search");
      const search = document.createElement("input");
      search.type = "search";
      search.id = "tk-settings-search";
      search.className = "tk-input";
      search.placeholder = "Search settings";
      search.setAttribute("aria-label", "Search Settings");
      search.setAttribute("aria-controls", "tk-settings-content");
      search.autocomplete = "off";
      const kbd = el2("kbd", "tk-kbd", "/");
      kbd.setAttribute("aria-hidden", "true");
      searchWrap.append(search, kbd);
      const runSearch = debounce(() => SettingsUI._applySearch(search.value), SEARCH_DEBOUNCE_MS);
      search.addEventListener("input", runSearch);
      search.addEventListener("keydown", (e) => {
        if (e.key === "Escape" && search.value) {
          e.preventDefault();
          e.stopPropagation();
          SettingsUI._setSearch("");
        } else if (e.key === "Enter") {
          e.preventDefault();
          SettingsUI._applySearch(search.value);
        }
      });
      nav.appendChild(searchWrap);
      SETTINGS_GROUPS.forEach((group) => {
        const list = el2("ul", "tk-nav-list");
        list.id = `tk-nav-group-${group.id}`;
        if (group.id === "developer") {
          const toggle = el2("button", "tk-nav-group-toggle");
          toggle.type = "button";
          toggle.id = "tk-nav-developer-toggle";
          toggle.setAttribute("aria-controls", list.id);
          toggle.setAttribute("aria-expanded", "false");
          toggle.innerHTML = `<span>${group.label}</span>${icon("chevronDown")}`;
          toggle.addEventListener(
            "click",
            () => SettingsUI._setDeveloperOpen(toggle.getAttribute("aria-expanded") !== "true", true)
          );
          nav.appendChild(toggle);
        } else {
          nav.appendChild(el2("div", "tk-nav-group-label", group.label));
        }
        SETTINGS_SECTIONS.filter((s) => s.group === group.id).forEach((entry) => {
          const item = el2("li");
          const link = el2("a", "tk-nav-link");
          link.href = "#";
          link.dataset.section = entry.id;
          const count = el2("span", "tk-nav-count");
          count.hidden = true;
          link.append(el2("span", "tk-nav-label", entry.label), count);
          if (entry.id === "modules") {
            const badge = el2("span", "tk-nav-badge");
            badge.id = "tk-nav-badge-modules";
            link.appendChild(badge);
          }
          link.addEventListener("click", (e) => {
            e.preventDefault();
            if (SettingsUI._searchQuery) SettingsUI._setSearch("");
            SettingsUI._showSection(entry.id, { focus: true });
          });
          item.appendChild(link);
          list.appendChild(item);
          const record = SettingsUI._sections[entry.id];
          if (record) {
            record.link = link;
            record.count = count;
          }
        });
        nav.appendChild(list);
      });
      nav.addEventListener("keydown", (e) => {
        const link = (
          /** @type {HTMLElement} */
          e.target.closest?.(".tk-nav-link")
        );
        if (!link) return;
        const links = Array.from(nav.querySelectorAll(".tk-nav-link")).filter(
          (a) => !a.closest("ul").hidden
        );
        const idx = links.indexOf(link);
        let next = null;
        if (e.key === "ArrowDown") next = links[Math.min(idx + 1, links.length - 1)];
        else if (e.key === "ArrowUp") next = links[Math.max(idx - 1, 0)];
        else if (e.key === "Home") next = links[0];
        else if (e.key === "End") next = links[links.length - 1];
        if (!next) return;
        e.preventDefault();
        next.focus();
      });
      return nav;
    },
    /**
     * @param {boolean} open
     * @param {boolean} remember write the choice to sessionStorage
     */
    _setDeveloperOpen: (open, remember) => {
      const toggle = document.getElementById("tk-nav-developer-toggle");
      const list = document.getElementById("tk-nav-group-developer");
      if (!toggle || !list) return;
      toggle.setAttribute("aria-expanded", String(open));
      list.hidden = !open;
      if (remember) sessionSet(SESSION_KEYS.devOpen, open ? "1" : "0");
    },
    /**
     * @param {string} id
     * @param {{focus?: boolean}} [options] move focus to the section heading
     */
    _showSection: (id, { focus = false } = {}) => {
      const record = SettingsUI._sections[id];
      if (!record) return;
      SettingsUI._activeSection = id;
      sessionSet(SESSION_KEYS.section, id);
      if (record.entry.group === "developer") SettingsUI._setDeveloperOpen(true, false);
      Object.entries(SettingsUI._sections).forEach(([key, rec]) => {
        rec.section.hidden = key !== id;
        if (rec.link) {
          if (key === id) rec.link.setAttribute("aria-current", "page");
          else rec.link.removeAttribute("aria-current");
        }
      });
      const content = document.getElementById("tk-settings-content");
      if (content) content.scrollTop = 0;
      SettingsUI._renderResetControls();
      if (focus) record.section.querySelector("h3")?.focus();
    },
    /** Set the search field's value and filter at once (no debounce). */
    _setSearch: (query) => {
      const search = document.getElementById("tk-settings-search");
      if (search) search.value = query;
      SettingsUI._applySearch(query);
    },
    /**
     * Filter every section. A section whose label, summary or keywords match
     * shows whole; otherwise only its matching units ([data-search]) show.
     *
     * @param {string} raw
     */
    _applySearch: (raw) => {
      const q = String(raw || "").trim().toLowerCase();
      SettingsUI._searchQuery = q;
      const content = document.getElementById("tk-settings-content");
      const empty = document.getElementById("tk-settings-empty");
      if (!content) return;
      content.classList.toggle("tk-searching", Boolean(q));
      if (!q) {
        content.querySelectorAll(".tk-search-miss").forEach((node) => node.classList.remove("tk-search-miss"));
        Object.values(SettingsUI._sections).forEach((rec) => {
          rec.link?.classList.remove("tk-nav-dim");
          if (rec.count) rec.count.hidden = true;
        });
        if (empty) empty.hidden = true;
        SettingsUI._showSection(SettingsUI._activeSection || "general");
        return;
      }
      let anyMatch = false;
      let developerMatch = false;
      Object.values(SettingsUI._sections).forEach((rec) => {
        const { entry, section } = rec;
        const sectionHit = [entry.label, entry.summary, ...entry.keywords].join(" ").toLowerCase().includes(q);
        const units = Array.from(section.querySelectorAll("[data-search]"));
        let hits = 0;
        units.forEach((unit) => {
          const hit = sectionHit || unit.dataset.search.includes(q);
          unit.classList.toggle("tk-search-miss", !hit);
          if (hit) hits += 1;
        });
        section.querySelectorAll(".tk-settings-group").forEach((group) => {
          const titleHit = (group.dataset.searchTitle || "").includes(q);
          if (titleHit) {
            group.querySelectorAll("[data-search]").forEach((unit) => {
              if (unit.classList.contains("tk-search-miss")) {
                unit.classList.remove("tk-search-miss");
                hits += 1;
              }
            });
          }
          const visibleUnit = group.querySelector("[data-search]:not(.tk-search-miss)");
          const hasUnits = group.querySelector("[data-search]");
          group.classList.toggle(
            "tk-search-miss",
            !sectionHit && !titleHit && (hasUnits ? !visibleUnit : true)
          );
        });
        const matched = sectionHit || hits > 0;
        section.hidden = !matched;
        rec.link?.classList.toggle("tk-nav-dim", !matched);
        if (rec.count) {
          rec.count.hidden = !matched;
          rec.count.textContent = matched ? String(sectionHit ? Math.max(units.length, 1) : hits) : "";
        }
        if (matched) {
          anyMatch = true;
          if (entry.group === "developer") developerMatch = true;
        }
      });
      if (developerMatch) SettingsUI._setDeveloperOpen(true, false);
      if (empty) {
        empty.hidden = anyMatch;
        const text = empty.querySelector("p");
        if (text) text.textContent = `No settings match ‘${raw.trim()}’`;
      }
    },
    // --- footer: save state and reset ---------------------------------------
    _buildFooter: () => {
      const footer = el2("div");
      footer.id = "tk-settings-footer";
      const state = el2("div", "tk-save-state");
      state.id = "tk-settings-save-state";
      state.setAttribute("role", "status");
      state.setAttribute("aria-live", "polite");
      const dot = el2("span", "tk-save-dot");
      dot.setAttribute("aria-hidden", "true");
      state.append(dot, el2("span", "tk-save-text"));
      const actions = el2("div", "tk-footer-actions");
      const confirm = el2("span", "tk-reset-confirm");
      confirm.id = "tk-settings-reset-confirm";
      confirm.hidden = true;
      const confirmText = el2("span", "tk-reset-confirm-text");
      const confirmBtn = el2("button", "tk-btn tk-btn-danger", "Confirm");
      confirmBtn.type = "button";
      confirmBtn.id = "tk-settings-reset-yes";
      const cancelBtn = el2("button", "tk-btn", "Cancel");
      cancelBtn.type = "button";
      cancelBtn.id = "tk-settings-reset-no";
      confirm.append(confirmText, confirmBtn, cancelBtn);
      const resetBtn = el2("button", "tk-btn", "Reset Section");
      resetBtn.type = "button";
      resetBtn.id = "tk-settings-reset";
      const reloadBtn = el2("button", "tk-btn tk-btn-primary", "Reload Page");
      reloadBtn.type = "button";
      reloadBtn.id = "tk-settings-reload";
      reloadBtn.hidden = true;
      reloadBtn.addEventListener("click", () => {
        SettingsUI.flushSave();
        window.location.reload();
      });
      resetBtn.addEventListener("click", () => {
        const id = SettingsUI._activeSection;
        const count = SettingsUI._resetCount(id);
        confirmText.textContent = `Reset ${count} ${count === 1 ? "value" : "values"}?`;
        resetBtn.hidden = true;
        confirm.hidden = false;
        cancelBtn.focus();
      });
      cancelBtn.addEventListener("click", () => {
        SettingsUI._renderResetControls();
        resetBtn.focus();
      });
      confirmBtn.addEventListener("click", () => {
        SettingsUI._resetSection(SettingsUI._activeSection);
        SettingsUI._renderResetControls();
        resetBtn.focus();
      });
      actions.append(resetBtn, confirm, reloadBtn);
      footer.append(state, actions);
      return footer;
    },
    /** Show Reset Section only for sections that have something to reset. */
    _renderResetControls: () => {
      const resetBtn = document.getElementById("tk-settings-reset");
      const confirm = document.getElementById("tk-settings-reset-confirm");
      if (!resetBtn || !confirm) return;
      const entry = SettingsUI._sections[SettingsUI._activeSection]?.entry;
      confirm.hidden = true;
      resetBtn.hidden = !entry?.reset;
    },
    _renderSaveState: () => {
      const state = document.getElementById("tk-settings-save-state");
      const reloadBtn = document.getElementById("tk-settings-reload");
      if (!state) return;
      const texts = {
        idle: "Changes save automatically",
        live: "Saved",
        reload: "Saved · reload the page to apply"
      };
      state.dataset.state = SettingsUI._saveState;
      state.querySelector(".tk-save-text").textContent = texts[SettingsUI._saveState];
      if (reloadBtn) reloadBtn.hidden = SettingsUI._saveState !== "reload";
    },
    /** @param {string} id @returns {string[]} Config.global keys a global reset restores */
    _resetKeys: (id) => {
      const entry = SettingsUI._sections[id]?.entry || SETTINGS_SECTIONS.find((s) => s.id === id);
      if (!entry || entry.reset !== "global") return [];
      return [...entry.keys || [], ...SettingsUI._rangeSpecsFor(id).map((f) => f.key)];
    },
    /** @param {string} id @returns {number} how many values Reset Section restores */
    _resetCount: (id) => {
      const entry = SETTINGS_SECTIONS.find((s) => s.id === id);
      if (!entry) return 0;
      if (entry.reset === "global") return SettingsUI._resetKeys(id).length;
      if (entry.reset === "modules") {
        return Object.keys(Config.modules).reduce((sum, modId) => {
          const defaults = DEFAULT_CONFIG.modules[modId];
          return defaults ? sum + 1 + Object.keys(defaults.actions || {}).length : sum;
        }, 0);
      }
      if (entry.reset === "routes") {
        return Object.keys(Config.modules).filter((modId) => DEFAULT_CONFIG.modules[modId]).length;
      }
      return 0;
    },
    /**
     * Restore one section from DEFAULT_CONFIG, re-run the side effects its
     * fields have, and rebuild the section so every control shows the default.
     *
     * @param {string} id
     */
    _resetSection: (id) => {
      const entry = SETTINGS_SECTIONS.find((s) => s.id === id);
      if (!entry?.reset) return;
      let applies = "reload";
      if (entry.reset === "global") {
        const keys = SettingsUI._resetKeys(id);
        keys.forEach((key) => {
          Config.global[key] = clone(DEFAULT_CONFIG.global[key]);
        });
        syncExportConfig();
        if (keys.includes("theme")) safely("applyTheme", applyTheme);
        if (keys.includes("logLevel")) RuntimeSettings.logLevel = Config.global.logLevel;
        if (keys.includes("timezone")) RuntimeSettings.timezone = Config.global.timezone;
        if (keys.includes("timestampFormat")) RuntimeSettings.timestampFormat = Config.global.timestampFormat;
        if (keys.includes("settingsSaveDebounceMs")) SettingsUI._rebuildPersist();
        if (keys.some((k) => ["toolbarButtonDisplay", "toolbarBadges", "hotlinks"].includes(k))) {
          safely("toolbar refresh", () => {
            Toolbar.applyDisplayMode();
            Toolbar.renderCenterContext();
            Toolbar.renderPins();
          });
        }
        if (keys.some((k) => ["setButtonDisplay", "setLinkBadges"].includes(k))) {
          safely("set actions refresh", reinjectSetActions);
        }
        applies = keys.every((k) => SettingsUI._appliesFor(k) === "live") ? "live" : "reload";
        Log(`Config change: reset section '${id}' (${keys.length} value(s))`, "info");
      } else {
        Object.entries(Config.modules).forEach(([modId, cfg]) => {
          const defaults = DEFAULT_CONFIG.modules[modId];
          if (!defaults) return;
          if (entry.reset === "modules") {
            cfg.enabled = defaults.enabled;
            cfg.actions = clone(defaults.actions || {});
          } else {
            cfg.urlMatch = clone(defaults.urlMatch || []);
          }
        });
        Log(`Config change: reset ${entry.reset} for all modules`, "info");
      }
      SettingsUI._renderSectionBody(id);
      if (entry.reset === "modules") SettingsUI._renderSectionBody("routes");
      if (entry.reset === "routes") SettingsUI._renderSectionBody("modules");
      SettingsUI._updateModulesBadge();
      if (SettingsUI._searchQuery) SettingsUI._applySearch(SettingsUI._searchQuery);
      SettingsUI._commit(applies);
    },
    // --- components -----------------------------------------------------------
    /**
     * One setting: label and hint on the left, control on the right.
     *
     * @param {{label: string, hint?: string, control: HTMLElement,
     *   labelFor?: HTMLElement, applies?: "live"|"reload", key?: string,
     *   search?: string}} spec
     */
    _fieldRow: ({ label, hint, control, labelFor, applies, key, search }) => {
      const row = el2("div", "tk-field-row");
      if (key) row.dataset.key = key;
      if (applies) row.dataset.applies = applies;
      row.dataset.search = [label, hint, search].filter(Boolean).join(" ").toLowerCase();
      const labelCol = el2("div", "tk-field-label-col");
      const target = labelFor || control;
      const native = ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName);
      const labelEl = el2(native ? "label" : "span", "tk-field-label", label);
      labelEl.id = uid("tk-field-label");
      if (native) {
        if (!target.id) target.id = uid("tk-field");
        labelEl.htmlFor = target.id;
      } else if (!target.hasAttribute("aria-label")) {
        target.setAttribute("aria-labelledby", labelEl.id);
      }
      labelCol.appendChild(labelEl);
      if (hint) {
        const hintEl = el2("div", "tk-field-hint", hint);
        hintEl.id = uid("tk-field-hint");
        target.setAttribute("aria-describedby", hintEl.id);
        labelCol.appendChild(hintEl);
      }
      const controlCol = el2("div", "tk-field-control");
      controlCol.appendChild(control);
      row.append(labelCol, controlCol);
      return row;
    },
    /**
     * A titled card of rows.
     *
     * @param {{title: string, description?: string, rows?: HTMLElement[],
     *   aside?: HTMLElement, id?: string}} spec
     */
    _group: ({ title, description, rows = [], aside, id }) => {
      const group = el2("section", "tk-settings-group");
      if (id) group.id = id;
      group.dataset.searchTitle = title.toLowerCase();
      const head = el2("div", "tk-group-head");
      head.appendChild(el2("h4", "", title));
      if (aside) head.appendChild(aside);
      group.appendChild(head);
      if (description) group.appendChild(el2("p", "tk-group-desc", description));
      const card = el2("div", "tk-group-card");
      rows.filter(Boolean).forEach((row) => card.appendChild(row));
      group.appendChild(card);
      return group;
    },
    /**
     * An on/off control. Space and Enter toggle; the click never reaches an
     * enclosing accordion header.
     *
     * @param {{label: string, checked: boolean, onChange: (on: boolean) => void}} spec
     */
    _switch: ({ label, checked, onChange }) => {
      const btn = el2("button", "tk-switch");
      btn.type = "button";
      btn.setAttribute("role", "switch");
      btn.setAttribute("aria-checked", String(Boolean(checked)));
      if (label) btn.setAttribute("aria-label", label);
      const thumb = el2("span", "tk-switch-thumb");
      thumb.setAttribute("aria-hidden", "true");
      btn.appendChild(thumb);
      const toggle = () => {
        const next = btn.getAttribute("aria-checked") !== "true";
        btn.setAttribute("aria-checked", String(next));
        onChange(next);
      };
      btn.addEventListener("click", (e) => {
        e.stopPropagation();
        toggle();
      });
      btn.addEventListener("keydown", (e) => {
        if (e.key === " " || e.key === "Enter") {
          e.preventDefault();
          e.stopPropagation();
          toggle();
        }
      });
      return btn;
    },
    /**
     * A short list of choices as one control. Arrow keys move and select.
     *
     * @param {{label: string, options: {value: string, label: string, icon?: string}[],
     *   value: string, onChange: (value: string) => void}} spec
     */
    _segmented: ({ label, options, value, onChange }) => {
      const group = el2("div", "tk-segmented");
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-label", label);
      group.dataset.value = value;
      const buttons = options.map((opt) => {
        const btn = el2("button", "tk-segment");
        btn.type = "button";
        btn.setAttribute("role", "radio");
        btn.dataset.value = opt.value;
        btn.innerHTML = opt.icon ? icon(opt.icon) : "";
        btn.appendChild(el2("span", "", opt.label));
        group.appendChild(btn);
        return btn;
      });
      const select = (next, { focus = false, notify = false } = {}) => {
        group.dataset.value = next;
        buttons.forEach((btn) => {
          const on = btn.dataset.value === next;
          btn.setAttribute("aria-checked", String(on));
          btn.tabIndex = on ? 0 : -1;
          if (on && focus) btn.focus();
        });
        if (notify) onChange(next);
      };
      select(options.some((o) => o.value === value) ? value : options[0].value);
      buttons.forEach((btn, idx) => {
        btn.addEventListener("click", () => {
          if (group.dataset.value === btn.dataset.value) return;
          select(btn.dataset.value, { notify: true });
        });
        btn.addEventListener("keydown", (e) => {
          let next = null;
          if (e.key === "ArrowRight" || e.key === "ArrowDown") next = buttons[(idx + 1) % buttons.length];
          else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = buttons[(idx - 1 + buttons.length) % buttons.length];
          else if (e.key === "Home") next = buttons[0];
          else if (e.key === "End") next = buttons[buttons.length - 1];
          if (!next) return;
          e.preventDefault();
          select(next.dataset.value, { focus: true, notify: true });
        });
      });
      return group;
    },
    /**
     * A numeric setting: slider plus number box. The box commits on Enter or
     * blur and clamps to the slider's range; an amber dot marks a value that
     * differs from the default.
     *
     * @param {{label: string, key: string, min: number, max: number, step: number,
     *   unit: string, hint?: string, applies?: "live"|"reload"}} spec
     */
    _rangeField: ({ label, key, min, max, step, unit, hint, applies = "reload" }) => {
      const wrap = el2("div", "tk-range");
      const slider = document.createElement("input");
      slider.type = "range";
      slider.id = uid(`tk-range-${key}`);
      slider.min = String(min);
      slider.max = String(max);
      slider.step = String(step);
      const number = document.createElement("input");
      number.type = "number";
      number.className = "tk-input tk-range-number";
      number.min = String(min);
      number.max = String(max);
      number.step = String(step);
      number.setAttribute("aria-label", `${label} Value`);
      const unitEl = el2("span", "tk-range-unit", unit.trim());
      const dot = el2("span", "tk-modified-dot");
      dot.title = "Changed From Default";
      dot.setAttribute("aria-label", "Changed From Default");
      const show2 = (value) => {
        slider.value = String(value);
        number.value = String(value);
        dot.hidden = Number(value) === DEFAULT_CONFIG.global[key];
      };
      show2(Config.global[key]);
      const commitValue = (raw) => {
        const parsed = Number(raw);
        if (raw === "" || !Number.isFinite(parsed)) {
          show2(Config.global[key]);
          return;
        }
        const snapped = Math.round((parsed - min) / step) * step + min;
        const value = Number(Math.min(max, Math.max(min, snapped)).toFixed(6));
        show2(value);
        if (value === Config.global[key]) return;
        Config.global[key] = value;
        syncExportConfig();
        if (key === "settingsSaveDebounceMs") SettingsUI._rebuildPersist();
        Log(`Config change: global.${key} = ${value}`, "info");
        SettingsUI._commit(applies);
        if (PACING_KEYS.includes(key)) SettingsUI._pacingRefresh?.();
      };
      slider.addEventListener("input", () => {
        number.value = slider.value;
      });
      slider.addEventListener("change", () => commitValue(slider.value));
      number.addEventListener("change", () => commitValue(number.value));
      number.addEventListener("keydown", (e) => {
        if (e.key === "Enter") {
          e.preventDefault();
          commitValue(number.value);
        }
      });
      SettingsUI._rangeRefs[key] = { show: show2 };
      wrap.append(slider, number, unitEl, dot);
      return SettingsUI._fieldRow({ label, hint, control: wrap, labelFor: slider, applies, key });
    },
    /**
     * @param {{text: string, tone?: "green"|"amber"|"red"|"blue"|"muted"}} spec
     */
    _pill: ({ text, tone = "muted" }) => el2("span", `tk-pill tk-pill-${tone}`, text),
    /**
     * A native select with the shared styling.
     *
     * @param {{value: string, options: {value: string, label: string}[],
     *   onChange: (value: string) => void}} spec
     */
    _select: ({ value, options, onChange }) => {
      const select = el2("select", "tk-select");
      options.forEach((opt) => {
        const option = el2("option", "", opt.label);
        option.value = opt.value;
        if (opt.value === value) option.selected = true;
        select.appendChild(option);
      });
      select.addEventListener("change", () => onChange(select.value));
      return select;
    },
    /**
     * Icon chooser for a custom hotlink: one radio button per entry of
     * `HOTLINK_ICON_LIBRARY`, with a roving tab stop. Arrow keys, Home and End
     * move and select; click selects.
     *
     * @param {{getValue: () => string, onChange: (name: string) => void}} spec
     *   `getValue` returns the icon the hotlink shows now (stored or suggested)
     * @returns {{field: HTMLElement, sync: () => void}} `sync` re-reads
     *   `getValue`, for when the suggested icon changes
     */
    _iconPicker: ({ getValue: getValue2, onChange }) => {
      const field = el2("div", "tk-mini-field tk-icon-field");
      const label = el2("span", "tk-mini-label", "Icon");
      label.id = uid("tk-icon-label");
      const group = el2("div", "tk-icon-picker");
      group.setAttribute("role", "radiogroup");
      group.setAttribute("aria-labelledby", label.id);
      const buttons = HOTLINK_ICON_LIBRARY.map(({ name, label: iconLabel }) => {
        const btn = el2("button", "tk-icon-choice");
        btn.type = "button";
        btn.dataset.icon = name;
        btn.setAttribute("role", "radio");
        btn.setAttribute("aria-label", iconLabel);
        btn.title = iconLabel;
        btn.innerHTML = icon(name);
        return btn;
      });
      const sync = () => {
        const current2 = getValue2();
        const known = buttons.some((b) => b.dataset.icon === current2);
        buttons.forEach((b, i) => {
          const on = b.dataset.icon === current2;
          b.setAttribute("aria-checked", String(on));
          b.classList.toggle("tk-icon-choice-on", on);
          b.tabIndex = on || !known && i === 0 ? 0 : -1;
        });
      };
      const choose = (btn) => {
        onChange(btn.dataset.icon);
        sync();
        btn.focus();
      };
      buttons.forEach((btn, i) => {
        btn.addEventListener("click", () => choose(btn));
        btn.addEventListener("keydown", (e) => {
          const last = buttons.length - 1;
          const next = {
            ArrowRight: i === last ? 0 : i + 1,
            ArrowDown: i === last ? 0 : i + 1,
            ArrowLeft: i === 0 ? last : i - 1,
            ArrowUp: i === 0 ? last : i - 1,
            Home: 0,
            End: last
          }[e.key];
          if (next === void 0) return;
          e.preventDefault();
          choose(buttons[next]);
        });
      });
      group.append(...buttons);
      field.append(label, group);
      sync();
      return { field, sync };
    },
    /**
     * A text input bound to a Config.global key.
     *
     * @param {{key: string, fallback?: string, trim?: boolean, mono?: boolean,
     *   placeholder?: string, applies?: "live"|"reload", onSet?: (value: string) => void}} spec
     */
    _textInput: ({ key, fallback = "", trim = true, mono = true, placeholder, applies = "reload", onSet }) => {
      const input = el2("input", mono ? "tk-input tk-input-mono" : "tk-input");
      input.type = "text";
      input.value = Config.global[key] ?? fallback;
      if (placeholder) input.placeholder = placeholder;
      input.addEventListener("change", () => {
        const value = trim ? input.value.trim() : input.value;
        Config.global[key] = value;
        onSet?.(value);
        Log(`Config change: global.${key} = ${value}`, "info");
        SettingsUI._commit(applies);
      });
      return input;
    },
    /** Bind a select or segmented control to Config.global[key]. */
    _setGlobal: (key, value, applies) => {
      Config.global[key] = value;
      Log(`Config change: global.${key} = ${value}`, "info");
      SettingsUI._commit(applies ?? SettingsUI._appliesFor(key));
    },
    // --- Toolkit sections -------------------------------------------------------
    _buildGeneralSection: () => {
      const pane = el2("div", "tk-section-pane");
      const resolvedText = () => {
        const resolved = document.documentElement.getAttribute("data-sctk-theme");
        return resolved ? `Showing ${resolved}. Auto follows your operating system.` : "Auto follows your operating system.";
      };
      const theme = SettingsUI._segmented({
        label: "Theme",
        options: THEMES.map((value) => ({
          value,
          label: value.charAt(0).toUpperCase() + value.slice(1)
        })),
        value: Config.global.theme || "auto",
        onChange: (value) => {
          Config.global.theme = value;
          safely("applyTheme", applyTheme);
          themeRow.querySelector(".tk-field-hint").textContent = resolvedText();
          Log(`Config change: global.theme = ${value}`, "info");
          SettingsUI._commit("live");
        }
      });
      const themeRow = SettingsUI._fieldRow({
        label: "Theme",
        hint: resolvedText(),
        control: theme,
        applies: "live",
        key: "theme",
        search: "dark light auto"
      });
      const counter = SettingsUI._select({
        value: Config.global.quantityCounterPosition || "bottom-right",
        options: [
          { value: "bottom-right", label: "Bottom-Right Corner" },
          { value: "bottom-left", label: "Bottom-Left Corner" },
          { value: "toolbar", label: "In the Toolbar" }
        ],
        onChange: (value) => SettingsUI._setGlobal("quantityCounterPosition", value, "reload")
      });
      pane.appendChild(
        SettingsUI._group({
          title: "Appearance",
          rows: [
            themeRow,
            SettingsUI._fieldRow({
              label: "Quantity Counter Position",
              hint: "Where the collection quantity counter sits.",
              control: counter,
              applies: "reload",
              key: "quantityCounterPosition"
            })
          ]
        })
      );
      const durationSpec = SettingsUI._fieldSpec("toastDurationMs");
      const current2 = Number(Config.global.toastDurationMs);
      const steps = [...TOAST_DURATION_STEPS_MS];
      if (Number.isFinite(current2) && !steps.includes(current2)) steps.push(current2);
      steps.sort((a, b) => a - b);
      const duration = SettingsUI._select({
        value: String(current2),
        options: steps.map((ms) => ({
          value: String(ms),
          label: TOAST_DURATION_STEPS_MS.includes(ms) ? formatSeconds(ms) : `${formatSeconds(ms)} (Your Value)`
        })),
        onChange: (value) => SettingsUI._setGlobal("toastDurationMs", Number(value), "live")
      });
      const limitSpec = SettingsUI._fieldSpec("toastStackLimit");
      const limits = [];
      for (let n = limitSpec.min; n <= limitSpec.max; n += limitSpec.step) limits.push(n);
      const currentLimit = Number(Config.global.toastStackLimit);
      if (Number.isFinite(currentLimit) && !limits.includes(currentLimit)) limits.push(currentLimit);
      limits.sort((a, b) => a - b);
      const limit = SettingsUI._select({
        value: String(currentLimit),
        options: limits.map((n) => ({ value: String(n), label: String(n) })),
        onChange: (value) => SettingsUI._setGlobal("toastStackLimit", Number(value), "live")
      });
      pane.appendChild(
        SettingsUI._group({
          title: "Notifications",
          rows: [
            SettingsUI._fieldRow({
              label: "Toast Duration",
              hint: durationSpec.hint,
              control: duration,
              applies: "live",
              key: "toastDurationMs"
            }),
            SettingsUI._fieldRow({
              label: "Maximum Toasts on Screen",
              hint: limitSpec.hint,
              control: limit,
              applies: "live",
              key: "toastStackLimit"
            })
          ]
        })
      );
      const keycap = el2("span", "tk-keycap");
      keycap.innerHTML = '<kbd class="tk-kbd">Ctrl</kbd><kbd class="tk-kbd">K</kbd>';
      keycap.setAttribute("aria-label", "Control K");
      pane.appendChild(
        SettingsUI._group({
          title: "Keyboard",
          rows: [
            SettingsUI._fieldRow({
              label: "Command Palette",
              hint: "Opens the toolkit's command palette from any page. Cmd K on a Mac.",
              control: keycap,
              search: "shortcut ctrl k"
            })
          ]
        })
      );
      return pane;
    },
    _buildToolbarSection: () => {
      const pane = el2("div", "tk-section-pane");
      const displayFields = [
        {
          key: "toolbarButtonDisplay",
          label: "Toolbar Buttons",
          hint: "Shortcut buttons in the toolbar.",
          onUpdate: () => {
            Toolbar.applyDisplayMode();
            Toolbar.renderCenterContext();
            Toolbar.renderPins();
          }
        },
        {
          key: "pinButtonDisplay",
          label: "Pinned Set Buttons",
          hint: "Buttons in pinned set dropdowns.",
          onUpdate: () => Toolbar.renderPins()
        },
        {
          key: "setButtonDisplay",
          label: "Buttons Beside Set Links",
          hint: "Buttons injected next to set links on pages.",
          onUpdate: () => reinjectSetActions()
        }
      ];
      pane.appendChild(
        SettingsUI._group({
          title: "Button Display",
          rows: displayFields.map(
            ({ key, label, hint, onUpdate }) => SettingsUI._fieldRow({
              label,
              hint,
              key,
              applies: "live",
              search: "icon text both display",
              control: SettingsUI._segmented({
                label,
                options: DISPLAY_MODES,
                value: Config.global[key] || "both",
                onChange: (value) => {
                  Config.global[key] = value;
                  Log(`Config change: global.${key} = ${value}`, "info");
                  safely(`${key} update`, onUpdate);
                  SettingsUI._commit("live");
                }
              })
            })
          )
        })
      );
      const lists = [
        {
          title: "Toolbar Badges",
          key: "toolbarBadges",
          description: "Shortcuts shown in the toolbar for the current set. Drag a row, or focus its grip and press Alt+Up or Alt+Down.",
          onApply: () => Toolbar.renderCenterContext()
        },
        {
          title: "Set-Link Badges",
          key: "setLinkBadges",
          description: "Badges injected beside set links on pages.",
          onApply: () => reinjectSetActions()
        },
        {
          title: "Hotlinks",
          key: "hotlinks",
          description: "Links in the middle of the toolbar: Top, Bottom, Search and your own.",
          onApply: () => Toolbar.renderCenterContext(),
          hotlinks: true
        }
      ];
      lists.forEach((spec) => {
        const count = SettingsUI._pill({ text: "", tone: "muted" });
        const list = SettingsUI._buildBadgeList(spec.key, spec.onApply, Boolean(spec.hotlinks), count);
        const group = SettingsUI._group({ title: spec.title, description: spec.description, rows: [list], aside: count });
        group.dataset.key = spec.key;
        pane.appendChild(group);
      });
      return pane;
    },
    /**
     * Reorderable list for toolbarBadges, setLinkBadges or hotlinks.
     *
     * @param {string} configKey
     * @param {() => void} onApply live update after a change
     * @param {boolean} isHotlink
     * @param {HTMLElement} countPill updated with "N/M shown"
     */
    _buildBadgeList: (configKey, onApply, isHotlink, countPill) => {
      const wrap = el2("div", "tk-badge-list");
      const live = el2("div", "tk-sr-only");
      live.setAttribute("aria-live", "polite");
      const listEl = el2("div", "tk-badge-rows");
      listEl.setAttribute("role", "list");
      wrap.append(listEl, live);
      const getEntries = () => {
        if (!Array.isArray(Config.global[configKey])) {
          Config.global[configKey] = clone(DEFAULT_CONFIG.global[configKey]) || [];
        }
        return Config.global[configKey];
      };
      const renumber = (arr) => {
        if (isHotlink) arr.forEach((item, i) => {
          item.placement = i + 1;
        });
      };
      const updateCount = () => {
        const entries = getEntries();
        const shown = entries.filter((e) => e.enabled !== false).length;
        if (countPill) countPill.textContent = `${shown}/${entries.length} Shown`;
      };
      const flush = () => {
        updateCount();
        safely(`${configKey} update`, onApply);
        SettingsUI._commit("live");
      };
      const nameOf = (entry, idx) => isHotlink ? entry.text || entry.id || `Hotlink ${idx + 1}` : BADGES[entry.key]?.title || entry.key;
      const hotlinkIcon = (entry) => resolveHotlinkIcon(entry, HOTLINK_ICON_DEFAULTS[entry.id]);
      let dragFrom = null;
      const move = (from, to) => {
        const arr = getEntries();
        if (to < 0 || to >= arr.length || from === to) return;
        const [moved] = arr.splice(from, 1);
        arr.splice(to, 0, moved);
        renumber(arr);
        flush();
        rebuild();
        const grip = listEl.querySelectorAll(".tk-badge-grip")[to];
        grip?.focus();
        live.textContent = `${nameOf(moved, to)} moved to position ${to + 1} of ${arr.length}.`;
      };
      const miniField = (labelText, control) => {
        const field = el2("label", "tk-mini-field");
        field.append(el2("span", "tk-mini-label", labelText), control);
        return field;
      };
      const rebuild = () => {
        listEl.replaceChildren();
        const entries = getEntries();
        let lastCluster = null;
        updateCount();
        entries.forEach((entry, idx) => {
          const def = isHotlink ? null : BADGES[entry.key];
          if (!isHotlink && !def) return;
          const name = nameOf(entry, idx);
          const isCustom = isHotlink && !BUILTIN_HOTLINKS.has(entry.id);
          if (def?.cluster && def.cluster !== lastCluster) {
            const divider = el2("div", "tk-badge-cluster", CLUSTER_LABELS[def.cluster] || def.cluster);
            divider.setAttribute("role", "presentation");
            listEl.appendChild(divider);
            lastCluster = def.cluster;
          }
          const row = el2("div", "tk-badge-row");
          row.setAttribute("role", "listitem");
          row.draggable = false;
          row.classList.toggle("tk-badge-off", entry.enabled === false);
          row.dataset.search = `${name} ${isHotlink ? entry.url || "" : entry.key}`.toLowerCase();
          const main = el2("div", "tk-badge-main");
          const grip = el2("button", "tk-badge-grip");
          grip.type = "button";
          grip.innerHTML = "&#8942;&#8942;";
          grip.setAttribute("aria-label", `Reorder ${name}, position ${idx + 1} of ${entries.length}. Alt+Up or Alt+Down moves it.`);
          grip.addEventListener("keydown", (e) => {
            if (!e.altKey) return;
            if (e.key === "ArrowUp") {
              e.preventDefault();
              move(idx, idx - 1);
            } else if (e.key === "ArrowDown") {
              e.preventDefault();
              move(idx, idx + 1);
            }
          });
          const preview = el2("span", `tk-badge-preview ${def ? def.cssClass : "tk-badge-hotlink"}`);
          preview.innerHTML = icon(def ? def.icon : hotlinkIcon(entry));
          preview.setAttribute("aria-hidden", "true");
          const nameEl = el2("span", "tk-badge-name", name);
          const code = el2(
            "span",
            "tk-badge-code",
            isHotlink ? entry.url || "" : entry.text !== void 0 && entry.text !== "" ? entry.text : def.text
          );
          const toggle = SettingsUI._switch({
            label: `Show ${name}`,
            checked: entry.enabled !== false,
            onChange: (on) => {
              entry.enabled = on;
              row.classList.toggle("tk-badge-off", !on);
              flush();
            }
          });
          const expand = el2("button", "tk-icon-btn tk-badge-expand");
          expand.type = "button";
          expand.innerHTML = icon("chevronDown");
          expand.setAttribute("aria-expanded", "false");
          expand.setAttribute("aria-label", `Edit ${name}`);
          main.append(grip, preview, nameEl, code, toggle, expand);
          if (isCustom) {
            const remove = el2("button", "tk-icon-btn tk-badge-remove");
            remove.type = "button";
            remove.innerHTML = icon("x");
            remove.setAttribute("aria-label", `Remove ${name}`);
            remove.addEventListener("click", () => {
              const arr = getEntries();
              arr.splice(idx, 1);
              renumber(arr);
              flush();
              rebuild();
            });
            main.appendChild(remove);
          }
          const details = el2("div", "tk-badge-details");
          details.hidden = true;
          details.id = uid("tk-badge-details");
          expand.setAttribute("aria-controls", details.id);
          expand.addEventListener("click", () => {
            const open = details.hidden;
            details.hidden = !open;
            expand.setAttribute("aria-expanded", String(open));
            row.classList.toggle("tk-badge-expanded", open);
          });
          const textInput = el2("input", "tk-input tk-input-mono");
          textInput.type = "text";
          textInput.value = isHotlink ? entry.text || "" : entry.text !== void 0 ? entry.text : def.text || "";
          textInput.addEventListener("change", () => {
            entry.text = textInput.value.trim();
            code.textContent = isHotlink ? code.textContent : entry.text || def.text;
            if (isHotlink) nameEl.textContent = entry.text || entry.id;
            flush();
          });
          const urlInput = el2("input", "tk-input tk-input-mono");
          urlInput.type = "text";
          if (isHotlink) {
            urlInput.value = entry.url || "";
            urlInput.addEventListener("change", () => {
              entry.url = urlInput.value.trim();
              code.textContent = entry.url;
              if (isCustom) {
                preview.innerHTML = icon(hotlinkIcon(entry));
                iconPicker?.sync();
              }
              flush();
            });
          } else {
            urlInput.value = def.getUrl ? def.getUrl("SID", "PARENT") : `${entry.key} (Action)`;
            urlInput.readOnly = true;
          }
          const tooltipInput = el2("input", "tk-input");
          tooltipInput.type = "text";
          tooltipInput.value = isHotlink ? entry.tooltip || "" : entry.tooltip !== void 0 ? entry.tooltip : def.title || "";
          tooltipInput.addEventListener("change", () => {
            entry.tooltip = tooltipInput.value.trim();
            flush();
          });
          const targetSelect = SettingsUI._select({
            value: entry.target || "inline",
            options: [
              { value: "inline", label: "Same Tab" },
              { value: "background", label: "New Background Tab" }
            ],
            onChange: (value) => {
              entry.target = value;
              flush();
            }
          });
          details.append(
            miniField(isHotlink ? "Link Text" : "Badge Text", textInput),
            miniField(isHotlink ? "Link URL" : "Badge Key / Type", urlInput),
            miniField("Tooltip", tooltipInput),
            miniField("Opens In", targetSelect)
          );
          const iconPicker = isCustom ? SettingsUI._iconPicker({
            getValue: () => hotlinkIcon(entry),
            onChange: (name2) => {
              entry.icon = name2;
              preview.innerHTML = icon(name2);
              flush();
            }
          }) : null;
          if (iconPicker) details.appendChild(iconPicker.field);
          row.addEventListener("mousedown", (e) => {
            row.draggable = !e.target.closest(NO_DRAG_SELECTOR);
          });
          row.addEventListener("mouseup", () => {
            if (dragFrom === null) row.draggable = false;
          });
          row.addEventListener("dragstart", (e) => {
            if (!row.draggable) return;
            dragFrom = idx;
            e.dataTransfer.effectAllowed = "move";
            e.dataTransfer.setData("text/plain", String(idx));
            setTimeout(() => row.classList.add("tk-badge-dragging"), 0);
          });
          row.addEventListener("dragend", () => {
            dragFrom = null;
            row.draggable = false;
            row.classList.remove("tk-badge-dragging");
            listEl.querySelectorAll(".tk-badge-drop").forEach((r) => r.classList.remove("tk-badge-drop"));
          });
          row.addEventListener("dragover", (e) => {
            if (dragFrom === null) return;
            e.preventDefault();
            e.dataTransfer.dropEffect = "move";
            listEl.querySelectorAll(".tk-badge-drop").forEach((r) => r.classList.remove("tk-badge-drop"));
            row.classList.add("tk-badge-drop");
          });
          row.addEventListener("dragleave", () => row.classList.remove("tk-badge-drop"));
          row.addEventListener("drop", (e) => {
            row.classList.remove("tk-badge-drop");
            if (dragFrom === null) return;
            e.preventDefault();
            const srcIdx = dragFrom;
            dragFrom = null;
            move(srcIdx, idx);
          });
          row.append(main, details);
          listEl.appendChild(row);
        });
        if (isHotlink) {
          const addBtn = el2("button", "tk-btn tk-badge-add");
          addBtn.type = "button";
          addBtn.innerHTML = `${icon("plus")}<span>Add Custom Hotlink</span>`;
          addBtn.addEventListener("click", () => {
            const arr = getEntries();
            arr.push({
              id: `custom_${Date.now()}`,
              text: "Link",
              url: "/",
              tooltip: "Custom Link",
              placement: arr.length + 1,
              enabled: true,
              target: "inline"
            });
            flush();
            rebuild();
          });
          listEl.appendChild(addBtn);
        }
      };
      rebuild();
      return wrap;
    },
    _buildQuickLinksSection: () => {
      const pane = el2("div", "tk-section-pane");
      const textRow = (label, key, hint, options = {}) => SettingsUI._fieldRow({
        label,
        hint,
        key,
        applies: "reload",
        control: SettingsUI._textInput({ key, ...options })
      });
      pane.appendChild(
        SettingsUI._group({
          title: "Templates",
          rows: [
            textRow("Friendly Copy Template", "cardFormatterTemplate", TOKEN_HINT, {
              fallback: DEFAULT_CONFIG.global.cardFormatterTemplate
            }),
            textRow("TSV Copy Template", "cardFormatterTSVTemplate", `${TOKEN_HINT}. \\t separates columns.`, {
              fallback: DEFAULT_CONFIG.global.cardFormatterTSVTemplate,
              trim: false
            }),
            textRow("Ignored Tags", "cardFormatterIgnoredTags", "Comma-separated tags left out of the copy, e.g. ASR, LL, TC, CL.", {
              fallback: DEFAULT_CONFIG.global.cardFormatterIgnoredTags
            }),
            textRow("Tag Separator", "cardFormatterTagSeparator", "Between tags in the copy. Blank means one space.", {
              trim: false
            }),
            textRow("Tag Replacements", "cardFormatterTagReplacer", "Comma-separated pairs, e.g. AU: AUTO, TC: CL. The left tag is replaced by the right.", {})
          ]
        })
      );
      const outputMode = SettingsUI._select({
        value: Config.global.cardFormatterOutputMode || "popover",
        options: [
          { value: "popover", label: "Floating Popover" },
          { value: "inline", label: "Inline Buttons" },
          { value: "clipboard", label: "Copy to Clipboard" }
        ],
        onChange: (value) => SettingsUI._setGlobal("cardFormatterOutputMode", value, "reload")
      });
      const linkTarget = SettingsUI._select({
        value: Config.global.cardFormatterLinkTarget || "background",
        options: [
          { value: "background", label: "New Tab in the Background" },
          { value: "focus", label: "New Tab, Switch to It" }
        ],
        onChange: (value) => SettingsUI._setGlobal("cardFormatterLinkTarget", value, "reload")
      });
      pane.appendChild(
        SettingsUI._group({
          title: "Output",
          rows: [
            SettingsUI._fieldRow({
              label: "Output Mode",
              hint: "Copy to Clipboard is only offered when Copy is the only button shown. With other buttons on, the popover is used.",
              control: outputMode,
              applies: "reload",
              key: "cardFormatterOutputMode"
            }),
            SettingsUI._fieldRow({
              label: "Search Links Open In",
              hint: "For Baseball Reference, Card Ladder and Google.",
              control: linkTarget,
              applies: "reload",
              key: "cardFormatterLinkTarget"
            }),
            ...SettingsUI._rangeSpecsFor("quicklinks").map((spec) => SettingsUI._rangeField(spec))
          ]
        })
      );
      const sheetsGroup = SettingsUI._group({
        title: "Google Sheets",
        description: "Where Send to Google Sheet appends rows.",
        rows: [
          textRow("Sheet ID", "cardFormatterGoogleSheetId", "The sheet ID or the full Google Sheets URL."),
          textRow("Worksheet Name", "cardFormatterGoogleSheetWorksheet", "The tab rows are appended to.", {
            fallback: DEFAULT_CONFIG.global.cardFormatterGoogleSheetWorksheet
          }),
          textRow("Apps Script Web App URL", "cardFormatterGoogleSheetWebAppUrl", "The deployed endpoint, ending in /exec.")
        ]
      });
      const switches = {};
      const updateOutputModeState = () => {
        const on = (key) => switches[key]?.getAttribute("aria-checked") === "true";
        const hasSearch = on("cardFormatterShowBRef") || on("cardFormatterShowCardLadder") || on("cardFormatterShowGoogle");
        const clipboardOption = outputMode.querySelector('option[value="clipboard"]');
        if (hasSearch || on("cardFormatterShowTSV") || on("cardFormatterShowGoogleSheet")) {
          outputMode.disabled = false;
          if (clipboardOption) clipboardOption.disabled = true;
          if (Config.global.cardFormatterOutputMode === "clipboard") {
            Config.global.cardFormatterOutputMode = "popover";
            outputMode.value = "popover";
            Log("Config change: global.cardFormatterOutputMode = popover (clipboard invalid for active actions)", "info");
          }
        } else if (on("cardFormatterShowCopy")) {
          outputMode.disabled = false;
          if (clipboardOption) clipboardOption.disabled = false;
        } else {
          if (clipboardOption) clipboardOption.disabled = false;
          outputMode.value = "clipboard";
          outputMode.disabled = true;
          if (Config.global.cardFormatterOutputMode !== "clipboard") {
            Config.global.cardFormatterOutputMode = "clipboard";
          }
        }
        sheetsGroup.classList.toggle("tk-cond-hidden", !on("cardFormatterShowGoogleSheet"));
      };
      const buttonSpecs = [
        ["cardFormatterShowCopy", "Copy", "The friendly copy button.", true],
        ["cardFormatterShowTSV", "TSV Copy", "Copies a tab-separated row.", true],
        ["cardFormatterShowGoogleSheet", "Send to Google Sheets", "Appends a row to the sheet below.", false],
        ["cardFormatterShowBRef", "Baseball Reference", "Searches the player.", true],
        ["cardFormatterShowCardLadder", "Card Ladder", "Searches the card.", true],
        ["cardFormatterShowGoogle", "Google", "Searches the card.", true]
      ];
      const buttonRows = buttonSpecs.map(([key, label, hint, defaultOn]) => {
        const checked = defaultOn ? Config.global[key] !== false : Boolean(Config.global[key]);
        const control = SettingsUI._switch({
          label,
          checked,
          onChange: (on) => {
            Config.global[key] = on;
            Log(`Config change: global.${key} = ${on}`, "info");
            updateOutputModeState();
            SettingsUI._commit("reload");
          }
        });
        switches[key] = control;
        return SettingsUI._fieldRow({ label, hint, control, applies: "reload", key, search: "button show" });
      });
      pane.appendChild(SettingsUI._group({ title: "Buttons Shown", rows: buttonRows }));
      pane.appendChild(sheetsGroup);
      updateOutputModeState();
      return pane;
    },
    _buildFeedbackSection: () => {
      const pane = el2("div", "tk-section-pane");
      const countPill = SettingsUI._pill({ text: "", tone: "muted" });
      const wrap = el2("div", "tk-feedback-list");
      const listEl = el2("div", "tk-badge-rows");
      listEl.setAttribute("role", "list");
      wrap.appendChild(listEl);
      const getMessages = () => {
        if (!Array.isArray(Config.global.positiveFeedbackMessages)) {
          Config.global.positiveFeedbackMessages = clone(DEFAULT_CONFIG.global.positiveFeedbackMessages) || [];
        }
        return Config.global.positiveFeedbackMessages;
      };
      const updateCount = () => {
        const nonEmpty = getMessages().filter((m) => String(m || "").trim().length > 0).length;
        countPill.textContent = `${nonEmpty} Message${nonEmpty === 1 ? "" : "s"}`;
      };
      const rebuild = () => {
        listEl.replaceChildren();
        const messages = getMessages();
        updateCount();
        messages.forEach((msg, idx) => {
          const row = el2("div", "tk-feedback-row");
          row.setAttribute("role", "listitem");
          row.dataset.search = String(msg || "").toLowerCase();
          const input = el2("input", "tk-input");
          input.type = "text";
          input.value = msg;
          input.placeholder = "Enter a positive feedback message...";
          input.setAttribute("aria-label", `Feedback Message ${idx + 1}`);
          input.addEventListener("input", () => {
            messages[idx] = input.value;
            row.dataset.search = input.value.toLowerCase();
            updateCount();
            SettingsUI._commit("live");
          });
          const removeBtn = el2("button", "tk-btn tk-feedback-remove");
          removeBtn.type = "button";
          removeBtn.title = "Remove Message";
          removeBtn.setAttribute("aria-label", `Remove Feedback Message ${idx + 1}`);
          removeBtn.innerHTML = icon("x");
          removeBtn.addEventListener("click", () => {
            messages.splice(idx, 1);
            SettingsUI._commit("live");
            rebuild();
          });
          row.append(input, removeBtn);
          listEl.appendChild(row);
        });
        const addBtn = el2("button", "tk-btn tk-badge-add");
        addBtn.type = "button";
        addBtn.innerHTML = `${icon("plus")}<span>Add Message</span>`;
        addBtn.addEventListener("click", () => {
          messages.push("");
          SettingsUI._commit("live");
          rebuild();
          const inputs = listEl.querySelectorAll("input.tk-input");
          inputs[inputs.length - 1]?.focus();
        });
        listEl.appendChild(addBtn);
      };
      rebuild();
      const group = SettingsUI._group({
        title: "Positive Feedback Messages",
        description: "One message is picked at random when drafting feedback on MemberFeedback.cfm.",
        rows: [wrap],
        aside: countPill
      });
      group.dataset.key = "positiveFeedbackMessages";
      pane.appendChild(group);
      return pane;
    },
    _buildModulesPane: () => {
      const pane = el2("div", "tk-modules-pane");
      pane.id = "tk-settings-modules";
      const activeIds = /* @__PURE__ */ new Set();
      safely("resolveModules", () => resolveModules().forEach((m) => activeIds.add(m.id)));
      const sortedModules = [...ModuleRegistry].sort((a, b) => a.name.localeCompare(b.name)).filter((mod) => Config.modules[mod.id]);
      const filterBar = el2("div", "tk-modules-filter");
      const rows = [];
      let filter = "all";
      const counts = () => ({
        all: sortedModules.length,
        active: sortedModules.filter((m) => activeIds.has(m.id)).length,
        off: sortedModules.filter((m) => !Config.modules[m.id].enabled).length
      });
      const filterOptions = () => {
        const c = counts();
        return [
          { value: "all", label: `All (${c.all})` },
          { value: "active", label: `On This Page (${c.active})` },
          { value: "off", label: `Off (${c.off})` }
        ];
      };
      const applyFilter2 = () => {
        rows.forEach(({ mod, row }) => {
          const show2 = filter === "all" || filter === "active" && activeIds.has(mod.id) || filter === "off" && !Config.modules[mod.id].enabled;
          row.classList.toggle("tk-filter-hidden", !show2);
        });
      };
      const renderFilter = () => {
        const control = SettingsUI._segmented({
          label: "Show Modules",
          options: filterOptions(),
          value: filter,
          onChange: (value) => {
            filter = value;
            applyFilter2();
          }
        });
        filterBar.replaceChildren(control);
      };
      renderFilter();
      pane.appendChild(filterBar);
      const list = el2("div", "tk-modules-list");
      sortedModules.forEach((mod) => {
        const cfg = Config.modules[mod.id];
        const row = el2("div", "tk-settings-module-row tk-accordion-item");
        row.dataset.search = `${mod.name} ${mod.description || ""}`.toLowerCase();
        row.dataset.module = mod.id;
        const header = el2("div", "tk-accordion-header");
        const toggle = SettingsUI._switch({
          label: `Turn ${mod.name} On or Off`,
          checked: Boolean(cfg.enabled),
          onChange: (on) => {
            cfg.enabled = on;
            Log(`Config change: module '${mod.id}' enabled = ${on}`, "info");
            SettingsUI._commit("reload");
            SettingsUI._updateModulesBadge();
            renderFilter();
            applyFilter2();
          }
        });
        const headerLeft = el2("div", "tk-accordion-header-left");
        const nameLine = el2("div", "tk-module-title");
        nameLine.appendChild(el2("span", "tk-module-name", mod.name));
        if (activeIds.has(mod.id)) nameLine.appendChild(SettingsUI._pill({ text: "Active on This Page", tone: "green" }));
        const desc = el2("div", "tk-settings-module-desc", mod.description || "");
        desc.title = mod.description || "";
        headerLeft.append(nameLine, desc);
        const routeCount = (cfg.urlMatch || []).length;
        const meta = el2(
          "span",
          "tk-module-meta",
          routeCount === 0 ? "All Pages" : `${routeCount} ${routeCount === 1 ? "route" : "routes"}`
        );
        const toggleBtn = el2("button", "tk-accordion-toggle-btn");
        toggleBtn.type = "button";
        toggleBtn.setAttribute("aria-expanded", "false");
        toggleBtn.setAttribute("aria-label", `Show Details for ${mod.name}`);
        toggleBtn.innerHTML = icon("chevronDown");
        header.append(toggle, headerLeft, meta, toggleBtn);
        row.appendChild(header);
        const body = el2("div", "tk-accordion-body");
        body.style.display = "none";
        body.id = uid("tk-module-body");
        toggleBtn.setAttribute("aria-controls", body.id);
        const actionKeys = Object.keys(mod.actionLabels || {});
        if (actionKeys.length > 0) {
          const actionsWrap = el2("div", "tk-settings-actions");
          actionsWrap.appendChild(el2("div", "tk-subhead", "Features"));
          actionKeys.forEach((actionKey) => {
            const line2 = el2("div", "tk-action-row");
            const actionSwitch = SettingsUI._switch({
              label: mod.actionLabels[actionKey],
              checked: Boolean(cfg.actions?.[actionKey]),
              onChange: (on) => {
                cfg.actions = cfg.actions || {};
                cfg.actions[actionKey] = on;
                Log(`Config change: module '${mod.id}' action '${actionKey}' = ${on}`, "info");
                SettingsUI._commit("reload");
              }
            });
            line2.append(actionSwitch, el2("span", "", mod.actionLabels[actionKey]));
            actionsWrap.appendChild(line2);
          });
          body.appendChild(actionsWrap);
        }
        const routesWrap = el2("div", "tk-module-routes");
        routesWrap.appendChild(el2("div", "tk-subhead", "Routes"));
        const patterns = cfg.urlMatch || [];
        if (patterns.length === 0) {
          routesWrap.appendChild(el2("div", "tk-settings-hint", "No patterns: runs wherever its own checks pass."));
        } else {
          const ul = el2("ul", "tk-route-preview");
          patterns.slice(0, 4).forEach((r) => {
            const li = el2("li");
            li.appendChild(el2("code", "", `${r.exclude ? "not " : ""}${r.pattern}`));
            ul.appendChild(li);
          });
          if (patterns.length > 4) ul.appendChild(el2("li", "tk-settings-hint", `and ${patterns.length - 4} more`));
          routesWrap.appendChild(ul);
        }
        const editLink = el2("button", "tk-link-btn", "Edit in Developer › Routes");
        editLink.type = "button";
        editLink.addEventListener("click", () => {
          if (!SettingsUI._sections.routes) return;
          SettingsUI._showSection("routes", { focus: true });
          const select = document.getElementById("tk-routes-filter");
          if (select) {
            select.value = mod.id;
            select.dispatchEvent(new Event("change"));
          }
        });
        routesWrap.appendChild(editLink);
        body.appendChild(routesWrap);
        row.appendChild(body);
        header.addEventListener("click", (e) => {
          if (e.target.closest(".tk-switch")) return;
          const isOpen2 = body.style.display !== "none";
          body.style.display = isOpen2 ? "none" : "block";
          toggleBtn.setAttribute("aria-expanded", String(!isOpen2));
          row.classList.toggle("tk-accordion-open", !isOpen2);
        });
        rows.push({ mod, row });
        list.appendChild(row);
      });
      pane.appendChild(list);
      return pane;
    },
    /** Sidebar badge on Modules: enabled / total. */
    _updateModulesBadge: () => {
      const badge = document.getElementById("tk-nav-badge-modules");
      if (!badge) return;
      const ids = ModuleRegistry.map((m) => m.id).filter((id) => Config.modules[id]);
      const enabled = ids.filter((id) => Config.modules[id].enabled).length;
      badge.textContent = `${enabled}/${ids.length}`;
      badge.setAttribute("aria-label", `${enabled} of ${ids.length} On`);
    },
    _buildNetworkSection: () => {
      const pane = el2("div", "tk-section-pane");
      const presetIds = ["polite", "balanced", "fast", "custom"];
      const cards = el2("div", "tk-preset-cards");
      cards.setAttribute("role", "radiogroup");
      cards.setAttribute("aria-label", "Request Pacing Preset");
      const notice = el2("p", "tk-notice");
      notice.setAttribute("role", "status");
      const customBody = el2("div", "tk-custom-body");
      customBody.id = "tk-network-custom";
      const customToggle = el2("button", "tk-disclosure");
      customToggle.type = "button";
      customToggle.setAttribute("aria-controls", customBody.id);
      customToggle.innerHTML = `${icon("chevronDown")}<span>Custom Values</span>`;
      const setCustomOpen = (open) => {
        customToggle.setAttribute("aria-expanded", String(open));
        customBody.classList.toggle("tk-collapsed", !open);
      };
      customToggle.addEventListener(
        "click",
        () => setCustomOpen(customToggle.getAttribute("aria-expanded") !== "true")
      );
      const cardEls = presetIds.map((id) => {
        const card = el2("button", "tk-preset-card");
        card.type = "button";
        card.setAttribute("role", "radio");
        card.dataset.preset = id;
        card.appendChild(el2("span", "tk-preset-name", PACING_PRESET_LABELS[id]));
        const values = PACING_PRESETS[id];
        card.appendChild(
          el2(
            "span",
            "tk-preset-detail",
            values ? `${formatSeconds(values.exportBaseDelayMs)} apart, ${formatSeconds(values.exportJitterMaxMs)} jitter` : "Your own values"
          )
        );
        card.addEventListener("click", () => {
          if (!values) {
            setCustomOpen(true);
            customBody.querySelector("input")?.focus();
            return;
          }
          PACING_KEYS.forEach((key) => {
            Config.global[key] = values[key];
            SettingsUI._rangeRefs[key]?.show(values[key]);
          });
          syncExportConfig();
          Log(`Config change: pacing preset '${id}' applied`, "info");
          SettingsUI._commit("reload");
          refresh();
        });
        card.addEventListener("keydown", (e) => {
          const idx = presetIds.indexOf(id);
          let next = null;
          if (e.key === "ArrowRight" || e.key === "ArrowDown") next = cardEls[(idx + 1) % cardEls.length];
          else if (e.key === "ArrowLeft" || e.key === "ArrowUp") next = cardEls[(idx - 1 + cardEls.length) % cardEls.length];
          if (!next) return;
          e.preventDefault();
          next.focus();
        });
        cards.appendChild(card);
        return card;
      });
      const refresh = () => {
        const preset = detectPacingPreset(Config.global);
        cardEls.forEach((card) => {
          const on = card.dataset.preset === preset;
          card.setAttribute("aria-checked", String(on));
          card.tabIndex = on ? 0 : -1;
        });
        if (preset === "custom") {
          const key = firstCustomPacingKey(Config.global);
          const spec = SettingsUI._fieldSpec(key);
          notice.textContent = `Custom because ${spec.label} is ${formatSeconds(Config.global[key])}. Choose a preset to reset these four values.`;
          notice.hidden = false;
          setCustomOpen(true);
        } else {
          notice.hidden = true;
        }
      };
      SettingsUI._pacingRefresh = refresh;
      const presetRow = el2("div", "tk-preset-wrap");
      presetRow.dataset.search = "pacing preset polite balanced fast custom request spacing";
      presetRow.append(cards, notice);
      pane.appendChild(
        SettingsUI._group({
          title: "Request Pacing",
          description: "How far apart export requests are spaced. Slower is kinder to the site; strain penalties still add on top.",
          rows: [presetRow]
        })
      );
      const groupDefs = GLOBAL_SECTIONS.filter((g) => g.fields.some((f) => f.section === "network"));
      const labels = { pacing: "Pacing", retry: "Retry & Safety", cache: "Cache" };
      const panes = groupDefs.map((g) => {
        const fields = g.fields.filter((f) => f.section === "network");
        const groupPane = el2("div", "tk-seg-pane");
        groupPane.dataset.group = g.id;
        groupPane.appendChild(
          SettingsUI._group({
            title: g.title,
            description: g.description,
            rows: fields.map((spec) => SettingsUI._rangeField(spec))
          })
        );
        return { id: g.id, label: `${labels[g.id] || g.title} (${fields.length})`, pane: groupPane };
      });
      const showPane = (id) => panes.forEach((p) => p.pane.classList.toggle("tk-pane-inactive", p.id !== id));
      const switcher = SettingsUI._segmented({
        label: "Custom Value Group",
        options: panes.map((p) => ({ value: p.id, label: p.label })),
        value: panes[0]?.id,
        onChange: showPane
      });
      customBody.appendChild(switcher);
      panes.forEach((p) => customBody.appendChild(p.pane));
      showPane(panes[0]?.id);
      setCustomOpen(false);
      pane.append(customToggle, customBody);
      const cacheSummary = el2("p", "tk-settings-hint");
      const refreshCache = () => {
        const { sets, rows } = stats(Config.global.exportCacheTtlHours);
        cacheSummary.textContent = sets === 0 ? "Nothing cached. Finished exports are kept for the cache lifetime and reused." : `${sets} set(s), ${rows} row(s) stored. Exporting any of them again makes no requests.`;
      };
      safely("cache stats", refreshCache);
      const purge = createBtn("tk-cache-purge", "Clear Cache", () => {
        clear();
        safely("cache stats", refreshCache);
        showToast({ message: "Export cache cleared.", variant: "success" });
      });
      purge.classList.add("tk-btn");
      const cacheRow = el2("div", "tk-cache-row");
      cacheRow.dataset.search = "export cache clear purge stored";
      cacheRow.append(cacheSummary, purge);
      pane.appendChild(
        SettingsUI._group({
          title: "Export Cache",
          description: "Clearing takes effect at once. The lifetime is under Custom Values › Cache.",
          rows: [cacheRow]
        })
      );
      refresh();
      return pane;
    },
    _buildBackupSection: () => {
      const pane = el2("div", "tk-section-pane");
      const exportBtn = createBtn("tk-xml-export", "Export XML", () => {
        try {
          const xml = configToXml(Config);
          const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = buildSettingsExportFilename();
          a.click();
          URL.revokeObjectURL(url);
          showToast({ variant: "success", message: "Settings exported to XML." });
        } catch (err) {
          showToast({ variant: "error", message: `XML export failed: ${err.message}` });
        }
      });
      exportBtn.classList.add("tk-btn");
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = ".xml,text/xml,application/xml";
      fileInput.hidden = true;
      fileInput.addEventListener("change", async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
          const xmlText = await file.text();
          const imported = xmlToConfig(xmlText);
          Config.schemaVersion = imported.schemaVersion;
          Config.global = imported.global;
          Config.modules = imported.modules;
          syncExportConfig();
          applyTheme();
          SettingsStore.save(Config);
          Log("Settings successfully imported from XML file.", "info");
          SettingsUI._saveState = "reload";
          SettingsUI._renderSaveState();
          showToast({ message: "Settings imported. Reloading the page…", variant: "success" });
          setTimeout(() => window.location.reload(), 1e3);
        } catch (err) {
          showToast({ message: `Import failed: ${err.message}`, variant: "error" });
        }
        fileInput.value = "";
      });
      const importBtn = createBtn("tk-xml-import", "Import XML", () => {
        fileInput.value = "";
        fileInput.click();
      });
      importBtn.classList.add("tk-btn");
      const buttons = el2("div", "tk-button-row");
      buttons.dataset.search = "xml export import backup restore file";
      buttons.append(exportBtn, importBtn, fileInput);
      pane.appendChild(
        SettingsUI._group({
          title: "XML File",
          description: "Includes every global setting (badges, hotlinks and quick links too), each module's on/off state and features, and all route rules. Importing replaces them all and reloads the page.",
          rows: [buttons]
        })
      );
      const help = el2("p", "tk-settings-hint tk-help");
      help.id = "tk-settings-help";
      help.append(`Version ${SettingsUI._version()}. Documentation and issue tracker: `);
      const link = el2("a", "", "github.com/djntechnic/SCToolkit");
      link.href = "https://github.com/djntechnic/SCToolkit";
      link.target = "_blank";
      link.rel = "noopener noreferrer";
      help.appendChild(link);
      pane.appendChild(help);
      return pane;
    },
    // --- Developer sections ----------------------------------------------------
    _buildRoutesSection: () => {
      const pane = el2("div", "tk-section-pane");
      const sorted = [...ModuleRegistry].sort((a, b) => a.name.localeCompare(b.name)).filter((mod) => Config.modules[mod.id]);
      const filter = SettingsUI._select({
        value: "all",
        options: [{ value: "all", label: "All Modules" }, ...sorted.map((m) => ({ value: m.id, label: m.name }))],
        onChange: (value) => {
          groups.forEach(({ id, group }) => group.classList.toggle("tk-filter-hidden", value !== "all" && value !== id));
        }
      });
      filter.id = "tk-routes-filter";
      filter.setAttribute("aria-label", "Show Routes For");
      const bar = el2("div", "tk-routes-filter");
      bar.appendChild(filter);
      pane.appendChild(bar);
      const groups = sorted.map((mod) => {
        const cfg = Config.modules[mod.id];
        const editor = SettingsUI._buildRouteEditor(mod, cfg);
        editor.dataset.search = `${mod.name} ${(cfg.urlMatch || []).map((r) => r.pattern).join(" ")}`.toLowerCase();
        const group = SettingsUI._group({ title: mod.name, rows: [editor] });
        group.dataset.module = mod.id;
        pane.appendChild(group);
        return { id: mod.id, group };
      });
      return pane;
    },
    _buildLoggingSection: () => {
      const pane = el2("div", "tk-section-pane");
      const level = SettingsUI._segmented({
        label: "Console Log Level",
        options: ["debug", "info", "warn", "error"].map((lvl) => ({
          value: lvl,
          label: lvl.charAt(0).toUpperCase() + lvl.slice(1)
        })),
        value: Config.global.logLevel || "info",
        onChange: (value) => {
          Config.global.logLevel = value;
          RuntimeSettings.logLevel = value;
          Log(`Config change: global.logLevel = ${value}`, "info");
          SettingsUI._commit("live");
        }
      });
      const timezone = SettingsUI._select({
        value: Config.global.timezone || "auto",
        options: [
          { value: "auto", label: "Auto (This Browser)" },
          { value: "America/Chicago", label: "US Central (America/Chicago)" },
          { value: "America/New_York", label: "US Eastern (America/New_York)" },
          { value: "America/Denver", label: "US Mountain (America/Denver)" },
          { value: "America/Los_Angeles", label: "US Pacific (America/Los_Angeles)" },
          { value: "UTC", label: "UTC" }
        ],
        onChange: (value) => {
          Config.global.timezone = value;
          RuntimeSettings.timezone = value;
          Log(`Config change: global.timezone = ${value}`, "info");
          SettingsUI._commit("live");
        }
      });
      const format = el2("input", "tk-input tk-input-mono");
      format.type = "text";
      format.value = Config.global.timestampFormat || DEFAULT_CONFIG.global.timestampFormat;
      format.addEventListener("change", () => {
        const value = format.value.trim() || DEFAULT_CONFIG.global.timestampFormat;
        format.value = value;
        Config.global.timestampFormat = value;
        RuntimeSettings.timestampFormat = value;
        Log(`Config change: global.timestampFormat = ${value}`, "info");
        SettingsUI._commit("live");
      });
      pane.appendChild(
        SettingsUI._group({
          title: "Console",
          rows: [
            SettingsUI._fieldRow({
              label: "Console Log Level",
              hint: "Debug shows everything; Error shows only failures. Applies at once.",
              control: level,
              applies: "live",
              key: "logLevel",
              search: "debug info warn error"
            }),
            SettingsUI._fieldRow({
              label: "Log Timezone",
              hint: "Auto uses this browser's timezone, falling back to US Central.",
              control: timezone,
              applies: "live",
              key: "timezone"
            }),
            SettingsUI._fieldRow({
              label: "Log Timestamp Format",
              hint: "Tokens: YYYY, YY, MM, DD, HH, hh, mm, ss, SSS, A, TZ. Blank restores HH:mm:ss.SSS TZ.",
              control: format,
              applies: "live",
              key: "timestampFormat"
            })
          ]
        })
      );
      return pane;
    },
    _buildPerfSection: () => {
      const pane = el2("div", "tk-section-pane");
      pane.appendChild(
        SettingsUI._group({
          title: "Timing and Batching",
          description: "Tuning for slow machines or very large pages.",
          rows: SettingsUI._rangeSpecsFor("perf").map((spec) => SettingsUI._rangeField(spec))
        })
      );
      return pane;
    },
    /** Page facts as [label, value] pairs, shared by the pane and Copy Report. */
    _diagnosticFacts: () => {
      const active = [];
      safely("resolveModules", () => resolveModules().forEach((m) => active.push(m.name)));
      const lastBlock = getValue(BLOCK_TS_KEY, 0);
      const routes = Object.keys(Routes).filter((key) => {
        try {
          return Routes[key]();
        } catch {
          return false;
        }
      });
      const capital = (s) => s ? s.charAt(0).toUpperCase() + s.slice(1) : "";
      const resolved = document.documentElement.getAttribute("data-sctk-theme") || "";
      return [
        ["Version", SettingsUI._version()],
        ["URL", window.location.pathname + window.location.search],
        ["Matched Routes", routes.length ? routes.join(", ") : "none"],
        ["Active Modules", active.length ? `${active.length}: ${active.join(", ")}` : "none on this page"],
        ["Last Block Detected", lastBlock ? new Date(lastBlock).toLocaleString() : "never"],
        [
          "Theme",
          `${capital(Config.global.theme || "auto")}${resolved ? ` (showing ${capital(resolved)})` : ""}`
        ]
      ];
    },
    /**
     * What the script currently thinks about this page.
     *
     * Contract-check results, active-module resolution and the block timestamp
     * otherwise only reach the console, so "the filter didn't appear" could not
     * be told apart from "the module never ran".
     */
    _buildDiagnosticsPane: () => {
      const pane = el2("div", "tk-section-pane");
      pane.id = "tk-settings-diagnostics";
      const facts = SettingsUI._diagnosticFacts();
      const table = el2("dl", "tk-diag-list");
      facts.forEach(([label, value]) => table.append(el2("dt", "", label), el2("dd", "", value)));
      const factsWrap = el2("div", "tk-diag-facts");
      factsWrap.dataset.search = "version url routes active modules block theme";
      factsWrap.appendChild(table);
      pane.appendChild(SettingsUI._group({ title: "This Page", rows: [factsWrap] }));
      const tests = DiagnosticTests.run();
      const passed = tests.filter((t) => t.pass).length;
      const failed = tests.length - passed;
      const testList = el2("ul", "tk-contract-list");
      testList.dataset.search = "self-test pass fail";
      tests.forEach(({ name, pass, detail }) => {
        const item = el2("li", pass ? "ok" : "bad");
        item.innerHTML = icon(pass ? "check" : "x");
        item.append(` ${pass ? "PASS" : "FAIL"} · ${name} · ${detail}`);
        testList.appendChild(item);
      });
      pane.appendChild(
        SettingsUI._group({
          title: "Self-Tests",
          rows: [testList],
          aside: SettingsUI._pill(
            failed === 0 ? { text: `${passed} / ${tests.length} Passed`, tone: "green" } : { text: `${failed} Failed`, tone: "red" }
          )
        })
      );
      const checks = getContractResults();
      const missing = checks.filter((c) => !c.ok).length;
      const checkRows = [];
      if (checks.length === 0) {
        const none = el2("p", "tk-settings-hint", "No checks ran: no modules are active on this page.");
        none.dataset.search = "contract checks";
        checkRows.push(none);
      } else {
        const list = el2("ul", "tk-contract-list");
        list.dataset.search = "contract checks selector missing";
        checks.forEach(({ moduleId, label, ok }) => {
          const item = el2("li", ok ? "ok" : "bad");
          item.innerHTML = icon(ok ? "check" : "x");
          item.append(` ${ok ? "OK" : "MISSING"} · ${moduleId} · ${label}`);
          list.appendChild(item);
        });
        checkRows.push(list);
        if (missing > 0) {
          checkRows.push(
            el2(
              "p",
              "tk-settings-hint",
              `${missing} check(s) failed. If a feature is missing, this is why. Please open a selector-drift issue and paste the report.`
            )
          );
        }
      }
      pane.appendChild(
        SettingsUI._group({
          title: "Page Contract Checks",
          rows: checkRows,
          aside: checks.length === 0 ? void 0 : SettingsUI._pill(missing === 0 ? { text: "All Present", tone: "green" } : { text: `${missing} Missing`, tone: "red" })
        })
      );
      const report = [
        "SCToolkit Diagnostics Report",
        ...facts.map(([label, value]) => `${label}: ${value}`),
        "",
        `Self-Tests: ${passed} / ${tests.length} passed`,
        ...tests.map(({ name, pass, detail }) => `${pass ? "PASS" : "FAIL"} · ${name} · ${detail}`),
        "",
        `Page Contract Checks: ${checks.length === 0 ? "none ran" : `${missing} missing of ${checks.length}`}`,
        ...checks.map(({ moduleId, label, ok }) => `${ok ? "OK" : "MISSING"} · ${moduleId} · ${label}`)
      ].join("\n");
      const copyBtn = el2("button", "tk-btn tk-btn-primary", "Copy Report");
      copyBtn.type = "button";
      copyBtn.id = "tk-diag-copy";
      const fallback = el2("textarea", "tk-tester-textarea tk-report-fallback");
      fallback.readOnly = true;
      fallback.hidden = true;
      fallback.value = report;
      fallback.setAttribute("aria-label", "Diagnostics Report");
      const showFallback = () => {
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
      };
      copyBtn.addEventListener("click", async () => {
        const clipboard = window.navigator?.clipboard;
        if (!clipboard?.writeText) {
          showFallback();
          return;
        }
        try {
          await clipboard.writeText(report);
          copyBtn.textContent = "Copied";
          setTimeout(() => {
            copyBtn.textContent = "Copy Report";
          }, COPIED_LABEL_MS);
        } catch {
          showFallback();
        }
      });
      const copyRow = el2("div", "tk-copy-row");
      copyRow.dataset.search = "copy report clipboard";
      copyRow.append(
        copyBtn,
        el2("p", "tk-settings-hint", "Copies only what this page shows: no settings values, pins or tokens."),
        fallback
      );
      pane.appendChild(SettingsUI._group({ title: "Report", rows: [copyRow] }));
      return pane;
    },
    _buildRouteEditor: (mod, cfg) => {
      const wrap = document.createElement("div");
      wrap.className = "tk-route-editor";
      const title = document.createElement("div");
      title.className = "tk-route-editor-title";
      title.textContent = "Route Patterns";
      wrap.appendChild(title);
      const rowsEl = document.createElement("div");
      rowsEl.className = "tk-route-rows";
      wrap.appendChild(rowsEl);
      const errorEl = document.createElement("div");
      errorEl.className = "tk-route-error";
      const commit = debounce(() => {
        const rules = [];
        const errors = [];
        Array.from(rowsEl.children).forEach((rowEl, idx) => {
          const input = rowEl.querySelector('input[type="text"]');
          const select = rowEl.querySelector("select");
          const pattern = input.value.trim();
          rowEl.classList.remove("tk-route-row-invalid");
          if (!pattern) return;
          try {
            new RegExp(pattern, "i");
            rules.push({ pattern, exclude: select.value === "exclude" });
          } catch (error) {
            rowEl.classList.add("tk-route-row-invalid");
            errors.push(`Row ${idx + 1}: ${error.message}`);
          }
        });
        if (errors.length > 0) {
          errorEl.textContent = errors.join(" · ");
          return;
        }
        errorEl.textContent = "";
        cfg.urlMatch = rules;
        Log(
          `Config change: module '${mod.id}' urlMatch updated (${rules.length} rule(s))`,
          "info"
        );
        SettingsUI._commit("reload");
      }, 500);
      const addRow = (pattern, exclude) => {
        const rowEl = document.createElement("div");
        rowEl.className = "tk-route-row";
        const input = document.createElement("input");
        input.type = "text";
        input.value = pattern || "";
        input.placeholder = "regex pattern (matches full page URL)";
        input.addEventListener("input", commit);
        const select = document.createElement("select");
        select.title = "Include: page must match this pattern. Exclude: page must NOT match this pattern.";
        [
          ["include", "Include"],
          ["exclude", "Exclude"]
        ].forEach(([value, text]) => {
          const opt = document.createElement("option");
          opt.value = value;
          opt.textContent = text;
          if (value === "exclude" === !!exclude) opt.selected = true;
          select.appendChild(opt);
        });
        select.addEventListener("change", commit);
        const removeBtn = document.createElement("button");
        removeBtn.type = "button";
        removeBtn.className = "tk-route-remove-btn";
        removeBtn.innerHTML = icon("x");
        removeBtn.title = "Remove This Pattern";
        removeBtn.setAttribute("aria-label", "Remove This Pattern");
        removeBtn.addEventListener("click", () => {
          rowEl.remove();
          commit();
        });
        rowEl.appendChild(input);
        rowEl.appendChild(select);
        rowEl.appendChild(removeBtn);
        rowsEl.appendChild(rowEl);
      };
      const existing = cfg.urlMatch || [];
      if (existing.length === 0) {
        addRow("", false);
      } else {
        existing.forEach((r) => addRow(r.pattern, r.exclude));
      }
      const addBtn = document.createElement("button");
      addBtn.type = "button";
      addBtn.className = "tk-route-add-btn";
      addBtn.innerHTML = `${icon("plus")}<span>Add Pattern</span>`;
      addBtn.addEventListener("click", () => addRow("", false));
      wrap.appendChild(errorEl);
      wrap.appendChild(addBtn);
      return wrap;
    },
    _buildRegexPane: () => {
      const pane = document.createElement("div");
      pane.id = "tk-settings-regex-tester";
      pane.className = "tk-tester-pane";
      const desc = document.createElement("div");
      desc.className = "tk-settings-hint";
      desc.textContent = "Build, test, and evaluate regular expressions in real-time with pattern presets, flag toggles, visual match highlighting, and capture group details.";
      pane.appendChild(desc);
      const patternRow = document.createElement("div");
      patternRow.className = "tk-tester-row";
      const patternInputWrap = document.createElement("div");
      patternInputWrap.className = "tk-tester-row-input";
      const patternLabel = document.createElement("label");
      patternLabel.className = "tk-tester-label";
      patternLabel.textContent = "RegEx Pattern";
      const patternInput = document.createElement("input");
      patternInput.type = "text";
      patternInput.className = "tk-tester-input";
      patternInput.placeholder = "e.g. /viewcollection.*\\.cfm or PageIndex=(\\d+)";
      patternInput.value = "/viewcollectionmode\\.cfm";
      patternInputWrap.append(patternLabel, patternInput);
      patternRow.appendChild(patternInputWrap);
      const flagsWrap = document.createElement("div");
      flagsWrap.className = "tk-regex-flags";
      const flagValues = { i: true, g: false, m: false, s: false, u: false };
      ["i", "g", "m", "s", "u"].forEach((flag) => {
        const label = document.createElement("label");
        label.className = "tk-regex-flag-label";
        label.title = `Flag ${flag}`;
        const cb = document.createElement("input");
        cb.type = "checkbox";
        cb.checked = flagValues[flag];
        cb.addEventListener("change", () => {
          flagValues[flag] = cb.checked;
          updateRegex();
        });
        label.append(cb, document.createTextNode(flag));
        flagsWrap.appendChild(label);
      });
      patternRow.appendChild(flagsWrap);
      pane.appendChild(patternRow);
      const presetsWrap = document.createElement("div");
      presetsWrap.className = "tk-preset-chips";
      const presets = [
        { name: "Checklist", pattern: "/checklist\\.cfm" },
        { name: "View Collection", pattern: "/viewcollectionmode\\.cfm" },
        {
          name: "For Sale / Trade",
          pattern: "/viewcollectionforsaletrade\\.cfm"
        },
        { name: "Wantlist", pattern: "/viewcollectionwantlist\\.cfm" },
        { name: "Add Multiples", pattern: "/collectionaddmultiples" },
        { name: "Inserts", pattern: "/inserts\\.cfm" },
        { name: "ViewSet", pattern: "/viewset\\.cfm" },
        { name: "SID Capture", pattern: "/sid/(\\d+)" }
      ];
      presets.forEach((p) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "tk-preset-chip";
        chip.textContent = p.name;
        chip.title = `Use pattern: ${p.pattern}`;
        chip.addEventListener("click", () => {
          patternInput.value = p.pattern;
          updateRegex();
        });
        presetsWrap.appendChild(chip);
      });
      pane.appendChild(presetsWrap);
      const subjectWrap = document.createElement("div");
      subjectWrap.className = "tk-settings-field";
      const subjectLabel = document.createElement("label");
      subjectLabel.textContent = "Test Subject / URL";
      const subjectInput = document.createElement("textarea");
      subjectInput.className = "tk-tester-textarea";
      subjectInput.placeholder = "Type or paste test string/URL here...";
      subjectInput.value = "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards&CollectionID=6";
      subjectWrap.append(subjectLabel, subjectInput);
      pane.appendChild(subjectWrap);
      const statusBar = document.createElement("div");
      statusBar.className = "tk-tester-status-bar";
      const statusText = document.createElement("span");
      statusText.textContent = "Status";
      const statusBadge = document.createElement("span");
      statusBadge.className = "tk-status-badge unmatched";
      statusBadge.textContent = "NO MATCH";
      statusBar.append(statusText, statusBadge);
      pane.appendChild(statusBar);
      const highlightTitle = document.createElement("div");
      highlightTitle.className = "tk-route-editor-title";
      highlightTitle.textContent = "Matched Output Highlight";
      pane.appendChild(highlightTitle);
      const highlightBox = document.createElement("div");
      highlightBox.className = "tk-regex-highlight-box";
      pane.appendChild(highlightBox);
      const groupsTitle = document.createElement("div");
      groupsTitle.className = "tk-route-editor-title";
      groupsTitle.textContent = "Capture Groups Breakdown";
      pane.appendChild(groupsTitle);
      const groupsContainer = document.createElement("div");
      groupsContainer.className = "tk-tester-scroll";
      pane.appendChild(groupsContainer);
      function updateRegex() {
        const patStr = patternInput.value.trim();
        const subjectStr = subjectInput.value;
        const flagsStr = Object.keys(flagValues).filter((f) => flagValues[f]).join("");
        highlightBox.innerHTML = "";
        groupsContainer.innerHTML = "";
        if (!patStr) {
          statusBadge.className = "tk-status-badge disabled";
          statusBadge.textContent = "NO PATTERN";
          highlightBox.textContent = subjectStr;
          return;
        }
        let re;
        try {
          re = new RegExp(patStr, flagsStr);
        } catch (err) {
          statusBadge.className = "tk-status-badge error";
          statusBadge.textContent = `SYNTAX ERROR: ${err.message}`;
          highlightBox.textContent = subjectStr;
          return;
        }
        const esc = (str) => String(str).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
        const matches = [];
        if (re.global) {
          let m;
          while ((m = re.exec(subjectStr)) !== null) {
            matches.push(m);
            if (m.index === re.lastIndex) re.lastIndex++;
          }
        } else {
          const m = re.exec(subjectStr);
          if (m) matches.push(m);
        }
        if (matches.length === 0) {
          statusBadge.className = "tk-status-badge unmatched";
          statusBadge.textContent = "NO MATCH";
          highlightBox.textContent = subjectStr;
          return;
        }
        statusBadge.className = "tk-status-badge matched";
        statusBadge.textContent = `MATCHED (${matches.length} match${matches.length > 1 ? "es" : ""})`;
        let html = "";
        let lastIndex = 0;
        matches.forEach((m) => {
          const start = m.index;
          const end = start + m[0].length;
          html += esc(subjectStr.slice(lastIndex, start));
          html += `<mark class="tk-regex-match-hl">${esc(m[0])}</mark>`;
          lastIndex = end;
        });
        html += esc(subjectStr.slice(lastIndex));
        highlightBox.innerHTML = html;
        const tbl = document.createElement("table");
        tbl.className = "tk-regex-groups-table";
        tbl.innerHTML = `
        <thead>
          <tr>
            <th>Match #</th>
            <th>Group</th>
            <th>Value</th>
            <th>Range</th>
          </tr>
        </thead>
        <tbody></tbody>
      `;
        const tbody = tbl.querySelector("tbody");
        matches.forEach((m, mIdx) => {
          m.forEach((val, gIdx) => {
            const tr = document.createElement("tr");
            const groupName = gIdx === 0 ? "0 (Full)" : `$${gIdx}`;
            const start = gIdx === 0 ? m.index : "-";
            const end = gIdx === 0 ? m.index + m[0].length : "-";
            const rangeStr = start !== "-" ? `[${start}, ${end}]` : "-";
            tr.innerHTML = `
            <td>#${mIdx + 1}</td>
            <td><strong>${groupName}</strong></td>
            <td><code>${esc(val !== void 0 ? val : "")}</code></td>
            <td>${rangeStr}</td>
          `;
            tbody.appendChild(tr);
          });
        });
        groupsContainer.appendChild(tbl);
      }
      patternInput.addEventListener("input", updateRegex);
      subjectInput.addEventListener("input", updateRegex);
      updateRegex();
      return pane;
    },
    _buildRouteTesterPane: () => {
      const pane = document.createElement("div");
      pane.id = "tk-settings-route-tester";
      pane.className = "tk-tester-pane";
      const desc = document.createElement("div");
      desc.className = "tk-settings-hint";
      desc.textContent = "Test any page URL against all module route matching rules to evaluate which modules will run on that page.";
      pane.appendChild(desc);
      const urlWrap = document.createElement("div");
      urlWrap.className = "tk-settings-field";
      const urlLabel = document.createElement("label");
      urlLabel.textContent = "Target Page URL";
      const urlRow = document.createElement("div");
      urlRow.className = "tk-tester-row";
      const urlInput = document.createElement("input");
      urlInput.type = "text";
      urlInput.className = "tk-tester-input tk-tester-row-input";
      urlInput.placeholder = "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards";
      urlInput.value = typeof window !== "undefined" ? window.location.href : "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards";
      const useCurrentBtn = document.createElement("button");
      useCurrentBtn.type = "button";
      useCurrentBtn.className = "tk-route-add-btn";
      useCurrentBtn.textContent = "Current Page";
      useCurrentBtn.addEventListener("click", () => {
        if (typeof window !== "undefined") {
          urlInput.value = window.location.href;
          updateRouteTester();
        }
      });
      urlRow.append(urlInput, useCurrentBtn);
      urlWrap.append(urlLabel, urlRow);
      pane.appendChild(urlWrap);
      const samplesWrap = document.createElement("div");
      samplesWrap.className = "tk-preset-chips";
      const samples = [
        {
          name: "Checklist",
          url: "https://www.tcdb.com/Checklist.cfm/sid/11172"
        },
        {
          name: "View Collection",
          url: "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards&CollectionID=6"
        },
        {
          name: "For Sale / Trade",
          url: "https://www.tcdb.com/ViewCollectionForSaleTrade.cfm?Member=djncards"
        },
        {
          name: "Add Multiples",
          url: "https://www.tcdb.com/CollectionAddMultiplesText.cfm?SetID=11172"
        },
        { name: "Inserts", url: "https://www.tcdb.com/Inserts.cfm/sid/11172" }
      ];
      samples.forEach((s) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "tk-preset-chip";
        chip.textContent = s.name;
        chip.addEventListener("click", () => {
          urlInput.value = s.url;
          updateRouteTester();
        });
        samplesWrap.appendChild(chip);
      });
      pane.appendChild(samplesWrap);
      const cardsContainer = document.createElement("div");
      cardsContainer.className = "tk-route-cards";
      pane.appendChild(cardsContainer);
      function updateRouteTester() {
        const testUrl = urlInput.value.trim();
        cardsContainer.innerHTML = "";
        if (!testUrl) {
          const empty = document.createElement("div");
          empty.className = "tk-settings-hint";
          empty.textContent = "Enter a URL above to evaluate module matching.";
          cardsContainer.appendChild(empty);
          return;
        }
        ModuleRegistry.forEach((mod) => {
          const cfg = Config.modules[mod.id];
          if (!cfg) return;
          const card = document.createElement("div");
          card.className = "tk-route-card";
          const header = document.createElement("div");
          header.className = "tk-route-card-header";
          const titleEl = document.createElement("div");
          titleEl.className = "tk-route-card-title";
          titleEl.textContent = mod.name;
          let isMatch = false;
          let throwsError = false;
          try {
            isMatch = testUrlMatch(cfg.urlMatch, testUrl);
          } catch {
            throwsError = true;
          }
          const badge = document.createElement("span");
          if (isMatch && !throwsError) {
            badge.className = "tk-status-badge matched";
            badge.textContent = "MATCH";
          } else {
            badge.className = "tk-status-badge unmatched";
            badge.textContent = "NO MATCH";
          }
          header.append(titleEl, badge);
          card.appendChild(header);
          const rulesList = document.createElement("div");
          rulesList.className = "tk-route-rules-list";
          if (!cfg.urlMatch || cfg.urlMatch.length === 0) {
            const rItem = document.createElement("div");
            rItem.className = "tk-route-rule-item pass";
            rItem.textContent = "✓ No route rules defined — matches all URLs by default";
            rulesList.appendChild(rItem);
          } else {
            cfg.urlMatch.forEach((rule) => {
              let ruleMatches = false;
              try {
                ruleMatches = new RegExp(rule.pattern, "i").test(testUrl);
              } catch {
                ruleMatches = false;
              }
              const rItem = document.createElement("div");
              if (rule.exclude) {
                rItem.className = ruleMatches ? "tk-route-rule-item fail" : "tk-route-rule-item";
                rItem.textContent = ruleMatches ? `✗ Exclude match: "${rule.pattern}" (EXCLUDED)` : `— Exclude rule: "${rule.pattern}" (Passed)`;
              } else {
                rItem.className = ruleMatches ? "tk-route-rule-item pass" : "tk-route-rule-item";
                rItem.textContent = ruleMatches ? `✓ Include match: "${rule.pattern}" (MATCHED)` : `— Include rule: "${rule.pattern}" (Not Matched)`;
              }
              rulesList.appendChild(rItem);
            });
          }
          card.appendChild(rulesList);
          cardsContainer.appendChild(card);
        });
      }
      urlInput.addEventListener("input", updateRouteTester);
      updateRouteTester();
      return pane;
    },
    _version: () => getAppVersion()
  };
  var GLOBAL_SECTIONS = [
    {
      id: "pacing",
      title: "Network Pacing & Rate Limits",
      description: "Configure request spacing, random jitter, cross-tab serialization, and adaptive server strain thresholds.",
      fields: [
        {
          label: "Export Base Delay",
          key: "exportBaseDelayMs",
          section: "network",
          applies: "reload",
          min: 500,
          max: 5e3,
          step: 50,
          unit: "ms",
          hint: "Minimum wait between paginated fetch requests. Configures fundamental request pacing."
        },
        {
          label: "Export Jitter",
          key: "exportJitterMaxMs",
          section: "network",
          applies: "reload",
          min: 0,
          max: 2e3,
          step: 50,
          unit: "ms",
          hint: "Random amount added on top of base delay to randomize request cadence and avoid WAF fingerprinting."
        },
        {
          label: "Pagination Throttle Start Page",
          key: "paginationThrottleStartPage",
          section: "network",
          applies: "reload",
          min: 1,
          max: 50,
          step: 1,
          unit: " pages",
          hint: "Page threshold at which request pacing and throttling delays activate during auto-pagination."
        },
        {
          label: "Pacing Strain Penalty Step",
          key: "pacingPenaltyStepMs",
          section: "network",
          applies: "reload",
          min: 100,
          max: 2e3,
          step: 50,
          unit: "ms",
          hint: "Adaptive penalty step added to pacing delay whenever server strain (slow response or throttle) is detected."
        },
        {
          label: "Pacing Strain Penalty Ceiling",
          key: "pacingPenaltyCapMs",
          section: "network",
          applies: "reload",
          min: 1e3,
          max: 3e4,
          step: 500,
          unit: "ms",
          hint: "Upper ceiling on accumulated server strain penalty."
        },
        {
          label: "Pacing Slow Response Latency",
          key: "pacingSlowResponseMs",
          section: "network",
          applies: "reload",
          min: 1e3,
          max: 1e4,
          step: 250,
          unit: "ms",
          hint: "Response latency threshold above which a fetch is flagged as server strain."
        },
        {
          label: "Pacing Latency Sample Window",
          key: "pacingSampleWindow",
          section: "network",
          applies: "reload",
          min: 3,
          max: 50,
          step: 1,
          unit: " samples",
          hint: "Number of recent response latency samples used to compute rolling median latency."
        },
        {
          label: "Pacing Strain Relief Step",
          key: "pacingReliefStepMs",
          section: "network",
          applies: "reload",
          min: 10,
          max: 500,
          step: 10,
          unit: "ms",
          hint: "Amount subtracted from strain penalty per successful, unremarkable response."
        },
        {
          label: "Cross-Tab Throttle Wait Slice",
          key: "throttleMaxSliceMs",
          section: "network",
          applies: "reload",
          min: 50,
          max: 1e3,
          step: 25,
          unit: "ms",
          hint: "Slice interval before re-evaluating cross-tab request slot locks."
        },
        {
          label: "Hierarchy Export Min Delay",
          key: "exportHierarchyMinDelayMs",
          section: "network",
          applies: "reload",
          min: 1e3,
          max: 3e4,
          step: 500,
          unit: "ms",
          hint: "Minimum delay before fetching each parent set in hierarchy export."
        },
        {
          label: "Hierarchy Export Max Delay",
          key: "exportHierarchyMaxDelayMs",
          section: "network",
          applies: "reload",
          min: 1e3,
          max: 6e4,
          step: 500,
          unit: "ms",
          hint: "Maximum delay before fetching each parent set in hierarchy export."
        }
      ]
    },
    {
      id: "retry",
      title: "Retry & Safety Safeguards",
      description: "Manage retry backoffs, request timeouts, pagination limits, and anti-scraping cooldown protection.",
      fields: [
        {
          label: "Max Retries per Page",
          key: "exportMaxRetries",
          section: "network",
          applies: "reload",
          min: 0,
          max: 8,
          step: 1,
          unit: "",
          hint: "Retry attempts for a single page on HTTP 429/503 before the export fails."
        },
        {
          label: "Retry Backoff — Base",
          key: "exportBackoffBaseMs",
          section: "network",
          applies: "reload",
          min: 250,
          max: 5e3,
          step: 250,
          unit: "ms",
          hint: "Starting wait before the first retry; doubles on each subsequent attempt up to the cap below."
        },
        {
          label: "Retry Backoff — Cap",
          key: "exportBackoffCapMs",
          section: "network",
          applies: "reload",
          min: 2e3,
          max: 6e4,
          step: 1e3,
          unit: "ms",
          hint: "Upper limit on the doubling backoff delay, regardless of retry count."
        },
        {
          label: "Pagination Safety Ceiling",
          key: "exportMaxPages",
          section: "network",
          applies: "reload",
          min: 20,
          max: 500,
          step: 10,
          unit: " pages",
          hint: "Hard stop on discovered page count — protects against runaway fetch loops on massive sets."
        },
        {
          label: "Request Timeout",
          key: "exportRequestTimeoutMs",
          section: "network",
          applies: "reload",
          min: 5e3,
          max: 12e4,
          step: 5e3,
          unit: "ms",
          hint: "Abandon a single request that never answers. Without this a hung request stalls the whole queue indefinitely."
        },
        {
          label: "Anti-Scraping Cooldown",
          key: "exportBlockCooldownMinutes",
          section: "network",
          applies: "reload",
          min: 0,
          max: 30,
          step: 1,
          unit: " min",
          hint: "After a detected block (captcha/verification page), refuse new exports for this long. 0 disables the cooldown."
        }
      ]
    },
    {
      id: "cache",
      title: "Local Storage & Caching",
      description: "Configure local browser cache retention, TTL, and storage limits for exported sets.",
      fields: [
        {
          label: "Export Cache Lifetime",
          key: "exportCacheTtlHours",
          section: "network",
          applies: "reload",
          min: 0,
          max: 168,
          step: 1,
          unit: " h",
          hint: "Re-exporting a set within this window reuses the stored result and makes no requests at all. 0 disables caching."
        },
        {
          label: "Export Cache Max Entries",
          key: "exportCacheMaxEntries",
          section: "network",
          applies: "reload",
          min: 5,
          max: 100,
          step: 5,
          unit: " sets",
          hint: "Maximum number of exported set results retained in local storage cache."
        },
        {
          label: "Export Cache Max Rows",
          key: "exportCacheMaxRows",
          section: "network",
          applies: "reload",
          min: 1e3,
          max: 1e5,
          step: 1e3,
          unit: " rows",
          hint: "Maximum rows allowed for a single set before cache storage skips saving it."
        }
      ]
    },
    {
      id: "uiperf",
      title: "UI & Performance Settings",
      description: "Customize UI toast notifications, page component delays, debounces, and batch rendering chunk sizes.",
      fields: [
        {
          label: "Toast Display Duration",
          key: "toastDurationMs",
          section: "general",
          applies: "live",
          min: 1500,
          max: 1e4,
          step: 250,
          unit: "ms",
          hint: "How long status/confirmation toasts stay visible before fading out."
        },
        {
          label: "Toast Stack Limit",
          key: "toastStackLimit",
          section: "general",
          applies: "live",
          min: 1,
          max: 10,
          step: 1,
          unit: " toasts",
          hint: "Maximum number of toast notifications allowed to stack on screen simultaneously."
        },
        {
          label: "Checklist Filter Debounce",
          key: "checklistFilterDebounceMs",
          section: "perf",
          applies: "reload",
          min: 0,
          max: 500,
          step: 25,
          unit: "ms",
          hint: "Delay after typing stops before the real-time table filter re-scans rows."
        },
        {
          label: "Pagination Loader Delay",
          key: "paginationLoaderDelayMs",
          section: "perf",
          applies: "reload",
          min: 300,
          max: 3e3,
          step: 100,
          unit: "ms",
          hint: "Fixed wait before the CSV export button is enabled on paginated pages."
        },
        {
          label: "Add Multiples Focus Deadline",
          key: "addMultiplesFocusDeadlineMs",
          section: "perf",
          applies: "reload",
          min: 300,
          max: 5e3,
          step: 100,
          unit: "ms",
          hint: "Timeout deadline for auto-focusing quantity input fields on Add Multiples forms."
        },
        {
          label: "Set List Enhancer Chunk Size",
          key: "setListEnhancerChunkSize",
          section: "perf",
          applies: "reload",
          min: 5,
          max: 100,
          step: 5,
          unit: " links",
          hint: "Batch rendering chunk size for injecting set list link badges."
        },
        {
          label: "Settings Save Debounce",
          key: "settingsSaveDebounceMs",
          section: "perf",
          applies: "live",
          min: 100,
          max: 2e3,
          step: 100,
          unit: "ms",
          hint: "How long to wait after the last settings change before writing to storage."
        },
        {
          label: "Card Formatter Popover Duration",
          key: "cardFormatterPopoverDurationMs",
          section: "quicklinks",
          applies: "live",
          min: 1e3,
          max: 1e4,
          step: 500,
          unit: "ms",
          hint: "How long the floating copy popover stays visible before auto-dismissing."
        }
      ]
    }
  ];

  // src/ui/palette.js
  var OVERLAY_ID = "tk-palette-overlay";
  var MAX_RESULTS = 12;
  function fuzzyScore(query, text) {
    if (query === "") return 0;
    const haystack = text.toLowerCase();
    let score = 0;
    let cursor = 0;
    let previous = -2;
    for (const ch of query) {
      const found = haystack.indexOf(ch, cursor);
      if (found === -1) return -1;
      if (found === previous + 1) score += 3;
      if (found === 0 || /[\s\-_/]/.test(haystack[found - 1])) score += 2;
      score += 1;
      previous = found;
      cursor = found + 1;
    }
    if (haystack.includes(query)) {
      score += 5;
    }
    const finalScore = score - haystack.length / 500;
    return Math.max(0, finalScore);
  }
  function rankCommands(commands, query) {
    const q = query.trim().toLowerCase();
    if (q === "") return commands.slice(0, MAX_RESULTS);
    return commands.map((command) => ({ command, score: fuzzyScore(q, command.label) })).filter(({ score }) => score >= 0).sort((a, b) => b.score - a.score).slice(0, MAX_RESULTS).map(({ command }) => command);
  }
  function buildCommands({ href = window.location.href, pins = Pins.all() } = {}) {
    const commands = [];
    const currentSid = extractSid(href);
    if (currentSid) {
      SHORTCUT_KEYS.forEach((key) => {
        const badge = BADGES[key];
        commands.push({
          label: `This Set: ${badge.title}`,
          hint: "current set",
          run: () => {
            window.location.href = badge.getUrl(currentSid);
          }
        });
      });
      commands.push({
        label: "This Set: Export Checklist to CSV",
        hint: "current set",
        run: () => {
          const fullUrl = Utils.toFullUrl(`/Checklist.cfm/sid/${currentSid}/`);
          Log(`[CLIENT] Command Palette CSV Export requested for current set ID ${currentSid} — ${fullUrl}`, "info", "client");
          exportSetCSV(currentSid, document.title || "Set");
        }
      });
    }
    pins.forEach((pin) => {
      commands.push({
        label: `Pinned: ${pin.name}`,
        hint: pin.year,
        run: () => {
          window.location.href = pin.url;
        }
      });
      commands.push({
        label: `Pinned: Export ${pin.name}`,
        hint: "CSV",
        run: () => {
          const fullUrl = Utils.toFullUrl(pin.url || `/Checklist.cfm/sid/${pin.id}/`);
          Log(`[CLIENT] Command Palette CSV Export requested for pinned set '${pin.name}' (ID ${pin.id}) — ${fullUrl}`, "info", "client");
          exportSetCSV(pin.id, pin.name);
        }
      });
    });
    return commands;
  }
  var isOpen = () => !!document.getElementById(OVERLAY_ID);
  function closePalette() {
    document.getElementById(OVERLAY_ID)?.remove();
  }
  function openPalette(deps = {}) {
    if (isOpen()) return;
    const commands = [
      ...buildCommands(deps),
      { label: "Open Settings", hint: "configuration", run: () => deps.openSettings?.() }
    ];
    const overlay = document.createElement("div");
    overlay.id = OVERLAY_ID;
    overlay.addEventListener("click", (e) => {
      if (e.target === overlay) closePalette();
    });
    const panel2 = document.createElement("div");
    panel2.id = "tk-palette-panel";
    panel2.setAttribute("role", "dialog");
    panel2.setAttribute("aria-modal", "true");
    panel2.setAttribute("aria-label", "SCToolkit Command Palette");
    const input = document.createElement("input");
    input.type = "text";
    input.id = "tk-palette-input";
    input.placeholder = "Search sets and actions...";
    input.setAttribute("aria-label", "Search Sets and Actions");
    input.autocomplete = "off";
    const list = document.createElement("div");
    list.id = "tk-palette-results";
    list.setAttribute("role", "listbox");
    let active = 0;
    let shown = [];
    const render = () => {
      shown = rankCommands(commands, input.value);
      list.innerHTML = "";
      active = Math.min(active, Math.max(shown.length - 1, 0));
      if (shown.length === 0) {
        const empty = document.createElement("div");
        empty.className = "tk-palette-empty";
        empty.textContent = "No matches.";
        list.appendChild(empty);
        return;
      }
      shown.forEach((command, i) => {
        const row = document.createElement("div");
        row.className = `tk-palette-item${i === active ? " active" : ""}`;
        row.setAttribute("role", "option");
        row.setAttribute("aria-selected", String(i === active));
        row.innerHTML = `<span class="tk-palette-label">${Utils.escape.html(command.label)}</span><span class="tk-palette-hint">${Utils.escape.html(command.hint)}</span>`;
        row.addEventListener("click", () => {
          closePalette();
          command.run();
        });
        list.appendChild(row);
      });
    };
    input.addEventListener("input", () => {
      active = 0;
      render();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        closePalette();
        return;
      }
      if (e.key === "Enter") {
        const command = shown[active];
        if (command) {
          closePalette();
          command.run();
        }
        return;
      }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      e.preventDefault();
      if (shown.length === 0) return;
      active = e.key === "ArrowDown" ? (active + 1) % shown.length : (active - 1 + shown.length) % shown.length;
      render();
      list.children[active]?.scrollIntoView({ block: "nearest" });
    });
    panel2.append(input, list);
    overlay.appendChild(panel2);
    document.body.appendChild(overlay);
    render();
    input.focus();
  }
  function initPalette(deps = {}) {
    document.addEventListener("keydown", (e) => {
      if (e.key !== "k" && e.key !== "K") return;
      if (!e.ctrlKey && !e.metaKey) return;
      const el3 = document.activeElement;
      const typing = el3 && (el3.tagName === "INPUT" || el3.tagName === "TEXTAREA" || el3.isContentEditable);
      if (typing && el3.id !== "tk-palette-input") return;
      e.preventDefault();
      if (isOpen()) closePalette();
      else openPalette(deps);
    });
  }

  // src/main.js
  async function boot() {
    const claim = claimPage(document, getAppVersion(), [TOOLBAR_ID]);
    if (!claim.claimed) {
      const other = claim.runningVersion ? `v${claim.runningVersion}` : "an earlier release";
      console.warn(
        `[SCToolkit] ${other} is already running on this page, so v${getAppVersion()} did not start. Disable the extra copy in your userscript manager.`
      );
      return;
    }
    initConfig();
    initTheme();
    Log("Starting core execution sequence");
    Toolbar.init();
    SettingsUI.init();
    initPalette({ openSettings: () => SettingsUI.open() });
    const activeModules = resolveModules();
    const loadedModuleNames = [];
    const pendingAsyncTasks = [];
    activeModules.forEach((mod) => {
      try {
        Log(`Module init starting: ${mod.name}`, "debug");
        const result = mod.init();
        if (mod.isAsync) pendingAsyncTasks.push(result);
        loadedModuleNames.push(mod.name);
      } catch (error) {
        Log(`Module '${mod.name}' failed to initialize: ${error.message}`, "error");
      }
    });
    if (pendingAsyncTasks.length > 0) {
      await Promise.all(pendingAsyncTasks);
    }
    EXPORT_BUTTON_IDS.forEach(enableAction);
    setStatus(
      `${loadedModuleNames.length} Modules Active`,
      `Active Modules:
• ${loadedModuleNames.join("\n• ")}`,
      loadedModuleNames
    );
    showToast({
      message: `<b>SCToolkit Active</b> <span class="tk-toast-hint">Ctrl+K</span><ul>${loadedModuleNames.map((m) => `<li>${Utils.escape.html(m)}</li>`).join("")}</ul>`,
      location: "bottom-right",
      variant: "warn"
    });
    Log(`Core execution sequence complete. ${loadedModuleNames.length} modules loaded: ${loadedModuleNames.join(", ")}`);
  }
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", boot);
  } else {
    boot();
  }
})();
