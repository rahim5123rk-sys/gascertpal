import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

/**
 * The portal's URL contract.
 *
 * A route that does not exist used to render nothing at all — React Router
 * returns null when no route matches, so a guessed or mistyped address gave a
 * completely blank page with no error anywhere. That is survivable for someone
 * clicking buttons and fatal for anything navigating by URL, which is how the
 * portal gets driven from outside a tab.
 *
 * These assert that every address worth guessing goes somewhere, and that the
 * catch-all exists so nothing can be blank again.
 */
const source = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

function routePaths() {
  return [...source.matchAll(/<Route\s+path="([^"]+)"/g)].map(m => m[1]);
}

test('the portal has a catch-all so no address renders nothing', () => {
  const paths = routePaths();
  assert.ok(paths.includes('*'), 'a catch-all route must exist');
  // Inside the shell, not only at the top level — otherwise /app/typo loses
  // the sidebar and lands on the marketing home page.
  const shellAt = source.indexOf('<PortalShell />');
  const catchAllAt = source.indexOf('<Route path="*" element={<PortalNotFound />} />');
  assert.ok(catchAllAt > shellAt, 'the portal catch-all must sit inside the portal shell');
});

test('the canonical creation routes exist', () => {
  const paths = routePaths();
  for (const path of ['new/:kind', 'jobs/new', 'jobs/:id/edit', 'edit/:id']) {
    assert.ok(paths.includes(path), `missing route: ${path}`);
  }
});

test('plausible wrong guesses redirect instead of going blank', () => {
  const paths = routePaths();
  for (const guess of [
    'invoices/new', 'invoice/new', 'quotes/new', 'documents/new',
    'jobs/create', 'diary', 'certificates',
  ]) {
    assert.ok(paths.includes(guess), `no alias for the likely guess: ${guess}`);
  }
});

test('the catch-all is last among portal routes', () => {
  // React Router ranks by specificity rather than order, but a catch-all
  // written above real routes is a sign the table has been edited carelessly.
  const paths = routePaths();
  assert.equal(paths[paths.length - 1], '*');
});

test('sign-in only honours same-origin destinations', () => {
  const signIn = readFileSync(new URL('../src/portal/SignIn.jsx', import.meta.url), 'utf8');
  assert.match(signIn, /next\.startsWith\('\/app'\)/);
  assert.ok(
    !/next\s*\)\s*;?\s*$/m.test(signIn.split('destination')[1]?.slice(0, 200) ?? ''),
    'the next param must be validated, not used raw',
  );
});

test('the session check cannot hang forever', () => {
  const guard = readFileSync(new URL('../src/portal/RequireAuth.jsx', import.meta.url), 'utf8');
  assert.match(guard, /setTimeout\(/, 'RequireAuth needs a timeout on the session check');
  assert.match(guard, /'unreachable'/, 'a timed-out check needs its own visible state');
  assert.ok(
    guard.includes('clearTimeout(timer)'),
    'the timeout must be cleared on unmount',
  );
});

test('the certificate routes outrank the generic create route', () => {
  // React Router ranks a static segment above a dynamic one, so /app/new/cp12
  // reaches the gas form rather than the invoice screen. If the generic route
  // were ever moved above these, certificates would silently open the invoice
  // editor — which is the bug the gas-form guard in CreateDocument exists for.
  const source = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');

  for (const path of ['new/cp12', 'new/service-record', 'gas/:id/edit']) {
    assert.match(source, new RegExp(`path="${path.replace(/[:/]/g, m => '\\' + m)}"`),
                 `no route for ${path}`);
  }

  assert.ok(source.indexOf('path="new/cp12"') < source.indexOf('path="new/:kind"'),
            'the generic create route has been moved above the certificate routes');
});

test('every gas form route renders the gas form screen', () => {
  const source = readFileSync(new URL('../src/App.jsx', import.meta.url), 'utf8');
  for (const path of ['new/cp12', 'new/service-record', 'gas/:id/edit']) {
    const line = source.split('\n').find(l => l.includes(`path="${path}"`));
    assert.ok(line.includes('<PortalGasForm />'), `${path} does not render the gas form`);
  }
});
