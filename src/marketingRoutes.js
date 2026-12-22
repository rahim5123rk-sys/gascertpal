/**
 * Public pages search engines should index.
 *
 * Each is written to its own HTML file at build time (scripts/prerender.mjs)
 * and listed in the sitemap. Every other address gets the empty app shell,
 * which is marked noindex.
 */
export const MARKETING_ROUTES = [
  '/',
  '/features',
  '/about',
  '/guides',
  '/guides/landlord-gas-safety-record',
  '/guides/landlord-gas-safety-rules',
  '/legal',
  '/privacy',
  '/terms',
]
