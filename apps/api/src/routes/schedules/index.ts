import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  createScheduleSchema,
  deleteScheduleSchema,
  getScheduleSchema,
  listSchedulesSchema,
  updateScheduleSchema,
} from './schemas.js'
import {
  createSchedule,
  deleteSchedule,
  getSchedule,
  listSchedules,
  updateSchedule,
} from './service.js'

const schedules: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { schedule: ['read'] } },
      schema: {
        operationId: 'listSchedules',
        tags: ['schedules'],
        summary: 'List schedules',
        ...listSchedulesSchema,
      },
    },
    listSchedules
  )

  fastify.post(
    '',
    {
      config: {
        permissions: { schedule: ['create'] },
        audit: { action: 'schedule.create', target: 'id', label: 'name' },
      },
      schema: {
        operationId: 'createSchedule',
        tags: ['schedules'],
        summary: 'Add a schedule',
        ...createScheduleSchema,
      },
    },
    createSchedule
  )

  fastify.get(
    '/:scheduleId',
    {
      config: { permissions: { schedule: ['read'] } },
      schema: {
        operationId: 'getSchedule',
        tags: ['schedules'],
        summary: 'Get a schedule',
        ...getScheduleSchema,
      },
    },
    getSchedule
  )

  fastify.patch(
    '/:scheduleId',
    {
      config: {
        permissions: { schedule: ['update'] },
        audit: {
          action: 'schedule.update',
          target: 'scheduleId',
          label: 'name',
        },
      },
      schema: {
        operationId: 'updateSchedule',
        tags: ['schedules'],
        summary: 'Update a schedule',
        ...updateScheduleSchema,
      },
    },
    updateSchedule
  )

  fastify.delete(
    '/:scheduleId',
    {
      config: {
        permissions: { schedule: ['delete'] },
        audit: {
          action: 'schedule.delete',
          target: 'scheduleId',
          label: 'name',
        },
      },
      schema: {
        operationId: 'deleteSchedule',
        tags: ['schedules'],
        summary: 'Delete a schedule',
        ...deleteScheduleSchema,
      },
    },
    deleteSchedule
  )
}

export default schedules
