use crate::models::{
    SantaAdminTemplate, SantaGroup, SantaNewTemplate, SantaPerson, SantaPlayTemplate, SantaRule,
    SantaText, WishPart,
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
use std::collections::BTreeMap;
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

#[derive(Deserialize)]
struct JoinForm {
    name: String,
    #[serde(default)]
    wish: String,
}

#[derive(Deserialize)]
struct WishForm {
    wish: String,
}

#[derive(Deserialize)]
struct PlayQuery {
    key: Option<String>,
    saved: Option<String>,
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

fn session_cookie(req: &HttpRequest, path: &str, token: Uuid) -> Cookie<'static> {
    Cookie::build("santa", token.to_string())
        .path(path.to_string())
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(req.connection_info().scheme() == "https")
        .max_age(Duration::days(90))
        .finish()
}

fn text(en: impl Into<String>, ru: impl Into<String>) -> SantaText {
    SantaText {
        en: en.into(),
        ru: ru.into(),
    }
}

fn title_error() -> SantaText {
    text(
        "The game name must be 1 to 100 characters.",
        "Название игры — от 1 до 100 символов.",
    )
}

fn fits(value: &str, max: usize) -> bool {
    !value.is_empty() && value.chars().count() <= max && !value.chars().any(char::is_control)
}

fn clip(wish: &str) -> String {
    wish.trim().chars().take(2000).collect()
}

fn wish_parts(wish: &str) -> Vec<WishPart> {
    wish.split_inclusive(char::is_whitespace)
        .flat_map(|token| {
            let word = token.trim_end();
            let link = word.starts_with("https://") || word.starts_with("http://");
            [(word, link), (&token[word.len()..], false)]
        })
        .filter(|(text, _)| !text.is_empty())
        .map(|(text, link)| WishPart {
            text: text.to_string(),
            link,
        })
        .collect()
}

fn pools(people: &[SantaPerson]) -> BTreeMap<&str, Vec<String>> {
    let mut pools: BTreeMap<&str, Vec<String>> = BTreeMap::new();
    for person in people {
        pools
            .entry(person.group.as_str())
            .or_default()
            .push(person.name.clone());
    }
    pools
}

fn circle(people: &[String], rules: &[SantaRule]) -> Option<Vec<(String, String)>> {
    if people.len() < 2 {
        return None;
    }

    let banned = |a: &String, b: &String| {
        rules.iter().any(|rule| {
            (&rule.first == a && &rule.second == b) || (&rule.first == b && &rule.second == a)
        })
    };
    let mut order = people.to_vec();
    for _ in 0..10_000 {
        order.shuffle(&mut rand::thread_rng());
        let next = |i: usize| &order[(i + 1) % order.len()];
        if (0..order.len()).all(|i| !banned(&order[i], next(i))) {
            return Some(
                (0..order.len())
                    .map(|i| (order[i].clone(), next(i).clone()))
                    .collect(),
            );
        }
    }

    None
}

fn pool_error(group: &str, size: usize, pools: usize) -> SantaText {
    match (group.is_empty(), size) {
        (true, _) if pools == 1 => text(
            "These rules make a draw impossible. Remove some of them.",
            "С такими правилами жеребьёвка не сходится. Убери часть правил.",
        ),
        (true, 1) => text(
            "One person is left without a group. Add them to a group.",
            "Без группы остался один человек. Добавь его в группу.",
        ),
        (true, _) => text(
            "The draw is impossible among people without a group. Remove some rules or change the groups.",
            "Среди людей без группы жеребьёвка не сходится. Убери часть правил или измени группы.",
        ),
        (false, 1) => text(
            format!("Group “{}” has only one person.", group),
            format!("В группе «{}» только один человек.", group),
        ),
        (false, _) => text(
            format!(
                "The draw is impossible in group “{}”. Remove some rules or add people.",
                group
            ),
            format!(
                "В группе «{}» жеребьёвка не сходится. Убери часть правил или добавь людей.",
                group
            ),
        ),
    }
}

fn draw(people: &[SantaPerson], rules: &[SantaRule]) -> Result<Vec<(String, String)>, SantaText> {
    if people.len() < 3 {
        return Err(text(
            "At least 3 people must join.",
            "Нужно хотя бы 3 участника.",
        ));
    }

    let pools = pools(people);
    let mut pairs = Vec::new();
    for (group, names) in &pools {
        match circle(names, rules) {
            Some(found) => pairs.extend(found),
            None => return Err(pool_error(group, names.len(), pools.len())),
        }
    }

    Ok(pairs)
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
                error: Some(title_error()),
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
    let mut pools = pools(&game.people);
    let loners = pools.remove("").unwrap_or_default();
    let groups = pools
        .into_iter()
        .map(|(name, people)| SantaGroup {
            name: name.to_string(),
            people,
        })
        .collect();

    Ok(render(
        status,
        SantaAdminTemplate {
            admin_token,
            game,
            groups,
            loners,
            error,
        },
    ))
}

fn back_to_admin(admin_token: Uuid, section: &str) -> Page {
    Ok(see_other(format!("/santa/admin/{}{}", admin_token, section)).finish())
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
        match draw(&game.people, &game.rules) {
            Ok(pairs) => repo
                .save_santa_draw(game.game_id, &pairs)
                .await
                .map_err(db_error)?,
            Err(error) => return admin_page(&repo, admin_token, Some(error)).await,
        }
    }

    back_to_admin(admin_token, "")
}

