import { IconChevronDown, IconSearch } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useId, useState } from 'react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { m } from '@/paraglide/messages.js'

export interface ServerOption {
  id: string
  name: string
}

// from this many servers the checkbox list gets a search and select all
export const SEARCH_FROM = 8

export type Scope = 'all' | 'servers'

interface Props {
  servers: ServerOption[]
  scope: Scope
  serverIds: string[]
  error?: string
  onScope: (scope: Scope) => void
  onServerIds: (ids: string[]) => void
}

// "all servers" or a chosen few. One server needs no choice, so it renders
// nothing and the caller sends an empty list.
export const ServerPicker = ({
  servers,
  scope,
  serverIds,
  error,
  onScope,
  onServerIds,
}: Props): JSX.Element | null => {
  const id = useId()
  const [search, setSearch] = useState('')
  if (servers.length < 2) return null

  const searchable = servers.length >= SEARCH_FROM
  const shown = servers.filter((server) => {
    return server.name.toLowerCase().includes(search.trim().toLowerCase())
  })
  const toggle = (serverId: string, on: boolean): void => {
    onServerIds(
      on
        ? [...serverIds, serverId]
        : serverIds.filter((value) => {
            return value !== serverId
          })
    )
  }

  return (
    <div className="space-y-2">
      <div className="space-y-1.5">
        <Label htmlFor={`${id}-scope`}>{m.automation_servers()}</Label>
        <div className="relative">
          <select
            id={`${id}-scope`}
            value={scope}
            onChange={(event) => {
              onScope(event.target.value as Scope)
            }}
            className="h-[38px] w-full appearance-none rounded-lg border border-line-2 bg-ground pr-9 pl-3 text-[14.5px] text-fg focus-visible:border-accent focus-visible:outline-none"
          >
            <option value="all">{m.automation_servers_all()}</option>
            <option value="servers">{m.automation_servers_chosen()}</option>
          </select>
          <IconChevronDown
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-dim"
          />
        </div>
      </div>
      {scope === 'servers' && (
        <fieldset
          className="space-y-2"
          aria-describedby={error ? `${id}-error` : undefined}
        >
          <legend className="sr-only">{m.automation_servers()}</legend>
          {searchable && (
            <>
              <div className="relative">
                <IconSearch
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
                />
                <Input
                  type="search"
                  aria-label={m.automation_servers_search()}
                  placeholder={m.automation_servers_search()}
                  value={search}
                  className="bg-ground pl-9"
                  onChange={(event) => {
                    setSearch(event.target.value)
                  }}
                />
              </div>
              <div className="flex items-center gap-2 text-sm">
                <Button
                  type="button"
                  variant="plain"
                  size="sm"
                  onClick={() => {
                    onServerIds([
                      ...new Set([
                        ...serverIds,
                        ...shown.map((server) => {
                          return server.id
                        }),
                      ]),
                    ])
                  }}
                >
                  {m.automation_servers_select_all()}
                </Button>
                <Button
                  type="button"
                  variant="plain"
                  size="sm"
                  onClick={() => {
                    onServerIds([])
                  }}
                >
                  {m.automation_servers_clear()}
                </Button>
                <span className="ml-auto text-dim">
                  {m.automation_servers_count({
                    count: serverIds.length,
                    total: servers.length,
                  })}
                </span>
              </div>
            </>
          )}
          <div className="max-h-48 space-y-2 overflow-y-auto pr-1">
            {shown.map((server) => {
              return (
                <label
                  key={server.id}
                  className="flex items-center gap-2 text-[14.5px] text-fg"
                >
                  <input
                    type="checkbox"
                    checked={serverIds.includes(server.id)}
                    onChange={(event) => {
                      toggle(server.id, event.target.checked)
                    }}
                  />
                  <span className="truncate">{server.name}</span>
                </label>
              )
            })}
            {shown.length === 0 && (
              <p className="text-sm text-muted">
                {m.automation_servers_none()}
              </p>
            )}
          </div>
          {error && (
            <p id={`${id}-error`} className="text-xs text-bad">
              {error}
            </p>
          )}
        </fieldset>
      )}
    </div>
  )
}

// "All servers", the name of one, or "3 servers" with the names on hover
export const ServersCell = ({
  serverIds,
  servers,
}: {
  serverIds: string[]
  servers: ServerOption[]
}): JSX.Element => {
  if (serverIds.length === 0) {
    return <span>{m.automation_servers_all()}</span>
  }
  const names = serverIds.map((serverId) => {
    return (
      servers.find((server) => {
        return server.id === serverId
      })?.name ?? serverId
    )
  })
  if (names.length === 1) return <span>{names[0]}</span>
  return (
    <span title={names.join('\n')} className="cursor-default">
      {m.automation_servers_n({ count: names.length })}
    </span>
  )
}
