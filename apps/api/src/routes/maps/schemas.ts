import { z } from 'zod'
import { NoContent, PgText } from '#lib/schemas.js'

const Point = z.tuple([z.number(), z.number()])

const Base64 = z.base64()

const Colour = z.string().regex(/^#[0-9a-f]{6}$/i)

export const MapFile = z
  .object({
    format: z.literal(1),
    seed: PgText.pipe(z.string().min(1).max(100)),
    gameVersion: PgText.pipe(z.string().min(1).max(50)),
    limit: z.number(),
    water: z.number(),
    half: z.number(),
    step: z.number(),
    cols: z.int().min(2).max(4096),
    // int16 little endian, each value the change from the one before, in
    // tenths of a metre
    heights: Base64,
    ground: z.object({
      step: z.number(),
      cols: z.int().min(2).max(2048),
      colors: z.array(Colour).length(8),
      cells: Base64,
      trees: Base64,
    }),
    towns: z.array(
      z.object({ name: PgText, x: z.number(), z: z.number(), size: z.number() })
    ),
    roads: z.array(
      z.object({
        type: z.enum(['track', 'rural', 'city', 'highway', 'powerline']),
        points: z.array(Point),
      })
    ),
    plots: z.array(
      z.object({
        name: PgText,
        safe: z.boolean().optional(),
        x: z.number(),
        z: z.number(),
        outline: z.array(Point),
        buildings: z.array(z.array(z.number()).length(8)),
      })
    ),
  })
  .superRefine((file, ctx) => {
    const sizes = [
      ['heights', file.heights, file.cols * file.cols * 2],
      ['ground.cells', file.ground.cells, file.ground.cols ** 2],
      ['ground.trees', file.ground.trees, file.ground.cols ** 2],
    ] as const
    for (const [path, value, bytes] of sizes) {
      if (Buffer.from(value, 'base64').length !== bytes) {
        ctx.addIssue({
          code: 'custom',
          message: `${path} has the wrong length`,
        })
      }
    }
  })

export type MapFile = z.output<typeof MapFile>

export const WorldMap = z.object({
  seed: z.string(),
  gameVersion: z.string(),
  size: z.int(),
  uploadedAt: z.iso.datetime(),
})

export type WorldMap = z.output<typeof WorldMap>

export const MapParams = z.object({ seed: PgText })

export const listMapsSchema = {
  response: { 200: z.object({ items: z.array(WorldMap) }) },
}

export const getMapFileSchema = { params: MapParams }

export const uploadMapSchema = { response: { 200: WorldMap } }

export const deleteMapSchema = {
  params: MapParams,
  response: { 204: NoContent },
}
