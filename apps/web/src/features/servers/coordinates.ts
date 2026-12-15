const COORDINATE_LIMIT = 100_000

const NUMBER = /^[-+]?(\d+\.?\d*|\.\d+)$/

// null when the text is not a number or is out of range
export const parseCoordinate = (text: string): number | null => {
  const value = text.trim()
  if (!NUMBER.test(value)) return null
  const number = Number(value)
  return Math.abs(number) <= COORDINATE_LIMIT ? number : null
}

export interface PastedCoordinates {
  x: string
  y: string
  z: string
}

// "x, y, z" fills all three, "x, z" leaves the height empty
export const splitPastedCoordinates = (
  text: string
): PastedCoordinates | null => {
  const parts = text.trim().split(/[\s,;]+/)
  if (
    (parts.length !== 2 && parts.length !== 3) ||
    parts.some((part) => {
      return !NUMBER.test(part)
    })
  ) {
    return null
  }
  if (parts.length === 2) return { x: parts[0] ?? '', y: '', z: parts[1] ?? '' }
  return { x: parts[0] ?? '', y: parts[1] ?? '', z: parts[2] ?? '' }
}
