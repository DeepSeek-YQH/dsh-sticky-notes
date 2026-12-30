/// <reference types="node" />
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { DECK_ROUTE, parseDeckFile } from '../shared/notes'
import type { StickyService } from './service'
import { DeckStoreError } from './store'

const MAX_BODY_BYTES = 1024 * 1024

class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string) {
    super(message)
  }
}

export function sendJson(res: ServerResponse, status: number, payload: unknown): void {
  res.statusCode = status
  res.setHeader('content-type', 'application/json; charset=utf-8')
  res.setHeader('cache-control', 'no-store')
  res.end(JSON.stringify(payload))
}

async function readBody(req: IncomingMessage): Promise<string> {
  const contentType = req.headers['content-type']
  if (typeof contentType !== 'string' || !contentType.toLowerCase().startsWith('application/json')) {
    throw new HttpError(415, 'UNSUPPORTED_MEDIA_TYPE', 'Content-Type must be application/json.')
  }
  const chunks: Buffer[] = []
  let total = 0
  for await (const chunk of req as AsyncIterable<Buffer | string>) {
    const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buffer.length
    if (total > MAX_BODY_BYTES) throw new HttpError(413, 'BODY_TOO_LARGE', 'Request body is too large.')
    chunks.push(buffer)
  }
  return Buffer.concat(chunks).toString('utf8')
}

export function createDeckRoute(service: StickyService): WebRoute {
  return {
    kind: 'exact',
    path: DECK_ROUTE,
    auth: 'required',
    handler: async (req: IncomingMessage, res: ServerResponse) => {
      try {
        if (req.method === 'GET') {
          const url = new URL(req.url ?? '/', 'http://dsh.local')
          const locale = url.searchParams.get('locale')
          if (locale !== null) service.setLocale(locale)
          sendJson(res, 200, service.snapshot())
          return
        }
        if (req.method === 'PUT') {
          const parsed = parseDeckFile(await readBody(req))
          if (!parsed.ok) throw new HttpError(400, 'INVALID_DECK', `Sticky notes deck is invalid (${parsed.error}).`)
          service.replace(parsed.notes)
          sendJson(res, 200, { ok: true, count: parsed.notes.length })
          return
        }
        if (req.method === 'DELETE') {
          service.reset()
          sendJson(res, 200, { ok: true })
          return
        }
        throw new HttpError(405, 'METHOD_NOT_ALLOWED', 'Use GET, PUT, or DELETE.')
      } catch (error) {
        if (error instanceof HttpError) {
          sendJson(res, error.status, { error: { code: error.code, message: error.message } })
          return
        }
        if (error instanceof DeckStoreError) {
          sendJson(res, 500, { error: { code: 'DECK_STORAGE', message: error.message } })
          return
        }
        sendJson(res, 500, { error: { code: 'INTERNAL', message: 'The sticky notes plugin failed to handle the request.' } })
      }
    },
  }
}
