/**
 * Settings dialog: a sidebar of sections (Toolkit, plus a collapsed Developer
 * group), search across every section, and a footer that says whether the last
 * change needs a reload.
 *
 * Which sections exist, in what order, lives in settingsSections.js. This file
 * resolves each entry's `builder` on SettingsUI. The 28 numeric settings are
 * still declared once, in GLOBAL_SECTIONS at the end of this file; each field
 * names the section that shows it and whether it applies live.
 */

import {
  Config,
  DEFAULT_CONFIG,
  SettingsStore,
  configToXml,
  syncExportConfig,
  testUrlMatch,
  xmlToConfig,
} from "../core/config.js";
import { getContractResults } from "../core/contracts.js";
import { DiagnosticTests } from "../core/diagnostics.js";
import { Log, RuntimeSettings } from "../core/log.js";
import { ModuleRegistry, resolveModules } from "../core/registry.js";
import { Routes } from "../core/routes.js";
import { BLOCK_TS_KEY, getValue } from "../core/storage.js";
import { getAppVersion } from "../core/version.js";
import { buildSettingsExportFilename } from "../data/filename.js";
import { reinjectSetActions } from "../modules/setListEnhancer.js";
import * as cache from "../net/cache.js";
import { BADGES } from "./badges.js";
import { createBtn, debounce, injectStyle } from "./dom.js";
import { HOTLINK_ICON_LIBRARY, icon, resolveHotlinkIcon } from "./icons.js";
import {
  PACING_KEYS,
  PACING_PRESETS,
  PACING_PRESET_LABELS,
  SESSION_KEYS,
  SETTINGS_GROUPS,
  SETTINGS_SECTIONS,
  TOAST_DURATION_STEPS_MS,
  detectPacingPreset,
  firstCustomPacingKey,
} from "./settingsSections.js";
import { SETTINGS_CSS } from "./styles.js";
import { THEMES, applyTheme } from "./theme.js";
import { showToast } from "./toast.js";
import { HOTLINK_ICON_DEFAULTS, Toolbar } from "./toolbar.js";

/** Wait after the last keystroke in the search field before filtering. */
const SEARCH_DEBOUNCE_MS = 120;

/** How long Copy Report reads "Copied" before reverting. */
const COPIED_LABEL_MS = 2000;

/** Order of save states; the footer never moves down this list in a session. */
const SAVE_STATE_RANK = { idle: 0, live: 1, reload: 2 };

/**
 * Keys outside GLOBAL_SECTIONS whose change takes effect without a reload.
 * GLOBAL_SECTIONS fields carry their own `applies`; any other key defaults to
 * reload, so a missing entry can only over-warn, never under-warn.
 */
const LIVE_KEYS = new Set([
  "theme",
  "toolbarButtonDisplay",
  "pinButtonDisplay",
  "setButtonDisplay",
  "toolbarBadges",
  "setLinkBadges",
  "hotlinks",
  "logLevel",
  "timezone",
  "timestampFormat",
]);

const DISPLAY_MODES = [
  { value: "icon", label: "Icon" },
  { value: "text", label: "Text" },
  { value: "both", label: "Both" },
];

const CLUSTER_LABELS = { nav: "Navigate", collect: "Collection", action: "Actions" };

const BUILTIN_HOTLINKS = new Set(["top", "bottom", "search"]);

/**
 * Pressing on these inside a badge or hotlink row never starts a row drag, so
 * text in a field can be selected and the expanded editor used normally.
 */
const NO_DRAG_SELECTOR = "input, select, textarea, [contenteditable], .tk-badge-details";

const TOKEN_HINT =
  "Tokens: {Year}, {SetName}, {InsertSetName}, {PlayerName}, {PlayerTeam}, {Tags}, {PR}, {CardNo}";

/** @param {string} key */
function sessionGet(key) {
  try {
    return window.sessionStorage.getItem(key);
  } catch {
    return null;
  }
}

/** @param {string} key @param {string} value */
function sessionSet(key, value) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Blocked storage only costs the remembered section; defaults are used.
  }
}

/**
 * @param {string} tag
 * @param {string} [className]
 * @param {string} [text]
 * @returns {HTMLElement}
 */
function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined) node.textContent = text;
  return node;
}

/** @param {number} ms @returns {string} e.g. "1.5 s" */
function formatSeconds(ms) {
  return `${Number((ms / 1000).toFixed(2))} s`;
}

/** @param {unknown} value */
function clone(value) {
  return value === undefined ? undefined : JSON.parse(JSON.stringify(value));
}

/** Run a side effect without letting a missing page element break the dialog. */
function safely(label, fn) {
  try {
    fn();
  } catch (error) {
    Log(`Settings: ${label} failed: ${error.message}`, "warn");
  }
}

let uidCounter = 0;
/** @param {string} prefix */
function uid(prefix) {
  uidCounter += 1;
  return `${prefix}-${uidCounter}`;
}

