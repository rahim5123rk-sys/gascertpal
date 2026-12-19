import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import {
  CP12_APPLIANCE_SECTIONS, CP12_FINAL_SECTIONS,
  SERVICE_APPLIANCE_IDENTIFICATION, SERVICE_APPLIANCE_READINGS,
  SERVICE_APPLIANCE_OUTCOME, SERVICE_FINAL_SECTIONS,
  componentChecksFor, safetyTestsFor, APPLIANCE_CATEGORIES,
} from '../src/portal/gasForms/schema.js';
import { EMPTY_APPLIANCE, EMPTY_FINAL_CHECKS } from '../src/portal/appTemplate/types/cp12.ts';
import { EMPTY_SERVICE_APPLIANCE, EMPTY_SERVICE_FINAL_INFO } from '../src/portal/appTemplate/types/serviceRecord.ts';

/**
 * Every field in the payload has an input on the screen.
 *
 * A missing input is invisible: the form saves without complaint and the
 * certificate simply carries a blank where a reading belongs. Nobody notices
 * until a landlord or an inspector does. So the schema is walked against the
 * app's own type defaults — the single source of truth for what a payload
 * contains — and anything unreachable fails here.
 */

const keysOf = (fields) => fields.map(f => f.key ?? f.unitKey).filter(Boolean);
const allKeys = (fields) =>
  fields.flatMap(f => (f.unitKey ? [f.key, f.unitKey] : [f.key])).filter(Boolean);

// ─── CP12 ───────────────────────────────────────────────────────

test('every CP12 appliance field can be filled in on the portal', () => {
  const covered = new Set(allKeys(CP12_APPLIANCE_SECTIONS.flatMap(s => s.fields)));
  const expected = Object.keys(EMPTY_APPLIANCE);

  const missing = expected.filter(k => !covered.has(k));
  assert.deepEqual(missing, [], `no input for: ${missing.join(', ')}`);
});

test('the CP12 schema invents no field the payload has no room for', () => {
  const expected = new Set([...Object.keys(EMPTY_APPLIANCE), 'id']);
  for (const key of allKeys(CP12_APPLIANCE_SECTIONS.flatMap(s => s.fields))) {
    assert.ok(expected.has(key), `${key} is on the form but not in CP12Appliance`);
  }
});

test('every CP12 final check can be filled in', () => {
  const covered = new Set(keysOf(CP12_FINAL_SECTIONS.flatMap(s => s.fields)));
  const missing = Object.keys(EMPTY_FINAL_CHECKS).filter(k => !covered.has(k));
  assert.deepEqual(missing, [], `no input for: ${missing.join(', ')}`);
});

// ─── Service record ─────────────────────────────────────────────

test('every service appliance field is reachable for some category', () => {
  // The component checks are conditional, so coverage is the union across
  // every category an engineer can pick.
  const covered = new Set([
    ...allKeys(SERVICE_APPLIANCE_IDENTIFICATION),
    ...allKeys(SERVICE_APPLIANCE_READINGS),
    ...allKeys(SERVICE_APPLIANCE_OUTCOME),
    ...APPLIANCE_CATEGORIES.flatMap(c => [
      ...allKeys(componentChecksFor(c)),
      ...allKeys(safetyTestsFor(c)),
    ]),
    'fgaLow', 'fgaHigh',  // rendered as a pair of grouped readings
  ]);

  const missing = Object.keys(EMPTY_SERVICE_APPLIANCE).filter(k => !covered.has(k));
  assert.deepEqual(missing, [], `no input for: ${missing.join(', ')}`);
});

test('every service record final field can be filled in', () => {
  const covered = new Set(keysOf(SERVICE_FINAL_SECTIONS.flatMap(s => s.fields)));
  const missing = Object.keys(EMPTY_SERVICE_FINAL_INFO).filter(k => !covered.has(k));
  assert.deepEqual(missing, [], `no input for: ${missing.join(', ')}`);
});

