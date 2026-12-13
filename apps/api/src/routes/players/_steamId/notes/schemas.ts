import { z } from 'zod'
import { NoContent, PgText } from '../../../../lib/schemas.js'
import { SteamIdParams } from '../../schemas.js'

export const NoteParams = SteamIdParams.extend({ noteId: PgText })

export const NoteBody = z.object({
  body: PgText.trim().min(1).max(2000),
})

export const Note = z.object({
  id: z.string(),
  steamId: z.string(),
  body: z.string(),
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
  // null once the author's account is gone
  author: z.object({ id: z.string(), name: z.string() }).nullable(),
})

export const NoteList = z.object({ items: z.array(Note) })

export const listPlayerNotesSchema = {
  params: SteamIdParams,
  response: { 200: NoteList },
}

export const createPlayerNoteSchema = {
  params: SteamIdParams,
  body: NoteBody,
  response: { 201: Note },
}

export const updatePlayerNoteSchema = {
  params: NoteParams,
  body: NoteBody,
  response: { 200: Note },
}

export const deletePlayerNoteSchema = {
  params: NoteParams,
  response: { 204: NoContent },
}