export const SettingsUI = {
  overlayId: "tk-settings-overlay",

  /** Debounced writer, rebuilt whenever the debounce interval itself changes. */
  _persist: () => {},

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
    // A change made just before the page goes away would otherwise wait out
    // the debounce and never be written.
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
    const current = SettingsUI._pendingApplies;
    if (!current || SAVE_STATE_RANK[next] > SAVE_STATE_RANK[current]) {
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
  _rangeSpecsFor: (sectionId, groupId) =>
    GLOBAL_SECTIONS.filter((g) => !groupId || g.id === groupId).flatMap((g) =>
      g.fields.filter((f) => f.section === sectionId),
    ),

  open: () => {
    if (document.getElementById(SettingsUI.overlayId)) return;

    // Rules that only matter once this modal exists. Injecting them at page
    // load made every page parse a stylesheet for a panel most sessions never
    // open.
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

    const panel = document.createElement("div");
    panel.id = "tk-settings-panel";
    panel.setAttribute("role", "dialog");
    panel.setAttribute("aria-modal", "true");
    panel.setAttribute("aria-labelledby", "tk-settings-title");
    panel.appendChild(SettingsUI._buildHeader());
    panel.appendChild(SettingsUI._buildShell());
    panel.appendChild(SettingsUI._buildFooter());

    overlay.appendChild(panel);
    document.body.appendChild(overlay);

    const remembered = sessionGet(SESSION_KEYS.section);
    const start = SETTINGS_SECTIONS.some((s) => s.id === remembered) ? remembered : "general";
    SettingsUI._setDeveloperOpen(sessionGet(SESSION_KEYS.devOpen) === "1", false);
    SettingsUI._showSection(start, { focus: false });
    SettingsUI._renderSaveState();
    SettingsUI._updateModulesBadge();

    // Remember where focus came from, so closing returns it rather than
    // dropping the user at the top of the page.
    SettingsUI._returnFocusTo = document.activeElement;
    SettingsUI._trapFocus(panel);
    (document.getElementById("tk-settings-search") || panel.querySelector("button, input, select"))?.focus();
  },

  /**
   * Keep Tab inside the dialog, close on Escape, and handle the "/" shortcut.
   *
   * Without the trap the keyboard walks straight out of a modal that is still
   * covering the page.
   *
   * @param {HTMLElement} panel
   */
  _trapFocus: (panel) => {
    panel.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        SettingsUI.close();
        return;
      }
      if (e.key === "/" && !e.ctrlKey && !e.metaKey && !e.altKey) {
        const target = /** @type {HTMLElement} */ (e.target);
        const typing =
          target?.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT"].includes(target?.tagName);
        if (!typing) {
          e.preventDefault();
          document.getElementById("tk-settings-search")?.focus();
        }
        return;
      }
      if (e.key !== "Tab") return;

      const isVisible = (node) =>
        typeof node.checkVisibility === "function"
          ? node.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })
          : node.offsetWidth > 0 ||
            node.offsetHeight > 0 ||
            node.style.display !== "none";

      const focusable = Array.from(
        panel.querySelectorAll(
          'button, input, select, textarea, a[href], [tabindex]:not([tabindex="-1"])',
        ),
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
    const header = el("div");
    header.id = "tk-settings-header";

    const mark = el("span", "tk-settings-mark", "SC");
    mark.setAttribute("aria-hidden", "true");

    const title = el("h2", "", "Settings");
    title.id = "tk-settings-title";

    const version = el("span", "tk-settings-version", `v${SettingsUI._version()}`);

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
    const body = el("div");
    body.id = "tk-settings-body";

    const content = el("div");
    content.id = "tk-settings-content";

    const empty = el("div", "tk-settings-empty");
    empty.id = "tk-settings-empty";
    empty.hidden = true;
    const emptyText = el("p");
    const clearBtn = el("button", "tk-btn", "Clear Search");
    clearBtn.type = "button";
    clearBtn.addEventListener("click", () => {
      SettingsUI._setSearch("");
      document.getElementById("tk-settings-search")?.focus();
    });
    empty.append(emptyText, clearBtn);
    content.appendChild(empty);

    SETTINGS_SECTIONS.forEach((entry) => {
      const section = el("section", "tk-settings-section");
      section.id = `tk-settings-section-${entry.id}`;
      section.hidden = true;
      section.setAttribute("aria-labelledby", `tk-settings-heading-${entry.id}`);

      const head = el("div", "tk-section-head");
      const heading = el("h3", "", entry.label);
      heading.id = `tk-settings-heading-${entry.id}`;
      heading.tabIndex = -1;
      head.append(heading, el("p", "tk-section-summary", entry.summary));

      const sectionBody = el("div", "tk-settings-section-body");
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
      record.body.appendChild(el("p", "tk-settings-hint", "This section could not be shown. See the console for details."));
    }
  },

  _buildNav: () => {
    const nav = el("nav");
    nav.id = "tk-settings-nav";
    nav.setAttribute("aria-label", "Settings Sections");

    const searchWrap = el("div", "tk-nav-search");
    const search = document.createElement("input");
    search.type = "search";
    search.id = "tk-settings-search";
    search.className = "tk-input";
    search.placeholder = "Search settings";
    search.setAttribute("aria-label", "Search Settings");
    search.setAttribute("aria-controls", "tk-settings-content");
    search.autocomplete = "off";
    const kbd = el("kbd", "tk-kbd", "/");
    kbd.setAttribute("aria-hidden", "true");
    searchWrap.append(search, kbd);

    const runSearch = debounce(() => SettingsUI._applySearch(search.value), SEARCH_DEBOUNCE_MS);
    search.addEventListener("input", runSearch);
    search.addEventListener("keydown", (e) => {
      if (e.key === "Escape" && search.value) {
        // First Escape clears; the next one reaches the dialog and closes it.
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
      const list = el("ul", "tk-nav-list");
      list.id = `tk-nav-group-${group.id}`;

      if (group.id === "developer") {
        const toggle = el("button", "tk-nav-group-toggle");
        toggle.type = "button";
        toggle.id = "tk-nav-developer-toggle";
        toggle.setAttribute("aria-controls", list.id);
        toggle.setAttribute("aria-expanded", "false");
        toggle.innerHTML = `<span>${group.label}</span>${icon("chevronDown")}`;
        toggle.addEventListener("click", () =>
          SettingsUI._setDeveloperOpen(toggle.getAttribute("aria-expanded") !== "true", true),
        );
        nav.appendChild(toggle);
      } else {
        nav.appendChild(el("div", "tk-nav-group-label", group.label));
      }

      SETTINGS_SECTIONS.filter((s) => s.group === group.id).forEach((entry) => {
        const item = el("li");
        const link = el("a", "tk-nav-link");
        link.href = "#";
        link.dataset.section = entry.id;
        const count = el("span", "tk-nav-count");
        count.hidden = true;
        link.append(el("span", "tk-nav-label", entry.label), count);
        if (entry.id === "modules") {
          const badge = el("span", "tk-nav-badge");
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
      const link = /** @type {HTMLElement} */ (e.target).closest?.(".tk-nav-link");
      if (!link) return;
      const links = Array.from(nav.querySelectorAll(".tk-nav-link")).filter(
        (a) => !a.closest("ul").hidden,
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
      const sectionHit = [entry.label, entry.summary, ...entry.keywords]
        .join(" ")
        .toLowerCase()
        .includes(q);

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
          !sectionHit && !titleHit && (hasUnits ? !visibleUnit : true),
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
    const footer = el("div");
    footer.id = "tk-settings-footer";

    const state = el("div", "tk-save-state");
    state.id = "tk-settings-save-state";
    state.setAttribute("role", "status");
    state.setAttribute("aria-live", "polite");
    const dot = el("span", "tk-save-dot");
    dot.setAttribute("aria-hidden", "true");
    state.append(dot, el("span", "tk-save-text"));

    const actions = el("div", "tk-footer-actions");

    const confirm = el("span", "tk-reset-confirm");
    confirm.id = "tk-settings-reset-confirm";
    confirm.hidden = true;
    const confirmText = el("span", "tk-reset-confirm-text");
    const confirmBtn = el("button", "tk-btn tk-btn-danger", "Confirm");
    confirmBtn.type = "button";
    confirmBtn.id = "tk-settings-reset-yes";
    const cancelBtn = el("button", "tk-btn", "Cancel");
    cancelBtn.type = "button";
    cancelBtn.id = "tk-settings-reset-no";
    confirm.append(confirmText, confirmBtn, cancelBtn);

    const resetBtn = el("button", "tk-btn", "Reset Section");
    resetBtn.type = "button";
    resetBtn.id = "tk-settings-reset";

    const reloadBtn = el("button", "tk-btn tk-btn-primary", "Reload Page");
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
      reload: "Saved · reload the page to apply",
    };
    state.dataset.state = SettingsUI._saveState;
    state.querySelector(".tk-save-text").textContent = texts[SettingsUI._saveState];
    if (reloadBtn) reloadBtn.hidden = SettingsUI._saveState !== "reload";
  },

  /** @param {string} id @returns {string[]} Config.global keys a global reset restores */
  _resetKeys: (id) => {
    const entry = SettingsUI._sections[id]?.entry || SETTINGS_SECTIONS.find((s) => s.id === id);
    if (!entry || entry.reset !== "global") return [];
    return [...(entry.keys || []), ...SettingsUI._rangeSpecsFor(id).map((f) => f.key)];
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
    const row = el("div", "tk-field-row");
    if (key) row.dataset.key = key;
    if (applies) row.dataset.applies = applies;
    row.dataset.search = [label, hint, search].filter(Boolean).join(" ").toLowerCase();

    const labelCol = el("div", "tk-field-label-col");
    const target = labelFor || control;
    const native = ["INPUT", "SELECT", "TEXTAREA"].includes(target.tagName);
    const labelEl = el(native ? "label" : "span", "tk-field-label", label);
    labelEl.id = uid("tk-field-label");
    if (native) {
      if (!target.id) target.id = uid("tk-field");
      labelEl.htmlFor = target.id;
    } else if (!target.hasAttribute("aria-label")) {
      target.setAttribute("aria-labelledby", labelEl.id);
    }
    labelCol.appendChild(labelEl);
    if (hint) {
      const hintEl = el("div", "tk-field-hint", hint);
      hintEl.id = uid("tk-field-hint");
      target.setAttribute("aria-describedby", hintEl.id);
      labelCol.appendChild(hintEl);
    }

    const controlCol = el("div", "tk-field-control");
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
    const group = el("section", "tk-settings-group");
    if (id) group.id = id;
    group.dataset.searchTitle = title.toLowerCase();
    const head = el("div", "tk-group-head");
    head.appendChild(el("h4", "", title));
    if (aside) head.appendChild(aside);
    group.appendChild(head);
    if (description) group.appendChild(el("p", "tk-group-desc", description));
    const card = el("div", "tk-group-card");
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
    const btn = el("button", "tk-switch");
    btn.type = "button";
    btn.setAttribute("role", "switch");
    btn.setAttribute("aria-checked", String(Boolean(checked)));
    if (label) btn.setAttribute("aria-label", label);
    const thumb = el("span", "tk-switch-thumb");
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
        // Handled here so the native click does not toggle a second time.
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
    const group = el("div", "tk-segmented");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-label", label);
    group.dataset.value = value;

    const buttons = options.map((opt) => {
      const btn = el("button", "tk-segment");
      btn.type = "button";
      btn.setAttribute("role", "radio");
      btn.dataset.value = opt.value;
      btn.innerHTML = opt.icon ? icon(opt.icon) : "";
      btn.appendChild(el("span", "", opt.label));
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
    const wrap = el("div", "tk-range");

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

    const unitEl = el("span", "tk-range-unit", unit.trim());
    const dot = el("span", "tk-modified-dot");
    dot.title = "Changed From Default";
    dot.setAttribute("aria-label", "Changed From Default");

    const show = (value) => {
      slider.value = String(value);
      number.value = String(value);
      dot.hidden = Number(value) === DEFAULT_CONFIG.global[key];
    };
    show(Config.global[key]);

    const commitValue = (raw) => {
      const parsed = Number(raw);
      if (raw === "" || !Number.isFinite(parsed)) {
        show(Config.global[key]);
        return;
      }
      const snapped = Math.round((parsed - min) / step) * step + min;
      const value = Number(Math.min(max, Math.max(min, snapped)).toFixed(6));
      show(value);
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

    SettingsUI._rangeRefs[key] = { show };
    wrap.append(slider, number, unitEl, dot);
    return SettingsUI._fieldRow({ label, hint, control: wrap, labelFor: slider, applies, key });
  },

  /**
   * @param {{text: string, tone?: "green"|"amber"|"red"|"blue"|"muted"}} spec
   */
  _pill: ({ text, tone = "muted" }) => el("span", `tk-pill tk-pill-${tone}`, text),

  /**
   * A native select with the shared styling.
   *
   * @param {{value: string, options: {value: string, label: string}[],
   *   onChange: (value: string) => void}} spec
   */
  _select: ({ value, options, onChange }) => {
    const select = el("select", "tk-select");
    options.forEach((opt) => {
      const option = el("option", "", opt.label);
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
  _iconPicker: ({ getValue, onChange }) => {
    const field = el("div", "tk-mini-field tk-icon-field");
    const label = el("span", "tk-mini-label", "Icon");
    label.id = uid("tk-icon-label");
    const group = el("div", "tk-icon-picker");
    group.setAttribute("role", "radiogroup");
    group.setAttribute("aria-labelledby", label.id);

    const buttons = HOTLINK_ICON_LIBRARY.map(({ name, label: iconLabel }) => {
      const btn = el("button", "tk-icon-choice");
      btn.type = "button";
      btn.dataset.icon = name;
      btn.setAttribute("role", "radio");
      btn.setAttribute("aria-label", iconLabel);
      btn.title = iconLabel;
      btn.innerHTML = icon(name);
      return btn;
    });

    const sync = () => {
      const current = getValue();
      const known = buttons.some((b) => b.dataset.icon === current);
      buttons.forEach((b, i) => {
        const on = b.dataset.icon === current;
        b.setAttribute("aria-checked", String(on));
        b.classList.toggle("tk-icon-choice-on", on);
        b.tabIndex = on || (!known && i === 0) ? 0 : -1;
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
          End: last,
        }[e.key];
        if (next === undefined) return;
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
    const input = el("input", mono ? "tk-input tk-input-mono" : "tk-input");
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
    const pane = el("div", "tk-section-pane");

    const resolvedText = () => {
      const resolved = document.documentElement.getAttribute("data-sctk-theme");
      return resolved ? `Showing ${resolved}. Auto follows your operating system.` : "Auto follows your operating system.";
    };
    const theme = SettingsUI._segmented({
      label: "Theme",
      options: THEMES.map((value) => ({
        value,
        label: value.charAt(0).toUpperCase() + value.slice(1),
      })),
      value: Config.global.theme || "auto",
      onChange: (value) => {
        Config.global.theme = value;
        safely("applyTheme", applyTheme);
        themeRow.querySelector(".tk-field-hint").textContent = resolvedText();
        Log(`Config change: global.theme = ${value}`, "info");
        SettingsUI._commit("live");
      },
    });
    const themeRow = SettingsUI._fieldRow({
      label: "Theme",
      hint: resolvedText(),
      control: theme,
      applies: "live",
      key: "theme",
      search: "dark light auto",
    });

    const counter = SettingsUI._select({
      value: Config.global.quantityCounterPosition || "bottom-right",
      options: [
        { value: "bottom-right", label: "Bottom-Right Corner" },
        { value: "bottom-left", label: "Bottom-Left Corner" },
        { value: "toolbar", label: "In the Toolbar" },
      ],
      onChange: (value) => SettingsUI._setGlobal("quantityCounterPosition", value, "reload"),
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
            key: "quantityCounterPosition",
          }),
        ],
      }),
    );

    const durationSpec = SettingsUI._fieldSpec("toastDurationMs");
    const current = Number(Config.global.toastDurationMs);
    const steps = [...TOAST_DURATION_STEPS_MS];
    if (Number.isFinite(current) && !steps.includes(current)) steps.push(current);
    steps.sort((a, b) => a - b);
    const duration = SettingsUI._select({
      value: String(current),
      options: steps.map((ms) => ({
        value: String(ms),
        label: TOAST_DURATION_STEPS_MS.includes(ms) ? formatSeconds(ms) : `${formatSeconds(ms)} (Your Value)`,
      })),
      onChange: (value) => SettingsUI._setGlobal("toastDurationMs", Number(value), "live"),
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
      onChange: (value) => SettingsUI._setGlobal("toastStackLimit", Number(value), "live"),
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
            key: "toastDurationMs",
          }),
          SettingsUI._fieldRow({
            label: "Maximum Toasts on Screen",
            hint: limitSpec.hint,
            control: limit,
            applies: "live",
            key: "toastStackLimit",
          }),
        ],
      }),
    );

    const keycap = el("span", "tk-keycap");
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
            search: "shortcut ctrl k",
          }),
        ],
      }),
    );
    return pane;
  },

  _buildToolbarSection: () => {
    const pane = el("div", "tk-section-pane");

    const displayFields = [
      {
        key: "toolbarButtonDisplay",
        label: "Toolbar Buttons",
        hint: "Shortcut buttons in the toolbar.",
        onUpdate: () => {
          Toolbar.applyDisplayMode();
          Toolbar.renderCenterContext();
          Toolbar.renderPins();
        },
      },
      {
        key: "pinButtonDisplay",
        label: "Pinned Set Buttons",
        hint: "Buttons in pinned set dropdowns.",
        onUpdate: () => Toolbar.renderPins(),
      },
      {
        key: "setButtonDisplay",
        label: "Buttons Beside Set Links",
        hint: "Buttons injected next to set links on pages.",
        onUpdate: () => reinjectSetActions(),
      },
    ];

    pane.appendChild(
      SettingsUI._group({
        title: "Button Display",
        rows: displayFields.map(({ key, label, hint, onUpdate }) =>
          SettingsUI._fieldRow({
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
              },
            }),
          }),
        ),
      }),
    );

    const lists = [
      {
        title: "Toolbar Badges",
        key: "toolbarBadges",
        description: "Shortcuts shown in the toolbar for the current set. Drag a row, or focus its grip and press Alt+Up or Alt+Down.",
        onApply: () => Toolbar.renderCenterContext(),
      },
      {
        title: "Set-Link Badges",
        key: "setLinkBadges",
        description: "Badges injected beside set links on pages.",
        onApply: () => reinjectSetActions(),
      },
      {
        title: "Hotlinks",
        key: "hotlinks",
        description: "Links in the middle of the toolbar: Top, Bottom, Search and your own.",
        onApply: () => Toolbar.renderCenterContext(),
        hotlinks: true,
      },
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
    const wrap = el("div", "tk-badge-list");
    const live = el("div", "tk-sr-only");
    live.setAttribute("aria-live", "polite");
    const listEl = el("div", "tk-badge-rows");
    listEl.setAttribute("role", "list");
    wrap.append(listEl, live);

    const getEntries = () => {
      if (!Array.isArray(Config.global[configKey])) {
        Config.global[configKey] = clone(DEFAULT_CONFIG.global[configKey]) || [];
      }
      return Config.global[configKey];
    };
    const renumber = (arr) => {
      if (isHotlink) arr.forEach((item, i) => { item.placement = i + 1; });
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
    const nameOf = (entry, idx) =>
      isHotlink ? entry.text || entry.id || `Hotlink ${idx + 1}` : BADGES[entry.key]?.title || entry.key;
    const hotlinkIcon = (entry) => resolveHotlinkIcon(entry, HOTLINK_ICON_DEFAULTS[entry.id]);

    // Index of the row being dragged in this list, or null. Drops are only
    // accepted while it is set, so text dragged out of an input (or a row
    // from another list) never reorders anything.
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
      const field = el("label", "tk-mini-field");
      field.append(el("span", "tk-mini-label", labelText), control);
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
          const divider = el("div", "tk-badge-cluster", CLUSTER_LABELS[def.cluster] || def.cluster);
          divider.setAttribute("role", "presentation");
          listEl.appendChild(divider);
          lastCluster = def.cluster;
        }

        const row = el("div", "tk-badge-row");
        row.setAttribute("role", "listitem");
        // A row is draggable only while the pointer is held down on its
        // header outside a form control. A permanently draggable row turns a
        // text selection in its inputs into a drag of the whole row.
        row.draggable = false;
        row.classList.toggle("tk-badge-off", entry.enabled === false);
        row.dataset.search = `${name} ${isHotlink ? entry.url || "" : entry.key}`.toLowerCase();

        const main = el("div", "tk-badge-main");

        const grip = el("button", "tk-badge-grip");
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

        const preview = el("span", `tk-badge-preview ${def ? def.cssClass : "tk-badge-hotlink"}`);
        preview.innerHTML = icon(def ? def.icon : hotlinkIcon(entry));
        preview.setAttribute("aria-hidden", "true");

        const nameEl = el("span", "tk-badge-name", name);
        const code = el(
          "span",
          "tk-badge-code",
          isHotlink ? entry.url || "" : entry.text !== undefined && entry.text !== "" ? entry.text : def.text,
        );

        const toggle = SettingsUI._switch({
          label: `Show ${name}`,
          checked: entry.enabled !== false,
          onChange: (on) => {
            entry.enabled = on;
            row.classList.toggle("tk-badge-off", !on);
            flush();
          },
        });

        const expand = el("button", "tk-icon-btn tk-badge-expand");
        expand.type = "button";
        expand.innerHTML = icon("chevronDown");
        expand.setAttribute("aria-expanded", "false");
        expand.setAttribute("aria-label", `Edit ${name}`);

        main.append(grip, preview, nameEl, code, toggle, expand);

        if (isCustom) {
          const remove = el("button", "tk-icon-btn tk-badge-remove");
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

        const details = el("div", "tk-badge-details");
        details.hidden = true;
        details.id = uid("tk-badge-details");
        expand.setAttribute("aria-controls", details.id);
        expand.addEventListener("click", () => {
          const open = details.hidden;
          details.hidden = !open;
          expand.setAttribute("aria-expanded", String(open));
          row.classList.toggle("tk-badge-expanded", open);
        });

        const textInput = el("input", "tk-input tk-input-mono");
        textInput.type = "text";
        textInput.value = isHotlink ? entry.text || "" : entry.text !== undefined ? entry.text : def.text || "";
        textInput.addEventListener("change", () => {
          entry.text = textInput.value.trim();
          code.textContent = isHotlink ? code.textContent : entry.text || def.text;
          if (isHotlink) nameEl.textContent = entry.text || entry.id;
          flush();
        });

        const urlInput = el("input", "tk-input tk-input-mono");
        urlInput.type = "text";
        if (isHotlink) {
          urlInput.value = entry.url || "";
          urlInput.addEventListener("change", () => {
            entry.url = urlInput.value.trim();
            code.textContent = entry.url;
            // With no chosen icon the URL suggests one, so it may change.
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

        const tooltipInput = el("input", "tk-input");
        tooltipInput.type = "text";
        tooltipInput.value = isHotlink ? entry.tooltip || "" : entry.tooltip !== undefined ? entry.tooltip : def.title || "";
        tooltipInput.addEventListener("change", () => {
          entry.tooltip = tooltipInput.value.trim();
          flush();
        });

        const targetSelect = SettingsUI._select({
          value: entry.target || "inline",
          options: [
            { value: "inline", label: "Same Tab" },
            { value: "background", label: "New Background Tab" },
          ],
          onChange: (value) => {
            entry.target = value;
            flush();
          },
        });

        details.append(
          miniField(isHotlink ? "Link Text" : "Badge Text", textInput),
          miniField(isHotlink ? "Link URL" : "Badge Key / Type", urlInput),
          miniField("Tooltip", tooltipInput),
          miniField("Opens In", targetSelect),
        );

        const iconPicker = isCustom
          ? SettingsUI._iconPicker({
              getValue: () => hotlinkIcon(entry),
              onChange: (name) => {
                entry.icon = name;
                preview.innerHTML = icon(name);
                flush();
              },
            })
          : null;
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
        const addBtn = el("button", "tk-btn tk-badge-add");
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
            target: "inline",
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
    const pane = el("div", "tk-section-pane");

    const textRow = (label, key, hint, options = {}) =>
      SettingsUI._fieldRow({
        label,
        hint,
        key,
        applies: "reload",
        control: SettingsUI._textInput({ key, ...options }),
      });

    pane.appendChild(
      SettingsUI._group({
        title: "Templates",
        rows: [
          textRow("Friendly Copy Template", "cardFormatterTemplate", TOKEN_HINT, {
            fallback: DEFAULT_CONFIG.global.cardFormatterTemplate,
          }),
          textRow("TSV Copy Template", "cardFormatterTSVTemplate", `${TOKEN_HINT}. \\t separates columns.`, {
            fallback: DEFAULT_CONFIG.global.cardFormatterTSVTemplate,
            trim: false,
          }),
          textRow("Ignored Tags", "cardFormatterIgnoredTags", "Comma-separated tags left out of the copy, e.g. ASR, LL, TC, CL.", {
            fallback: DEFAULT_CONFIG.global.cardFormatterIgnoredTags,
          }),
          textRow("Tag Separator", "cardFormatterTagSeparator", "Between tags in the copy. Blank means one space.", {
            trim: false,
          }),
          textRow("Tag Replacements", "cardFormatterTagReplacer", "Comma-separated pairs, e.g. AU: AUTO, TC: CL. The left tag is replaced by the right.", {}),
        ],
      }),
    );

    const outputMode = SettingsUI._select({
      value: Config.global.cardFormatterOutputMode || "popover",
      options: [
        { value: "popover", label: "Floating Popover" },
        { value: "inline", label: "Inline Buttons" },
        { value: "clipboard", label: "Copy to Clipboard" },
      ],
      onChange: (value) => SettingsUI._setGlobal("cardFormatterOutputMode", value, "reload"),
    });
    const linkTarget = SettingsUI._select({
      value: Config.global.cardFormatterLinkTarget || "background",
      options: [
        { value: "background", label: "New Tab in the Background" },
        { value: "focus", label: "New Tab, Switch to It" },
      ],
      onChange: (value) => SettingsUI._setGlobal("cardFormatterLinkTarget", value, "reload"),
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
            key: "cardFormatterOutputMode",
          }),
          SettingsUI._fieldRow({
            label: "Search Links Open In",
            hint: "For Baseball Reference, Card Ladder and Google.",
            control: linkTarget,
            applies: "reload",
            key: "cardFormatterLinkTarget",
          }),
          ...SettingsUI._rangeSpecsFor("quicklinks").map((spec) => SettingsUI._rangeField(spec)),
        ],
      }),
    );

    const sheetsGroup = SettingsUI._group({
      title: "Google Sheets",
      description: "Where Send to Google Sheet appends rows.",
      rows: [
        textRow("Sheet ID", "cardFormatterGoogleSheetId", "The sheet ID or the full Google Sheets URL."),
        textRow("Worksheet Name", "cardFormatterGoogleSheetWorksheet", "The tab rows are appended to.", {
          fallback: DEFAULT_CONFIG.global.cardFormatterGoogleSheetWorksheet,
        }),
        textRow("Apps Script Web App URL", "cardFormatterGoogleSheetWebAppUrl", "The deployed endpoint, ending in /exec."),
      ],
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
      ["cardFormatterShowGoogle", "Google", "Searches the card.", true],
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
        },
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
    const pane = el("div", "tk-section-pane");
    const countPill = SettingsUI._pill({ text: "", tone: "muted" });
    const wrap = el("div", "tk-feedback-list");
    const listEl = el("div", "tk-badge-rows");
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
        const row = el("div", "tk-feedback-row");
        row.setAttribute("role", "listitem");
        row.dataset.search = String(msg || "").toLowerCase();

        const input = el("input", "tk-input");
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

        const removeBtn = el("button", "tk-btn tk-feedback-remove");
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

      const addBtn = el("button", "tk-btn tk-badge-add");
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
      aside: countPill,
    });
    group.dataset.key = "positiveFeedbackMessages";
    pane.appendChild(group);
    return pane;
  },

  _buildModulesPane: () => {
    const pane = el("div", "tk-modules-pane");
    pane.id = "tk-settings-modules";

    const activeIds = new Set();
    safely("resolveModules", () => resolveModules().forEach((m) => activeIds.add(m.id)));

    // Alphabetize modules by display name
    const sortedModules = [...ModuleRegistry]
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter((mod) => Config.modules[mod.id]);

    const filterBar = el("div", "tk-modules-filter");
    const rows = [];
    let filter = "all";

    const counts = () => ({
      all: sortedModules.length,
      active: sortedModules.filter((m) => activeIds.has(m.id)).length,
      off: sortedModules.filter((m) => !Config.modules[m.id].enabled).length,
    });
    const filterOptions = () => {
      const c = counts();
      return [
        { value: "all", label: `All (${c.all})` },
        { value: "active", label: `On This Page (${c.active})` },
        { value: "off", label: `Off (${c.off})` },
      ];
    };
    const applyFilter = () => {
      rows.forEach(({ mod, row }) => {
        const show =
          filter === "all" ||
          (filter === "active" && activeIds.has(mod.id)) ||
          (filter === "off" && !Config.modules[mod.id].enabled);
        row.classList.toggle("tk-filter-hidden", !show);
      });
    };
    const renderFilter = () => {
      const control = SettingsUI._segmented({
        label: "Show Modules",
        options: filterOptions(),
        value: filter,
        onChange: (value) => {
          filter = value;
          applyFilter();
        },
      });
      filterBar.replaceChildren(control);
    };
    renderFilter();
    pane.appendChild(filterBar);

    const list = el("div", "tk-modules-list");
    sortedModules.forEach((mod) => {
      const cfg = Config.modules[mod.id];

      const row = el("div", "tk-settings-module-row tk-accordion-item");
      row.dataset.search = `${mod.name} ${mod.description || ""}`.toLowerCase();
      row.dataset.module = mod.id;

      const header = el("div", "tk-accordion-header");

      const toggle = SettingsUI._switch({
        label: `Turn ${mod.name} On or Off`,
        checked: Boolean(cfg.enabled),
        onChange: (on) => {
          cfg.enabled = on;
          Log(`Config change: module '${mod.id}' enabled = ${on}`, "info");
          SettingsUI._commit("reload");
          SettingsUI._updateModulesBadge();
          renderFilter();
          applyFilter();
        },
      });

      const headerLeft = el("div", "tk-accordion-header-left");
      const nameLine = el("div", "tk-module-title");
      nameLine.appendChild(el("span", "tk-module-name", mod.name));
      if (activeIds.has(mod.id)) nameLine.appendChild(SettingsUI._pill({ text: "Active on This Page", tone: "green" }));
      const desc = el("div", "tk-settings-module-desc", mod.description || "");
      desc.title = mod.description || "";
      headerLeft.append(nameLine, desc);

      const routeCount = (cfg.urlMatch || []).length;
      const meta = el(
        "span",
        "tk-module-meta",
        routeCount === 0 ? "All Pages" : `${routeCount} ${routeCount === 1 ? "route" : "routes"}`,
      );

      const toggleBtn = el("button", "tk-accordion-toggle-btn");
      toggleBtn.type = "button";
      toggleBtn.setAttribute("aria-expanded", "false");
      toggleBtn.setAttribute("aria-label", `Show Details for ${mod.name}`);
      toggleBtn.innerHTML = icon("chevronDown");

      header.append(toggle, headerLeft, meta, toggleBtn);
      row.appendChild(header);

      const body = el("div", "tk-accordion-body");
      body.style.display = "none";
      body.id = uid("tk-module-body");
      toggleBtn.setAttribute("aria-controls", body.id);

      const actionKeys = Object.keys(mod.actionLabels || {});
      if (actionKeys.length > 0) {
        const actionsWrap = el("div", "tk-settings-actions");
        actionsWrap.appendChild(el("div", "tk-subhead", "Features"));
        actionKeys.forEach((actionKey) => {
          const line = el("div", "tk-action-row");
          const actionSwitch = SettingsUI._switch({
            label: mod.actionLabels[actionKey],
            checked: Boolean(cfg.actions?.[actionKey]),
            onChange: (on) => {
              cfg.actions = cfg.actions || {};
              cfg.actions[actionKey] = on;
              Log(`Config change: module '${mod.id}' action '${actionKey}' = ${on}`, "info");
              SettingsUI._commit("reload");
            },
          });
          line.append(actionSwitch, el("span", "", mod.actionLabels[actionKey]));
          actionsWrap.appendChild(line);
        });
        body.appendChild(actionsWrap);
      }

      const routesWrap = el("div", "tk-module-routes");
      routesWrap.appendChild(el("div", "tk-subhead", "Routes"));
      const patterns = cfg.urlMatch || [];
      if (patterns.length === 0) {
        routesWrap.appendChild(el("div", "tk-settings-hint", "No patterns: runs wherever its own checks pass."));
      } else {
        const ul = el("ul", "tk-route-preview");
        patterns.slice(0, 4).forEach((r) => {
          const li = el("li");
          li.appendChild(el("code", "", `${r.exclude ? "not " : ""}${r.pattern}`));
          ul.appendChild(li);
        });
        if (patterns.length > 4) ul.appendChild(el("li", "tk-settings-hint", `and ${patterns.length - 4} more`));
        routesWrap.appendChild(ul);
      }
      const editLink = el("button", "tk-link-btn", "Edit in Developer › Routes");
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
        const isOpen = body.style.display !== "none";
        body.style.display = isOpen ? "none" : "block";
        toggleBtn.setAttribute("aria-expanded", String(!isOpen));
        row.classList.toggle("tk-accordion-open", !isOpen);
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
    const pane = el("div", "tk-section-pane");

    const presetIds = ["polite", "balanced", "fast", "custom"];
    const cards = el("div", "tk-preset-cards");
    cards.setAttribute("role", "radiogroup");
    cards.setAttribute("aria-label", "Request Pacing Preset");

    const notice = el("p", "tk-notice");
    notice.setAttribute("role", "status");

    const customBody = el("div", "tk-custom-body");
    customBody.id = "tk-network-custom";
    const customToggle = el("button", "tk-disclosure");
    customToggle.type = "button";
    customToggle.setAttribute("aria-controls", customBody.id);
    customToggle.innerHTML = `${icon("chevronDown")}<span>Custom Values</span>`;
    const setCustomOpen = (open) => {
      customToggle.setAttribute("aria-expanded", String(open));
      customBody.classList.toggle("tk-collapsed", !open);
    };
    customToggle.addEventListener("click", () =>
      setCustomOpen(customToggle.getAttribute("aria-expanded") !== "true"),
    );

    const cardEls = presetIds.map((id) => {
      const card = el("button", "tk-preset-card");
      card.type = "button";
      card.setAttribute("role", "radio");
      card.dataset.preset = id;
      card.appendChild(el("span", "tk-preset-name", PACING_PRESET_LABELS[id]));
      const values = PACING_PRESETS[id];
      card.appendChild(
        el(
          "span",
          "tk-preset-detail",
          values
            ? `${formatSeconds(values.exportBaseDelayMs)} apart, ${formatSeconds(values.exportJitterMaxMs)} jitter`
            : "Your own values",
        ),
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

    const presetRow = el("div", "tk-preset-wrap");
    presetRow.dataset.search = "pacing preset polite balanced fast custom request spacing";
    presetRow.append(cards, notice);
    pane.appendChild(
      SettingsUI._group({
        title: "Request Pacing",
        description: "How far apart export requests are spaced. Slower is kinder to the site; strain penalties still add on top.",
        rows: [presetRow],
      }),
    );

    const groupDefs = GLOBAL_SECTIONS.filter((g) => g.fields.some((f) => f.section === "network"));
    const labels = { pacing: "Pacing", retry: "Retry & Safety", cache: "Cache" };
    const panes = groupDefs.map((g) => {
      const fields = g.fields.filter((f) => f.section === "network");
      const groupPane = el("div", "tk-seg-pane");
      groupPane.dataset.group = g.id;
      groupPane.appendChild(
        SettingsUI._group({
          title: g.title,
          description: g.description,
          rows: fields.map((spec) => SettingsUI._rangeField(spec)),
        }),
      );
      return { id: g.id, label: `${labels[g.id] || g.title} (${fields.length})`, pane: groupPane };
    });
    const showPane = (id) =>
      panes.forEach((p) => p.pane.classList.toggle("tk-pane-inactive", p.id !== id));
    const switcher = SettingsUI._segmented({
      label: "Custom Value Group",
      options: panes.map((p) => ({ value: p.id, label: p.label })),
      value: panes[0]?.id,
      onChange: showPane,
    });
    customBody.appendChild(switcher);
    panes.forEach((p) => customBody.appendChild(p.pane));
    showPane(panes[0]?.id);
    setCustomOpen(false);
    pane.append(customToggle, customBody);

    const cacheSummary = el("p", "tk-settings-hint");
    const refreshCache = () => {
      const { sets, rows } = cache.stats(Config.global.exportCacheTtlHours);
      cacheSummary.textContent =
        sets === 0
          ? "Nothing cached. Finished exports are kept for the cache lifetime and reused."
          : `${sets} set(s), ${rows} row(s) stored. Exporting any of them again makes no requests.`;
    };
    safely("cache stats", refreshCache);
    const purge = createBtn("tk-cache-purge", "Clear Cache", () => {
      cache.clear();
      safely("cache stats", refreshCache);
      showToast({ message: "Export cache cleared.", variant: "success" });
    });
    purge.classList.add("tk-btn");
    const cacheRow = el("div", "tk-cache-row");
    cacheRow.dataset.search = "export cache clear purge stored";
    cacheRow.append(cacheSummary, purge);
    pane.appendChild(
      SettingsUI._group({
        title: "Export Cache",
        description: "Clearing takes effect at once. The lifetime is under Custom Values › Cache.",
        rows: [cacheRow],
      }),
    );

    refresh();
    return pane;
  },

  _buildBackupSection: () => {
    const pane = el("div", "tk-section-pane");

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
        setTimeout(() => window.location.reload(), 1000);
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

    const buttons = el("div", "tk-button-row");
    buttons.dataset.search = "xml export import backup restore file";
    buttons.append(exportBtn, importBtn, fileInput);

    pane.appendChild(
      SettingsUI._group({
        title: "XML File",
        description:
          "Includes every global setting (badges, hotlinks and quick links too), each module's on/off state and features, and all route rules. Importing replaces them all and reloads the page.",
        rows: [buttons],
      }),
    );

    const help = el("p", "tk-settings-hint tk-help");
    help.id = "tk-settings-help";
    help.append(`Version ${SettingsUI._version()}. Documentation and issue tracker: `);
    const link = el("a", "", "github.com/djntechnic/SCToolkit");
    link.href = "https://github.com/djntechnic/SCToolkit";
    link.target = "_blank";
    link.rel = "noopener noreferrer";
    help.appendChild(link);
    pane.appendChild(help);
    return pane;
  },

  // --- Developer sections ----------------------------------------------------

  _buildRoutesSection: () => {
    const pane = el("div", "tk-section-pane");
    const sorted = [...ModuleRegistry]
      .sort((a, b) => a.name.localeCompare(b.name))
      .filter((mod) => Config.modules[mod.id]);

    const filter = SettingsUI._select({
      value: "all",
      options: [{ value: "all", label: "All Modules" }, ...sorted.map((m) => ({ value: m.id, label: m.name }))],
      onChange: (value) => {
        groups.forEach(({ id, group }) => group.classList.toggle("tk-filter-hidden", value !== "all" && value !== id));
      },
    });
    filter.id = "tk-routes-filter";
    filter.setAttribute("aria-label", "Show Routes For");
    const bar = el("div", "tk-routes-filter");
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
    const pane = el("div", "tk-section-pane");

    const level = SettingsUI._segmented({
      label: "Console Log Level",
      options: ["debug", "info", "warn", "error"].map((lvl) => ({
        value: lvl,
        label: lvl.charAt(0).toUpperCase() + lvl.slice(1),
      })),
      value: Config.global.logLevel || "info",
      onChange: (value) => {
        Config.global.logLevel = value;
        RuntimeSettings.logLevel = value;
        Log(`Config change: global.logLevel = ${value}`, "info");
        SettingsUI._commit("live");
      },
    });

    const timezone = SettingsUI._select({
      value: Config.global.timezone || "auto",
      options: [
        { value: "auto", label: "Auto (This Browser)" },
        { value: "America/Chicago", label: "US Central (America/Chicago)" },
        { value: "America/New_York", label: "US Eastern (America/New_York)" },
        { value: "America/Denver", label: "US Mountain (America/Denver)" },
        { value: "America/Los_Angeles", label: "US Pacific (America/Los_Angeles)" },
        { value: "UTC", label: "UTC" },
      ],
      onChange: (value) => {
        Config.global.timezone = value;
        RuntimeSettings.timezone = value;
        Log(`Config change: global.timezone = ${value}`, "info");
        SettingsUI._commit("live");
      },
    });

    const format = el("input", "tk-input tk-input-mono");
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
            search: "debug info warn error",
          }),
          SettingsUI._fieldRow({
            label: "Log Timezone",
            hint: "Auto uses this browser's timezone, falling back to US Central.",
            control: timezone,
            applies: "live",
            key: "timezone",
          }),
          SettingsUI._fieldRow({
            label: "Log Timestamp Format",
            hint: "Tokens: YYYY, YY, MM, DD, HH, hh, mm, ss, SSS, A, TZ. Blank restores HH:mm:ss.SSS TZ.",
            control: format,
            applies: "live",
            key: "timestampFormat",
          }),
        ],
      }),
    );
    return pane;
  },

  _buildPerfSection: () => {
    const pane = el("div", "tk-section-pane");
    pane.appendChild(
      SettingsUI._group({
        title: "Timing and Batching",
        description: "Tuning for slow machines or very large pages.",
        rows: SettingsUI._rangeSpecsFor("perf").map((spec) => SettingsUI._rangeField(spec)),
      }),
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
    const capital = (s) => (s ? s.charAt(0).toUpperCase() + s.slice(1) : "");
    const resolved = document.documentElement.getAttribute("data-sctk-theme") || "";
    return [
      ["Version", SettingsUI._version()],
      ["URL", window.location.pathname + window.location.search],
      ["Matched Routes", routes.length ? routes.join(", ") : "none"],
      ["Active Modules", active.length ? `${active.length}: ${active.join(", ")}` : "none on this page"],
      ["Last Block Detected", lastBlock ? new Date(lastBlock).toLocaleString() : "never"],
      [
        "Theme",
        `${capital(Config.global.theme || "auto")}${resolved ? ` (showing ${capital(resolved)})` : ""}`,
      ],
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
    const pane = el("div", "tk-section-pane");
    pane.id = "tk-settings-diagnostics";

    const facts = SettingsUI._diagnosticFacts();
    const table = el("dl", "tk-diag-list");
    facts.forEach(([label, value]) => table.append(el("dt", "", label), el("dd", "", value)));
    const factsWrap = el("div", "tk-diag-facts");
    factsWrap.dataset.search = "version url routes active modules block theme";
    factsWrap.appendChild(table);
    pane.appendChild(SettingsUI._group({ title: "This Page", rows: [factsWrap] }));

    const tests = DiagnosticTests.run();
    const passed = tests.filter((t) => t.pass).length;
    const failed = tests.length - passed;
    const testList = el("ul", "tk-contract-list");
    testList.dataset.search = "self-test pass fail";
    tests.forEach(({ name, pass, detail }) => {
      const item = el("li", pass ? "ok" : "bad");
      item.innerHTML = icon(pass ? "check" : "x");
      item.append(` ${pass ? "PASS" : "FAIL"} · ${name} · ${detail}`);
      testList.appendChild(item);
    });
    pane.appendChild(
      SettingsUI._group({
        title: "Self-Tests",
        rows: [testList],
        aside: SettingsUI._pill(
          failed === 0
            ? { text: `${passed} / ${tests.length} Passed`, tone: "green" }
            : { text: `${failed} Failed`, tone: "red" },
        ),
      }),
    );

    const checks = getContractResults();
    const missing = checks.filter((c) => !c.ok).length;
    const checkRows = [];
    if (checks.length === 0) {
      const none = el("p", "tk-settings-hint", "No checks ran: no modules are active on this page.");
      none.dataset.search = "contract checks";
      checkRows.push(none);
    } else {
      const list = el("ul", "tk-contract-list");
      list.dataset.search = "contract checks selector missing";
      checks.forEach(({ moduleId, label, ok }) => {
        const item = el("li", ok ? "ok" : "bad");
        item.innerHTML = icon(ok ? "check" : "x");
        item.append(` ${ok ? "OK" : "MISSING"} · ${moduleId} · ${label}`);
        list.appendChild(item);
      });
      checkRows.push(list);
      if (missing > 0) {
        checkRows.push(
          el(
            "p",
            "tk-settings-hint",
            `${missing} check(s) failed. If a feature is missing, this is why. Please open a selector-drift issue and paste the report.`,
          ),
        );
      }
    }
    pane.appendChild(
      SettingsUI._group({
        title: "Page Contract Checks",
        rows: checkRows,
        aside:
          checks.length === 0
            ? undefined
            : SettingsUI._pill(missing === 0 ? { text: "All Present", tone: "green" } : { text: `${missing} Missing`, tone: "red" }),
      }),
    );

    const report = [
      "SCToolkit Diagnostics Report",
      ...facts.map(([label, value]) => `${label}: ${value}`),
      "",
      `Self-Tests: ${passed} / ${tests.length} passed`,
      ...tests.map(({ name, pass, detail }) => `${pass ? "PASS" : "FAIL"} · ${name} · ${detail}`),
      "",
      `Page Contract Checks: ${checks.length === 0 ? "none ran" : `${missing} missing of ${checks.length}`}`,
      ...checks.map(({ moduleId, label, ok }) => `${ok ? "OK" : "MISSING"} · ${moduleId} · ${label}`),
    ].join("\n");

    const copyBtn = el("button", "tk-btn tk-btn-primary", "Copy Report");
    copyBtn.type = "button";
    copyBtn.id = "tk-diag-copy";
    const fallback = el("textarea", "tk-tester-textarea tk-report-fallback");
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
    const copyRow = el("div", "tk-copy-row");
    copyRow.dataset.search = "copy report clipboard";
    copyRow.append(
      copyBtn,
      el("p", "tk-settings-hint", "Copies only what this page shows: no settings values, pins or tokens."),
      fallback,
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

    // Validate every row before committing any of them: a half-applied rule set
    // would silently change which pages the module runs on.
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
        "info",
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
      select.title =
        "Include: page must match this pattern. Exclude: page must NOT match this pattern.";
      [
        ["include", "Include"],
        ["exclude", "Exclude"],
      ].forEach(([value, text]) => {
        const opt = document.createElement("option");
        opt.value = value;
        opt.textContent = text;
        if ((value === "exclude") === !!exclude) opt.selected = true;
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
    desc.textContent =
      "Build, test, and evaluate regular expressions in real-time with pattern presets, flag toggles, visual match highlighting, and capture group details.";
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
    patternInput.placeholder =
      "e.g. /viewcollection.*\\.cfm or PageIndex=(\\d+)";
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
        pattern: "/viewcollectionforsaletrade\\.cfm",
      },
      { name: "Wantlist", pattern: "/viewcollectionwantlist\\.cfm" },
      { name: "Add Multiples", pattern: "/collectionaddmultiples" },
      { name: "Inserts", pattern: "/inserts\\.cfm" },
      { name: "ViewSet", pattern: "/viewset\\.cfm" },
      { name: "SID Capture", pattern: "/sid/(\\d+)" },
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
    subjectInput.value =
      "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards&CollectionID=6";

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
      const flagsStr = Object.keys(flagValues)
        .filter((f) => flagValues[f])
        .join("");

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

      const esc = (str) =>
        String(str)
          .replace(/&/g, "&amp;")
          .replace(/</g, "&lt;")
          .replace(/>/g, "&gt;")
          .replace(/"/g, "&quot;");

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
            <td><code>${esc(val !== undefined ? val : "")}</code></td>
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
    desc.textContent =
      "Test any page URL against all module route matching rules to evaluate which modules will run on that page.";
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
    urlInput.placeholder =
      "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards";
    urlInput.value =
      typeof window !== "undefined"
        ? window.location.href
        : "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards";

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
        url: "https://www.tcdb.com/Checklist.cfm/sid/11172",
      },
      {
        name: "View Collection",
        url: "https://www.tcdb.com/ViewCollectionMode.cfm?Member=djncards&CollectionID=6",
      },
      {
        name: "For Sale / Trade",
        url: "https://www.tcdb.com/ViewCollectionForSaleTrade.cfm?Member=djncards",
      },
      {
        name: "Add Multiples",
        url: "https://www.tcdb.com/CollectionAddMultiplesText.cfm?SetID=11172",
      },
      { name: "Inserts", url: "https://www.tcdb.com/Inserts.cfm/sid/11172" },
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
          rItem.textContent =
            "✓ No route rules defined — matches all URLs by default";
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
              rItem.className = ruleMatches
                ? "tk-route-rule-item fail"
                : "tk-route-rule-item";
              rItem.textContent = ruleMatches
                ? `✗ Exclude match: "${rule.pattern}" (EXCLUDED)`
                : `— Exclude rule: "${rule.pattern}" (Passed)`;
            } else {
              rItem.className = ruleMatches
                ? "tk-route-rule-item pass"
                : "tk-route-rule-item";
              rItem.textContent = ruleMatches
                ? `✓ Include match: "${rule.pattern}" (MATCHED)`
                : `— Include rule: "${rule.pattern}" (Not Matched)`;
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

  _version: () => getAppVersion(),
};

/** Declarative specs for global settings, organized into logical sections. */
export const GLOBAL_SECTIONS = [
  {
    id: "pacing",
    title: "Network Pacing & Rate Limits",
    description:
      "Configure request spacing, random jitter, cross-tab serialization, and adaptive server strain thresholds.",
    fields: [
      {
        label: "Export Base Delay",
        key: "exportBaseDelayMs",
        section: "network",
        applies: "reload",
        min: 500,
        max: 5000,
        step: 50,
        unit: "ms",
        hint: "Minimum wait between paginated fetch requests. Configures fundamental request pacing.",
      },
      {
        label: "Export Jitter",
        key: "exportJitterMaxMs",
        section: "network",
        applies: "reload",
        min: 0,
        max: 2000,
        step: 50,
        unit: "ms",
        hint: "Random amount added on top of base delay to randomize request cadence and avoid WAF fingerprinting.",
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
        hint: "Page threshold at which request pacing and throttling delays activate during auto-pagination.",
      },
      {
        label: "Pacing Strain Penalty Step",
        key: "pacingPenaltyStepMs",
        section: "network",
        applies: "reload",
        min: 100,
        max: 2000,
        step: 50,
        unit: "ms",
        hint: "Adaptive penalty step added to pacing delay whenever server strain (slow response or throttle) is detected.",
      },
      {
        label: "Pacing Strain Penalty Ceiling",
        key: "pacingPenaltyCapMs",
        section: "network",
        applies: "reload",
        min: 1000,
        max: 30000,
        step: 500,
        unit: "ms",
        hint: "Upper ceiling on accumulated server strain penalty.",
      },
      {
        label: "Pacing Slow Response Latency",
        key: "pacingSlowResponseMs",
        section: "network",
        applies: "reload",
        min: 1000,
        max: 10000,
        step: 250,
        unit: "ms",
        hint: "Response latency threshold above which a fetch is flagged as server strain.",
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
        hint: "Number of recent response latency samples used to compute rolling median latency.",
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
        hint: "Amount subtracted from strain penalty per successful, unremarkable response.",
      },
      {
        label: "Cross-Tab Throttle Wait Slice",
        key: "throttleMaxSliceMs",
        section: "network",
        applies: "reload",
        min: 50,
        max: 1000,
        step: 25,
        unit: "ms",
        hint: "Slice interval before re-evaluating cross-tab request slot locks.",
      },
      {
        label: "Hierarchy Export Min Delay",
        key: "exportHierarchyMinDelayMs",
        section: "network",
        applies: "reload",
        min: 1000,
        max: 30000,
        step: 500,
        unit: "ms",
        hint: "Minimum delay before fetching each parent set in hierarchy export.",
      },
      {
        label: "Hierarchy Export Max Delay",
        key: "exportHierarchyMaxDelayMs",
        section: "network",
        applies: "reload",
        min: 1000,
        max: 60000,
        step: 500,
        unit: "ms",
        hint: "Maximum delay before fetching each parent set in hierarchy export.",
      },
    ],
  },
  {
    id: "retry",
    title: "Retry & Safety Safeguards",
    description:
      "Manage retry backoffs, request timeouts, pagination limits, and anti-scraping cooldown protection.",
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
        hint: "Retry attempts for a single page on HTTP 429/503 before the export fails.",
      },
      {
        label: "Retry Backoff — Base",
        key: "exportBackoffBaseMs",
        section: "network",
        applies: "reload",
        min: 250,
        max: 5000,
        step: 250,
        unit: "ms",
        hint: "Starting wait before the first retry; doubles on each subsequent attempt up to the cap below.",
      },
      {
        label: "Retry Backoff — Cap",
        key: "exportBackoffCapMs",
        section: "network",
        applies: "reload",
        min: 2000,
        max: 60000,
        step: 1000,
        unit: "ms",
        hint: "Upper limit on the doubling backoff delay, regardless of retry count.",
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
        hint: "Hard stop on discovered page count — protects against runaway fetch loops on massive sets.",
      },
      {
        label: "Request Timeout",
        key: "exportRequestTimeoutMs",
        section: "network",
        applies: "reload",
        min: 5000,
        max: 120000,
        step: 5000,
        unit: "ms",
        hint: "Abandon a single request that never answers. Without this a hung request stalls the whole queue indefinitely.",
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
        hint: "After a detected block (captcha/verification page), refuse new exports for this long. 0 disables the cooldown.",
      },
    ],
  },
  {
    id: "cache",
    title: "Local Storage & Caching",
    description:
      "Configure local browser cache retention, TTL, and storage limits for exported sets.",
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
        hint: "Re-exporting a set within this window reuses the stored result and makes no requests at all. 0 disables caching.",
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
        hint: "Maximum number of exported set results retained in local storage cache.",
      },
      {
        label: "Export Cache Max Rows",
        key: "exportCacheMaxRows",
        section: "network",
        applies: "reload",
        min: 1000,
        max: 100000,
        step: 1000,
        unit: " rows",
        hint: "Maximum rows allowed for a single set before cache storage skips saving it.",
      },
    ],
  },
  {
    id: "uiperf",
    title: "UI & Performance Settings",
    description:
      "Customize UI toast notifications, page component delays, debounces, and batch rendering chunk sizes.",
    fields: [
      {
        label: "Toast Display Duration",
        key: "toastDurationMs",
        section: "general",
        applies: "live",
        min: 1500,
        max: 10000,
        step: 250,
        unit: "ms",
        hint: "How long status/confirmation toasts stay visible before fading out.",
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
        hint: "Maximum number of toast notifications allowed to stack on screen simultaneously.",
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
        hint: "Delay after typing stops before the real-time table filter re-scans rows.",
      },
      {
        label: "Pagination Loader Delay",
        key: "paginationLoaderDelayMs",
        section: "perf",
        applies: "reload",
        min: 300,
        max: 3000,
        step: 100,
        unit: "ms",
        hint: "Fixed wait before the CSV export button is enabled on paginated pages.",
      },
      {
        label: "Add Multiples Focus Deadline",
        key: "addMultiplesFocusDeadlineMs",
        section: "perf",
        applies: "reload",
        min: 300,
        max: 5000,
        step: 100,
        unit: "ms",
        hint: "Timeout deadline for auto-focusing quantity input fields on Add Multiples forms.",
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
        hint: "Batch rendering chunk size for injecting set list link badges.",
      },
      {
        label: "Settings Save Debounce",
        key: "settingsSaveDebounceMs",
        section: "perf",
        applies: "live",
        min: 100,
        max: 2000,
        step: 100,
        unit: "ms",
        hint: "How long to wait after the last settings change before writing to storage.",
      },
      {
        label: "Card Formatter Popover Duration",
        key: "cardFormatterPopoverDurationMs",
        section: "quicklinks",
        applies: "live",
        min: 1000,
        max: 10000,
        step: 500,
        unit: "ms",
        hint: "How long the floating copy popover stays visible before auto-dismissing.",
      },
    ],
  },
];
