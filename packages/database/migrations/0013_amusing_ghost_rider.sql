CREATE TYPE "public"."base_removal" AS ENUM('cleared', 'destroyed', 'missing');--> statement-breakpoint
CREATE TABLE "base" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"world_id" text,
	"game_base_id" bigint NOT NULL,
	"x" real NOT NULL,
	"y" real NOT NULL,
	"z" real NOT NULL,
	"poi" boolean NOT NULL,
	"team_allowed" boolean,
	"active" boolean,
	"first_seen_at" timestamp (3) NOT NULL,
	"last_seen_at" timestamp (3) NOT NULL,
	"cleared_at" timestamp (3),
	"clear_reason" "base_removal",
	CONSTRAINT "base_server_id_world_id_game_base_id_unique" UNIQUE NULLS NOT DISTINCT("server_id","world_id","game_base_id")
);
--> statement-breakpoint
CREATE TABLE "base_auth" (
	"id" text PRIMARY KEY NOT NULL,
	"base_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"owner" boolean DEFAULT false NOT NULL,
	"authorized_at" timestamp (3) NOT NULL,
	"removed_at" timestamp (3),
	"remove_reason" "base_removal",
	"event_id" text,
	"inferred" boolean DEFAULT false NOT NULL,
	CONSTRAINT "base_auth_base_id_event_id_unique" UNIQUE("base_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "base_clear" (
	"id" text PRIMARY KEY NOT NULL,
	"base_id" text NOT NULL,
	"cleared_at" timestamp (3) NOT NULL,
	"reason" "base_removal" NOT NULL,
	"event_id" text,
	CONSTRAINT "base_clear_base_id_event_id_unique" UNIQUE("base_id","event_id")
);
--> statement-breakpoint
ALTER TABLE "base" ADD CONSTRAINT "base_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "base" ADD CONSTRAINT "base_world_id_server_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."server_world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "base_auth" ADD CONSTRAINT "base_auth_base_id_base_id_fk" FOREIGN KEY ("base_id") REFERENCES "public"."base"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "base_clear" ADD CONSTRAINT "base_clear_base_id_base_id_fk" FOREIGN KEY ("base_id") REFERENCES "public"."base"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "base_auth_open_idx" ON "base_auth" USING btree ("base_id","steam_id") WHERE "base_auth"."removed_at" is null;--> statement-breakpoint
CREATE INDEX "base_auth_steam_id_idx" ON "base_auth" USING btree ("steam_id");