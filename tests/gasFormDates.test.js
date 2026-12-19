import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStoredDate, plusTwelveMonths, storedToday, toDateInputValue, toStoredDate,
} from '../src/portal/gasForms/dates.js';

/**
 * The format the app stores dates in.
 *
 * "18/12/2026". Getting this wrong is not cosmetic: new Date('18/12/2026') is
 * Invalid Date, because JavaScript reads a slashed date as American — which
 * is exactly why copying an 8 December service record produced a certificate
 * dated the day it was copied.
 */

test('a UK date parses as a UK date, not an American one', () => {
  const d = parseStoredDate('08/12/2026');
  assert.equal(d.getDate(), 8);
  assert.equal(d.getMonth(), 11, 'December');
  assert.equal(d.getFullYear(), 2026);
});

test('the eighteenth month does not quietly become Invalid Date', () => {
  // The bug, in one line.
  assert.ok(Number.isNaN(new Date('18/12/2026').getTime()), 'this is what JS does');
  const d = parseStoredDate('18/12/2026');
  assert.equal(d.getDate(), 18);
  assert.equal(d.getMonth(), 11);
});

test('an impossible date is rejected rather than rolled forward', () => {
  assert.equal(parseStoredDate('31/02/2026'), null);
});

test('ISO is understood too, since that is what the date input speaks', () => {
  const d = parseStoredDate('2026-12-08');
  assert.equal(d.getDate(), 8);
  assert.equal(d.getMonth(), 11);
});

test('nothing in, null out — never Invalid Date', () => {
  for (const value of ['', null, undefined, 'soon', 'tuesday']) {
    assert.equal(parseStoredDate(value), null, String(value));
  }
});

// ─── Across the form boundary ───────────────────────────────────

test('the stored date fills a date input', () => {
  assert.equal(toDateInputValue('08/12/2026'), '2026-12-08');
  assert.equal(toDateInputValue('2026-12-08'), '2026-12-08');
  assert.equal(toDateInputValue(''), '');
});

test('what the input gives back is stored the way the app stores it', () => {
  // Otherwise a web certificate prints 2026-12-08 where a phone one prints
  // 08/12/2026, and the app's picker cannot read it back.
  assert.equal(toStoredDate('2026-12-08'), '08/12/2026');
  assert.equal(toStoredDate('08/12/2026'), '08/12/2026', 'already stored, unchanged');
});

test('a date survives the round trip unchanged', () => {
  for (const stored of ['01/01/2026', '08/12/2026', '29/02/2028', '31/12/2027']) {
    assert.equal(toStoredDate(toDateInputValue(stored)), stored, stored);
  }
});

test('single-digit days and months are padded, as en-GB pads them', () => {
  assert.equal(toStoredDate('2026-01-05'), '05/01/2026');
});

// ─── The renewal ────────────────────────────────────────────────

test('twelve months on, in the stored format', () => {
  assert.equal(plusTwelveMonths('08/12/2026'), '08/12/2027');
  assert.equal(plusTwelveMonths('2026-12-08'), '08/12/2027');
});

test('a renewal from an unreadable date is blank, not a wrong date', () => {
  assert.equal(plusTwelveMonths('nonsense'), '');
  assert.equal(plusTwelveMonths(''), '');
});

test('today is stored the same way', () => {
  assert.equal(storedToday(new Date(2026, 11, 19)), '19/12/2026');
});

test('the expiry column is the renewal date, read as a UK date', () => {
  // It drives the renewal reminders. new Date('08/12/2027') is 11 August —
  // four months early, and nobody would notice until a reminder went out.
  const d = parseStoredDate('08/12/2027');
  assert.equal(d.getMonth(), 11, 'December');
  assert.equal(d.getDate(), 8);
});
