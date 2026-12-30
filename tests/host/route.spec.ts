/// <reference types="node" />
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { test } from 'vitest'
import { DECK_ROUTE, serializeDeck, type Note } from '../../src/shared/notes'
import { createDeckRoute } from '../../src/host/route'
import { StickyService } from '../../src/host/service'
import { DeckStore } from '../../src/host/store'

const NOTES: Note[] = [{ id: 'n1', category: 'git', title: 'Title', body: 'Body' }]

interface FakeResponse {
  status: number
  headers: Record<string, string>
  body: string
}

function fakeRes(): { res: ServerResponse; result: FakeResponse } {
  const result: FakeResponse = { status: 0, headers: {}, body: '' }
  const res = {
    get statusCode() {
      return result.status
    },
    set statusCode(value: number) {
      result.status = value
    },
    setHeader(name: string, value: string) {
      result.headers[name.toLowerCase()] = value
    },
    end(chunk?: string) {
      result.body = chunk ?? ''
    },
  }
  return { res: res as unknown as ServerResponse, result }
}

interface RequestInput {
  method?: string
  url?: string
  contentType?: string
  chunks?: Array<string | Buffer>
}

function fakeReq(input: RequestInput): IncomingMessage {
  const headers: Record<string, string> = {}
  if (input.contentType !== undefined) headers['content-type'] = input.contentType
  const chunks = input.chunks ?? []
  return {
    method: input.method,
    url: input.url,
    headers,
    *[Symbol.asyncIterator]() {
      for (const chunk of chunks) yield chunk
    },
  } as unknown as IncomingMessage
}

async function call(service: StickyService, input: RequestInput): Promise<FakeResponse> {
  const route = createDeckRoute(service)
  const { res, result } = fakeRes()
  await route.handler(fakeReq(input), res)
  return result
}

async function withService(fn: (service: StickyService, store: DeckStore) => Promise<void>): Promise<void> {
  const dir = mkdtempSync(join(tmpdir(), 'dsh-sticky-notes-'))
  const store = new DeckStore(join(dir, 'deck.json'))
  try {
    await fn(new StickyService(store), store)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
}

test('declares an exact authenticated route', () => {
  const service = new StickyService(new DeckStore('/unused/deck.json'))
  const route = createDeckRoute(service)
  assert.equal(route.kind, 'exact')
  assert.equal(route.path, DECK_ROUTE)
  assert.equal(route.auth, 'required')
})

test('GET returns the snapshot and records the requested locale', async () => {
  await withService(async (service, store) => {
    const empty = await call(service, { method: 'GET', url: `${DECK_ROUTE}?locale=zh-CN` })
    assert.equal(empty.status, 200)
    assert.equal(empty.headers['content-type'], 'application/json; charset=utf-8')
    assert.equal(empty.headers['cache-control'], 'no-store')
    assert.deepEqual(JSON.parse(empty.body), { stored: false, notes: [] })
    assert.equal(service.locale, 'zh')
    const bare = await call(service, { method: 'GET' })
    assert.equal(bare.status, 200)
    assert.deepEqual(JSON.parse(bare.body), { stored: false, notes: [] })
    store.write(NOTES)
    const stored = await call(service, { method: 'GET', url: DECK_ROUTE })
    assert.equal(stored.status, 200)
    assert.deepEqual(JSON.parse(stored.body), { stored: true, notes: NOTES })
  })
})

test('PUT validates the body and replaces the stored deck', async () => {
  await withService(async (service, store) => {
    const text = serializeDeck(NOTES)
    const saved = await call(service, {
      method: 'PUT',
      contentType: 'application/json; charset=utf-8',
      chunks: [Buffer.from(text.slice(0, 12)), text.slice(12)],
    })
    assert.equal(saved.status, 200)
    assert.deepEqual(JSON.parse(saved.body), { ok: true, count: 1 })
    assert.deepEqual(store.readStored(), NOTES)
    const invalidJson = await call(service, { method: 'PUT', contentType: 'application/json', chunks: ['{broken'] })
    assert.equal(invalidJson.status, 400)
    assert.equal(JSON.parse(invalidJson.body).error.code, 'INVALID_DECK')
    const invalidDeck = await call(service, { method: 'PUT', contentType: 'application/json', chunks: ['{"format":"x"}'] })
    assert.equal(invalidDeck.status, 400)
    assert.equal(JSON.parse(invalidDeck.body).error.code, 'INVALID_DECK')
  })
})

test('PUT rejects unsupported media types and oversized bodies', async () => {
  await withService(async (service) => {
    const unsupported = await call(service, { method: 'PUT', contentType: 'text/plain', chunks: ['{}'] })
    assert.equal(unsupported.status, 415)
    assert.equal(JSON.parse(unsupported.body).error.code, 'UNSUPPORTED_MEDIA_TYPE')
    const missing = await call(service, { method: 'PUT', chunks: ['{}'] })
    assert.equal(missing.status, 415)
    const tooLarge = await call(service, {
      method: 'PUT',
      contentType: 'application/json',
      chunks: [Buffer.alloc(1024 * 1024 + 1)],
    })
    assert.equal(tooLarge.status, 413)
    assert.equal(JSON.parse(tooLarge.body).error.code, 'BODY_TOO_LARGE')
  })
})

test('DELETE clears the deck and unknown methods are rejected', async () => {
  await withService(async (service, store) => {
    store.write(NOTES)
    const cleared = await call(service, { method: 'DELETE' })
    assert.equal(cleared.status, 200)
    assert.deepEqual(JSON.parse(cleared.body), { ok: true })
    assert.equal(store.readStored(), null)
    const rejected = await call(service, { method: 'POST' })
    assert.equal(rejected.status, 405)
    assert.equal(JSON.parse(rejected.body).error.code, 'METHOD_NOT_ALLOWED')
  })
})

test('storage failures and unexpected errors answer with 500', async () => {
  await withService(async (service, store) => {
    writeFileSync(store.path, '{broken')
    const storage = await call(service, { method: 'GET', url: DECK_ROUTE })
    assert.equal(storage.status, 500)
    assert.equal(JSON.parse(storage.body).error.code, 'DECK_STORAGE')
    store.readStored = () => {
      throw new Error('boom')
    }
    const internal = await call(service, { method: 'GET', url: DECK_ROUTE })
    assert.equal(internal.status, 500)
    assert.equal(JSON.parse(internal.body).error.code, 'INTERNAL')
  })
})
