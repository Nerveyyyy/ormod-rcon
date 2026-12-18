ALTER TABLE "player_session" ADD COLUMN "owner_steam_id" text;--> statement-breakpoint
ALTER TABLE "player_position" ADD COLUMN "px" real[];--> statement-breakpoint
ALTER TABLE "player_position" ADD COLUMN "py" real[];--> statement-breakpoint
ALTER TABLE "player_position" ADD COLUMN "pz" real[];--> statement-breakpoint
ALTER TABLE "player_position" ADD COLUMN "look_x" real[];--> statement-breakpoint
ALTER TABLE "player_position" ADD COLUMN "look_y" real[];--> statement-breakpoint
ALTER TABLE "player_position" ADD COLUMN "look_z" real[];--> statement-breakpoint
ALTER TABLE "player_position" ADD COLUMN "vehicle_ids" bigint[];