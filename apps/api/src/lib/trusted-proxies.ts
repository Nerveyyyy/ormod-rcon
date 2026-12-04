export const DEFAULT_TRUSTED_PROXIES = ['127.0.0.0/8', '::1/128']

export const parseTrustedProxies = (raw?: string): string[] => {
  const list = (raw ?? '')
    .split(',')
    .map((entry) => {
      return entry.trim()
    })
    .filter(Boolean)
  return list.length > 0 ? list : DEFAULT_TRUSTED_PROXIES
}
