import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { MARKETING_ROUTES } from '../src/marketingRoutes.js';

const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('every indexed page has a route of its own', () => {
  const app = read('src/App.jsx');
  for (const route of MARKETING_ROUTES) {
    assert.ok(app.includes(`<Route path="${route}" `), route);
  }
});

test('the shared HTML names no page as canonical', () => {
  // It once named the homepage, which told Google every page was a copy of it.
  assert.doesNotMatch(read('index.html'), /rel="canonical"|name="description"|og:url/);
});

test('no rating is claimed in structured data', () => {
  // Add one only when it matches real ratings shown on the page.
  for (const file of ['index.html', 'src/pages/Home.jsx', 'src/components/Reviews.jsx']) {
    assert.doesNotMatch(read(file), /AggregateRating|ratingCount/, file);
  }
});

test('portal and account addresses get the shell, and are not indexed', () => {
  const redirects = read('public/_redirects');
  for (const path of ['/app', '/app/*', '/team', '/forgot-password', '/reset-password', '/xero-connected']) {
    assert.ok(redirects.includes(`\n${path} /shell 200`), path);
    assert.ok(!MARKETING_ROUTES.includes(path), path);
  }
});
