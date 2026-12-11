//! The signed-in user's own account: profile, location, avatar, GDPR delete.

use axum::{
    Json,
    body::Body,
    extract::{FromRequest, Multipart, Path, Request, State},
    http::{StatusCode, header},
    response::{IntoResponse, Response},
};
use serde_json::{Value, json};

use crate::{
    AppState,
    auth::{self, AuthUser},
    error::{AppError, AppResult, check},
    models::User,
    params::Params,
    serializers,
};

pub const MAX_AVATAR_BYTES: usize = 5 * 1024 * 1024;
const AVATAR_TYPES: &[&str] = &["image/jpeg", "image/png", "image/webp", "image/gif"];

/// GET /api/v1/me
pub async fn show(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> AppResult<Json<Value>> {
    Ok(Json(serializers::me(&state.db, &user).await?))
}

/// DELETE /api/v1/me — GDPR: delete the account and all personal data.
/// An organization the user owned is deleted too once it has no members left.
pub async fn destroy(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> AppResult<impl IntoResponse> {
    let owned = user.owned_organization(&state.db).await?;
    let mut tx = state.db.begin().await?;
    sqlx::query("DELETE FROM users WHERE id = $1")
        .bind(user.id)
        .execute(&mut *tx)
        .await?;
    if let Some(org) = owned {
        sqlx::query(
            "DELETE FROM organizations WHERE id = $1 \
             AND NOT EXISTS (SELECT 1 FROM memberships WHERE organization_id = $1)",
        )
        .bind(org.id)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;
    Ok((
        auth::sign_out(&state),
        Json(json!({ "message": "Your account and personal data have been permanently deleted." })),
    ))
}

/// PATCH /api/v1/me/update_location — location, bio, visibility and tags.
pub async fn update_location(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    p: Params,
) -> AppResult<Json<Value>> {
    if p.has("current_city") {
        user.current_city = p.string("current_city");
    }
    if p.has("current_country") {
        user.current_country = p.string("current_country");
    }
    if p.has("latitude") {
        user.latitude = p.float("latitude");
    }
    if p.has("longitude") {
        user.longitude = p.float("longitude");
    }
    if p.has("map_visibility") {
        user.map_visibility = p.string("map_visibility").unwrap_or_default();
    }
    if p.has("bio") {
        user.bio = p.string("bio");
    }
    if p.has("languages") {
        user.languages = p.str_array("languages");
    }
    if p.has("expertises") {
        user.expertises = p.str_array("expertises");
    }
    check(user.validate(&state.db).await?)?;

    sqlx::query(
        "UPDATE users SET current_city = $2, current_country = $3, latitude = $4::numeric, \
         longitude = $5::numeric, map_visibility = $6, bio = $7, languages = $8, expertises = $9, \
         updated_at = now() WHERE id = $1",
    )
    .bind(user.id)
    .bind(&user.current_city)
    .bind(&user.current_country)
    .bind(user.latitude)
    .bind(user.longitude)
    .bind(&user.map_visibility)
    .bind(&user.bio)
    .bind(&user.languages)
    .bind(&user.expertises)
    .execute(&state.db)
    .await?;

    Ok(Json(json!({
        "latitude": user.latitude.unwrap_or(0.0),
        "longitude": user.longitude.unwrap_or(0.0),
        "current_city": user.current_city,
        "current_country": user.current_country,
        "map_visibility": user.map_visibility,
        "bio": user.bio,
        "languages": user.languages,
        "expertises": user.expertises,
    })))
}

/// PATCH /api/v1/me/update_profile — JSON `{ name }` or multipart with `name` and/or `avatar`.
pub async fn update_profile(
    State(state): State<AppState>,
    AuthUser(mut user): AuthUser,
    req: Request,
) -> AppResult<Json<Value>> {
    let is_multipart = req
        .headers()
        .get(header::CONTENT_TYPE)
        .and_then(|v| v.to_str().ok())
        .is_some_and(|v| v.starts_with("multipart/form-data"));

    let mut avatar: Option<(String, Vec<u8>)> = None;
    if is_multipart {
        let mut form = Multipart::from_request(req, &state)
            .await
            .map_err(|_| AppError::bad_request("Invalid multipart body"))?;
        while let Some(field) = form
            .next_field()
            .await
            .map_err(|_| AppError::invalid("Avatar is too large (maximum is 5 MB)"))?
        {
            match field.name() {
                Some("name") => user.name = field.text().await.unwrap_or_default(),
                Some("avatar") => {
                    let content_type = field.content_type().unwrap_or_default().to_string();
                    let data = field
                        .bytes()
                        .await
                        .map_err(|_| AppError::invalid("Avatar is too large (maximum is 5 MB)"))?;
                    avatar = Some((content_type, data.to_vec()));
                }
                _ => {}
            }
        }
    } else {
        let p = Params::from_request(req, &state).await?;
        if p.has("name") {
            user.name = p.string("name").unwrap_or_default();
        }
    }

    let mut errors = user.validate(&state.db).await?;
    if let Some((content_type, data)) = &avatar {
        if !AVATAR_TYPES.contains(&content_type.as_str()) {
            errors.push("Avatar must be a JPEG, PNG, WebP or GIF image".into());
        }
        if data.len() > MAX_AVATAR_BYTES {
            errors.push("Avatar is too large (maximum is 5 MB)".into());
        }
    }
    check(errors)?;

    let mut tx = state.db.begin().await?;
    sqlx::query("UPDATE users SET name = $2, updated_at = now() WHERE id = $1")
        .bind(user.id)
        .bind(&user.name)
        .execute(&mut *tx)
        .await?;
    if let Some((content_type, data)) = avatar {
        sqlx::query(
            "INSERT INTO user_avatars (user_id, content_type, data) VALUES ($1, $2, $3) \
             ON CONFLICT (user_id) DO UPDATE \
             SET content_type = EXCLUDED.content_type, data = EXCLUDED.data, updated_at = now()",
        )
        .bind(user.id)
        .bind(content_type)
        .bind(data)
        .execute(&mut *tx)
        .await?;
    }
    tx.commit().await?;

    let user = User::find(&state.db, user.id).await?;
    Ok(Json(serializers::me(&state.db, &user).await?))
}

/// DELETE /api/v1/me/avatar
pub async fn destroy_avatar(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
) -> AppResult<Json<Value>> {
    sqlx::query("DELETE FROM user_avatars WHERE user_id = $1")
        .bind(user.id)
        .execute(&state.db)
        .await?;
    Ok(Json(json!({ "avatar_url": null })))
}

/// GET /api/v1/avatars/:user_id — serves the stored image (signed-in users only).
pub async fn avatar(
    State(state): State<AppState>,
    _: AuthUser,
    Path(user_id): Path<i64>,
) -> AppResult<Response> {
    let row: Option<(String, Vec<u8>)> =
        sqlx::query_as("SELECT content_type, data FROM user_avatars WHERE user_id = $1")
            .bind(user_id)
            .fetch_optional(&state.db)
            .await?;
    let (content_type, data) = row.ok_or(AppError::NotFound)?;
    Ok((
        StatusCode::OK,
        [
            (header::CONTENT_TYPE, content_type),
            // URLs carry ?v=<updated_at>, so a long private cache is safe.
            (
                header::CACHE_CONTROL,
                "private, max-age=31536000, immutable".to_string(),
            ),
            (header::X_CONTENT_TYPE_OPTIONS, "nosniff".to_string()),
        ],
        Body::from(data),
    )
        .into_response())
}
