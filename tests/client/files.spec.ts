import assert from 'node:assert/strict'
import { test } from 'vitest'
import { DECK_FILENAME, serializeDeck, type Note } from '../../src/shared/notes'
import { copyText, downloadDeck } from '../../src/client/files'

test('downloadDeck saves the serialized deck through a temporary anchor', async () => {
  const notes: Note[] = [{ id: 'a', category: 'github', title: 'Title', body: 'Body' }]
  const blobs: Blob[] = []
  const revoked: string[] = []
  const clicks: Array<{ download: string; href: string; connected: boolean }> = []
  const originalCreate = URL.createObjectURL
  const originalRevoke = URL.revokeObjectURL
  const originalClick = HTMLAnchorElement.prototype.click
  URL.createObjectURL = (blob: Blob | MediaSource) => {
    blobs.push(blob as Blob)
    return 'blob:dsh-sticky-notes'
  }
  URL.revokeObjectURL = (url: string) => {
    revoked.push(url)
  }
  HTMLAnchorElement.prototype.click = function (this: HTMLAnchorElement) {
    clicks.push({ download: this.download, href: this.href, connected: this.isConnected })
  }
  try {
    downloadDeck(notes)
  } finally {
    URL.createObjectURL = originalCreate
    URL.revokeObjectURL = originalRevoke
    HTMLAnchorElement.prototype.click = originalClick
  }
  assert.equal(blobs.length, 1)
  assert.equal(await blobs[0]?.text(), serializeDeck(notes))
  assert.deepEqual(clicks, [{ download: DECK_FILENAME, href: 'blob:dsh-sticky-notes', connected: true }])
  assert.deepEqual(revoked, ['blob:dsh-sticky-notes'])
  assert.equal(document.querySelectorAll('a').length, 0)
})

test('copyText reports clipboard success and failure', async () => {
  const copied: string[] = []
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async (text: string) => {
        copied.push(text)
      },
    },
  })
  try {
    assert.equal(await copyText('git status'), true)
    assert.deepEqual(copied, ['git status'])
  } finally {
    Reflect.deleteProperty(navigator, 'clipboard')
  }
  Object.defineProperty(navigator, 'clipboard', {
    configurable: true,
    value: {
      writeText: async () => {
        throw new Error('denied')
      },
    },
  })
  try {
    assert.equal(await copyText('git push'), false)
  } finally {
    Reflect.deleteProperty(navigator, 'clipboard')
  }
  assert.equal(await copyText('git pull'), false)
})
