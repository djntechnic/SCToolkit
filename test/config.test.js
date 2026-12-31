import test from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';

import { DEFAULT_CONFIG, SettingsStore, migrateToV4, testUrlMatch, configToXml, xmlToConfig } from '../src/core/config.js';

const dom = new JSDOM();
globalThis.DOMParser = dom.window.DOMParser;

const URL_CHECKLIST = 'https://example.test/Checklist.cfm/sid/1/';
const URL_ADD_MULTIPLES = 'https://example.test/CollectionAddMultiplesText.cfm/sid/1/';

test('testUrlMatch: no rules matches everything', () => {
  assert.equal(testUrlMatch([], URL_CHECKLIST), true);
  assert.equal(testUrlMatch(undefined, URL_CHECKLIST), true);
});

test('testUrlMatch: include-only requires at least one hit', () => {
  const rules = [{ pattern: '/checklist\\.cfm', exclude: false }];
  assert.equal(testUrlMatch(rules, URL_CHECKLIST), true);
  assert.equal(testUrlMatch(rules, URL_ADD_MULTIPLES), false);
});

test('testUrlMatch: exclude-only admits everything it does not match', () => {
  const rules = [{ pattern: 'addmultiples', exclude: true }];
  assert.equal(testUrlMatch(rules, URL_CHECKLIST), true);
  assert.equal(testUrlMatch(rules, URL_ADD_MULTIPLES), false);
});

test('testUrlMatch: an exclude beats an include on the same URL', () => {
  const rules = [
    { pattern: '/collection', exclude: false },
    { pattern: 'addmultiples', exclude: true }
  ];
  assert.equal(testUrlMatch(rules, URL_ADD_MULTIPLES), false);
});

test('testUrlMatch: matching is case-insensitive', () => {
  assert.equal(testUrlMatch([{ pattern: '/CHECKLIST\\.CFM' }], URL_CHECKLIST), true);
});

test('testUrlMatch: an invalid include pattern never matches', () => {
  // It must not throw, and it must not widen scope.
  assert.equal(testUrlMatch([{ pattern: '([unclosed', exclude: false }], URL_CHECKLIST), false);
});

test('testUrlMatch: an invalid exclude pattern does not exclude', () => {
  assert.equal(testUrlMatch([{ pattern: '([unclosed', exclude: true }], URL_CHECKLIST), true);
});

test('migrate: a current-version config keeps its stored values', () => {
  const stored = {
    schemaVersion: DEFAULT_CONFIG.schemaVersion,
    modules: { checklistEnhancer: { enabled: false, urlMatch: [], actions: {} } },
    global: { toastDurationMs: 9000 }
  };
  const result = SettingsStore.migrate(stored);

  assert.equal(result.modules.checklistEnhancer.enabled, false);
  assert.equal(result.global.toastDurationMs, 9000);
});

test('migrate: obsolete global settings present in stored config are pruned', () => {
  const stored = {
    schemaVersion: DEFAULT_CONFIG.schemaVersion,
    modules: {},
    global: {
      toastDurationMs: 8000,
      obsoleteGlobalSetting: 'should_be_pruned',
      anotherDeadKey: 123
    }
  };
  const result = SettingsStore.migrate(stored);

  assert.equal(result.global.toastDurationMs, 8000);
  assert.equal('obsoleteGlobalSetting' in result.global, false);
  assert.equal('anotherDeadKey' in result.global, false);
});

test('migrate: fields absent from storage are filled from defaults', () => {
  const result = SettingsStore.migrate({
    schemaVersion: DEFAULT_CONFIG.schemaVersion, modules: {}, global: {}
  });

  assert.deepEqual(Object.keys(result.modules).sort(), Object.keys(DEFAULT_CONFIG.modules).sort());
  assert.equal(result.global.logLevel, DEFAULT_CONFIG.global.logLevel);
});

test('migrate: any older version upgrades in place rather than resetting', () => {
  // This is the property that matters across a version bump: users keep their
  // settings. A hardcoded "v1 -> v2 only" branch would silently reset everyone
  // the next time the schema moved.
  for (let version = 1; version < DEFAULT_CONFIG.schemaVersion; version++) {
    const result = SettingsStore.migrate({
      schemaVersion: version,
      modules: { setListEnhancer: { enabled: false } },
      global: { logLevel: 'debug' }
    });

    assert.equal(result.modules.setListEnhancer.enabled, false, `v${version} kept module choice`);
    assert.equal(result.global.logLevel, 'debug', `v${version} kept global choice`);
    assert.equal(result.schemaVersion, DEFAULT_CONFIG.schemaVersion);
    // Keys the old version never wrote arrive at their defaults.
    assert.deepEqual(
      result.modules.checklistEnhancer.actions,
      DEFAULT_CONFIG.modules.checklistEnhancer.actions
    );
  }
});

