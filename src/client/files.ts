import { DECK_FILENAME, serializeDeck, type Note } from '../shared/notes'

export function downloadDeck(notes: readonly Note[]): void {
  const blob = new Blob([serializeDeck(notes)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const anchor = document.createElement('a')
  anchor.href = url
  anchor.download = DECK_FILENAME
  anchor.style.display = 'none'
  document.body.appendChild(anchor)
  anchor.click()
  anchor.remove()
  URL.revokeObjectURL(url)
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}
