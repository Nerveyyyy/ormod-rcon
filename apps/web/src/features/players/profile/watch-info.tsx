import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { Button } from '@/components/ui/button'
import { KeyValue } from '@/components/ui/key-value'
import { SectionHeading } from '@/components/ui/section-heading'
import { When } from '@/components/ui/when'
import { allServersQueryOptions } from '@/features/servers/queries'
import { m } from '@/paraglide/messages.js'
import type { Watched } from '../queries'

interface Props {
  watch: Watched
  // set when the viewer may change the watch
  onEdit?: () => void
}

export const WatchInfo = ({ watch, onEdit }: Props): JSX.Element => {
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const scope =
    watch.serverIds.length === 0
      ? m.scope_all_servers()
      : watch.serverIds
          .map((id) => {
            return (
              servers.find((server) => {
                return server.id === id
              })?.name ?? id
            )
          })
          .join(', ')

  return (
    <section aria-labelledby="player-watch">
      <SectionHeading id="player-watch" title={m.players_watch_section()}>
        {onEdit && (
          <Button variant="plain" size="sm" onClick={onEdit}>
            {m.players_watch_edit()}
          </Button>
        )}
      </SectionHeading>
      <p className="mt-1 text-[14.5px] whitespace-pre-wrap text-fg">
        {watch.reason}
      </p>
      <KeyValue
        className="mt-2"
        items={[
          { label: m.players_watch_servers(), value: scope },
          {
            label: m.players_watch_since(),
            value: <When iso={watch.createdAt} />,
          },
        ]}
      />
    </section>
  )
}
