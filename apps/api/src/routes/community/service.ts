import { can, fromNodeHeaders } from '@ormod/auth'
import type { DbClient } from '@ormod/database'
import { eq, organization, organizationSettings } from '@ormod/database'
import { PermissionDenied } from '../../lib/errors.js'
import { loadFlagSettings } from '../../lib/player-flags.js'
import type { Handler } from '../../lib/server.js'
import type { getCommunitySchema, updateCommunitySchema } from './schemas.js'

const loadCommunity = async (db: DbClient, organizationId: string) => {
  const [row] = await db
    .select({
      name: organization.name,
      slug: organization.slug,
      logo: organization.logo,
    })
    .from(organization)
    .where(eq(organization.id, organizationId))
  return { ...row!, ...(await loadFlagSettings(db, organizationId)) }
}

export const getCommunity: Handler<typeof getCommunitySchema> = async (
  request
) => {
  return loadCommunity(request.server.db, request.member.organizationId)
}

export const updateCommunity: Handler<typeof updateCommunitySchema> = async (
  request
) => {
  const { db, auth } = request.server
  const { organizationId, role } = request.member
  const { name, logo, ...thresholds } = request.body
  if (name !== undefined || logo !== undefined) {
    if (!can(role, { organization: ['update'] })) {
      throw new PermissionDenied()
    }
    await auth.api.updateOrganization({
      headers: fromNodeHeaders(request.headers),
      body: { organizationId, data: { name, logo } },
    })
  }
  if (Object.keys(thresholds).length > 0) {
    const values = {
      ...(await loadFlagSettings(db, organizationId)),
      ...thresholds,
    }
    await db
      .insert(organizationSettings)
      .values({ organizationId, ...values })
      .onConflictDoUpdate({
        target: organizationSettings.organizationId,
        set: values,
      })
  }
  return loadCommunity(db, organizationId)
}
