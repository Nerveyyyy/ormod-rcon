type Point = [number, number]

export const worstOf = (points: Point[]): number | undefined => {
  if (points.length === 0) return undefined
  return Math.max(
    ...points.map(([, value]) => {
      return value
    })
  )
}

// one point per bucket with the highest value in it
export const worstPer = (points: Point[], bucketMs: number): Point[] => {
  const worst = new Map<number, number>()
  for (const [time, value] of points) {
    const start = Math.floor(time / bucketMs) * bucketMs
    worst.set(start, Math.max(worst.get(start) ?? 0, value))
  }
  return [...worst]
}
