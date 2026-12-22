import { useEffect } from 'react'
import { SITE } from '../lib/site'

const DEFAULT_IMAGE = `${SITE}/og-image.png`

/** Structured data. Escapes "<" so no string can close the script early. */
export function JsonLd({ data }) {
  const json = JSON.stringify({ '@context': 'https://schema.org', ...data })
    .replace(/</g, '\\u003c')
  return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: json }} />
}

/**
 * A page's title, description and sharing tags.
 *
 * React 19 moves these into <head> itself, and the build copies them into the
 * page's own HTML file.
 */
export default function SEO({
  title,
  description,
  path,
  image = DEFAULT_IMAGE,
  type = 'website',
  noindex = false,
  breadcrumbs,
}) {
  const url = `${SITE}${path}`
  const fullTitle = title.includes('GasPilot') ? title : `${title} | GasPilot`

  // The shell carries a default <title>, and a browser shows the first one it
  // finds, so moving between pages has to set it directly as well.
  useEffect(() => {
    document.title = fullTitle
    return () => { document.title = 'GasPilot' }
  }, [fullTitle])

  return (
    <>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      {noindex
        ? <meta name="robots" content="noindex" />
        : <meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1" />}
      {!noindex && <link rel="canonical" href={url} />}

      <meta property="og:type" content={type} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:url" content={url} />
      <meta property="og:image" content={image} />
      <meta property="og:image:type" content="image/png" />
      <meta property="og:image:width" content="1200" />
      <meta property="og:image:height" content="630" />
      <meta property="og:image:alt" content={fullTitle} />
      <meta property="og:site_name" content="GasPilot" />
      <meta property="og:locale" content="en_GB" />
      <meta name="twitter:card" content="summary_large_image" />

      {breadcrumbs && (
        <JsonLd data={{
          '@type': 'BreadcrumbList',
          itemListElement: breadcrumbs.map((crumb, i) => ({
            '@type': 'ListItem',
            position: i + 1,
            name: crumb.name,
            item: `${SITE}${crumb.path}`,
          })),
        }} />
      )}
    </>
  )
}