test('migrate: a version newer than this build resets to defaults', () => {
  const result = SettingsStore.migrate({
    schemaVersion: DEFAULT_CONFIG.schemaVersion + 1,
    modules: { checklistEnhancer: { enabled: false } },
    global: { toastDurationMs: 1 }
  });

  assert.deepEqual(result, DEFAULT_CONFIG);
});

test('load: persists migrated config once when stored schemaVersion changes', () => {
  const store = new Map();
  const prevGet = globalThis.GM_getValue;
  const prevSet = globalThis.GM_setValue;
  let writes = 0;

  globalThis.GM_getValue = (key, def) => (store.has(key) ? store.get(key) : def);
  globalThis.GM_setValue = (key, value) => {
    writes++;
    store.set(key, value);
  };

  try {
    store.set(SettingsStore.STORAGE_KEY, {
      schemaVersion: DEFAULT_CONFIG.schemaVersion - 1,
      modules: { setListEnhancer: { enabled: false } },
      global: { logLevel: 'debug' }
    });

    const first = SettingsStore.load();
    assert.equal(first.schemaVersion, DEFAULT_CONFIG.schemaVersion);
    assert.equal(writes, 1, 'migration should persist the upgraded config');
    assert.equal(store.get(SettingsStore.STORAGE_KEY).schemaVersion, DEFAULT_CONFIG.schemaVersion);

    const second = SettingsStore.load();
    assert.equal(second.schemaVersion, DEFAULT_CONFIG.schemaVersion);
    assert.equal(writes, 1, 'subsequent loads should not re-save or re-migrate');
  } finally {
    if (prevGet === undefined) delete globalThis.GM_getValue;
    else globalThis.GM_getValue = prevGet;
    if (prevSet === undefined) delete globalThis.GM_setValue;
    else globalThis.GM_setValue = prevSet;
  }
});

test('migrate: a missing or nonsense version resets to defaults', () => {
  assert.deepEqual(SettingsStore.migrate({ modules: {}, global: {} }), DEFAULT_CONFIG);
  assert.deepEqual(SettingsStore.migrate({ schemaVersion: 0 }), DEFAULT_CONFIG);
  assert.deepEqual(SettingsStore.migrate({ schemaVersion: 'two' }), DEFAULT_CONFIG);
  assert.deepEqual(SettingsStore.migrate({ schemaVersion: 2.5 }), DEFAULT_CONFIG);
});

test('migrate: config for a module this build does not know about is dropped', () => {
  const result = SettingsStore.migrate({
    schemaVersion: 3,
    modules: { obsoleteModule: { enabled: true } },
    global: {}
  });

  assert.equal(result.modules.obsoleteModule, undefined);
});

test('migrate: a stored toggle for a removed sub-feature is dropped', () => {
  // `inlineActionCells` was deleted in Phase 2. A stored `true` must not
  // survive in storage where nothing reads it and Settings cannot show it.
  const result = SettingsStore.migrate({
    schemaVersion: 3,
    modules: { checklistEnhancer: { actions: { inlineActionCells: true, realtimeFilter: false } } },
    global: {}
  });

  assert.equal('inlineActionCells' in result.modules.checklistEnhancer.actions, false);
  assert.equal(result.modules.checklistEnhancer.actions.realtimeFilter, false);
});

test('migrate: a partial actions object leaves the other toggles at defaults', () => {
  const result = SettingsStore.migrate({
    schemaVersion: 3,
    modules: { checklistEnhancer: { enabled: false, actions: {} } },
    global: {}
  });

  assert.equal(result.modules.checklistEnhancer.enabled, false);
  assert.equal(result.modules.checklistEnhancer.actions.realtimeFilter, true);
});

test('cloneDefaults: returns a deep copy, not a shared reference', () => {
  const a = SettingsStore.cloneDefaults();
  a.modules.checklistEnhancer.enabled = false;
  assert.equal(DEFAULT_CONFIG.modules.checklistEnhancer.enabled, true);
});

