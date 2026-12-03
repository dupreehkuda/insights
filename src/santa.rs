use crate::models::{
    SantaAdminTemplate, SantaNewTemplate, SantaPlayTemplate, SantaRule, SantaText,
};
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
use uuid::Uuid;

#[derive(Deserialize)]
struct TitleForm {
    title: String,
}

#[derive(Deserialize)]
struct NameForm {
    name: String,
}

#[derive(Deserialize)]
struct RuleForm {
    first: String,
    second: String,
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

fn text(en: impl Into<String>, ru: impl Into<String>) -> SantaText {
    SantaText {
        en: en.into(),
        ru: ru.into(),
    }
}

fn fits(value: &str, max: usize) -> bool {
    !value.is_empty() && value.chars().count() <= max && !value.chars().any(char::is_control)
}

fn draw(people: &[String], rules: &[SantaRule]) -> Result<Vec<(String, String)>, SantaText> {
    if people.len() < 3 {
        return Err(text(
            "At least 3 people must join.",
            "Нужно хотя бы 3 участника.",
        ));
    }

    let banned = |a: &String, b: &String| {
        rules.iter().any(|rule| {
            (&rule.first == a && &rule.second == b) || (&rule.first == b && &rule.second == a)
        })
    };
    let mut circle = people.to_vec();
    for _ in 0..10_000 {
        circle.shuffle(&mut rand::thread_rng());
        let next = |i: usize| &circle[(i + 1) % circle.len()];
        if (0..circle.len()).all(|i| !banned(&circle[i], next(i))) {
            return Ok((0..circle.len())
                .map(|i| (circle[i].clone(), next(i).clone()))
                .collect());
        }
    }

    Err(text(
        "These rules make a draw impossible. Remove some of them.",
        "С такими правилами жеребьёвка не сходится. Убери часть правил.",
    ))
}

#[get("/santa/new")]
async fn new_game() -> HttpResponse {
    render(
        StatusCode::OK,
        SantaNewTemplate {
            title: String::new(),
            error: None,
        },
    )
}

#[post("/santa/new")]
async fn create_game(repo: web::Data<Repository>, form: web::Form<TitleForm>) -> Page {
    let title = form.title.trim();
    if !fits(title, 100) {
        return Ok(render(
            StatusCode::BAD_REQUEST,
            SantaNewTemplate {
                title: form.into_inner().title,
                error: Some(text(
                    "The game name must be 1 to 100 characters.",
                    "Название игры — от 1 до 100 символов.",
                )),
            },
        ));
    }

    let admin_token = Uuid::new_v4();
    repo.create_santa_game(Uuid::new_v4(), admin_token, title)
        .await
        .map_err(db_error)?;

    Ok(see_other(format!("/santa/admin/{}", admin_token)).finish())
}

async fn admin_page(repo: &Repository, admin_token: Uuid, error: Option<SantaText>) -> Page {
    let Some(game) = repo
        .get_santa_game_by_admin(admin_token)
        .await
        .map_err(db_error)?
    else {
        return Ok(HttpResponse::NotFound().finish());
    };
    let status = if error.is_some() {
        StatusCode::BAD_REQUEST
    } else {
        StatusCode::OK
    };

    Ok(render(
        status,
        SantaAdminTemplate {
            admin_token,
            game,
            error,
        },
    ))
}

#[get("/santa/admin/{admin_token}")]
async fn admin(repo: web::Data<Repository>, admin_token: web::Path<Uuid>) -> Page {
    admin_page(&repo, admin_token.into_inner(), None).await
}

#[post("/santa/admin/{admin_token}/draw")]
async fn start_draw(repo: web::Data<Repository>, admin_token: web::Path<Uuid>) -> Page {
    let admin_token = admin_token.into_inner();
    let Some(game) = repo
        .get_santa_game_by_admin(admin_token)
        .await
        .map_err(db_error)?
    else {
        return Ok(HttpResponse::NotFound().finish());
    };

    if !game.drawn {
        let names: Vec<String> = game.people.iter().map(|p| p.name.clone()).collect();
        match draw(&names, &game.rules) {
            Ok(pairs) => repo
                .save_santa_draw(game.game_id, &pairs)
                .await
                .map_err(db_error)?,
            Err(error) => return admin_page(&repo, admin_token, Some(error)).await,
        }
    }

    Ok(see_other(format!("/santa/admin/{}", admin_token)).finish())
}

#[post("/santa/admin/{admin_token}/rules")]
async fn add_rule(
    repo: web::Data<Repository>,
    admin_token: web::Path<Uuid>,
    form: web::Form<RuleForm>,
) -> Page {
    let admin_token = admin_token.into_inner();
    if form.first == form.second {
        let error = text("Pick two different people.", "Выбери двух разных людей.");
        return admin_page(&repo, admin_token, Some(error)).await;
    }

    let (first, second) = if form.first < form.second {
        (&form.first, &form.second)
    } else {
        (&form.second, &form.first)
    };
    repo.add_santa_rule(admin_token, first, second)
        .await
        .map_err(db_error)?;

    Ok(see_other(format!("/santa/admin/{}", admin_token)).finish())
}

#[post("/santa/admin/{admin_token}/rules/delete")]
async fn delete_rule(
    repo: web::Data<Repository>,
    admin_token: web::Path<Uuid>,
    form: web::Form<RuleForm>,
) -> Page {
    let admin_token = admin_token.into_inner();
    repo.delete_santa_rule(admin_token, &form.first, &form.second)
        .await
        .map_err(db_error)?;

    Ok(see_other(format!("/santa/admin/{}", admin_token)).finish())
}

#[post("/santa/admin/{admin_token}/remove")]
async fn remove(
    repo: web::Data<Repository>,
    admin_token: web::Path<Uuid>,
    form: web::Form<NameForm>,
) -> Page {
    let admin_token = admin_token.into_inner();
    repo.remove_santa_participant(admin_token, &form.name)
        .await
        .map_err(db_error)?;

    Ok(see_other(format!("/santa/admin/{}", admin_token)).finish())
}

async fn show(
    repo: &Repository,
    game_id: Uuid,
    req: &HttpRequest,
    name: String,
    error: Option<SantaText>,
) -> Page {
    let Some(game) = repo.get_santa_game(game_id).await.map_err(db_error)? else {
        return Ok(HttpResponse::NotFound().finish());
    };
    let me = match my_token(req) {
        Some(token) => repo.get_santa_me(game_id, token).await.map_err(db_error)?,
        None => None,
    };
    let can_join = !game.drawn || game.people.iter().any(|p| !p.claimed);
    let status = if error.is_some() {
        StatusCode::BAD_REQUEST
    } else {
        StatusCode::OK
    };

    Ok(render(
        status,
        SantaPlayTemplate {
            game,
            me,
            can_join,
            name,
            error,
        },
    ))
}

#[get("/santa/{game_id}")]
async fn play(repo: web::Data<Repository>, game_id: web::Path<Uuid>, req: HttpRequest) -> Page {
    show(&repo, game_id.into_inner(), &req, String::new(), None).await
}

#[post("/santa/{game_id}")]
async fn join(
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

    let name = form.into_inner().name.trim().to_string();
    if !fits(&name, 50) {
        let error = text(
            "Your name must be 1 to 50 characters.",
            "Имя — от 1 до 50 символов.",
        );
        return show(&repo, game_id, &req, name, Some(error)).await;
    }

    let token = Uuid::new_v4();
    if !repo
        .join_santa_game(game_id, &name, token)
        .await
        .map_err(db_error)?
    {
        let error = match repo.get_santa_game(game_id).await.map_err(db_error)? {
            Some(game) if !game.drawn => text(
                format!(
                    "{} has already joined. If that's not you, add a last-name initial.",
                    name
                ),
                format!(
                    "{} уже в игре. Если это не ты, добавь первую букву фамилии.",
                    name
                ),
            ),
            _ => text("The draw has already happened.", "Жеребьёвка уже прошла."),
        };
        return show(&repo, game_id, &req, name, Some(error)).await;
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
    use super::draw;
    use crate::models::SantaRule;
    use std::collections::HashSet;

    fn names(list: &str) -> Vec<String> {
        list.split(' ').map(String::from).collect()
    }

    fn rules(list: &[(&str, &str)]) -> Vec<SantaRule> {
        list.iter()
            .map(|(a, b)| SantaRule {
                first: a.to_string(),
                second: b.to_string(),
            })
            .collect()
    }

    #[test]
    fn draws_one_gift_per_person_and_follows_the_rules() {
        let people = names("Аня Петя Соня Даня Маша Миша Оля Коля Тоня Ваня");
        let avoid = rules(&[
            ("Аня", "Петя"),
            ("Даня", "Соня"),
            ("Маша", "Миша"),
            ("Петя", "Соня"),
            ("Оля", ""),
            ("Кто-то", "Коля"),
        ]);

        for _ in 0..1000 {
            let result = draw(&people, &avoid).ok().expect("draw");
            let givers: HashSet<_> = result.iter().map(|(giver, _)| giver).collect();
            let receivers: HashSet<_> = result.iter().map(|(_, receiver)| receiver).collect();

            assert_eq!(result.len(), 10);
            assert_eq!(givers.len(), 10);
            assert_eq!(givers, receivers);
            for (giver, receiver) in &result {
                assert_ne!(giver, receiver);
                assert!(!avoid.iter().any(|rule| {
                    (giver == &rule.first && receiver == &rule.second)
                        || (giver == &rule.second && receiver == &rule.first)
                }));
            }
        }
    }

    #[test]
    fn refuses_draws_that_cannot_work() {
        assert!(draw(&names("Аня Петя"), &[]).is_err());
        assert!(draw(&names("Аня Петя Соня"), &rules(&[("Аня", "Петя")])).is_err());
    }
}
