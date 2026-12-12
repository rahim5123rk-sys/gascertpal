// Settings, and where each one actually lives.
//
// Four different storage shapes sit behind one screen in the app, and getting
// them wrong is destructive rather than merely wrong:
//
//   companies.<column>                        name, address, email, phone
//   companies.settings.<key>                  invoiceTerms, invoiceNotes,
//                                             reminderDaysBefore,
//                                             ccEngineerOnEmails
//   companies.settings.userDetailsById[uid]   gasSafeRegisterNumber,
//                                             gasLicenceNumber, oftecNumber
//   profiles.<column>                         display_name
//
// `companies.settings` is one shared jsonb blob. It also holds nextJobNumber —
// the live job-reference counter — and the Gas Safe details of every engineer
// in the company, keyed by user id. So writing `{settings: {invoiceTerms: …}}`
// would delete the job counter and every colleague's registration number in a
// single update, with nothing to indicate it. Every write here is a merge over
// the settings object as it currently stands, and the nested user map is
// merged separately rather than replaced.

export const SETTING_FIELDS = {
  // ── Your details ──
  display_name: {
    label: 'Your name',
    where: 'profile',
    section: 'you',
    hint: 'Shown on documents you issue.',
  },
  gasSafeRegisterNumber: {
    label: 'Gas Safe register number',
    where: 'userSettings',
    section: 'you',
    hint: 'Printed on every certificate.',
  },
  gasLicenceNumber: {
    label: 'Gas engineer ID card number',
    where: 'userSettings',
    section: 'you',
  },
  oftecNumber: {
    label: 'OFTEC number',
    where: 'userSettings',
    section: 'you',
    hint: 'Only if you work on oil.',
  },

  // ── Company ──
  name: {
    label: 'Company name',
    where: 'company',
    section: 'company',
    required: true,
    hint: 'Heads your invoices and certificates.',
  },
  address: {
    label: 'Company address',
    where: 'company',
    section: 'company',
    multiline: true,
  },
  phone: {label: 'Company telephone', where: 'company', section: 'company'},
  email: {label: 'Company email', where: 'company', section: 'company', type: 'email'},

  // ── Invoice defaults ──
  invoiceTerms: {
    label: 'Payment terms',
    where: 'settings',
    section: 'invoicing',
    hint: 'e.g. "14 days". Appears on new invoices.',
  },
  invoiceNotes: {
    label: 'Notes and payment instructions',
    where: 'settings',
    section: 'invoicing',
    multiline: true,
    hint: 'Your bank details go here. Copied onto every new invoice.',
  },

  // ── Reminders ──
  reminderDaysBefore: {
    label: 'Remind this many days before a certificate expires',
    where: 'settings',
    section: 'reminders',
    numeric: true,
    min: 1,
    max: 120,
  },
  ccEngineerOnEmails: {
    label: 'Copy me in on emails to customers',
    where: 'settings',
    section: 'reminders',
    boolean: true,
  },
};

export const SECTIONS = [
  {key: 'you', title: 'Your details', note: 'What appears on the documents you issue.'},
  {key: 'company', title: 'Company details', note: 'Heads your invoices and certificates.'},
  {key: 'invoicing', title: 'Invoice defaults', note: 'Applied to every new invoice and quote.'},
  {key: 'reminders', title: 'Reminders and email', note: null},
];

export function fieldsIn(section) {
  return Object.entries(SETTING_FIELDS)
    .filter(([, spec]) => spec.section === section)
    .map(([field, spec]) => ({field, ...spec}));
}

export class SettingsError extends Error {}

/** The current value of a field, from the loaded rows. */
export function readSetting(field, {company, profile, userId}) {
  const spec = SETTING_FIELDS[field];
  if (!spec) return '';

  switch (spec.where) {
    case 'company':
      return company?.[field] ?? '';
    case 'profile':
      return profile?.[field] ?? '';
    case 'settings':
      return company?.settings?.[field] ?? (spec.boolean ? false : '');
    case 'userSettings':
      return company?.settings?.userDetailsById?.[userId]?.[field] ?? '';
    default:
      return '';
  }
}

function normalise(field, rawValue) {
  const spec = SETTING_FIELDS[field];

  if (spec.boolean) return rawValue === true || rawValue === 'true';

  const value = String(rawValue ?? '').trim();

  if (spec.numeric) {
    const parsed = parseInt(value, 10);
    if (!Number.isFinite(parsed)) {
      throw new SettingsError(`${spec.label} must be a number.`);
    }
    if (spec.min !== undefined && parsed < spec.min) {
      throw new SettingsError(`Use ${spec.min} or more.`);
    }
    if (spec.max !== undefined && parsed > spec.max) {
      throw new SettingsError(`Use ${spec.max} or fewer.`);
    }
    return parsed;
  }

  if (spec.required && !value) {
    throw new SettingsError(`${spec.label} cannot be empty.`);
  }

  return value;
}

/**
 * What to write, and where.
 *
 * Returns `{table, id, patch}`. For anything inside `companies.settings` the
 * patch contains the ENTIRE settings object with one key changed — which is
 * the only safe way to write a jsonb column that other things also live in.
 * The caller must therefore pass the company as currently loaded; a stale copy
 * would resurrect old values for everything else in the blob.
 */
export function buildSettingPatch(field, rawValue, {company, profile, userId}) {
  const spec = SETTING_FIELDS[field];
  if (!spec) throw new SettingsError(`${field} is not a setting.`);

  const value = normalise(field, rawValue);
  const settings = company?.settings ?? {};

  switch (spec.where) {
    case 'company':
      return {table: 'companies', id: company?.id, patch: {[field]: value}};

    case 'profile':
      return {table: 'profiles', id: profile?.id, patch: {[field]: value}};

    case 'settings':
      // Spread first so nextJobNumber, userDetailsById and anything else the
      // app stores here survive the write.
      return {
        table: 'companies',
        id: company?.id,
        patch: {settings: {...settings, [field]: value}},
      };

    case 'userSettings': {
      if (!userId) throw new SettingsError('No user to attach that to.');
      // The nested map is merged at both levels: replacing userDetailsById
      // would wipe every colleague's registration number, and replacing one
      // user's entry would wipe their other two numbers.
      const byId = settings.userDetailsById ?? {};
      const mine = byId[userId] ?? {};
      return {
        table: 'companies',
        id: company?.id,
        patch: {
          settings: {
            ...settings,
            userDetailsById: {
              ...byId,
              [userId]: {...mine, [field]: value},
            },
          },
        },
      };
    }

    default:
      throw new SettingsError(`${field} has nowhere to go.`);
  }
}

/** Avoid a write when nothing changed. */
export function settingUnchanged(field, rawValue, context) {
  const spec = SETTING_FIELDS[field];
  const current = readSetting(field, context);

  if (spec?.boolean) return (rawValue === true) === (current === true);
  if (spec?.numeric) return String(rawValue ?? '').trim() === String(current ?? '');
  return String(rawValue ?? '').trim() === String(current ?? '').trim();
}
