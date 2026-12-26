use crate::repository::Repository;
use crate::wrapped::{db_error, fits};
use actix_web::http::header::LOCATION;
use actix_web::{get, post, put, web, HttpResponse, Scope};
use rand::Rng;
use serde::{Deserialize, Serialize};
use std::cmp::Reverse;
use std::collections::HashMap;
use std::sync::{Mutex, MutexGuard};
use std::time::{Duration, Instant};
use uuid::Uuid;

const LETTERS: &[u8] = b"ABCDEFGHJKLMNPRSTUVWXYZ";
const ROOMS: usize = 8;
const PLAYERS: usize = 60;
const ASKS: usize = 200;
const LIFE: Duration = Duration::from_secs(6 * 3600);
const AWAY: Duration = Duration::from_secs(15);

#[derive(Debug, PartialEq)]
enum Fail {
    Missing,
    Denied,
    Bad,
    Full,
    Late,
    Taken,
}

struct Player {
    id: Uuid,
    name: String,
    score: u32,
    spent: u64,
    seen: Instant,
}

struct Vote {
    player: Uuid,
    choice: usize,
    took: u64,
}

struct Ask {
    id: String,
    text: String,
    quote: String,
    options: Vec<String>,
    opened: Instant,
    limit: Duration,
    votes: Vec<Vote>,
    right: Option<Vec<usize>>,
}

struct Room {
    wrapped: Uuid,
    secret: Uuid,
    touched: Instant,
    players: Vec<Player>,
    ask: Option<Ask>,
    done: Vec<String>,
    over: bool,
}

#[derive(Default)]
pub struct Rooms(Mutex<HashMap<String, Room>>);

#[derive(Deserialize)]
struct JoinForm {
    player: Uuid,
    name: String,
}

#[derive(Deserialize)]
struct VoteForm {
    player: Uuid,
    ask: String,
    choice: usize,
}

#[derive(Deserialize)]
struct AskForm {
    secret: Uuid,
    id: String,
    text: String,
    #[serde(default)]
    quote: String,
    options: Vec<String>,
    seconds: u64,
}

#[derive(Deserialize)]
struct RevealForm {
    secret: Uuid,
    id: String,
    right: Vec<usize>,
}

#[derive(Deserialize)]
struct HostForm {
    secret: Uuid,
}

#[derive(Deserialize)]
struct ViewQuery {
    player: Option<Uuid>,
    host: Option<Uuid>,
}

#[derive(Serialize)]
struct Made {
    code: String,
    secret: Uuid,
}

#[derive(Serialize)]
struct Row {
    name: String,
    score: u32,
    spent: u64,
}

#[derive(Serialize)]
struct AskView {
    id: String,
    text: String,
    quote: String,
    options: Vec<String>,
    left: u64,
    total: u64,
    answered: usize,
    tally: Option<Vec<usize>>,
    right: Option<Vec<usize>>,
    fast: Option<(String, u64)>,
}

#[derive(Serialize)]
struct Me {
    name: String,
    score: u32,
    place: usize,
    choice: Option<usize>,
}

#[derive(Serialize)]
struct View {
    phase: &'static str,
    host: bool,
    players: Vec<Row>,
    active: usize,
    done: Vec<String>,
    ask: Option<AskView>,
    me: Option<Me>,
}

type Api = Result<HttpResponse, actix_web::Error>;

impl Room {
    fn new(wrapped: Uuid, now: Instant) -> Room {
        Room {
            wrapped,
            secret: Uuid::new_v4(),
            touched: now,
            players: Vec::new(),
            ask: None,
            done: Vec::new(),
            over: false,
        }
    }

    fn host(&mut self, secret: Uuid, now: Instant) -> Result<&mut Room, Fail> {
        if self.secret != secret {
            return Err(Fail::Denied);
        }
        self.touched = now;
        Ok(self)
    }

