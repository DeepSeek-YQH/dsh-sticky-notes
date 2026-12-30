import type { Context } from '@deepseek-ai/cordis'
import type {} from '@deepseek-ai/dsh-host-webserver'
import { PLUGIN_ID } from '../shared/notes'
import { createDeckRoute } from './route'
import { StickyService } from './service'
import { DeckStore } from './store'
import { createReadTool, createWriteTool } from './tools'

export const name = PLUGIN_ID
export const inject = ['tools', 'webServer']

export function apply(ctx: Context): void {
  const service = new StickyService(new DeckStore())
  ctx.effect(() => ctx.tools.register(createReadTool(service)), 'dsh-sticky-notes: read tool')
  ctx.effect(() => ctx.tools.register(createWriteTool(service)), 'dsh-sticky-notes: write tool')
  ctx.effect(() => ctx.webServer.register(createDeckRoute(service)), 'dsh-sticky-notes: deck route')
}
