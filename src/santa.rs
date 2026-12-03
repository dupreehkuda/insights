use crate::models::{SantaAdminTemplate, SantaNewTemplate, SantaPlayTemplate, SantaText};
use crate::repository::Repository;
use actix_web::cookie::{time::Duration, Cookie, SameSite};
use actix_web::error::ErrorInternalServerError;
use actix_web::http::header::LOCATION;
use actix_web::http::StatusCode;
use actix_web::{get, post, web, HttpRequest, HttpResponse, HttpResponseBuilder};
use askama::Template;
use log::error;
use rand::seq::SliceRandom;
use serde::Deserialize;
use std::collections::HashSet;
use uuid::Uuid;

#[derive(Deserialize)]
struct NewGameForm {
    title: String,
    people: String,
}

#[derive(Deserialize)]
struct NameForm {
    name: String,
}

type Page = Result<HttpResponse, actix_web::Error>;

fn render(status: StatusCode, template: impl Template) -> HttpResponse {
    HttpResponse::build(status)
        .content_type("text/html; charset=utf-8")
        .body(template.render().unwrap())
}

fn see_other(to: String) -> HttpResponseBuilder {
    let mut response = HttpResponse::SeeOther();
    response.insert_header((LOCATION, to));
    response
}

fn db_error(err: tokio_postgres::Error) -> actix_web::Error {
    error!("santa: {}", err);
    ErrorInternalServerError("")
}

fn my_token(req: &HttpRequest) -> Option<Uuid> {
    req.cookie("santa")
        .and_then(|cookie| Uuid::parse_str(cookie.value()).ok())
}

fn text(en: String, ru: String) -> SantaText {
    SantaText { en, ru }
}

fn plan(title: &str, people: &str) -> Result<Vec<(String, String)>, SantaText> {
    if title.trim().is_empty() || title.trim().chars().count() > 100 {
        return Err(text(
            "The game name must be 1 to 100 characters.".into(),
            "Название игры — от 1 до 100 символов.".into(),
        ));
    }

    let mut seen = HashSet::new();
    let mut circle = Vec::new();
    for (group, line) in people.lines().enumerate() {
        for name in line.split(',').map(str::trim).filter(|n| !n.is_empty()) {
            if name.chars().count() > 50 {
                return Err(text(
                    format!("Names must be 50 characters or less: {}", name),
                    format!("Имя длиннее 50 символов: {}", name),
                ));
            }
            if !seen.insert(name.to_lowercase()) {
                return Err(text(
                    format!("{} is on the list twice.", name),
                    format!("{} в списке дважды.", name),
                ));
            }
            circle.push((name.to_string(), group));
        }
    }

    if !(3..=100).contains(&circle.len()) {
        return Err(text(
            "Add 3 to 100 people.".into(),
            "Нужно от 3 до 100 участников.".into(),
        ));
    }

    for _ in 0..10_000 {
        circle.shuffle(&mut rand::thread_rng());
        let next = |i: usize| &circle[(i + 1) % circle.len()];
        if (0..circle.len()).all(|i| circle[i].1 != next(i).1) {
            return Ok((0..circle.len())
                .map(|i| (circle[i].0.clone(), next(i).0.clone()))
                .collect());
        }
    }

    Err(text(
        "These couples make a draw impossible. Add people or split a line.".into(),
        "С такими парами жеребьёвка не сходится. Добавь участников или разбей строку.".into(),
    ))
}

#[get("/santa/new")]
async fn new_game() -> HttpResponse {
    render(
        StatusCode::OK,
        SantaNewTemplate {
            title: String::new(),
            people: String::new(),
            error: None,
        },
    )
}

#[post("/santa/new")]
async fn create_game(repo: web::Data<Repository>, form: web::Form<NewGameForm>) -> Page {
    let form = form.into_inner();
    let pairs = match plan(&form.title, &form.people) {
        Ok(pairs) => pairs,
        Err(error) => {
            return Ok(render(
                StatusCode::BAD_REQUEST,
                SantaNewTemplate {
                    title: form.title,
                    people: form.people,
                    error: Some(error),
                },
            ))
        }
    };

    let admin_token = Uuid::new_v4();
    repo.create_santa_game(Uuid::new_v4(), admin_token, form.title.trim(), &pairs)
        .await
        .map_err(db_error)?;

    Ok(see_other(format!("/santa/admin/{}", admin_token)).finish())
}