#[post("/santa/admin/{admin_token}/title")]
async fn rename(
    repo: web::Data<Repository>,
    admin_token: web::Path<Uuid>,
    form: web::Form<TitleForm>,
) -> Page {
    let admin_token = admin_token.into_inner();
    let title = form.title.trim();
    if !fits(title, 100) {
        return admin_page(&repo, admin_token, Some(title_error())).await;
    }
    repo.rename_santa_game(admin_token, title)
        .await
        .map_err(db_error)?;

    back_to_admin(admin_token, "")
}

#[post("/santa/admin/{admin_token}/group")]
async fn set_group(
    repo: web::Data<Repository>,
    admin_token: web::Path<Uuid>,
    form: web::Form<Vec<(String, String)>>,
) -> Page {
    let admin_token = admin_token.into_inner();
    let values = |key: &str| -> Vec<String> {
        form.iter()
            .filter(|(name, _)| name == key)
            .map(|(_, value)| value.clone())
            .collect()
    };
    let group = values("group").concat();
    let group = group.trim();
    let people = values("people");
    let create = !values("create").is_empty();

    if !fits(group, 50) {
        let error = text(
            "A group name must be 1 to 50 characters.",
            "Название группы — от 1 до 50 символов.",
        );
        return admin_page(&repo, admin_token, Some(error)).await;
    }
    if create && people.is_empty() {
        let error = text("Pick who is in the group.", "Отметь, кто входит в группу.");
        return admin_page(&repo, admin_token, Some(error)).await;
    }
    repo.set_santa_group(admin_token, group, &people, !create)
        .await
        .map_err(db_error)?;

    back_to_admin(admin_token, "#groups")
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

    back_to_admin(admin_token, "#rules")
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

    back_to_admin(admin_token, "#rules")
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

    back_to_admin(admin_token, "#players")
}

async fn show(
    repo: &Repository,
    game_id: Uuid,
    req: &HttpRequest,
    draft: JoinForm,
    saved: bool,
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
    let gift_wish = me
        .as_ref()
        .map(|me| wish_parts(&me.recipient_wish))
        .unwrap_or_default();

    Ok(render(
        status,
        SantaPlayTemplate {
            game,
            me,
            can_join,
            name: draft.name,
            wish: draft.wish,
            gift_wish,
            saved,
            error,
        },
    ))
}

#[get("/santa/{game_id}")]
async fn play(
    repo: web::Data<Repository>,
    game_id: web::Path<Uuid>,
    query: web::Query<PlayQuery>,
    req: HttpRequest,
) -> Page {
    let game_id = game_id.into_inner();
    let key = query
        .key
        .as_deref()
        .and_then(|key| Uuid::parse_str(key).ok());
    if let Some(token) = key {
        if repo
            .get_santa_me(game_id, token)
            .await
            .map_err(db_error)?
            .is_some()
        {
            let path = format!("/santa/{}", game_id);
            let cookie = session_cookie(&req, &path, token);
            return Ok(see_other(path).cookie(cookie).finish());
        }
    }

    let draft = JoinForm {
        name: String::new(),
        wish: String::new(),
    };
    show(&repo, game_id, &req, draft, query.saved.is_some(), None).await
}