    fn join(&mut self, id: Uuid, name: &str, now: Instant) -> Result<(), Fail> {
        let name = name.trim();
        if name.is_empty() || !fits(name, 24) {
            return Err(Fail::Bad);
        }
        if let Some(player) = self.players.iter_mut().find(|one| one.id == id) {
            player.name = name.to_string();
            player.seen = now;
            return Ok(());
        }
        let same = |one: &&mut Player| one.name.to_lowercase() == name.to_lowercase();
        if let Some(player) = self.players.iter_mut().find(same) {
            if now.saturating_duration_since(player.seen) < AWAY {
                return Err(Fail::Taken);
            }
            let old = std::mem::replace(&mut player.id, id);
            player.seen = now;
            for vote in self.ask.iter_mut().flat_map(|ask| ask.votes.iter_mut()) {
                if vote.player == old {
                    vote.player = id;
                }
            }
            return Ok(());
        }
        if self.players.len() >= PLAYERS {
            return Err(Fail::Full);
        }
        self.players.push(Player {
            id,
            name: name.to_string(),
            score: 0,
            spent: 0,
            seen: now,
        });
        Ok(())
    }

    fn open(&mut self, form: AskForm, now: Instant) -> Result<(), Fail> {
        let sound = !form.id.is_empty()
            && fits(&form.id, 40)
            && !form.text.trim().is_empty()
            && fits(&form.text, 300)
            && fits(&form.quote, 300)
            && (2..=6).contains(&form.options.len())
            && form
                .options
                .iter()
                .all(|one| !one.trim().is_empty() && fits(one, 120))
            && (5..=120).contains(&form.seconds);
        if !sound {
            return Err(Fail::Bad);
        }
        if self.done.contains(&form.id) {
            return Err(Fail::Late);
        }
        if self.done.len() >= ASKS {
            return Err(Fail::Full);
        }
        self.over = false;
        match &mut self.ask {
            Some(ask) if ask.id == form.id => {
                if ask.votes.is_empty() {
                    ask.opened = now;
                }
            }
            _ => {
                self.ask = Some(Ask {
                    id: form.id,
                    text: form.text,
                    quote: form.quote,
                    options: form.options,
                    opened: now,
                    limit: Duration::from_secs(form.seconds),
                    votes: Vec::new(),
                    right: None,
                })
            }
        }
        Ok(())
    }

    fn vote(&mut self, player: Uuid, id: &str, choice: usize, now: Instant) -> Result<(), Fail> {
        if !self.players.iter().any(|one| one.id == player) {
            return Err(Fail::Denied);
        }
        let ask = self
            .ask
            .as_mut()
            .filter(|ask| ask.id == id && ask.right.is_none())
            .ok_or(Fail::Late)?;
        if choice >= ask.options.len() {
            return Err(Fail::Bad);
        }
        if !ask.votes.iter().any(|vote| vote.player == player) {
            ask.votes.push(Vote {
                player,
                choice,
                took: now.saturating_duration_since(ask.opened).as_millis() as u64,
            });
        }
        Ok(())
    }

    fn reveal(&mut self, id: &str, right: &[usize]) -> Result<(), Fail> {
        let Room {
            ask, players, done, ..
        } = self;
        let ask = ask.as_mut().filter(|ask| ask.id == id).ok_or(Fail::Late)?;
        if ask.right.is_some() {
            return Ok(());
        }
        if right.is_empty() || right.len() > ask.options.len() {
            return Err(Fail::Bad);
        }
        if right.iter().any(|&one| one >= ask.options.len()) {
            return Err(Fail::Bad);
        }
        for vote in ask.votes.iter().filter(|vote| right.contains(&vote.choice)) {
            if let Some(player) = players.iter_mut().find(|one| one.id == vote.player) {
                player.score += 1;
                player.spent += vote.took;
            }
        }
        ask.right = Some(right.to_vec());
        done.push(id.to_string());
        Ok(())
    }

    fn lobby(&mut self) {
        self.ask = None;
        self.over = false;
    }

    fn board(&self) -> Vec<&Player> {
        let mut list: Vec<&Player> = self.players.iter().collect();
        list.sort_by_key(|one| (Reverse(one.score), one.spent));
        list
    }

