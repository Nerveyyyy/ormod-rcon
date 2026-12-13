import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { timeText } from '@/features/automation/schedule-model'
import { isSteamId } from '@/lib/steam-id'
import { dateTime, duration } from '@/lib/time'
import { m } from '@/paraglide/messages.js'

export interface ServerName {
  id: string
  name: string
}

export interface DetailItem {
  key: string
  label: ReactNode
  value: ReactNode
}

const ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/

const LABELS: Record<string, () => string> = {
  tz: m.audit_detail_tz,
  runAt: m.audit_detail_run_at,
  everyMs: m.audit_detail_every,
  serverIds: m.automation_servers,
  params: m.audit_detail_params,
  steamId: m.players_player_title,
  message: m.audit_detail_message,
  reason: m.audit_detail_reason,
  permission: m.audit_detail_permission,
  weather: m.audit_detail_weather,
  time: m.audit_detail_time,
}

const isEmpty = (value: unknown): boolean => {
  if (value === null || value === undefined || value === '') return true
  if (Array.isArray(value)) return value.length === 0
  return typeof value === 'object' && Object.keys(value).length === 0
}

const plain = (value: unknown): string => {
  if (typeof value === 'string') {
    return ISO.test(value) && !Number.isNaN(Date.parse(value))
      ? dateTime(value)
      : value
  }
  if (typeof value === 'boolean') {
    return value ? m.audit_detail_yes() : m.audit_detail_no()
  }
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

const formatValue = (
  key: string,
  value: unknown,
  servers: ServerName[]
): ReactNode => {
  if (key === 'serverIds' && Array.isArray(value)) {
    return value
      .map((id) => {
        return (
          servers.find((server) => {
            return server.id === id
          })?.name ?? String(id)
        )
      })
      .join(', ')
  }
  if (key === 'everyMs' && typeof value === 'number') return duration(value)
  if (key === 'time' && typeof value === 'number') return timeText(value)
  if (key === 'steamId' && typeof value === 'string' && isSteamId(value)) {
    return (
      <Link
        to="/players/$steamId"
        params={{ steamId: value }}
        className="font-mono underline-offset-4 hover:underline"
      >
        {value}
      </Link>
    )
  }
  if (key === 'params' && typeof value === 'object' && value) {
    return <DetailList details={value} servers={servers} />
  }
  return plain(value)
}

export const detailItems = (
  details: unknown,
  servers: ServerName[] = []
): DetailItem[] => {
  if (details === null || typeof details !== 'object') return []
  return Object.entries(details).flatMap(([key, value]) => {
    // an empty serverIds is every server
    if (key === 'serverIds' && Array.isArray(value) && value.length === 0) {
      return [
        {
          key,
          label: m.automation_servers(),
          value: m.automation_servers_all(),
        },
      ]
    }
    if (isEmpty(value)) return []
    const known = LABELS[key]
    return [
      {
        key,
        label: known ? (
          known()
        ) : (
          <span className="font-mono text-[13px] text-dim">{key}</span>
        ),
        value: formatValue(key, value, servers),
      },
    ]
  })
}

const DetailList = ({
  details,
  servers,
}: {
  details: object
  servers: ServerName[]
}): JSX.Element => {
  return (
    <dl className="space-y-1">
      {detailItems(details, servers).map((item) => {
        return (
          <div key={item.key} className="flex gap-3">
            <dt className="shrink-0 text-muted">{item.label}</dt>
            <dd className="min-w-0 break-words">{item.value}</dd>
          </div>
        )
      })}
    </dl>
  )
}
