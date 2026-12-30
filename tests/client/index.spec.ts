import assert from 'node:assert/strict'
import { test } from 'vitest'
import { PLUGIN_ID } from '../../src/shared/notes'
import { apply, inject } from '../../src/client/index'
import { StickyHud } from '../../src/client/sticky-hud'
import { TestClientCtx } from './harness'

test('inject declares the required client services', () => {
  assert.deepEqual(inject, ['slots', 'locale'])
})

test('apply registers the dictionaries and the conversation dock entry', () => {
  const harness = new TestClientCtx()
  apply(harness.toCtx())
  assert.ok(harness.locale.dicts.has(PLUGIN_ID))
  assert.deepEqual([...harness.slots.injected.keys()], ['conversation.input.dock'])
  assert.equal(harness.slots.registered.length, 1)
  const entry = harness.slots.registered[0]
  assert.ok(entry !== undefined)
  assert.equal(entry.spec.name, 'conversation.input.dock')
  assert.equal(entry.spec.id, PLUGIN_ID)
  assert.equal(entry.spec.order, 30)
  assert.equal(entry.spec.locale, PLUGIN_ID)
  assert.equal(entry.component, StickyHud)
  assert.equal(typeof entry.spec.inject, 'function')
  const face = (entry.spec.inject as () => Record<string, unknown>)()
  assert.deepEqual(face.hooks, { locale: harness.locale })
  const api = face.api as Record<string, unknown>
  assert.equal(typeof api.load, 'function')
  assert.equal(typeof api.save, 'function')
  assert.equal(typeof api.reset, 'function')
})