test('configToXml and xmlToConfig: round-trip preserves all settings', () => {
  const original = SettingsStore.cloneDefaults();
  original.global.theme = 'dark';
  original.global.toastDurationMs = 8000;
  original.modules.checklistEnhancer.enabled = false;
  original.modules.checklistEnhancer.urlMatch = [
    { pattern: '/test\\.cfm', exclude: true }
  ];

  const xml = configToXml(original);
  assert.ok(xml.includes('<sctoolkit-settings'));
  assert.ok(xml.includes('<theme>dark</theme>'));
  assert.ok(xml.includes('pattern="/test\\.cfm"'));

  const parsed = xmlToConfig(xml);
  assert.equal(parsed.global.theme, 'dark');
  assert.equal(parsed.global.toastDurationMs, 8000);
  assert.equal(parsed.modules.checklistEnhancer.enabled, false);
  assert.equal(parsed.modules.checklistEnhancer.urlMatch[0].pattern, '/test\\.cfm');
  assert.equal(parsed.modules.checklistEnhancer.urlMatch[0].exclude, true);
});

test('xmlToConfig: throws descriptive error on invalid XML', () => {
  assert.throws(() => xmlToConfig('<invalid xml>'), /XML Parse Error|Invalid XML/);
});

test('hotlinks: default config contains Top, Bottom, Search, and Year hotlinks', () => {
  const hotlinks = DEFAULT_CONFIG.global.hotlinks;
  assert.ok(Array.isArray(hotlinks));
  assert.equal(hotlinks.length, 4);
  assert.equal(hotlinks[0].id, 'top');
  assert.equal(hotlinks[1].id, 'bottom');
  assert.equal(hotlinks[2].id, 'search');
  assert.equal(hotlinks[2].url, 'https://www.tcdb.com/AdvancedSearch.cfm');
  assert.equal(hotlinks[2].tooltip, 'Perform Advanced Search');
  assert.equal(hotlinks[2].placement, 3);
  assert.equal(hotlinks[3].id, 'year');
  assert.equal(hotlinks[3].url, '/ViewAllC.cfm');
  assert.equal(hotlinks[3].placement, 4);
});

test('migrate: auto-heals stored toolbarBadges by merging missing default badges like PIN and YEAR', () => {
  const storedOld8Badges = [
    { key: 'CHECKLIST', enabled: true },
    { key: 'INSERTS', enabled: true },
    { key: 'PARALLELS', enabled: true },
    { key: 'FOR_SALE', enabled: true },
    { key: 'MULTI', enabled: true },
    { key: 'WANTLIST', enabled: true },
    { key: 'CSV', enabled: true },
    { key: 'HIERARCHY', enabled: true }
  ];

  const stored = {
    schemaVersion: DEFAULT_CONFIG.schemaVersion,
    modules: {},
    global: {
      toolbarBadges: storedOld8Badges
    }
  };

  const result = SettingsStore.migrate(stored);
  const keys = result.global.toolbarBadges.map((b) => b.key);
  assert.ok(keys.includes('PIN'), 'migrated stored config should include PIN badge');
  assert.ok(keys.includes('YEAR'), 'migrated stored config should include YEAR badge');
  assert.equal(result.global.toolbarBadges.length, 10);
});


// --- schema v4 migration ------------------------------------------------------

const V3_DEFAULT_BADGES = ['CHECKLIST', 'PIN', 'YEAR', 'INSERTS', 'PARALLELS', 'FOR_SALE', 'MULTI', 'WANTLIST', 'CSV', 'HIERARCHY'];
const V4_DEFAULT_BADGES = ['CHECKLIST', 'YEAR', 'INSERTS', 'PARALLELS', 'FOR_SALE', 'MULTI', 'WANTLIST', 'PIN', 'CSV', 'HIERARCHY'];
const keysOf = (list) => list.map((b) => (typeof b === 'string' ? b : b.key));
const v3Hotlinks = () => [
  { id: 'top', url: '#top', text: 'Top', icon: 'chevronUp', enabled: true },
  { id: 'bottom', url: '#bottom', text: 'Bottom', icon: 'chevronDown', enabled: true },
  { id: 'search', url: 'https://www.tcdb.com/AdvancedSearch.cfm', text: 'Search', icon: 'search', enabled: true },
  { id: 'year', url: '/ViewAllC.cfm', text: 'Year', icon: 'calendar', enabled: true }
];

test('defaults (v6): PIN sits before CSV, built-in hotlinks use the new icons, and feedback pool has 10 messages', () => {
  assert.equal(DEFAULT_CONFIG.schemaVersion, 6);
  assert.deepEqual(keysOf(DEFAULT_CONFIG.global.toolbarBadges), V4_DEFAULT_BADGES);
  assert.deepEqual(DEFAULT_CONFIG.global.hotlinks.map((h) => h.icon), ['toTop', 'toBottom', 'search', 'calYear']);
  assert.equal(DEFAULT_CONFIG.global.positiveFeedbackMessages.length, 10);
});

