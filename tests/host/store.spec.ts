import assert from 'node:assert/strict'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { homedir, tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'vitest'
import { serializeDeck, type Note } from '../../src/shared/notes'
import { DeckStore, DeckStoreError, resolveDeckPath } from '../../src/host/store'

const NOTES: Note[] = [{ id: 'a', category: 'git', title: 'Title', body: 'Body', code: 'git status' }]

function withTemp(fn: (dir: string) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-sticky-notes-'))
  try {
    fn(dir)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('resolveDeckPath uses DSH_HOME or falls back to ~/.dsh', () => {
  assert.equal(resolveDeckPath({ DSH_HOME: '/tmp/home' }), join('/tmp/home', 'dsh-sticky-notes', 'deck.json'))
  assert.equal(resolveDeckPath({ DSH_HOME: '   ' }), join(homedir(), '.dsh', 'dsh-sticky-notes', 'deck.json'))
  assert.equal(resolveDeckPath({}), join(homedir(), '.dsh', 'dsh-sticky-notes', 'deck.json'))
})

test('DeckStore reads, writes and clears the deck file', () => {
  withTemp((dir) => {
    const store = new DeckStore(join(dir, 'nested', 'deck.json'))
    assert.equal(store.readStored(), null)
    store.write(NOTES)
    assert.equal(readFileSync(store.path, 'utf8'), `${serializeDeck(NOTES)}\n`)
    assert.deepEqual(store.readStored(), NOTES)
    store.clear()
    assert.equal(store.readStored(), null)
    store.clear()
  })
})

test('DeckStore reports unreadable or invalid files', () => {
  withTemp((dir) => {
    const store = new DeckStore(join(dir, 'deck.json'))
    writeFileSync(store.path, '{broken')
    assert.throws(() => store.readStored(), DeckStoreError)
    writeFileSync(store.path, JSON.stringify({ format: 'other' }))
    assert.throws(() => store.readStored(), DeckStoreError)
  })
})
