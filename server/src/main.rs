mod auth;
mod error;
mod mailer;
mod models;
mod params;
mod routes;
mod seed;
mod seed_proposals;
mod serializers;

use std::{net::SocketAddr, path::PathBuf, sync::Arc};

use anyhow::Context;
use axum::extract::FromRef;
use axum_extra::extract::cookie::Key;
use sqlx::{PgPool, postgres::PgPoolOptions};
use tracing_subscriber::EnvFilter;

pub struct Config {
    pub database_url: String,
    pub port: u16,
    /// Built React app (`vite build` output) served for every non-API path.
    pub static_dir: PathBuf,
    /// Public URL of the frontend, used in emailed links.
    pub app_url: String,
    pub secure_cookies: bool,
    pub smtp_url: Option<String>,
    pub mail_from: String,
    secret_key: String,
}

const DEV_SECRET_KEY: &str =
    "development-only-secret-key-change-me-in-production-0123456789abcdef0123456789abcdef";

impl Config {
    fn from_env() -> anyhow::Result<Self> {
        let var = |k: &str| std::env::var(k).ok().filter(|v| !v.is_empty());
        let production = var("APP_ENV").as_deref() == Some("production");
        let secret_key = match var("SECRET_KEY") {
            Some(k) => k,
            None if production => anyhow::bail!("SECRET_KEY must be set in production"),
            None => DEV_SECRET_KEY.to_string(),
        };
        anyhow::ensure!(
            secret_key.len() >= 64,
            "SECRET_KEY must be at least 64 bytes"
        );
        Ok(Config {
            database_url: var("DATABASE_URL")
                .unwrap_or_else(|| "postgres://localhost/erasmus_dev".into()),
            port: var("PORT").map(|p| p.parse()).transpose()?.unwrap_or(3000),
            static_dir: var("STATIC_DIR")
                .unwrap_or_else(|| "web/dist".into())
                .into(),
            app_url: var("APP_URL").unwrap_or_else(|| "http://localhost:5173".into()),
            secure_cookies: production,
            smtp_url: var("SMTP_URL"),
            mail_from: var("MAIL_FROM").unwrap_or_else(|| "no-reply@example.com".into()),
            secret_key,
        })
    }
}

#[derive(Clone)]
pub struct AppState {
    pub db: PgPool,
    pub key: Key,
    pub config: Arc<Config>,
}

impl FromRef<AppState> for Key {
    fn from_ref(state: &AppState) -> Key {
        state.key.clone()
    }
}

#[tokio::main]
async fn main() -> anyhow::Result<()> {
    let _ = dotenvy::dotenv();
    tracing_subscriber::fmt()
        .with_env_filter(
            EnvFilter::try_from_default_env()
                .unwrap_or_else(|_| "erasmus_app=info,tower_http=info".into()),
        )
        .init();

    let config = Config::from_env()?;
    let db = PgPoolOptions::new()
        .max_connections(10)
        .connect(&config.database_url)
        .await
        .with_context(|| format!("connecting to {}", config.database_url))?;
    sqlx::migrate!("./migrations")
        .run(&db)
        .await
        .context("running migrations")?;

    let args: Vec<String> = std::env::args().skip(1).collect();
    match args.first().map(String::as_str) {
        None | Some("serve") => {}
        Some("migrate") => {
            tracing::info!("migrations are up to date");
            return Ok(());
        }
        Some("seed") => return seed::run(&db, args.iter().any(|a| a == "--reset")).await,
        Some(other) => {
            anyhow::bail!("unknown command {other:?} (expected serve | migrate | seed [--reset])")
        }
    }

    let key = Key::from(config.secret_key.as_bytes());
    let addr = SocketAddr::from(([0, 0, 0, 0], config.port));
    let state = AppState {
        db,
        key,
        config: Arc::new(config),
    };
    let app = routes::router(state);

    tracing::info!("listening on http://{addr}");
    let listener = tokio::net::TcpListener::bind(addr).await?;
    axum::serve(listener, app)
        .with_graceful_shutdown(async {
            let _ = tokio::signal::ctrl_c().await;
        })
        .await?;
    Ok(())
}
