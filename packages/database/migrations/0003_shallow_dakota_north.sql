CREATE TABLE "player_position" (
	"server_id" text NOT NULL,
	"recorded_at" timestamp (3) NOT NULL,
	"world_id" text,
	"steam_ids" bigint[] NOT NULL,
	"x" smallint[] NOT NULL,
	"y" smallint[] NOT NULL,
	"z" smallint[] NOT NULL,
	CONSTRAINT "player_position_server_id_recorded_at_pk" PRIMARY KEY("server_id","recorded_at")
);
--> statement-breakpoint
CREATE TABLE "server_world" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"seed" text NOT NULL,
	"wiped_at" timestamp (3) NOT NULL,
	"first_seen_at" timestamp (3) NOT NULL,
	CONSTRAINT "server_world_server_id_seed_wiped_at_unique" UNIQUE("server_id","seed","wiped_at")
);
--> statement-breakpoint
ALTER TABLE "player_position" ADD CONSTRAINT "player_position_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "player_position" ADD CONSTRAINT "player_position_world_id_server_world_id_fk" FOREIGN KEY ("world_id") REFERENCES "public"."server_world"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_world" ADD CONSTRAINT "server_world_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "player_position_world_idx" ON "player_position" USING btree ("world_id");