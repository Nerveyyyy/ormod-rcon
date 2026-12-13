import { IconSearch, IconTrash } from '@tabler/icons-react'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  useBlocker,
  useNavigate,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { useMemo, useState } from 'react'
import { toast } from 'sonner'
import { z } from 'zod'
import { ConfirmDialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Menu } from '@/components/ui/menu'
import { SaveBar } from '@/components/ui/save-bar'
import { Tabs, tabId } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { useCan } from '@/features/auth/permissions'
import { serverCrumbs } from '@/features/servers/crumbs'
import {
  serverQueryOptions,
  useDeleteServer,
  useUpdateServer,
} from '@/features/servers/queries'
import { ServerForm } from '@/features/servers/server-form'
import {
  categoryLabel,
  GameSettings,
  keysByCategory,
} from '@/features/servers/settings/game-settings'
import type { Draft } from '@/features/servers/settings/model'
import {
  CATEGORIES,
  changedKeys,
  labelOf,
} from '@/features/servers/settings/model'
import {
  NotApplied,
  serverSettingsQueryOptions,
  useSaveServerSettings,
} from '@/features/servers/settings/queries'
import { errorMessage } from '@/lib/errors'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const TABS = [...CATEGORIES, 'connection'] as const

const ServerSettingsPage = (): JSX.Element => {
  const { serverId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const update = useUpdateServer(serverId)
  const remove = useDeleteServer(serverId)
  const canUpdate = useCan({ server: ['update'] })
  const canDelete = useCan({ server: ['delete'] })
  const canManage = useCan({ server: ['manage'] })
  const [deleting, setDeleting] = useState(false)
  const [query, setQuery] = useState('')
  const [draft, setDraft] = useState<Draft>({})

  const online = server.status.state === 'online'
  const settings = useQuery(serverSettingsQueryOptions(serverId, online))
  const save = useSaveServerSettings(serverId)
  const loaded = settings.data
  const changed = useMemo(() => {
    return loaded ? changedKeys(loaded, draft) : {}
  }, [loaded, draft])
  const count = Object.keys(changed).length

  const blocker = useBlocker({
    shouldBlockFn: ({ current, next }) => {
      return count > 0 && current.pathname !== next.pathname
    },
    enableBeforeUnload: count > 0,
    withResolver: true,
  })

  const grouped = loaded ? keysByCategory(loaded) : undefined
  const gameTabs = CATEGORIES.filter((id) => {
    return id !== 'other' || (grouped?.other.length ?? 0) > 0
  })
  const searching = query.trim() !== ''
  const showGame = tab !== 'connection' || searching

  const onSave = (): void => {
    save.mutate(changed, {
      onSuccess: (): void => {
        setDraft({})
        toast.success(m.serversettings_saved())
      },
      onError: (error): void => {
        if (!(error instanceof NotApplied)) return
        const failed = new Set(error.failed)
        setDraft((current) => {
          return Object.fromEntries(
            Object.entries(current).filter(([key]) => {
              return failed.has(key) || !(key in changed)
            })
          )
        })
      },
    })
  }

  const gameBody = (): JSX.Element => {
    if (!loaded) {
      if (settings.isError && online) {
        return <FormError>{errorMessage(settings.error)}</FormError>
      }
      return (
        <EmptyState>
          {online ? m.common_loading() : m.serversettings_offline()}
        </EmptyState>
      )
    }
    return (
      <>
        {!online && (
          <EmptyState className="pt-0">
            {m.serversettings_offline_stale()}
          </EmptyState>
        )}
        {online && !canManage && (
          <EmptyState className="pt-0">
            {m.serversettings_readonly()}
          </EmptyState>
        )}
        <GameSettings
          settings={loaded}
          draft={draft}
          changed={changed}
          category={tab === 'connection' ? 'general' : tab}
          query={query}
          disabled={!online || !canManage || save.isPending}
          onChange={(name, next) => {
            setDraft((current) => {
              return { ...current, [name]: next }
            })
          }}
        />
      </>
    )
  }

  return (
    <>
      <TitleStrip
        title={m.nav_server_settings()}
        crumbs={serverCrumbs(serverId, m.nav_server_settings())}
        actions={
          canDelete && (
            <Menu
              label={m.ui_more_actions()}
              items={[
                {
                  label: m.servers_delete(),
                  icon: IconTrash,
                  danger: true,
                  onSelect: () => {
                    setDeleting(true)
                  },
                },
              ]}
            />
          )
        }
      />
      <div className="px-5 pt-4 pb-28 nav:px-10">
        <div className="relative mb-4 max-w-sm">
          <label className="sr-only" htmlFor="settings-filter">
            {m.serversettings_filter()}
          </label>
          <IconSearch
            size={17}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-dim"
          />
          <Input
            id="settings-filter"
            type="search"
            value={query}
            autoComplete="off"
            placeholder={m.serversettings_filter_placeholder()}
            className="pl-10"
            onChange={(event) => {
              setQuery(event.target.value)
            }}
          />
        </div>

        {save.error && (
          <FormError className="mb-4 max-w-3xl">
            {save.error instanceof NotApplied
              ? m.serversettings_not_applied({
                  keys: save.error.failed.map(labelOf).join(', '),
                })
              : errorMessage(save.error)}
          </FormError>
        )}

        {!searching && (
          <div className="-mx-5 overflow-x-auto px-5 nav:mx-0 nav:px-0">
            <Tabs
              label={m.nav_server_settings()}
              className="w-max min-w-full"
              tabs={[
                ...gameTabs.map((id) => {
                  return {
                    id,
                    label: categoryLabel(id),
                    count: grouped?.[id].length,
                  }
                }),
                { id: 'connection', label: m.servers_tab_connection() },
              ]}
              value={tab}
              onChange={(next) => {
                void navigate({ search: { tab: next }, replace: true })
              }}
            />
          </div>
        )}
        <div role="tabpanel" aria-labelledby={tabId(tab)} className="pt-6">
          {showGame ? (
            gameBody()
          ) : (
            <ServerForm
              server={server}
              readOnly={!canUpdate}
              pending={update.isPending}
              error={update.error}
              onSubmit={(body) => {
                update.mutate(body, {
                  onSuccess: (): void => {
                    toast.success(m.servers_saved())
                  },
                })
              }}
            />
          )}
        </div>
      </div>

      <SaveBar
        count={count}
        pending={save.isPending}
        onDiscard={() => {
          setDraft({})
          save.reset()
        }}
        onSave={onSave}
      />

      <ConfirmDialog
        open={blocker.status === 'blocked'}
        onClose={() => {
          blocker.reset?.()
        }}
        title={m.serversettings_leave_title()}
        description={m.serversettings_leave_description()}
        confirmLabel={m.serversettings_leave()}
        danger
        onConfirm={() => {
          blocker.proceed?.()
        }}
      />

      <ConfirmDialog
        open={deleting}
        onClose={() => {
          setDeleting(false)
          remove.reset()
        }}
        title={m.servers_delete_title({ name: server.name })}
        description={m.servers_delete_description()}
        confirmText={server.name}
        confirmLabel={m.servers_delete()}
        pendingLabel={m.servers_deleting()}
        pending={remove.isPending}
        error={remove.error}
        danger
        onConfirm={() => {
          remove.mutate(undefined, {
            onSuccess: (): void => {
              toast.success(m.servers_deleted())
              void navigate({ to: '/' })
            },
          })
        }}
      />
    </>
  )
}

export const Route = createFileRoute('/_app/servers/$serverId/settings')({
  validateSearch: z.object({
    tab: z.enum(TABS).default('general').catch('general'),
  }),
  component: ServerSettingsPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_server_settings()) }] }
  },
})
