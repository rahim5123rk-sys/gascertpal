/**
 * Runs after `vite build`. Gives each public page its own HTML.
 *
 * The site used to answer every address with the same empty index.html, whose
 * canonical tag named the homepage, so /features and /about told Google they
 * were duplicates of it.
 *
 * Writes dist/<route>.html for each marketing route, dist/shell.html for the
 * portal and account pages (see public/_redirects), dist/404.html, and
 * dist/sitemap.xml. Throws, failing the build, if a page comes out without the
 * things a search result needs.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { createServer } from 'vite'

const DIST = new URL('../dist/', import.meta.url).pathname
const ROOT = '<div id="root"></div>'
const DEFAULT_TITLE = '<title>GasPilot</title>'

// React emits these at the front of a fragment; they belong in <head>.
const HEAD_TAGS = /<title>.*?<\/title>|<meta [^>]*>|<link rel="(?:canonical|preload)"[^>]*>/g

const template = await readFile(join(DIST, 'index.html'), 'utf8')
for (const needed of [ROOT, DEFAULT_TITLE, '</head>']) {
  if (!template.includes(needed)) throw new Error(`index.html is missing ${needed}`)
}

const vite = await createServer({
  server: { middlewareMode: true, hmr: false, ws: false },
  appType: 'custom',
  logLevel: 'error',
})

try {
  const { renderRoute } = await vite.ssrLoadModule('/src/entry-prerender.jsx')
  const { MARKETING_ROUTES } = await vite.ssrLoadModule('/src/marketingRoutes.js')
  const { SITE } = await vite.ssrLoadModule('/src/lib/site.js')

  const titles = new Map()
  for (const route of MARKETING_ROUTES) {
    const rendered = await renderRoute(route)
    const head = rendered.match(HEAD_TAGS) ?? []
    const body = rendered.replace(HEAD_TAGS, '')
    const html = template
      .replace(DEFAULT_TITLE, () => head.join('\n    '))
      .replace(ROOT, () => `<div id="root">${body}</div>`)

    const count = (re) => (html.match(re) ?? []).length
    const title = html.match(/<title>(.*?)<\/title>/)?.[1]
    const problems = [
      count(/<title>/g) !== 1 && 'needs exactly one title',
      count(/<h1[\s>]/g) !== 1 && 'needs exactly one h1',
      count(/<meta name="description"/g) !== 1 && 'needs exactly one description',
      count(/rel="canonical"/g) !== 1 && 'needs exactly one canonical',
      !html.includes(`<link rel="canonical" href="${SITE}${route}"/>`) && 'has the wrong canonical',
      /noindex/.test(html) && 'is marked noindex',
      titles.has(title) && `shares a title with ${titles.get(title)}`,
    ].filter(Boolean)
    if (problems.length) throw new Error(`${route}: ${problems.join('; ')}`)
    titles.set(title, route)

    const file = join(DIST, route === '/' ? 'index.html' : `${route.slice(1)}.html`)
    await mkdir(dirname(file), { recursive: true })
    await writeFile(file, html)
  }

  const shell = template.replace(
    DEFAULT_TITLE, `${DEFAULT_TITLE}\n    <meta name="robots" content="noindex" />`,
  )
  await writeFile(join(DIST, 'shell.html'), shell)
  await writeFile(join(DIST, '404.html'), shell)

  await writeFile(join(DIST, 'sitemap.xml'), [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...MARKETING_ROUTES.map(route => `  <url><loc>${SITE}${route}</loc></url>`),
    '</urlset>',
    '',
  ].join('\n'))

  console.log(`prerendered ${MARKETING_ROUTES.length} pages`)
} finally {
  await vite.close()
}
// The Supabase client keeps a refresh timer alive.
process.exit(0)
