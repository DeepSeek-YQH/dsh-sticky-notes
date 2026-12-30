import assert from 'node:assert/strict'
import { test } from 'vitest'
import {
  CATEGORIES,
  DECK_FORMAT,
  DECK_VERSION,
  DEFAULT_DECKS,
  createNoteId,
  defaultNotes,
  parseDeckFile,
  parseHostDeck,
  serializeDeck,
  type Note,
} from '../../src/shared/notes'

test('default decks share ids across languages and keep every note readable', () => {
  const zh = defaultNotes('zh-CN')
  const en = defaultNotes('en-US')
  assert.ok(zh.length >= 10)
  assert.deepEqual(zh.map(note => note.id), en.map(note => note.id))
  assert.deepEqual(zh.map(note => note.id), [...new Set(zh.map(note => note.id))])
  assert.deepEqual(zh.map(note => note.category), en.map(note => note.category))
  assert.deepEqual([...new Set(zh.map(note => note.category))], ['git', 'github'])
  assert.deepEqual(CATEGORIES, ['git', 'github', 'other'])
  for (const note of [...zh, ...en]) {
    assert.notEqual(note.title.trim(), '')
    assert.notEqual(note.body.trim(), '')
  }
  for (const note of [...zh, ...en]) {
    assert.ok(note.code !== undefined && note.code.trim() !== '', `${note.id} needs a copyable prompt`)
  }
})

test('default notes depend on the active locale and return fresh copies', () => {
  const zh = defaultNotes('zh')
  const copy = defaultNotes('zh')
  assert.equal(zh[0]?.title, DEFAULT_DECKS.zh[0]?.title)
  assert.notEqual(zh[0], copy[0])
  const other = defaultNotes('fr')
  assert.equal(other[0]?.title, DEFAULT_DECKS.en[0]?.title)
})

test('generated note ids are unique and readable', () => {
  const first = createNoteId()
  const second = createNoteId()
  assert.match(first, /^note-[a-z0-9]+-[a-z0-9]+$/)
  assert.notEqual(first, second)
})

test('serialized decks round-trip through the parser', () => {
  const notes: Note[] = [
    { id: 'a', category: 'git', title: 'Title A', body: 'Body A', code: 'git status' },
    { id: 'b', category: 'github', title: 'Title B', body: 'Body B' },
    { id: 'c', category: 'other', title: 'Title C', body: 'Body C' },
  ]
  const text = serializeDeck(notes)
  assert.deepEqual(JSON.parse(text), { format: DECK_FORMAT, version: DECK_VERSION, notes })
  assert.deepEqual(parseDeckFile(text), { ok: true, notes })
})

test('the parser accepts an empty deck', () => {
  const text = JSON.stringify({ format: DECK_FORMAT, version: DECK_VERSION, notes: [] })
  assert.deepEqual(parseDeckFile(text), { ok: true, notes: [] })
})

test('the parser trims fields, drops empty code, and fills missing or duplicate ids', () => {
  const text = JSON.stringify({
    format: DECK_FORMAT,
    version: DECK_VERSION,
    notes: [
      { id: 'keep', category: 'github', title: '  First  ', body: '  Body  ', code: '  git status  ' },
      { id: 'keep', title: 'Second', body: 'Body', code: '   ' },
      { id: 42, title: 'Third', body: 'Body' },
    ],
  })
  const parsed = parseDeckFile(text)
  assert.ok(parsed.ok)
  assert.equal(parsed.notes.length, 3)
  assert.deepEqual(parsed.notes[0], { id: 'keep', category: 'github', title: 'First', body: 'Body', code: 'git status' })
  const second = parsed.notes[1]
  const third = parsed.notes[2]
  assert.ok(second !== undefined && third !== undefined)
  assert.notEqual(second.id, 'keep')
  assert.equal(second.category, 'git')
  assert.equal(second.code, undefined)
  assert.equal(third.category, 'git')
  assert.match(third.id, /^note-/)
  assert.notEqual(third.id, second.id)
})

test('the parser reports invalid JSON', () => {
  assert.deepEqual(parseDeckFile('{not json'), { ok: false, error: 'invalid-json' })
})

test('the parser rejects data that is not a deck file', () => {
  const payloads: unknown[] = [
    null,
    [],
    'text',
    { format: 'other', version: DECK_VERSION, notes: [] },
    { format: DECK_FORMAT, version: 2, notes: [] },
    { format: DECK_FORMAT, version: DECK_VERSION, notes: {} },
  ]
  for (const payload of payloads) {
    assert.deepEqual(parseDeckFile(JSON.stringify(payload)), { ok: false, error: 'invalid-format' })
  }
})

test('the parser rejects malformed notes', () => {
  const badNotes: unknown[] = [
    'note',
    null,
    {},
    { title: 1, body: 'x' },
    { title: '   ', body: 'x' },
    { title: 'ok' },
    { title: 'ok', body: 1 },
    { title: 'ok', body: 'x', code: null },
    { title: 'ok', body: 'x', category: 'invalid' },
    { title: 'ok', body: 'x', category: null },
  ]
  for (const note of badNotes) {
    const text = JSON.stringify({ format: DECK_FORMAT, version: DECK_VERSION, notes: [note] })
    assert.deepEqual(parseDeckFile(text), { ok: false, error: 'invalid-note' })
  }
})

test('parseHostDeck accepts stored decks and ignores notes when unstored', () => {
  const notes: Note[] = [{ id: 'a', category: 'other', title: 'Title', body: 'Body' }]
  assert.deepEqual(parseHostDeck({ stored: true, notes }), { stored: true, notes })
  assert.deepEqual(parseHostDeck({ stored: false, notes: [] }), { stored: false, notes: [] })
  assert.deepEqual(parseHostDeck({ stored: false, notes: [{ title: '', body: 'x' }] }), { stored: false, notes: [] })
})

test('parseHostDeck rejects malformed responses', () => {
  const payloads: unknown[] = [
    null,
    [],
    { stored: 'yes', notes: [] },
    { stored: false, notes: 'ignored' },
    { stored: true, notes: {} },
    { stored: true, notes: [{ title: '', body: 'x' }] },
    { stored: true, notes: [{ title: 'ok', body: 'x', category: 'other' }, { title: 'ok' }] },
  ]
  for (const payload of payloads) {
    assert.equal(parseHostDeck(payload), null)
  }
})
