import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGasDocumentRow, buildGasDocumentUpdate, buildLockedPayload,
  customerSnapshotFrom, expiryDateFrom,
} from '../src/portal/gasForms/save.js';

/**
 * The row the portal writes has to be the row the app writes.
 *
 * A certificate created on a laptop is opened, emailed and renewed on a phone.
 * If the shape differs the app does not error — it renders a blank document,
 * or loses the row off a filtered list, which is discovered by a landlord.
 */
const base = {
  kind: 'cp12',
  documentType: 'gas_safety_certificate',
  payload: { kind: 'cp12', version: 1, pdfData: { landlordName: 'A Patel' } },
  companyId: 'co-1',
  userId: 'user-1',
  certRef: 'REF-0042',
  expiryDate: '2027-12-18T00:00:00.000Z',
  label: 'Gas Safety Certificate',
  now: new Date('2026-12-18T10:30:00.000Z'),
};

test('the row carries every column the app writes', () => {
  const row = buildGasDocumentRow(base);
  const expected = [
    'company_id', 'user_id', 'type', 'number', 'reference', 'date', 'expiry_date',
    'status', 'job_id', 'customer_id', 'customer_snapshot', 'items', 'subtotal',
    'discount_percent', 'total', 'notes', 'payment_info',
  ];
  assert.deepEqual(Object.keys(row).sort(), expected.sort());
});

test('a certificate is Sent, has no money on it, and keeps its payload as text', () => {
  const row = buildGasDocumentRow(base);
  assert.equal(row.status, 'Sent');
  assert.equal(row.total, 0);
  assert.equal(row.subtotal, 0);
  assert.deepEqual(row.items, []);
  // The column is text in the app and parsed with JSON.parse on the way out.
  assert.equal(typeof row.payment_info, 'string');
  assert.deepEqual(JSON.parse(row.payment_info), base.payload);
});

test('the note names the form, as the app does', () => {
  assert.equal(buildGasDocumentRow(base).notes, 'Gas Safety Certificate (locked snapshot)');
});

test('it refuses to write a certificate missing what identifies it', () => {
  assert.throws(() => buildGasDocumentRow({ ...base, companyId: '' }), /company/i);
  assert.throws(() => buildGasDocumentRow({ ...base, userId: '' }), /engineer/i);
  assert.throws(() => buildGasDocumentRow({ ...base, certRef: '' }), /reference/i);
});

test('a missing expiry is null, not an empty string', () => {
  assert.equal(buildGasDocumentRow({ ...base, expiryDate: '' }).expiry_date, null);
});

// ─── Editing ────────────────────────────────────────────────────

test('editing never moves the reference, the number or the issue date', () => {
  // A correction is not a reissue. The certificate was handed over under that
  // reference on that date.
  const update = buildGasDocumentUpdate({ payload: base.payload, expiryDate: '2028-01-01' });
  assert.ok(!('reference' in update));
  assert.ok(!('number' in update));
  assert.ok(!('date' in update));
  assert.ok(!('type' in update));
  assert.ok(!('status' in update));
});

test('editing leaves out what it was not asked to change', () => {
  const update = buildGasDocumentUpdate({ payload: base.payload });
  assert.deepEqual(Object.keys(update), ['payment_info']);
});

// ─── Landlord and property stay apart ───────────────────────────

test('the snapshot takes the landlord, never the property', () => {
  const snapshot = customerSnapshotFrom('cp12', {
    landlordName: 'A Patel',
    landlordAddress: '9 High Street, Leeds',
    landlordEmail: 'a@example.com',
    propertyAddress: '22 Brickfields Road, Worcester',
  });

  assert.equal(snapshot.name, 'A Patel');
  assert.equal(snapshot.address, '9 High Street, Leeds');
  assert.notEqual(snapshot.address, '22 Brickfields Road, Worcester');
});

test('a service record snapshots its customer', () => {
  const snapshot = customerSnapshotFrom('service_record', {
    customerName: 'Mrs Okafor',
    customerAddress: '2 Elm Road',
    propertyAddress: '2 Elm Road',
  });
  assert.equal(snapshot.name, 'Mrs Okafor');
  assert.equal(snapshot.address, '2 Elm Road');
});

