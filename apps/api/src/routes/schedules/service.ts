import { can, hasRole } from '@ormod/auth'
import type { DbClient, SQL } from '@ormod/database'
import { and, eq, ilike, schedule } from '@ormod/database'
import { getNextMillis } from 'bullmq'
import { assertServers } from '#lib/assert-server.js'
import { InvalidCron, PermissionDenied, ScheduleNotFound } from '#lib/errors.js'
import { escapeLike, paginate } from '#lib/paginate.js'
import type { Handler } from '#lib/server.js'
import type {
  createScheduleSchema,
  deleteScheduleSchema,
  getScheduleSchema,
  listSchedulesSchema,
  Schedule,
  ScheduleJob,
  updateScheduleSchema,
} from './schemas.js'

type Row = typeof schedule.$inferSelect

const toSchedule = (row: Row, nextRuns: Map<string, number>): Schedule => {
  const next = nextRuns.get(row.id)
  return {
    id: row.id,
    name: row.name,
    enabled: row.enabled,
    serverIds: row.serverIds,
    pattern: row.pattern,
    tz: row.tz,
    everyMs: row.everyMs,
    runAt: row.runAt?.toISOString() ?? null,
    nextRunAt:
      row.enabled && next !== undefined ? new Date(next).toISOString() : null,
    createdByUserId: row.createdByUserId,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
    ...({ action: row.action, params: row.params } as ScheduleJob),
  }
}

const ownSchedule = (organizationId: string, scheduleId: string) => {
  return and(
    eq(schedule.id, scheduleId),
    eq(schedule.organizationId, organizationId)
  )
}

type Action = ScheduleJob['action']

// what the matching route asks for, so a schedule cannot do more than its
// author could by hand
export const ACTION_PERMISSIONS: Record<Action, Parameters<typeof can>[1]> = {
  announce: { server: ['operate'] },
  set_time: { server: ['manage'] },
  set_weather: { server: ['manage'] },
  update_settings: { server: ['manage'] },
  respawn_loot: { server: ['manage'] },
  shutdown: { server: ['shutdown'] },
  message_player: { server: ['operate'] },
  kick_player: { server: ['operate'] },
  teleport_player: { server: ['operate'] },
  add_to_whitelist: { server: ['manage'] },
  remove_from_whitelist: { server: ['manage'] },
  set_admin: { server: ['permissions'] },
  remove_admin: { server: ['permissions'] },
}

interface Job {
  action?: Action
  params?: unknown
}

// setting the game's server level is the owner's call, scheduled or not
const checkJobs = (role: string, ...jobs: Job[]) => {
  for (const { action, params } of jobs) {
    if (!action) continue
    if (!can(role, ACTION_PERMISSIONS[action])) throw new PermissionDenied()
    const level = (params as { permission?: string } | null)?.permission
    if (
      action === 'set_admin' &&
      level === 'server' &&
      !hasRole(role, 'owner')
    ) {
      throw new PermissionDenied()
    }
  }
}

const toRunAt = (runAt: string | null | undefined) => {
  return runAt === undefined || runAt === null ? runAt : new Date(runAt)
}

const checkCron = (
  pattern: string | null | undefined,
  tz: string | null | undefined
): void => {
  if (!pattern) return
  try {
    if (
      getNextMillis(Date.now(), { pattern, tz: tz ?? undefined }) !== undefined
    ) {
      return
    }
  } catch {
    // a bad pattern or time zone throws
  }
  throw new InvalidCron()
}

const findSchedule = async (
  db: DbClient,
  organizationId: string,
  scheduleId: string
): Promise<Row> => {
  const [row] = await db
    .select()
    .from(schedule)
    .where(ownSchedule(organizationId, scheduleId))
  if (!row) throw new ScheduleNotFound()
  return row
}

export const listSchedules: Handler<typeof listSchedulesSchema> = async (
  request
) => {
  const { db, schedules } = request.server
  const query = request.query
  const filters: (SQL | undefined)[] = [
    eq(schedule.organizationId, request.member.organizationId),
  ]
  if (query.q) filters.push(ilike(schedule.name, `%${escapeLike(query.q)}%`))

  const { items, nextCursor } = await paginate(
    query,
    {
      sortColumns: { name: schedule.name, createdAt: schedule.createdAt },
      idColumn: schedule.id,
      where: and(...filters),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(schedule)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  const nextRuns = await schedules.nextRuns()
  return {
    items: items.map((row) => {
      return toSchedule(row, nextRuns)
    }),
    nextCursor,
  }
}

export const createSchedule: Handler<typeof createScheduleSchema> = async (
  request,
  reply
) => {
  const { db, schedules } = request.server
  const { organizationId, userId, role } = request.member
  checkJobs(role, request.body)
  checkCron(request.body.pattern, request.body.tz)
  await assertServers(db, organizationId, request.body.serverIds)
  const [row] = await db
    .insert(schedule)
    .values({
      ...request.body,
      runAt: toRunAt(request.body.runAt),
      organizationId,
      createdByUserId: userId,
    })
    .returning()
  await schedules.sync(row!)
  return reply.code(201).send(toSchedule(row!, await schedules.nextRuns()))
}

export const getSchedule: Handler<typeof getScheduleSchema> = async (
  request
) => {
  const { db, schedules } = request.server
  return toSchedule(
    await findSchedule(
      db,
      request.member.organizationId,
      request.params.scheduleId
    ),
    await schedules.nextRuns()
  )
}

export const updateSchedule: Handler<typeof updateScheduleSchema> = async (
  request
) => {
  const { db, schedules } = request.server
  const { organizationId, role } = request.member
  const current = await findSchedule(
    db,
    organizationId,
    request.params.scheduleId
  )
  checkJobs(role, current, request.body)
  checkCron(request.body.pattern, request.body.tz)
  if (request.body.serverIds) {
    await assertServers(db, organizationId, request.body.serverIds)
  }
  if (Object.keys(request.body).length === 0) {
    return toSchedule(current, await schedules.nextRuns())
  }
  const [row] = await db
    .update(schedule)
    .set({ ...request.body, runAt: toRunAt(request.body.runAt) })
    .where(eq(schedule.id, current.id))
    .returning()
  await schedules.sync(row!)
  return toSchedule(row!, await schedules.nextRuns())
}

export const deleteSchedule: Handler<typeof deleteScheduleSchema> = async (
  request
) => {
  const { db, schedules } = request.server
  const { organizationId, role } = request.member
  const current = await findSchedule(
    db,
    organizationId,
    request.params.scheduleId
  )
  checkJobs(role, current)
  const deleted = toSchedule(current, await schedules.nextRuns())
  await db.delete(schedule).where(eq(schedule.id, current.id))
  await schedules.remove(current.id)
  return deleted
}
