import { IconHandGrab, IconPaw, IconSwords } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useState } from 'react'
import { cn } from '@/lib/utils'
import { itemArt, itemName } from './items'

interface Props {
  id: string
  // the edge in px, the files are 144
  size: number
  className?: string
}

// what a tile too small for a name shows
const iconOf = (id: string): typeof IconSwords => {
  if (id === 'fists') return IconHandGrab
  return id.includes('claw') ? IconPaw : IconSwords
}

// decorative, the name is always beside it
export const ItemArt = ({ id, size, className }: Props): JSX.Element => {
  const [failed, setFailed] = useState<string | null>(null)
  const box = cn(
    'shrink-0 overflow-hidden rounded-md bg-raised object-cover',
    className
  )
  if (failed === id) {
    const Icon = iconOf(id)
    return (
      <span
        aria-hidden="true"
        style={{ width: size, height: size }}
        className={cn(
          box,
          'grid place-items-center p-1 text-center text-[11px] leading-tight text-dim [overflow-wrap:anywhere]'
        )}
      >
        {size >= 48 ? itemName(id) : <Icon size={size * 0.6} />}
      </span>
    )
  }
  return (
    <img
      src={itemArt(id)}
      alt=""
      width={size}
      height={size}
      loading="lazy"
      decoding="async"
      className={box}
      onError={() => {
        setFailed(id)
      }}
    />
  )
}
