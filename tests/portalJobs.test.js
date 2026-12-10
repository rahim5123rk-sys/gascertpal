import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * Guards on the job form that a build cannot catch.
 *
 * CreateJob.jsx is a component, so there is nothing importable to call — but
 * the three things most likely to break it silently are all visible in the
 * source, and each one has already gone wrong once in this codebase:
 *
 *  1. The reference prefix. A JOB- prefix here and JR- on the phone gives one
 *     company two numbering series, and nobody notices until a customer asks
 *     why they have two job 7s.
 *  2. scheduled_date as epoch milliseconds. Writing an ISO string produced
 *     "invalid input syntax for type bigint" on the diary.
 *  3. The customer snapshot's billing fields. Writing the site address into
 *     the billing keys corrupted customer records app-wide.
 */
const source = readFileSync(
  new URL('../src/portal/pages/CreateJob.jsx', import.meta.url),
  'utf8',
);

test('job references use the app’s JR- prefix and counter', () => {
  assert.match(source, /`JR-\$\{String\(number\)\.padStart\(4, '0'\)\}`/);
  assert.match(source, /settings\?\.nextJobNumber/);
});

test('the unused JOB- rpc is not called', () => {
  // get_next_job_reference exists in the schema but nothing calls it and it
  // emits a different prefix off a different counter. Calling it is the bug.
  // The name appears in a comment explaining why; what must not appear is a
  // call to it.
  assert.ok(
    !/\.rpc\(\s*['"`]get_next_job_reference/.test(source),
    'CreateJob must not call get_next_job_reference — it would start a second numbering series',
  );
});

test('scheduled_date is written as epoch milliseconds', () => {
  assert.match(source, /scheduled_date: when\.getTime\(\)/);
  assert.ok(
    !/scheduled_date:\s*(when\.toISOString|date\b)/.test(source),
    'scheduled_date is a bigint column; an ISO string fails the insert',
  );
});

test('the counter advances only after the job row exists', () => {
  const insertAt = source.indexOf('.insert(payload)');
  const bumpAt = source.indexOf('await advanceJobNumber(');
  assert.ok(insertAt > -1 && bumpAt > -1);
  assert.ok(bumpAt > insertAt, 'the number must be burned only once the job is saved');
});

test('the counter never moves backwards', () => {
  assert.match(source, /Math\.max\(Number\(settings\.nextJobNumber\) \|\| 1, usedNumber \+ 1\)/);
});

test('the snapshot carries billing fields, not just the site address', () => {
  for (const key of ['billing_address_line_1', 'billing_city', 'billing_postal_code']) {
    assert.ok(source.includes(key), `snapshot is missing ${key}`);
  }
});

test('assignees go through resolveAssignees, not rebuilt inline', () => {
  // The inline `assignedTo ? [assignedTo] : [profile.id]` this replaced was
  // correct for a new job and lost the rest of a team on an edit. The rules
  // now live in src/portal/lib/jobs.js and are unit-tested in
  // portalEditing.test.js; what matters here is that the screen uses them.
  assert.match(source, /assigned_to: resolveAssignees\(\{/);
  assert.match(source, /fallback: profile\.id/, 'the booker is still the fallback');
  assert.ok(
    !/assigned_to: assignedTo \?/.test(source),
    'the inline rebuild must not come back',
  );
});
