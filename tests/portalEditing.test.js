import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolveAssignees } from '../src/portal/lib/jobs.js';

/**
 * What a web edit must not destroy.
 *
 * Both editors write a whole payload, so any column the web form cannot
 * represent gets overwritten with whatever the form invents for it. Three of
 * those were silently losing data the moment someone fixed a typo.
 */

// ─── Assignees ──────────────────────────────────────────────────

test('an unchanged selection keeps the whole team', () => {
  // The dropdown shows one worker; the column holds several. Rebuilding from
  // the dropdown unassigned everyone but the first.
  const original = ['worker-1', 'worker-2', 'worker-3'];
  assert.deepEqual(
    resolveAssignees({selected: 'worker-1', original, fallback: 'me'}),
    original,
  );
});

test('a changed selection replaces the team', () => {
  assert.deepEqual(
    resolveAssignees({selected: 'worker-9', original: ['worker-1', 'worker-2'], fallback: 'me'}),
    ['worker-9'],
  );
});

test('clearing the selection keeps whoever was already on the job', () => {
  // Safer than emptying it: an unassigned job appears on nobody's list.
  assert.deepEqual(
    resolveAssignees({selected: '', original: ['worker-1', 'worker-2'], fallback: 'me'}),
    ['worker-1', 'worker-2'],
  );
});

test('a new job with nobody chosen goes to whoever is booking', () => {
  assert.deepEqual(resolveAssignees({selected: '', original: null, fallback: 'me'}), ['me']);
});

test('a new job with a worker chosen goes to that worker', () => {
  assert.deepEqual(resolveAssignees({selected: 'worker-1', original: null, fallback: 'me'}), ['worker-1']);
});

test('nulls inside the stored array are dropped, not written back', () => {
  assert.deepEqual(
    resolveAssignees({selected: 'worker-1', original: ['worker-1', null, undefined], fallback: 'me'}),
    ['worker-1'],
  );
});

test('a job with no assignees and no booker yields an empty array, never null', () => {
  // The column is an array; null would fail the insert.
  assert.deepEqual(resolveAssignees({selected: '', original: [], fallback: ''}), []);
});

// ─── The invoice editor ─────────────────────────────────────────

const createDocument = readFileSync(
  new URL('../src/portal/pages/CreateDocument.jsx', import.meta.url),
  'utf8',
);

test('an edit keeps the job link', () => {
  // job_id: null was hardcoded, so editing an invoice raised from a job or a
  // certificate detached it.
  assert.match(createDocument, /job_id: isEditing \? existingJobId : null/);
  assert.match(createDocument, /job_id, job_address/, 'both must be selected when loading');
});

test('an edit keeps the property address', () => {
  // The web form has no site-address fields, so it wrote a billing mirror —
  // overwriting a real property address with the landlord's.
  assert.match(createDocument, /job_address: isEditing && existingJobAddress !== undefined/);
});

test('an edit keeps the reference and the status', () => {
  assert.match(createDocument, /status: isEditing \? \(status \?\? originalStatus\) : status/);
  assert.match(createDocument, /if \(!isEditing\) \{/, 'a new reference is reserved only for new documents');
});

test('an edit updates rather than inserting', () => {
  assert.match(createDocument, /\.update\(payload\)\.eq\('id', editId\)/);
});

// ─── Reachability ───────────────────────────────────────────────
//
// Both editors existed before this and were reachable only by opening a record
// first, which is why they read as missing.

test('both lists offer an explicit Edit action', () => {
  const jobs = readFileSync(new URL('../src/portal/pages/Jobs.jsx', import.meta.url), 'utf8');
  const docs = readFileSync(new URL('../src/portal/pages/DocumentList.jsx', import.meta.url), 'utf8');
  assert.match(jobs, /to=\{`\/app\/jobs\/\$\{job\.id\}\/edit`\}/);
  assert.match(docs, /to=\{`\/app\/edit\/\$\{doc\.id\}`\}/);
});

test('certificates get no Edit action', () => {
  // The portal has no form builders, so an Edit on a gas form would open a
  // screen that cannot represent it.
  const docs = readFileSync(new URL('../src/portal/pages/DocumentList.jsx', import.meta.url), 'utf8');
  const editBlock = docs.slice(docs.indexOf('/app/edit/') - 400, docs.indexOf('/app/edit/'));
  assert.match(editBlock, /isBilling &&/, 'the Edit action must be behind isBilling');
});
