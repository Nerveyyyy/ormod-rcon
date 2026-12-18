CREATE TYPE "public"."mute_source" AS ENUM('panel', 'game');--> statement-breakpoint
CREATE TABLE "player_mute" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"muted_at" timestamp (3) DEFAULT now() NOT NULL,
	"unmuted_at" timestamp (3),
	"reason" text,
	"source" "mute_source" NOT NULL,
	"muted_by_user_id" text,
	"unmuted_by_user_id" text
);
--> statement-breakpoint
ALTER TABLE "player_mute" ADD CONSTRAINT "player_mute_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_mute" ADD CONSTRAINT "player_mute_muted_by_user_id_user_id_fk" FOREIGN KEY ("muted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_mute" ADD CONSTRAINT "player_mute_unmuted_by_user_id_user_id_fk" FOREIGN KEY ("unmuted_by_user_id") REFERENCES "public"."user"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "player_mute_open_idx" ON "player_mute" USING btree ("server_id","steam_id") WHERE "player_mute"."unmuted_at" is null;--> statement-breakpoint
CREATE INDEX "player_mute_steam_idx" ON "player_mute" USING btree ("steam_id");