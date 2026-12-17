CREATE TABLE "player_team" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"event_id" text,
	"leader_steam_id" text NOT NULL,
	"created_at" timestamp (3) NOT NULL,
	"disbanded_at" timestamp (3),
	"inferred" boolean DEFAULT false NOT NULL,
	CONSTRAINT "player_team_server_id_event_id_unique" UNIQUE("server_id","event_id")
);
--> statement-breakpoint
CREATE TABLE "player_team_member" (
	"id" text PRIMARY KEY NOT NULL,
	"team_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"name" text,
	"joined_at" timestamp (3) NOT NULL,
	"left_at" timestamp (3),
	"inferred" boolean DEFAULT false NOT NULL
);
--> statement-breakpoint
ALTER TABLE "player_team" ADD CONSTRAINT "player_team_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_team_member" ADD CONSTRAINT "player_team_member_team_id_player_team_id_fk" FOREIGN KEY ("team_id") REFERENCES "public"."player_team"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "player_team_open_uidx" ON "player_team" USING btree ("server_id","leader_steam_id") WHERE "player_team"."disbanded_at" is null;--> statement-breakpoint
CREATE UNIQUE INDEX "player_team_member_open_uidx" ON "player_team_member" USING btree ("team_id","steam_id") WHERE "player_team_member"."left_at" is null;--> statement-breakpoint
CREATE INDEX "player_team_member_team_idx" ON "player_team_member" USING btree ("team_id");--> statement-breakpoint
CREATE INDEX "player_team_member_steam_idx" ON "player_team_member" USING btree ("steam_id");
--> statement-breakpoint
DELETE FROM "player_snapshot" WHERE "kind" = 'party';
