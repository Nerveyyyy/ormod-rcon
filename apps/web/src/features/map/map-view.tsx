import {
  IconMaximize,
  IconMinus,
  IconPlus,
  IconStack2,
} from '@tabler/icons-react'
import type { ComponentProps, JSX, PointerEvent, ReactNode, Ref } from 'react'
import { useEffect, useId, useImperativeHandle, useRef, useState } from 'react'
import { clock, timeAgo } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { ServerBase } from './bases'
import type { Heat } from './heat'
import { heatTokens } from './heat'
import type { Death, Glide, Movement, Track } from './movement'
import { glideTo, lastAt, shownAt, WINDOW_MS } from './movement'
import type { Hit, Overlay, OverlayView } from './overlay'
import { createOverlay } from './overlay'
import type { Scene } from './scene'
import type { Encounter } from './timeline'
import type { World } from './world'

export const FLOAT =
  'absolute border border-line-2 bg-pop shadow-[var(--float-shadow)]'

const LAYERS = {
  towns: m.map_layer_towns,
  places: m.map_layer_places,
  names: m.map_layer_names,
  team: m.map_layer_team,
  deaths: m.map_layer_deaths,
  bases: m.map_layer_bases,
  buildings: m.map_layer_buildings,
  trees: m.map_layer_trees,
  contours: m.map_layer_contours,
}
type Layer = keyof typeof LAYERS
type Layers = Record<Layer, boolean>
// the others are kept here, bases are up in the map's owner, who fetches them
type OwnLayers = Omit<Layers, 'bases'>
const ALL_LAYERS = Object.keys(LAYERS) as Layer[]
const LIVE_LAYERS: Layer[] = ['names', 'team', 'deaths']
const STALE_HEAT = 0.4
const SCENE_LAYERS = ['buildings', 'trees', 'contours'] as const

const ToolButton = ({
  className,
  ...props
}: ComponentProps<'button'>): JSX.Element => {
  return (
    <button
      type="button"
      className={cn(
        'grid size-9 place-items-center rounded-[7px] text-sm font-semibold text-muted transition-colors duration-150 hover:bg-fg/5 hover:text-fg aria-expanded:bg-line-2 aria-expanded:text-fg aria-pressed:bg-accent aria-pressed:text-accent-ink',
        className
      )}
      {...props}
    />
  )
}

interface LayersMenuProps {
  shown: Layer[]
  layers: Layers
  onChange: (layers: Layers) => void
}

const LayersMenu = ({
  shown,
  layers,
  onChange,
}: LayersMenuProps): JSX.Element => {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  return (
    <>
      <ToolButton
        ref={trigger}
        popoverTarget={id}
        aria-expanded={open}
        aria-label={m.map_layers()}
        title={m.map_layers()}
      >
        <IconStack2 size={18} aria-hidden="true" />
      </ToolButton>
      <fieldset
        id={id}
        popover="auto"
        aria-label={m.map_layers()}
        // a popover sits in the top layer, so it is placed against the viewport
        onBeforeToggle={(event) => {
          const bar = trigger.current?.parentElement?.getBoundingClientRect()
          if (event.newState !== 'open' || !bar) return
          const { style } = event.currentTarget
          style.top = `${bar.top}px`
          style.right = `${window.innerWidth - bar.left + 8}px`
        }}
        onToggle={(event) => {
          setOpen(event.newState === 'open')
        }}
        className="pop-in fixed inset-auto m-0 w-[196px] origin-top-right rounded-[10px] border border-line-2 bg-pop p-1.5 text-fg shadow-[var(--float-shadow)]"
      >
        {shown.map((layer) => {
          return (
            <label
              key={layer}
              className="flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-[7px] text-[14.5px] hover:bg-fg/4"
            >
              <input
                type="checkbox"
                checked={layers[layer]}
                onChange={(event) => {
                  onChange({ ...layers, [layer]: event.target.checked })
                }}
                className="size-4"
              />
              {LAYERS[layer]()}
            </label>
          )
        })}
      </fieldset>
    </>
  )
}

const token = (name: string): string => {
  return getComputedStyle(document.documentElement)
    .getPropertyValue(name)
    .trim()
}

const deathLine = (death: Death, names: string[]): string => {
  const killer = death.killer === null ? death.killerName : names[death.killer]
  if (!killer) return m.players_death_died({ cause: death.cause })
  return [
    m.players_death_killed_by({ killer }),
    death.weapon,
    death.headshot && m.players_death_headshot(),
  ]
    .filter(Boolean)
    .join(' · ')
}

