import assert from 'node:assert/strict'
import { Context, type Fiber } from '@deepseek-ai/cordis'
import type { ToolDefinition } from '@deepseek-ai/dsh-tools'
import type { WebResourceRoute, WebRoute } from '@deepseek-ai/dsh-host-webserver'
import { test } from 'vitest'
import { apply, inject, name } from '../../src/host/index'
import { DECK_ROUTE, PLUGIN_ID } from '../../src/shared/notes'

class FakeTools {
  registered: ToolDefinition[] = []

  register(definition: ToolDefinition): () => void {
    this.registered.push(definition)
    return () => {
      const index = this.registered.indexOf(definition)
      if (index >= 0) this.registered.splice(index, 1)
    }
  }
}

class FakeWebServer {
  routes: Array<WebRoute | WebResourceRoute> = []

  register(route: WebRoute | WebResourceRoute): () => void {
    this.routes.push(route)
    return () => {
      const index = this.routes.indexOf(route)
      if (index >= 0) this.routes.splice(index, 1)
    }
  }
}

interface Boot {
  ctx: Context
  fiber: Fiber
  tools: FakeTools
  webServer: FakeWebServer
}

async function boot(): Promise<Boot> {
  const ctx = new Context()
  const tools = new FakeTools()
  const webServer = new FakeWebServer()
  ctx.provide('tools', tools)
  ctx.provide('webServer', webServer)
  const fiber = await ctx.plugin({ name, inject, apply })
  return { ctx, fiber, tools, webServer }
}

test('registers the read/write tools and the authenticated deck route', async () => {
  assert.equal(name, PLUGIN_ID)
  assert.deepEqual(inject, ['tools', 'webServer'])
  const { fiber, tools, webServer } = await boot()
  assert.deepEqual(tools.registered.map(tool => tool.name).sort(), ['sticky_notes_read', 'sticky_notes_write'])
  assert.equal(webServer.routes.length, 1)
  const route = webServer.routes[0]
  assert.ok(route !== undefined)
  assert.equal(route.path, DECK_ROUTE)
  assert.equal(route.auth, 'required')
  await fiber.dispose()
  assert.equal(tools.registered.length, 0)
  assert.equal(webServer.routes.length, 0)
})
