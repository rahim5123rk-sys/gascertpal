/**
 * The properties this company has already been to — the rules, not the I/O.
 *
 * Deliberately free of the Supabase client so it can be tested in node. The
 * queries live in siteAddressesApi.js beside it.
 *
 * The app keeps them in `site_addresses` and offers them behind a "choose
 * from existing" picker, which fills the four address fields and the tenant
 * in one tap. The same table, read and written the same way here — an
 * engineer who saves a property on the phone finds it on the laptop, and the
 * other way round, because neither is a separate list.
 *
 * Writing back matters as much as reading: a property first visited from the
 * web has to appear in the app's picker next time, or the web quietly becomes
 * a second place where addresses live.
 */

export const SITE_ADDRESS_COLUMNS =
  'id, address_line_1, address_line_2, city, post_code, '
  + 'tenant_title, tenant_name, tenant_email, tenant_phone, updated_at';

/** The app's filter, field for field: street, town, postcode or tenant. */
export function filterSiteAddresses(addresses, term) {
  const needle = String(term ?? '').trim().toLowerCase();
  if (!needle) return addresses ?? [];

  return (addresses ?? []).filter(a =>
    a.address_line_1?.toLowerCase().includes(needle)
    || a.city?.toLowerCase().includes(needle)
    || a.post_code?.toLowerCase().includes(needle)
    || a.tenant_name?.toLowerCase().includes(needle));
}

/** A saved row as the four address parts plus the tenant, as the app maps it. */
export function siteAddressToParts(item) {
  return {
    addressLine1: item?.address_line_1 || '',
    addressLine2: item?.address_line_2 || '',
    city: item?.city || '',
    postCode: item?.post_code || '',
    tenantTitle: item?.tenant_title || '',
    tenantName: item?.tenant_name || '',
    tenantEmail: item?.tenant_email || '',
    tenantPhone: item?.tenant_phone || '',
  };
}

/** One line, as the picker lists it. */
export function formatSiteAddress(item) {
  return [item?.address_line_1, item?.address_line_2, item?.city, item?.post_code]
    .filter(Boolean)
    .join(', ');
}

/**
 * The row the app upserts, or null when there is not enough to save.
 *
 * The app requires a street and a postcode before it will remember a
 * property, and dedupes on company + street + postcode. Both rules are
 * matched exactly: a different shape here would write rows the app's picker
 * cannot dedupe against, and the engineer would see the same house twice.
 */
export function buildSiteAddressRow(companyId, parts) {
  if (!companyId) return null;
  const line1 = (parts?.addressLine1 ?? '').trim();
  const postCode = (parts?.postCode ?? '').trim();
  if (!line1 || !postCode) return null;

  return {
    company_id: companyId,
    address_line_1: line1,
    address_line_2: (parts.addressLine2 ?? '').trim() || null,
    city: (parts.city ?? '').trim() || null,
    post_code: postCode.toUpperCase(),
    tenant_title: (parts.tenantTitle ?? '').trim() || null,
    tenant_name: (parts.tenantName ?? '').trim() || null,
    tenant_email: (parts.tenantEmail ?? '').trim() || null,
    tenant_phone: (parts.tenantPhone ?? '').trim() || null,
  };
}

export const SITE_ADDRESS_CONFLICT = 'company_id,address_line_1,post_code';

