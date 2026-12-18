import { IconX } from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { m } from '@/paraglide/messages.js'
import type { ServerBase } from './bases'
import { CardList } from './player-panel'

interface Props {
  base: ServerBase
  onClose: () => void
}

export const BaseCard = ({ base, onClose }: Props): JSX.Element => {
  return (
    <section
      aria-label={m.map_base()}
      className="mx-5 mt-0.5 mb-3 border-y border-line-2 pt-3 pb-3.5 max-nav:mx-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold">{m.map_base()}</h3>
        <Button
          variant="plain"
          size="icon"
          aria-label={m.map_card_clear()}
          onClick={onClose}
        >
          <IconX aria-hidden="true" />
        </Button>
      </div>
      <dl className="mt-2 mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-[5px] text-[14.5px] [&_dd]:text-right [&_dd]:font-medium [&_dt]:text-muted">
        <dt>{m.map_card_where()}</dt>
        <dd className="tabular-nums">
          {m.players_bases_position({
            x: Math.round(base.x),
            y: Math.round(base.y),
            z: Math.round(base.z),
          })}
        </dd>
        {base.poi && (
          <>
            <dt />
            <dd>
              <Chip>{m.players_bases_poi()}</Chip>
            </dd>
          </>
        )}
        {base.active !== null && (
          <>
            <dt />
            <dd>
              {base.active
                ? m.players_bases_active()
                : m.players_bases_inactive()}
            </dd>
          </>
        )}
        {base.teamAllowed && (
          <>
            <dt />
            <dd>{m.players_bases_team_allowed()}</dd>
          </>
        )}
      </dl>
      <CardList title={m.map_base_authorized()}>
        {base.authorized.length === 0 ? (
          <p className="text-[14.5px] text-dim">{m.map_base_nobody()}</p>
        ) : (
          <ul>
            {base.authorized.map((auth) => {
              return (
                <li
                  key={auth.steamId}
                  className="flex items-center gap-2 py-1 text-[14.5px]"
                >
                  <Link
                    to="/players/$steamId"
                    params={{ steamId: auth.steamId }}
                    className="truncate font-medium hover:underline"
                  >
                    {auth.name ?? auth.steamId}
                  </Link>
                  {auth.owner && (
                    <Chip className="h-[22px] px-2 text-[12.5px]">
                      {m.players_bases_owner()}
                    </Chip>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </CardList>
    </section>
  )
}