// ─── The conditional checks match the app's ─────────────────────

test('a cooker is not asked about its heat exchanger', () => {
  const hob = keysOf(componentChecksFor('Hob'));
  assert.ok(!hob.includes('heatExchangerChecked'));
  assert.ok(!hob.includes('condenseTrapCleaned'));
  assert.ok(hob.includes('sparkGeneratorChecked'));
});

test('a hob is not asked for a spillage test, having no flue', () => {
  const hob = keysOf(safetyTestsFor('Hob'));
  assert.ok(!hob.includes('spillageTest'));
  assert.ok(!hob.includes('flueFlowTest'));

  const boiler = keysOf(safetyTestsFor('Boiler'));
  assert.ok(boiler.includes('spillageTest'));
  assert.ok(boiler.includes('flueFlowTest'));
});

test('a boiler gets the full set', () => {
  const boiler = keysOf(componentChecksFor('Boiler'));
  for (const key of ['heatExchangerChecked', 'condenseTrapCleaned', 'fanChecked',
                     'pcbChecked', 'thermistorChecked', 'pumpChecked']) {
    assert.ok(boiler.includes(key), `a boiler should be asked about ${key}`);
  }
});

// ─── Shape of the schema itself ─────────────────────────────────

test('every field has a label and a type the form knows how to render', () => {
  const RENDERABLE = new Set(['text', 'choice', 'select', 'fga', 'notes', 'date', 'measure']);
  const everything = [
    ...CP12_APPLIANCE_SECTIONS.flatMap(s => s.fields),
    ...CP12_FINAL_SECTIONS.flatMap(s => s.fields),
    ...SERVICE_APPLIANCE_IDENTIFICATION,
    ...SERVICE_APPLIANCE_READINGS,
    ...SERVICE_APPLIANCE_OUTCOME,
    ...SERVICE_FINAL_SECTIONS.flatMap(s => s.fields),
    ...APPLIANCE_CATEGORIES.flatMap(c => [...componentChecksFor(c), ...safetyTestsFor(c)]),
  ];

  for (const field of everything) {
    assert.ok(field.label, `${field.key} has no label`);
    assert.ok(RENDERABLE.has(field.type), `${field.key} has unrenderable type "${field.type}"`);
    if (field.type === 'choice' || field.type === 'select') {
      assert.ok(Array.isArray(field.options) && field.options.length > 0,
                `${field.key} is a choice with no options`);
    }
  }
});

test('no two fields in one section share a key', () => {
  for (const section of [...CP12_APPLIANCE_SECTIONS, ...CP12_FINAL_SECTIONS, ...SERVICE_FINAL_SECTIONS]) {
    const keys = keysOf(section.fields);
    assert.equal(new Set(keys).size, keys.length, `duplicate key in "${section.title}"`);
  }
});

// ─── N/A where the app offers it ────────────────────────────────

test('the FGA readings carry an N/A toggle, as they do in the app', async () => {
  // The app shows one beside CO, CO₂ and Ratio on the CP12 and the service
  // record, and hides it on commissioning and installation where a reading
  // is always expected. The portal has only the first two forms, so it is on.
  const source = await readFile(
    new URL('../src/portal/gasForms/Fields.jsx', import.meta.url), 'utf8');

  assert.match(source, /showNA = true/, 'the toggle is on by default');
  assert.match(source, /reading\[key\] === 'N\/A' \? '' : 'N\/A'/,
               'pressing it toggles rather than only setting');
  assert.match(source, /disabled=\{na\}/, 'an N/A reading is not also typed into');
});

test('every FGA field in the schema gets the toggle', () => {
  const fga = [
    ...CP12_APPLIANCE_SECTIONS.flatMap(s => s.fields),
  ].filter(f => f.type === 'fga');

  assert.ok(fga.length >= 2, 'low and high fire');
  for (const field of fga) {
    assert.notEqual(field.showNA, false, `${field.key} should offer N/A`);
  }
});
