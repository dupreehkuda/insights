mod api;
mod errors;
mod models;
mod pages;
mod repository;
mod room;
mod santa;
mod service;
mod wrapped;

use actix_files::Files;
use actix_web::middleware::DefaultHeaders;
use actix_web::{web, App, HttpServer};
use dotenv::dotenv;
use std::env;
use std::io::{Error, ErrorKind};

#[actix_web::main]
async fn main() -> std::io::Result<()> {
    dotenv().ok();

    env_logger::Builder::from_env(env_logger::Env::default().default_filter_or("info")).init();

    let repo = match env::var("DB_DSN") {
        Ok(dsn) => repository::new_postgres_repository(dsn.as_str()).await,
        Err(_) => {
            eprintln!("DB_DSN env variable not set");
            return Err(Error::new(ErrorKind::Other, "DB_DSN env variable not set"));
        }
    };

    let repo = repo.unwrap();
    let service = service::new_insights_service(repo.clone()).await;
    let rooms = web::Data::new(room::Rooms::default());

    match env::var("SERVICE_ADDRESS") {
        Ok(value) => {
            HttpServer::new(move || {
                App::new()
                    .wrap(DefaultHeaders::new().add(("Cache-Control", "no-cache")))
                    .app_data(web::Data::new(service.clone()))
                    .app_data(web::Data::new(repo.clone()))
                    .app_data(rooms.clone())
                    .service(api::register_event)
                    .service(api::register_insight)
                    .service(api::start_event)
                    .service(api::finish_event)
                    .service(pages::new_insight)
                    .service(pages::insights_summary)
                    .service(pages::restore_link)
                    .service(pages::wrapped)
                    .service(pages::wrapped_admin)
                    .service(wrapped::state)
                    .service(wrapped::save_answer)
                    .service(wrapped::save_settings)
                    .service(wrapped::delete_respondent)
                    .service(room::routes())
                    .service(room::short)
                    .service(santa::new_game)
                    .service(santa::create_game)
                    .service(santa::admin)
                    .service(santa::start_draw)
                    .service(santa::rename)
                    .service(santa::set_group)
                    .service(santa::add_rule)
                    .service(santa::delete_rule)
                    .service(santa::remove)
                    .service(santa::play)
                    .service(santa::join)
                    .service(santa::save_wish)
                    .service(Files::new("/static", "./static").show_files_listing())
            })
            .bind(value.to_string())?
            .run()
            .await
        }
        Err(_) => Err(Error::new(
            ErrorKind::Other,
            "SERVICE_PORT env variable not set",
        )),
    }
}
