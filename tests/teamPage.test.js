import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'

const filePath = new URL('../src/pages/Team.jsx', import.meta.url)

test('team page uses explicit dark text styles inside white cards', async () => {
  const source = await readFile(filePath, 'utf8')
  assert.match(source, /text-neutral-900|text-neutral-800/)
  assert.match(source, /placeholder:text-neutral-400/)
})

test('team sign-in cannot create an account', async () => {
  // Previously this asserted shouldCreateUser:false, which was the guard on
  // the magic-link flow. Commit 7c526c8 replaced that with email + password,
  // so the flag is gone and the test had been failing ever since.
  //
  // The guarantee it protected still matters: signing in on the web must never
  // register a new user. signInWithPassword cannot do so by design, so that is
  // what is asserted now — and signUp must not appear on this page at all.
  const source = await readFile(filePath, 'utf8')
  assert.match(source, /signInWithPassword/)
  assert.doesNotMatch(source, /auth\.signUp/)
})