    fn view(&mut self, player: Option<Uuid>, host: bool, now: Instant) -> View {
        if let Some(me) = self.players.iter_mut().find(|one| Some(one.id) == player) {
            me.seen = now;
        }
        let board = self.board();
        let voted = |id: Uuid| {
            self.ask
                .as_ref()
                .and_then(|ask| ask.votes.iter().find(|vote| vote.player == id))
        };
        let ask = self.ask.as_ref().map(|ask| {
            let mut tally = vec![0; ask.options.len()];
            for vote in &ask.votes {
                tally[vote.choice] += 1;
            }
            let fast = ask.right.as_ref().and_then(|right| {
                let vote = ask
                    .votes
                    .iter()
                    .filter(|vote| right.contains(&vote.choice))
                    .min_by_key(|vote| vote.took)?;
                let name = &self.players.iter().find(|one| one.id == vote.player)?.name;
                Some((name.clone(), vote.took))
            });
            AskView {
                id: ask.id.clone(),
                text: ask.text.clone(),
                quote: ask.quote.clone(),
                options: ask.options.clone(),
                left: ask
                    .limit
                    .saturating_sub(now.saturating_duration_since(ask.opened))
                    .as_millis() as u64,
                total: ask.limit.as_millis() as u64,
                answered: ask.votes.len(),
                tally: (host || ask.right.is_some()).then_some(tally),
                right: ask.right.clone(),
                fast,
            }
        });

        View {
            phase: match &self.ask {
                _ if self.over => "over",
                None => "lobby",
                Some(ask) if ask.right.is_none() => "ask",
                Some(_) => "told",
            },
            host,
            players: board
                .iter()
                .map(|one| Row {
                    name: one.name.clone(),
                    score: one.score,
                    spent: one.spent,
                })
                .collect(),
            active: self
                .players
                .iter()
                .filter(|one| {
                    now.saturating_duration_since(one.seen) < AWAY || voted(one.id).is_some()
                })
                .count(),
            done: self.done.clone(),
            me: board
                .iter()
                .position(|one| Some(one.id) == player)
                .map(|place| Me {
                    name: board[place].name.clone(),
                    score: board[place].score,
                    place: place + 1,
                    choice: voted(board[place].id).map(|vote| vote.choice),
                }),
            ask,
        }
    }
}

impl Rooms {
    fn lock(&self) -> MutexGuard<'_, HashMap<String, Room>> {
        self.0.lock().unwrap_or_else(|broken| broken.into_inner())
    }

    fn create(&self, wrapped: Uuid, now: Instant) -> Made {
        let mut rooms = self.lock();
        let mut rng = rand::thread_rng();
        let own = |room: &Room| room.wrapped == wrapped;
        rooms.retain(|_, room| now.saturating_duration_since(room.touched) < LIFE);
        while rooms.values().filter(|room| own(room)).count() >= ROOMS {
            let oldest = rooms
                .iter()
                .filter(|(_, room)| own(room))
                .min_by_key(|(_, room)| room.touched)
                .map(|(code, _)| code.clone());
            rooms.remove(&oldest.unwrap_or_default());
        }
        let code = loop {
            let code: String = (0..4)
                .map(|_| LETTERS[rng.gen_range(0..LETTERS.len())] as char)
                .collect();
            if !rooms.contains_key(&code) {
                break code;
            }
        };
        let room = Room::new(wrapped, now);
        let secret = room.secret;
        rooms.insert(code.clone(), room);
        Made { code, secret }
    }

    fn with<T>(
        &self,
        wrapped: Uuid,
        code: &str,
        now: Instant,
        act: impl FnOnce(&mut Room) -> Result<T, Fail>,
    ) -> Result<T, Fail> {
        let mut rooms = self.lock();
        let room = rooms
            .get_mut(&code.to_uppercase())
            .filter(|room| room.wrapped == wrapped)
            .filter(|room| now.saturating_duration_since(room.touched) < LIFE)
            .ok_or(Fail::Missing)?;
        act(room)
    }

    fn find(&self, code: &str, now: Instant) -> Option<Uuid> {
        self.lock()
            .get(&code.to_uppercase())
            .filter(|room| now.saturating_duration_since(room.touched) < LIFE)
            .map(|room| room.wrapped)
    }
}

fn reply<T: Serialize>(done: Result<T, Fail>) -> HttpResponse {
    match done {
        Ok(body) => HttpResponse::Ok().json(body),
        Err(Fail::Missing) => HttpResponse::NotFound().finish(),
        Err(Fail::Denied) => HttpResponse::Forbidden().finish(),
        Err(Fail::Bad) => HttpResponse::BadRequest().finish(),
        Err(Fail::Full) => HttpResponse::Conflict().body("full"),
        Err(Fail::Late) => HttpResponse::Conflict().body("late"),
        Err(Fail::Taken) => HttpResponse::Conflict().body("taken"),
    }
}

