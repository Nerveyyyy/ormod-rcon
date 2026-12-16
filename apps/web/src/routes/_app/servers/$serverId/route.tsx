import { createFileRoute, notFound, Outlet } from '@tanstack/react-router'
import type { JSX } from 'react'
import { serverQueryOptions } from '@/features/servers/queries'
import { ServerBar } from '@/features/servers/server-bar'
import { ApiError } from '@/lib/api'

const ServerLayout = (): JSX.Element => {
  const { serverId } = Route.useParams()
  return (
    <>
      <ServerBar serverId={serverId} />
      <Outlet />
    </>
  )
}

export const Route = createFileRoute('/_app/servers/$serverId')({
  loader: async ({ context, params }) => {
    try {
      await context.queryClient.ensureQueryData(
        serverQueryOptions(params.serverId)
      )
    } catch (error) {
      // a member without a role on the server gets 403 for it
      if (
        error instanceof ApiError &&
        (error.statusCode === 404 || error.statusCode === 403)
      ) {
        throw notFound()
      }
      throw error
    }
  },
  component: ServerLayout,
  // another server starts clean, so unsaved settings cannot follow to it
  remountDeps: ({ params }) => {
    return params
  },
})
