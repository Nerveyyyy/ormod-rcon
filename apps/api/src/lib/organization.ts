import type { DbClient } from '@ormod/database'
import { organization } from '@ormod/database'

// another replica can finish setup, so the table decides, not this process
export const organizationExists = async (db: DbClient): Promise<boolean> => {
  const [row] = await db
    .select({ id: organization.id })
    .from(organization)
    .limit(1)
  return row !== undefined
}
