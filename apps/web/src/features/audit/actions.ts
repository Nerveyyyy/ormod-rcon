import { m } from '@/paraglide/messages.js'

// the actions the api writes, grouped by resource for the filter
export const ACTION_GROUPS = [
  {
    id: 'server',
    label: m.audit_group_server,
    actions: [
      'server.create',
      'server.update',
      'server.delete',
      'server.announce',
      'server.update_settings',
      'server.set_time',
      'server.set_weather',
      'server.respawn_loot',
      'server.shutdown',
    ],
  },
  {
    id: 'access',
    label: m.audit_group_access,
    actions: [
      'admin.set',
      'admin.remove',
      'community_admin.set',
      'community_admin.remove',
      'whitelist.add',
      'whitelist.remove',
    ],
  },
  {
    id: 'player',
    label: m.audit_group_player,
    actions: [
      'player.kick',
      'player.message',
      'player.teleport',
      'player.unstick',
      'player.mute',
      'player.unmute',
      'player.watch',
      'player.update_watch',
      'player.unwatch',
      'note.create',
      'note.update',
      'note.delete',
    ],
  },
  {
    id: 'ban',
    label: m.audit_group_ban,
    actions: ['ban.create', 'ban.lift'],
  },
  {
    id: 'automation',
    label: m.audit_group_automation,
    actions: [
      'webhook.create',
      'webhook.update',
      'webhook.delete',
      'webhook.send_test',
      'schedule.create',
      'schedule.update',
      'schedule.delete',
    ],
  },
  {
    id: 'community',
    label: m.audit_group_community,
    actions: [
      'community.update',
      'member.require_password_change',
      'map.upload',
      'map.delete',
    ],
  },
] as const

const ACTION_LABEL: Record<string, () => string> = {
  'server.create': m.audit_action_server_create,
  'server.update': m.audit_action_server_update,
  'server.delete': m.audit_action_server_delete,
  'server.announce': m.audit_action_server_announce,
  'server.update_settings': m.audit_action_server_update_settings,
  'server.set_time': m.audit_action_server_set_time,
  'server.set_weather': m.audit_action_server_set_weather,
  'server.respawn_loot': m.audit_action_server_respawn_loot,
  'server.shutdown': m.audit_action_server_shutdown,
  'admin.set': m.audit_action_admin_set,
  'admin.remove': m.audit_action_admin_remove,
  'community_admin.set': m.audit_action_community_admin_set,
  'community_admin.remove': m.audit_action_community_admin_remove,
  'whitelist.add': m.audit_action_whitelist_add,
  'whitelist.remove': m.audit_action_whitelist_remove,
  'player.kick': m.audit_action_player_kick,
  'player.message': m.audit_action_player_message,
  'player.teleport': m.audit_action_player_teleport,
  'player.unstick': m.audit_action_player_unstick,
  'player.mute': m.audit_action_player_mute,
  'player.unmute': m.audit_action_player_unmute,
  'player.watch': m.audit_action_player_watch,
  'player.update_watch': m.audit_action_player_update_watch,
  'player.unwatch': m.audit_action_player_unwatch,
  'note.create': m.audit_action_note_create,
  'note.update': m.audit_action_note_update,
  'note.delete': m.audit_action_note_delete,
  'ban.create': m.audit_action_ban_create,
  'ban.lift': m.audit_action_ban_lift,
  'webhook.create': m.audit_action_webhook_create,
  'webhook.update': m.audit_action_webhook_update,
  'webhook.delete': m.audit_action_webhook_delete,
  'webhook.send_test': m.audit_action_webhook_send_test,
  'schedule.create': m.audit_action_schedule_create,
  'schedule.update': m.audit_action_schedule_update,
  'schedule.delete': m.audit_action_schedule_delete,
  'community.update': m.audit_action_community_update,
  'member.require_password_change':
    m.audit_action_member_require_password_change,
  'map.upload': m.audit_action_map_upload,
  'map.delete': m.audit_action_map_delete,
}

// an action the web does not know yet shows as the api wrote it
export const auditActionLabel = (action: string): string => {
  return ACTION_LABEL[action]?.() ?? action
}
