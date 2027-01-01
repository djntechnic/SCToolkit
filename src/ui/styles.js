/**
 * Design tokens and component CSS, as strings injected at runtime.
 *
 * Kept as JS template literals rather than a separate stylesheet because a
 * userscript ships as one file — there is nowhere to link a `.css` from.
 */

/** Tokens plus toolbar, badge, filter, and toast styling. */
export const TOOLBAR_CSS = `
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

/** Settings modal styling. */
export const SETTINGS_CSS = `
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

