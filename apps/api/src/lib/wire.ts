type Wire<T> = {
  [K in keyof T]: T[K] extends Date
    ? string
    : T[K] extends Date | null
      ? string | null
      : T[K]
}

export const toWire = <T extends object>(row: T): Wire<T> => {
  return Object.fromEntries(
    Object.entries(row).map(([key, value]) => {
      return [key, value instanceof Date ? value.toISOString() : value]
    })
  ) as Wire<T>
}
