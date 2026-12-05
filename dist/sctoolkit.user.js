// ==UserScript==
// @name         SCToolkit
// @namespace    https://github.com/djntechnic/SCToolkit
// @version      0.2.0-beta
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
    schemaVersion: 4,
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
          { pattern: "/viewallc\\.cfm", exclude: false }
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
        urlMatch: [{ pattern: "/yourtransactions\\.cfm", exclude: false }],
        actions: {
          packingSlipControl: true,
          conflictHighlighter: true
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
  var SettingsStore = {
    STORAGE_KEY: "tk_config_v1",
    cloneDefaults: () => JSON.parse(JSON.stringify(DEFAULT_CONFIG)),
    load: () => {
      const stored = getValue(SettingsStore.STORAGE_KEY, null);
      if (!stored) return SettingsStore.cloneDefaults();
      return SettingsStore.migrate(stored);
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
        if (validGlobalKeys.has(key)) {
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
  function configToXml(config) {
    let xml = '<?xml version="1.0" encoding="UTF-8"?>\n';
    xml += `<sctoolkit-settings schemaVersion="${config.schemaVersion || DEFAULT_CONFIG.schemaVersion}">
`;
    xml += "  <global>\n";
    if (config.global) {
      Object.entries(config.global).forEach(([k, v]) => {
        xml += `    <${k}>${escapeXml(v)}</${k}>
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
    return (...args) => {
      clearTimeout(timer);
      timer = setTimeout(() => fn(...args), waitMs);
    };
  }

  // src/modules/inputOptimization.js
  var InputIndex = {
    /** @type {() => HTMLInputElement[]} */
    getValidInputs: () => []
  };
  var INPUT_SELECTOR = "input[type='text' i], input[type='number' i], input:not([type])";
  function isEligibleInput(el2) {
    if (!el2) return false;
    const type = el2.type ? el2.type.toLowerCase() : "text";
    if (type !== "text" && type !== "number") return false;
    if (el2.readOnly || el2.disabled || el2.hidden || el2.getAttribute("hidden") !== null) return false;
    if (el2.name && el2.name.toLowerCase() === "pageindex") return false;
    if (el2.id && el2.id.toLowerCase() === "pageindex") return false;
    return el2.offsetParent !== null || el2.value === "0" || el2.name === "Quantity" || el2.id === "Quantity";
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
    recordContract(
      "inputOptimization",
      `${getValidInputs().length} eligible input(s)`,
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
    loader: {
      size: 12,
      strokeWidth: 2,
      body: '<path d="M21 12a9 9 0 1 1-6.2-8.6"/>'
    }
  };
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

  // src/core/sid.js
  function extractSid(url) {
    if (!url) return null;
    const str = String(url);
    const match = str.match(/(?:sid|setid)[=/](\d+)/i) || str.match(/\/(?:page\/s|s)\/id\/(\d+)/i);
    return match ? match[1] : null;
  }
  function extractParentSid(doc = document, currentSid = null) {
    if (!doc || typeof doc.querySelector !== "function") return null;
    const getHref = (el2) => (el2 ? el2.getAttribute ? el2.getAttribute("href") || el2.href : el2.href : "") || "";
    const isToolkitEl = (el2) => !!(el2 && el2.closest && el2.closest("#sctk-toolbar, [data-sctk], .sctk-element, .tk-dropdown, .tk-pin-item, .tk-injected-badge-group"));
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
      itemElements: "table tr, ul > li, ol > li",
      chrome: ".col-md-3, .col-md-4, nav, .breadcrumb, .navbar, #topnav, #sctk-toolbar, .menu-linksV, .list-unstyled, .set-wrapper, .set-dropdown, #setDropdown, #setList, .offcanvas, .dropdown-menu, .dropdown, .modal, .btn-group"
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
  function buildPrintCollectionFilename({
    includePrice = false,
    part = null,
    date = /* @__PURE__ */ new Date()
  } = {}) {
    const yyyy = date.getFullYear();
    const mm = String(date.getMonth() + 1).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const dateStr = `${yyyy}${mm}${dd}`;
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
      cloneTd.querySelectorAll("figcaption, .figure-caption").forEach((el2) => el2.remove());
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
    describe: () => Pacing.penaltyMs > 0 ? ` (pacing +${Pacing.penaltyMs}ms)` : ""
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
        onStatus(`Throttled — retrying in ${Math.round(backoff / 1e3)}s...`);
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
            const cappedStatus = `Export capped at ${EXPORT_CONFIG.maxPages} pages (Set has ${totalDiscoveredPages})`;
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
      setStatus("Export blocked (cooldown)");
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
      setStatus("Export Complete (cached)");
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
        setStatus("Export cancelled (partial delivered)");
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
        setStatus("Export blocked");
      } else if (error instanceof AbortedError) {
        Log(`Export stopped for ${fullTargetUrl}: ${error.message}`, error.byUser ? "info" : "warn", "client");
        progress.finish(error.byUser ? "Cancelled." : "Timed out.", error.byUser ? "muted" : "error");
        setStatus(error.byUser ? "Export cancelled" : "Export timed out");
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
      setStatus("Export blocked (cooldown)");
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
    setStatus("Parsing parent sets...");
    const parentSets = parseViewAllSets(document, year);
    if (parentSets.length === 0) {
      setStatus("No parent sets found");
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
              setStatus(`Pausing for ${longPauseMinText} min...`);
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
        setStatus("Export cancelled (partial delivered)");
        progress.finish(`Cancelled — ${csvRows.length - 1} records downloaded.`, "warning");
      } else if (error instanceof BlockedError) {
        const parentId = parentSets[networkRequestsMade - 1]?.setId || "";
        const lastUrl = `/Inserts.cfm/sid/${parentId}/`;
        recordBlock(error.message, lastUrl);
        if (csvRows.length > 1) {
          const filename = `${year}_${sport}_SetHierarchy.csv`;
          CSV.download(CSV.toCSV(csvRows), filename);
          setStatus("Export blocked (partial delivered)");
          progress.finish(`Blocked — ${csvRows.length - 1} records downloaded.`, "error");
        } else {
          progress.finish("Stopped — the site returned a challenge.", "error");
          setStatus("Export blocked");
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
      setStatus("Export blocked (cooldown)");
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
        setStatus("Export cancelled (partial delivered)");
        progress.finish("Cancelled — partial downloaded.", "warning");
      } else if (error instanceof BlockedError) {
        const lastUrl = `/Inserts.cfm/sid/${setId}/`;
        recordBlock(error.message, lastUrl);
        if (csvRows.length > 1) {
          const setNameNoSpaces = setName.replace(/\s+/g, "");
          const filename = `${year}_${sport}_${setNameNoSpaces}_SetHierarchy.csv`;
          CSV.download(CSV.toCSV(csvRows), filename);
          setStatus("Export blocked (partial delivered)");
          progress.finish("Blocked — partial downloaded.", "error");
        } else {
          progress.finish("Stopped — the site returned a challenge.", "error");
          setStatus("Export blocked");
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
      title: "Pin this set to the Global Toolbar"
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

/* Shared neutral look: hotlinks, pins button, settings trigger. */
#tk-center-context > .tk-hotlink-btn, #tk-center-context > .tk-hotlink-btn:visited,
#tk-pinned .tk-dropbtn,
#tk-settings-trigger { display: inline-flex; align-items: center; justify-content: center; gap: var(--tk-space-1); margin: 0; box-sizing: border-box; flex-shrink: 0; cursor: pointer; user-select: none; line-height: 1; white-space: nowrap; text-decoration: none !important; font-family: var(--tk-font-mono); font-weight: 700; letter-spacing: 0.02em; background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border-subtle); }
#tk-center-context > .tk-hotlink-btn .tk-icon,
#tk-pinned .tk-dropbtn .tk-icon,
#tk-settings-trigger .tk-icon { color: var(--tk-text-muted); }
#tk-center-context > .tk-hotlink-btn:hover, #tk-center-context > .tk-hotlink-btn:focus-visible,
#tk-pinned .tk-dropbtn:hover, #tk-pinned .tk-dropbtn:focus-visible,
#tk-settings-trigger:hover, #tk-settings-trigger:focus-visible { background: var(--tk-bg-hover); border-color: var(--tk-accent); color: var(--tk-text); }

/* Size: toolbar controls only. Pin menus and set-link badges keep 20 px. */
#tk-center-context > :is(.sctk-badge, .tk-hotlink-btn), #tk-pinned .tk-dropbtn, #tk-settings-trigger { height: var(--tk-control-h); min-width: var(--tk-control-h); padding: 0 var(--tk-space-2); font-size: var(--tk-text-sm); border-radius: var(--tk-radius-md); }

/* Icons: 16 px at 1.75 stroke on toolbar controls only. Dropdown menus also sit
   inside #sctk-toolbar, so a plain "#sctk-toolbar .tk-icon" would resize them. */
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
#tk-checklist-filter-wrap { margin: 8px 0; display: flex; align-items: center; gap: 6px; background: var(--tk-bg-elevated); border: 1px solid var(--tk-border-strong); border-left: 3px solid var(--tk-accent); padding: 6px 10px; border-radius: 4px; font-family: var(--tk-font-ui); color: var(--tk-text); font-size: 11.5px; }
#tk-checklist-filter-wrap strong { font-family: var(--tk-font-mono); font-size: 9.5px; letter-spacing: 0.04em; text-transform: uppercase; color: var(--tk-accent); font-weight: 700; flex-shrink: 0; }
#tk-checklist-filter-container { position: relative; display: inline-flex; align-items: center; }
#tk-checklist-filter { padding: 3px 22px 3px 6px; border: 1px solid var(--tk-border-strong); background: var(--tk-bg-elevated); color: var(--tk-text); border-radius: 3px; font-size: 11.5px; width: 320px; font-family: var(--tk-font-ui); box-sizing: border-box; }
#tk-checklist-filter-clear { position: absolute; right: 4px; background: transparent; border: none; color: var(--tk-text-muted); padding: 2px; cursor: pointer; display: inline-flex; align-items: center; justify-content: center; border-radius: 2px; height: 16px; width: 16px; margin: 0; }
#tk-checklist-filter-clear:hover { color: var(--tk-red); background: var(--tk-bg-hover); }
#tk-checklist-filter-select-all { height: 22px; padding: 1px 8px 0 8px; font-size: 10.5px; flex-shrink: 0; }
#tk-checklist-filter-copy-friendly, #tk-checklist-filter-copy-tsv { height: 22px; width: 22px; padding: 0; flex-shrink: 0; }
#tk-filter-count { font-family: var(--tk-font-mono); font-size: 10px; color: var(--tk-text-muted); white-space: nowrap; flex-shrink: 0; }
#tk-checklist-filter:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; border-color: var(--tk-accent); }

/* Responsive Breakpoints */
@media (max-width: 900px) {
    #sctk-toolbar .tk-wordmark { display: none; }
    #tk-center-context .context-label { max-width: 160px; }
}

@media (max-width: 650px) {
    #tk-center-context .context-label { display: none; }
    #tk-center-context { justify-content: flex-start; }
    #tk-checklist-filter { width: 160px; }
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
#sctk-slip-overlay { position: fixed; inset: 0; z-index: var(--tk-z-overlay); display: flex; align-items: center; justify-content: center; padding: 16px; background: rgba(0, 0, 0, 0.55); }
.sctk-slip-dialog { display: flex; flex-direction: column; width: min(850px, 100%); max-height: 92vh; background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-ui); }
/* The sheet is a preview of paper, so it stays dark-on-white in both themes. */
.sctk-slip-sheet { --sctk-paper: #ffffff; --sctk-ink: #111111; --sctk-rule: #bbbbbb; --sctk-band: #eeeeee; overflow-y: auto; padding: 24px; background: var(--sctk-paper); color: var(--sctk-ink); text-align: left; font-size: 12px; line-height: 1.4; }
.sctk-slip-sheet h2, .sctk-slip-sheet h3 { margin: 0; color: inherit; font-family: inherit; }
.sctk-slip-header { display: flex; justify-content: space-between; gap: 16px; padding-bottom: 10px; border-bottom: 3px solid var(--sctk-ink); }
.sctk-slip-brand { font-size: 20px; font-weight: 700; }
.sctk-slip-meta { text-align: right; }
.sctk-slip-meta h2 { font-size: 22px; font-weight: 700; letter-spacing: 0.08em; text-transform: uppercase; }
.sctk-slip-parties { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; margin: 14px 0; }
.sctk-slip-party { border: 1px solid var(--sctk-rule); padding: 0 10px 8px; font-size: 13px; }
.sctk-slip-party h3 { margin: 0 -10px 8px; padding: 3px 10px; background: var(--sctk-band); font-size: 11px; font-weight: 700; text-transform: uppercase; }
.sctk-slip-member { margin-top: 6px; font-size: 11px; }
.sctk-slip-sheet section { margin-bottom: 14px; }
.sctk-slip-sheet section h3 { margin-bottom: 4px; font-size: 13px; font-weight: 700; }
.sctk-slip-sheet table { width: 100%; border-collapse: collapse; color: inherit; font-size: 11px; }
.sctk-slip-sheet th, .sctk-slip-sheet td { padding: 3px 6px; border: 1px solid var(--sctk-rule); text-align: left; vertical-align: top; }
.sctk-slip-sheet th { background: var(--sctk-band); }
.sctk-slip-sheet tr > :nth-child(-n+4) { width: 1%; white-space: nowrap; }
.sctk-slip-total { margin-top: 4px; text-align: right; font-weight: 700; }
.sctk-slip-footer { margin-top: 20px; padding-top: 12px; border-top: 1px solid var(--sctk-ink); white-space: pre-wrap; }
.sctk-slip-footer div + div { margin-top: 10px; }
.sctk-slip-actions { display: flex; justify-content: flex-end; gap: 8px; padding: 10px 16px; border-top: 1px solid var(--tk-border); }
@media print {
  body.sctk-slip-open { padding: 0 !important; background: #ffffff !important; }
  body.sctk-slip-open > *:not(#sctk-slip-overlay), body.sctk-slip-open .sctk-slip-actions { display: none !important; }
  body.sctk-slip-open #sctk-slip-overlay { position: static; display: block; padding: 0; background: none; }
  body.sctk-slip-open .sctk-slip-dialog { display: block; width: 100%; max-height: none; border: 0; }
  body.sctk-slip-open .sctk-slip-sheet { overflow: visible; padding: 0; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .sctk-slip-sheet tr, .sctk-slip-party, .sctk-slip-footer { break-inside: avoid; }
}
`;
  var SETTINGS_CSS = `
#tk-settings-overlay { position: fixed; inset: 0; z-index: var(--tk-z-modal); background: rgba(0,0,0,0.4); display: flex; align-items: center; justify-content: center; font-family: var(--tk-font-ui); }
#tk-settings-panel { background: var(--tk-bg-elevated); color: var(--tk-text); width: min(580px, 92vw); height: min(580px, 85vh); min-height: 480px; border-radius: var(--tk-radius-md); border: 1px solid var(--tk-border-strong); box-shadow: var(--tk-shadow-elevated); display: flex; flex-direction: column; overflow: hidden; text-align: left; }
#tk-settings-header { display: flex; align-items: center; justify-content: space-between; padding: 10px 14px; border-bottom: 1px solid var(--tk-border); flex-shrink: 0; background: var(--tk-bg-base); text-align: left; }
#tk-settings-header h2 { margin: 0; font-family: var(--tk-font-mono); font-size: 12px; font-weight: 700; letter-spacing: 0.02em; color: var(--tk-accent); text-align: left; }
#tk-settings-close { display: inline-flex; align-items: center; justify-content: center; background: transparent; border: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); width: 22px; height: 22px; cursor: pointer; }
#tk-settings-close:hover { background: var(--tk-red); border-color: var(--tk-red); color: #fff; }
#tk-settings-close:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
#tk-settings-body { display: flex; flex-direction: column; overflow: hidden; flex-grow: 1; text-align: left; }
#tk-settings-tabs { display: flex; gap: 2px; padding: 4px 14px 0; border-bottom: 1px solid var(--tk-border); flex-shrink: 0; background: var(--tk-bg-base); text-align: left; }
.tk-settings-tab { background: transparent; border: none; border-bottom: 2px solid transparent; color: var(--tk-text-muted); font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; letter-spacing: 0.04em; text-transform: uppercase; padding: 6px 8px; cursor: pointer; }
.tk-settings-tab:hover { color: var(--tk-text); }
.tk-settings-tab.active { color: var(--tk-accent); border-bottom-color: var(--tk-accent); }
.tk-settings-tab:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: -2px; }
#tk-settings-tab-content { overflow-y: auto; flex-grow: 1; padding: 14px 16px; text-align: left; }
#tk-settings-modules, #tk-settings-global { width: 100%; text-align: left; }
.tk-settings-section-title { font-family: var(--tk-font-mono); font-size: 10px; font-weight: 700; color: var(--tk-teal); text-transform: uppercase; letter-spacing: 0.06em; margin: 0 0 8px 0; text-align: left; }
.tk-settings-module-row { border-bottom: 1px solid var(--tk-border); padding: 4px 0; text-align: left; }
.tk-settings-module-row:last-child { border-bottom: none; }
.tk-accordion-header { display: flex; align-items: flex-start; justify-content: space-between; gap: 8px; cursor: pointer; padding: 6px 8px; border-radius: var(--tk-radius-sm); user-select: none; }
.tk-accordion-header:hover { background: var(--tk-bg-hover); }
.tk-accordion-header-left { display: flex; flex-direction: column; gap: 3px; flex: 1 1 auto; min-width: 0; }
.tk-accordion-header label.tk-module-label { display: inline-flex; align-items: center; gap: 6px; cursor: pointer; font-size: 11.5px; font-weight: 700; text-align: left; margin: 0; }
.tk-settings-module-desc { font-size: 10.5px; color: var(--tk-text-muted); margin: 0 0 0 20px; line-height: 1.35; text-align: left; white-space: normal; word-break: break-word; }
.tk-accordion-toggle-btn { display: inline-flex; align-items: center; justify-content: center; background: transparent; border: none; color: var(--tk-text-muted); padding: 2px; margin-top: 2px; border-radius: var(--tk-radius-sm); cursor: pointer; flex-shrink: 0; transition: transform 0.2s ease, color 0.2s ease; }
.tk-accordion-toggle-btn:hover { color: var(--tk-accent); }
.tk-accordion-toggle-btn:focus-visible { outline: 2px solid var(--tk-accent); }
.tk-accordion-open .tk-accordion-toggle-btn { transform: rotate(180deg); color: var(--tk-accent); }
.tk-accordion-body { padding: 6px 8px 6px 20px; }
.tk-settings-actions { margin: 4px 0 6px 0; display: flex; flex-direction: column; gap: 3px; text-align: left; }
.tk-settings-actions label { display: flex; align-items: center; gap: 5px; font-size: 10.5px; font-weight: 400; cursor: pointer; color: var(--tk-text-muted); text-align: left; }
.tk-settings-field { margin-bottom: 12px; text-align: left; }
.tk-settings-field label { display: block; font-size: 10.5px; font-weight: 700; margin-bottom: 3px; text-align: left; }
.tk-settings-field .tk-field-value { color: var(--tk-teal); font-weight: 400; font-family: var(--tk-font-mono); }
.tk-settings-field input[type="range"] { width: 100%; accent-color: var(--tk-accent); }
.tk-settings-field select { width: 100%; padding: 4px; background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-size: 11px; }
.tk-settings-field select:focus-visible,
#tk-settings-panel input[type="checkbox"]:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
#tk-settings-panel input[type="checkbox"] { accent-color: var(--tk-accent); }
.tk-contract-list { list-style: none; margin: 4px 0 0 0; padding: 0; font-family: var(--tk-font-mono); font-size: 10px; line-height: 1.5; text-align: left; }
.tk-contract-list li { text-align: left; }
.tk-contract-list li.ok { color: var(--tk-text-muted); }
.tk-contract-list li.bad { color: var(--tk-red); font-weight: 700; }
#tk-settings-diagnostics { text-align: left; }
#tk-settings-diagnostics .tk-settings-section-title { text-align: left; }
#tk-settings-diagnostics .tk-settings-field { text-align: left; }
#tk-settings-diagnostics .tk-settings-field label { text-align: left; }
.tk-diag-list { display: grid; grid-template-columns: 140px 1fr; gap: 6px 16px; margin: 0 0 14px 0; font-size: 11px; text-align: left; align-items: baseline; }
.tk-diag-list dt { font-family: var(--tk-font-mono); font-size: 9.5px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; color: var(--tk-text-muted); text-align: left; }
.tk-diag-list dd { margin: 0; word-break: break-word; text-align: left; color: var(--tk-text); }
#tk-settings-help { margin-top: 12px; padding-top: 10px; border-top: 1px solid var(--tk-border); font-size: 10.5px; color: var(--tk-text-muted); line-height: 1.5; text-align: left; }
#tk-settings-help a { color: var(--tk-blue); }

.tk-settings-hint { font-size: 10px; color: var(--tk-text-muted); margin-top: 2px; line-height: 1.3; text-align: left; }

.tk-route-editor { margin: 6px 0 4px 16px; text-align: left; }
.tk-route-editor-title { font-family: var(--tk-font-mono); font-size: 9px; letter-spacing: 0.06em; text-transform: uppercase; color: var(--tk-text-muted); margin-bottom: 4px; text-align: left; }
.tk-route-rows { display: flex; flex-direction: column; gap: 4px; }
.tk-route-row { display: flex; gap: 4px; align-items: center; }
.tk-route-row input[type="text"] { flex: 1 1 auto; min-width: 0; padding: 4px 6px; background: var(--tk-bg-elevated); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: 10px; }
.tk-route-row input[type="text"]:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-route-row.tk-route-row-invalid input[type="text"] { border-color: var(--tk-red); }
.tk-route-row select { flex-shrink: 0; padding: 4px 5px; background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-size: 10px; font-family: var(--tk-font-ui); }
.tk-route-row select:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-route-remove-btn { flex-shrink: 0; display: inline-flex; align-items: center; justify-content: center; width: 22px; height: 22px; background: transparent; border: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); cursor: pointer; }
.tk-route-remove-btn:hover { background: var(--tk-red); border-color: var(--tk-red); color: #fff; }
.tk-route-remove-btn:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-route-add-btn { display: inline-flex; align-items: center; gap: 4px; margin-top: 4px; padding: 4px 8px; background: var(--tk-bg-base); border: 1px solid var(--tk-border-strong); color: var(--tk-teal); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-ui); font-size: 10.5px; font-weight: 600; cursor: pointer; }
.tk-route-add-btn:hover { border-color: var(--tk-teal); color: #fff; background: var(--tk-teal); }
.tk-route-add-btn:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-route-error { font-size: 9.5px; color: var(--tk-red); margin-top: 3px; line-height: 1.3; min-height: 0; }

/* RegEx & Route Tester Panes */
.tk-tester-pane { display: flex; flex-direction: column; gap: 10px; width: 100%; text-align: left; }
.tk-tester-row { display: flex; gap: 8px; align-items: center; flex-wrap: wrap; }
.tk-tester-row-input { flex: 1 1 auto; min-width: 0; }
.tk-tester-input { width: 100%; box-sizing: border-box; padding: 6px 8px; background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: 11px; }
.tk-tester-input:focus-visible, .tk-tester-textarea:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-tester-textarea { width: 100%; box-sizing: border-box; min-height: 70px; padding: 6px 8px; background: var(--tk-bg-base); color: var(--tk-text); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: 11px; resize: vertical; line-height: 1.4; }
.tk-regex-flags { display: flex; gap: 6px; align-items: center; user-select: none; }
.tk-regex-flag-label { display: inline-flex; align-items: center; gap: 3px; font-family: var(--tk-font-mono); font-size: 10.5px; cursor: pointer; color: var(--tk-text-muted); }
.tk-regex-flag-label input { accent-color: var(--tk-accent); margin: 0; }
.tk-preset-chips { display: flex; gap: 4px; flex-wrap: wrap; margin-top: 4px; }
.tk-preset-chip { font-family: var(--tk-font-mono); font-size: 9.5px; background: var(--tk-bg-base); color: var(--tk-text-muted); border: 1px solid var(--tk-border-strong); border-radius: 12px; padding: 2px 8px; cursor: pointer; user-select: none; }
.tk-preset-chip:hover { border-color: var(--tk-accent); color: var(--tk-accent); background: var(--tk-bg-hover); }
.tk-tester-status-bar { display: flex; align-items: center; justify-content: space-between; gap: 8px; padding: 6px 10px; border-radius: var(--tk-radius-sm); font-family: var(--tk-font-mono); font-size: 11px; font-weight: 700; background: var(--tk-bg-base); border: 1px solid var(--tk-border-strong); }
.tk-status-badge { display: inline-flex; align-items: center; gap: 4px; padding: 2px 8px; border-radius: var(--tk-radius-sm); font-size: 10px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.04em; }
.tk-status-badge.matched { background: rgba(5, 150, 105, 0.2); color: var(--tk-green); border: 1px solid var(--tk-green); }
.tk-status-badge.unmatched { background: rgba(220, 38, 38, 0.15); color: var(--tk-red); border: 1px solid var(--tk-red); }
.tk-status-badge.error { background: rgba(220, 38, 38, 0.25); color: var(--tk-red); border: 1px solid var(--tk-red); }
.tk-status-badge.disabled { background: rgba(151, 157, 172, 0.2); color: var(--tk-text-muted); border: 1px solid var(--tk-border-strong); }
.tk-regex-highlight-box { background: var(--tk-bg-base); border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); padding: 8px 10px; font-family: var(--tk-font-mono); font-size: 11px; line-height: 1.5; max-height: 140px; overflow-y: auto; white-space: pre-wrap; word-break: break-all; }
.tk-regex-match-hl { background: rgba(4, 102, 200, 0.35); color: var(--tk-text); border-bottom: 2px solid var(--tk-accent); border-radius: 2px; padding: 0 1px; font-weight: 700; }
.tk-regex-groups-table { width: 100%; border-collapse: collapse; font-family: var(--tk-font-mono); font-size: 10.5px; margin-top: 4px; }
.tk-regex-groups-table th { text-align: left; padding: 4px 6px; border-bottom: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); font-size: 9.5px; text-transform: uppercase; }
.tk-regex-groups-table td { padding: 4px 6px; border-bottom: 1px solid var(--tk-border); color: var(--tk-text); word-break: break-all; }
.tk-route-card { border: 1px solid var(--tk-border-strong); border-radius: var(--tk-radius-sm); padding: 8px 10px; background: var(--tk-bg-base); display: flex; flex-direction: column; gap: 4px; }
.tk-route-card-header { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.tk-route-card-title { font-weight: 700; font-size: 11.5px; color: var(--tk-text); }
.tk-route-rules-list { font-family: var(--tk-font-mono); font-size: 10px; margin-top: 4px; display: flex; flex-direction: column; gap: 2px; }
.tk-route-rule-item { display: flex; align-items: center; gap: 6px; color: var(--tk-text-muted); }
.tk-route-rule-item.pass { color: var(--tk-green); }
.tk-route-rule-item.fail { color: var(--tk-red); }

/* Pin Configuration Tab */
#tk-settings-pins { text-align: left; }
.tk-pin-config-list { display: flex; flex-direction: column; gap: 2px; margin-top: 8px; }
.tk-pin-config-row { display: flex; align-items: center; gap: 8px; padding: 6px 8px; border: 1px solid var(--tk-border); border-radius: var(--tk-radius-sm); background: var(--tk-bg-base); cursor: default; user-select: none; transition: background 0.1s ease, opacity 0.15s ease; }
.tk-pin-config-row:hover { background: var(--tk-bg-hover); }
.tk-pin-config-row.tk-pin-row-dragging { opacity: 0.4; }
.tk-pin-config-row.tk-pin-row-drag-over { border-color: var(--tk-accent); background: var(--tk-bg-hover); box-shadow: 0 0 0 2px rgba(4,102,200,0.25); }
.tk-pin-config-row.tk-pin-disabled { opacity: 0.5; }
.tk-pin-drag-handle { display: inline-flex; align-items: center; justify-content: center; color: var(--tk-text-muted); cursor: grab; flex-shrink: 0; width: 16px; padding: 0 2px; }
.tk-pin-drag-handle:active { cursor: grabbing; }
.tk-pin-config-toggle { flex-shrink: 0; accent-color: var(--tk-accent); width: 14px; height: 14px; cursor: pointer; }
.tk-pin-config-name { flex: 1 1 auto; min-width: 0; font-size: 11px; font-weight: 600; color: var(--tk-text); white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.tk-pin-config-name a { color: inherit; text-decoration: none; }
.tk-pin-config-name a:hover { color: var(--tk-accent); text-decoration: underline; }
.tk-pin-config-year { font-family: var(--tk-font-mono); font-size: 9.5px; color: var(--tk-text-muted); flex-shrink: 0; }
.tk-pin-config-actions { display: flex; align-items: center; gap: 4px; flex-shrink: 0; }
.tk-pin-reorder-btn { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; background: transparent; border: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); cursor: pointer; padding: 0; }
.tk-pin-reorder-btn:hover:not(:disabled) { background: var(--tk-bg-hover); border-color: var(--tk-accent); color: var(--tk-accent); }
.tk-pin-reorder-btn:disabled { opacity: 0.25; cursor: default; }
.tk-pin-reorder-btn:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-pin-remove-btn { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; background: transparent; border: 1px solid var(--tk-border-strong); color: var(--tk-text-muted); border-radius: var(--tk-radius-sm); cursor: pointer; padding: 0; }
.tk-pin-remove-btn:hover { background: var(--tk-red); border-color: var(--tk-red); color: #fff; }
.tk-pin-remove-btn:focus-visible { outline: 2px solid var(--tk-accent); outline-offset: 1px; }
.tk-pin-config-empty { color: var(--tk-text-muted); font-size: 11px; padding: 16px 0; text-align: center; }

@media (max-width: 480px) {
    .tk-route-row { flex-wrap: wrap; }
    .tk-route-row input[type="text"] { flex-basis: 100%; }
}

/* Quick Add Grid Enhancer */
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

  // src/ui/dropdown.js
  function closeAllDropdowns(except = null) {
    document.querySelectorAll(".tk-dropdown.tk-show").forEach((el2) => {
      if (el2 === except) return;
      el2.classList.remove("tk-show");
      el2.querySelector("[aria-expanded]")?.setAttribute("aria-expanded", "false");
    });
  }
  var itemsOf = (dropdown) => Array.from(dropdown.querySelectorAll('.tk-dropdown-content a, .tk-dropdown-content button, .tk-dropdown-content [role="button"]')).filter((el2) => el2.offsetParent !== null || el2.hidden === false);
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
  var GAP = 6;
  var EDGE = 4;
  var attachedRoots = /* @__PURE__ */ new WeakSet();
  var current = null;
  function tooltipElement() {
    let el2 = document.getElementById(TOOLTIP_ID);
    if (!el2) {
      el2 = document.createElement("div");
      el2.id = TOOLTIP_ID;
      el2.setAttribute("role", "tooltip");
      el2.hidden = true;
      document.body.appendChild(el2);
    }
    return el2;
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
  function place(target, el2) {
    const anchor = target.getBoundingClientRect();
    const tip = el2.getBoundingClientRect();
    const viewportW = document.documentElement.clientWidth || window.innerWidth || 0;
    const viewportH = window.innerHeight || 0;
    let left = anchor.left + anchor.width / 2 - tip.width / 2;
    left = Math.max(EDGE, Math.min(left, viewportW - tip.width - EDGE));
    let top = anchor.bottom + GAP;
    if (viewportH && top + tip.height > viewportH - EDGE) top = anchor.top - GAP - tip.height;
    el2.style.left = `${Math.round(left)}px`;
    el2.style.top = `${Math.round(Math.max(EDGE, top))}px`;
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
    const el2 = tooltipElement();
    el2.textContent = text;
    el2.hidden = false;
    current = target;
    target.setAttribute("aria-describedby", TOOLTIP_ID);
    place(target, el2);
  }
  function hide() {
    const el2 = document.getElementById(TOOLTIP_ID);
    if (el2) el2.hidden = true;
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
  var Toolbar = {
    init: () => {
      injectStyle(TOOLBAR_CSS);
      installIconSprite();
      const bar = document.createElement("div");
      bar.id = "sctk-toolbar";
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
      const publish = () => {
        const height = Math.ceil(bar.getBoundingClientRect().height);
        if (height > 0) document.documentElement.style.setProperty("--tk-toolbar-height", `${height}px`);
      };
      publish();
      if (typeof ResizeObserver === "function") new ResizeObserver(publish).observe(bar);
      else window.addEventListener("resize", publish, { passive: true });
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
        dropBtn.title = `View pinned sets for ${year}`;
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
      const el2 = document.createElement(isAction ? "button" : "a");
      el2.className = "tk-scroll-btn tk-hotlink-btn";
      el2.title = hl.tooltip || hl.text || "";
      el2.dataset.cluster = "hotlinks";
      if (isAction) {
        el2.type = "button";
        el2.addEventListener("click", (e) => {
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
        el2.href = Utils.toFullUrl(hl.url);
        if (targetMode === "background") {
          el2.target = "_blank";
          el2.addEventListener("click", (e) => {
            e.preventDefault();
            Utils.openInTab(hl.url, true);
          });
        }
      }
      const iconName = hl.icon || HOTLINK_ICON_DEFAULTS[hl.id] || null;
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
      el2.innerHTML = `${iconHtml}${textHtml}`;
      if (!renderText) {
        const name = hl.tooltip || hl.text || "";
        if (name) el2.setAttribute("aria-label", name);
      }
      container.appendChild(el2);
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
    const clone = cell.cloneNode(true);
    clone.querySelectorAll(
      ".tk-player-quick-links-inline, figcaption, .figure-caption"
    ).forEach((el2) => el2.remove());
    if (doc) {
      clone.querySelectorAll("br").forEach((br) => {
        const space = doc.createTextNode(" ");
        br.parentNode?.replaceChild(space, br);
      });
    }
    return clone.textContent.replace(/\s+/g, " ").trim();
  }
  function getNextNonEmptyCell(startTd) {
    let cell = startTd ? startTd.nextElementSibling : null;
    while (cell) {
      const raw = cell.textContent.replace(/\u00a0/g, "").trim();
      if (raw) {
        if (cell.querySelector(".tk-player-quick-links-inline")) {
          const clone = cell.cloneNode(true);
          clone.querySelectorAll(".tk-player-quick-links-inline").forEach((el2) => el2.remove());
          if (clone.textContent.replace(/\u00a0/g, "").trim()) {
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
        copyBtn.title = "Copy formatted text";
        copyBtn.setAttribute("aria-label", "Copy formatted text");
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
        tsvBtn.title = "Copy tab-separated values (TSV)";
        tsvBtn.setAttribute("aria-label", "Copy tab-separated values (TSV)");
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
        copyBtn.title = "Copy formatted text";
        copyBtn.setAttribute("aria-label", "Copy formatted text");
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
        tsvBtn.title = "Copy tab-separated values (TSV)";
        tsvBtn.setAttribute("aria-label", "Copy tab-separated values (TSV)");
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
      return "Filter cards by #, player, team, note, or serial #...";
    }
    if (Routes.isCollection() || Routes.isForSaleTrade() || Routes.isWantlist()) {
      return "Filter collection by player, set, card #, or status...";
    }
    if (Routes.isPlayerPage() || Routes.isPlayerCollection()) {
      return "Filter cards by set, year, card #, or attribute...";
    }
    return "Filter items by name, number, or keyword...";
  }
  var FILTER_SCOPES = SELECTOR_REGISTRY.checklist.scopes;
  var DATA_ROW_SELECTOR = SELECTOR_REGISTRY.checklist.dataRows;
  var ITEM_ELEMENT_SELECTOR = SELECTOR_REGISTRY.checklist.itemElements;
  var HIDDEN_CLASS = "tk-hidden";
  var SIDEBAR_CHROME_SELECTOR = SELECTOR_REGISTRY.checklist.chrome;
  function isActionLink2(a) {
    const href = a?.href || "";
    return href.includes("CollectionAdd") || href.includes("CollectionEdit") || href.includes("CollectionWant") || href.includes("CollectionStatus") || href.includes("CollectionMove") || href.includes("CollectionRemove") || href.includes("SalesLinks") || href.includes("MODE=") || href.includes("Team.cfm") || href.includes("Person.cfm");
  }
  function extractCardNo(el2) {
    if (!el2) return "";
    const cardLinks = Array.from(
      el2.querySelectorAll('a[href*="ViewCard.cfm"], a[href*="/cid/"], a[href*="CollectionCard.cfm"]')
    ).filter(
      (a) => !a.querySelector("img") && !a.querySelector("i") && a.textContent.trim().length > 0 && !isActionLink2(a)
    );
    if (cardLinks.length > 0) {
      return cardLinks[0].textContent.trim();
    }
    const firstTd = el2.querySelector("td");
    if (firstTd) {
      const text = firstTd.textContent.trim();
      if (/^#?[A-Z0-9-]{1,10}$/i.test(text) && !firstTd.querySelector("img")) {
        return text;
      }
    }
    const textContent = el2.textContent.replace(/\s+/g, " ").trim();
    const match = textContent.match(/\bcard\s*#?\s*([a-z0-9-]+)\b/i) || textContent.match(/#\s*([a-z0-9-]+)\b/i);
    if (match) {
      return match[1];
    }
    return "";
  }
  function buildRowIndex(mainContent) {
    const index = [];
    const elements = mainContent.querySelectorAll(ITEM_ELEMENT_SELECTOR);
    elements.forEach((el2) => {
      if (el2.closest(SIDEBAR_CHROME_SELECTOR)) return;
      if (el2.parentElement && el2.parentElement.closest(ITEM_ELEMENT_SELECTOR)) return;
      if (el2.tagName === "TR" && el2.querySelector("th")) return;
      if (!el2.querySelector(DATA_ROW_SELECTOR)) return;
      const cardNo = extractCardNo(el2);
      const cleanCardNo = cardNo ? cardNo.replace(/^#/, "").trim().toLowerCase() : "";
      index.push({
        el: el2,
        haystack: el2.textContent.replace(/\s+/g, " ").toLowerCase(),
        cardNo,
        cleanCardNo
      });
    });
    return index;
  }
  function applyFilter(index, term) {
    let visible = 0;
    const updates = [];
    const rawTerm = (term || "").trim().toLowerCase();
    const conditions = rawTerm ? rawTerm.split(/[,;|\s.]+/).filter(Boolean) : [];
    index.forEach(({ el: el2, haystack, cardNo, cleanCardNo }) => {
      const rowCleanCardNo = cleanCardNo !== void 0 ? cleanCardNo : cardNo ? cardNo.replace(/^#/, "").trim().toLowerCase() : extractCardNo(el2)?.replace(/^#/, "").trim().toLowerCase() || "";
      const match = conditions.length === 0 || conditions.some((cond) => {
        const cleanCond = cond.replace(/^#/, "").trim().toLowerCase();
        const isNumericCond = /^\d+$/.test(cleanCond);
        if (isNumericCond) {
          if (rowCleanCardNo) {
            return rowCleanCardNo === cleanCond;
          } else {
            return haystack.includes(cond);
          }
        } else {
          return haystack.includes(cond);
        }
      });
      updates.push({ el: el2, match });
      if (match) visible++;
    });
    const updateVisibility = () => {
      updates.forEach(({ el: el2, match }) => {
        el2.classList.toggle(HIDDEN_CLASS, !match);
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
      const el2 = root.querySelector(selector);
      if (el2 && (el2.querySelector("table") || el2.querySelector("ul, ol"))) return el2;
    }
    return null;
  }
  function findFilterTarget(mainContent) {
    const moreDiv = mainContent.querySelector("div.more");
    if (moreDiv && !moreDiv.closest(SIDEBAR_CHROME_SELECTOR)) return moreDiv;
    const targets = mainContent.querySelectorAll("table, ul, ol");
    for (const el2 of targets) {
      if (el2.closest(SIDEBAR_CHROME_SELECTOR)) continue;
      return el2;
    }
    return null;
  }
  function installFilter(mainContent) {
    if (document.getElementById("tk-checklist-filter-wrap")) return true;
    const targetElement = findFilterTarget(mainContent);
    if (!targetElement) return false;
    const index = buildRowIndex(mainContent);
    Log(`Checklist filter indexed ${index.length} data item(s).`, "info");
    recordContract("checklistEnhancer", `indexed ${index.length} data item(s)`, index.length > 0);
    const hasCheckboxes = index.some(({ el: el2 }) => el2.querySelector('input[type="checkbox"]') !== null);
    Log(`Checklist filter: hasCheckboxes=${hasCheckboxes}`, "debug");
    const placeholderText = getFilterPlaceholder();
    const showCopyFriendly = Config.modules.cardNameFormatter?.enabled !== false && Config.global.cardFormatterShowCopy !== false;
    const showCopyTSV = Config.modules.cardNameFormatter?.enabled !== false && Config.global.cardFormatterShowTSV !== false;
    const filterWrap = document.createElement("div");
    filterWrap.id = "tk-checklist-filter-wrap";
    filterWrap.innerHTML = `
    <strong>Filter Items:</strong>
    <div id="tk-checklist-filter-container">
      <input type="text" id="tk-checklist-filter" placeholder="${placeholderText}"
             title="Type to filter active listing items in real time" aria-label="Filter items">
      <button type="button" id="tk-checklist-filter-clear" title="Clear filter" aria-label="Clear filter" style="display: none;">
        ${icon("x")}
      </button>
    </div>
    <button type="button" id="tk-checklist-filter-select-all" class="sctk-btn" title="Select all visible matching items" aria-label="Select all visible items" style="display: none;">
      Select All
    </button>
    <span id="tk-filter-count" aria-live="polite"></span>
    <button type="button" id="tk-checklist-filter-copy-friendly" class="sctk-btn" title="Copy formatted text" aria-label="Copy formatted text" style="${showCopyFriendly ? "display: inline-flex;" : "display: none;"}">
      ${icon("copy")}
    </button>
    <button type="button" id="tk-checklist-filter-copy-tsv" class="sctk-btn" title="Copy tab-separated values (TSV)" aria-label="Copy tab-separated values (TSV)" style="${showCopyTSV ? "display: inline-flex;" : "display: none;"}">
      ${icon("tsv")}
    </button>
  `;
    targetElement.before(filterWrap);
    const countEl = filterWrap.querySelector("#tk-filter-count");
    const input = filterWrap.querySelector("#tk-checklist-filter");
    const clearBtn = filterWrap.querySelector("#tk-checklist-filter-clear");
    const selectAllBtn = filterWrap.querySelector("#tk-checklist-filter-select-all");
    const copyFriendlyBtn = filterWrap.querySelector("#tk-checklist-filter-copy-friendly");
    const copyTsvBtn = filterWrap.querySelector("#tk-checklist-filter-copy-tsv");
    const updateClearVisibility = () => {
      if (clearBtn) {
        clearBtn.style.display = input.value.trim() !== "" ? "inline-flex" : "none";
      }
    };
    const run = debounce((term) => {
      const visible = applyFilter(index, term);
      countEl.textContent = term === "" ? "" : `${visible} of ${index.length}`;
      if (selectAllBtn) {
        const showBtn = hasCheckboxes && term !== "" && visible > 0;
        selectAllBtn.style.display = showBtn ? "inline-flex" : "none";
      }
      Log(`Checklist filter: applied term "${term}" (${visible} of ${index.length} visible)`, "debug");
    }, Config.global.checklistFilterDebounceMs);
    const performFilter = () => {
      const val = input.value.toLowerCase().trim();
      updateClearVisibility();
      run(val);
    };
    input.addEventListener("input", performFilter);
    input.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && input.value !== "") {
        e.stopPropagation();
        input.value = "";
        performFilter();
      }
    });
    if (clearBtn) {
      clearBtn.addEventListener("click", () => {
        input.value = "";
        input.focus();
        performFilter();
      });
    }
    if (selectAllBtn) {
      selectAllBtn.addEventListener("click", () => {
        let count = 0;
        index.forEach(({ el: el2 }) => {
          if (!el2.classList.contains(HIDDEN_CLASS)) {
            const cb = el2.querySelector('input[type="checkbox"]');
            if (cb && !cb.checked) {
              cb.click();
              count++;
            }
          }
        });
        Log(`Checklist filter: "Select All" clicked, checked ${count} matching item checkbox(es).`, "debug");
      });
    }
    if (copyFriendlyBtn) {
      copyFriendlyBtn.addEventListener("click", () => {
        const visibleRows = index.filter(({ el: el2 }) => !el2.classList.contains(HIDDEN_CLASS));
        if (visibleRows.length === 0) {
          showToast({ message: "No matching items to copy.", variant: "warning" });
          return;
        }
        const doc = mainContent.ownerDocument || document;
        const win = doc.defaultView || window;
        const template = Config.global.cardFormatterTemplate || "{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}";
        const lines = visibleRows.map(({ el: el2 }) => {
          const tokens = CardMetadataExtractor.extractFromRow(el2, doc);
          if (tokens) {
            return CardMetadataExtractor.compile(template, tokens);
          }
          return el2.textContent.replace(/\s+/g, " ").trim();
        }).filter(Boolean);
        const fullText = lines.join("\n");
        const writePromise = win.navigator?.clipboard?.writeText ? win.navigator.clipboard.writeText(fullText) : Promise.resolve();
        writePromise.then(() => {
          copyFriendlyBtn.innerHTML = icon("check");
          showToast({
            message: `Copied <b>${lines.length}</b> filtered record(s) to clipboard`,
            variant: "success"
          });
          setTimeout(() => {
            copyFriendlyBtn.innerHTML = icon("copy");
          }, 1200);
        }).catch((err) => {
          Log(`Clipboard write failed: ${err.message}`, "error");
        });
      });
    }
    if (copyTsvBtn) {
      copyTsvBtn.addEventListener("click", () => {
        const visibleRows = index.filter(({ el: el2 }) => !el2.classList.contains(HIDDEN_CLASS));
        if (visibleRows.length === 0) {
          showToast({ message: "No matching items to copy.", variant: "warning" });
          return;
        }
        const doc = mainContent.ownerDocument || document;
        const win = doc.defaultView || window;
        const tsvTemplate = Config.global.cardFormatterTSVTemplate || "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}";
        const lines = visibleRows.map(({ el: el2 }) => {
          const tokens = CardMetadataExtractor.extractFromRow(el2, doc);
          if (tokens) {
            return CardMetadataExtractor.compile(tsvTemplate, tokens);
          }
          return el2.textContent.replace(/\s+/g, " ").trim();
        }).filter(Boolean);
        const fullText = lines.join("\n");
        const writePromise = win.navigator?.clipboard?.writeText ? win.navigator.clipboard.writeText(fullText) : Promise.resolve();
        writePromise.then(() => {
          copyTsvBtn.innerHTML = icon("check");
          showToast({
            message: `Copied TSV for <b>${lines.length}</b> filtered record(s) to clipboard`,
            variant: "success"
          });
          setTimeout(() => {
            copyTsvBtn.innerHTML = icon("tsv");
          }, 1200);
        }).catch((err) => {
          Log(`Clipboard write failed: ${err.message}`, "error");
        });
      });
    }
    return true;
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
      const isSelfMutation = mutations.every(
        (m) => Array.from(m.addedNodes).every(
          (node) => node.nodeType === 1 && (node.id === "tk-checklist-filter-wrap" || node.querySelector?.("#tk-checklist-filter-wrap") !== null)
        )
      );
      if (isSelfMutation) return;
      if (debounceTimer) clearTimeout(debounceTimer);
      debounceTimer = setTimeout(() => {
        try {
          if (!document.getElementById("tk-checklist-filter-wrap")) {
            const scope = findFilterScope();
            if (scope) {
              const installed = installFilter(scope);
              if (installed) {
                Log("Checklist Enhancer: Installed filter bar via late DOM update / AJAX observer.", "info");
              }
            }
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
    if (document.getElementById("tk-checklist-filter-wrap")) {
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

  // src/modules/setListEnhancer.js
  var CHUNK_SIZE = Config.global?.setListEnhancerChunkSize ?? 25;
  var SET_LINK_SELECTOR = SELECTOR_REGISTRY.setLinks.join(", ");
  var onIdle = typeof requestIdleCallback === "function" ? (fn) => requestIdleCallback(fn, { timeout: 500 }) : (fn) => setTimeout(fn, 16);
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
    document.querySelectorAll(".tk-injected-badge-group").forEach((el2) => el2.remove());
    document.querySelectorAll("[data-tk-injected]").forEach((el2) => {
      delete el2.dataset.tkInjected;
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
  function autoScrollIfOutsideMiddle80(el2) {
    if (!el2 || typeof el2.getBoundingClientRect !== "function") return false;
    const viewportHeight = typeof window !== "undefined" && window.innerHeight || (typeof document !== "undefined" && document.documentElement ? document.documentElement.clientHeight : 0);
    if (!viewportHeight) return false;
    const rect = el2.getBoundingClientRect();
    const topThreshold = viewportHeight * 0.1;
    const bottomThreshold = viewportHeight * 0.9;
    if (rect.top < topThreshold || rect.bottom > bottomThreshold) {
      if (typeof el2.scrollIntoView === "function") {
        el2.scrollIntoView({ block: "center", inline: "nearest" });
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
    return inputs.filter((el2) => {
      const val = (el2.value || "").trim();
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
      return inputs.find((el2) => el2.value === "0") || inputs[0] || null;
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
    const headerTexts = strongHeaders.map((el2) => el2.textContent.trim()).join(" ");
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
      setStatus("Export blocked (cooldown)");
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
    setStatus("Calculating page count...");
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
      setStatus("Export blocked (cooldown)");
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
        setStatus("Export cancelled (partial delivered)");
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
        setStatus("Export blocked");
      } else if (error instanceof AbortedError || controller.signal.aborted) {
        progress.finish("Cancelled.", "muted");
        setStatus("Export cancelled");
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
        cloned.querySelectorAll(".dropdown-menu, .btn-group, button, select, form, script, style").forEach((el2) => el2.remove());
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
        setStatus("Nothing to export");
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
      setStatus("Nothing to export");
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
    recordContract("csvExportEngine", `${collectRows().length} exportable row(s)`, collectRows().length > 0);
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
          inputs.forEach((el2) => {
            if (el2.disabled) return;
            if ((el2.type === "checkbox" || el2.type === "radio") && !el2.checked) return;
            if (el2.type === "submit" || el2.type === "button") return;
            const val = el2.value;
            if (val !== void 0 && val !== null) {
              targetUrl.searchParams.set(el2.name, String(val).trim());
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
          root.querySelectorAll('ul.pagination, .pagination, [class*="pagination"]').forEach((el2) => el2.remove());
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
  function addressBox(doc, className, title, party) {
    return el(doc, "div", { className: `sctk-slip-party ${className}` }, [
      el(doc, "h3", { textContent: title }),
      ...party.address.map((text) => line(doc, text)),
      line(doc, `Member: ${party.user}`, "sctk-slip-member")
    ]);
  }
  function itemSection(doc, className, title, items) {
    const row = (cells, tag = "td") => el(doc, "tr", {}, cells.map((textContent) => el(doc, tag, { textContent })));
    const total = items.reduce((sum, item) => sum + item.qty, 0);
    const table = el(doc, "table", {}, [
      el(doc, "thead", {}, [row(["✓", "#", "Qty", "Sport", "Card", "Notes"], "th")]),
      el(doc, "tbody", {}, items.map((item, index) => row(["☐", String(index + 1), String(item.qty), item.sport, item.description, item.notes])))
    ]);
    return el(doc, "section", { className }, [
      el(doc, "h3", { textContent: title }),
      items.length ? table : line(doc, "No cards listed."),
      line(doc, `Line items: ${items.length} · Total cards: ${total}`, "sctk-slip-total")
    ]);
  }
  function slipSheet(doc, slip) {
    const meta = [
      ["Transaction #", slip.transactionId],
      ["Type", slip.type],
      ["Accepted", slip.accepted],
      ["Printed", (/* @__PURE__ */ new Date()).toLocaleDateString()]
    ].filter(([, value]) => value);
    return el(doc, "div", { className: "sctk-slip-sheet" }, [
      el(doc, "header", { className: "sctk-slip-header" }, [
        el(doc, "div", {}, [
          line(doc, PLATFORM_NAME, "sctk-slip-brand"),
          line(doc, "www.tcdb.com")
        ]),
        el(doc, "div", { className: "sctk-slip-meta" }, [
          el(doc, "h2", { id: "sctk-slip-title", textContent: "Packing Slip" }),
          ...meta.map(([label, value]) => line(doc, `${label}: ${value}`))
        ])
      ]),
      el(doc, "div", { className: "sctk-slip-parties" }, [
        addressBox(doc, "sctk-slip-from", "Ship From", slip.from),
        addressBox(doc, "sctk-slip-to", "Ship To", slip.to)
      ]),
      itemSection(doc, "sctk-slip-sending", `Enclosed in this package: ${slip.to.user} receives`, slip.sending),
      itemSection(doc, "sctk-slip-receiving", `In exchange: ${slip.from.user} receives`, slip.receiving),
      el(doc, "footer", { className: "sctk-slip-footer" }, [
        line(doc, "Packed by: ______________________     Date shipped: ______________     Tracking #: ______________________"),
        line(doc, `When the package arrives, please update transaction #${slip.transactionId} on ${PLATFORM_NAME}. Thank you for the trade!`)
      ])
    ]);
  }
  function openPackingSlip(doc, slip, opener) {
    doc.getElementById("sctk-slip-overlay")?.remove();
    const print = el(doc, "button", { type: "button", id: "sctk-slip-print", className: "sctk-btn", textContent: "Print" });
    const cancel = el(doc, "button", { type: "button", id: "sctk-slip-cancel", className: "sctk-btn", textContent: "Cancel" });
    const dialog = el(doc, "div", { className: "sctk-slip-dialog" }, [
      slipSheet(doc, slip),
      el(doc, "div", { className: "sctk-slip-actions" }, [print, cancel])
    ]);
    dialog.setAttribute("role", "dialog");
    dialog.setAttribute("aria-modal", "true");
    dialog.setAttribute("aria-labelledby", "sctk-slip-title");
    const overlay = el(doc, "div", { id: "sctk-slip-overlay" }, [dialog]);
    const close = () => {
      overlay.remove();
      doc.body.classList.remove("sctk-slip-open");
      doc.removeEventListener("keydown", onKey);
      opener?.focus();
    };
    function onKey(event) {
      if (event.key === "Escape") close();
    }
    print.addEventListener("click", () => doc.defaultView.print());
    cancel.addEventListener("click", close);
    overlay.addEventListener("click", (event) => {
      if (event.target === overlay) close();
    });
    doc.addEventListener("keydown", onKey);
    doc.body.classList.add("sctk-slip-open");
    doc.body.appendChild(overlay);
    print.focus();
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
  function initTransactionEnhancer() {
    const actions = Config.modules.transactionEnhancer?.actions || {};
    const txId = resolveTransactionId(document);
    if (Routes.isTransactionEditItems()) {
      if (actions.conflictHighlighter) highlightEditItems(document, txId);
    } else if (Routes.isTransactionRemoveItems()) {
      if (actions.conflictHighlighter) highlightRemoveItems(document);
    } else {
      if (actions.conflictHighlighter) captureTransactionWarnings(document, txId);
      if (actions.packingSlipControl) evaluatePackingSlipState(document);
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
      description: "Packing slip (enabled once Mailing Info appears) on transaction pages, and highlighting of cards already requested in another trade on the Edit Items and Remove Items steps.",
      init: initTransactionEnhancer,
      isAsync: false,
      actionLabels: {
        packingSlipControl: "Generate Packing Slip Button",
        conflictHighlighter: "Highlight Conflicting Trade Items"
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
  var APP_VERSION = "0.2.0-beta";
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
  var SettingsUI = {
    overlayId: "tk-settings-overlay",
    /** Debounced writer, rebuilt whenever the debounce interval itself changes. */
    _persist: () => {
    },
    /** Whether the modal's stylesheet has been added to the page yet. */
    _stylesInjected: false,
    init: () => {
      SettingsUI._rebuildPersist();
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
     * effect until the next page load — the setting silently described something
     * that was not happening.
     */
    _rebuildPersist: () => {
      SettingsUI._persist = debounce(() => {
        SettingsStore.save(Config);
        Log("Settings saved to GM storage.", "info");
        showToast({
          message: "Settings saved — reload the page to apply changes.",
          variant: "success"
        });
      }, Config.global.settingsSaveDebounceMs);
    },
    open: () => {
      if (document.getElementById(SettingsUI.overlayId)) return;
      if (!SettingsUI._stylesInjected) {
        injectStyle(SETTINGS_CSS);
        SettingsUI._stylesInjected = true;
      }
      const overlay = document.createElement("div");
      overlay.id = SettingsUI.overlayId;
      const panel2 = document.createElement("div");
      panel2.id = "tk-settings-panel";
      panel2.setAttribute("role", "dialog");
      panel2.setAttribute("aria-modal", "true");
      panel2.setAttribute("aria-label", "SCToolkit Settings");
      panel2.appendChild(SettingsUI._buildHeader());
      panel2.appendChild(SettingsUI._buildTabbedBody());
      overlay.appendChild(panel2);
      document.body.appendChild(overlay);
      SettingsUI._returnFocusTo = document.activeElement;
      SettingsUI._trapFocus(panel2);
      panel2.querySelector("button, input, select")?.focus();
    },
    /**
     * Keep Tab inside the dialog and close on Escape.
     *
     * Without this the keyboard walks straight out of a modal that is still
     * covering the page — the user is then tabbing through content they cannot
     * see or click.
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
        if (e.key !== "Tab") return;
        const isVisible = (el2) => typeof el2.checkVisibility === "function" ? el2.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true }) : el2.offsetWidth > 0 || el2.offsetHeight > 0 || el2.style.display !== "none";
        const focusable = Array.from(
          panel2.querySelectorAll(
            'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el2) => !el2.disabled && isVisible(el2));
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
      const overlay = document.getElementById(SettingsUI.overlayId);
      if (overlay) overlay.remove();
      SettingsUI._returnFocusTo?.focus?.();
      SettingsUI._returnFocusTo = null;
    },
    _buildHeader: () => {
      const header = document.createElement("div");
      header.id = "tk-settings-header";
      const title = document.createElement("h2");
      title.textContent = "SCToolkit Settings";
      const closeBtn = document.createElement("button");
      closeBtn.id = "tk-settings-close";
      closeBtn.type = "button";
      closeBtn.innerHTML = icon("x");
      closeBtn.title = "Close";
      closeBtn.setAttribute("aria-label", "Close settings");
      closeBtn.addEventListener("click", () => SettingsUI.close());
      header.appendChild(title);
      header.appendChild(closeBtn);
      return header;
    },
    _buildTabbedBody: () => {
      const body = document.createElement("div");
      body.id = "tk-settings-body";
      const tabBar = document.createElement("div");
      tabBar.id = "tk-settings-tabs";
      const globalTab = document.createElement("button");
      globalTab.type = "button";
      globalTab.className = "tk-settings-tab active";
      globalTab.textContent = "Global";
      const routesTab = document.createElement("button");
      routesTab.type = "button";
      routesTab.className = "tk-settings-tab";
      routesTab.textContent = "Modules & Routes";
      const regexTab = document.createElement("button");
      regexTab.type = "button";
      regexTab.className = "tk-settings-tab";
      regexTab.textContent = "RegEx Tester";
      const routeTesterTab = document.createElement("button");
      routeTesterTab.type = "button";
      routeTesterTab.className = "tk-settings-tab";
      routeTesterTab.textContent = "Route Tester";
      const diagTab = document.createElement("button");
      diagTab.type = "button";
      diagTab.className = "tk-settings-tab";
      diagTab.textContent = "Diagnostics";
      const badgesTab = document.createElement("button");
      badgesTab.type = "button";
      badgesTab.className = "tk-settings-tab";
      badgesTab.textContent = "Badges & Hotlinks";
      tabBar.append(
        globalTab,
        badgesTab,
        routesTab,
        regexTab,
        routeTesterTab,
        diagTab
      );
      const content = document.createElement("div");
      content.id = "tk-settings-tab-content";
      const panes = {
        global: SettingsUI._buildGlobalPane(),
        badges: SettingsUI._buildBadgesPane(),
        routes: SettingsUI._buildModulesPane(),
        regex: SettingsUI._buildRegexPane(),
        routetester: SettingsUI._buildRouteTesterPane(),
        diagnostics: SettingsUI._buildDiagnosticsPane()
      };
      const tabs = {
        global: globalTab,
        badges: badgesTab,
        routes: routesTab,
        regex: regexTab,
        routetester: routeTesterTab,
        diagnostics: diagTab
      };
      Object.values(panes).forEach((pane) => content.appendChild(pane));
      const activate = (name) => {
        Object.entries(tabs).forEach(
          ([key, tab]) => tab.classList.toggle("active", key === name)
        );
        Object.entries(panes).forEach(([key, pane]) => {
          pane.style.display = key === name ? "" : "none";
        });
        content.scrollTop = 0;
      };
      Object.entries(tabs).forEach(
        ([name, tab]) => tab.addEventListener("click", () => activate(name))
      );
      activate("global");
      body.appendChild(tabBar);
      body.appendChild(content);
      return body;
    },
    /**
     * Badge Configuration tab.
     *
     * Two groups — Toolbar Badges and Set Link Badges — each rendered as a
     * draggable, togglable list. Changes write to Config.global and live-update
     * the toolbar / injected badge groups immediately.
     */
    _buildBadgesPane: () => {
      const pane = document.createElement("div");
      pane.id = "tk-settings-badges";
      const title = document.createElement("div");
      title.className = "tk-settings-section-title";
      title.textContent = "Badges & Hotlinks Configuration";
      pane.appendChild(title);
      const hint = document.createElement("div");
      hint.className = "tk-settings-hint";
      hint.style.marginBottom = "12px";
      hint.textContent = "Configure toolbar action badges, set-link badges, and center-toolbar hotlinks (Top, Bottom, Search, or custom links). Click section headers to expand/collapse. Each item allows custom text, tooltip, launch target mode, and placement ordering.";
      pane.appendChild(hint);
      const buildCollapsibleSection = (sectionTitle, configKey, onApply, isHotlinkSection = false) => {
        const section = document.createElement("div");
        section.style.cssText = "margin-bottom:12px;border:1px solid var(--tk-border);border-radius:var(--tk-radius-sm);overflow:hidden;background:var(--tk-bg-base);";
        const getEntries = () => Config.global[configKey] || [];
        const header = document.createElement("div");
        header.style.cssText = "background:var(--tk-bg-elevated);padding:10px 12px;display:flex;align-items:center;justify-content:space-between;cursor:pointer;user-select:none;border-bottom:1px solid var(--tk-border);";
        const headerLeft = document.createElement("div");
        headerLeft.style.cssText = "display:flex;align-items:center;gap:8px;";
        const titleEl = document.createElement("span");
        titleEl.style.cssText = "font-family:var(--tk-font-mono);font-size:11px;font-weight:700;color:var(--tk-teal);text-transform:uppercase;letter-spacing:0.06em;";
        titleEl.textContent = sectionTitle;
        const countBadge = document.createElement("span");
        countBadge.style.cssText = "font-family:var(--tk-font-mono);font-size:9.5px;color:var(--tk-text-muted);background:var(--tk-bg-base);padding:2px 6px;border-radius:10px;border:1px solid var(--tk-border);";
        headerLeft.appendChild(titleEl);
        headerLeft.appendChild(countBadge);
        const toggleIcon = document.createElement("span");
        toggleIcon.style.cssText = "font-size:12px;color:var(--tk-text-muted);transition:transform 0.2s;";
        toggleIcon.textContent = "▼";
        header.appendChild(headerLeft);
        header.appendChild(toggleIcon);
        const body = document.createElement("div");
        body.style.cssText = "padding:12px;display:block;";
        let isCollapsed = false;
        header.addEventListener("click", () => {
          isCollapsed = !isCollapsed;
          body.style.display = isCollapsed ? "none" : "block";
          toggleIcon.textContent = isCollapsed ? "▶" : "▼";
        });
        const list = document.createElement("div");
        list.className = "tk-pin-config-list";
        body.appendChild(list);
        const updateCount = () => {
          const entries = getEntries();
          const activeCount = entries.filter((e) => e.enabled !== false).length;
          countBadge.textContent = `${activeCount}/${entries.length} active`;
        };
        const flush = () => {
          SettingsUI._persist();
          updateCount();
          onApply();
        };
        const rebuild = () => {
          list.innerHTML = "";
          const currentEntries = getEntries();
          updateCount();
          currentEntries.forEach((entry, idx) => {
            const isCustomHotlink = isHotlinkSection && entry.id !== "top" && entry.id !== "bottom" && entry.id !== "search";
            const badgeDef = !isHotlinkSection ? BADGES[entry.key] : null;
            if (!isHotlinkSection && !badgeDef) return;
            const card = document.createElement("div");
            card.className = "tk-pin-config-row" + (entry.enabled === false ? " tk-pin-disabled" : "");
            card.style.cssText = "background:var(--tk-bg-base);border:1px solid var(--tk-border);border-radius:var(--tk-radius-sm);padding:10px;margin-bottom:10px;display:flex;flex-direction:column;gap:8px;";
            card.draggable = true;
            const topRow = document.createElement("div");
            topRow.style.cssText = "display:flex;align-items:center;justify-content:space-between;gap:8px;border-bottom:1px solid var(--tk-border);padding-bottom:6px;";
            const leftHeader = document.createElement("div");
            leftHeader.style.cssText = "display:inline-flex;align-items:center;gap:6px;";
            const handle = document.createElement("span");
            handle.className = "tk-pin-drag-handle";
            handle.title = "Drag to reorder";
            handle.innerHTML = "&#9776;";
            handle.setAttribute("aria-hidden", "true");
            leftHeader.appendChild(handle);
            const toggle = document.createElement("input");
            toggle.type = "checkbox";
            toggle.className = "tk-pin-config-toggle";
            toggle.checked = entry.enabled !== false;
            toggle.title = toggle.checked ? "Disable item" : "Enable item";
            toggle.addEventListener("change", () => {
              entry.enabled = toggle.checked;
              card.classList.toggle("tk-pin-disabled", !toggle.checked);
              flush();
            });
            leftHeader.appendChild(toggle);
            const nameWrap = document.createElement("span");
            nameWrap.className = "tk-pin-config-name";
            nameWrap.style.cssText = "font-family:var(--tk-font-mono);font-size:11px;font-weight:700;color:var(--tk-text);";
            const displayName = isHotlinkSection ? entry.text || entry.id || `Hotlink ${idx + 1}` : badgeDef.title || entry.key;
            nameWrap.textContent = displayName;
            leftHeader.appendChild(nameWrap);
            topRow.appendChild(leftHeader);
            const actions = document.createElement("span");
            actions.className = "tk-pin-config-actions";
            const upBtn = document.createElement("button");
            upBtn.type = "button";
            upBtn.className = "tk-pin-reorder-btn";
            upBtn.title = "Move up";
            upBtn.innerHTML = "&#8593;";
            upBtn.disabled = idx === 0;
            upBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              if (idx === 0) return;
              const arr = getEntries();
              [arr[idx - 1], arr[idx]] = [arr[idx], arr[idx - 1]];
              if (isHotlinkSection)
                arr.forEach((item, i) => {
                  item.placement = i + 1;
                });
              Config.global[configKey] = arr;
              flush();
              rebuild();
            });
            const downBtn = document.createElement("button");
            downBtn.type = "button";
            downBtn.className = "tk-pin-reorder-btn";
            downBtn.title = "Move down";
            downBtn.innerHTML = "&#8595;";
            downBtn.disabled = idx === currentEntries.length - 1;
            downBtn.addEventListener("click", (e) => {
              e.stopPropagation();
              if (idx === currentEntries.length - 1) return;
              const arr = getEntries();
              [arr[idx], arr[idx + 1]] = [arr[idx + 1], arr[idx]];
              if (isHotlinkSection)
                arr.forEach((item, i) => {
                  item.placement = i + 1;
                });
              Config.global[configKey] = arr;
              flush();
              rebuild();
            });
            actions.appendChild(upBtn);
            actions.appendChild(downBtn);
            if (isCustomHotlink) {
              const delBtn = document.createElement("button");
              delBtn.type = "button";
              delBtn.className = "tk-pin-remove-btn";
              delBtn.title = "Remove hotlink";
              delBtn.innerHTML = icon("x");
              delBtn.addEventListener("click", (e) => {
                e.stopPropagation();
                Config.global[configKey].splice(idx, 1);
                (Config.global[configKey] || []).forEach((item, i) => {
                  item.placement = i + 1;
                });
                flush();
                rebuild();
              });
              actions.appendChild(delBtn);
            }
            topRow.appendChild(actions);
            card.appendChild(topRow);
            card.addEventListener("dragstart", (e) => {
              e.dataTransfer.effectAllowed = "move";
              e.dataTransfer.setData("text/plain", String(idx));
              setTimeout(() => card.classList.add("tk-pin-row-dragging"), 0);
            });
            card.addEventListener("dragend", () => {
              card.classList.remove("tk-pin-row-dragging");
              list.querySelectorAll(".tk-pin-row-drag-over").forEach((r) => r.classList.remove("tk-pin-row-drag-over"));
            });
            card.addEventListener("dragover", (e) => {
              e.preventDefault();
              e.dataTransfer.dropEffect = "move";
              list.querySelectorAll(".tk-pin-row-drag-over").forEach((r) => r.classList.remove("tk-pin-row-drag-over"));
              card.classList.add("tk-pin-row-drag-over");
            });
            card.addEventListener("dragleave", () => {
              card.classList.remove("tk-pin-row-drag-over");
            });
            card.addEventListener("drop", (e) => {
              e.preventDefault();
              card.classList.remove("tk-pin-row-drag-over");
              const srcIdx = parseInt(e.dataTransfer.getData("text/plain"), 10);
              if (isNaN(srcIdx) || srcIdx === idx) return;
              const arr = getEntries();
              const [moved] = arr.splice(srcIdx, 1);
              arr.splice(idx, 0, moved);
              if (isHotlinkSection)
                arr.forEach((item, i) => {
                  item.placement = i + 1;
                });
              Config.global[configKey] = arr;
              flush();
              rebuild();
            });
            const fieldsRow = document.createElement("div");
            fieldsRow.style.cssText = "display:grid;grid-template-columns:1fr 1.25fr 1.25fr 1fr;gap:8px;";
            const textGroup = document.createElement("div");
            const textLabel = document.createElement("label");
            textLabel.style.cssText = "display:block;font-family:var(--tk-font-mono);font-size:9.5px;font-weight:700;color:var(--tk-text-muted);margin-bottom:2px;";
            textLabel.textContent = isHotlinkSection ? "Link Text" : "Badge Text";
            const textInput = document.createElement("input");
            textInput.type = "text";
            textInput.value = isHotlinkSection ? entry.text || "" : entry.text !== void 0 ? entry.text : badgeDef.text || "";
            textInput.style.cssText = "width:100%;padding:4px 6px;font-family:var(--tk-font-mono);font-size:10.5px;border:1px solid var(--tk-border-strong);border-radius:3px;background:var(--tk-bg-elevated);color:var(--tk-text);box-sizing:border-box;";
            textInput.addEventListener("change", () => {
              entry.text = textInput.value.trim();
              flush();
            });
            textGroup.appendChild(textLabel);
            textGroup.appendChild(textInput);
            const urlGroup = document.createElement("div");
            const urlLabel = document.createElement("label");
            urlLabel.style.cssText = "display:block;font-family:var(--tk-font-mono);font-size:9.5px;font-weight:700;color:var(--tk-text-muted);margin-bottom:2px;";
            urlLabel.textContent = isHotlinkSection ? "Link URL" : "Badge Key / Type";
            const urlInput = document.createElement("input");
            urlInput.type = "text";
            if (isHotlinkSection) {
              urlInput.value = entry.url || "";
              urlInput.style.cssText = "width:100%;padding:4px 6px;font-family:var(--tk-font-mono);font-size:10.5px;border:1px solid var(--tk-border-strong);border-radius:3px;background:var(--tk-bg-elevated);color:var(--tk-text);box-sizing:border-box;";
              urlInput.addEventListener("change", () => {
                entry.url = urlInput.value.trim();
                flush();
              });
            } else {
              urlInput.value = badgeDef.getUrl ? badgeDef.getUrl("SID", "PARENT") : `${entry.key} (Action)`;
              urlInput.readOnly = true;
              urlInput.style.cssText = "width:100%;padding:4px 6px;font-family:var(--tk-font-mono);font-size:10.5px;border:1px solid var(--tk-border);border-radius:3px;background:var(--tk-bg-base);color:var(--tk-text-muted);box-sizing:border-box;cursor:default;";
            }
            urlGroup.appendChild(urlLabel);
            urlGroup.appendChild(urlInput);
            const tooltipGroup = document.createElement("div");
            const tooltipLabel = document.createElement("label");
            tooltipLabel.style.cssText = "display:block;font-family:var(--tk-font-mono);font-size:9.5px;font-weight:700;color:var(--tk-text-muted);margin-bottom:2px;";
            tooltipLabel.textContent = isHotlinkSection ? "Link Tooltip" : "Badge Tooltip";
            const tooltipInput = document.createElement("input");
            tooltipInput.type = "text";
            tooltipInput.value = isHotlinkSection ? entry.tooltip || "" : entry.tooltip !== void 0 ? entry.tooltip : badgeDef.title || "";
            tooltipInput.style.cssText = "width:100%;padding:4px 6px;font-family:var(--tk-font-mono);font-size:10.5px;border:1px solid var(--tk-border-strong);border-radius:3px;background:var(--tk-bg-elevated);color:var(--tk-text);box-sizing:border-box;";
            tooltipInput.addEventListener("change", () => {
              entry.tooltip = tooltipInput.value.trim();
              flush();
            });
            tooltipGroup.appendChild(tooltipLabel);
            tooltipGroup.appendChild(tooltipInput);
            const targetGroup = document.createElement("div");
            const targetLabel = document.createElement("label");
            targetLabel.style.cssText = "display:block;font-family:var(--tk-font-mono);font-size:9.5px;font-weight:700;color:var(--tk-text-muted);margin-bottom:2px;";
            targetLabel.textContent = "Launch Target";
            const targetSelect = document.createElement("select");
            targetSelect.style.cssText = "width:100%;padding:4px 6px;font-family:var(--tk-font-mono);font-size:10.5px;border:1px solid var(--tk-border-strong);border-radius:3px;background:var(--tk-bg-elevated);color:var(--tk-text);box-sizing:border-box;";
            const optInline = document.createElement("option");
            optInline.value = "inline";
            optInline.textContent = "Directly In-Line";
            if ((entry.target || "inline") === "inline")
              optInline.selected = true;
            const optBg = document.createElement("option");
            optBg.value = "background";
            optBg.textContent = "New Background Tab";
            if (entry.target === "background") optBg.selected = true;
            targetSelect.appendChild(optInline);
            targetSelect.appendChild(optBg);
            targetSelect.addEventListener("change", () => {
              entry.target = targetSelect.value;
              flush();
            });
            targetGroup.appendChild(targetLabel);
            targetGroup.appendChild(targetSelect);
            fieldsRow.appendChild(textGroup);
            fieldsRow.appendChild(urlGroup);
            fieldsRow.appendChild(tooltipGroup);
            fieldsRow.appendChild(targetGroup);
            card.appendChild(fieldsRow);
            list.appendChild(card);
          });
          if (isHotlinkSection) {
            const addBtn = document.createElement("button");
            addBtn.type = "button";
            addBtn.className = "sctk-btn";
            addBtn.style.cssText = "margin-top:4px;font-size:10px;padding:4px 10px;";
            addBtn.textContent = "+ Add Custom Hotlink";
            addBtn.addEventListener("click", () => {
              if (!Config.global.hotlinks) Config.global.hotlinks = [];
              const nextPlacement = Config.global.hotlinks.length + 1;
              Config.global.hotlinks.push({
                id: `custom_${Date.now()}`,
                text: "Link",
                url: "/",
                tooltip: "Custom link",
                placement: nextPlacement,
                enabled: true,
                target: "inline"
              });
              flush();
              rebuild();
            });
            list.appendChild(addBtn);
          }
        };
        rebuild();
        section.appendChild(header);
        section.appendChild(body);
        return section;
      };
      pane.appendChild(
        buildCollapsibleSection(
          "Toolbar Badges",
          "toolbarBadges",
          () => Toolbar.renderCenterContext()
        )
      );
      pane.appendChild(
        buildCollapsibleSection(
          "Set Link Badges",
          "setLinkBadges",
          () => reinjectSetActions()
        )
      );
      pane.appendChild(
        buildCollapsibleSection(
          "Toolbar Hotlinks",
          "hotlinks",
          () => Toolbar.renderCenterContext(),
          true
        )
      );
      return pane;
    },
    _buildModulesPane: () => {
      const pane = document.createElement("div");
      pane.id = "tk-settings-modules";
      const sectionTitle = document.createElement("div");
      sectionTitle.className = "tk-settings-section-title";
      sectionTitle.textContent = "Modules & Routes";
      pane.appendChild(sectionTitle);
      const sortedModules = [...ModuleRegistry].sort(
        (a, b) => a.name.localeCompare(b.name)
      );
      sortedModules.forEach((mod) => {
        const cfg = Config.modules[mod.id];
        if (!cfg) return;
        const row = document.createElement("div");
        row.className = "tk-settings-module-row tk-accordion-item";
        const header = document.createElement("div");
        header.className = "tk-accordion-header";
        const headerLeft = document.createElement("div");
        headerLeft.className = "tk-accordion-header-left";
        const label = document.createElement("label");
        label.className = "tk-module-label";
        const checkbox = document.createElement("input");
        checkbox.type = "checkbox";
        checkbox.checked = !!cfg.enabled;
        checkbox.title = "Enable or disable this module on matching pages.";
        checkbox.addEventListener("click", (e) => {
          e.stopPropagation();
        });
        checkbox.addEventListener("change", () => {
          cfg.enabled = checkbox.checked;
          Log(
            `Config change: module '${mod.id}' enabled = ${cfg.enabled}`,
            "info"
          );
          SettingsUI._persist();
        });
        const nameSpan = document.createElement("span");
        nameSpan.className = "tk-module-name";
        nameSpan.textContent = mod.name;
        label.appendChild(checkbox);
        label.appendChild(nameSpan);
        const desc = document.createElement("div");
        desc.className = "tk-settings-module-desc";
        desc.textContent = mod.description;
        headerLeft.appendChild(label);
        headerLeft.appendChild(desc);
        header.appendChild(headerLeft);
        const toggleBtn = document.createElement("button");
        toggleBtn.type = "button";
        toggleBtn.className = "tk-accordion-toggle-btn";
        toggleBtn.setAttribute("aria-expanded", "false");
        toggleBtn.setAttribute("aria-label", `Expand routes for ${mod.name}`);
        toggleBtn.title = "Expand route patterns";
        toggleBtn.innerHTML = icon("chevronDown");
        header.appendChild(toggleBtn);
        row.appendChild(header);
        const body = document.createElement("div");
        body.className = "tk-accordion-body";
        body.style.display = "none";
        if (mod.actionLabels && Object.keys(mod.actionLabels).length > 0) {
          const actionsWrap = document.createElement("div");
          actionsWrap.className = "tk-settings-actions";
          Object.keys(mod.actionLabels).forEach((actionKey) => {
            const actionLabel = document.createElement("label");
            const actionCheckbox = document.createElement("input");
            actionCheckbox.type = "checkbox";
            actionCheckbox.checked = !!cfg.actions[actionKey];
            actionCheckbox.title = "Toggle this sub-feature independently of the module itself.";
            actionCheckbox.addEventListener("change", () => {
              cfg.actions[actionKey] = actionCheckbox.checked;
              Log(
                `Config change: module '${mod.id}' action '${actionKey}' = ${actionCheckbox.checked}`,
                "info"
              );
              SettingsUI._persist();
            });
            const actionText = document.createElement("span");
            actionText.textContent = mod.actionLabels[actionKey];
            actionLabel.appendChild(actionCheckbox);
            actionLabel.appendChild(actionText);
            actionsWrap.appendChild(actionLabel);
          });
          body.appendChild(actionsWrap);
        }
        body.appendChild(SettingsUI._buildRouteEditor(mod, cfg));
        row.appendChild(body);
        const toggleAccordion = (e) => {
          if (e.target.tagName === "INPUT" || e.target.closest("label.tk-module-label")) {
            return;
          }
          const isOpen2 = body.style.display !== "none";
          body.style.display = isOpen2 ? "none" : "block";
          toggleBtn.setAttribute("aria-expanded", String(!isOpen2));
          row.classList.toggle("tk-accordion-open", !isOpen2);
        };
        header.addEventListener("click", toggleAccordion);
        pane.appendChild(row);
      });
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
        SettingsUI._persist();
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
    _buildCollapsibleSection: (title, contentElements, description = "", defaultExpanded = false) => {
      const section = document.createElement("div");
      section.className = "tk-settings-collapsible-section";
      section.style.cssText = "margin-bottom:12px; border:1px solid var(--tk-border); border-radius:var(--tk-radius-md); overflow:hidden; background:var(--tk-bg-surface);";
      const header = document.createElement("button");
      header.type = "button";
      header.className = "tk-settings-section-header";
      header.style.cssText = "width:100%; display:flex; align-items:center; justify-content:space-between; padding:10px 14px; background:var(--tk-bg-subtle); border:none; color:var(--tk-teal); font-weight:700; font-size:12px; letter-spacing:0.5px; text-transform:uppercase; cursor:pointer; text-align:left; user-select:none; transition:background 0.15s ease;";
      const titleSpan = document.createElement("span");
      titleSpan.textContent = title;
      const toggleIconSpan = document.createElement("span");
      toggleIconSpan.className = "tk-section-toggle-icon";
      toggleIconSpan.style.cssText = "display:inline-flex; align-items:center; transition:transform 0.2s ease;";
      toggleIconSpan.innerHTML = icon("chevronDown");
      header.appendChild(titleSpan);
      header.appendChild(toggleIconSpan);
      const body = document.createElement("div");
      body.className = "tk-settings-section-body";
      body.style.cssText = "padding:12px 14px; border-top:1px solid var(--tk-border);";
      if (description) {
        const desc = document.createElement("div");
        desc.className = "tk-settings-hint";
        desc.style.marginBottom = "10px";
        desc.textContent = description;
        body.appendChild(desc);
      }
      if (Array.isArray(contentElements)) {
        contentElements.forEach((el2) => {
          if (el2) body.appendChild(el2);
        });
      } else if (contentElements) {
        body.appendChild(contentElements);
      }
      let isExpanded = defaultExpanded;
      const updateState = () => {
        body.style.display = isExpanded ? "block" : "none";
        toggleIconSpan.style.transform = isExpanded ? "rotate(0deg)" : "rotate(-90deg)";
        header.setAttribute("aria-expanded", String(isExpanded));
      };
      header.addEventListener("click", () => {
        isExpanded = !isExpanded;
        updateState();
      });
      section._setExpanded = (expanded) => {
        isExpanded = expanded;
        updateState();
      };
      section._isExpanded = () => isExpanded;
      section._defaultExpanded = defaultExpanded;
      updateState();
      section.appendChild(header);
      section.appendChild(body);
      return section;
    },
    _buildGlobalPane: () => {
      const pane = document.createElement("div");
      pane.id = "tk-settings-global";
      const searchWrap = document.createElement("div");
      searchWrap.id = "tk-settings-search-wrap";
      searchWrap.style.cssText = "margin-bottom:12px; display:flex; align-items:center; gap:8px;";
      const searchInput = document.createElement("input");
      searchInput.type = "text";
      searchInput.id = "tk-settings-search-input";
      searchInput.placeholder = "Search global settings (e.g. pacing, retry, delay, theme, cache)...";
      searchInput.style.cssText = "flex:1; padding:6px 10px; border-radius:var(--tk-radius-sm); border:1px solid var(--tk-border-strong); background:var(--tk-bg-base); color:var(--tk-text); font-size:12px; outline:none;";
      const clearSearchBtn = document.createElement("button");
      clearSearchBtn.type = "button";
      clearSearchBtn.style.cssText = "background:none; border:none; color:var(--tk-text-muted); cursor:pointer; padding:4px; display:none; align-items:center; justify-content:center;";
      clearSearchBtn.innerHTML = icon("x");
      clearSearchBtn.title = "Clear search filter";
      searchWrap.append(searchInput, clearSearchBtn);
      pane.appendChild(searchWrap);
      const filterGlobalSettings = (query) => {
        const q = query.trim().toLowerCase();
        clearSearchBtn.style.display = q ? "inline-flex" : "none";
        const globalSections = pane.querySelectorAll(
          ".tk-settings-collapsible-section"
        );
        globalSections.forEach((section) => {
          if (!q) {
            section.style.display = "";
            if (typeof section._setExpanded === "function") {
              section._setExpanded(section._defaultExpanded ?? false);
            }
            const fields2 = section.querySelectorAll(".tk-settings-field");
            fields2.forEach((f) => {
              f.style.display = "";
            });
            return;
          }
          const sectionHeaderText = section.querySelector(".tk-settings-section-header")?.textContent?.toLowerCase() || "";
          const fields = section.querySelectorAll(".tk-settings-field");
          let matchedCount = 0;
          fields.forEach((field) => {
            const text = field.textContent.toLowerCase();
            const matches = sectionHeaderText.includes(q) || text.includes(q);
            field.style.display = matches ? "" : "none";
            if (matches) matchedCount++;
          });
          if (sectionHeaderText.includes(q) || matchedCount > 0) {
            section.style.display = "";
            if (typeof section._setExpanded === "function") {
              section._setExpanded(true);
            }
          } else {
            section.style.display = "none";
          }
        });
      };
      searchInput.addEventListener(
        "input",
        () => filterGlobalSettings(searchInput.value)
      );
      clearSearchBtn.addEventListener("click", () => {
        searchInput.value = "";
        filterGlobalSettings("");
        searchInput.focus();
      });
      GLOBAL_SECTIONS.forEach((section) => {
        const fields = section.fields.map(
          (field) => SettingsUI._buildRangeField(field)
        );
        pane.appendChild(
          SettingsUI._buildCollapsibleSection(
            section.title,
            fields,
            section.description,
            false
          )
        );
      });
      const themeField = document.createElement("div");
      themeField.className = "tk-settings-field";
      const themeLabel = document.createElement("label");
      themeLabel.textContent = "Theme";
      const themeSelect = document.createElement("select");
      themeSelect.title = "auto follows your operating system. The site itself has no theme to follow.";
      THEMES.forEach((value) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = value.charAt(0).toUpperCase() + value.slice(1);
        if (Config.global.theme === value) opt.selected = true;
        themeSelect.appendChild(opt);
      });
      themeSelect.addEventListener("change", () => {
        Config.global.theme = themeSelect.value;
        applyTheme();
        Log(`Config change: global.theme = ${themeSelect.value}`, "info");
        SettingsUI._persist();
      });
      themeField.append(themeLabel, themeSelect);
      const logField = document.createElement("div");
      logField.className = "tk-settings-field";
      const logLabel = document.createElement("label");
      logLabel.textContent = "Console Log Level";
      const logSelect = document.createElement("select");
      logSelect.title = "debug: everything. info: normal operation (default). warn: only problems worth noticing. error: only failures.";
      ["debug", "info", "warn", "error"].forEach((lvl) => {
        const opt = document.createElement("option");
        opt.value = lvl;
        opt.textContent = lvl.charAt(0).toUpperCase() + lvl.slice(1);
        if (Config.global.logLevel === lvl) opt.selected = true;
        logSelect.appendChild(opt);
      });
      logSelect.addEventListener("change", () => {
        Config.global.logLevel = logSelect.value;
        RuntimeSettings.logLevel = logSelect.value;
        Log(`Config change: global.logLevel = ${logSelect.value}`, "info");
        SettingsUI._persist();
      });
      logField.appendChild(logLabel);
      logField.appendChild(logSelect);
      const tzField = document.createElement("div");
      tzField.className = "tk-settings-field";
      const tzLabel = document.createElement("label");
      tzLabel.textContent = "Log Timezone";
      const tzSelect = document.createElement("select");
      tzSelect.title = "Select timezone for console/diagnostic logging. Auto-detect uses your local browser timezone with fallback to US Central (America/Chicago).";
      [
        { value: "auto", label: "Auto-Detect (Client Local)" },
        { value: "America/Chicago", label: "US Central (America/Chicago)" },
        { value: "America/New_York", label: "US Eastern (America/New_York)" },
        { value: "America/Denver", label: "US Mountain (America/Denver)" },
        {
          value: "America/Los_Angeles",
          label: "US Pacific (America/Los_Angeles)"
        },
        { value: "UTC", label: "UTC" }
      ].forEach(({ value, label }) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = label;
        if ((Config.global.timezone || "auto") === value) opt.selected = true;
        tzSelect.appendChild(opt);
      });
      tzSelect.addEventListener("change", () => {
        Config.global.timezone = tzSelect.value;
        RuntimeSettings.timezone = tzSelect.value;
        Log(`Config change: global.timezone = ${tzSelect.value}`, "info");
        SettingsUI._persist();
      });
      tzField.append(tzLabel, tzSelect);
      const tsFormatField = document.createElement("div");
      tsFormatField.className = "tk-settings-field";
      const tsFormatLabel = document.createElement("label");
      tsFormatLabel.textContent = "Log Timestamp Format";
      const tsFormatInput = document.createElement("input");
      tsFormatInput.type = "text";
      tsFormatInput.value = Config.global.timestampFormat || "HH:mm:ss.SSS TZ";
      tsFormatInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      tsFormatInput.title = "Tokens: YYYY, YY, MM, DD, HH, hh, mm, ss, SSS, A, TZ";
      tsFormatInput.addEventListener("change", () => {
        const val = tsFormatInput.value.trim() || "HH:mm:ss.SSS TZ";
        Config.global.timestampFormat = val;
        RuntimeSettings.timestampFormat = val;
        Log(`Config change: global.timestampFormat = ${val}`, "info");
        SettingsUI._persist();
      });
      const tsFormatHint = document.createElement("div");
      tsFormatHint.className = "tk-settings-hint";
      tsFormatHint.textContent = "Tokens: YYYY, YY, MM, DD, HH, hh, mm, ss, SSS, A, TZ (e.g. HH:mm:ss.SSS TZ, YYYYmmDDHHMMSS, YYYY-MM-DD HH:mm:ss)";
      tsFormatField.append(tsFormatLabel, tsFormatInput, tsFormatHint);
      pane.appendChild(
        SettingsUI._buildCollapsibleSection(
          "Appearance & Diagnostic Logging",
          [themeField, logField, tzField, tsFormatField],
          "Control visual dark/light themes and console logger formatting.",
          false
        )
      );
      const templateField = document.createElement("div");
      templateField.className = "tk-settings-field";
      const templateLabel = document.createElement("label");
      templateLabel.textContent = "Friendly Copy Template Format";
      const templateInput = document.createElement("input");
      templateInput.type = "text";
      templateInput.value = Config.global.cardFormatterTemplate || "{PlayerName} - {Year} {SetName} {Tags} {PR} #{CardNo}";
      templateInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      templateInput.title = "Tokens: {Year}, {SetName}, {InsertSetName}, {PlayerName}, {PlayerTeam}, {Tags}, {PR}, {CardNo}";
      templateInput.addEventListener("change", () => {
        Config.global.cardFormatterTemplate = templateInput.value.trim();
        Log(
          `Config change: global.cardFormatterTemplate = ${Config.global.cardFormatterTemplate}`,
          "info"
        );
        SettingsUI._persist();
      });
      const templateHint = document.createElement("div");
      templateHint.className = "tk-settings-hint";
      templateHint.textContent = "Tokens: {Year}, {SetName}, {InsertSetName}, {PlayerName}, {PlayerTeam}, {Tags}, {PR}, {CardNo}";
      templateField.append(templateLabel, templateInput, templateHint);
      const tsvTemplateField = document.createElement("div");
      tsvTemplateField.className = "tk-settings-field";
      const tsvTemplateLabel = document.createElement("label");
      tsvTemplateLabel.textContent = "TSV Copy Template Format";
      const tsvTemplateInput = document.createElement("input");
      tsvTemplateInput.type = "text";
      tsvTemplateInput.value = Config.global.cardFormatterTSVTemplate || "{Year}\\t{SetName}\\t{InsertSetName}\\t{PlayerName}\\t{PlayerTeam}\\t{Tags}\\t{PR}\\t{CardNo}";
      tsvTemplateInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      tsvTemplateInput.title = "Tokens: {Year}, {SetName}, {InsertSetName}, {PlayerName}, {PlayerTeam}, {Tags}, {PR}, {CardNo}";
      tsvTemplateInput.addEventListener("change", () => {
        Config.global.cardFormatterTSVTemplate = tsvTemplateInput.value;
        Log(
          `Config change: global.cardFormatterTSVTemplate = ${Config.global.cardFormatterTSVTemplate}`,
          "info"
        );
        SettingsUI._persist();
      });
      const tsvTemplateHint = document.createElement("div");
      tsvTemplateHint.className = "tk-settings-hint";
      tsvTemplateHint.textContent = "Tokens: {Year}, {SetName}, {InsertSetName}, {PlayerName}, {PlayerTeam}, {Tags}, {PR}, {CardNo}";
      tsvTemplateField.append(
        tsvTemplateLabel,
        tsvTemplateInput,
        tsvTemplateHint
      );
      const ignoredTagsField = document.createElement("div");
      ignoredTagsField.className = "tk-settings-field";
      const ignoredTagsLabel = document.createElement("label");
      ignoredTagsLabel.textContent = "Ignored Tags List";
      const ignoredTagsInput = document.createElement("input");
      ignoredTagsInput.type = "text";
      ignoredTagsInput.value = Config.global.cardFormatterIgnoredTags || "ASR, LL, TC, CL";
      ignoredTagsInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      ignoredTagsInput.title = "Comma-separated list of card tags to ignore when extracting card metadata.";
      ignoredTagsInput.addEventListener("change", () => {
        Config.global.cardFormatterIgnoredTags = ignoredTagsInput.value.trim();
        Log(
          `Config change: global.cardFormatterIgnoredTags = ${Config.global.cardFormatterIgnoredTags}`,
          "info"
        );
        SettingsUI._persist();
      });
      const ignoredTagsHint = document.createElement("div");
      ignoredTagsHint.className = "tk-settings-hint";
      ignoredTagsHint.textContent = "Comma-separated tags to ignore when extracting card metadata (e.g. ASR, LL, TC, CL)";
      ignoredTagsField.append(
        ignoredTagsLabel,
        ignoredTagsInput,
        ignoredTagsHint
      );
      const tagSeparatorField = document.createElement("div");
      tagSeparatorField.className = "tk-settings-field";
      const tagSeparatorLabel = document.createElement("label");
      tagSeparatorLabel.textContent = "Tag Separator";
      const tagSeparatorInput = document.createElement("input");
      tagSeparatorInput.type = "text";
      tagSeparatorInput.value = Config.global.cardFormatterTagSeparator ?? "";
      tagSeparatorInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      tagSeparatorInput.title = "Separator character(s) between tags (e.g. space, comma, semicolon). Blank (default) resolves to space.";
      tagSeparatorInput.addEventListener("change", () => {
        Config.global.cardFormatterTagSeparator = tagSeparatorInput.value;
        Log(
          `Config change: global.cardFormatterTagSeparator = ${Config.global.cardFormatterTagSeparator}`,
          "info"
        );
        SettingsUI._persist();
      });
      const tagSeparatorHint = document.createElement("div");
      tagSeparatorHint.className = "tk-settings-hint";
      tagSeparatorHint.textContent = "Delimiter used between tags when formatted (e.g. space, comma, semicolon). Blank defaults to single space.";
      tagSeparatorField.append(
        tagSeparatorLabel,
        tagSeparatorInput,
        tagSeparatorHint
      );
      const tagReplacerField = document.createElement("div");
      tagReplacerField.className = "tk-settings-field";
      const tagReplacerLabel = document.createElement("label");
      tagReplacerLabel.textContent = "Tag Replacements";
      const tagReplacerInput = document.createElement("input");
      tagReplacerInput.type = "text";
      tagReplacerInput.value = Config.global.cardFormatterTagReplacer ?? "";
      tagReplacerInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      tagReplacerInput.title = "Key-value mapping pairs for tag replacements (e.g. AU: AUTO, TC: CL).";
      tagReplacerInput.addEventListener("change", () => {
        Config.global.cardFormatterTagReplacer = tagReplacerInput.value.trim();
        Log(
          `Config change: global.cardFormatterTagReplacer = ${Config.global.cardFormatterTagReplacer}`,
          "info"
        );
        SettingsUI._persist();
      });
      const tagReplacerHint = document.createElement("div");
      tagReplacerHint.className = "tk-settings-hint";
      tagReplacerHint.textContent = "Comma-separated pairs (e.g. AU: AUTO, TC: CL). Replaces left-side tag with right-side tag value.";
      tagReplacerField.append(
        tagReplacerLabel,
        tagReplacerInput,
        tagReplacerHint
      );
      const outputModeField = document.createElement("div");
      outputModeField.className = "tk-settings-field";
      const outputModeLabel = document.createElement("label");
      outputModeLabel.textContent = "Output Mode";
      const outputModeSelect = document.createElement("select");
      outputModeSelect.title = "popover: show floating copy button near text. inline: render small buttons below card/player. clipboard: auto-copy to clipboard.";
      [
        { value: "popover", label: "Floating Popover" },
        { value: "inline", label: "Inline Buttons" },
        { value: "clipboard", label: "Auto-Copy to Clipboard" }
      ].forEach(({ value, label }) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = label;
        if (Config.global.cardFormatterOutputMode === value) opt.selected = true;
        outputModeSelect.appendChild(opt);
      });
      outputModeSelect.addEventListener("change", () => {
        Config.global.cardFormatterOutputMode = outputModeSelect.value;
        Log(
          `Config change: global.cardFormatterOutputMode = ${outputModeSelect.value}`,
          "info"
        );
        SettingsUI._persist();
      });
      outputModeField.append(outputModeLabel, outputModeSelect);
      const linkTargetField = document.createElement("div");
      linkTargetField.className = "tk-settings-field";
      const linkTargetLabel = document.createElement("label");
      linkTargetLabel.textContent = "Link Opening Target";
      const linkTargetSelect = document.createElement("select");
      linkTargetSelect.title = "Specify whether external links (Baseball Reference & Google) open in background tab or focused tab.";
      [
        { value: "background", label: "New Tab (Background)" },
        { value: "focus", label: "New Tab with Focus" }
      ].forEach(({ value, label }) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = label;
        if ((Config.global.cardFormatterLinkTarget || "background") === value)
          opt.selected = true;
        linkTargetSelect.appendChild(opt);
      });
      linkTargetSelect.addEventListener("change", () => {
        Config.global.cardFormatterLinkTarget = linkTargetSelect.value;
        Log(
          `Config change: global.cardFormatterLinkTarget = ${linkTargetSelect.value}`,
          "info"
        );
        SettingsUI._persist();
      });
      linkTargetField.append(linkTargetLabel, linkTargetSelect);
      const popoverDurationField = document.createElement("div");
      popoverDurationField.className = "tk-settings-field";
      const popoverDurationLabel = document.createElement("label");
      popoverDurationLabel.textContent = "Popover Duration (ms)";
      const popoverDurationInput = document.createElement("input");
      popoverDurationInput.type = "number";
      popoverDurationInput.min = "500";
      popoverDurationInput.max = "30000";
      popoverDurationInput.step = "500";
      popoverDurationInput.value = Config.global.cardFormatterPopoverDurationMs || 4e3;
      popoverDurationInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      popoverDurationInput.title = "How long the floating copy popover stays visible before auto-dismissing.";
      popoverDurationInput.addEventListener("change", () => {
        const val = parseInt(popoverDurationInput.value, 10);
        Config.global.cardFormatterPopoverDurationMs = isNaN(val) ? 4e3 : val;
        Log(
          `Config change: global.cardFormatterPopoverDurationMs = ${Config.global.cardFormatterPopoverDurationMs}`,
          "info"
        );
        SettingsUI._persist();
      });
      const popoverDurationHint = document.createElement("div");
      popoverDurationHint.className = "tk-settings-hint";
      popoverDurationHint.textContent = "How long the floating copy popover stays visible before auto-dismissing (in milliseconds).";
      popoverDurationField.append(
        popoverDurationLabel,
        popoverDurationInput,
        popoverDurationHint
      );
      const showCopyField = document.createElement("div");
      showCopyField.className = "tk-settings-field";
      const showCopyLabel = document.createElement("label");
      showCopyLabel.style.display = "flex";
      showCopyLabel.style.alignItems = "center";
      showCopyLabel.style.gap = "6px";
      showCopyLabel.style.cursor = "pointer";
      const showCopyCheckbox = document.createElement("input");
      showCopyCheckbox.type = "checkbox";
      showCopyCheckbox.checked = Config.global.cardFormatterShowCopy !== false;
      const showTSVField = document.createElement("div");
      showTSVField.className = "tk-settings-field";
      const showTSVLabel = document.createElement("label");
      showTSVLabel.style.display = "flex";
      showTSVLabel.style.alignItems = "center";
      showTSVLabel.style.gap = "6px";
      showTSVLabel.style.cursor = "pointer";
      const showTSVCheckbox = document.createElement("input");
      showTSVCheckbox.type = "checkbox";
      showTSVCheckbox.checked = Config.global.cardFormatterShowTSV !== false;
      const showGoogleSheetField = document.createElement("div");
      showGoogleSheetField.className = "tk-settings-field";
      const showGoogleSheetLabel = document.createElement("label");
      showGoogleSheetLabel.style.display = "flex";
      showGoogleSheetLabel.style.alignItems = "center";
      showGoogleSheetLabel.style.gap = "6px";
      showGoogleSheetLabel.style.cursor = "pointer";
      const showGoogleSheetCheckbox = document.createElement("input");
      showGoogleSheetCheckbox.type = "checkbox";
      showGoogleSheetCheckbox.checked = !!Config.global.cardFormatterShowGoogleSheet;
      const googleSheetIdField = document.createElement("div");
      googleSheetIdField.className = "tk-settings-field";
      const googleSheetIdLabel = document.createElement("label");
      googleSheetIdLabel.textContent = "Google Sheet ID";
      const googleSheetIdInput = document.createElement("input");
      googleSheetIdInput.type = "text";
      googleSheetIdInput.value = Config.global.cardFormatterGoogleSheetId || "";
      googleSheetIdInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      googleSheetIdInput.title = "Google Sheet ID or full spreadsheet URL";
      googleSheetIdInput.addEventListener("change", () => {
        Config.global.cardFormatterGoogleSheetId = googleSheetIdInput.value.trim();
        Log(
          `Config change: global.cardFormatterGoogleSheetId = ${Config.global.cardFormatterGoogleSheetId}`,
          "info"
        );
        SettingsUI._persist();
      });
      const googleSheetIdHint = document.createElement("div");
      googleSheetIdHint.className = "tk-settings-hint";
      googleSheetIdHint.textContent = "Sheet ID or full Google Sheet URL (e.g. /1E-lfRToeTTXyj8ht6gQVN-0DcKQusN_28U-wNaaOwDI)";
      googleSheetIdField.append(
        googleSheetIdLabel,
        googleSheetIdInput,
        googleSheetIdHint
      );
      const googleSheetWorksheetField = document.createElement("div");
      googleSheetWorksheetField.className = "tk-settings-field";
      const googleSheetWorksheetLabel = document.createElement("label");
      googleSheetWorksheetLabel.textContent = "Worksheet Name";
      const googleSheetWorksheetInput = document.createElement("input");
      googleSheetWorksheetInput.type = "text";
      googleSheetWorksheetInput.value = Config.global.cardFormatterGoogleSheetWorksheet || "Singles & Lots";
      googleSheetWorksheetInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      googleSheetWorksheetInput.title = "Target tab/worksheet name inside the spreadsheet";
      googleSheetWorksheetInput.addEventListener("change", () => {
        Config.global.cardFormatterGoogleSheetWorksheet = googleSheetWorksheetInput.value.trim();
        Log(
          `Config change: global.cardFormatterGoogleSheetWorksheet = ${Config.global.cardFormatterGoogleSheetWorksheet}`,
          "info"
        );
        SettingsUI._persist();
      });
      const googleSheetWorksheetHint = document.createElement("div");
      googleSheetWorksheetHint.className = "tk-settings-hint";
      googleSheetWorksheetHint.textContent = "Name of the tab/worksheet to append rows to (e.g. Singles & Lots)";
      googleSheetWorksheetField.append(
        googleSheetWorksheetLabel,
        googleSheetWorksheetInput,
        googleSheetWorksheetHint
      );
      const googleSheetWebAppUrlField = document.createElement("div");
      googleSheetWebAppUrlField.className = "tk-settings-field";
      const googleSheetWebAppUrlLabel = document.createElement("label");
      googleSheetWebAppUrlLabel.textContent = "Google Apps Script Web App URL";
      const googleSheetWebAppUrlInput = document.createElement("input");
      googleSheetWebAppUrlInput.type = "text";
      googleSheetWebAppUrlInput.value = Config.global.cardFormatterGoogleSheetWebAppUrl || "";
      googleSheetWebAppUrlInput.style.cssText = "width:100%; padding:4px 6px; background:var(--tk-bg-base); color:var(--tk-text); border:1px solid var(--tk-border-strong); border-radius:var(--tk-radius-sm); font-family:var(--tk-font-mono); font-size:11px;";
      googleSheetWebAppUrlInput.title = "Deployed Google Apps Script Web App URL (starts with https://script.google.com/macros/s/...)";
      googleSheetWebAppUrlInput.addEventListener("change", () => {
        Config.global.cardFormatterGoogleSheetWebAppUrl = googleSheetWebAppUrlInput.value.trim();
        Log(
          `Config change: global.cardFormatterGoogleSheetWebAppUrl = ${Config.global.cardFormatterGoogleSheetWebAppUrl}`,
          "info"
        );
        SettingsUI._persist();
      });
      const googleSheetWebAppUrlHint = document.createElement("div");
      googleSheetWebAppUrlHint.className = "tk-settings-hint";
      googleSheetWebAppUrlHint.textContent = "Endpoint URL from deployed Apps Script (e.g. https://script.google.com/macros/s/.../exec)";
      googleSheetWebAppUrlField.append(
        googleSheetWebAppUrlLabel,
        googleSheetWebAppUrlInput,
        googleSheetWebAppUrlHint
      );
      const showBRefField = document.createElement("div");
      showBRefField.className = "tk-settings-field";
      const showBRefLabel = document.createElement("label");
      showBRefLabel.style.display = "flex";
      showBRefLabel.style.alignItems = "center";
      showBRefLabel.style.gap = "6px";
      showBRefLabel.style.cursor = "pointer";
      const showBRefCheckbox = document.createElement("input");
      showBRefCheckbox.type = "checkbox";
      showBRefCheckbox.checked = Config.global.cardFormatterShowBRef !== false;
      const showCardLadderField = document.createElement("div");
      showCardLadderField.className = "tk-settings-field";
      const showCardLadderLabel = document.createElement("label");
      showCardLadderLabel.style.display = "flex";
      showCardLadderLabel.style.alignItems = "center";
      showCardLadderLabel.style.gap = "6px";
      showCardLadderLabel.style.cursor = "pointer";
      const showCardLadderCheckbox = document.createElement("input");
      showCardLadderCheckbox.type = "checkbox";
      showCardLadderCheckbox.checked = Config.global.cardFormatterShowCardLadder !== false;
      const showGoogleField = document.createElement("div");
      showGoogleField.className = "tk-settings-field";
      const showGoogleLabel = document.createElement("label");
      showGoogleLabel.style.display = "flex";
      showGoogleLabel.style.alignItems = "center";
      showGoogleLabel.style.gap = "6px";
      showGoogleLabel.style.cursor = "pointer";
      const showGoogleCheckbox = document.createElement("input");
      showGoogleCheckbox.type = "checkbox";
      showGoogleCheckbox.checked = Config.global.cardFormatterShowGoogle !== false;
      const updateOutputModeState = () => {
        const showCopy = showCopyCheckbox.checked;
        const showTSV = showTSVCheckbox.checked;
        const showGoogleSheet = showGoogleSheetCheckbox.checked;
        const showBRef = showBRefCheckbox.checked;
        const showCardLadder = showCardLadderCheckbox.checked;
        const showGoogle = showGoogleCheckbox.checked;
        const hasSearch = showBRef || showCardLadder || showGoogle;
        if (hasSearch || showTSV || showGoogleSheet) {
          outputModeSelect.disabled = false;
          outputModeSelect.title = "Choose Floating Popover or Inline Buttons mode for active actions.";
          if (Config.global.cardFormatterOutputMode === "clipboard") {
            Config.global.cardFormatterOutputMode = "popover";
            outputModeSelect.value = "popover";
            Log(
              "Config change: global.cardFormatterOutputMode = popover (clipboard invalid for active actions)",
              "info"
            );
          }
        } else if (showCopy) {
          outputModeSelect.disabled = false;
          outputModeSelect.title = "popover: show floating copy popover. inline: render inline buttons. clipboard: auto-copy.";
        } else {
          outputModeSelect.value = "clipboard";
          outputModeSelect.disabled = true;
          outputModeSelect.title = "No actions selected.";
          if (Config.global.cardFormatterOutputMode !== "clipboard") {
            Config.global.cardFormatterOutputMode = "clipboard";
          }
        }
      };
      showCopyCheckbox.addEventListener("change", () => {
        Config.global.cardFormatterShowCopy = showCopyCheckbox.checked;
        Log(
          `Config change: global.cardFormatterShowCopy = ${showCopyCheckbox.checked}`,
          "info"
        );
        updateOutputModeState();
        SettingsUI._persist();
      });
      showCopyLabel.append(
        showCopyCheckbox,
        document.createTextNode("Show Friendly Copy Button")
      );
      showCopyField.appendChild(showCopyLabel);
      showTSVCheckbox.addEventListener("change", () => {
        Config.global.cardFormatterShowTSV = showTSVCheckbox.checked;
        Log(
          `Config change: global.cardFormatterShowTSV = ${showTSVCheckbox.checked}`,
          "info"
        );
        updateOutputModeState();
        SettingsUI._persist();
      });
      showTSVLabel.append(
        showTSVCheckbox,
        document.createTextNode("Show TSV Copy Button")
      );
      showTSVField.appendChild(showTSVLabel);
      showGoogleSheetCheckbox.addEventListener("change", () => {
        Config.global.cardFormatterShowGoogleSheet = showGoogleSheetCheckbox.checked;
        Log(
          `Config change: global.cardFormatterShowGoogleSheet = ${showGoogleSheetCheckbox.checked}`,
          "info"
        );
        updateOutputModeState();
        SettingsUI._persist();
      });
      showGoogleSheetLabel.append(
        showGoogleSheetCheckbox,
        document.createTextNode("Show Send to Google Sheet Button")
      );
      showGoogleSheetField.appendChild(showGoogleSheetLabel);
      showBRefCheckbox.addEventListener("change", () => {
        Config.global.cardFormatterShowBRef = showBRefCheckbox.checked;
        Log(
          `Config change: global.cardFormatterShowBRef = ${showBRefCheckbox.checked}`,
          "info"
        );
        updateOutputModeState();
        SettingsUI._persist();
      });
      showBRefLabel.append(
        showBRefCheckbox,
        document.createTextNode("Show Baseball Reference Search")
      );
      showBRefField.appendChild(showBRefLabel);
      showCardLadderCheckbox.addEventListener("change", () => {
        Config.global.cardFormatterShowCardLadder = showCardLadderCheckbox.checked;
        Log(
          `Config change: global.cardFormatterShowCardLadder = ${showCardLadderCheckbox.checked}`,
          "info"
        );
        updateOutputModeState();
        SettingsUI._persist();
      });
      showCardLadderLabel.append(
        showCardLadderCheckbox,
        document.createTextNode("Show Card Ladder Search")
      );
      showCardLadderField.appendChild(showCardLadderLabel);
      showGoogleCheckbox.addEventListener("change", () => {
        Config.global.cardFormatterShowGoogle = showGoogleCheckbox.checked;
        Log(
          `Config change: global.cardFormatterShowGoogle = ${showGoogleCheckbox.checked}`,
          "info"
        );
        updateOutputModeState();
        SettingsUI._persist();
      });
      showGoogleLabel.append(
        showGoogleCheckbox,
        document.createTextNode("Show Google Search")
      );
      showGoogleField.appendChild(showGoogleLabel);
      updateOutputModeState();
      pane.appendChild(
        SettingsUI._buildCollapsibleSection(
          "Player Quick Links Settings",
          [
            templateField,
            tsvTemplateField,
            ignoredTagsField,
            tagSeparatorField,
            tagReplacerField,
            outputModeField,
            linkTargetField,
            popoverDurationField,
            showCopyField,
            showTSVField,
            showGoogleSheetField,
            googleSheetIdField,
            googleSheetWorksheetField,
            googleSheetWebAppUrlField,
            showBRefField,
            showCardLadderField,
            showGoogleField
          ],
          "Configure custom copy templates, output modes (popover, inline buttons, clipboard), Google Sheets target, link opening targets, and search actions.",
          false
        )
      );
      const DISPLAY_MODES = [
        { value: "both", label: "Icon & Text" },
        { value: "icon", label: "Icon Only" },
        { value: "text", label: "Text Only" }
      ];
      const displayFieldsConfig = [
        {
          key: "toolbarButtonDisplay",
          label: "Toolbar Button Display",
          title: "Choose whether toolbar shortcut buttons show icons, text, or both.",
          onUpdate: () => {
            Toolbar.applyDisplayMode();
            Toolbar.renderCenterContext();
            Toolbar.renderPins();
          }
        },
        {
          key: "pinButtonDisplay",
          label: "Pinned Set Button Display",
          title: "Choose whether buttons in pinned set dropdowns show icons, text, or both.",
          onUpdate: () => Toolbar.renderPins()
        },
        {
          key: "setButtonDisplay",
          label: "Injected Set Button Display",
          title: "Choose whether buttons injected beside set links on pages show icons, text, or both.",
          onUpdate: () => reinjectSetActions()
        }
      ];
      const displayNodes = displayFieldsConfig.map(
        ({ key, label: fieldLabelText, title: fieldTitleText, onUpdate }) => {
          const field = document.createElement("div");
          field.className = "tk-settings-field";
          const fieldLabel = document.createElement("label");
          fieldLabel.textContent = fieldLabelText;
          const select = document.createElement("select");
          select.title = fieldTitleText;
          DISPLAY_MODES.forEach(({ value, label: optLabel }) => {
            const opt = document.createElement("option");
            opt.value = value;
            opt.textContent = optLabel;
            if ((Config.global[key] || "both") === value) opt.selected = true;
            select.appendChild(opt);
          });
          select.addEventListener("change", () => {
            Config.global[key] = select.value;
            Log(`Config change: global.${key} = ${select.value}`, "info");
            if (onUpdate) onUpdate();
            SettingsUI._persist();
          });
          field.appendChild(fieldLabel);
          field.appendChild(select);
          return field;
        }
      );
      const posField = document.createElement("div");
      posField.className = "tk-settings-field";
      const posLabel = document.createElement("label");
      posLabel.textContent = "Quantity Counter Position";
      const posSelect = document.createElement("select");
      posSelect.title = "Select position for Collection Quantity Counter widget.";
      [
        { value: "bottom-right", label: "Bottom-Right Corner (Overlay)" },
        { value: "bottom-left", label: "Bottom-Left Corner (Overlay)" },
        { value: "toolbar", label: "SCToolkit Toolbar" }
      ].forEach(({ value, label }) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = label;
        if ((Config.global.quantityCounterPosition || "bottom-right") === value)
          opt.selected = true;
        posSelect.appendChild(opt);
      });
      posSelect.addEventListener("change", () => {
        Config.global.quantityCounterPosition = posSelect.value;
        Log(
          `Config change: global.quantityCounterPosition = ${posSelect.value}`,
          "info"
        );
        SettingsUI._persist();
      });
      posField.append(posLabel, posSelect);
      pane.appendChild(
        SettingsUI._buildCollapsibleSection(
          "Button Display Settings",
          [...displayNodes, posField],
          "Choose whether buttons show icons, text, or both across toolbars and page set links.",
          false
        )
      );
      pane.appendChild(SettingsUI._buildXmlPanel());
      const help = document.createElement("div");
      help.id = "tk-settings-help";
      help.style.marginTop = "16px";
      help.innerHTML = `Module, action, route-pattern, and threshold changes apply on next page load. The log level change above applies immediately to this page’s console output.<br><br>Version: ${SettingsUI._version()}<br>Documentation and issue tracker: <a href="https://github.com/djntechnic/SCToolkit" target="_blank" rel="noopener noreferrer">github.com/djntechnic/SCToolkit</a>`;
      pane.appendChild(help);
      return pane;
    },
    _buildXmlPanel: () => {
      const btnGroup = document.createElement("div");
      btnGroup.style.display = "flex";
      btnGroup.style.gap = "8px";
      btnGroup.style.marginTop = "4px";
      const exportBtn = createBtn("tk-xml-export", "Export XML", () => {
        try {
          const xml = configToXml(Config);
          const blob = new Blob([xml], { type: "application/xml;charset=utf-8" });
          const url = URL.createObjectURL(blob);
          const a = document.createElement("a");
          a.href = url;
          a.download = `sctoolkit-settings-v${Config.schemaVersion || 3}.xml`;
          a.click();
          URL.revokeObjectURL(url);
          showToast({ variant: "success", message: "Settings exported to XML." });
        } catch (err) {
          showToast({
            variant: "error",
            message: `XML export failed: ${err.message}`
          });
        }
      });
      const fileInput = document.createElement("input");
      fileInput.type = "file";
      fileInput.accept = ".xml,text/xml,application/xml";
      fileInput.style.display = "none";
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
          showToast({
            message: "Settings imported from XML! Reloading page...",
            variant: "success"
          });
          setTimeout(() => window.location.reload(), 1e3);
        } catch (err) {
          showToast({
            message: `Import failed: ${err.message}`,
            variant: "error"
          });
        }
        fileInput.value = "";
      });
      const importBtn = createBtn("tk-xml-import", "Import XML", () => {
        fileInput.value = "";
        fileInput.click();
      });
      btnGroup.appendChild(exportBtn);
      btnGroup.appendChild(importBtn);
      btnGroup.appendChild(fileInput);
      return SettingsUI._buildCollapsibleSection(
        "XML Import / Export Settings",
        [btnGroup],
        "Backup all SCToolkit settings (globals, module states, sub-actions, route rules) to XML or restore from file.",
        true
      );
    },
    /**
     * What the script currently thinks about this page.
     *
     * Contract-check results, active-module resolution, and the block timestamp
     * previously only ever reached the console — which meant that when a user
     * reported "the filter didn't appear", nobody could tell whether the module
     * had run at all.
     */
    _buildDiagnosticsPane: () => {
      const pane = document.createElement("div");
      pane.id = "tk-settings-diagnostics";
      const title = document.createElement("div");
      title.className = "tk-settings-section-title";
      title.textContent = "Diagnostics";
      pane.appendChild(title);
      const active = resolveModules().map((m) => m.name);
      const lastBlock = getValue(BLOCK_TS_KEY, 0);
      const routes = Object.keys(Routes).filter((key) => {
        try {
          return Routes[key]();
        } catch {
          return false;
        }
      });
      const themeFormatted = (Config.global.theme || "auto").charAt(0).toUpperCase() + (Config.global.theme || "auto").slice(1);
      const resolvedTheme = document.documentElement.getAttribute("data-sctk-theme") || "";
      const resolvedFormatted = resolvedTheme ? resolvedTheme.charAt(0).toUpperCase() + resolvedTheme.slice(1) : "";
      const rows = [
        ["Version", SettingsUI._version()],
        ["URL", window.location.pathname + window.location.search],
        ["Matched Routes", routes.length ? routes.join(", ") : "none"],
        [
          "Active Modules",
          active.length ? `${active.length}: ${active.join(", ")}` : "none on this page"
        ],
        [
          "Last Block Detected",
          lastBlock ? new Date(lastBlock).toLocaleString() : "never"
        ],
        [
          "Theme",
          `${themeFormatted}${resolvedFormatted ? ` (Resolved: ${resolvedFormatted})` : ""}`
        ]
      ];
      const table = document.createElement("dl");
      table.className = "tk-diag-list";
      rows.forEach(([label, value]) => {
        const dt = document.createElement("dt");
        dt.textContent = label;
        const dd = document.createElement("dd");
        dd.textContent = value;
        table.append(dt, dd);
      });
      pane.appendChild(table);
      pane.appendChild(SettingsUI._buildDiagnosticsTestPanel());
      pane.appendChild(SettingsUI._buildContractPanel());
      pane.appendChild(SettingsUI._buildCachePanel());
      return pane;
    },
    /**
     * Render diagnostic self-test results for CSV escaping, Pacing state, and route matching.
     */
    _buildDiagnosticsTestPanel: () => {
      const field = document.createElement("div");
      field.className = "tk-settings-field";
      const label = document.createElement("label");
      label.textContent = "Diagnostic Self-Tests";
      field.appendChild(label);
      const testResults = DiagnosticTests.run();
      const list = document.createElement("ul");
      list.className = "tk-contract-list";
      testResults.forEach(({ name, pass, detail }) => {
        const item = document.createElement("li");
        item.className = pass ? "ok" : "bad";
        item.textContent = `${pass ? "PASS" : "FAIL"} · ${name} · ${detail}`;
        list.appendChild(item);
      });
      field.appendChild(list);
      return field;
    },
    /**
     * Every DOM assumption checked on this page, and whether it held.
     *
     * This is the answer to "the feature didn't appear". A failing row names the
     * selector that did not match, which turns a vague report into a
     * selector-drift issue someone can act on.
     */
    _buildContractPanel: () => {
      const field = document.createElement("div");
      field.className = "tk-settings-field";
      const label = document.createElement("label");
      label.textContent = "Page Contract Checks";
      field.appendChild(label);
      const checks = getContractResults();
      if (checks.length === 0) {
        const none = document.createElement("div");
        none.className = "tk-settings-hint";
        none.textContent = "No checks ran — no modules are active on this page.";
        field.appendChild(none);
        return field;
      }
      const list = document.createElement("ul");
      list.className = "tk-contract-list";
      checks.forEach(({ moduleId, label: text, ok }) => {
        const item = document.createElement("li");
        item.className = ok ? "ok" : "bad";
        item.textContent = `${ok ? "OK" : "MISSING"} · ${moduleId} · ${text}`;
        list.appendChild(item);
      });
      field.appendChild(list);
      const failed = checks.filter((c) => !c.ok).length;
      if (failed > 0) {
        const hint = document.createElement("div");
        hint.className = "tk-settings-hint";
        hint.textContent = `${failed} check(s) failed. If a feature is missing, this is why — please open a selector-drift issue and paste these lines.`;
        field.appendChild(hint);
      }
      return field;
    },
    /**
     * Cache occupancy plus a purge control.
     *
     * Surfacing the numbers matters: a cache that silently serves a stale export
     * is indistinguishable from a bug unless the user can see it exists and empty
     * it.
     */
    _buildCachePanel: () => {
      const field = document.createElement("div");
      field.className = "tk-settings-field";
      const label = document.createElement("label");
      label.textContent = "Cached Exports";
      const summary = document.createElement("div");
      summary.className = "tk-settings-hint";
      const refresh = () => {
        const { sets, rows } = stats(Config.global.exportCacheTtlHours);
        summary.textContent = sets === 0 ? "Nothing cached. Completed exports are stored here and reused within the lifetime above." : `${sets} set(s), ${rows} row(s) stored. Re-exporting any of them makes no requests.`;
      };
      refresh();
      const purge = createBtn("tk-cache-purge", "Clear Cache", () => {
        clear();
        refresh();
        showToast({ message: "Export cache cleared.", variant: "success" });
      });
      field.appendChild(label);
      field.appendChild(summary);
      field.appendChild(purge);
      return field;
    },
    /**
     * @param {{label: string, key: string, min: number, max: number, step: number,
     *   unit: string, hint: string}} spec
     */
    _buildRangeField: ({ label: labelText, key, min, max, step, unit, hint }) => {
      const field = document.createElement("div");
      field.className = "tk-settings-field";
      const label = document.createElement("label");
      const valueSpan = document.createElement("span");
      valueSpan.className = "tk-field-value";
      valueSpan.textContent = `${Config.global[key]}${unit}`;
      label.append(`${labelText}: `, valueSpan);
      const input = document.createElement("input");
      input.type = "range";
      input.min = String(min);
      input.max = String(max);
      input.step = String(step);
      input.value = String(Config.global[key]);
      if (hint) input.title = hint;
      input.setAttribute("aria-label", labelText);
      input.addEventListener("input", () => {
        valueSpan.textContent = `${input.value}${unit}`;
      });
      input.addEventListener("change", () => {
        Config.global[key] = Number(input.value);
        syncExportConfig();
        if (key === "settingsSaveDebounceMs") SettingsUI._rebuildPersist();
        Log(`Config change: global.${key} = ${Config.global[key]}`, "info");
        SettingsUI._persist();
      });
      field.appendChild(label);
      field.appendChild(input);
      if (hint) {
        const hintEl = document.createElement("div");
        hintEl.className = "tk-settings-hint";
        hintEl.textContent = hint;
        field.appendChild(hintEl);
      }
      return field;
    },
    _buildRegexPane: () => {
      const pane = document.createElement("div");
      pane.id = "tk-settings-regex-tester";
      pane.className = "tk-tester-pane";
      const title = document.createElement("div");
      title.className = "tk-settings-section-title";
      title.textContent = "RegEx Expression Builder & Tester";
      pane.appendChild(title);
      const desc = document.createElement("div");
      desc.className = "tk-settings-hint";
      desc.textContent = "Build, test, and evaluate regular expressions in real-time with pattern presets, flag toggles, visual match highlighting, and capture group details.";
      pane.appendChild(desc);
      const patternRow = document.createElement("div");
      patternRow.className = "tk-tester-row";
      const patternInputWrap = document.createElement("div");
      patternInputWrap.className = "tk-tester-row-input";
      const patternLabel = document.createElement("label");
      patternLabel.style.display = "block";
      patternLabel.style.fontSize = "10.5px";
      patternLabel.style.fontWeight = "700";
      patternLabel.style.marginBottom = "3px";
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
      subjectWrap.style.marginBottom = "6px";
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
      groupsTitle.style.marginTop = "6px";
      groupsTitle.textContent = "Capture Groups Breakdown";
      pane.appendChild(groupsTitle);
      const groupsContainer = document.createElement("div");
      groupsContainer.style.overflowX = "auto";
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
      const title = document.createElement("div");
      title.className = "tk-settings-section-title";
      title.textContent = "URL Route Match Tester";
      pane.appendChild(title);
      const desc = document.createElement("div");
      desc.className = "tk-settings-hint";
      desc.textContent = "Test any page URL against all module route matching rules to evaluate which modules will run on that page.";
      pane.appendChild(desc);
      const urlWrap = document.createElement("div");
      urlWrap.className = "tk-settings-field";
      urlWrap.style.marginBottom = "6px";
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
      useCurrentBtn.style.marginTop = "0";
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
      cardsContainer.style.display = "flex";
      cardsContainer.style.flexDirection = "column";
      cardsContainer.style.gap = "8px";
      cardsContainer.style.marginTop = "8px";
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
                rItem.textContent = ruleMatches ? `✓ Include match: "${rule.pattern}" (MATCHED)` : `— Include rule: "${rule.pattern}" (Not matched)`;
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
      title: "Network Pacing & Rate Limits",
      description: "Configure request spacing, random jitter, cross-tab serialization, and adaptive server strain thresholds.",
      fields: [
        {
          label: "Export Base Delay",
          key: "exportBaseDelayMs",
          min: 500,
          max: 5e3,
          step: 50,
          unit: "ms",
          hint: "Minimum wait between paginated fetch requests. Configures fundamental request pacing."
        },
        {
          label: "Export Jitter",
          key: "exportJitterMaxMs",
          min: 0,
          max: 2e3,
          step: 50,
          unit: "ms",
          hint: "Random amount added on top of base delay to randomize request cadence and avoid WAF fingerprinting."
        },
        {
          label: "Pagination Throttle Start Page",
          key: "paginationThrottleStartPage",
          min: 1,
          max: 50,
          step: 1,
          unit: " pages",
          hint: "Page threshold at which request pacing and throttling delays activate during auto-pagination."
        },
        {
          label: "Pacing Strain Penalty Step",
          key: "pacingPenaltyStepMs",
          min: 100,
          max: 2e3,
          step: 50,
          unit: "ms",
          hint: "Adaptive penalty step added to pacing delay whenever server strain (slow response or throttle) is detected."
        },
        {
          label: "Pacing Strain Penalty Ceiling",
          key: "pacingPenaltyCapMs",
          min: 1e3,
          max: 3e4,
          step: 500,
          unit: "ms",
          hint: "Upper ceiling on accumulated server strain penalty."
        },
        {
          label: "Pacing Slow Response Latency",
          key: "pacingSlowResponseMs",
          min: 1e3,
          max: 1e4,
          step: 250,
          unit: "ms",
          hint: "Response latency threshold above which a fetch is flagged as server strain."
        },
        {
          label: "Pacing Latency Sample Window",
          key: "pacingSampleWindow",
          min: 3,
          max: 50,
          step: 1,
          unit: " samples",
          hint: "Number of recent response latency samples used to compute rolling median latency."
        },
        {
          label: "Pacing Strain Relief Step",
          key: "pacingReliefStepMs",
          min: 10,
          max: 500,
          step: 10,
          unit: "ms",
          hint: "Amount subtracted from strain penalty per successful, unremarkable response."
        },
        {
          label: "Cross-Tab Throttle Wait Slice",
          key: "throttleMaxSliceMs",
          min: 50,
          max: 1e3,
          step: 25,
          unit: "ms",
          hint: "Slice interval before re-evaluating cross-tab request slot locks."
        },
        {
          label: "Hierarchy Export Min Delay",
          key: "exportHierarchyMinDelayMs",
          min: 1e3,
          max: 3e4,
          step: 500,
          unit: "ms",
          hint: "Minimum delay before fetching each parent set in hierarchy export."
        },
        {
          label: "Hierarchy Export Max Delay",
          key: "exportHierarchyMaxDelayMs",
          min: 1e3,
          max: 6e4,
          step: 500,
          unit: "ms",
          hint: "Maximum delay before fetching each parent set in hierarchy export."
        }
      ]
    },
    {
      title: "Retry & Safety Safeguards",
      description: "Manage retry backoffs, request timeouts, pagination limits, and anti-scraping cooldown protection.",
      fields: [
        {
          label: "Max Retries Per Page",
          key: "exportMaxRetries",
          min: 0,
          max: 8,
          step: 1,
          unit: "",
          hint: "Retry attempts for a single page on HTTP 429/503 before the export fails."
        },
        {
          label: "Retry Backoff — Base",
          key: "exportBackoffBaseMs",
          min: 250,
          max: 5e3,
          step: 250,
          unit: "ms",
          hint: "Starting wait before the first retry; doubles on each subsequent attempt up to the cap below."
        },
        {
          label: "Retry Backoff — Cap",
          key: "exportBackoffCapMs",
          min: 2e3,
          max: 6e4,
          step: 1e3,
          unit: "ms",
          hint: "Upper limit on the doubling backoff delay, regardless of retry count."
        },
        {
          label: "Pagination Safety Ceiling",
          key: "exportMaxPages",
          min: 20,
          max: 500,
          step: 10,
          unit: " pages",
          hint: "Hard stop on discovered page count — protects against runaway fetch loops on massive sets."
        },
        {
          label: "Request Timeout",
          key: "exportRequestTimeoutMs",
          min: 5e3,
          max: 12e4,
          step: 5e3,
          unit: "ms",
          hint: "Abandon a single request that never answers. Without this a hung request stalls the whole queue indefinitely."
        },
        {
          label: "Anti-Scraping Cooldown",
          key: "exportBlockCooldownMinutes",
          min: 0,
          max: 30,
          step: 1,
          unit: " min",
          hint: "After a detected block (captcha/verification page), refuse new exports for this long. 0 disables the cooldown."
        }
      ]
    },
    {
      title: "Local Storage & Caching",
      description: "Configure local browser cache retention, TTL, and storage limits for exported sets.",
      fields: [
        {
          label: "Export Cache Lifetime",
          key: "exportCacheTtlHours",
          min: 0,
          max: 168,
          step: 1,
          unit: " h",
          hint: "Re-exporting a set within this window reuses the stored result and makes no requests at all. 0 disables caching."
        },
        {
          label: "Export Cache Max Entries",
          key: "exportCacheMaxEntries",
          min: 5,
          max: 100,
          step: 5,
          unit: " sets",
          hint: "Maximum number of exported set results retained in local storage cache."
        },
        {
          label: "Export Cache Max Rows",
          key: "exportCacheMaxRows",
          min: 1e3,
          max: 1e5,
          step: 1e3,
          unit: " rows",
          hint: "Maximum rows allowed for a single set before cache storage skips saving it."
        }
      ]
    },
    {
      title: "UI & Performance Settings",
      description: "Customize UI toast notifications, page component delays, debounces, and batch rendering chunk sizes.",
      fields: [
        {
          label: "Toast Display Duration",
          key: "toastDurationMs",
          min: 1500,
          max: 1e4,
          step: 250,
          unit: "ms",
          hint: "How long status/confirmation toasts stay visible before fading out."
        },
        {
          label: "Toast Stack Limit",
          key: "toastStackLimit",
          min: 1,
          max: 10,
          step: 1,
          unit: " toasts",
          hint: "Maximum number of toast notifications allowed to stack on screen simultaneously."
        },
        {
          label: "Checklist Filter Debounce",
          key: "checklistFilterDebounceMs",
          min: 0,
          max: 500,
          step: 25,
          unit: "ms",
          hint: "Delay after typing stops before the real-time table filter re-scans rows."
        },
        {
          label: "Pagination Loader Delay",
          key: "paginationLoaderDelayMs",
          min: 300,
          max: 3e3,
          step: 100,
          unit: "ms",
          hint: "Fixed wait before the CSV export button is enabled on paginated pages."
        },
        {
          label: "Add Multiples Focus Deadline",
          key: "addMultiplesFocusDeadlineMs",
          min: 300,
          max: 5e3,
          step: 100,
          unit: "ms",
          hint: "Timeout deadline for auto-focusing quantity input fields on Add Multiples forms."
        },
        {
          label: "Set List Enhancer Chunk Size",
          key: "setListEnhancerChunkSize",
          min: 5,
          max: 100,
          step: 5,
          unit: " links",
          hint: "Batch rendering chunk size for injecting set list link badges."
        },
        {
          label: "Settings Save Debounce",
          key: "settingsSaveDebounceMs",
          min: 100,
          max: 2e3,
          step: 100,
          unit: "ms",
          hint: "How long to wait after the last settings change before writing to storage."
        },
        {
          label: "Card Formatter Popover Duration",
          key: "cardFormatterPopoverDurationMs",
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
          label: `This set: ${badge.title}`,
          hint: "current set",
          run: () => {
            window.location.href = badge.getUrl(currentSid);
          }
        });
      });
      commands.push({
        label: "This set: Export checklist to CSV",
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
    panel2.setAttribute("aria-label", "SCToolkit command palette");
    const input = document.createElement("input");
    input.type = "text";
    input.id = "tk-palette-input";
    input.placeholder = "Search sets and actions...";
    input.setAttribute("aria-label", "Search sets and actions");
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
      const el2 = document.activeElement;
      const typing = el2 && (el2.tagName === "INPUT" || el2.tagName === "TEXTAREA" || el2.isContentEditable);
      if (typing && el2.id !== "tk-palette-input") return;
      e.preventDefault();
      if (isOpen()) closePalette();
      else openPalette(deps);
    });
  }

  // src/main.js
  async function boot() {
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
