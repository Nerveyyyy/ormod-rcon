CREATE TABLE "server_state" (
	"id" text PRIMARY KEY NOT NULL,
	"server_id" text NOT NULL,
	"recorded_at" timestamp (3) NOT NULL,
	"day" integer,
	"weather" text,
	"version" text
);
--> statement-breakpoint
ALTER TABLE "server_state" ADD CONSTRAINT "server_state_server_id_server_id_fk" FOREIGN KEY ("server_id") REFERENCES "public"."server"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "server_state_server_idx" ON "server_state" USING btree ("server_id","recorded_at");