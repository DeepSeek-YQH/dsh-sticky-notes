/// <reference types="node" />
import { existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { homedir } from 'node:os'
import { dirname, join } from 'node:path'
import { parseDeckValue, serializeDeck, type Note } from '../shared/notes'

export class DeckStoreError extends Error {}

export function resolveDeckPath(env: NodeJS.ProcessEnv = process.env): string {
  const dshHome = env.DSH_HOME?.trim()
  if (dshHome !== undefined && dshHome !== '') return join(dshHome, 'dsh-sticky-notes', 'deck.json')
  return join(homedir(), '.dsh', 'dsh-sticky-notes', 'deck.json')
}

export class DeckStore {
  constructor(readonly path: string = resolveDeckPath()) {}

  readStored(): Note[] | null {
    if (!existsSync(this.path)) return null
    let value: unknown
    try {
      value = JSON.parse(readFileSync(this.path, 'utf8'))
    } catch {
      throw new DeckStoreError(`Unable to read sticky notes at ${this.path}.`)
    }
    const parsed = parseDeckValue(value)
    if (!parsed.ok) throw new DeckStoreError(`Sticky notes at ${this.path} are invalid (${parsed.error}).`)
    return parsed.notes
  }

  write(notes: readonly Note[]): void {
    mkdirSync(dirname(this.path), { recursive: true, mode: 0o700 })
    const temporary = `${this.path}.${process.pid}.tmp`
    writeFileSync(temporary, `${serializeDeck(notes)}\n`, { mode: 0o600 })
    renameSync(temporary, this.path)
  }

  clear(): void {
    if (existsSync(this.path)) rmSync(this.path)
  }
}
