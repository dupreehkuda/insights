use crate::models::{
    BriefEventInfo, InsightsSummaryTemplate, RegisterEventRequest, RegisterInsight, SantaGame,
    SantaMe, SantaPerson,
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
        pairs: &[(String, String)],
    ) -> Result<(), Error> {
        let mut conn = self.pool.get().await.unwrap();
        let tx = conn.transaction().await?;
        tx.execute(
            "INSERT INTO santa_games (game_id, admin_token, title) VALUES ($1, $2, $3);",
            &[&game_id, &admin_token, &title],
        )
        .await?;
        for (name, recipient) in pairs {
            tx.execute(
                "INSERT INTO santa_participants (game_id, name, recipient) VALUES ($1, $2, $3);",
                &[&game_id, name, recipient],
            )
            .await?;
        }
        tx.commit().await
    }

    pub async fn get_santa_game(&self, game_id: Uuid) -> Result<Option<SantaGame>, Error> {
        self.query_santa_game(
            "SELECT g.game_id, g.title, p.name, p.claim_token IS NOT NULL FROM santa_games g JOIN santa_participants p USING (game_id) WHERE g.game_id = $1 ORDER BY p.name;",
            game_id,
        )
        .await
    }

    pub async fn get_santa_game_by_admin(
        &self,
        admin_token: Uuid,
    ) -> Result<Option<SantaGame>, Error> {
        self.query_santa_game(
            "SELECT g.game_id, g.title, p.name, p.claim_token IS NOT NULL FROM santa_games g JOIN santa_participants p USING (game_id) WHERE g.admin_token = $1 ORDER BY p.name;",
            admin_token,
        )
        .await
    }

    async fn query_santa_game(&self, sql: &str, id: Uuid) -> Result<Option<SantaGame>, Error> {
        let conn = self.pool.get().await.unwrap();
        let rows = conn.query(sql, &[&id]).await?;

        Ok(rows.first().map(|first| SantaGame {
            game_id: first.get(0),
            title: first.get(1),
            people: rows
                .iter()
                .map(|row| SantaPerson {
                    name: row.get(2),
                    claimed: row.get(3),
                })
                .collect(),
        }))
    }

    pub async fn get_santa_me(&self, game_id: Uuid, token: Uuid) -> Result<Option<SantaMe>, Error> {
        let conn = self.pool.get().await.unwrap();
        let row = conn
            .query_opt(
                "SELECT name, recipient FROM santa_participants WHERE game_id = $1 AND claim_token = $2;",
                &[&game_id, &token],
            )
            .await?;

        Ok(row.map(|row| SantaMe {
            name: row.get(0),
            recipient: row.get(1),
        }))
    }

    pub async fn claim_santa_name(
        &self,
        game_id: Uuid,
        name: &str,
        token: Uuid,
    ) -> Result<bool, Error> {
        let conn = self.pool.get().await.unwrap();
        let updated = conn
            .execute(
                "UPDATE santa_participants SET claim_token = $3, claimed_at = now() WHERE game_id = $1 AND name = $2 AND claim_token IS NULL;",
                &[&game_id, &name, &token],
            )
            .await?;

        Ok(updated == 1)
    }

    pub async fn reset_santa_claim(&self, admin_token: Uuid, name: &str) -> Result<(), Error> {
        let conn = self.pool.get().await.unwrap();
        conn.execute(
            "UPDATE santa_participants SET claim_token = NULL, claimed_at = NULL WHERE name = $2 AND game_id = (SELECT game_id FROM santa_games WHERE admin_token = $1);",
            &[&admin_token, &name],
        )
        .await
        .map(|_| ())
    }
}
