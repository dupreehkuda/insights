use askama::Template;
use serde::{Deserialize, Serialize};
use uuid::Uuid;

#[derive(Deserialize, Serialize, Clone)]
pub struct RegisterEventRequest {
    pub event_id: Uuid,
    pub event_subject: String,
    pub club_id: i64,
}

#[derive(Deserialize, Serialize)]
pub struct RegisterEventResponse {
    pub insights_link: String,
}

#[derive(Deserialize, Serialize, Clone)]
pub struct ManageEventRequest {
    pub event_id: Uuid,
}

#[derive(Deserialize, Serialize)]
pub struct StartEventResponse {
    pub summary_link: String,
    pub error: Option<String>,
}

#[derive(Deserialize, Serialize, Clone)]
pub struct RegisterInsightRequest {
    pub event_id: Uuid,
    pub insight: String,
}

#[derive(Deserialize, Serialize, Clone)]
pub struct RegisterInsight {
    pub insight_id: Uuid,
    pub event_id: Uuid,
    pub insight: String,
}

#[derive(Deserialize, Serialize)]
pub struct BriefEventInfo {
    pub event_subject: String,
    pub filling: bool,
    pub finished: bool,
}

#[derive(Template)]
#[template(path = "new_insight.html")]
pub struct NewInsightTemplate {
    pub event_id: String,
    pub event_subject: String,
    pub host: String,
}

#[derive(Template)]
#[template(path = "insights.html")]
pub struct InsightsSummaryTemplate {
    pub event_subject: String,
    pub insights: Vec<String>,
}

#[derive(Template)]
#[template(path = "error.html")]
pub struct ErrorTemplate {
    pub error: String,
}

pub struct SantaText {
    pub en: String,
    pub ru: String,
}

pub struct SantaPerson {
    pub name: String,
    pub claimed: bool,
    pub group: String,
}

pub struct SantaGroup {
    pub name: String,
    pub people: Vec<String>,
}

pub struct WishPart {
    pub text: String,
    pub link: bool,
}

pub struct SantaRule {
    pub first: String,
    pub second: String,
}

pub struct SantaGame {
    pub game_id: Uuid,
    pub title: String,
    pub drawn: bool,
    pub people: Vec<SantaPerson>,
    pub rules: Vec<SantaRule>,
}

pub struct SantaMe {
    pub name: String,
    pub token: Uuid,
    pub wish: String,
    pub recipient: Option<String>,
    pub recipient_wish: String,
}

#[derive(Template)]
#[template(path = "santa_new.html")]
pub struct SantaNewTemplate {
    pub title: String,
    pub error: Option<SantaText>,
}

#[derive(Template)]
#[template(path = "santa_admin.html")]
pub struct SantaAdminTemplate {
    pub admin_token: Uuid,
    pub game: SantaGame,
    pub groups: Vec<SantaGroup>,
    pub loners: Vec<String>,
    pub error: Option<SantaText>,
}

#[derive(Template)]
#[template(path = "santa_play.html")]
pub struct SantaPlayTemplate {
    pub game: SantaGame,
    pub me: Option<SantaMe>,
    pub can_join: bool,
    pub name: String,
    pub wish: String,
    pub gift_wish: Vec<WishPart>,
    pub saved: bool,
    pub error: Option<SantaText>,
}

pub struct Wrapped {
    pub admin_token: Uuid,
    pub people: Vec<String>,
    pub published: bool,
}

#[derive(Serialize)]
pub struct WrappedStats {
    pub insights: i64,
    pub chars: i64,
    pub hours: Vec<i64>,
}

#[derive(Serialize)]
pub struct WrappedRespondent {
    pub respondent: Uuid,
    pub name: String,
    pub answered: i64,
    pub updated: String,
}
