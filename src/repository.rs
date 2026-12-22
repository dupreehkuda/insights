use crate::models::{
    BriefEventInfo, InsightsSummaryTemplate, RegisterEventRequest, RegisterInsight, SantaGame,
    SantaMe, SantaPerson, SantaRule, Wrapped, WrappedRespondent, WrappedStats,
};
use bb8_postgres::bb8::Pool;
use bb8_postgres::{tokio_postgres::NoTls, PostgresConnectionManager};
use tokio_postgres::Error;
use uuid::Uuid;

#[derive(Clone)]
pub struct Repository {
    pool: Pool<PostgresConnectionManager<NoTls>>,
}

pub async fn new_postgres_repository(dsn: &str) -> Result<Repository, Error> {
    let manager = PostgresConnectionManager::new(dsn.parse()?, NoTls);
    let pool = Pool::builder().build(manager).await.unwrap();

    Ok(Repository { pool })
}

impl Repository {
    pub async fn register_new_event(&self, req: RegisterEventRequest) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        let result = conn
            .execute(
                "INSERT INTO insights_events (event_id, event_subject, club_id) VALUES ($1, $2, $3);",
                &[&req.event_id, &req.event_subject, &req.club_id]
            )
            .await;

        result.map(|_| ())
    }

    pub async fn register_new_insight(&self, req: RegisterInsight) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        let result = conn
            .execute(
                "INSERT INTO insights (insight_id, event_id, insight) VALUES ($1, $2, $3);",
                &[&req.insight_id, &req.event_id, &req.insight],
            )
            .await;

        result.map(|_| ())
    }

    pub async fn check_event_existence(&self, event_id: Uuid) -> Result<bool, Error> {
        let conn = self.pool.get().await.unwrap();
        let result = conn
            .query(
                "SELECT event_id FROM insights_events WHERE event_id = $1;",
                &[&event_id],
            )
            .await
            .unwrap();

        Ok(!result.is_empty())
    }

    pub async fn get_brief_event_info(&self, event_id: Uuid) -> Result<BriefEventInfo, Error> {
        let conn = self.pool.get().await.unwrap();
        let result = conn
            .query(
                "SELECT event_subject, filling, finished FROM insights_events WHERE event_id = $1;",
                &[&event_id],
            )
            .await
            .unwrap();

        if result.is_empty() {
            return Ok(BriefEventInfo {
                event_subject: "".to_string(),
                filling: false,
                finished: false,
            });
        }

        let event_subject: String = result[0].get(0);
        let filling: bool = result[0].get(1);
        let finished: bool = result[0].get(2);

        Ok(BriefEventInfo {
            event_subject,
            filling,
            finished,
        })
    }

    pub async fn start_event(&self, event_id: Uuid) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        let result = conn
            .execute(
                "UPDATE insights_events SET filling = false, started_at = now() WHERE event_id = $1;",
                &[&event_id],
            )
            .await;

        result.map(|_| ())
    }

    pub async fn finish_event(&self, event_id: Uuid) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        let result = conn
            .execute(
                "UPDATE insights_events SET finished = true, finished_at = now() WHERE event_id = $1;",
                &[&event_id],
            )
            .await;

        result.map(|_| ())
    }

    pub async fn get_all_insights_for_event(
        &self,
        event_id: Uuid,
    ) -> Result<InsightsSummaryTemplate, Error> {
        let conn = self.pool.get().await.unwrap();
        let result = conn
            .query(
                "SELECT insight FROM insights WHERE event_id = $1;",
                &[&event_id],
            )
            .await
            .unwrap();

        let mut ans = InsightsSummaryTemplate {
            event_subject: String::new(),
            insights: vec![],
        };

        for row in result {
            ans.insights.push(row.get(0))
        }

        Ok(ans)
    }

    pub async fn create_santa_game(
        &self,
        game_id: Uuid,
        admin_token: Uuid,
        title: &str,
    ) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "INSERT INTO santa_games (game_id, admin_token, title) VALUES ($1, $2, $3);",
            &[&game_id, &admin_token, &title],
        )
        .await
        .map(|_| ())
    }

    pub async fn get_santa_game(&self, game_id: Uuid) -> Result<Option<SantaGame>, Error> {
        self.query_santa_game(
            "SELECT g.game_id, g.title, g.drawn_at IS NOT NULL, p.name, p.claim_token IS NOT NULL, p.group_name FROM santa_games g LEFT JOIN santa_participants p USING (game_id) WHERE g.game_id = $1 ORDER BY lower(p.name);",
            game_id,
        )
        .await
    }

    pub async fn get_santa_game_by_admin(
        &self,
        admin_token: Uuid,
    ) -> Result<Option<SantaGame>, Error> {
        self.query_santa_game(
            "SELECT g.game_id, g.title, g.drawn_at IS NOT NULL, p.name, p.claim_token IS NOT NULL, p.group_name FROM santa_games g LEFT JOIN santa_participants p USING (game_id) WHERE g.admin_token = $1 ORDER BY lower(p.name);",
            admin_token,
        )
        .await
    }

    async fn query_santa_game(&self, sql: &str, id: Uuid) -> Result<Option<SantaGame>, Error> {
        let conn = self.pool.get().await.unwrap();
        let rows = conn.query(sql, &[&id]).await?;
        let Some(first) = rows.first() else {
            return Ok(None);
        };
        let game_id: Uuid = first.get(0);
        let rules = conn
            .query(
                "SELECT first, second FROM santa_rules WHERE game_id = $1 ORDER BY lower(first), lower(second);",
                &[&game_id],
            )
            .await?;

        Ok(Some(SantaGame {
            game_id,
            title: first.get(1),
            drawn: first.get(2),
            people: rows
                .iter()
                .filter_map(|row| {
                    row.get::<_, Option<String>>(3).map(|name| SantaPerson {
                        name,
                        claimed: row.get(4),
                        group: row.get(5),
                    })
                })
                .collect(),
            rules: rules
                .iter()
                .map(|row| SantaRule {
                    first: row.get(0),
                    second: row.get(1),
                })
                .collect(),
        }))
    }

    pub async fn add_santa_rule(
        &self,
        admin_token: Uuid,
        first: &str,
        second: &str,
    ) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "INSERT INTO santa_rules (game_id, first, second) SELECT g.game_id, $2::text, $3::text FROM santa_games g WHERE g.admin_token = $1 AND g.drawn_at IS NULL AND EXISTS (SELECT 1 FROM santa_participants p WHERE p.game_id = g.game_id AND p.name = $2) AND EXISTS (SELECT 1 FROM santa_participants p WHERE p.game_id = g.game_id AND p.name = $3) ON CONFLICT DO NOTHING;",
            &[&admin_token, &first, &second],
        )
        .await
        .map(|_| ())
    }

    pub async fn delete_santa_rule(
        &self,
        admin_token: Uuid,
        first: &str,
        second: &str,
    ) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "DELETE FROM santa_rules WHERE first = $2 AND second = $3 AND game_id = (SELECT game_id FROM santa_games WHERE admin_token = $1 AND drawn_at IS NULL);",
            &[&admin_token, &first, &second],
        )
        .await
        .map(|_| ())
    }

    pub async fn get_santa_me(&self, game_id: Uuid, token: Uuid) -> Result<Option<SantaMe>, Error> {
        let conn = self.pool.get().await.unwrap();
        let row = conn
            .query_opt(
                "SELECT p.name, p.wish, p.recipient, COALESCE(r.wish, '') FROM santa_participants p LEFT JOIN santa_participants r ON r.game_id = p.game_id AND r.name = p.recipient WHERE p.game_id = $1 AND p.claim_token = $2;",
                &[&game_id, &token],
            )
            .await?;

        Ok(row.map(|row| SantaMe {
            name: row.get(0),
            token,
            wish: row.get(1),
            recipient: row.get(2),
            recipient_wish: row.get(3),
        }))
    }

    pub async fn set_santa_wish(
        &self,
        game_id: Uuid,
        token: Uuid,
        wish: &str,
    ) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "UPDATE santa_participants SET wish = $3 WHERE game_id = $1 AND claim_token = $2;",
            &[&game_id, &token, &wish],
        )
        .await
        .map(|_| ())
    }

    pub async fn rename_santa_game(&self, admin_token: Uuid, title: &str) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "UPDATE santa_games SET title = $2 WHERE admin_token = $1;",
            &[&admin_token, &title],
        )
        .await
        .map(|_| ())
    }

    pub async fn set_santa_group(
        &self,
        admin_token: Uuid,
        group: &str,
        people: &[String],
        replace: bool,
    ) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "UPDATE santa_participants p SET group_name = CASE WHEN p.name = ANY($3) THEN g.name ELSE '' END FROM (SELECT s.game_id, COALESCE((SELECT o.group_name FROM santa_participants o WHERE o.game_id = s.game_id AND lower(o.group_name) = lower($2::text) LIMIT 1), $2::text) AS name FROM santa_games s WHERE s.admin_token = $1 AND s.drawn_at IS NULL) g WHERE p.game_id = g.game_id AND (p.name = ANY($3) OR ($4 AND p.group_name = g.name));",
            &[&admin_token, &group, &people, &replace],
        )
        .await
        .map(|_| ())
    }

    pub async fn join_santa_game(
        &self,
        game_id: Uuid,
        name: &str,
        wish: &str,
        token: Uuid,
    ) -> Result<bool, Error> {
        let conn = self.pool.get().await.unwrap();
        let joined = conn
            .execute(
                "INSERT INTO santa_participants (game_id, name, claim_token, claimed_at, wish) SELECT game_id, $2::text, $3::uuid, now(), $4::text FROM santa_games WHERE game_id = $1 AND drawn_at IS NULL FOR SHARE ON CONFLICT DO NOTHING;",
                &[&game_id, &name, &token, &wish],
            )
            .await?;
        if joined == 1 {
            return Ok(true);
        }

        let claimed = conn
            .execute(
                "UPDATE santa_participants SET claim_token = $3, claimed_at = now() WHERE game_id = $1 AND lower(name) = lower($2) AND claim_token IS NULL;",
                &[&game_id, &name, &token],
            )
            .await?;

        Ok(claimed == 1)
    }

    pub async fn remove_santa_participant(
        &self,
        admin_token: Uuid,
        name: &str,
    ) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "DELETE FROM santa_rules WHERE (first = $2 OR second = $2) AND game_id = (SELECT game_id FROM santa_games WHERE admin_token = $1 AND drawn_at IS NULL FOR SHARE);",
            &[&admin_token, &name],
        )
        .await?;
        conn.execute(
            "DELETE FROM santa_participants WHERE name = $2 AND game_id = (SELECT game_id FROM santa_games WHERE admin_token = $1 AND drawn_at IS NULL FOR SHARE);",
            &[&admin_token, &name],
        )
        .await?;
        conn.execute(
            "UPDATE santa_participants SET claim_token = NULL, claimed_at = NULL WHERE name = $2 AND game_id = (SELECT game_id FROM santa_games WHERE admin_token = $1 AND drawn_at IS NOT NULL);",
            &[&admin_token, &name],
        )
        .await
        .map(|_| ())
    }

    pub async fn save_santa_draw(
        &self,
        game_id: Uuid,
        pairs: &[(String, String)],
    ) -> Result<(), Error> {
        let mut conn = self.pool.get().await.unwrap();
        let tx = conn.transaction().await?;
        let started = tx
            .execute(
                "UPDATE santa_games SET drawn_at = now() WHERE game_id = $1 AND drawn_at IS NULL;",
                &[&game_id],
            )
            .await?;

        let mut names: Vec<String> = tx
            .query(
                "SELECT name FROM santa_participants WHERE game_id = $1;",
                &[&game_id],
            )
            .await?
            .iter()
            .map(|row| row.get(0))
            .collect();
        let mut givers: Vec<&String> = pairs.iter().map(|(giver, _)| giver).collect();
        names.sort();
        givers.sort();
        if started != 1 || !names.iter().eq(givers) {
            return tx.rollback().await;
        }

        for (giver, recipient) in pairs {
            tx.execute(
                "UPDATE santa_participants SET recipient = $3 WHERE game_id = $1 AND name = $2;",
                &[&game_id, giver, recipient],
            )
            .await?;
        }
        tx.commit().await
    }

    pub async fn get_wrapped(&self, wrapped_id: Uuid) -> Result<Option<Wrapped>, Error> {
        let conn = self.pool.get().await.unwrap();
        let row = conn
            .query_opt(
                "SELECT admin_token, people, published_at IS NOT NULL FROM wrapped WHERE wrapped_id = $1;",
                &[&wrapped_id],
            )
            .await?;

        Ok(row.map(|row| Wrapped {
            admin_token: row.get(0),
            people: row.get(1),
            published: row.get(2),
        }))
    }

    pub async fn get_wrapped_stats(&self, wrapped_id: Uuid) -> Result<WrappedStats, Error> {
        let conn = self.pool.get().await.unwrap();
        let rows = conn
            .query(
                "SELECT extract(hour FROM i.created_at AT TIME ZONE 'Europe/Moscow')::int4, count(*), coalesce(sum(char_length(i.insight)), 0)::int8 FROM wrapped w JOIN insights_events e ON e.club_id = w.club_id JOIN insights i USING (event_id) WHERE w.wrapped_id = $1 AND i.created_at >= date_trunc('year', w.created_at) AND i.created_at < date_trunc('year', w.created_at) + interval '1 year' GROUP BY 1;",
                &[&wrapped_id],
            )
            .await?;
        let mut stats = WrappedStats {
            insights: 0,
            chars: 0,
            hours: vec![0; 24],
        };
        for row in rows {
            let count: i64 = row.get(1);
            stats.hours[row.get::<_, i32>(0) as usize] = count;
            stats.insights += count;
            stats.chars += row.get::<_, i64>(2);
        }

        Ok(stats)
    }

    pub async fn get_wrapped_respondents(
        &self,
        wrapped_id: Uuid,
    ) -> Result<Vec<WrappedRespondent>, Error> {
        let conn = self.pool.get().await.unwrap();
        let rows = conn
            .query(
                "SELECT respondent, coalesce(max(answer) FILTER (WHERE question = 'me'), ''), count(*) FILTER (WHERE question <> 'me'), to_char(max(updated_at) AT TIME ZONE 'Europe/Moscow', 'DD.MM HH24:MI') FROM wrapped_answers WHERE wrapped_id = $1 GROUP BY respondent ORDER BY max(updated_at) DESC;",
                &[&wrapped_id],
            )
            .await?;

        Ok(rows
            .iter()
            .map(|row| WrappedRespondent {
                respondent: row.get(0),
                name: row.get(1),
                answered: row.get(2),
                updated: row.get(3),
            })
            .collect())
    }

    pub async fn get_wrapped_answers(
        &self,
        wrapped_id: Uuid,
        respondent: Uuid,
    ) -> Result<Vec<(String, String)>, Error> {
        let conn = self.pool.get().await.unwrap();
        let rows = conn
            .query(
                "SELECT question, answer FROM wrapped_answers WHERE wrapped_id = $1 AND respondent = $2;",
                &[&wrapped_id, &respondent],
            )
            .await?;

        Ok(rows.iter().map(|row| (row.get(0), row.get(1))).collect())
    }

    pub async fn get_wrapped_results(
        &self,
        wrapped_id: Uuid,
    ) -> Result<Vec<(String, String, i64)>, Error> {
        let conn = self.pool.get().await.unwrap();
        let rows = conn
            .query(
                "SELECT question, answer, count(*) FROM wrapped_answers WHERE wrapped_id = $1 AND question <> 'me' AND respondent IN (SELECT respondent FROM wrapped_answers WHERE wrapped_id = $1 AND question = 'me') GROUP BY question, answer ORDER BY question, count(*) DESC, min(updated_at);",
                &[&wrapped_id],
            )
            .await?;

        Ok(rows
            .iter()
            .map(|row| (row.get(0), row.get(1), row.get(2)))
            .collect())
    }

    pub async fn save_wrapped_answer(
        &self,
        wrapped_id: Uuid,
        respondent: Uuid,
        question: &str,
        answer: &str,
    ) -> Result<bool, Error> {
        let conn = self.pool.get().await.unwrap();
        let saved = if answer.is_empty() {
            conn.execute(
                "DELETE FROM wrapped_answers WHERE wrapped_id = $1 AND respondent = $2 AND question = $3 AND EXISTS (SELECT 1 FROM wrapped WHERE wrapped_id = $1 AND published_at IS NULL);",
                &[&wrapped_id, &respondent, &question],
            )
            .await
            .map(|_| 1)?
        } else {
            conn.execute(
                "INSERT INTO wrapped_answers (wrapped_id, respondent, question, answer) SELECT wrapped_id, $2::uuid, $3::text, $4::text FROM wrapped WHERE wrapped_id = $1 AND published_at IS NULL FOR SHARE ON CONFLICT (wrapped_id, respondent, question) DO UPDATE SET answer = excluded.answer, updated_at = now();",
                &[&wrapped_id, &respondent, &question, &answer],
            )
            .await?
        };

        Ok(saved == 1)
    }

    pub async fn update_wrapped(
        &self,
        wrapped_id: Uuid,
        admin_token: Uuid,
        people: &[String],
        published: bool,
    ) -> Result<bool, Error> {
        let conn = self.pool.get().await.unwrap();
        let updated = conn
            .execute(
                "UPDATE wrapped SET people = $3, published_at = CASE WHEN $4 THEN coalesce(published_at, now()) END WHERE wrapped_id = $1 AND admin_token = $2;",
                &[&wrapped_id, &admin_token, &people, &published],
            )
            .await?;

        Ok(updated == 1)
    }

    pub async fn delete_wrapped_respondent(
        &self,
        wrapped_id: Uuid,
        admin_token: Uuid,
        respondent: Uuid,
    ) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "DELETE FROM wrapped_answers WHERE wrapped_id = $1 AND respondent = $3 AND EXISTS (SELECT 1 FROM wrapped WHERE wrapped_id = $1 AND admin_token = $2);",
            &[&wrapped_id, &admin_token, &respondent],
        )
        .await
        .map(|_| ())
    }
}
