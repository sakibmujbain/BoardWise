DROP INDEX "chess_accounts_platform_username_idx";--> statement-breakpoint
CREATE UNIQUE INDEX "chess_accounts_user_id_platform_idx" ON "chess_accounts" USING btree ("user_id","platform");
