import { randomUUIDv7 } from 'node:crypto'
import {
  boolean,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
} from 'drizzle-orm/pg-core'

export const ipInfo = pgTable('ip_info', {
  id: text('id').primaryKey().$defaultFn(randomUUIDv7),
  ip: text('ip').notNull().unique(),
  country: text('country'),
  countryCode: text('country_code'),
  region: text('region'),
  city: text('city'),
  isp: text('isp'),
  org: text('org'),
  asn: text('asn'),
  proxy: boolean('proxy'),
  hosting: boolean('hosting'),
  mobile: boolean('mobile'),
  raw: jsonb('raw').notNull(),
  expiresAt: timestamp('expires_at', { precision: 3 }).notNull(),
})

export const steamProfile = pgTable('steam_profile', {
  steamId: text('steam_id').primaryKey(),
  accountCreatedAt: timestamp('account_created_at', { precision: 3 }),
  profileVisibility: text('profile_visibility'),
  vacBanned: boolean('vac_banned'),
  vacBanCount: integer('vac_ban_count'),
  gameBanCount: integer('game_ban_count'),
  communityBanned: boolean('community_banned'),
  economyBan: text('economy_ban'),
  lastBanAt: timestamp('last_ban_at', { precision: 3 }),
  raw: jsonb('raw').notNull(),
  expiresAt: timestamp('expires_at', { precision: 3 }).notNull(),
})
