CREATE EXTENSION IF NOT EXISTS pg_trgm;--> statement-breakpoint
CREATE TYPE "public"."gap_cause" AS ENUM('socket_drop', 'shutdown_event', 'auth_failed');--> statement-breakpoint
CREATE TYPE "public"."server_role" AS ENUM('viewer', 'moderator', 'manager');--> statement-breakpoint
CREATE TYPE "public"."snapshot_kind" AS ENUM('playerdata', 'combatlog', 'inventory', 'party');--> statement-breakpoint
CREATE TYPE "public"."ban_scope" AS ENUM('all', 'servers');--> statement-breakpoint
CREATE TYPE "public"."ban_source" AS ENUM('panel', 'game');--> statement-breakpoint
CREATE TYPE "public"."ban_type" AS ENUM('player', 'ip');--> statement-breakpoint
CREATE TYPE "public"."actor_type" AS ENUM('user', 'schedule', 'mcp', 'system');--> statement-breakpoint
CREATE TYPE "public"."audit_channel" AS ENUM('web', 'mcp');--> statement-breakpoint
CREATE TYPE "public"."game_audit_kind" AS ENUM('kick', 'ban', 'unban', 'permission_change', 'command_executed', 'setting_change', 'restart');--> statement-breakpoint
CREATE TYPE "public"."schedule_action" AS ENUM('announce', 'set_time', 'set_weather', 'respawn_loot', 'update_settings', 'shutdown', 'message_player', 'kick_player', 'teleport_player', 'add_to_whitelist', 'remove_from_whitelist', 'set_admin', 'remove_admin');--> statement-breakpoint
CREATE TYPE "public"."webhook_kind" AS ENUM('chat', 'death', 'anticheat', 'anticheat_burst', 'flagged_join', 'moderation', 'server_online', 'server_offline', 'restart', 'performance');--> statement-breakpoint
CREATE TABLE "account" (
	"id" text PRIMARY KEY NOT NULL,
	"account_id" text NOT NULL,
	"provider_id" text NOT NULL,
	"user_id" text NOT NULL,
	"access_token" text,
	"refresh_token" text,
	"id_token" text,
	"access_token_expires_at" timestamp,
	"refresh_token_expires_at" timestamp,
	"scope" text,
	"password" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "invitation" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"email" text NOT NULL,
	"role" text,
	"status" text DEFAULT 'pending' NOT NULL,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"inviter_id" text NOT NULL,
	"server_roles" jsonb
);
--> statement-breakpoint
CREATE TABLE "jwks" (
	"id" text PRIMARY KEY NOT NULL,
	"public_key" text NOT NULL,
	"private_key" text NOT NULL,
	"created_at" timestamp NOT NULL,
	"expires_at" timestamp,
	"alg" text,
	"crv" text
);
--> statement-breakpoint
CREATE TABLE "member" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"user_id" text NOT NULL,
	"role" text DEFAULT 'member' NOT NULL,
	"created_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_access_token" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"client_id" text NOT NULL,
	"session_id" text,
	"user_id" text,
	"reference_id" text,
	"authorization_code_id" text,
	"resources" text[],
	"requested_user_info_claims" text[],
	"refresh_id" text,
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp NOT NULL,
	"revoked" timestamp,
	"confirmation" jsonb,
	"scopes" text[] NOT NULL,
	CONSTRAINT "oauth_access_token_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "oauth_client" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"client_secret" text,
	"client_discovery_id" text,
	"disabled" boolean DEFAULT false,
	"skip_consent" boolean,
	"enable_end_session" boolean,
	"subject_type" text,
	"scopes" text[],
	"client_credentials_scopes" text[] DEFAULT '{}',
	"user_id" text,
	"created_at" timestamp,
	"updated_at" timestamp,
	"name" text,
	"uri" text,
	"icon" text,
	"contacts" text[],
	"tos" text,
	"policy" text,
	"software_id" text,
	"software_version" text,
	"software_statement" text,
	"redirect_uris" text[] NOT NULL,
	"post_logout_redirect_uris" text[],
	"backchannel_logout_uri" text,
	"backchannel_logout_session_required" boolean,
	"token_endpoint_auth_method" text,
	"application_type" text,
	"jwks" text,
	"jwks_uri" text,
	"grant_types" text[],
	"response_types" text[],
	"require_pkce" boolean,
	"dpop_bound_access_tokens" boolean DEFAULT false,
	"reference_id" text,
	"metadata" jsonb,
	CONSTRAINT "oauth_client_client_id_unique" UNIQUE("client_id")
);
--> statement-breakpoint
CREATE TABLE "oauth_client_assertion" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_client_resource" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"resource_id" text NOT NULL,
	"metadata" jsonb,
	"created_at" timestamp
);
--> statement-breakpoint
CREATE TABLE "oauth_consent" (
	"id" text PRIMARY KEY NOT NULL,
	"client_id" text NOT NULL,
	"user_id" text,
	"reference_id" text,
	"resources" text[],
	"requested_user_info_claims" text[],
	"scopes" text[] NOT NULL,
	"created_at" timestamp NOT NULL,
	"updated_at" timestamp NOT NULL
);
--> statement-breakpoint
CREATE TABLE "oauth_refresh_token" (
	"id" text PRIMARY KEY NOT NULL,
	"token" text NOT NULL,
	"client_id" text NOT NULL,
	"session_id" text,
	"user_id" text NOT NULL,
	"reference_id" text,
	"authorization_code_id" text,
	"resources" text[],
	"requested_user_info_claims" text[],
	"expires_at" timestamp NOT NULL,
	"created_at" timestamp NOT NULL,
	"revoked" timestamp,
	"rotated_at" timestamp,
	"rotation_replay_response" text,
	"rotation_replay_expires_at" timestamp,
	"auth_time" timestamp,
	"confirmation" jsonb,
	"scopes" text[] NOT NULL,
	CONSTRAINT "oauth_refresh_token_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "oauth_resource" (
	"id" text PRIMARY KEY NOT NULL,
	"identifier" text NOT NULL,
	"name" text NOT NULL,
	"access_token_ttl" integer,
	"refresh_token_ttl" integer,
	"signing_algorithm" text,
	"signing_key_id" text,
	"allowed_scopes" text[],
	"custom_claims" jsonb,
	"dpop_bound_access_tokens_required" boolean DEFAULT false,
	"disabled" boolean DEFAULT false,
	"created_at" timestamp,
	"updated_at" timestamp,
	"policy_version" integer DEFAULT 1,
	"metadata" jsonb,
	CONSTRAINT "oauth_resource_identifier_unique" UNIQUE("identifier")
);
--> statement-breakpoint
CREATE TABLE "organization" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"slug" text NOT NULL,
	"logo" text,
	"created_at" timestamp NOT NULL,
	"metadata" text,
	CONSTRAINT "organization_slug_unique" UNIQUE("slug")
);
--> statement-breakpoint
CREATE TABLE "passkey" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text,
	"public_key" text NOT NULL,
	"user_id" text NOT NULL,
	"credential_id" text NOT NULL,
	"counter" integer NOT NULL,
	"device_type" text NOT NULL,
	"backed_up" boolean NOT NULL,
	"transports" text,
	"created_at" timestamp,
	"aaguid" text
);
--> statement-breakpoint
CREATE TABLE "session" (
	"id" text PRIMARY KEY NOT NULL,
	"expires_at" timestamp NOT NULL,
	"token" text NOT NULL,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp NOT NULL,
	"ip_address" text,
	"user_agent" text,
	"user_id" text NOT NULL,
	"active_organization_id" text,
	CONSTRAINT "session_token_unique" UNIQUE("token")
);
--> statement-breakpoint
CREATE TABLE "two_factor" (
	"id" text PRIMARY KEY NOT NULL,
	"secret" text NOT NULL,
	"backup_codes" text NOT NULL,
	"user_id" text NOT NULL,
	"verified" boolean DEFAULT true,
	"failed_verification_count" integer DEFAULT 0,
	"locked_until" timestamp
);
--> statement-breakpoint
CREATE TABLE "user" (
	"id" text PRIMARY KEY NOT NULL,
	"name" text NOT NULL,
	"email" text NOT NULL,
	"email_verified" boolean DEFAULT false NOT NULL,
	"image" text,
	"created_at" timestamp DEFAULT now() NOT NULL,
	"updated_at" timestamp DEFAULT now() NOT NULL,
	"two_factor_enabled" boolean DEFAULT false,
	"must_change_password" boolean DEFAULT false,
	CONSTRAINT "user_email_unique" UNIQUE("email")
);
--> statement-breakpoint
CREATE TABLE "connection_gap" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"started_at" timestamp (3) NOT NULL,
	"ended_at" timestamp (3),
	"cause" "gap_cause" NOT NULL
);
--> statement-breakpoint
CREATE TABLE "server" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"host" text NOT NULL,
	"port" integer NOT NULL,
	"password" text NOT NULL,
	"secure" boolean DEFAULT false NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"reported_name" text,
	"reported_version" text,
	"max_players" integer,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "server_organization_id_host_port_unique" UNIQUE("organization_id","host","port")
);
--> statement-breakpoint
CREATE TABLE "server_access" (
	"id" text PRIMARY KEY NOT NULL,
	"member_id" text NOT NULL,
	"server_id" text,
	"role" "server_role" NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "server_access_member_id_server_id_unique" UNIQUE NULLS NOT DISTINCT("member_id","server_id")
);
--> statement-breakpoint
CREATE TABLE "player" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"name" text NOT NULL,
	"first_seen_at" timestamp (3) NOT NULL,
	"last_seen_at" timestamp (3) NOT NULL,
	CONSTRAINT "player_organization_id_steam_id_unique" UNIQUE("organization_id","steam_id")
);
--> statement-breakpoint
CREATE TABLE "player_note" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"author_user_id" text,
	"body" text NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "player_session" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"event_id" text,
	"joined_at" timestamp (3) NOT NULL,
	"left_at" timestamp (3),
	"name" text NOT NULL,
	"ip" text,
	"leave_reason" text,
	"inferred" boolean DEFAULT false NOT NULL,
	CONSTRAINT "player_session_server_id_event_id_unique" UNIQUE("server_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "player_snapshot" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"kind" "snapshot_kind" NOT NULL,
	"data" jsonb NOT NULL,
	"requested_by_user_id" text,
	"polled" boolean DEFAULT false NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ip_info" (
	"id" text PRIMARY KEY NOT NULL,
	"ip" text NOT NULL,
	"country" text,
	"country_code" text,
	"region" text,
	"city" text,
	"isp" text,
	"org" text,
	"asn" text,
	"proxy" boolean,
	"hosting" boolean,
	"mobile" boolean,
	"raw" jsonb NOT NULL,
	"expires_at" timestamp (3) NOT NULL,
	CONSTRAINT "ip_info_ip_unique" UNIQUE("ip")
);
--> statement-breakpoint
CREATE TABLE "steam_profile" (
	"steam_id" text PRIMARY KEY NOT NULL,
	"account_created_at" timestamp (3),
	"profile_visibility" text,
	"vac_banned" boolean,
	"vac_ban_count" integer,
	"game_ban_count" integer,
	"community_banned" boolean,
	"economy_ban" text,
	"last_ban_at" timestamp (3),
	"raw" jsonb NOT NULL,
	"expires_at" timestamp (3) NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ban" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"type" "ban_type" NOT NULL,
	"steam_id" text,
	"ip" text,
	"reason" text NOT NULL,
	"scope" "ban_scope" NOT NULL,
	"source" "ban_source" NOT NULL,
	"created_by_user_id" text,
	"expires_at" timestamp (3),
	"lifted_at" timestamp (3),
	"lifted_by_user_id" text,
	"lift_reason" text,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ban_server" (
	"id" text PRIMARY KEY NOT NULL,
	"ban_id" text NOT NULL,
	"server_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"reason" text NOT NULL,
	"source" "ban_source" NOT NULL,
	"banned_at" timestamp (3) DEFAULT now() NOT NULL,
	"banned_by_user_id" text,
	"lifted_at" timestamp (3),
	"lifted_by_user_id" text,
	"lift_source" "ban_source",
	"lift_reason" text
);
--> statement-breakpoint
CREATE TABLE "anticheat_alert" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"occurred_at" timestamp (3) NOT NULL,
	"event_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"violation" text NOT NULL,
	"x" real NOT NULL,
	"y" real NOT NULL,
	"z" real NOT NULL,
	CONSTRAINT "anticheat_alert_server_id_event_id_unique" UNIQUE("server_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "chat_message" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"occurred_at" timestamp (3) NOT NULL,
	"event_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"name" text NOT NULL,
	"channel" text NOT NULL,
	"message" text NOT NULL,
	CONSTRAINT "chat_message_server_id_event_id_unique" UNIQUE("server_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "player_death" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"occurred_at" timestamp (3) NOT NULL,
	"event_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"killer_steam_id" text,
	"killer_name" text,
	"killer" text,
	"weapon" text,
	"cause" text NOT NULL,
	"distance" real,
	"headshot" boolean DEFAULT false NOT NULL,
	"x" real NOT NULL,
	"y" real NOT NULL,
	"z" real NOT NULL,
	CONSTRAINT "player_death_server_id_event_id_unique" UNIQUE("server_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "audit_log" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"actor_type" "actor_type" NOT NULL,
	"actor_id" text,
	"actor_label" text NOT NULL,
	"channel" "audit_channel",
	"server_id" text,
	"action" text NOT NULL,
	"target" text,
	"target_label" text,
	"details" jsonb,
	"ip" text,
	"user_agent" text,
	"created_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "game_audit" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"occurred_at" timestamp (3) NOT NULL,
	"event_id" text,
	"steam_id" text,
	"kind" "game_audit_kind" NOT NULL,
	"reason" text,
	"permission" text,
	"command" text,
	"setting" text,
	"value" text,
	"audit_log_id" text,
	CONSTRAINT "game_audit_server_id_event_id_unique" UNIQUE("server_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "watched_player" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"reason" text NOT NULL,
	"added_by_user_id" text,
	"server_ids" text[] DEFAULT '{}' NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "watched_player_organization_id_steam_id_unique" UNIQUE("organization_id","steam_id")
);
--> statement-breakpoint
CREATE TABLE "schedule" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"action" "schedule_action" NOT NULL,
	"params" jsonb NOT NULL,
	"server_ids" text[] DEFAULT '{}' NOT NULL,
	"pattern" text,
	"every_ms" integer,
	"run_at" timestamp (3),
	"tz" text,
	"created_by_user_id" text,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "webhook_rule" (
	"id" text PRIMARY KEY NOT NULL,
	"organization_id" text NOT NULL,
	"name" text NOT NULL,
	"enabled" boolean DEFAULT true NOT NULL,
	"url" text NOT NULL,
	"kind" "webhook_kind" NOT NULL,
	"server_ids" text[] DEFAULT '{}' NOT NULL,
	"options" jsonb NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "organization_settings" (
	"organization_id" text PRIMARY KEY NOT NULL,
	"new_account_days" integer NOT NULL,
	"alert_count" integer NOT NULL,
	"alert_window_days" integer NOT NULL,
	"watch_interval_minutes" integer DEFAULT 15 NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "account" ADD CONSTRAINT "account_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "invitation" ADD CONSTRAINT "invitation_inviter_id_user_id_fk" FOREIGN KEY ("inviter_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "member" ADD CONSTRAINT "member_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_access_token" ADD CONSTRAINT "oauth_access_token_client_id_oauth_client_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_client"("client_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_access_token" ADD CONSTRAINT "oauth_access_token_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_access_token" ADD CONSTRAINT "oauth_access_token_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_access_token" ADD CONSTRAINT "oauth_access_token_refresh_id_oauth_refresh_token_id_fk" FOREIGN KEY ("refresh_id") REFERENCES "public"."oauth_refresh_token"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_client" ADD CONSTRAINT "oauth_client_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_client_resource" ADD CONSTRAINT "oauth_client_resource_client_id_oauth_client_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_client"("client_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_client_resource" ADD CONSTRAINT "oauth_client_resource_resource_id_oauth_resource_identifier_fk" FOREIGN KEY ("resource_id") REFERENCES "public"."oauth_resource"("identifier") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_consent" ADD CONSTRAINT "oauth_consent_client_id_oauth_client_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_client"("client_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_consent" ADD CONSTRAINT "oauth_consent_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_refresh_token" ADD CONSTRAINT "oauth_refresh_token_client_id_oauth_client_client_id_fk" FOREIGN KEY ("client_id") REFERENCES "public"."oauth_client"("client_id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_refresh_token" ADD CONSTRAINT "oauth_refresh_token_session_id_session_id_fk" FOREIGN KEY ("session_id") REFERENCES "public"."session"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "oauth_refresh_token" ADD CONSTRAINT "oauth_refresh_token_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "passkey" ADD CONSTRAINT "passkey_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "session" ADD CONSTRAINT "session_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "two_factor" ADD CONSTRAINT "two_factor_user_id_user_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."user"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "connection_gap" ADD CONSTRAINT "connection_gap_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server" ADD CONSTRAINT "server_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_access" ADD CONSTRAINT "server_access_member_id_member_id_fk" FOREIGN KEY ("member_id") REFERENCES "public"."member"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_access" ADD CONSTRAINT "server_access_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player" ADD CONSTRAINT "player_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_note" ADD CONSTRAINT "player_note_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_note" ADD CONSTRAINT "player_note_author_user_id_user_id_fk" FOREIGN KEY ("author_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_session" ADD CONSTRAINT "player_session_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_snapshot" ADD CONSTRAINT "player_snapshot_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_snapshot" ADD CONSTRAINT "player_snapshot_requested_by_user_id_user_id_fk" FOREIGN KEY ("requested_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ban" ADD CONSTRAINT "ban_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ban" ADD CONSTRAINT "ban_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ban" ADD CONSTRAINT "ban_lifted_by_user_id_user_id_fk" FOREIGN KEY ("lifted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ban_server" ADD CONSTRAINT "ban_server_ban_id_ban_id_fk" FOREIGN KEY ("ban_id") REFERENCES "public"."ban"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ban_server" ADD CONSTRAINT "ban_server_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ban_server" ADD CONSTRAINT "ban_server_banned_by_user_id_user_id_fk" FOREIGN KEY ("banned_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ban_server" ADD CONSTRAINT "ban_server_lifted_by_user_id_user_id_fk" FOREIGN KEY ("lifted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "anticheat_alert" ADD CONSTRAINT "anticheat_alert_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chat_message" ADD CONSTRAINT "chat_message_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_death" ADD CONSTRAINT "player_death_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "audit_log" ADD CONSTRAINT "audit_log_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_audit" ADD CONSTRAINT "game_audit_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "game_audit" ADD CONSTRAINT "game_audit_audit_log_id_audit_log_id_fk" FOREIGN KEY ("audit_log_id") REFERENCES "public"."audit_log"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watched_player" ADD CONSTRAINT "watched_player_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "watched_player" ADD CONSTRAINT "watched_player_added_by_user_id_user_id_fk" FOREIGN KEY ("added_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "schedule" ADD CONSTRAINT "schedule_created_by_user_id_user_id_fk" FOREIGN KEY ("created_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "webhook_rule" ADD CONSTRAINT "webhook_rule_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "organization_settings" ADD CONSTRAINT "organization_settings_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "account_userId_idx" ON "account" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "invitation_organizationId_idx" ON "invitation" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "invitation_email_idx" ON "invitation" USING btree ("email");--> statement-breakpoint
CREATE INDEX "member_organizationId_idx" ON "member" USING btree ("organization_id");--> statement-breakpoint
CREATE INDEX "member_userId_idx" ON "member" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "oauthAccessToken_clientId_idx" ON "oauth_access_token" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "oauthAccessToken_sessionId_idx" ON "oauth_access_token" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "oauthAccessToken_userId_idx" ON "oauth_access_token" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "oauthAccessToken_authorizationCodeId_idx" ON "oauth_access_token" USING btree ("authorization_code_id");--> statement-breakpoint
CREATE INDEX "oauthAccessToken_refreshId_idx" ON "oauth_access_token" USING btree ("refresh_id");--> statement-breakpoint
CREATE INDEX "oauthClient_userId_idx" ON "oauth_client" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "oauthClientResource_clientId_resourceId_uidx" ON "oauth_client_resource" USING btree ("client_id","resource_id");--> statement-breakpoint
CREATE INDEX "oauthClientResource_clientId_idx" ON "oauth_client_resource" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "oauthClientResource_resourceId_idx" ON "oauth_client_resource" USING btree ("resource_id");--> statement-breakpoint
CREATE INDEX "oauthConsent_clientId_idx" ON "oauth_consent" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "oauthConsent_userId_idx" ON "oauth_consent" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "oauthRefreshToken_clientId_idx" ON "oauth_refresh_token" USING btree ("client_id");--> statement-breakpoint
CREATE INDEX "oauthRefreshToken_sessionId_idx" ON "oauth_refresh_token" USING btree ("session_id");--> statement-breakpoint
CREATE INDEX "oauthRefreshToken_userId_idx" ON "oauth_refresh_token" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "oauthRefreshToken_authorizationCodeId_idx" ON "oauth_refresh_token" USING btree ("authorization_code_id");--> statement-breakpoint
CREATE INDEX "passkey_userId_idx" ON "passkey" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "passkey_credentialID_idx" ON "passkey" USING btree ("credential_id");--> statement-breakpoint
CREATE INDEX "session_userId_idx" ON "session" USING btree ("user_id");--> statement-breakpoint
CREATE INDEX "twoFactor_secret_idx" ON "two_factor" USING btree ("secret");--> statement-breakpoint
CREATE INDEX "twoFactor_userId_idx" ON "two_factor" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "connection_gap_open_uidx" ON "connection_gap" USING btree ("server_id") WHERE "connection_gap"."ended_at" is null;--> statement-breakpoint
CREATE INDEX "player_note_org_steam_idx" ON "player_note" USING btree ("organization_id","steam_id");--> statement-breakpoint
CREATE UNIQUE INDEX "player_session_open_uidx" ON "player_session" USING btree ("server_id","steam_id") WHERE "player_session"."left_at" is null;--> statement-breakpoint
CREATE INDEX "player_session_server_joined_idx" ON "player_session" USING btree ("server_id","joined_at");--> statement-breakpoint
CREATE INDEX "player_session_steam_idx" ON "player_session" USING btree ("steam_id");--> statement-breakpoint
CREATE INDEX "player_snapshot_server_steam_created_idx" ON "player_snapshot" USING btree ("server_id","steam_id","created_at");--> statement-breakpoint
CREATE INDEX "ban_org_steam_active_idx" ON "ban" USING btree ("organization_id","steam_id") WHERE "ban"."lifted_at" is null;--> statement-breakpoint
CREATE INDEX "ban_server_ban_idx" ON "ban_server" USING btree ("ban_id");--> statement-breakpoint
CREATE UNIQUE INDEX "ban_server_active_idx" ON "ban_server" USING btree ("server_id","steam_id") WHERE "ban_server"."lifted_at" is null;--> statement-breakpoint
CREATE INDEX "anticheat_alert_server_occurred_idx" ON "anticheat_alert" USING btree ("server_id","occurred_at");--> statement-breakpoint
CREATE INDEX "chat_message_server_occurred_idx" ON "chat_message" USING btree ("server_id","occurred_at");--> statement-breakpoint
CREATE INDEX "chat_message_message_trgm_idx" ON "chat_message" USING gin ("message" gin_trgm_ops);--> statement-breakpoint
CREATE INDEX "player_death_server_occurred_idx" ON "player_death" USING btree ("server_id","occurred_at");--> statement-breakpoint
CREATE INDEX "player_death_distance_idx" ON "player_death" USING btree ("distance");--> statement-breakpoint
CREATE INDEX "audit_log_org_created_idx" ON "audit_log" USING btree ("organization_id","created_at");--> statement-breakpoint
CREATE INDEX "audit_log_server_created_idx" ON "audit_log" USING btree ("server_id","created_at");--> statement-breakpoint
CREATE INDEX "game_audit_server_occurred_idx" ON "game_audit" USING btree ("server_id","occurred_at");--> statement-breakpoint
CREATE VIEW "public"."server_timeline" AS (((((select "server_id", "occurred_at", 'chat' as "kind", "id", "steam_id" as "steam_id" from "chat_message") union all (select "server_id", "occurred_at", 'death' as "kind", "id", "steam_id" as "steam_id" from "player_death")) union all (select "server_id", "occurred_at", 'anticheat' as "kind", "id", "steam_id" as "steam_id" from "anticheat_alert")) union all (select "server_id", "occurred_at", 'audit' as "kind", "id", "steam_id" as "steam_id" from "game_audit")) union all (select "server_id", "joined_at", 'join' as "kind", "id", "steam_id" as "steam_id" from "player_session"));
--> statement-breakpoint
-- the better-auth schema generator cannot declare this, so it lives here
CREATE UNIQUE INDEX "member_organizationId_userId_uidx" ON "member" USING btree ("organization_id","user_id");
