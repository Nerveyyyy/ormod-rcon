import { can } from '@ormod/auth'
import type { DbClient, SQL } from '@ormod/database'
import { and, desc, eq, player, playerNote, user } from '@ormod/database'
import {
  NoteNotFound,
  NoteNotYours,
  PlayerNotFound,
} from '../../../../lib/errors.js'
import type { Handler } from '../../../../lib/server.js'
import { toWire } from '../../../../lib/wire.js'
import type {
  createPlayerNoteSchema,
  deletePlayerNoteSchema,
  listPlayerNotesSchema,
  updatePlayerNoteSchema,
} from './schemas.js'

const ownNote = (organizationId: string, noteId: string, steamId: string) => {
  return and(
    eq(playerNote.id, noteId),
    eq(playerNote.steamId, steamId),
    eq(playerNote.organizationId, organizationId)
  )
}

const findNotes = async (db: DbClient, where: SQL | undefined) => {
  const rows = await db
    .select({
      id: playerNote.id,
      steamId: playerNote.steamId,
      body: playerNote.body,
      createdAt: playerNote.createdAt,
      updatedAt: playerNote.updatedAt,
      authorId: user.id,
      authorName: user.name,
    })
    .from(playerNote)
    .leftJoin(user, eq(user.id, playerNote.authorUserId))
    .where(where)
    .orderBy(desc(playerNote.createdAt), desc(playerNote.id))
  return rows.map(({ authorId, authorName, ...note }) => {
    return {
      ...toWire(note),
      author: authorId ? { id: authorId, name: authorName! } : null,
    }
  })
}

const assertPlayer = async (
  db: DbClient,
  organizationId: string,
  steamId: string
): Promise<void> => {
  const [row] = await db
    .select({ id: player.id })
    .from(player)
    .where(
      and(
        eq(player.organizationId, organizationId),
        eq(player.steamId, steamId)
      )
    )
  if (!row) throw new PlayerNotFound()
}

const assertAuthor = async (
  db: DbClient,
  organizationId: string,
  userId: string,
  noteId: string,
  steamId: string,
  moderator = false
): Promise<void> => {
  const [row] = await db
    .select({ authorUserId: playerNote.authorUserId })
    .from(playerNote)
    .where(ownNote(organizationId, noteId, steamId))
  if (!row) throw new NoteNotFound()
  if (row.authorUserId !== userId && !moderator) throw new NoteNotYours()
}

export const listPlayerNotes: Handler<typeof listPlayerNotesSchema> = async (
  request
) => {
  const { db } = request.server
  const { organizationId } = request.member
  const { steamId } = request.params
  await assertPlayer(db, organizationId, steamId)
  const items = await findNotes(
    db,
    and(
      eq(playerNote.organizationId, organizationId),
      eq(playerNote.steamId, steamId)
    )
  )
  return { items }
}

export const createPlayerNote: Handler<typeof createPlayerNoteSchema> = async (
  request,
  reply
) => {
  const { db } = request.server
  const { organizationId, userId } = request.member
  const { steamId } = request.params
  await assertPlayer(db, organizationId, steamId)
  const [row] = await db
    .insert(playerNote)
    .values({
      organizationId,
      steamId,
      authorUserId: userId,
      body: request.body.body,
    })
    .returning({ id: playerNote.id })
  const [note] = await findNotes(db, eq(playerNote.id, row!.id))
  return reply.code(201).send(note!)
}

export const updatePlayerNote: Handler<typeof updatePlayerNoteSchema> = async (
  request
) => {
  const { db } = request.server
  const { organizationId, userId } = request.member
  const { noteId, steamId } = request.params
  await assertAuthor(db, organizationId, userId, noteId, steamId)
  await db
    .update(playerNote)
    .set({ body: request.body.body })
    .where(eq(playerNote.id, noteId))
  const [note] = await findNotes(db, eq(playerNote.id, noteId))
  return note!
}

export const deletePlayerNote: Handler<typeof deletePlayerNoteSchema> = async (
  request,
  reply
) => {
  const { db } = request.server
  const { organizationId, userId, role } = request.member
  const { noteId, steamId } = request.params
  // owners and admins moderate any note, the author deletes their own
  await assertAuthor(
    db,
    organizationId,
    userId,
    noteId,
    steamId,
    can(role, { player: ['moderate'] })
  )
  await db.delete(playerNote).where(eq(playerNote.id, noteId))
  return reply.code(204).send()
}
