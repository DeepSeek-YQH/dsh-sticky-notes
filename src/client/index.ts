import type { Context } from '@deepseek-ai/cordis'
import { PLUGIN_ID } from '../shared/notes'
import { createStickyApi } from './api'
import { DICTS } from './i18n'
import { StickyHud, type LocaleSnapshotLike, type Translator } from './sticky-hud'

export interface SnapshotSource<T> {
  getSnapshot(): T
  subscribe(listener: () => void): () => void
}

export interface LocaleService extends SnapshotSource<LocaleSnapshotLike> {
  register(ns: string, dicts: Record<string, Record<string, string>>): () => void
  bind(ns: string): Translator
}

export interface SlotRegistration {
  name: string
  id?: string
  order?: number
  locale?: string
  inject?: () => Record<string, unknown>
}

export interface SlotsService {
  inject(name: string, callback: () => unknown): unknown
  register(registration: SlotRegistration, component: (props: never) => unknown): unknown
}

export type ClientCtx = Context & {
  slots: SlotsService
  locale: LocaleService
}

export const inject = ['slots', 'locale']

export function apply(ctx: ClientCtx): void {
  ctx.effect(() => ctx.locale.register(PLUGIN_ID, DICTS), 'dsh-sticky-notes: dictionaries')
  ctx.slots.inject('conversation.input.dock', () =>
    ctx.slots.register(
      {
        name: 'conversation.input.dock',
        id: PLUGIN_ID,
        order: 30,
        locale: PLUGIN_ID,
        inject: () => ({ hooks: { locale: ctx.locale }, api: createStickyApi() }),
      },
      StickyHud,
    ),
  )
}
