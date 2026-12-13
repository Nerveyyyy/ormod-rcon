import { IconChevronDown } from '@tabler/icons-react'
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { Fragment, useState } from 'react'
import { Button } from '@/components/ui/button'
import { KeyValue } from '@/components/ui/key-value'
import { shortSteamId } from '@/components/ui/steam-id'
import { DROP, TABLE, TH } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { errorMessage } from '@/lib/errors'
import { isSteamId } from '@/lib/steam-id'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { auditActionLabel } from './actions'
import type { AuditRow } from './queries'

interface ServerName {
  id: string
  name: string
}

// "via MCP", "schedule", or nothing for a person at the dashboard
export const actorNote = (row: AuditRow): string | null => {
  if (row.actorType === 'schedule') return m.audit_note_schedule()
  if (row.actorType === 'system') return m.audit_note_system()
  if (row.actorType === 'mcp' || row.channel === 'mcp') {
    return m.audit_note_mcp()
  }
  return null
}

const detailText = (value: unknown): string => {
  if (typeof value === 'string') return value
  if (value === null || value === undefined) return ''
  if (typeof value === 'object') return JSON.stringify(value)
  return String(value)
}

export const detailItems = (
  details: unknown
): { label: string; value: string }[] => {
  if (details === null || typeof details !== 'object') return []
  return Object.entries(details).map(([label, value]) => {
    return { label, value: detailText(value) }
  })
}

const Target = ({
  row,
  servers,
}: {
  row: AuditRow
  servers: ServerName[]
}): ReactNode => {
  if (!row.target) return null
  if (isSteamId(row.target)) {
    return (
      <Link
        to="/players/$steamId"
        params={{ steamId: row.target }}
        className="underline-offset-4 hover:underline"
      >
        {row.targetLabel ?? shortSteamId(row.target)}
      </Link>
    )
  }
  const server = servers.find((item) => {
    return item.id === row.target
  })
  if (server) {
    return (
      <Link
        to="/servers/$serverId"
        params={{ serverId: server.id }}
        className="underline-offset-4 hover:underline"
      >
        {row.targetLabel ?? server.name}
      </Link>
    )
  }
  return row.targetLabel ? <span>{row.targetLabel}</span> : null
}

interface Props {
  query: UseInfiniteQueryResult<InfiniteData<{ items: AuditRow[] }>>
  servers: ServerName[]
}

