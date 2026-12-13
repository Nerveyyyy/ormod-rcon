const STEAM_ID = /^\d{17}$/

export const isSteamId = (value: string): boolean => {
  return STEAM_ID.test(value)
}
