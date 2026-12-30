import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { ToolArgsError, type ToolDefinition, type ToolRunContext } from '@deepseek-ai/dsh-tools'
import { test } from 'vitest'
import { defaultNotes, type Note } from '../../src/shared/notes'
import { StickyService } from '../../src/host/service'
import { DeckStore, DeckStoreError } from '../../src/host/store'
import { createReadTool, createWriteTool } from '../../src/host/tools'

const EXEC = {} as ToolRunContext

async function withTools(fn: (env: {
  service: StickyService
  store: DeckStore
  read: ToolDefinition
  write: ToolDefinition
}) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-sticky-notes-'))
  const store = new DeckStore(join(dir, 'deck.json'))
  const service = new StickyService(store)
  try {
    await fn({ service, store, read: createReadTool(service), write: createWriteTool(service) })
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

function parse(raw: unknown): {
  source?: string
  locale?: string
  notes: Note[]
  action?: string
  note?: Note
  total?: number
} {
  assert.equal(typeof raw, 'string')
  return JSON.parse(raw as string) as {
    source?: string
    locale?: string
    notes: Note[]
    action?: string
    note?: Note
    total?: number
  }
}

test('sticky_notes_read returns defaults, supports category filters, and renders text', async () => {
  await withTools(async ({ service, read }) => {
    assert.equal(read.name, 'sticky_notes_read')
    assert.match(read.description, /sticky notes/i)
    const all = parse(await read.execute({}, EXEC))
    assert.equal(all.source, 'default')
    assert.equal(all.locale, 'en')
    assert.deepEqual(all.notes, defaultNotes('en'))
    const zh = parse(await read.execute({ locale: 'zh' }, EXEC))
    assert.equal(zh.locale, 'zh')
    assert.equal(zh.notes[0]?.title, defaultNotes('zh')[0]?.title)
    service.setLocale('zh')
    const git = parse(await read.execute({ category: 'git' }, EXEC))
    assert.ok(git.notes.length > 0)
    assert.ok(git.notes.every(note => note.category === 'git'))
    await assert.rejects(read.execute({ category: 'bad' }, EXEC), ToolArgsError)
    const value = await read.execute({}, EXEC)
    assert.deepEqual(read.output.render({}, 'hello'), [{ type: 'text', text: 'hello' }])
    assert.equal(typeof value, 'string')
  })
})

test('sticky_notes_write creates and updates notes with validation', async () => {
  await withTools(async ({ write, store }) => {
    assert.equal(write.name, 'sticky_notes_write')
    assert.match(write.description, /sticky note/i)
    const createdRaw = await write.execute({ title: 'Reminder', body: 'Stretch.' }, EXEC)
    const created = parse(createdRaw)
    assert.equal(created.action, 'created')
    assert.equal(created.note?.category, 'other')
    assert.equal(created.total, defaultNotes('en').length + 1)
    const id = created.note?.id
    assert.ok(id !== undefined)
    const updated = parse(await write.execute({
      id,
      category: 'github',
      title: 'Updated',
      body: 'Body',
      code: 'git push',
    }, EXEC))
    assert.equal(updated.action, 'updated')
    assert.deepEqual(updated.note, { id, category: 'github', title: 'Updated', body: 'Body', code: 'git push' })
    assert.equal(updated.total, defaultNotes('en').length + 1)
    assert.deepEqual(store.readStored()?.at(-1), updated.note)
    assert.deepEqual(write.output.render({}, 'ok'), [{ type: 'text', text: 'ok' }])
  })
})

test('sticky_notes_write accepts a locale hint when seeding defaults', async () => {
  await withTools(async ({ write, store }) => {
    const created = parse(await write.execute({ locale: 'zh', title: '提醒', body: '记得休息' }, EXEC))
    assert.equal(created.action, 'created')
    assert.equal(created.total, defaultNotes('zh').length + 1)
    assert.equal(store.readStored()?.[0]?.title, defaultNotes('zh')[0]?.title)
  })
})

test('sticky_notes_write maps note errors to ToolArgsError and propagates storage errors', async () => {
  await withTools(async ({ write, store }) => {
    await assert.rejects(write.execute({ title: '   ', body: 'Body' }, EXEC), ToolArgsError)
    await assert.rejects(write.execute({ title: 'Tip', body: '   ' }, EXEC), ToolArgsError)
    await assert.rejects(write.execute({ id: 'missing', title: 'Tip', body: 'Body' }, EXEC), ToolArgsError)
    await assert.rejects(write.execute({ title: 'Tip', body: 'Body', category: 'bad' }, EXEC), ToolArgsError)
    await assert.rejects(write.execute({ body: 'Body' }, EXEC), ToolArgsError)
    writeFileSync(store.path, '{broken')
    await assert.rejects(write.execute({ title: 'Tip', body: 'Body' }, EXEC), DeckStoreError)
  })
})