test('migrate v4 → v5: adds /memberfeedback\\.cfm route rule to transactionEnhancer without duplicating', () => {
  const stored = {
    schemaVersion: 4,
    modules: {
      transactionEnhancer: {
        enabled: true,
        urlMatch: [{ pattern: '/yourtransactions\\.cfm', exclude: false }],
        actions: { packingSlipControl: true, conflictHighlighter: true }
      }
    },
    global: {}
  };
  const result = SettingsStore.migrate(stored);
  assert.equal(result.schemaVersion, DEFAULT_CONFIG.schemaVersion);
  assert.deepEqual(result.modules.transactionEnhancer.urlMatch, [
    { pattern: '/yourtransactions\\.cfm', exclude: false },
    { pattern: '/memberfeedback\\.cfm', exclude: false }
  ]);
  const again = SettingsStore.migrate(result);
  assert.equal(again.modules.transactionEnhancer.urlMatch.length, 2);
});

test('migrate v5 → v6: adds the collection, collection browse and player wantlist routes to checklistEnhancer', () => {
  const custom = { pattern: '/person\\.cfm', exclude: false };
  const stored = {
    schemaVersion: 5,
    modules: { checklistEnhancer: { enabled: true, urlMatch: [custom], actions: { realtimeFilter: true } } },
    global: {}
  };
  const result = SettingsStore.migrate(stored);
  assert.deepEqual(result.modules.checklistEnhancer.urlMatch, [
    custom,
    { pattern: '/viewcollection\\.cfm', exclude: false },
    { pattern: '/collectionbrowse', exclude: false },
    { pattern: '/viewcollectionpwantlist\\.cfm', exclude: false }
  ]);
  assert.equal(SettingsStore.migrate(result).modules.checklistEnhancer.urlMatch.length, 4);

  const { urlMatch } = DEFAULT_CONFIG.modules.checklistEnhancer;
  for (const page of ['ViewCollection', 'CollectionBrowse', 'CollectionBrowseP', 'CollectionBrowseT', 'ViewCollectionPWantlist']) {
    assert.equal(testUrlMatch(urlMatch, `https://www.tcdb.com/${page}.cfm?x=1`), true, page);
  }
});

test('migrate v3 → v4: the untouched v3 default badge order moves PIN before CSV', () => {
  const result = SettingsStore.migrate({
    schemaVersion: 3,
    modules: {},
    global: { toolbarBadges: V3_DEFAULT_BADGES.map((key) => ({ key, enabled: key !== 'MULTI' })) }
  });
  assert.deepEqual(keysOf(result.global.toolbarBadges), V4_DEFAULT_BADGES);
  assert.equal(result.global.toolbarBadges.find((b) => b.key === 'MULTI').enabled, false, 'enabled flags kept');
});

test('migrate v3 → v4: a list healed by mergeWithDefaults (PIN/YEAR appended) counts as untouched', () => {
  const core = ['CHECKLIST', 'INSERTS', 'PARALLELS', 'FOR_SALE', 'MULTI', 'WANTLIST', 'CSV', 'HIERARCHY'];
  [['PIN', 'YEAR'], ['YEAR', 'PIN']].forEach((tail) => {
    const list = [...core, ...tail].map((key) => ({ key, enabled: key !== 'YEAR' }));
    const global = migrateToV4({ toolbarBadges: list });
    assert.deepEqual(keysOf(global.toolbarBadges), V4_DEFAULT_BADGES, `tail ${tail.join(',')}`);
    assert.equal(global.toolbarBadges.find((b) => b.key === 'YEAR').enabled, false, 'enabled flags kept');
  });

  // End to end: an eight-badge list from before PIN and YEAR existed.
  const result = SettingsStore.migrate({
    schemaVersion: 3,
    modules: {},
    global: { toolbarBadges: core.map((key) => ({ key, enabled: true })) }
  });
  assert.deepEqual(keysOf(result.global.toolbarBadges), V4_DEFAULT_BADGES);
});

test('migrate v3 → v4: a user-reordered badge list is left alone', () => {
  const custom = ['HIERARCHY', 'CSV', 'PIN', 'CHECKLIST', 'YEAR', 'INSERTS', 'PARALLELS', 'FOR_SALE', 'MULTI', 'WANTLIST'];
  const result = SettingsStore.migrate({
    schemaVersion: 3,
    modules: {},
    global: { toolbarBadges: custom.map((key) => ({ key, enabled: true })) }
  });
  assert.deepEqual(keysOf(result.global.toolbarBadges), custom);
});

test('migrate v3 → v4: built-in hotlinks still on the old default icon get the new one', () => {
  const result = SettingsStore.migrate({ schemaVersion: 3, modules: {}, global: { hotlinks: v3Hotlinks() } });
  assert.deepEqual(result.global.hotlinks.map((h) => h.icon), ['toTop', 'toBottom', 'search', 'calYear']);
});

