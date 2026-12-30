import { defineTool, ToolArgsError, type ToolDefinition } from '@deepseek-ai/dsh-tools'
import { CATEGORIES, DECK_LOCALES } from '../shared/notes'
import { StickyNoteError, type StickyService, type WriteInput } from './service'

const textOutput = {
  schema: { type: 'string' } as const,
  render: (_args: unknown, value: string) => [{ type: 'text' as const, text: value }],
}

export function createReadTool(service: StickyService): ToolDefinition {
  return defineTool({
    name: 'sticky_notes_read',
    description:
      "Read the sticky notes (tips) shown in the user's chat-panel HUD. Call this before writing to inspect existing notes and ids. Returns stored notes, or the built-in default tips when the user has not customized them yet.",
    parameters: {
      category: {
        type: 'string',
        enum: CATEGORIES,
        description: 'Optional category filter: git (Git practice), github (GitHub collaboration), or other (general reminders).',
      },
      locale: {
        type: 'string',
        enum: DECK_LOCALES,
        description: 'Language of the built-in default tips when no custom deck is stored yet (zh or en); defaults to the last locale seen from the UI.',
      },
    },
    output: textOutput,
    execute(args) {
      return Promise.resolve(JSON.stringify(service.read(args.category, args.locale), null, 2))
    },
  })
}

export function createWriteTool(service: StickyService): ToolDefinition {
  return defineTool({
    name: 'sticky_notes_write',
    description:
      "Create or update one sticky note (tip) shown in the user's chat-panel HUD. Omit id to add a new note; pass an existing id from sticky_notes_read to replace that note's content. Use it to leave the user short, friendly reminders in their own language.",
    parameters: {
      id: { type: 'string', description: 'Existing note id to update; omit to create a new note.' },
      category: {
        type: 'string',
        enum: CATEGORIES,
        description: "Note category: git, github, or other. New notes default to 'other'; updates keep the existing category when omitted.",
      },
      locale: {
        type: 'string',
        enum: DECK_LOCALES,
        description: 'Language of the built-in default tips used as the base on the first write (zh or en); defaults to the last locale seen from the UI.',
      },
      title: { type: 'string', required: true, description: 'Short headline for the tip; must not be empty.' },
      body: { type: 'string', required: true, description: 'Short plain-language explanation; must not be empty.' },
      code: { type: 'string', description: 'Optional copyable prompt or command; omit or leave empty for none.' },
    },
    output: textOutput,
    execute(args) {
      const input: WriteInput = { title: args.title, body: args.body }
      if (args.id !== undefined) input.id = args.id
      if (args.category !== undefined) input.category = args.category
      if (args.locale !== undefined) input.locale = args.locale
      if (args.code !== undefined) input.code = args.code
      try {
        return Promise.resolve(JSON.stringify(service.write(input), null, 2))
      } catch (error) {
        if (error instanceof StickyNoteError) throw new ToolArgsError([error.message])
        throw error
      }
    },
  })
}
