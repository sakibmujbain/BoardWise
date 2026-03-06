CREATE TABLE "analysis_positions" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"ply" integer NOT NULL,
	"fen" text NOT NULL,
	"move_played" varchar(10),
	"eval_cp" integer DEFAULT 0 NOT NULL,
	"is_mate" boolean DEFAULT false NOT NULL,
	"mate_in" integer,
	"best_move_uci" varchar(10),
	"best_line_pv" text,
	"classification" varchar(20),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
ALTER TABLE "analysis_positions" ADD CONSTRAINT "analysis_positions_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "analysis_positions_game_ply_idx" ON "analysis_positions" USING btree ("game_id","ply");--> statement-breakpoint
CREATE INDEX "analysis_positions_game_id_idx" ON "analysis_positions" USING btree ("game_id");