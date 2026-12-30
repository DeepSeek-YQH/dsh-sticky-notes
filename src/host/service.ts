import { createNoteId, defaultNotes, type DefaultDeckLocale, type Note, type NoteCategory } from '../shared/notes'
import type { DeckStore } from './store'

export class StickyNoteError extends Error {}

export interface ReadResult {
  source: 'stored' | 'default'
  locale: DefaultDeckLocale
  notes: Note[]
}

export interface WriteInput {
  id?: string
  category?: NoteCategory
  locale?: DefaultDeckLocale
  title: string
  body: string
  code?: string
}

export interface WriteResult {
  action: 'created' | 'updated'
  note: Note
  total: number
}

export class StickyService {
  locale: DefaultDeckLocale = 'en'

  constructor(readonly store: DeckStore) {}

  setLocale(locale: string): void {
    this.locale = locale.toLowerCase().startsWith('zh') ? 'zh' : 'en'
  }

  snapshot(): { stored: boolean; notes: Note[] } {
    const stored = this.store.readStored()
    return stored === null ? { stored: false, notes: [] } : { stored: true, notes: stored }
  }

  read(category?: NoteCategory, locale?: DefaultDeckLocale): ReadResult {
    const active = locale ?? this.locale
    const stored = this.store.readStored()
    const base = stored ?? defaultNotes(active)
    return {
      source: stored === null ? 'default' : 'stored',
      locale: active,
      notes: category === undefined ? base : base.filter(note => note.category === category),
    }
  }

  write(input: WriteInput): WriteResult {
    const title = input.title.trim()
    if (title === '') throw new StickyNoteError('title must not be empty.')
    const body = input.body.trim()
    if (body === '') throw new StickyNoteError('body must not be empty.')
    const code = (input.code ?? '').trim()
    const stored = this.store.readStored()
    const base = stored ?? defaultNotes(input.locale ?? this.locale)
    const id = input.id?.trim() ?? ''
    if (id !== '') {
      const existing = base.find(note => note.id === id)
      if (existing === undefined) throw new StickyNoteError(`note "${id}" does not exist; call sticky_notes_read to list ids.`)
      const note: Note = {
        id,
        category: input.category ?? existing.category,
        title,
        body,
        ...(code === '' ? {} : { code }),
      }
      const notes = base.map(item => (item.id === id ? note : item))
      this.store.write(notes)
      return { action: 'updated', note, total: notes.length }
    }
    const note: Note = {
      id: createNoteId(),
      category: input.category ?? 'other',
      title,
      body,
      ...(code === '' ? {} : { code }),
    }
    const notes = [...base, note]
    this.store.write(notes)
    return { action: 'created', note, total: notes.length }
  }

  replace(notes: Note[]): void {
    this.store.write(notes)
  }

  reset(): void {
    this.store.clear()
  }
}
