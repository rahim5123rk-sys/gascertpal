import { StrictMode } from 'react'
import { prerender } from 'react-dom/static'
import { StaticRouter } from 'react-router-dom'
import App from './App.jsx'

/** One route as HTML, with every lazy page resolved. Build-time only. */
export async function renderRoute(path) {
  const { prelude } = await prerender(
    <StrictMode>
      <StaticRouter location={path}>
        <App />
      </StaticRouter>
    </StrictMode>,
    {
      // Otherwise React parks long pages in a hidden div for a script to move.
      progressiveChunkSize: Infinity,
      onError(error) { throw error },
    },
  )
  return new Response(prelude).text()
}
