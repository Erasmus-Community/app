use axum::{
    Json,
    http::StatusCode,
    response::{IntoResponse, Response},
};
use serde_json::{Value, json};

pub type AppResult<T> = Result<T, AppError>;

/// Every error an API handler can return. The JSON shapes match what the
/// React client expects: `{ "error": "..." }` or `{ "errors": ["..."] }`.
#[derive(Debug)]
pub enum AppError {
    NotFound,
    /// `{ "error": msg }` with the given status.
    Message(StatusCode, String),
    /// Arbitrary JSON body with the given status.
    Json(StatusCode, Value),
    /// 422 `{ "errors": [...] }` — validation failures.
    Invalid(Vec<String>),
    Internal(anyhow::Error),
}

impl AppError {
    pub fn unauthorized(msg: &str) -> Self {
        Self::Message(StatusCode::UNAUTHORIZED, msg.into())
    }
    pub fn forbidden(msg: &str) -> Self {
        Self::Message(StatusCode::FORBIDDEN, msg.into())
    }
    pub fn unprocessable(msg: &str) -> Self {
        Self::Message(StatusCode::UNPROCESSABLE_ENTITY, msg.into())
    }
    pub fn bad_request(msg: &str) -> Self {
        Self::Message(StatusCode::BAD_REQUEST, msg.into())
    }
    pub fn invalid(msg: &str) -> Self {
        Self::Invalid(vec![msg.into()])
    }
}

/// Return `Err(AppError::Invalid)` when a validation produced messages.
pub fn check(errors: Vec<String>) -> AppResult<()> {
    if errors.is_empty() {
        Ok(())
    } else {
        Err(AppError::Invalid(errors))
    }
}

impl IntoResponse for AppError {
    fn into_response(self) -> Response {
        match self {
            AppError::NotFound => {
                (StatusCode::NOT_FOUND, Json(json!({ "error": "Not found" }))).into_response()
            }
            AppError::Message(status, msg) => {
                (status, Json(json!({ "error": msg }))).into_response()
            }
            AppError::Json(status, body) => (status, Json(body)).into_response(),
            AppError::Invalid(errors) => (
                StatusCode::UNPROCESSABLE_ENTITY,
                Json(json!({ "errors": errors })),
            )
                .into_response(),
            AppError::Internal(err) => {
                tracing::error!("internal error: {err:#}");
                (
                    StatusCode::INTERNAL_SERVER_ERROR,
                    Json(json!({ "error": "Internal server error" })),
                )
                    .into_response()
            }
        }
    }
}

impl From<sqlx::Error> for AppError {
    fn from(err: sqlx::Error) -> Self {
        match &err {
            sqlx::Error::RowNotFound => AppError::NotFound,
            // Safety net for races that slip past the model validations.
            sqlx::Error::Database(db) if db.is_unique_violation() => {
                AppError::invalid("This record already exists")
            }
            _ => AppError::Internal(err.into()),
        }
    }
}

impl From<anyhow::Error> for AppError {
    fn from(err: anyhow::Error) -> Self {
        AppError::Internal(err)
    }
}
