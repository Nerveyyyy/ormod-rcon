import { IconChevronDown } from '@tabler/icons-react'
import type { JSX, ReactNode } from 'react'
import { useRef, useState } from 'react'
import { Input } from '@/components/ui/input'
import { SEARCH_FROM } from '@/features/automation/server-picker'
import { m } from '@/paraglide/messages.js'
import { ACTION_GROUPS, auditActionLabel } from './actions'
import type { AuditFilters, AuditRow } from './queries'

const SELECT =
  'h-[38px] w-full appearance-none rounded-lg border border-line-2 bg-side pr-9 pl-3 text-[14.5px] text-fg transition-[border-color,box-shadow] duration-150 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none'

const Select = ({
  label,
  value,
  onChange,
  children,
}: {
  label: string
  value: string
  onChange: (value: string) => void
  children: ReactNode
}): JSX.Element => {
  return (
    <div className="relative w-full nav:w-56">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value)
        }}
        className={SELECT}
      >
        {children}
      </select>
      <IconChevronDown
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-dim"
      />
    </div>
  )
}

interface Props {
  filters: AuditFilters
  servers: { id: string; name: string }[]
  rows: AuditRow[]
  onChange: (next: Partial<AuditFilters>) => void
}

export const AuditFiltersBar = ({
  filters,
  servers,
  rows,
  onChange,
}: Props): JSX.Element => {
  const [search, setSearch] = useState('')
  // actors come from the rows loaded so far, and stay once seen
  const actors = useRef(new Map<string, string>())
  for (const row of rows) {
    if (row.actorId) actors.current.set(row.actorId, row.actorLabel)
  }
  if (filters.actorId && !actors.current.has(filters.actorId)) {
    actors.current.set(filters.actorId, filters.actorId)
  }

  const manyServers = servers.length >= SEARCH_FROM
  const shownServers = servers.filter((server) => {
    return (
      server.id === filters.serverId ||
      server.name.toLowerCase().includes(search.trim().toLowerCase())
    )
  })

  return (
    <div className="flex flex-wrap gap-3">
      {servers.length > 1 && (
        <>
          {manyServers && (
            <Input
              type="search"
              aria-label={m.audit_filter_server_search()}
              placeholder={m.audit_filter_server_search()}
              value={search}
              className="w-full nav:w-48"
              onChange={(event) => {
                setSearch(event.target.value)
              }}
            />
          )}
          <Select
            label={m.audit_filter_server()}
            value={filters.serverId ?? ''}
            onChange={(serverId) => {
              onChange({ serverId: serverId || undefined })
            }}
          >
            <option value="">{m.audit_filter_server_all()}</option>
            {shownServers.map((server) => {
              return (
                <option key={server.id} value={server.id}>
                  {server.name}
                </option>
              )
            })}
          </Select>
        </>
      )}
      <Select
        label={m.audit_filter_action()}
        value={filters.action ?? ''}
        onChange={(action) => {
          onChange({ action: action || undefined })
        }}
      >
        <option value="">{m.audit_filter_action_all()}</option>
        {ACTION_GROUPS.map((group) => {
          return (
            <optgroup key={group.id} label={group.label()}>
              {group.actions.map((action) => {
                return (
                  <option key={action} value={action}>
                    {auditActionLabel(action)}
                  </option>
                )
              })}
            </optgroup>
          )
        })}
      </Select>
      {actors.current.size > 0 && (
        <Select
          label={m.audit_filter_actor()}
          value={filters.actorId ?? ''}
          onChange={(actorId) => {
            onChange({ actorId: actorId || undefined })
          }}
        >
          <option value="">{m.audit_filter_actor_all()}</option>
          {[...actors.current].map(([id, label]) => {
            return (
              <option key={id} value={id}>
                {label}
              </option>
            )
          })}
        </Select>
      )}
    </div>
  )
}