// ─── Expiry ─────────────────────────────────────────────────────

test('the expiry comes from the form\'s own renewal date, read as a UK date', () => {
  // The payload holds dd/mm/yyyy. Read as American, "08/12/2027" becomes the
  // eleventh of August — four months early on a renewal reminder.
  const cp12 = new Date(expiryDateFrom('cp12', { nextDueDate: '18/12/2027' }));
  assert.equal(cp12.getDate(), 18);
  assert.equal(cp12.getMonth(), 11, 'December');

  const sr = new Date(expiryDateFrom('service_record', { nextInspectionDate: '01/06/2027' }));
  assert.equal(sr.getDate(), 1);
  assert.equal(sr.getMonth(), 5, 'June — not the first of June read as January');

  // ISO still works, since that is what older rows and the date input use.
  const iso = new Date(expiryDateFrom('cp12', { nextDueDate: '2027-12-18' }));
  assert.equal(iso.getDate(), 18);
  assert.equal(iso.getMonth(), 11);
});

test('an unset or unparseable renewal date is null, not Invalid Date', () => {
  assert.equal(expiryDateFrom('cp12', {}), null);
  assert.equal(expiryDateFrom('cp12', { nextDueDate: 'soon' }), null);
});

// ─── The payload wrapper ────────────────────────────────────────

test('the locked payload is the shape the templates read', () => {
  const payload = buildLockedPayload({
    kind: 'cp12',
    pdfData: { landlordName: 'A Patel' },
    company: { name: 'Blue Flame' },
    engineer: { name: 'R Khan' },
    savedAt: new Date('2026-12-18T10:30:00.000Z'),
  });

  assert.equal(payload.kind, 'cp12');
  assert.equal(payload.version, 1);
  assert.equal(payload.savedAt, '2026-12-18T10:30:00.000Z');
  assert.ok(payload.pdfData);
  assert.ok(payload.company);
  assert.ok(payload.engineer);
});

// ─── Only the two forms this screen understands ─────────────────

test('a certificate is typed as its own kind, not a synonym', async () => {
  // documents.type is what documentKind() matches against GAS_FORM_KINDS. A
  // certificate saved under any other string stops reading as a gas form:
  // it drops off the filtered list and the app cannot find it. The app writes
  // type: 'cp12' and type: 'service_record'.
  const { FORM_KINDS } = await import('../src/portal/gasForms/defaults.js');
  const { GAS_FORM_KINDS } = await import('../src/portal/lib/documents.js');

  for (const config of Object.values(FORM_KINDS)) {
    assert.equal(config.documentType, config.kind,
                 `${config.kind} writes documents.type as "${config.documentType}"`);
    assert.ok(GAS_FORM_KINDS.has(config.documentType),
              `"${config.documentType}" is not recognised as a gas form`);
  }
});

test('the web form admits only the two kinds it knows the questions for', async () => {
  const { isEditableKind, ALL_GAS_KINDS } = await import('../src/portal/gasForms/defaults.js');

  assert.equal(isEditableKind('cp12'), true);
  assert.equal(isEditableKind('service_record'), true);

  // The other five are single-appliance forms with their own field sets.
  // Opening one in the CP12 form would ask the wrong questions and save a
  // mangled payload over a real certificate.
  for (const kind of ['commissioning', 'decommissioning', 'warning_notice',
                      'breakdown_report', 'installation_cert']) {
    assert.equal(isEditableKind(kind), false, `${kind} must not be editable here`);
    assert.ok(ALL_GAS_KINDS[kind], `${kind} needs a name for the refusal message`);
  }
});

test('every gas form the app makes has a name to refuse by', async () => {
  const { ALL_GAS_KINDS } = await import('../src/portal/gasForms/defaults.js');
  const { GAS_FORM_KINDS } = await import('../src/portal/lib/documents.js');

  for (const kind of GAS_FORM_KINDS) {
    assert.ok(ALL_GAS_KINDS[kind], `${kind} would be refused as "That certificate"`);
  }
});
