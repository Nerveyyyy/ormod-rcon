const RESET_HOSTS = new Set(['localhost', '127.0.0.1', 'postgres'])

export const assertResetAllowed = (connectionString: string): void => {
  const { hostname } = new URL(connectionString)
  if (!RESET_HOSTS.has(hostname)) {
    throw new Error(
      `refusing --reset: host "${hostname}" is not localhost, 127.0.0.1 or postgres`
    )
  }
}
