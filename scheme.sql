CREATE TABLE IF NOT EXISTS "insights" (
                                          "insight_id" uuid PRIMARY KEY NOT NULL,
                                          "event_id" uuid NOT NULL,
                                          "insight" text NOT NULL,
                                          "created_at" timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS  "insights_events" (
                                                  "event_id" uuid PRIMARY KEY NOT NULL,
                                                  "event_subject" text NOT NULL,
                                                  "club_id" int8 NOT NULL,
                                                  "filling" boolean NOT NULL DEFAULT true,
                                                  "finished" boolean NOT NULL DEFAULT false,
                                                  "created_at" timestamptz NOT NULL DEFAULT NOW(),
                                                  "started_at" timestamptz,
                                                  "finished_at" timestamptz
);

CREATE TABLE IF NOT EXISTS "santa_games" (
                                             "game_id" uuid PRIMARY KEY NOT NULL,
                                             "admin_token" uuid UNIQUE NOT NULL,
                                             "title" text NOT NULL,
                                             "drawn_at" timestamptz,
                                             "created_at" timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "santa_participants" (
                                                    "game_id" uuid NOT NULL REFERENCES "santa_games",
                                                    "name" text NOT NULL,
                                                    "recipient" text,
                                                    "claim_token" uuid UNIQUE,
                                                    "claimed_at" timestamptz,
                                                    PRIMARY KEY ("game_id", "name")
);

CREATE UNIQUE INDEX IF NOT EXISTS "santa_participants_name" ON "santa_participants" ("game_id", lower("name"));

CREATE TABLE IF NOT EXISTS "santa_rules" (
                                             "game_id" uuid NOT NULL REFERENCES "santa_games",
                                             "first" text NOT NULL,
                                             "second" text NOT NULL,
                                             PRIMARY KEY ("game_id", "first", "second")
);

ALTER TABLE "santa_participants" ADD COLUMN IF NOT EXISTS "wish" text NOT NULL DEFAULT '';
ALTER TABLE "santa_participants" ADD COLUMN IF NOT EXISTS "group_name" text NOT NULL DEFAULT '';

CREATE TABLE IF NOT EXISTS "wrapped" (
                                         "wrapped_id" uuid PRIMARY KEY NOT NULL,
                                         "admin_token" uuid UNIQUE NOT NULL,
                                         "club_id" int8 NOT NULL,
                                         "people" text[] NOT NULL DEFAULT '{}',
                                         "published_at" timestamptz,
                                         "created_at" timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "wrapped_answers" (
                                                 "wrapped_id" uuid NOT NULL REFERENCES "wrapped",
                                                 "respondent" uuid NOT NULL,
                                                 "question" text NOT NULL,
                                                 "answer" text NOT NULL,
                                                 "updated_at" timestamptz NOT NULL DEFAULT NOW(),
                                                 PRIMARY KEY ("wrapped_id", "respondent", "question")
);

CREATE UNIQUE INDEX IF NOT EXISTS "wrapped_answers_name" ON "wrapped_answers" ("wrapped_id", "answer") WHERE "question" = 'me';
