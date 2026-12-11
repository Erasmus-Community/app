//! Login, logout, sign-up, password change and password reset.

use axum::{Json, extract::State, http::StatusCode, response::IntoResponse};
use base64::Engine;
use rand::RngCore;
use serde_json::{Value, json};
use sha2::{Digest, Sha256};

use crate::{
    AppState,
    auth::{self, AuthUser},
    error::{AppError, AppResult, check},
    mailer,
    models::{self, User, hash_password, validate_password, verify_password},
    params::Params,
    serializers,
};

const RESET_TOKEN_HOURS: i64 = 2;

/// POST /api/v1/session  { email, password }
pub async fn login(State(state): State<AppState>, params: Params) -> AppResult<impl IntoResponse> {
    let email = params.string("email").unwrap_or_default();
    let password = params.string("password").unwrap_or_default();
    let user = User::find_by_email(&state.db, &email).await?;
    match user {
        Some(user) if verify_password(&password, &user.password_digest).await => {
            let body = serializers::me(&state.db, &user).await?;
            Ok((
                auth::sign_in(&state, user.id),
                (StatusCode::CREATED, Json(body)),
            ))
        }
        _ => Err(AppError::unauthorized("Invalid email or password")),
    }
}

/// DELETE /api/v1/session
pub async fn logout(State(state): State<AppState>, _: AuthUser) -> impl IntoResponse {
    (auth::sign_out(&state), StatusCode::NO_CONTENT)
}

/// POST /api/v1/registration  { user: { name, email, password } }
pub async fn register(
    State(state): State<AppState>,
    params: Params,
) -> AppResult<impl IntoResponse> {
    let p = params.scoped("user");
    let candidate = User {
        id: 0,
        name: p.string("name").unwrap_or_default(),
        email: p.string("email").unwrap_or_default().trim().to_lowercase(),
        password_digest: String::new(),
        admin: false,
        bio: None,
        current_city: None,
        current_country: None,
        latitude: None,
        longitude: None,
        map_visibility: "everyone".into(),
        languages: vec![],
        expertises: vec![],
        avatar_updated_at: None,
    };
    let password = p.string("password");
    let mut errors = candidate.validate(&state.db).await?;
    errors.extend(validate_password(
        password.as_deref(),
        p.string("password_confirmation").as_deref(),
    ));
    check(errors)?;

    let digest = hash_password(password.as_deref().unwrap_or_default()).await?;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO users (name, email, password_digest) VALUES ($1, $2, $3) RETURNING id",
    )
    .bind(&candidate.name)
    .bind(&candidate.email)
    .bind(&digest)
    .fetch_one(&state.db)
    .await?;

    let user = User::find(&state.db, id).await?;
    let body = serializers::me(&state.db, &user).await?;
    Ok((auth::sign_in(&state, id), (StatusCode::CREATED, Json(body))))
}

/// PATCH /api/v1/password  { current_password, password, password_confirmation }
pub async fn change_password(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    params: Params,
) -> AppResult<Json<Value>> {
    let current = params.string("current_password").unwrap_or_default();
    if !verify_password(&current, &user.password_digest).await {
        return Err(AppError::unprocessable("Current password is incorrect"));
    }
    set_password(&state, &user, &params).await?;
    Ok(Json(json!({ "message": "Password updated" })))
}

/// POST /api/v1/password_reset  { email }
/// Always answers the same way to avoid email enumeration.
pub async fn request_reset(
    State(state): State<AppState>,
    params: Params,
) -> AppResult<Json<Value>> {
    let email = params.string("email").unwrap_or_default();
    if let Some(user) = User::find_by_email(&state.db, &email).await? {
        let mut bytes = [0u8; 32];
        rand::rng().fill_bytes(&mut bytes);
        let token = base64::engine::general_purpose::URL_SAFE_NO_PAD.encode(bytes);
        sqlx::query(
            "UPDATE users SET reset_password_token = $2, reset_password_sent_at = now(), \
             updated_at = now() WHERE id = $1",
        )
        .bind(user.id)
        .bind(token_digest(&token))
        .execute(&state.db)
        .await?;
        mailer::send_password_reset(&state, &user, &token);
    }
    Ok(Json(
        json!({ "message": "If that email exists, a reset link has been sent" }),
    ))
}

/// PATCH /api/v1/password_reset  { token, password, password_confirmation }
pub async fn reset_password(
    State(state): State<AppState>,
    params: Params,
) -> AppResult<Json<Value>> {
    let token = params.string("token").unwrap_or_default();
    let user: Option<User> = if token.is_empty() {
        None
    } else {
        sqlx::query_as(&format!(
            "SELECT {} FROM users WHERE reset_password_token = $1 \
             AND reset_password_sent_at > now() - make_interval(hours => $2::int)",
            models::USER_COLUMNS
        ))
        .bind(token_digest(&token))
        .bind(RESET_TOKEN_HOURS as i32)
        .fetch_optional(&state.db)
        .await?
    };
    let Some(user) = user else {
        return Err(AppError::unprocessable("Token is invalid or has expired"));
    };
    set_password(&state, &user, &params).await?;
    sqlx::query(
        "UPDATE users SET reset_password_token = NULL, reset_password_sent_at = NULL WHERE id = $1",
    )
    .bind(user.id)
    .execute(&state.db)
    .await?;
    Ok(Json(json!({ "message": "Password has been reset" })))
}

async fn set_password(state: &AppState, user: &User, params: &Params) -> AppResult<()> {
    let password = params.string("password");
    check(validate_password(
        password.as_deref(),
        params.string("password_confirmation").as_deref(),
    ))?;
    let digest = hash_password(password.as_deref().unwrap_or_default()).await?;
    sqlx::query("UPDATE users SET password_digest = $2, updated_at = now() WHERE id = $1")
        .bind(user.id)
        .bind(digest)
        .execute(&state.db)
        .await?;
    Ok(())
}

fn token_digest(token: &str) -> String {
    Sha256::digest(token.as_bytes())
        .iter()
        .map(|b| format!("{b:02x}"))
        .collect()
}
