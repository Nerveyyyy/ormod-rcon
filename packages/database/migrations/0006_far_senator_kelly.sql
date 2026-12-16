CREATE TYPE "public"."game_permission" AS ENUM('operator', 'admin', 'server');--> statement-breakpoint
CREATE TABLE "community_admin" (
	"organization_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"permission" "game_permission" NOT NULL,
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "community_admin_organization_id_steam_id_pk" PRIMARY KEY("organization_id","steam_id")
);
--> statement-breakpoint
CREATE TABLE "server_admin_override" (
	"server_id" text NOT NULL,
	"steam_id" text NOT NULL,
	"permission" "game_permission",
	"created_at" timestamp (3) DEFAULT now() NOT NULL,
	"updated_at" timestamp (3) DEFAULT now() NOT NULL,
	CONSTRAINT "server_admin_override_server_id_steam_id_pk" PRIMARY KEY("server_id","steam_id")
);
--> statement-breakpoint
ALTER TABLE "community_admin" ADD CONSTRAINT "community_admin_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "server_admin_override" ADD CONSTRAINT "server_admin_override_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;