#[post("/santa/{game_id}")]
async fn join(
    repo: web::Data<Repository>,
    game_id: web::Path<Uuid>,
    req: HttpRequest,
    form: web::Form<JoinForm>,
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

    let draft = JoinForm {
        name: form.name.trim().to_string(),
        wish: clip(&form.wish),
    };
    if !fits(&draft.name, 50) {
        let error = text(
            "Your name must be 1 to 50 characters.",
            "Имя — от 1 до 50 символов.",
        );
        return show(&repo, game_id, &req, draft, false, Some(error)).await;
    }

    let token = Uuid::new_v4();
    if !repo
        .join_santa_game(game_id, &draft.name, &draft.wish, token)
        .await
        .map_err(db_error)?
    {
        let error = match repo.get_santa_game(game_id).await.map_err(db_error)? {
            Some(game) if !game.drawn => text(
                format!(
                    "{} has already joined. If that's not you, add a last-name initial.",
                    draft.name
                ),
                format!(
                    "{} уже в игре. Если это не ты, добавь первую букву фамилии.",
                    draft.name
                ),
            ),
            _ => text("The draw has already happened.", "Жеребьёвка уже прошла."),
        };
        return show(&repo, game_id, &req, draft, false, Some(error)).await;
    }

    let cookie = session_cookie(&req, &path, token);
    Ok(see_other(path).cookie(cookie).finish())
}

#[post("/santa/{game_id}/wish")]
async fn save_wish(
    repo: web::Data<Repository>,
    game_id: web::Path<Uuid>,
    req: HttpRequest,
    form: web::Form<WishForm>,
) -> Page {
    let game_id = game_id.into_inner();
    let Some(token) = my_token(&req) else {
        return Ok(see_other(format!("/santa/{}", game_id)).finish());
    };
    repo.set_santa_wish(game_id, token, &clip(&form.wish))
        .await
        .map_err(db_error)?;

    Ok(see_other(format!("/santa/{}?saved=1", game_id)).finish())
}

#[cfg(test)]
mod tests {
    use super::{draw, wish_parts};
    use crate::models::{SantaPerson, SantaRule};
    use std::collections::{HashMap, HashSet};

    fn people(list: &[(&str, &str)]) -> Vec<SantaPerson> {
        list.iter()
            .flat_map(|(group, names)| {
                names.split(' ').map(|name| SantaPerson {
                    name: name.to_string(),
                    claimed: true,
                    group: group.to_string(),
                })
            })
            .collect()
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
    fn draws_one_gift_per_person_inside_groups_and_follows_the_rules() {
        let players = people(&[
            ("", "Аня Петя Соня Даня"),
            ("Клуб", "Маша Миша Оля Коля"),
            ("Одногруппники", "Тоня Ваня Гоша"),
        ]);
        let group_of: HashMap<_, _> = players.iter().map(|p| (&p.name, &p.group)).collect();
        let avoid = rules(&[
            ("Аня", "Петя"),
            ("Даня", "Соня"),
            ("Маша", "Миша"),
            ("Оля", ""),
            ("Кто-то", "Коля"),
        ]);

        for _ in 0..1000 {
            let result = draw(&players, &avoid).ok().expect("draw");
            let givers: HashSet<_> = result.iter().map(|(giver, _)| giver).collect();
            let receivers: HashSet<_> = result.iter().map(|(_, receiver)| receiver).collect();

            assert_eq!(result.len(), 11);
            assert_eq!(givers.len(), 11);
            assert_eq!(givers, receivers);
            for (giver, receiver) in &result {
                assert_ne!(giver, receiver);
                assert_eq!(group_of[giver], group_of[receiver]);
                assert!(!avoid.iter().any(|rule| {
                    (giver == &rule.first && receiver == &rule.second)
                        || (giver == &rule.second && receiver == &rule.first)
                }));
            }
        }
    }

    #[test]
    fn refuses_draws_that_cannot_work() {
        assert!(draw(&people(&[("", "Аня Петя")]), &[]).is_err());
        assert!(draw(
            &people(&[("", "Аня Петя Соня")]),
            &rules(&[("Аня", "Петя")])
        )
        .is_err());
        assert!(draw(&people(&[("", "Аня Петя Соня"), ("Клуб", "Маша")]), &[]).is_err());
        assert!(draw(
            &people(&[("", "Аня Петя Соня"), ("Клуб", "Маша Миша")]),
            &rules(&[("Маша", "Миша")])
        )
        .is_err());
        assert!(draw(
            &people(&[("", "Аня Петя Соня"), ("Клуб", "Маша Миша")]),
            &[]
        )
        .is_ok());
    }

    #[test]
    fn finds_links_in_a_wishlist_without_changing_its_text() {
        let wish = "Книга: https://shop.example/x?a=1&b=\"2\"\n  носки http://a.example javascript:alert(1)";
        let parts = wish_parts(wish);
        let links: Vec<_> = parts.iter().filter(|p| p.link).map(|p| &p.text).collect();

        assert_eq!(
            parts.iter().map(|p| p.text.as_str()).collect::<String>(),
            wish
        );
        assert_eq!(
            links,
            ["https://shop.example/x?a=1&b=\"2\"", "http://a.example"]
        );
    }
}