export const AuditTable = ({ query, servers }: Props): JSX.Element => {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const rows =
    query.data?.pages.flatMap((page) => {
      return page.items
    }) ?? []

  if (query.status === 'pending') {
    return <p className="py-3 text-sm text-muted">{m.common_loading()}</p>
  }
  if (query.status === 'error') {
    return (
      <div className="flex items-center gap-3 py-3 text-sm text-muted">
        <span role="alert">{errorMessage(query.error)}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void query.refetch()
          }}
        >
          {m.common_retry()}
        </Button>
      </div>
    )
  }
  if (rows.length === 0) {
    return <p className="py-3 text-sm text-muted">{m.audit_empty()}</p>
  }

  const toggle = (id: string): void => {
    setOpen((current) => {
      const next = new Set(current)
      if (!next.delete(id)) next.add(id)
      return next
    })
  }
  const serverName = (id: string | null): string | null => {
    if (!id) return null
    return (
      servers.find((server) => {
        return server.id === id
      })?.name ?? id
    )
  }

  return (
    <>
      <table aria-label={m.nav_audit()} className={TABLE}>
        <thead>
          <tr>
            <th scope="col" className={cn(TH, 'w-20 nav:w-56')}>
              {m.logs_column_time()}
            </th>
            <th scope="col" className={cn(TH, 'w-28 nav:w-48')}>
              {m.audit_column_actor()}
            </th>
            <th scope="col" className={TH}>
              {m.audit_column_action()}
            </th>
            <th scope="col" className={cn(TH, DROP, 'w-44')}>
              {m.automation_servers_one()}
            </th>
            <th scope="col" className={cn(TH, 'w-10')}>
              <span className="sr-only">{m.audit_details()}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const expanded = open.has(row.id)
            const note = actorNote(row)
            const server = serverName(row.serverId)
            const details = detailItems(row.details)
            return (
              <Fragment key={row.id}>
                <tr
                  className={cn(
                    'border-b border-line align-top transition-colors duration-150 hover:bg-fg/3',
                    expanded && 'border-b-0 bg-fg/3'
                  )}
                >
                  <td className="px-3 py-2.5 first:pl-0">
                    <When
                      iso={row.createdAt}
                      className="whitespace-normal text-muted [&>span:first-child]:text-fg max-nav:[&>span:first-child]:hidden"
                    />
                  </td>
                  <td className="px-3 py-2.5 break-words">
                    {row.actorLabel}
                    {note && (
                      <span className="block text-[13px] text-dim">{note}</span>
                    )}
                  </td>
                  <td className="px-3 py-2.5 break-words">
                    <span className="font-medium">
                      {auditActionLabel(row.action)}
                    </span>
                    {row.target && (
                      <span className="block text-muted">
                        <Target row={row} servers={servers} />
                      </span>
                    )}
                  </td>
                  <td className={cn('px-3 py-2.5 text-muted', DROP)}>
                    {row.serverId && server ? (
                      <Link
                        to="/servers/$serverId"
                        params={{ serverId: row.serverId }}
                        className="underline-offset-4 hover:underline"
                      >
                        {server}
                      </Link>
                    ) : null}
                  </td>
                  <td className="px-3 py-1.5 text-right last:pr-0">
                    <Button
                      variant="plain"
                      size="icon"
                      aria-expanded={expanded}
                      aria-label={m.audit_toggle_details()}
                      onClick={() => {
                        toggle(row.id)
                      }}
                    >
                      <IconChevronDown
                        aria-hidden="true"
                        className={cn(
                          'transition-transform duration-150',
                          expanded && 'rotate-180'
                        )}
                      />
                    </Button>
                  </td>
                </tr>
                {expanded && (
                  <tr className="border-b border-line bg-fg/3">
                    <td colSpan={5} className="px-0 pb-3">
                      <KeyValue
                        className="max-w-2xl"
                        items={[
                          {
                            label: m.audit_column_time_full(),
                            value: new Date(row.createdAt).toLocaleString(),
                          },
                          ...(server
                            ? [
                                {
                                  label: m.automation_servers_one(),
                                  value: server,
                                },
                              ]
                            : []),
                          ...details.map((item) => {
                            return {
                              label: item.label,
                              value: (
                                <span className="font-mono break-all">
                                  {item.value === '' ? (
                                    <span className="text-dim">
                                      {m.audit_detail_empty()}
                                    </span>
                                  ) : (
                                    item.value
                                  )}
                                </span>
                              ),
                            }
                          }),
                          ...(row.ip
                            ? [{ label: m.audit_ip(), value: row.ip }]
                            : []),
                          ...(row.userAgent
                            ? [
                                {
                                  label: m.audit_user_agent(),
                                  value: (
                                    <span className="break-all">
                                      {row.userAgent}
                                    </span>
                                  ),
                                },
                              ]
                            : []),
                        ]}
                      />
                    </td>
                  </tr>
                )}
              </Fragment>
            )
          })}
        </tbody>
      </table>
      {query.hasNextPage && (
        <div className="flex justify-center py-4">
          <Button
            variant="ghost"
            size="sm"
            disabled={query.isFetchingNextPage}
            onClick={() => {
              void query.fetchNextPage()
            }}
          >
            {query.isFetchingNextPage
              ? m.table_loading_more()
              : m.table_load_more()}
          </Button>
        </div>
      )}
    </>
  )
}