#[post("")]
async fn new_room(
    repo: web::Data<Repository>,
    rooms: web::Data<Rooms>,
    wrapped_id: web::Path<Uuid>,
) -> Api {
    let wrapped_id = wrapped_id.into_inner();
    if repo
        .get_wrapped(wrapped_id)
        .await
        .map_err(db_error)?
        .is_none()
    {
        return Ok(HttpResponse::NotFound().finish());
    }

    Ok(HttpResponse::Created().json(rooms.create(wrapped_id, Instant::now())))
}

#[get("/{code}")]
async fn room_state(
    rooms: web::Data<Rooms>,
    path: web::Path<(Uuid, String)>,
    query: web::Query<ViewQuery>,
) -> HttpResponse {
    let (wrapped_id, code) = path.into_inner();
    let now = Instant::now();
    reply(rooms.with(wrapped_id, &code, now, |room| {
        if let Some(secret) = query.host {
            room.host(secret, now)?;
        }
        Ok(room.view(query.player, query.host.is_some(), now))
    }))
}

#[post("/{code}/players")]
async fn join_room(
    rooms: web::Data<Rooms>,
    path: web::Path<(Uuid, String)>,
    form: web::Json<JoinForm>,
) -> HttpResponse {
    let (wrapped_id, code) = path.into_inner();
    let now = Instant::now();
    reply(rooms.with(wrapped_id, &code, now, |room| {
        room.join(form.player, &form.name, now)?;
        Ok(room.view(Some(form.player), false, now))
    }))
}

#[put("/{code}/vote")]
async fn cast_vote(
    rooms: web::Data<Rooms>,
    path: web::Path<(Uuid, String)>,
    form: web::Json<VoteForm>,
) -> HttpResponse {
    let (wrapped_id, code) = path.into_inner();
    let now = Instant::now();
    reply(rooms.with(wrapped_id, &code, now, |room| {
        room.vote(form.player, &form.ask, form.choice, now)?;
        Ok(room.view(Some(form.player), false, now))
    }))
}

#[put("/{code}/ask")]
async fn open_ask(
    rooms: web::Data<Rooms>,
    path: web::Path<(Uuid, String)>,
    form: web::Json<AskForm>,
) -> HttpResponse {
    let (wrapped_id, code) = path.into_inner();
    let now = Instant::now();
    let form = form.into_inner();
    reply(rooms.with(wrapped_id, &code, now, |room| {
        room.host(form.secret, now)?.open(form, now)?;
        Ok(room.view(None, true, now))
    }))
}

#[put("/{code}/reveal")]
async fn reveal_ask(
    rooms: web::Data<Rooms>,
    path: web::Path<(Uuid, String)>,
    form: web::Json<RevealForm>,
) -> HttpResponse {
    let (wrapped_id, code) = path.into_inner();
    let now = Instant::now();
    reply(rooms.with(wrapped_id, &code, now, |room| {
        room.host(form.secret, now)?.reveal(&form.id, &form.right)?;
        Ok(room.view(None, true, now))
    }))
}

#[put("/{code}/finish")]
async fn finish_room(
    rooms: web::Data<Rooms>,
    path: web::Path<(Uuid, String)>,
    form: web::Json<HostForm>,
) -> HttpResponse {
    let (wrapped_id, code) = path.into_inner();
    let now = Instant::now();
    reply(rooms.with(wrapped_id, &code, now, |room| {
        room.host(form.secret, now)?.over = true;
        Ok(room.view(None, true, now))
    }))
}

#[put("/{code}/lobby")]
async fn lobby_room(
    rooms: web::Data<Rooms>,
    path: web::Path<(Uuid, String)>,
    form: web::Json<HostForm>,
) -> HttpResponse {
    let (wrapped_id, code) = path.into_inner();
    let now = Instant::now();
    reply(rooms.with(wrapped_id, &code, now, |room| {
        room.host(form.secret, now)?.lobby();
        Ok(room.view(None, true, now))
    }))
}

#[get("/room/{code}")]
async fn short(rooms: web::Data<Rooms>, code: web::Path<String>) -> HttpResponse {
    let code = code.into_inner().to_uppercase();
    match rooms.find(&code, Instant::now()) {
        Some(wrapped) => HttpResponse::Found()
            .insert_header((LOCATION, format!("/wrapped/{wrapped}?room={code}")))
            .finish(),
        None => HttpResponse::NotFound()
            .content_type("text/plain; charset=utf-8")
            .body("Такой комнаты нет. Проверьте код на экране."),
    }
}

