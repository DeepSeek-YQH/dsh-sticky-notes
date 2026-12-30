import { DECK_ROUTE, parseHostDeck, serializeDeck, type HostDeck, type Note } from '../shared/notes'

export interface StickyApi {
  load(locale: string): Promise<HostDeck>
  save(notes: Note[]): Promise<void>
  reset(): Promise<void>
}

function ensureOk(response: Response): void {
  if (!response.ok) throw new Error(`sticky notes host request failed with status ${response.status}`)
}

export function createStickyApi(): StickyApi {
  return {
    async load(locale) {
      const response = await fetch(`${DECK_ROUTE}?locale=${encodeURIComponent(locale)}`, { cache: 'no-store' })
      ensureOk(response)
      const payload: unknown = await response.json()
      const deck = parseHostDeck(payload)
      if (deck === null) throw new Error('malformed sticky notes host response')
      return deck
    },
    async save(notes) {
      const response = await fetch(DECK_ROUTE, {
        method: 'PUT',
        headers: { 'content-type': 'application/json' },
        body: serializeDeck(notes),
      })
      ensureOk(response)
    },
    async reset() {
      const response = await fetch(DECK_ROUTE, { method: 'DELETE' })
      ensureOk(response)
    },
  }
}
