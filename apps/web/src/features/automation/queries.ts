import type {
  CreateScheduleBody,
  Schedule,
  SchedulePage,
  UpdateScheduleBody,
} from '@ormod/api/schemas/schedules'
import type {
  CreateWebhookBody,
  UpdateWebhookBody,
  Webhook,
  WebhookPage,
} from '@ormod/api/schemas/webhooks'
import {
  infiniteQueryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'

const AUTOMATION_KEY = ['automation'] as const

export type { Schedule, Webhook }
export type WebhookKind = Webhook['kind']
export type ScheduleAction = Schedule['action']
export type WebhookBody = z.input<typeof CreateWebhookBody>
export type WebhookPatch = z.input<typeof UpdateWebhookBody>
export type ScheduleBody = z.input<typeof CreateScheduleBody>
export type SchedulePatch = z.input<typeof UpdateScheduleBody>

const webhookPath = (id: string): string => {
  return `/api/webhooks/${encodeURIComponent(id)}`
}

const schedulePath = (id: string): string => {
  return `/api/schedules/${encodeURIComponent(id)}`
}

export const webhooksQueryOptions = (enabled: boolean) => {
  return infiniteQueryOptions({
    queryKey: [...AUTOMATION_KEY, 'webhooks'],
    queryFn: ({ pageParam }) => {
      return api<WebhookPage>('/api/webhooks', {
        query: { limit: 50, cursor: pageParam },
      })
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (page) => {
      return page.nextCursor ?? undefined
    },
    enabled,
  })
}

export const schedulesQueryOptions = infiniteQueryOptions({
  queryKey: [...AUTOMATION_KEY, 'schedules'],
  queryFn: ({ pageParam }) => {
    return api<SchedulePage>('/api/schedules', {
      query: { limit: 50, cursor: pageParam },
    })
  },
  initialPageParam: undefined as string | undefined,
  getNextPageParam: (page) => {
    return page.nextCursor ?? undefined
  },
})

const useInvalidate = (part: 'webhooks' | 'schedules') => {
  const queryClient = useQueryClient()
  return (): Promise<void> => {
    return queryClient.invalidateQueries({
      queryKey: [...AUTOMATION_KEY, part],
    })
  }
}

export const useCreateWebhook = () => {
  const onSuccess = useInvalidate('webhooks')
  return useMutation({
    mutationFn: (body: WebhookBody) => {
      return api<Webhook>('/api/webhooks', { method: 'POST', body })
    },
    onSuccess,
  })
}

export const useUpdateWebhook = (id: string) => {
  const onSuccess = useInvalidate('webhooks')
  return useMutation({
    mutationFn: (body: WebhookPatch) => {
      return api<Webhook>(webhookPath(id), { method: 'PATCH', body })
    },
    onSuccess,
  })
}

export const useDeleteWebhook = () => {
  const onSuccess = useInvalidate('webhooks')
  return useMutation({
    mutationFn: (id: string) => {
      return api<undefined>(webhookPath(id), { method: 'DELETE' })
    },
    onSuccess,
  })
}

export const useTestWebhook = () => {
  return useMutation({
    mutationFn: (id: string) => {
      return api<undefined>(`${webhookPath(id)}/test`, { method: 'POST' })
    },
  })
}

export const useCreateSchedule = () => {
  const onSuccess = useInvalidate('schedules')
  return useMutation({
    mutationFn: (body: ScheduleBody) => {
      return api<Schedule>('/api/schedules', { method: 'POST', body })
    },
    onSuccess,
  })
}

export const useUpdateSchedule = (id: string) => {
  const onSuccess = useInvalidate('schedules')
  return useMutation({
    mutationFn: (body: SchedulePatch) => {
      return api<Schedule>(schedulePath(id), { method: 'PATCH', body })
    },
    onSuccess,
  })
}

export const useDeleteSchedule = () => {
  const onSuccess = useInvalidate('schedules')
  return useMutation({
    mutationFn: (id: string) => {
      return api<undefined>(schedulePath(id), { method: 'DELETE' })
    },
    onSuccess,
  })
}
