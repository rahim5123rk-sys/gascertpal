import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  INVOICE_STATUSES,
  JOB_STATUSES,
  QUOTE_STATUSES,
  isKnownStatus,
  statusLabel,
  statusTone,
  statusesFor,
} from '../src/portal/lib/statuses.js';

/**
 * The portal must store the values the app recognises.
 *
 * The app does not display a status as itself — the job screen looks it up in
 * STATUS_CONFIG keyed by the stored value, and an unrecognised key falls
 * through to `pending`. So a job this web form marked "Completed" showed as
 * "Pending" on the engineer's phone. The value and the label are different
 * things, and conflating them is the bug.
 */

// Mirrors STATUS_CONFIG in app/(app)/(tabs)/jobs/[id]/index.tsx.
const APP_JOB_KEYS = ['pending', 'in_progress', 'complete', 'paid', 'cancelled'];
// Mirrors INVOICE_STATUSES / QUOTE_STATUSES in the app's document screen.
const APP_INVOICE = ['Draft', 'Sent', 'Unpaid', 'Paid', 'Overdue'];
const APP_QUOTE = ['Draft', 'Sent', 'Accepted', 'Declined'];

test('job status values are exactly the app’s keys', () => {
  assert.deepEqual(JOB_STATUSES.map(s => s.value), APP_JOB_KEYS);
});

test('no job status is title-cased, which is what broke it', () => {
  for (const {value} of JOB_STATUSES) {
    assert.equal(value, value.toLowerCase(), `${value} must be lowercase`);
    assert.ok(!value.includes(' '), `${value} must use an underscore, not a space`);
  }
});

test('invoice and quote values match the app exactly', () => {
  assert.deepEqual(INVOICE_STATUSES.map(s => s.value), APP_INVOICE);
  assert.deepEqual(QUOTE_STATUSES.map(s => s.value), APP_QUOTE);
});

test('a quote cannot be marked Paid, and an invoice cannot be Accepted', () => {
  // Different workflows; offering the wrong one invites a meaningless state.
  assert.ok(!QUOTE_STATUSES.some(s => s.value === 'Paid'));
  assert.ok(!INVOICE_STATUSES.some(s => s.value === 'Accepted'));
});

test('certificates offer nothing, because their status is set at signing', () => {
  for (const kind of ['cp12', 'service_record', 'warning_notice', undefined, '']) {
    assert.deepEqual(statusesFor(kind), [], `${kind} should have no editable statuses`);
  }
  assert.equal(statusesFor('invoice').length, 5);
  assert.equal(statusesFor('quote').length, 4);
});

// ─── Labels ─────────────────────────────────────────────────────

test('stored keys get readable labels', () => {
  assert.equal(statusLabel('in_progress'), 'In Progress');
  assert.equal(statusLabel('complete'), 'Complete');
  assert.equal(statusLabel('Unpaid', 'invoice'), 'Unpaid');
});

test('older rows written in another case still read correctly', () => {
  // Jobs were written as both "pending" and "Pending" over the app's life.
  assert.equal(statusLabel('Pending'), 'Pending');
  assert.equal(statusLabel('PENDING'), 'Pending');
  assert.equal(statusLabel('In Progress'), 'In Progress');
});

test('an unknown value is shown rather than hidden', () => {
  // Seeing something odd in the column is more useful than a dash.
  assert.equal(statusLabel('awaiting_parts'), 'Awaiting Parts');
  assert.equal(statusLabel('Quote'), 'Quote');
});

test('an empty status is a dash, not the word undefined', () => {
  for (const value of ['', '   ', null, undefined]) {
    assert.equal(statusLabel(value), '—');
  }
});

// ─── Tone ───────────────────────────────────────────────────────

test('settled statuses read as settled whatever they are called', () => {
  for (const value of ['paid', 'Paid', 'complete', 'Completed', 'Accepted']) {
    assert.equal(statusTone(value), 'good', `${value} should read as settled`);
  }
});

test('problem statuses read as problems', () => {
  for (const value of ['Overdue', 'Declined', 'cancelled']) {
    assert.equal(statusTone(value), 'bad', `${value} should read as a problem`);
  }
});

test('in-flight statuses are distinct from idle ones', () => {
  assert.equal(statusTone('in_progress'), 'active');
  assert.equal(statusTone('Sent'), 'active');
  assert.equal(statusTone('pending'), 'quiet');
  assert.equal(statusTone('Draft'), 'quiet');
  assert.equal(statusTone(''), 'quiet');
});

// ─── isKnownStatus ──────────────────────────────────────────────

test('isKnownStatus is case tolerant but kind specific', () => {
  assert.equal(isKnownStatus('paid', 'invoice'), true);
  assert.equal(isKnownStatus('PAID', 'invoice'), true);
  assert.equal(isKnownStatus('Accepted', 'invoice'), false, 'accepted is a quote status');
  assert.equal(isKnownStatus('anything', 'cp12'), false);
});

// ─── Wiring ─────────────────────────────────────────────────────

test('the job form writes values from this module, not its own list', () => {
  const form = readFileSync(
    new URL('../src/portal/pages/CreateJob.jsx', import.meta.url).pathname,
    'utf8',
  );
  assert.match(form, /JOB_STATUSES/);
  assert.ok(
    !/const STATUSES = \[/.test(form),
    'the invented status list must not come back',
  );
});