test('migrate v3 → v4: a custom hotlink icon is kept', () => {
  const hotlinks = v3Hotlinks();
  hotlinks[0].icon = 'star';
  hotlinks[3].icon = 'pin';
  const stored = { schemaVersion: 3, modules: {}, global: { hotlinks } };
  const result = SettingsStore.migrate(stored);
  assert.deepEqual(result.global.hotlinks.map((h) => h.icon), ['star', 'toBottom', 'search', 'pin']);
  assert.equal(stored.global.hotlinks[1].icon, 'chevronDown', 'the stored input is not mutated');
});

test('migrate v4: a v4 config is not migrated again', () => {
  // A v4 user who deliberately went back to the old icons and order keeps them.
  const result = SettingsStore.migrate({
    schemaVersion: 4,
    modules: {},
    global: { hotlinks: v3Hotlinks(), toolbarBadges: V3_DEFAULT_BADGES.map((key) => ({ key, enabled: true })) }
  });
  assert.deepEqual(keysOf(result.global.toolbarBadges), V3_DEFAULT_BADGES);
  assert.equal(result.global.hotlinks[0].icon, 'chevronUp');
});

test('migrate v3 → v4: string-valued arrays from an XML import do not throw', () => {
  // configToXml stringifies arrays, so an XML import hands migrate() strings.
  const stored = {
    schemaVersion: 3,
    modules: {},
    global: { hotlinks: '[object Object],[object Object]', toolbarBadges: '[object Object]' }
  };
  assert.doesNotThrow(() => SettingsStore.migrate(stored));
  assert.doesNotThrow(() => xmlToConfig(configToXml({ ...SettingsStore.cloneDefaults(), schemaVersion: 3 })));
});

test('configToXml and xmlToConfig: list settings survive the round trip', () => {
  const original = SettingsStore.cloneDefaults();
  original.global.toolbarBadges.reverse();
  original.global.toolbarBadges[0].enabled = false;
  original.global.toolbarBadges[1].text = 'Mine & <yours>';
  original.global.setLinkBadges = original.global.setLinkBadges.slice(0, 3);
  original.global.hotlinks.push({
    id: 'custom_1', text: 'Docs', url: '/Help.cfm?a=1&b="2"', tooltip: 'Help',
    placement: original.global.hotlinks.length + 1, enabled: true, target: 'background', icon: 'mail'
  });

  const xml = configToXml(original);
  assert.ok(!xml.includes('[object Object]'), 'arrays must not be stringified');
  assert.match(xml, /<toolbarBadges type="json">/);

  const parsed = xmlToConfig(xml);
  assert.deepEqual(parsed.global.toolbarBadges, original.global.toolbarBadges);
  assert.deepEqual(parsed.global.hotlinks, original.global.hotlinks);
  // mergeWithDefaults appends badges missing from a list; the order the user chose stays first.
  assert.deepEqual(parsed.global.setLinkBadges.slice(0, 3), original.global.setLinkBadges);
});

test('configToXml and xmlToConfig: strings that look like numbers or booleans stay strings', () => {
  const original = SettingsStore.cloneDefaults();
  original.global.cardFormatterGoogleSheetId = '12345';
  original.global.cardFormatterTagSeparator = ' ';
  original.global.cardFormatterIgnoredTags = 'true';

  const parsed = xmlToConfig(configToXml(original));
  assert.equal(parsed.global.cardFormatterGoogleSheetId, '12345');
  assert.equal(parsed.global.cardFormatterTagSeparator, ' ');
  assert.equal(parsed.global.cardFormatterIgnoredTags, 'true');
  assert.equal(parsed.global.toastDurationMs, original.global.toastDurationMs);
  assert.equal(typeof parsed.global.toastDurationMs, 'number');
});

test('xmlToConfig: an untyped file with stringified lists falls back to the default lists', () => {
  const legacy = '<?xml version="1.0"?><sctoolkit-settings schemaVersion="4"><global>' +
    '<theme>dark</theme><toolbarBadges>[object Object],[object Object]</toolbarBadges>' +
    '<hotlinks>[object Object]</hotlinks></global><modules></modules></sctoolkit-settings>';
  const parsed = xmlToConfig(legacy);
  assert.equal(parsed.global.theme, 'dark');
  assert.deepEqual(parsed.global.toolbarBadges, DEFAULT_CONFIG.global.toolbarBadges);
  assert.deepEqual(parsed.global.hotlinks, DEFAULT_CONFIG.global.hotlinks);
});
