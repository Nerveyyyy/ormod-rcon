CREATE TABLE "player_hit" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"occurred_at" timestamp (3) NOT NULL,
	"event_id" text,
	"bullet_id" bigint,
	"shooter_steam_id" text,
	"shooter" text,
	"weapon" text,
	"shooter_x" real,
	"shooter_y" real,
	"shooter_z" real,
	"shooter_look_x" real,
	"shooter_look_y" real,
	"shooter_look_z" real,
	"target_steam_id" text,
	"target" text,
	"target_x" real,
	"target_y" real,
	"target_z" real,
	"hit_location" text,
	"bullet_type" text,
	"distance" real NOT NULL,
	"penetration" real NOT NULL,
	"old_hp" real NOT NULL,
	"new_hp" real NOT NULL,
	"inferred" boolean DEFAULT false NOT NULL,
	CONSTRAINT "player_hit_server_id_event_id_unique" UNIQUE("server_id","event_id")
);
--> statement-breakpoint
ALTER TABLE "player_hit" ADD CONSTRAINT "player_hit_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_hit_server_occurred_idx" ON "player_hit" USING btree ("server_id","occurred_at");--> statement-breakpoint
CREATE INDEX "player_hit_shooter_steam_id_idx" ON "player_hit" USING btree ("shooter_steam_id");--> statement-breakpoint
CREATE INDEX "player_hit_target_steam_id_idx" ON "player_hit" USING btree ("target_steam_id");