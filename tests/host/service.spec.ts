import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'vitest'
import { defaultNotes, type Note } from '../../src/shared/notes'
import { StickyNoteError, StickyService } from '../../src/host/service'
import { DeckStore } from '../../src/host/store'

function withService(fn: (service: StickyService, store: DeckStore) => void): void {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-sticky-notes-'))
  const store = new DeckStore(join(dir, 'deck.json'))
  try {
    fn(new StickyService(store), store)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('reads default notes in the last seen locale and filters by category', () => {
  withService((service) => {
    assert.equal(service.locale, 'en')
    const initial = service.read()
    assert.equal(initial.source, 'default')
    assert.equal(initial.locale, 'en')
    assert.deepEqual(initial.notes, defaultNotes('en'))
    const git = service.read('git')
    assert.ok(git.notes.length > 0)
    assert.ok(git.notes.every(note => note.category === 'git'))
    service.setLocale('zh-CN')
    assert.equal(service.locale, 'zh')
    const zh = service.read()
    assert.equal(zh.source, 'default')
    assert.equal(zh.locale, 'zh')
    assert.equal(zh.notes[0]?.title, defaultNotes('zh')[0]?.title)
    service.setLocale('fr')
    assert.equal(service.locale, 'en')
  })
})

test('writes a new note on top of the default deck', () => {
  withService((service, store) => {
    assert.deepEqual(service.snapshot(), { stored: false, notes: [] })
    const created = service.write({ title: '  Reminder  ', body: '  Stretch.  ', code: '   ' })
    assert.equal(created.action, 'created')
    assert.equal(created.total, defaultNotes('en').length + 1)
    assert.equal(created.note.category, 'other')
    assert.equal(created.note.title, 'Reminder')
    assert.equal(created.note.body, 'Stretch.')
    assert.equal(created.note.code, undefined)
    assert.match(created.note.id, /^note-/)
    const stored = store.readStored()
    assert.equal(stored?.length, created.total)
    assert.deepEqual(stored?.[stored.length - 1], created.note)
    assert.deepEqual(service.snapshot(), { stored: true, notes: stored })
    assert.equal(service.read().source, 'stored')
  })
})

test('writes a categorized note with a copyable code block', () => {
  withService((service, store) => {
    store.write([{ id: 'base', category: 'git', title: 'Base', body: 'Body' }])
    const created = service.write({ category: 'github', title: 'Tip', body: 'Body', code: '  git push  ' })
    assert.equal(created.action, 'created')
    assert.equal(created.total, 2)
    assert.equal(created.note.category, 'github')
    assert.equal(created.note.code, 'git push')
    assert.equal(store.readStored()?.length, 2)
  })
})

test('updates existing stored notes and preserves or changes the category', () => {
  withService((service, store) => {
    store.write([{ id: 'n1', category: 'git', title: 'Old', body: 'Old body', code: 'git status' }])
    const updated = service.write({ id: ' n1 ', title: 'New', body: 'New body' })
    assert.equal(updated.action, 'updated')
    assert.equal(updated.total, 1)
    assert.deepEqual(updated.note, { id: 'n1', category: 'git', title: 'New', body: 'New body' })
    const changed = service.write({ id: 'n1', category: 'other', title: 'New 2', body: 'Body 2', code: 'cmd' })
    assert.deepEqual(changed.note, { id: 'n1', category: 'other', title: 'New 2', body: 'Body 2', code: 'cmd' })
    assert.deepEqual(store.readStored(), [changed.note])
  })
})

test('updates a built-in default note by id when nothing is stored yet', () => {
  withService((service, store) => {
    const first = defaultNotes('en')[0]
    assert.ok(first !== undefined)
    const updated = service.write({ id: first.id, title: 'Edited', body: 'Edited body' })
    assert.equal(updated.action, 'updated')
    assert.equal(updated.total, defaultNotes('en').length)
    assert.equal(store.readStored()?.[0]?.title, 'Edited')
  })
})

test('treats a blank id as a create request', () => {
  withService((service) => {
    const created = service.write({ id: '   ', title: 'Tip', body: 'Body' })
    assert.equal(created.action, 'created')
  })
})

test('rejects invalid writes', () => {
  withService((service) => {
    assert.throws(() => service.write({ title: '   ', body: 'Body' }), StickyNoteError)
    assert.throws(() => service.write({ title: 'Tip', body: '   ' }), StickyNoteError)
    assert.throws(() => service.write({ id: 'missing', title: 'Tip', body: 'Body' }), StickyNoteError)
  })
})

test('replaces and resets the stored deck', () => {
  withService((service, store) => {
    const notes: Note[] = [{ id: 'x', category: 'other', title: 'X', body: 'Y' }]
    service.replace(notes)
    assert.deepEqual(service.snapshot(), { stored: true, notes })
    service.reset()
    assert.deepEqual(service.snapshot(), { stored: false, notes: [] })
    assert.equal(store.readStored(), null)
  })
})
