import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import {
  getPlayerCombatLogSchema,
  getPlayerDataSchema,
  getPlayerInventorySchema,
  kickPlayerSchema,
  listOnlinePlayersSchema,
  listPlayerSnapshotsSchema,
  listPlayerTeamsSchema,
  messagePlayerSchema,
  teleportPlayerSchema,
  unstickPlayerSchema,
} from './schemas.js'
import {
  getPlayerCombatLog,
  getPlayerData,
  getPlayerInventory,
  kickPlayer,
  listOnlinePlayers,
  listPlayerSnapshots,
  listPlayerTeams,
  messagePlayer,
  teleportPlayer,
  unstickPlayer,
} from './service.js'

const players: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listOnlinePlayers',
        tags: ['players'],
        summary: 'List the players online now',
        ...listOnlinePlayersSchema,
      },
    },
    listOnlinePlayers
  )

  fastify.post(
    '/:steamId/kick',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.kick', target: 'steamId' },
      },
      schema: {
        operationId: 'kickPlayer',
        tags: ['players'],
        summary: 'Kick a player',
        ...kickPlayerSchema,
      },
    },
    kickPlayer
  )

  fastify.post(
    '/:steamId/message',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.message', target: 'steamId' },
      },
      schema: {
        operationId: 'messagePlayer',
        tags: ['players'],
        summary: 'Send a private message to a player',
        ...messagePlayerSchema,
      },
    },
    messagePlayer
  )

  fastify.post(
    '/:steamId/teleport',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.teleport', target: 'steamId' },
      },
      schema: {
        operationId: 'teleportPlayer',
        tags: ['players'],
        summary: 'Teleport a player to a position or another player',
        ...teleportPlayerSchema,
      },
    },
    teleportPlayer
  )

  fastify.post(
    '/:steamId/unstick',
    {
      config: {
        permissions: { server: ['operate'] },
        audit: { action: 'player.unstick', target: 'steamId' },
      },
      schema: {
        operationId: 'unstickPlayer',
        tags: ['players'],
        summary: 'Lift a stuck player above their current position',
        ...unstickPlayerSchema,
      },
    },
    unstickPlayer
  )

  fastify.get(
    '/:steamId/snapshots',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listPlayerSnapshots',
        tags: ['players'],
        summary: 'List stored snapshots of a player, newest first',
        ...listPlayerSnapshotsSchema,
      },
    },
    listPlayerSnapshots
  )

  fastify.get(
    '/:steamId/data',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getPlayerData',
        tags: ['players'],
        summary: 'Get a player live data from the game',
        ...getPlayerDataSchema,
      },
    },
    getPlayerData
  )

  fastify.get(
    '/:steamId/combat-log',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getPlayerCombatLog',
        tags: ['players'],
        summary: 'Get a player combat log from the game',
        ...getPlayerCombatLogSchema,
      },
    },
    getPlayerCombatLog
  )

  fastify.get(
    '/:steamId/inventory',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getPlayerInventory',
        tags: ['players'],
        summary: 'Get a player inventory from the game',
        ...getPlayerInventorySchema,
      },
    },
    getPlayerInventory
  )

  fastify.get(
    '/:steamId/teams',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listPlayerTeams',
        tags: ['players'],
        summary: 'List the teams a player has been in, newest first',
        ...listPlayerTeamsSchema,
      },
    },
    listPlayerTeams
  )
}

export default players