interface TooltipProps {
  x: number
  y: number
  title: string | undefined
  // flips to the other side of the pointer near these edges
  width: number
  height: number
  // how many lines it holds, to know when it no longer fits below
  lines: number
  children: ReactNode
}

const Tooltip = ({
  x,
  y,
  title,
  width,
  height,
  lines,
  children,
}: TooltipProps): JSX.Element => {
  const flip = x + 280 > width
  const left = flip ? x - 14 : x + 16
  const up = y + 14 + 12 + lines * 22 > height
  return (
    <div
      role="tooltip"
      style={{
        transform: `translate(${left}px, ${up ? y - 14 : y + 14}px) translate(${flip ? '-100%' : '0'}, ${up ? '-100%' : '0'})`,
      }}
      className={cn(
        FLOAT,
        'pointer-events-none top-0 left-0 z-20 w-max max-w-[260px] rounded-md px-2.5 py-1.5 text-[13.5px] [&_span]:block [&_span]:text-muted'
      )}
    >
      <b className="font-semibold">{title}</b>
      {children}
    </div>
  )
}

export interface MapHandle {
  flyTo: (x: number, z: number, distance: number) => void
}

interface HeatLayer {
  // nothing until the first answer is there
  heat: Heat | undefined
  // a newer answer is on its way
  stale: boolean
  // the lines of reasons come after the place
  tipAt: (
    x: number,
    z: number
  ) => [title: string, place: string, ...lines: string[]] | undefined
}

interface Replay {
  // where the window starts
  from: number
  // the playhead at an animation frame
  timeAt: (now: number) => number
  // who was on the server then
  playersAt: (at: number) => number[]
  encounters: Encounter[]
}

interface Pointer {
  x: number
  y: number
  // nothing is named while the map is dragged
  pressed: boolean
  hit: Hit | null
  ground: { x: number; z: number } | null
}

interface Props {
  ref: Ref<MapHandle>
  // nothing until its file is there
  world: World | undefined
  movement: Movement | undefined
  tracks: Track[]
  online: number[]
  selected: number | null
  // who to mark as the team of the selected one
  mates: number[]
  onSelect: (player: number | null) => void
  // the bases of the server, nothing until the layer is on
  bases: ServerBase[] | undefined
  basesOn: boolean
  onBasesOn: (on: boolean) => void
  // the steamId of the selected one
  steamId: string | undefined
  // the base with its card open
  base: string | null
  onBase: (base: string | null) => void
  // the heat map instead of the players
  layer: HeatLayer | undefined
  // a window of the past instead of now
  replay: Replay | undefined
  // why there is nothing to draw
  error: string | undefined
  notice: ReactNode
  // top left, above the notice
  bar: ReactNode
  children: ReactNode
}

