import { playerSession, sql } from '@ormod/database'

const PRIVATE_V4 =
  '^(::ffff:)?(0|10|127|169\\.254|192\\.168|172\\.(1[6-9]|2[0-9]|3[01])|100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7]))\\.'
const PRIVATE_V6 = '^(::1?$|f[cd]|fe[89ab])'

// A game server behind a proxy or container gateway reports that machine's
// private address for every player, which says nothing about the player.
export const hasPublicIp = sql<boolean>`(${playerSession.ip} !~* ${PRIVATE_V4} and ${playerSession.ip} !~* ${PRIVATE_V6})`