pub fn routes() -> Scope {
    web::scope("/api/wrapped/{wrapped_id}/room")
        .app_data(web::JsonConfig::default().limit(8192))
        .service(new_room)
        .service(room_state)
        .service(join_room)
        .service(cast_vote)
        .service(open_ask)
        .service(reveal_ask)
        .service(finish_room)
        .service(lobby_room)
}

#[cfg(test)]
mod tests {
    use super::{AskForm, Fail, Room, Rooms, LIFE, PLAYERS, ROOMS};
    use std::time::{Duration, Instant};
    use uuid::Uuid;

    fn form(id: &str, options: &[&str]) -> AskForm {
        AskForm {
            secret: Uuid::nil(),
            id: id.into(),
            text: "Сколько книг?".into(),
            quote: String::new(),
            options: options.iter().map(|one| one.to_string()).collect(),
            seconds: 20,
        }
    }

    fn after(now: Instant, ms: u64) -> Instant {
        now + Duration::from_millis(ms)
    }

    #[test]
    fn joins_with_a_clean_name_and_keeps_the_seat_on_rejoin() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let anya = Uuid::new_v4();

        assert_eq!(room.join(anya, "  Аня ", now), Ok(()));
        assert_eq!(room.join(anya, "Анна", now), Ok(()));
        assert_eq!(room.players.len(), 1);
        assert_eq!(room.players[0].name, "Анна");
        assert_eq!(room.join(Uuid::new_v4(), "  ", now), Err(Fail::Bad));
        assert_eq!(
            room.join(Uuid::new_v4(), &"я".repeat(25), now),
            Err(Fail::Bad)
        );
        assert_eq!(room.join(Uuid::new_v4(), "a\u{7}b", now), Err(Fail::Bad));
        for n in 1..PLAYERS {
            assert_eq!(
                room.join(Uuid::new_v4(), &format!("Гость {n}"), now),
                Ok(())
            );
        }
        assert_eq!(room.join(Uuid::new_v4(), "Лишний", now), Err(Fail::Full));
        assert_eq!(room.join(anya, "Аня", now), Ok(()));
    }

    #[test]
    fn gives_the_seat_to_a_new_phone_with_the_same_name_once_the_old_one_is_away() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let (old, new) = (Uuid::new_v4(), Uuid::new_v4());
        room.join(old, "Аня", now).unwrap();
        room.open(form("1", &["а", "б"]), now).unwrap();
        room.vote(old, "1", 1, after(now, 2000)).unwrap();
        room.reveal("1", &[1]).unwrap();
        room.open(form("2", &["в", "г"]), after(now, 3000)).unwrap();
        room.vote(old, "2", 0, after(now, 4000)).unwrap();
        room.view(Some(old), false, after(now, 5000));

        assert_eq!(room.join(new, "аня", after(now, 19000)), Err(Fail::Taken));
        assert_eq!(room.join(new, " аня ", after(now, 20000)), Ok(()));
        assert_eq!(room.players.len(), 1);
        let me = room.view(Some(new), false, after(now, 21000)).me.unwrap();
        assert_eq!((me.name.as_str(), me.score, me.choice), ("Аня", 1, Some(0)));
        assert!(room.view(Some(old), false, after(now, 21000)).me.is_none());
        assert_eq!(room.join(old, "Аня", after(now, 22000)), Err(Fail::Taken));
        room.reveal("2", &[0]).unwrap();
        assert_eq!(room.players[0].score, 2);
    }

    #[test]
    fn takes_one_vote_per_player_only_for_the_open_question() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let anya = Uuid::new_v4();
        room.join(anya, "Аня", now).unwrap();

        assert_eq!(room.vote(anya, "1", 0, now), Err(Fail::Late));
        room.open(form("1", &["24", "31", "39"]), now).unwrap();
        assert_eq!(room.vote(Uuid::new_v4(), "1", 0, now), Err(Fail::Denied));
        assert_eq!(room.vote(anya, "2", 0, now), Err(Fail::Late));
        assert_eq!(room.vote(anya, "1", 3, now), Err(Fail::Bad));
        assert_eq!(room.vote(anya, "1", 2, after(now, 1500)), Ok(()));
        assert_eq!(room.vote(anya, "1", 0, after(now, 2500)), Ok(()));
        assert_eq!(
            room.view(Some(anya), false, now).me.unwrap().choice,
            Some(2)
        );
        room.reveal("1", &[2]).unwrap();
        assert_eq!(room.vote(anya, "1", 2, now), Err(Fail::Late));
    }

    #[test]
    fn checks_the_question_before_opening_it() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let long = "я".repeat(121);

        assert_eq!(room.open(form("", &["а", "б"]), now), Err(Fail::Bad));
        assert_eq!(room.open(form("1", &["а"]), now), Err(Fail::Bad));
        assert_eq!(room.open(form("1", &["а", " "]), now), Err(Fail::Bad));
        assert_eq!(room.open(form("1", &["а", &long]), now), Err(Fail::Bad));
        assert_eq!(room.open(form("1", &["а"; 7]), now), Err(Fail::Bad));
        assert_eq!(
            room.open(
                AskForm {
                    seconds: 4,
                    ..form("1", &["а", "б"])
                },
                now
            ),
            Err(Fail::Bad)
        );
        assert_eq!(room.open(form("1", &["а", "б"]), now), Ok(()));
        assert_eq!(room.reveal("1", &[]), Err(Fail::Bad));
        assert_eq!(room.reveal("1", &[2]), Err(Fail::Bad));
        assert_eq!(room.reveal("2", &[0]), Err(Fail::Late));
        assert_eq!(room.reveal("1", &[0]), Ok(()));
        assert_eq!(room.open(form("1", &["а", "б"]), now), Err(Fail::Late));
    }

    #[test]
    fn scores_right_answers_once_and_breaks_ties_by_speed() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let [anya, borya, vera] = [Uuid::new_v4(), Uuid::new_v4(), Uuid::new_v4()];
        for (id, name) in [(anya, "Аня"), (borya, "Боря"), (vera, "Вера")] {
            room.join(id, name, now).unwrap();
        }

        room.open(form("1", &["24", "31", "39"]), now).unwrap();
        room.vote(anya, "1", 2, after(now, 4000)).unwrap();
        room.vote(borya, "1", 2, after(now, 1500)).unwrap();
        room.vote(vera, "1", 0, after(now, 500)).unwrap();
        room.reveal("1", &[2]).unwrap();
        room.reveal("1", &[0]).unwrap();
        room.open(form("2", &["да", "нет"]), after(now, 9000))
            .unwrap();
        room.vote(vera, "2", 0, after(now, 9700)).unwrap();
        room.reveal("2", &[0, 1]).unwrap();

        let view = room.view(Some(anya), true, after(now, 10000));
        let names: Vec<&str> = view.players.iter().map(|one| one.name.as_str()).collect();
        let me = view.me.unwrap();
        let told = view.ask.unwrap();
        assert_eq!(names, ["Вера", "Боря", "Аня"]);
        assert_eq!((view.players[1].score, view.players[1].spent), (1, 1500));
        assert_eq!((me.place, me.score, me.choice), (3, 1, None));
        assert_eq!(told.fast, Some(("Вера".into(), 700)));
        assert_eq!(view.done, ["1", "2"]);
        assert_eq!(view.phase, "told");
    }

    #[test]
    fn hides_the_votes_and_the_answer_from_phones_until_the_reveal() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let anya = Uuid::new_v4();
        room.join(anya, "Аня", now).unwrap();
        room.join(Uuid::new_v4(), "Боря", now).unwrap();
        assert_eq!(room.view(Some(anya), false, now).phase, "lobby");

        room.open(form("1", &["24", "31", "39"]), now).unwrap();
        room.vote(anya, "1", 1, after(now, 3000)).unwrap();
        let phone = room.view(Some(anya), false, after(now, 5000)).ask.unwrap();
        assert_eq!((phone.tally, phone.right, phone.fast), (None, None, None));
        assert_eq!((phone.answered, phone.left, phone.total), (1, 15000, 20000));
        let host = room.view(None, true, after(now, 30000));
        assert_eq!(host.ask.unwrap().tally, Some(vec![0, 1, 0]));
        assert_eq!((host.phase, host.active), ("ask", 1));

        room.reveal("1", &[2]).unwrap();
        let phone = room.view(Some(anya), false, after(now, 31000)).ask.unwrap();
        assert_eq!(phone.tally, Some(vec![0, 1, 0]));
        assert_eq!(
            (phone.right, phone.fast, phone.left),
            (Some(vec![2]), None, 0)
        );
    }

    #[test]
    fn keeps_the_votes_when_the_host_reopens_the_same_question() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let anya = Uuid::new_v4();
        room.join(anya, "Аня", now).unwrap();

        room.open(form("1", &["а", "б"]), now).unwrap();
        room.open(form("1", &["а", "б"]), after(now, 8000)).unwrap();
        assert_eq!(
            room.view(None, true, after(now, 9000)).ask.unwrap().left,
            19000
        );
        room.vote(anya, "1", 1, after(now, 10000)).unwrap();
        room.open(form("1", &["а", "б"]), after(now, 12000))
            .unwrap();
        let ask = room.view(None, true, after(now, 13000)).ask.unwrap();
        assert_eq!((ask.answered, ask.left), (1, 15000));
        room.open(form("2", &["в", "г"]), after(now, 14000))
            .unwrap();
        assert_eq!(
            room.view(None, true, after(now, 14000))
                .ask
                .unwrap()
                .answered,
            0
        );
        assert_eq!(room.players[0].score, 0);
    }

    #[test]
    fn returns_to_the_lobby_with_the_scores_and_without_the_open_question() {
        let now = Instant::now();
        let mut room = Room::new(Uuid::new_v4(), now);
        let anya = Uuid::new_v4();
        room.join(anya, "Аня", now).unwrap();
        room.open(form("1", &["а", "б"]), now).unwrap();
        room.vote(anya, "1", 1, after(now, 2000)).unwrap();
        room.reveal("1", &[1]).unwrap();
        room.open(form("2", &["в", "г"]), after(now, 9000)).unwrap();
        room.vote(anya, "2", 0, after(now, 11000)).unwrap();
        room.over = true;

        room.lobby();
        let phone = room.view(Some(anya), false, after(now, 60000));
        assert_eq!((phone.phase, phone.ask.is_none()), ("lobby", true));
        assert_eq!(phone.me.unwrap().score, 1);
        assert_eq!(phone.done, ["1"]);

        room.open(form("2", &["в", "г"]), after(now, 70000))
            .unwrap();
        let ask = room.view(None, true, after(now, 71000)).ask.unwrap();
        assert_eq!((ask.answered, ask.left), (0, 19000));
    }

    #[test]
    fn lets_only_the_host_secret_and_the_right_recap_reach_a_room() {
        let now = Instant::now();
        let rooms = Rooms::default();
        let wrapped = Uuid::new_v4();
        let made = rooms.create(wrapped, now);
        let lower = made.code.to_lowercase();

        assert_eq!(made.code.len(), 4);
        assert_eq!(rooms.find(&lower, now), Some(wrapped));
        assert!(rooms.with(wrapped, &lower, now, |_| Ok(())).is_ok());
        assert_eq!(
            rooms.with(Uuid::new_v4(), &made.code, now, |_| Ok(())),
            Err(Fail::Missing)
        );
        assert_eq!(
            rooms.with(wrapped, &made.code, now, |room| room
                .host(Uuid::new_v4(), now)
                .map(|_| ())),
            Err(Fail::Denied)
        );
        assert!(rooms
            .with(wrapped, &made.code, now, |room| room
                .host(made.secret, now)
                .map(|_| ()))
            .is_ok());
    }

    #[test]
    fn drops_expired_rooms_and_the_stalest_one_over_the_cap() {
        let now = Instant::now();
        let rooms = Rooms::default();
        let wrapped = Uuid::new_v4();
        let other = rooms.create(Uuid::new_v4(), now);
        let first = rooms.create(wrapped, now);
        let second = rooms.create(wrapped, after(now, 1000));
        for n in 2..ROOMS as u64 {
            rooms.create(wrapped, after(now, n * 1000));
        }
        rooms
            .with(wrapped, &first.code, after(now, 60000), |room| {
                room.host(first.secret, after(now, 60000)).map(|_| ())
            })
            .unwrap();

        let late = after(now, 61000);
        rooms.create(wrapped, late);
        assert!(rooms.find(&first.code, late).is_some());
        assert!(rooms.find(&second.code, late).is_none());
        assert!(rooms.find(&other.code, late).is_some());
        assert_eq!(rooms.lock().len(), ROOMS + 1);

        assert!(rooms.find(&other.code, now + LIFE).is_none());
        assert_eq!(
            rooms.with(wrapped, &first.code, late + LIFE, |_| Ok(())),
            Err(Fail::Missing)
        );
        rooms.create(wrapped, late + LIFE);
        assert_eq!(rooms.lock().len(), 1);
    }
}
