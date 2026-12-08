import { supabase } from '../../lib/supabase';

/**
 * Turn a stored logo reference into something an <img> can load.
 *
 * companies.logo_url holds a private storage reference in the app's own
 * "bucket:path" format, not a URL — the bucket is private, so it has to be
 * signed before it can be rendered. Legacy rows hold a full public URL
 * instead, which is passed through untouched.
 *
 * Returns null rather than throwing: a missing logo is a cosmetic absence, and
 * a company's branding failing to load must never stop a page rendering.
 */
export async function resolveLogoUrl(ref, expiresIn = 3600) {
  if (!ref || typeof ref !== 'string') return null;

  // Already a URL (legacy public form).
  if (ref.includes('://')) return ref;

  const idx = ref.indexOf(':');
  if (idx <= 0) return null;

  const bucket = ref.slice(0, idx);
  const path = ref.slice(idx + 1);

  try {
    const { data, error } = await supabase.storage.from(bucket).createSignedUrl(path, expiresIn);
    if (error) return null;
    return data?.signedUrl ?? null;
  } catch {
    return null;
  }
}
