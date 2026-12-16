import { promisify } from 'node:util'
import { gunzip } from 'node:zlib'
import { and, desc, eq, sql, worldMap } from '@ormod/database'
import { MapFileInvalid, MapNotFound } from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type {
  deleteMapSchema,
  getMapFileSchema,
  listMapsSchema,
  uploadMapSchema,
} from './schemas.js'
import { MapFile } from './schemas.js'

const unzip = promisify(gunzip)

const MAX_UNPACKED_BYTES = 64 * 1024 * 1024

const summary = {
  seed: worldMap.seed,
  gameVersion: worldMap.gameVersion,
  size: sql<number>`octet_length(${worldMap.data})`.as('size'),
  uploadedAt: worldMap.uploadedAt,
}

const ownMap = (organizationId: string, seed: string) => {
  return and(
    eq(worldMap.organizationId, organizationId),
    eq(worldMap.seed, seed)
  )
}

export const listMaps: Handler<typeof listMapsSchema> = async (request) => {
  const rows = await request.server.db
    .select(summary)
    .from(worldMap)
    .where(eq(worldMap.organizationId, request.member.organizationId))
    .orderBy(desc(worldMap.uploadedAt))
  return { items: rows.map(toWire) }
}

export const getMapFile: Handler<typeof getMapFileSchema> = async (
  request,
  reply
) => {
  const [row] = await request.server.db
    .select({ data: worldMap.data })
    .from(worldMap)
    .where(ownMap(request.member.organizationId, request.params.seed))
  if (!row) throw new MapNotFound()
  // the stored gzip goes out as it is, the browser unpacks it
  return reply
    .type('application/json; charset=utf-8')
    .header('content-encoding', 'gzip')
    .header('cache-control', 'private, no-cache')
    .send(row.data)
}

export const uploadMap: Handler<typeof uploadMapSchema> = async (request) => {
  const data = request.body as Buffer
  let file: MapFile
  try {
    const unpacked = await unzip(data, { maxOutputLength: MAX_UNPACKED_BYTES })
    file = MapFile.parse(JSON.parse(unpacked.toString('utf8')))
  } catch {
    // any failure to read the file is the caller's file, not a server error
    throw new MapFileInvalid()
  }
  const values = {
    organizationId: request.member.organizationId,
    seed: file.seed,
    gameVersion: file.gameVersion,
    data,
    uploadedAt: new Date(),
  }
  const [row] = await request.server.db
    .insert(worldMap)
    .values(values)
    .onConflictDoUpdate({
      target: [worldMap.organizationId, worldMap.seed],
      set: {
        gameVersion: values.gameVersion,
        data,
        uploadedAt: values.uploadedAt,
      },
    })
    .returning({ ...summary })
  return toWire(row!)
}

export const deleteMap: Handler<typeof deleteMapSchema> = async (
  request,
  reply
) => {
  const rows = await request.server.db
    .delete(worldMap)
    .where(ownMap(request.member.organizationId, request.params.seed))
    .returning({ seed: worldMap.seed })
  if (!rows[0]) throw new MapNotFound()
  return reply.code(204).send()
}
