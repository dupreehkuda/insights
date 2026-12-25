use crate::models::{WrappedRespondent, WrappedStats};
use crate::repository::Repository;
use actix_web::error::ErrorInternalServerError;
use actix_web::{delete, get, post, put, web, HttpResponse};
use log::error;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;
use tokio_postgres::error::SqlState;
use uuid::Uuid;

const QUESTIONS: [&str; 9] = [
    "me", "bestClub", "bestEver", "worst", "hero", "hardest", "dish", "disagree", "agree",
];

#[derive(Deserialize)]
struct StateQuery {
    respondent: Option<Uuid>,
    admin: Option<Uuid>,
}

#[derive(Deserialize)]
struct AnswerForm {
    respondent: Uuid,
    question: String,
    answer: String,
}

#[derive(Deserialize)]
struct SettingsForm {
    people: Vec<String>,
    published: bool,
}

#[derive(Serialize)]
struct State {
    people: Vec<String>,
    taken: Vec<String>,
    answers: BTreeMap<String, String>,
    published: bool,
    stats: WrappedStats,
    results: Option<Vec<(String, String, i64)>>,
    respondents: Option<Vec<WrappedRespondent>>,
}

type Api = Result<HttpResponse, actix_web::Error>;

pub(crate) fn db_error(err: tokio_postgres::Error) -> actix_web::Error {
    error!("wrapped: {}", err);
    ErrorInternalServerError("")
}

pub(crate) fn fits(value: &str, max: usize) -> bool {
    value.chars().count() <= max && !value.chars().any(char::is_control)
}

fn clean_answer(question: &str, answer: &str, people: &[String]) -> Option<String> {
    let answer = answer.trim();
    let named = question != "me" || people.iter().any(|name| name == answer);

    (QUESTIONS.contains(&question) && fits(answer, 200) && named).then(|| answer.to_string())
}

fn clean_people(people: &[String]) -> Option<Vec<String>> {
    let mut names: Vec<String> = Vec::new();
    for name in people.iter().map(|name| name.trim()) {
        if !name.is_empty() && !names.iter().any(|known| known == name) {
            names.push(name.to_string());
        }
    }

    (names.len() <= 100 && names.iter().all(|name| fits(name, 60))).then_some(names)
}

#[get("/api/wrapped/{wrapped_id}")]
async fn state(
    repo: web::Data<Repository>,
    wrapped_id: web::Path<Uuid>,
    query: web::Query<StateQuery>,
) -> Api {
    let wrapped_id = wrapped_id.into_inner();
    let Some(wrapped) = repo.get_wrapped(wrapped_id).await.map_err(db_error)? else {
        return Ok(HttpResponse::NotFound().finish());
    };
    if query
        .admin
        .is_some_and(|token| token != wrapped.admin_token)
    {
        return Ok(HttpResponse::NotFound().finish());
    }

    let admin = query.admin.is_some();
    let respondents = repo
        .get_wrapped_respondents(wrapped_id)
        .await
        .map_err(db_error)?;
    let answers = match query.respondent {
        Some(respondent) => repo
            .get_wrapped_answers(wrapped_id, respondent)
            .await
            .map_err(db_error)?,
        None => Vec::new(),
    };
    let results = if admin || wrapped.published {
        Some(
            repo.get_wrapped_results(wrapped_id)
                .await
                .map_err(db_error)?,
        )
    } else {
        None
    };

    Ok(HttpResponse::Ok().json(State {
        people: wrapped.people,
        taken: respondents
            .iter()
            .filter(|one| Some(one.respondent) != query.respondent && !one.name.is_empty())
            .map(|one| one.name.clone())
            .collect(),
        answers: answers.into_iter().collect(),
        published: wrapped.published,
        stats: repo.get_wrapped_stats(wrapped_id).await.map_err(db_error)?,
        results,
        respondents: admin.then_some(respondents),
    }))
}

#[put("/api/wrapped/{wrapped_id}/answers")]
async fn save_answer(
    repo: web::Data<Repository>,
    wrapped_id: web::Path<Uuid>,
    form: web::Json<AnswerForm>,
) -> Api {
    let wrapped_id = wrapped_id.into_inner();
    let Some(wrapped) = repo.get_wrapped(wrapped_id).await.map_err(db_error)? else {
        return Ok(HttpResponse::NotFound().finish());
    };
    let Some(answer) = clean_answer(&form.question, &form.answer, &wrapped.people) else {
        return Ok(HttpResponse::BadRequest().finish());
    };

    match repo
        .save_wrapped_answer(wrapped_id, form.respondent, &form.question, &answer)
        .await
    {
        Ok(true) => Ok(HttpResponse::NoContent().finish()),
        Ok(false) => Ok(HttpResponse::Conflict().body("closed")),
        Err(err) if err.code() == Some(&SqlState::UNIQUE_VIOLATION) => {
            Ok(HttpResponse::Conflict().body("taken"))
        }
        Err(err) => Err(db_error(err)),
    }
}

#[post("/api/wrapped/{wrapped_id}/admin/{admin_token}")]
async fn save_settings(
    repo: web::Data<Repository>,
    path: web::Path<(Uuid, Uuid)>,
    form: web::Json<SettingsForm>,
) -> Api {
    let (wrapped_id, admin_token) = path.into_inner();
    let Some(people) = clean_people(&form.people) else {
        return Ok(HttpResponse::BadRequest().finish());
    };
    let updated = repo
        .update_wrapped(wrapped_id, admin_token, &people, form.published)
        .await
        .map_err(db_error)?;

    Ok(if updated {
        HttpResponse::NoContent().finish()
    } else {
        HttpResponse::NotFound().finish()
    })
}

#[delete("/api/wrapped/{wrapped_id}/admin/{admin_token}/answers/{respondent}")]
async fn delete_respondent(
    repo: web::Data<Repository>,
    path: web::Path<(Uuid, Uuid, Uuid)>,
) -> Api {
    let (wrapped_id, admin_token, respondent) = path.into_inner();
    repo.delete_wrapped_respondent(wrapped_id, admin_token, respondent)
        .await
        .map_err(db_error)?;

    Ok(HttpResponse::NoContent().finish())
}

#[cfg(test)]
mod tests {
    use super::{clean_answer, clean_people};

    fn names(list: &[&str]) -> Vec<String> {
        list.iter().map(|name| name.to_string()).collect()
    }

    #[test]
    fn keeps_only_known_questions_listed_names_and_short_answers() {
        let people = names(&["Аня", "Петя"]);

        assert_eq!(clean_answer("me", " Аня ", &people), Some("Аня".into()));
        assert_eq!(clean_answer("me", "Соня", &people), None);
        assert_eq!(clean_answer("me", "", &people), None);
        assert_eq!(clean_answer("hero", "", &people), Some("".into()));
        assert_eq!(
            clean_answer("hero", " Том Джоуд ", &people),
            Some("Том Джоуд".into())
        );
        assert_eq!(clean_answer("hero", &"я".repeat(201), &people), None);
        assert_eq!(clean_answer("hero", "a\u{7}b", &people), None);
        assert_eq!(clean_answer("admin_token", "x", &people), None);
    }

    #[test]
    fn trims_the_people_list_and_drops_blanks_and_repeats() {
        assert_eq!(
            clean_people(&names(&[" Аня ", "", "Петя", "Аня"])),
            Some(names(&["Аня", "Петя"]))
        );
        assert_eq!(clean_people(&names(&[&"я".repeat(61)])), None);
        assert_eq!(clean_people(&vec!["x".to_string(); 3]), Some(names(&["x"])));
    }
}
