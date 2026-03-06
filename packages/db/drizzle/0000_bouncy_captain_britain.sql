CREATE TYPE "public"."analysis_job_status" AS ENUM('queued', 'running', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."analysis_mode" AS ENUM('fast', 'deep');--> statement-breakpoint
CREATE TYPE "public"."color" AS ENUM('white', 'black');--> statement-breakpoint
CREATE TYPE "public"."game_result" AS ENUM('win', 'draw', 'loss');--> statement-breakpoint
CREATE TYPE "public"."sync_status" AS ENUM('pending', 'running', 'completed', 'failed');--> statement-breakpoint
CREATE TYPE "public"."time_class" AS ENUM('bullet', 'blitz', 'rapid', 'daily');--> statement-breakpoint
CREATE TABLE "agg_group_weekly" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"week_start" timestamp with time zone NOT NULL,
	"username" varchar(100) NOT NULL,
	"games_played" integer DEFAULT 0 NOT NULL,
	"rating_delta_bullet" integer DEFAULT 0,
	"rating_delta_blitz" integer DEFAULT 0,
	"rating_delta_rapid" integer DEFAULT 0
);
--> statement-breakpoint
CREATE TABLE "analysis_jobs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"mode" "analysis_mode" NOT NULL,
	"status" "analysis_job_status" DEFAULT 'queued' NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"finished_at" timestamp with time zone,
	"error" text
);
--> statement-breakpoint
CREATE TABLE "analysis_summary" (
	"game_id" uuid PRIMARY KEY NOT NULL,
	"accuracy_like" real,
	"key_lessons" jsonb DEFAULT '[]'::jsonb,
	"opening_note" text,
	"endgame_note" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "analysis_turning_points" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"game_id" uuid NOT NULL,
	"ply" integer NOT NULL,
	"fen" text NOT NULL,
	"eval_before_cp" integer NOT NULL,
	"eval_after_cp" integer NOT NULL,
	"swing_cp" integer NOT NULL,
	"played_move_uci" varchar(10) NOT NULL,
	"best_move_uci" varchar(10) NOT NULL,
	"best_line_pv" text,
	"category" varchar(50)
);
--> statement-breakpoint
CREATE TABLE "chess_accounts" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"platform" varchar(50) DEFAULT 'chesscom' NOT NULL,
	"username" varchar(100) NOT NULL,
	"last_sync_at" timestamp with time zone,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "games" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"platform_game_id" varchar(255) NOT NULL,
	"game_url" text,
	"end_time" timestamp with time zone NOT NULL,
	"time_class" time_class NOT NULL,
	"time_control" varchar(50),
	"rated" boolean DEFAULT true NOT NULL,
	"color" "color" NOT NULL,
	"result" "game_result" NOT NULL,
	"opponent" varchar(100) NOT NULL,
	"player_rating" integer NOT NULL,
	"opponent_rating" integer NOT NULL,
	"eco" varchar(10),
	"opening_name" varchar(255),
	"pgn" text,
	"total_moves" integer,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "group_members" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"group_id" uuid NOT NULL,
	"platform" varchar(50) DEFAULT 'chesscom' NOT NULL,
	"username" varchar(100) NOT NULL,
	"added_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "groups" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"owner_user_id" uuid NOT NULL,
	"name" varchar(255) NOT NULL,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "sync_runs" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"user_id" uuid NOT NULL,
	"status" "sync_status" DEFAULT 'pending' NOT NULL,
	"started_at" timestamp with time zone,
	"finished_at" timestamp with time zone,
	"fetched_games" integer DEFAULT 0 NOT NULL,
	"new_games" integer DEFAULT 0 NOT NULL,
	"error" text,
	"created_at" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "users" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"email" varchar(255) NOT NULL,
	"password_hash" text,
	"name" varchar(255),
	"created_at" timestamp with time zone DEFAULT now() NOT NULL,
	"updated_at" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "users_email_unique" UNIQUE("email")
);
--> statement-breakpoint
ALTER TABLE "agg_group_weekly" ADD CONSTRAINT "agg_group_weekly_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analysis_jobs" ADD CONSTRAINT "analysis_jobs_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analysis_summary" ADD CONSTRAINT "analysis_summary_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "analysis_turning_points" ADD CONSTRAINT "analysis_turning_points_game_id_games_id_fk" FOREIGN KEY ("game_id") REFERENCES "public"."games"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "chess_accounts" ADD CONSTRAINT "chess_accounts_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "games" ADD CONSTRAINT "games_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "group_members" ADD CONSTRAINT "group_members_group_id_groups_id_fk" FOREIGN KEY ("group_id") REFERENCES "public"."groups"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "groups" ADD CONSTRAINT "groups_owner_user_id_users_id_fk" FOREIGN KEY ("owner_user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "sync_runs" ADD CONSTRAINT "sync_runs_user_id_users_id_fk" FOREIGN KEY ("user_id") REFERENCES "public"."users"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "agg_group_weekly_unique_idx" ON "agg_group_weekly" USING btree ("group_id","week_start","username");--> statement-breakpoint
CREATE INDEX "agg_group_weekly_group_week_idx" ON "agg_group_weekly" USING btree ("group_id","week_start");--> statement-breakpoint
CREATE INDEX "analysis_jobs_game_id_idx" ON "analysis_jobs" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "analysis_jobs_status_idx" ON "analysis_jobs" USING btree ("status");--> statement-breakpoint
CREATE INDEX "analysis_tp_game_id_idx" ON "analysis_turning_points" USING btree ("game_id");--> statement-breakpoint
CREATE INDEX "analysis_tp_swing_idx" ON "analysis_turning_points" USING btree ("game_id","swing_cp");--> statement-breakpoint
CREATE UNIQUE INDEX "chess_accounts_platform_username_idx" ON "chess_accounts" USING btree ("platform","username");--> statement-breakpoint
CREATE INDEX "chess_accounts_user_id_idx" ON "chess_accounts" USING btree ("user_id");--> statement-breakpoint
CREATE UNIQUE INDEX "games_user_platform_game_idx" ON "games" USING btree ("user_id","platform_game_id");--> statement-breakpoint
CREATE INDEX "games_user_end_time_idx" ON "games" USING btree ("user_id","end_time");--> statement-breakpoint
CREATE INDEX "games_user_time_class_idx" ON "games" USING btree ("user_id","time_class");--> statement-breakpoint
CREATE INDEX "games_user_result_idx" ON "games" USING btree ("user_id","result");--> statement-breakpoint
CREATE INDEX "games_user_eco_idx" ON "games" USING btree ("user_id","eco");--> statement-breakpoint
CREATE UNIQUE INDEX "group_members_unique_idx" ON "group_members" USING btree ("group_id","platform","username");--> statement-breakpoint
CREATE INDEX "group_members_group_id_idx" ON "group_members" USING btree ("group_id");--> statement-breakpoint
CREATE INDEX "sync_runs_user_id_idx" ON "sync_runs" USING btree ("user_id");