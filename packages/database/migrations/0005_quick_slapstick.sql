CREATE TABLE "world_map" (
	"organization_id" text NOT NULL,
	"seed" text NOT NULL,
	"game_version" text NOT NULL,
	"data" "bytea" NOT NULL,
	"uploaded_at" timestamp (3) NOT NULL,
	CONSTRAINT "world_map_organization_id_seed_pk" PRIMARY KEY("organization_id","seed")
);
--> statement-breakpoint
ALTER TABLE "world_map" ADD CONSTRAINT "world_map_organization_id_organization_id_fk" FOREIGN KEY ("organization_id") REFERENCES "public"."organization"("id") ON DELETE cascade ON UPDATE no action;