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
                                             "created_at" timestamptz NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS "santa_participants" (
                                                    "game_id" uuid NOT NULL REFERENCES "santa_games",
                                                    "name" text NOT NULL,
                                                    "recipient" text NOT NULL,
                                                    "claim_token" uuid UNIQUE,
                                                    "claimed_at" timestamptz,
                                                    PRIMARY KEY ("game_id", "name")
);
