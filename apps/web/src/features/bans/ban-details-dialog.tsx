import type { Server } from '@ormod/api/schemas/servers'
import type { JSX } from 'react'
import { Dialog } from '@/components/ui/dialog'
import { When } from '@/components/ui/when'
import { m } from '@/paraglide/messages.js'
import { BanState, sourceLabel } from './ban-state'
import type { Ban } from './queries'

interface Props {
  ban: Ban | null
  name: string
  servers: Server[]
  onClose: () => void
}

export const BanDetailsDialog = ({
  ban,
  name,
  servers,
  onClose,
}: Props): JSX.Element => {
  const serverName = (id: string): string => {
    return (
      servers.find((server) => {
        return server.id === id
      })?.name ?? id
    )
  }

  return (
    <Dialog
      open={ban !== null}
      onClose={onClose}
      title={m.bans_details_title({ name })}
      description={ban?.reason}
      wide
    >
      {ban && (
        <>
          {(ban.bannedByName || ban.liftedByName) && (
            <p className="mb-3 text-[13.5px] text-muted">
              {ban.bannedByName &&
                m.bans_details_banned_by({ name: ban.bannedByName })}
              {ban.bannedByName && ban.liftedByName && ' · '}
              {ban.liftedByName &&
                m.bans_details_lifted_by({ name: ban.liftedByName })}
            </p>
          )}
          <section aria-label={m.bans_details_servers()}>
            <ul className="max-h-[50dvh] divide-y divide-line overflow-y-auto border-y border-line">
              {ban.servers.map((entry) => {
                return (
                  <li key={entry.serverId} className="space-y-1 py-3">
                    <div className="flex items-center justify-between gap-3">
                      <span className="min-w-0 truncate font-medium">
                        {serverName(entry.serverId)}
                      </span>
                      <BanState
                        active={entry.status === 'active'}
                        className="shrink-0 text-[13.5px]"
                      />
                    </div>
                    <p className="text-[13.5px] text-muted">
                      {m.bans_details_banned()} <When iso={entry.bannedAt} />
                      <span className="text-dim">
                        {' · '}
                        {sourceLabel(entry.source)}
                      </span>
                    </p>
                    {entry.liftedAt && entry.liftSource && (
                      <p className="text-[13.5px] text-muted">
                        {m.bans_details_lifted()} <When iso={entry.liftedAt} />
                        <span className="text-dim">
                          {' · '}
                          {sourceLabel(entry.liftSource)}
                          {entry.liftReason ? ` · ${entry.liftReason}` : ''}
                        </span>
                      </p>
                    )}
                  </li>
                )
              })}
            </ul>
          </section>
        </>
      )}
    </Dialog>
  )
}
