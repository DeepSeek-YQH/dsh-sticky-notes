import assert from 'node:assert/strict'
import { test, vi } from 'vitest'
import { DECK_ROUTE, serializeDeck, type Note } from '../../src/shared/notes'
import { createStickyApi } from '../../src/client/api'

const NOTES: Note[] = [{ id: 'a', category: 'git', title: 'Title', body: 'Body' }]

test('load requests the deck with the locale and parses the response', async () => {
  const calls: Array<{ input: string | URL | Request; init?: RequestInit }> = []
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input, ...(init === undefined ? {} : { init }) })
    return Promise.resolve(new Response(JSON.stringify({ stored: true, notes: NOTES }), { status: 200 }))
  })
  try {
    const api = createStickyApi()
    const deck = await api.load('zh-CN')
    assert.deepEqual(deck, { stored: true, notes: NOTES })
    assert.equal(String(calls[0]?.input), `${DECK_ROUTE}?locale=zh-CN`)
    assert.deepEqual(calls[0]?.init, { cache: 'no-store' })
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify({ stored: false, notes: [] }), { status: 200 })))
    assert.deepEqual(await api.load('en'), { stored: false, notes: [] })
  } finally {
    vi.unstubAllGlobals()
  }
})

test('load rejects failed or malformed responses', async () => {
  try {
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('no', { status: 500 })))
    await assert.rejects(createStickyApi().load('en'), /status 500/)
    vi.stubGlobal('fetch', () => Promise.resolve(new Response(JSON.stringify({ stored: true, notes: 'bad' }), { status: 200 })))
    await assert.rejects(createStickyApi().load('en'), /malformed/)
  } finally {
    vi.unstubAllGlobals()
  }
})

test('save puts the serialized deck and rejects failures', async () => {
  const calls: Array<{ input: string | URL | Request; init?: RequestInit }> = []
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input, ...(init === undefined ? {} : { init }) })
    return Promise.resolve(new Response('{"ok":true}', { status: 200 }))
  })
  try {
    await createStickyApi().save(NOTES)
    assert.equal(String(calls[0]?.input), DECK_ROUTE)
    assert.equal(calls[0]?.init?.method, 'PUT')
    assert.deepEqual(calls[0]?.init?.headers, { 'content-type': 'application/json' })
    assert.equal(calls[0]?.init?.body, serializeDeck(NOTES))
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('no', { status: 403 })))
    await assert.rejects(createStickyApi().save(NOTES), /status 403/)
  } finally {
    vi.unstubAllGlobals()
  }
})

test('reset deletes the stored deck and rejects failures', async () => {
  const calls: Array<{ input: string | URL | Request; init?: RequestInit }> = []
  vi.stubGlobal('fetch', (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ input, ...(init === undefined ? {} : { init }) })
    return Promise.resolve(new Response('{"ok":true}', { status: 200 }))
  })
  try {
    await createStickyApi().reset()
    assert.equal(String(calls[0]?.input), DECK_ROUTE)
    assert.equal(calls[0]?.init?.method, 'DELETE')
    vi.stubGlobal('fetch', () => Promise.resolve(new Response('no', { status: 500 })))
    await assert.rejects(createStickyApi().reset(), /status 500/)
  } finally {
    vi.unstubAllGlobals()
  }
})
