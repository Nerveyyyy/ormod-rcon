import {
  findSecondFactors,
  fromNodeHeaders,
  hasSecondFactor,
  isViewOnly,
  secondFactorRequired,
} from '@ormod/auth'
import type { DbClient } from '@ormod/database'
import { eq, organization, organizationSettings } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { OwnSecondFactorMissing } from '#lib/errors.js'
import { mcpResource } from '#lib/mcp-caller.js'
import { loadFlagSettings } from '#lib/player-flags.js'
import type { Handler } from '#lib/server.js'
import type { getCommunitySchema, updateCommunitySchema } from './schemas.js'

const loadCommunity = async (
  db: DbClient,
  config: FastifyInstance['config'],
  { organizationId, userId }: { organizationId: string; userId: string }
) => {
  const [row] = await db
    .select({
      name: organization.name,
      slug: organization.slug,
      logo: organization.logo,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
  return {
    ...row!,
    ...(await loadFlagSettings(db, organizationId)),
    requireSecondFactor: await secondFactorRequired(db, organizationId),
    viewOnly: await isViewOnly(db, userId, organizationId),
    mcpUrl: config.MCP_ENABLED ? mcpResource(config.PUBLIC_URL) : null,
  }
}

export const getCommunity: Handler<typeof getCommunitySchema> = async (
  request
) => {
  const { db, config } = request.server
  return loadCommunity(db, config, request.member)
}

export const updateCommunity: Handler<typeof updateCommunitySchema> = async (
  request
) => {
  const { db, auth, config, rcon } = request.server
  const { organizationId, userId } = request.member
  const { name, logo, ...settings } = request.body
  // an owner without one would lose the right to turn it off again
  if (
    settings.requireSecondFactor &&
    !hasSecondFactor(await findSecondFactors(db, userId))
  ) {
    throw new OwnSecondFactorMissing()
  }
  if (name !== undefined || logo !== undefined) {
    await auth.api.updateOrganization({
      headers: fromNodeHeaders(request.headers),
      body: { organizationId, data: { name, logo } },
    })
  }
  if (Object.keys(settings).length > 0) {
    const values = {
      ...(await loadFlagSettings(db, organizationId)),
      ...settings,
    }
    await db
      .insert(organizationSettings)
      .values({ organizationId, ...values })
      .onConflictDoUpdate({
        target: organizationSettings.organizationId,
        set: values,
      })
    if (settings.positionIntervalSeconds !== undefined) {
      await rcon.reloadPlayersInterval(organizationId)
    }
  }
  return loadCommunity(db, config, request.member)
}
