import test from 'node:test';
import assert from 'node:assert/strict';

import {
  PACING_KEYS,
  PACING_PRESETS,
  SETTINGS_GROUPS,
  SETTINGS_SECTIONS,
  TOAST_DURATION_STEPS_MS,
  detectPacingPreset,
  firstCustomPacingKey,
} from '../src/ui/settingsSections.js';
import { GLOBAL_SECTIONS, SettingsUI } from '../src/ui/settings.js';
import { DEFAULT_CONFIG } from '../src/core/config.js';

const fieldSpec = (key) => GLOBAL_SECTIONS.flatMap((g) => g.fields).find((f) => f.key === key);

test('SETTINGS_SECTIONS: thirteen sections with unique ids in known groups', () => {
  const ids = SETTINGS_SECTIONS.map((s) => s.id);
  assert.equal(ids.length, 13);
  assert.equal(new Set(ids).size, ids.length);
  const groups = new Set(SETTINGS_GROUPS.map((g) => g.id));
  SETTINGS_SECTIONS.forEach((s) => assert.ok(groups.has(s.group), `${s.id} has unknown group ${s.group}`));
});

test('SETTINGS_SECTIONS: every builder exists on SettingsUI', () => {
  SETTINGS_SECTIONS.forEach((s) => {
    assert.equal(typeof SettingsUI[s.builder], 'function', `${s.id} names missing builder ${s.builder}`);
  });
});

test('SETTINGS_SECTIONS: every owned key exists in DEFAULT_CONFIG.global', () => {
  SETTINGS_SECTIONS.forEach((s) => {
    (s.keys || []).forEach((key) => {
      assert.ok(key in DEFAULT_CONFIG.global, `${s.id} owns unknown key ${key}`);
    });
  });
});

test('GLOBAL_SECTIONS: every field names a section that exists and applies live or on reload', () => {
  const ids = new Set(SETTINGS_SECTIONS.map((s) => s.id));
  const fields = GLOBAL_SECTIONS.flatMap((g) => g.fields);
  assert.equal(fields.length, 28);
  fields.forEach((f) => {
    assert.ok(ids.has(f.section), `${f.key} names unknown section ${f.section}`);
    assert.ok(['live', 'reload'].includes(f.applies), `${f.key} has applies ${f.applies}`);
    assert.ok(f.key in DEFAULT_CONFIG.global, `${f.key} missing from DEFAULT_CONFIG.global`);
  });
});

test('PACING_PRESETS: every value is inside its slider range and on its step', () => {
  Object.entries(PACING_PRESETS).forEach(([name, values]) => {
    PACING_KEYS.forEach((key) => {
      const spec = fieldSpec(key);
      const v = values[key];
      assert.ok(v >= spec.min && v <= spec.max, `${name}.${key}=${v} outside ${spec.min}-${spec.max}`);
      assert.equal((v - spec.min) % spec.step, 0, `${name}.${key}=${v} off step ${spec.step}`);
    });
    assert.ok(values.exportHierarchyMinDelayMs <= values.exportHierarchyMaxDelayMs, `${name} min > max`);
  });
});

test('PACING_PRESETS: Balanced equals the shipped defaults', () => {
  assert.equal(detectPacingPreset(DEFAULT_CONFIG.global), 'balanced');
});

test('detectPacingPreset: each preset is detected, anything else is custom', () => {
  Object.entries(PACING_PRESETS).forEach(([name, values]) => {
    assert.equal(detectPacingPreset({ ...values }), name);
    assert.equal(firstCustomPacingKey({ ...values }), null);
  });
  const custom = { ...PACING_PRESETS.balanced, exportJitterMaxMs: 1234 };
  assert.equal(detectPacingPreset(custom), 'custom');
  assert.equal(firstCustomPacingKey(custom), 'exportJitterMaxMs');
});

test('firstCustomPacingKey: values that each match some preset but mix presets name the first that differs from Balanced', () => {
  const mixed = { ...PACING_PRESETS.balanced, exportHierarchyMaxDelayMs: PACING_PRESETS.polite.exportHierarchyMaxDelayMs };
  assert.equal(detectPacingPreset(mixed), 'custom');
  assert.equal(firstCustomPacingKey(mixed), 'exportHierarchyMaxDelayMs');
});

test('TOAST_DURATION_STEPS_MS: every step is inside the toast duration range', () => {
  const spec = fieldSpec('toastDurationMs');
  TOAST_DURATION_STEPS_MS.forEach((ms) => {
    assert.ok(ms >= spec.min && ms <= spec.max, `${ms} outside ${spec.min}-${spec.max}`);
  });
  assert.ok(TOAST_DURATION_STEPS_MS.includes(DEFAULT_CONFIG.global.toastDurationMs), 'default duration is a step');
});
