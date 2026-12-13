import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  createPlayerNoteSchema,
  deletePlayerNoteSchema,
  listPlayerNotesSchema,
  updatePlayerNoteSchema,
} from './schemas.js'
import {
  createPlayerNote,
  deletePlayerNote,
  listPlayerNotes,
  updatePlayerNote,
} from './service.js'

const notes: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { player: ['read'] } },
      schema: {
        operationId: 'listPlayerNotes',
        tags: ['players'],
        summary: 'List the notes on a player',
        ...listPlayerNotesSchema,
      },
    },
    listPlayerNotes
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { player: ['note'] },
        audit: { action: 'note.create', target: 'id', label: 'steamId' },
      },
      schema: {
        operationId: 'createPlayerNote',
        tags: ['players'],
        summary: 'Add a note to a player',
        ...createPlayerNoteSchema,
      },
    },
    createPlayerNote
  )

  fastify.patch(
    '/:noteId',
    {
      config: {
        permissions: { player: ['note'] },
        audit: { action: 'note.update', target: 'noteId', label: 'steamId' },
      },
      schema: {
        operationId: 'updatePlayerNote',
        tags: ['players'],
        summary: 'Edit your note on a player',
        ...updatePlayerNoteSchema,
      },
    },
    updatePlayerNote
  )

  fastify.delete(
    '/:noteId',
    {
      config: {
        permissions: { player: ['note'] },
        audit: { action: 'note.delete', target: 'noteId', label: 'steamId' },
      },
      schema: {
        operationId: 'deletePlayerNote',
        tags: ['players'],
        summary: 'Delete a note, your own or any as an owner or admin',
        ...deletePlayerNoteSchema,
      },
    },
    deletePlayerNote
  )
}

export default notes