#[get("/santa/admin/{admin_token}")]
async fn admin(repo: web::Data<Repository>, admin_token: web::Path<Uuid>) -> Page {
    let admin_token = admin_token.into_inner();
    match repo
        .get_santa_game_by_admin(admin_token)
        .await
        .map_err(db_error)?
    {
        Some(game) => Ok(render(
            StatusCode::OK,
            SantaAdminTemplate { admin_token, game },
        )),
        None => Ok(HttpResponse::NotFound().finish()),
    }
}

#[post("/santa/admin/{admin_token}/reset")]
async fn reset(
    repo: web::Data<Repository>,
    admin_token: web::Path<Uuid>,
    form: web::Form<NameForm>,
) -> Page {
    let admin_token = admin_token.into_inner();
    repo.reset_santa_claim(admin_token, &form.name)
        .await
        .map_err(db_error)?;

    Ok(see_other(format!("/santa/admin/{}", admin_token)).finish())
}

async fn show(repo: &Repository, game_id: Uuid, req: &HttpRequest, taken: Option<String>) -> Page {
    let Some(game) = repo.get_santa_game(game_id).await.map_err(db_error)? else {
        return Ok(HttpResponse::NotFound().finish());
    };
    let me = match my_token(req) {
        Some(token) => repo.get_santa_me(game_id, token).await.map_err(db_error)?,
        None => None,
    };
    let status = if taken.is_some() {
        StatusCode::CONFLICT
    } else {
        StatusCode::OK
    };

    Ok(render(status, SantaPlayTemplate { game, me, taken }))
}

#[get("/santa/{game_id}")]
async fn play(repo: web::Data<Repository>, game_id: web::Path<Uuid>, req: HttpRequest) -> Page {
    show(&repo, game_id.into_inner(), &req, None).await
}

#[post("/santa/{game_id}")]
async fn claim(
    repo: web::Data<Repository>,
    game_id: web::Path<Uuid>,
    req: HttpRequest,
    form: web::Form<NameForm>,
) -> Page {
    let game_id = game_id.into_inner();
    let path = format!("/santa/{}", game_id);

    if let Some(token) = my_token(&req) {
        if repo
            .get_santa_me(game_id, token)
            .await
            .map_err(db_error)?
            .is_some()
        {
            return Ok(see_other(path).finish());
        }
    }

    let token = Uuid::new_v4();
    if !repo
        .claim_santa_name(game_id, &form.name, token)
        .await
        .map_err(db_error)?
    {
        return show(&repo, game_id, &req, Some(form.into_inner().name)).await;
    }

    let cookie = Cookie::build("santa", token.to_string())
        .path(path.clone())
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(req.connection_info().scheme() == "https")
        .max_age(Duration::days(90))
        .finish();

    Ok(see_other(path).cookie(cookie).finish())
}

#[cfg(test)]
mod tests {
    use super::plan;
    use std::collections::HashSet;

    #[test]
    fn draws_one_gift_per_person_and_keeps_couples_apart() {
        let people = "Аня, Петя\nСоня,Даня\n\nМаша , Миша\nОля\nКоля\nТоня\nВаня\n";
        let couples = [("Аня", "Петя"), ("Соня", "Даня"), ("Маша", "Миша")];

        for _ in 0..1000 {
            let pairs = plan("Новый год", people).ok().expect("draw");
            let givers: HashSet<_> = pairs.iter().map(|(giver, _)| giver).collect();
            let receivers: HashSet<_> = pairs.iter().map(|(_, receiver)| receiver).collect();

            assert_eq!(pairs.len(), 10);
            assert_eq!(givers.len(), 10);
            assert_eq!(givers, receivers);
            for (giver, receiver) in &pairs {
                assert_ne!(giver, receiver);
                assert!(!couples
                    .iter()
                    .any(|(a, b)| (giver == a && receiver == b) || (giver == b && receiver == a)));
            }
        }
    }

    #[test]
    fn rejects_lists_that_cannot_be_drawn() {
        assert!(plan("Новый год", "Аня, Петя\nСоня").is_err());
        assert!(plan("Новый год", "Аня\nПетя").is_err());
        assert!(plan("Новый год", "Аня\nаня\nПетя").is_err());
        assert!(plan(" ", "Аня\nПетя\nСоня").is_err());
        assert!(plan("Новый год", &format!("{}\nПетя\nСоня", "а".repeat(51))).is_err());
    }
}
