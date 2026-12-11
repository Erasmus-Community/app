//! Cookie session + the request guards that replace the Rails before_actions.
//!
//! The session is an encrypted, HttpOnly cookie holding the user id
//! (equivalent to Rails' encrypted cookie store with `session[:user_id]`).

use axum::{extract::FromRequestParts, http::request::Parts};
use axum_extra::extract::{
    PrivateCookieJar,
    cookie::{Cookie, Key, SameSite},
};
use serde_json::json;

use crate::{
    AppState,
    error::{AppError, AppResult},
    models::User,
};

pub const SESSION_COOKIE: &str = "erasmus_session";

/// Jar that signs the user in (replaces any previous session).
pub fn sign_in(state: &AppState, user_id: i64) -> PrivateCookieJar {
    let cookie = Cookie::build((SESSION_COOKIE, user_id.to_string()))
        .path("/")
        .http_only(true)
        .same_site(SameSite::Lax)
        .secure(state.config.secure_cookies)
        .build();
    PrivateCookieJar::new(state.key.clone()).add(cookie)
}

pub fn sign_out(state: &AppState) -> PrivateCookieJar {
    // A fresh jar has no "original" cookie to remove, so emit an expired one explicitly.
    let mut cookie = Cookie::build((SESSION_COOKIE, ""))
        .path("/")
        .http_only(true)
        .build();
    cookie.make_removal();
    PrivateCookieJar::new(state.key.clone()).add(cookie)
}

fn session_user_id(parts: &Parts, key: &Key) -> Option<i64> {
    PrivateCookieJar::from_headers(&parts.headers, key.clone())
        .get(SESSION_COOKIE)
        .and_then(|c| c.value().parse().ok())
}

/// The signed-in user, if any (public endpoints such as the alumni map).
pub struct MaybeUser(pub Option<User>);

impl FromRequestParts<AppState> for MaybeUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> AppResult<Self> {
        if let Some(user) = parts.extensions.get::<User>() {
            return Ok(MaybeUser(Some(user.clone())));
        }
        let Some(id) = session_user_id(parts, &state.key) else {
            return Ok(MaybeUser(None));
        };
        let user = User::find_opt(&state.db, id).await?;
        if let Some(u) = &user {
            parts.extensions.insert(u.clone());
        }
        Ok(MaybeUser(user))
    }
}

/// `require_login`: 401 unless signed in. No organization check.
pub struct AuthUser(pub User);

impl FromRequestParts<AppState> for AuthUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> AppResult<Self> {
        match MaybeUser::from_request_parts(parts, state).await?.0 {
            Some(user) => Ok(AuthUser(user)),
            None => Err(AppError::unauthorized("Not signed in")),
        }
    }
}

/// `require_login` + `require_approved_organization`: the user is an admin, or
/// belongs (as owner or participant) to at least one approved organization.
pub struct ApprovedUser(pub User);

impl FromRequestParts<AppState> for ApprovedUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> AppResult<Self> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
        if user.admin {
            return Ok(ApprovedUser(user));
        }
        let approved: bool = sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM memberships m \
             JOIN organizations o ON o.id = m.organization_id \
             WHERE m.user_id = $1 AND o.status = 'approved')",
        )
        .bind(user.id)
        .fetch_one(&state.db)
        .await?;
        if approved {
            return Ok(ApprovedUser(user));
        }
        match user.owned_organization(&state.db).await? {
            Some(org) => Err(AppError::Json(
                axum::http::StatusCode::FORBIDDEN,
                json!({ "error": "Organization not approved yet", "status": org.status }),
            )),
            None => Err(AppError::forbidden(
                "No organization linked to your account",
            )),
        }
    }
}

/// Platform admins only (login required first).
pub struct AdminUser;

impl FromRequestParts<AppState> for AdminUser {
    type Rejection = AppError;

    async fn from_request_parts(parts: &mut Parts, state: &AppState) -> AppResult<Self> {
        let AuthUser(user) = AuthUser::from_request_parts(parts, state).await?;
        if user.admin {
            Ok(AdminUser)
        } else {
            Err(AppError::forbidden("Forbidden"))
        }
    }
}
