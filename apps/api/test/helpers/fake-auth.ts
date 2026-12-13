export const forwarded: string[] = []

// The cookie header carries the user id, 'broken' simulates a dead store.
export const fakeAuth = () => {
  return {
    api: {
      getSession: async ({ headers }: { headers: Headers }) => {
        const id = headers.get('cookie')
        if (!id) return null
        if (id === 'broken') throw new Error('redis down')
        return {
          user: {
            id,
            email: `${id}@example.com`,
            name: id,
            emailVerified: false,
            mustChangePassword: id === 'forced',
          },
          session: { id: `s-${id}`, activeOrganizationId: 'org' },
        }
      },
      signInEmail: async () => {
        const headers = new Headers()
        headers.append('set-cookie', 'ormod.session_token=abc')
        headers.append('set-cookie', 'ormod.session_data=def')
        return { headers }
      },
    },
    $context: Promise.resolve({
      secondaryStorage: {
        get: async () => {
          return null
        },
      },
    }),
    handler: async (request: Request) => {
      forwarded.push(new URL(request.url).pathname)
      return new Response('{}', { status: 200 })
    },
  }
}
