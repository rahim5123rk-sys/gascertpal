import { supabase } from '../../lib/supabase';
import {
  buildSiteAddressRow, SITE_ADDRESS_COLUMNS, SITE_ADDRESS_CONFLICT,
} from './siteAddresses.js';

/**
 * Reading and writing the shared property list.
 *
 * Separated from the rules beside it only so those can be tested without a
 * browser; everything that decides anything lives there.
 */

export async function fetchSiteAddresses(companyId) {
  if (!companyId) return [];
  const { data, error } = await supabase
    .from('site_addresses')
    .select(SITE_ADDRESS_COLUMNS)
    .eq('company_id', companyId)
    .order('updated_at', { ascending: false })
    .limit(100);

  if (error) {
    console.error('[siteAddresses] load failed', error);
    return [];
  }
  return data ?? [];
}

/**
 * Remember a property, so it is in the app's picker next time.
 *
 * A convenience. It must never fail a certificate save, so every path
 * returns rather than throws.
 */
export async function rememberSiteAddress(companyId, parts) {
  const row = buildSiteAddressRow(companyId, parts);
  if (!row) return false;

  const { error } = await supabase
    .from('site_addresses')
    .upsert(row, { onConflict: SITE_ADDRESS_CONFLICT });

  if (error) {
    console.error('[siteAddresses] could not remember', error);
    return false;
  }
  return true;
}
