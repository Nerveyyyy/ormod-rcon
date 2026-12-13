import { createFileRoute, notFound, Outlet } from '@tanstack/react-router'
import { serverQueryOptions } from '@/features/servers/queries'
import { ApiError } from '@/lib/api'

export const Route = createFileRoute('/_app/servers/$serverId')({
  loader: async ({ context, params }) => {
    try {
      await context.queryClient.ensureQueryData(
        serverQueryOptions(params.serverId)
      )
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 404) {
        throw notFound()
      }
      throw error
    }
  },
  component: Outlet,
})
