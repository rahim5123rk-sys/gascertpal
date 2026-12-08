import test from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Every JSX component used must be imported or defined in the same file.
 *
 * This exists because the fault has now shipped three times. A component that
 * is referenced but never imported is valid JavaScript — `<CustomerPicker />`
 * compiles to a call on an identifier the bundler is happy to treat as a
 * global — so Vite builds it without a word and the page throws ReferenceError
 * the moment it renders. The result is a blank page with nothing in the DOM,
 * which looks like a routing or browser problem and is neither.
 *
 * eslint's no-undef does not catch it: without eslint-plugin-react installed,
 * JSX element names are not treated as identifier references. Rather than add
 * a plugin for one rule, this walks the source directly.
 */
const ROOT = new URL('../src/', import.meta.url).pathname;

function sourceFiles(dir) {
  const out = [];
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) out.push(...sourceFiles(full));
    else if (/\.jsx$/.test(entry)) out.push(full);
  }
  return out;
}

/** Capitalised JSX tags only — lowercase ones are HTML elements. */
function usedComponents(source) {
  const names = new Set();
  for (const match of source.matchAll(/<([A-Z][A-Za-z0-9_]*)/g)) names.add(match[1]);
  // A member expression like <Foo.Bar> is covered by its root, Foo.
  for (const match of source.matchAll(/<([A-Z][A-Za-z0-9_]*)\./g)) names.add(match[1]);
  return names;
}

function declaredNames(source) {
  const names = new Set();
  // import X, { a as b, c } from '...'
  // The clause may not contain a quote: that stops a side-effect import such
  // as `import './index.css'` — which has no `from` — from matching greedily
  // across the newline and swallowing the next import statement.
  for (const match of source.matchAll(/import\s+([^;'"]+?)\s+from\s+['"][^'"]+['"]/g)) {
    const clause = match[1];
    const defaultMatch = clause.match(/^\s*([A-Za-z0-9_$]+)/);
    if (defaultMatch && !clause.trimStart().startsWith('{')) names.add(defaultMatch[1]);
    const braced = clause.match(/\{([^}]*)\}/);
    if (braced) {
      for (const part of braced[1].split(',')) {
        const alias = part.includes(' as ') ? part.split(' as ')[1] : part;
        const clean = alias.trim();
        if (clean) names.add(clean);
      }
    }
  }
  // Locally declared components and values.
  for (const match of source.matchAll(/(?:function|class)\s+([A-Z][A-Za-z0-9_]*)/g)) {
    names.add(match[1]);
  }
  for (const match of source.matchAll(/(?:const|let|var)\s+([A-Z][A-Za-z0-9_]*)\s*=/g)) {
    names.add(match[1]);
  }
  return names;
}

// Provided by the runtime or the JSX transform rather than an import.
const AMBIENT = new Set(['Fragment', 'Suspense', 'StrictMode', 'Component', 'Profiler']);

test('no JSX component is used without being imported or defined', () => {
  const offences = [];

  for (const file of sourceFiles(ROOT)) {
    const source = readFileSync(file, 'utf8');
    const declared = declaredNames(source);
    for (const name of usedComponents(source)) {
      if (AMBIENT.has(name)) continue;
      if (!declared.has(name)) {
        offences.push(`${file.replace(ROOT, 'src/')}: <${name}> is used but never imported`);
      }
    }
  }

  assert.deepEqual(
    offences,
    [],
    `A component used without an import throws ReferenceError on render — a blank page:\n${offences.join('\n')}`,
  );
});
