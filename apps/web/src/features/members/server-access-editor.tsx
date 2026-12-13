import type { ServerRole } from '@ormod/api/schemas/servers'
import { SERVER_ROLES } from '@ormod/auth/permissions'
import { IconChevronDown, IconSearch } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useId, useState } from 'react'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { AccessMode, AccessValue } from './server-access'
import { SERVER_ROLE_LABELS, toServerRole } from './server-access'

// from this many servers the list gets a search and a set-all
const SEARCH_FROM = 8

interface ServerOption {
  id: string
  name: string
}

interface RoleSelectProps {
  id?: string
  label: string
  value: ServerRole | ''
  withNone?: boolean
  // an action rather than a value: shows this and resets after each pick
  placeholder?: string
  className?: string
  onChange: (role: ServerRole | undefined) => void
}

const RoleSelect = ({
  id,
  label,
  value,
  withNone = false,
  placeholder,
  className,
  onChange,
}: RoleSelectProps): JSX.Element => {
  return (
    <div className={cn('relative', className)}>
      <select
        id={id}
        aria-label={id ? undefined : label}
        value={value}
        onChange={(event) => {
          onChange(toServerRole(event.target.value))
        }}
        className={cn(
          'h-[34px] w-full appearance-none truncate rounded-lg border border-line-2 bg-ground pr-8 pl-3 text-[14px] transition-[border-color,box-shadow] duration-150 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none',
          value === '' ? 'text-muted' : 'text-fg'
        )}
      >
        {placeholder && (
          <option value="" disabled>
            {placeholder}
          </option>
        )}
        {withNone && (
          <option value={placeholder ? 'none' : ''}>
            {m.members_server_role_none()}
          </option>
        )}
        {SERVER_ROLES.map((role) => {
          return (
            <option key={role} value={role}>
              {SERVER_ROLE_LABELS[role]()}
            </option>
          )
        })}
      </select>
      <IconChevronDown
        size={15}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-dim"
      />
    </div>
  )
}

interface Props {
  servers: ServerOption[]
  value: AccessValue
  onChange: (value: AccessValue) => void
}

const MODES: { mode: AccessMode; label: () => string; hint: () => string }[] = [
  {
    mode: 'none',
    label: m.members_access_none,
    hint: m.members_access_none_hint,
  },
  {
    mode: 'all',
    label: m.members_access_all,
    hint: m.members_access_all_hint,
  },
  {
    mode: 'servers',
    label: m.members_access_choose,
    hint: m.members_access_choose_hint,
  },
]

// none, one role on every server, or a role per server. Shared by the invite
// and the edit dialogs, so both write serverRoles the same way.
export const ServerAccessEditor = ({
  servers,
  value,
  onChange,
}: Props): JSX.Element => {
  const id = useId()
  const [search, setSearch] = useState('')

  if (servers.length === 0) {
    return <p className="text-sm text-muted">{m.members_access_empty()}</p>
  }

  const setRole = (serverId: string, role: ServerRole | undefined): void => {
    const roles = { ...value.roles }
    if (role) roles[serverId] = role
    else delete roles[serverId]
    onChange({ ...value, mode: 'servers', roles })
  }

  // one server is implied, so the choice is only the role on it
  const [only] = servers
  if (servers.length === 1 && only) {
    let current: ServerRole | '' = ''
    if (value.mode === 'all') current = value.allRole
    if (value.mode === 'servers') current = value.roles[only.id] ?? ''
    return (
      <div className="space-y-1.5">
        <label htmlFor={`${id}-only`} className="block text-sm text-muted">
          {m.members_access_on({ server: only.name })}
        </label>
        <RoleSelect
          id={`${id}-only`}
          label={m.members_access_on({ server: only.name })}
          value={current}
          withNone
          onChange={(role) => {
            onChange(
              role
                ? { ...value, mode: 'servers', roles: { [only.id]: role } }
                : { ...value, mode: 'none', roles: {} }
            )
          }}
        />
      </div>
    )
  }

  const searchable = servers.length >= SEARCH_FROM
  const needle = search.trim().toLowerCase()
  const shown = servers.filter((server) => {
    return server.name.toLowerCase().includes(needle)
  })
  const granted = servers.filter((server) => {
    return value.roles[server.id] !== undefined
  }).length

  // a fieldset is min-content wide by default, so long names would widen it
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="sr-only">{m.members_invite_access()}</legend>
      <div className="divide-y divide-line border-y border-line">
        {MODES.map((option) => {
          const checked = value.mode === option.mode
          return (
            <div
              key={option.mode}
              className="flex min-h-[52px] items-center gap-3 py-2"
            >
              <label className="flex min-w-0 flex-1 cursor-pointer items-start gap-3">
                <input
                  type="radio"
                  name={`${id}-mode`}
                  checked={checked}
                  onChange={() => {
                    onChange({ ...value, mode: option.mode })
                  }}
                  className="mt-1 size-4 shrink-0"
                />
                <span className="min-w-0">
                  <span className="block text-[14.5px] font-medium text-fg">
                    {option.label()}
                  </span>
                  <span className="block text-[13px] text-dim">
                    {option.hint()}
                  </span>
                </span>
              </label>
              {option.mode === 'all' && checked && (
                <RoleSelect
                  label={m.members_access_all()}
                  value={value.allRole}
                  className="w-40 shrink-0"
                  onChange={(role) => {
                    if (role) onChange({ ...value, allRole: role })
                  }}
                />
              )}
            </div>
          )
        })}
      </div>

      {value.mode === 'servers' && (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            {searchable && (
              <div className="relative min-w-48 flex-1">
                <IconSearch
                  size={16}
                  aria-hidden="true"
                  className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-muted"
                />
                <Input
                  type="search"
                  aria-label={m.members_access_search()}
                  placeholder={m.members_access_search()}
                  value={search}
                  className="h-[34px] bg-ground pl-9 text-[14px]"
                  onChange={(event) => {
                    setSearch(event.target.value)
                  }}
                />
              </div>
            )}
            {searchable && (
              <RoleSelect
                label={m.members_access_set_shown_to()}
                value=""
                withNone
                placeholder={m.members_access_set_shown_to()}
                className="w-52"
                onChange={(role) => {
                  const roles = { ...value.roles }
                  for (const server of shown) {
                    if (role) roles[server.id] = role
                    else delete roles[server.id]
                  }
                  onChange({ ...value, mode: 'servers', roles })
                }}
              />
            )}
            <span className="ml-auto text-[13px] text-dim tabular-nums">
              {m.members_access_count({
                count: granted,
                total: servers.length,
              })}
            </span>
          </div>
          <ul className="max-h-72 divide-y divide-line overflow-y-auto border-y border-line pr-1">
            {shown.map((server) => {
              const role = value.roles[server.id]
              return (
                <li
                  key={server.id}
                  className="flex h-[44px] items-center gap-3"
                >
                  <span
                    title={server.name}
                    className={cn(
                      'min-w-0 flex-1 truncate text-[14.5px]',
                      role ? 'text-fg' : 'text-muted'
                    )}
                  >
                    {server.name}
                  </span>
                  <RoleSelect
                    label={m.members_access_on({ server: server.name })}
                    value={role ?? ''}
                    withNone
                    className="w-40 shrink-0"
                    onChange={(next) => {
                      setRole(server.id, next)
                    }}
                  />
                </li>
              )
            })}
            {shown.length === 0 && (
              <li className="py-3 text-sm text-muted">
                {m.members_access_no_match()}
              </li>
            )}
          </ul>
        </div>
      )}
    </fieldset>
  )
}
