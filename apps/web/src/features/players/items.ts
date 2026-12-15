export type Quality = 'low' | 'ref' | 'high'

const QUALITY = /_(low|ref|high)$/
const AMMO = /^(\d+(?:\.\d+)?)x(\d+)(?:_(low|ref|high))?$/
const ACRONYMS = new Set(['nbc', 'rpg', 'ump'])
// the box art of these rounds goes by another name
const AMMO_ART: Record<string, string> = { '5.7x28': '5.7_box' }

export const itemQuality = (id: string): Quality | null => {
  return (QUALITY.exec(id)?.[1] as Quality | undefined) ?? null
}

// "hunter_low_fuel" reads "Hunter low fuel", "mp5" reads "MP5"
export const readableId = (id: string): string => {
  const text = id
    .split('_')
    .map((word) => {
      return ACRONYMS.has(word) || /^[a-z]{1,4}\d+$/.test(word)
        ? word.toUpperCase()
        : word
    })
    .join(' ')
  return text.charAt(0).toUpperCase() + text.slice(1)
}

// the quality goes beside the name, so the name leaves it out
export const itemName = (id: string): string => {
  return readableId(id.replace(QUALITY, ''))
}

export const itemArt = (id: string): string => {
  const ammo = AMMO.exec(id)
  if (!ammo) return `/items/${id}.webp`
  const [, calibre, length, quality = 'low'] = ammo
  const round = `${calibre}x${length}`
  const file =
    round === '7.62x54'
      ? `${round}_rounds_${quality}`
      : (AMMO_ART[round] ?? `${round}_box`)
  return `/items/${file}.webp`
}