export const MapView = ({
  ref,
  world,
  movement,
  tracks,
  online,
  selected,
  mates,
  onSelect,
  bases,
  basesOn,
  onBasesOn,
  steamId,
  base,
  onBase,
  layer,
  replay,
  error,
  notice,
  bar,
  children,
}: Props): JSX.Element => {
  const box = useRef<HTMLElement>(null)
  const marks = useRef<HTMLCanvasElement>(null)
  const scene = useRef<Scene>(null)
  const overlay = useRef<Overlay>(null)
  const glide = useRef<Glide>(null)
  const view = useRef<
    Omit<OverlayView, 'encounters' | 'from' | 'shown'> & {
      replay: Replay | undefined
    }
  >(null)
  const redraw = useRef(true)
  const drawn = useRef(0)
  const pressed = useRef<{ x: number; y: number }>(null)
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [tilted, setTilted] = useState(false)
  const [pointer, setPointer] = useState<Pointer | null>(null)
  const [own, setOwn] = useState<OwnLayers>({
    towns: true,
    places: true,
    names: true,
    team: true,
    deaths: true,
    buildings: true,
    trees: true,
    contours: true,
  })
  const layers: Layers = { ...own, bases: basesOn }

  const names =
    movement?.players.map((player) => {
      return player.name
    }) ?? []
  const deaths = movement?.deaths ?? []
  const newest = movement?.frames.at(-1)?.at

  // the frame loop reads these, so it needs no restart when they change
  useEffect(() => {
    view.current = {
      names,
      tracks,
      online,
      selected,
      mates: layers.team ? mates : [],
      deaths,
      layers,
      bases: bases ?? [],
      steamId,
      base,
      replay,
    }
    redraw.current = true
  })

  useEffect(() => {
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    glide.current =
      newest === undefined
        ? null
        : glideTo(still ? null : glide.current, newest, performance.now())
  }, [newest])

  useEffect(() => {
    if (!world) return
    let left = false
    const open = async (): Promise<void> => {
      const [{ createScene }] = await Promise.all([
        import('./scene'),
        document.fonts.ready,
      ])
      // lets the loading text paint before the heavy work starts
      await new Promise((done) => {
        setTimeout(done, 50)
      })
      if (left || !box.current || !marks.current) return
      scene.current = createScene(
        world,
        box.current,
        token('--map-backdrop'),
        (now, moved) => {
          if (!view.current) return
          const { replay: past, ...live } = view.current
          const moving = past ?? glide.current
          let shown = Date.now()
          if (past) shown = past.timeAt(now)
          else if (glide.current) shown = shownAt(glide.current, now)
          const passed = moving !== null && shown !== drawn.current
          if (!(moved || passed || redraw.current)) return
          redraw.current = false
          drawn.current = shown
          overlay.current?.draw({
            ...live,
            ...(past && {
              online: past.playersAt(shown),
              // the ones after the playhead have not happened yet
              deaths: live.deaths.slice(0, lastAt(live.deaths, shown) + 1),
            }),
            encounters: past?.encounters ?? [],
            from: past?.from ?? shown - WINDOW_MS,
            shown,
          })
        }
      )
      overlay.current = createOverlay(marks.current, world, scene.current)
      setState('ready')
    }
    open().catch((cause: unknown) => {
      console.error(cause)
      if (!left) setState('failed')
    })
    return () => {
      left = true
      scene.current?.dispose()
      scene.current = null
      overlay.current = null
      setState('loading')
      setTilted(false)
      setPointer(null)
    }
  }, [world])

  useEffect(() => {
    if (state !== 'ready' || world?.grid) return
    for (const layer of SCENE_LAYERS) {
      scene.current?.setLayer(layer, own[layer])
    }
  }, [state, world, own])

  const heat = layer?.heat
  let strength: number | null = null
  if (layer) strength = heat ? 1 : 0
  if (heat && layer?.stale) strength = STALE_HEAT
  useEffect(() => {
    if (state !== 'ready' || !heat) return
    const [low, mid, high] = heatTokens(heat.kind)
    scene.current?.setHeat(heat.picture, heat.cell * heat.cols, [
      token(low),
      token(mid),
      token(high),
    ])
  }, [state, heat])
  useEffect(() => {
    if (state === 'ready') scene.current?.showHeat(strength)
  }, [state, strength])

  useImperativeHandle(ref, () => {
    return {
      flyTo: (x, z, distance) => {
        scene.current?.flyTo(x, z, distance)
      },
    }
  }, [])

  const pointAt = (event: PointerEvent): Pointer => {
    const { offsetX: x, offsetY: y } = event.nativeEvent
    return {
      x,
      y,
      pressed: event.buttons > 0,
      hit: overlay.current?.hitAt(x, y) ?? null,
      ground: scene.current?.pick(x, y) ?? null,
    }
  }
  const ground = pointer?.ground
  const hit = pointer?.pressed ? null : pointer?.hit
  const heatTip =
    ground && !pointer?.pressed ? layer?.tipAt(ground.x, ground.z) : undefined
  const shownLayers = ALL_LAYERS.filter((name) => {
    if (name === 'bases') return true
    return LIVE_LAYERS.includes(name) ? !layer : !world?.grid
  })

  return (
    <div className="relative isolate min-h-0 min-w-0 flex-1 overflow-hidden bg-[var(--map-backdrop)]">
      <section
        ref={box}
        aria-label={m.map_label()}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the arrow keys move the map
        tabIndex={0}
        onPointerDown={(event) => {
          pressed.current = { x: event.clientX, y: event.clientY }
        }}
        onPointerMove={(event) => {
          setPointer(pointAt(event))
        }}
        onPointerLeave={(event) => {
          // a finger leaves as it lifts, its tooltip stays until the next tap
          if (event.pointerType !== 'touch') setPointer(null)
        }}
        onPointerUp={(event) => {
          const start = pressed.current
          pressed.current = null
          if (
            !start ||
            Math.hypot(event.clientX - start.x, event.clientY - start.y) > 4
          ) {
            return
          }
          const next = pointAt(event)
          setPointer(next)
          if (!next.hit) {
            onSelect(null)
            onBase(null)
          } else if ('player' in next.hit) onSelect(next.hit.player)
          else if ('base' in next.hit) onBase(next.hit.base)
        }}
        className={cn(
          'absolute inset-0 -outline-offset-2 [&>canvas]:absolute [&>canvas]:inset-0 [&>canvas]:block',
          hit ? 'cursor-pointer' : 'cursor-grab active:cursor-grabbing'
        )}
      >
        <canvas ref={marks} className="pointer-events-none size-full" />
        {pointer && hit && (
          <Tooltip
            x={pointer.x}
            y={pointer.y}
            title={
              'base' in hit
                ? m.map_base()
                : names['death' in hit ? hit.death.player : hit.player]
            }
            width={box.current?.clientWidth ?? 0}
            height={box.current?.clientHeight ?? 0}
            lines={2}
          >
            {'base' in hit && (
              <span>
                {m.map_base_tip({
                  count:
                    bases?.find(({ id }) => {
                      return id === hit.base
                    })?.authorized.length ?? 0,
                })}
              </span>
            )}
            {'death' in hit && (
              <>
                <span>{deathLine(hit.death, names)}</span>
                <span>
                  {replay
                    ? clock(hit.death.at, true)
                    : timeAgo(new Date(hit.death.at).toISOString())}
                </span>
              </>
            )}
            {'player' in hit && hit.player !== selected && (
              <span>{replay ? m.map_timeline_hint() : m.map_trail_hint()}</span>
            )}
          </Tooltip>
        )}
        {pointer && heatTip && (
          <Tooltip
            x={pointer.x}
            y={pointer.y}
            title={heatTip[0]}
            width={box.current?.clientWidth ?? 0}
            height={box.current?.clientHeight ?? 0}
            lines={heatTip.length - 1}
          >
            {heatTip.slice(1).map((line, i) => {
              // biome-ignore lint/suspicious/noArrayIndexKey: lines can repeat
              return <span key={i}>{line}</span>
            })}
          </Tooltip>
        )}
      </section>

      <div
        className={cn(
          FLOAT,
          'top-4 right-4 flex flex-col gap-0.5 rounded-[10px] p-1 max-nav:top-2.5 max-nav:right-2.5'
        )}
      >
        <ToolButton
          aria-pressed={tilted}
          onClick={() => {
            setTilted(!tilted)
            scene.current?.tilt(!tilted)
          }}
        >
          {m.map_tilt()}
        </ToolButton>
        <ToolButton
          aria-label={m.map_zoom_in()}
          title={m.map_zoom_in()}
          onClick={() => {
            scene.current?.zoom(0.6)
          }}
        >
          <IconPlus size={18} aria-hidden="true" />
        </ToolButton>
        <ToolButton
          aria-label={m.map_zoom_out()}
          title={m.map_zoom_out()}
          onClick={() => {
            scene.current?.zoom(1.65)
          }}
        >
          <IconMinus size={18} aria-hidden="true" />
        </ToolButton>
        <ToolButton
          aria-label={m.map_whole()}
          title={m.map_whole()}
          onClick={() => {
            scene.current?.overview()
          }}
        >
          <IconMaximize size={18} aria-hidden="true" />
        </ToolButton>
        {shownLayers.length > 0 && (
          <LayersMenu
            shown={shownLayers}
            layers={layers}
            onChange={({ bases: on, ...rest }) => {
              setOwn(rest)
              onBasesOn(on)
            }}
          />
        )}
      </div>

      <div className="pointer-events-none absolute top-4 left-4 flex max-w-[calc(100%-96px)] flex-col items-start gap-2 *:pointer-events-auto max-nav:top-2.5 max-nav:left-2.5 max-nav:max-w-[calc(100%-74px)]">
        {bar}
        {notice && (
          <p
            className={cn(
              FLOAT,
              'static rounded-lg px-3 py-1.5 text-[13.5px] text-muted'
            )}
          >
            {notice}
          </p>
        )}
      </div>
      {children}
      {world && ground && (
        <p
          className={cn(
            FLOAT,
            'pointer-events-none right-4 bottom-4 rounded-lg px-[11px] py-1.5 text-[13px] whitespace-pre text-muted max-nav:hidden'
          )}
        >
          {m.map_readout({ x: Math.round(ground.x), z: Math.round(ground.z) })}
          {!world.grid &&
            `  ·  ${m.map_readout_height({ height: Math.round(world.heightAt(ground.x, ground.z)) })}`}
        </p>
      )}
      <p
        role="status"
        className={cn(
          'absolute inset-0 grid place-items-center bg-[var(--map-backdrop)] p-6 text-center text-dim',
          state === 'ready' &&
            'pointer-events-none opacity-0 transition-opacity duration-400'
        )}
      >
        {state === 'failed' && m.map_failed()}
        {state === 'loading' && (error ?? m.map_loading())}
      </p>
    </div>
  )
}
