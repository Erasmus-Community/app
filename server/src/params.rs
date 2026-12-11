//! Lenient request-parameter access, modelled on Rails `params`.
//!
//! The React forms send a mix of strings, numbers and nulls, and updates only
//! touch the keys that are present — so handlers read a JSON object through
//! these helpers instead of strict serde structs.

use std::collections::HashMap;

use axum::{
    body::Bytes,
    extract::{FromRequest, Request},
};
use chrono::NaiveDate;
use serde_json::{Map, Value};

use crate::error::AppError;

#[derive(Debug, Default, Clone)]
pub struct Params(pub Map<String, Value>);

impl Params {
    /// The object under `key` if the client nested it (`{ project: {...} }`),
    /// otherwise the top-level object (like Rails `wrap_parameters`).
    pub fn scoped(&self, key: &str) -> Params {
        match self.0.get(key) {
            Some(Value::Object(inner)) => Params(inner.clone()),
            _ => self.clone(),
        }
    }

    pub fn has(&self, key: &str) -> bool {
        self.0.contains_key(key)
    }

    /// String value; numbers and booleans are stringified, null/absent is None.
    pub fn string(&self, key: &str) -> Option<String> {
        match self.0.get(key)? {
            Value::String(s) => Some(s.clone()),
            Value::Number(n) => Some(n.to_string()),
            Value::Bool(b) => Some(b.to_string()),
            _ => None,
        }
    }

    /// Like `string`, but an empty string becomes None (Rails casts "" to nil
    /// for non-string columns and the UI uses "" for "not set").
    pub fn opt_string(&self, key: &str) -> Option<String> {
        self.string(key).filter(|s| !s.is_empty())
    }

    /// Stripped string, None when blank (Rails `.to_s.strip.presence`).
    pub fn presence(&self, key: &str) -> Option<String> {
        self.string(key)
            .map(|s| s.trim().to_string())
            .filter(|s| !s.is_empty())
    }

    pub fn float(&self, key: &str) -> Option<f64> {
        match self.0.get(key)? {
            Value::Number(n) => n.as_f64(),
            Value::String(s) => s.trim().parse().ok(),
            _ => None,
        }
        .filter(|f: &f64| f.is_finite())
    }

    /// Ok(None) for null/blank, Err(()) when present but not an integer.
    pub fn int(&self, key: &str) -> Result<Option<i64>, ()> {
        match self.0.get(key) {
            None | Some(Value::Null) => Ok(None),
            Some(Value::Number(n)) => match n.as_i64() {
                Some(i) => Ok(Some(i)),
                None => n
                    .as_f64()
                    .filter(|f| f.fract() == 0.0 && f.abs() < i32::MAX as f64)
                    .map(|f| Some(f as i64))
                    .ok_or(()),
            },
            Some(Value::String(s)) if s.trim().is_empty() => Ok(None),
            Some(Value::String(s)) => s.trim().parse().map(Some).map_err(|_| ()),
            Some(_) => Err(()),
        }
    }

    pub fn id(&self, key: &str) -> Option<i64> {
        self.int(key).ok().flatten()
    }

    /// ISO date; anything unparseable becomes None (as in Rails).
    pub fn date(&self, key: &str) -> Option<NaiveDate> {
        self.string(key)
            .and_then(|s| NaiveDate::parse_from_str(s.trim(), "%Y-%m-%d").ok())
    }

    pub fn str_array(&self, key: &str) -> Vec<String> {
        match self.0.get(key) {
            Some(Value::Array(items)) => items
                .iter()
                .filter_map(|v| match v {
                    Value::String(s) => Some(s.clone()),
                    Value::Number(n) => Some(n.to_string()),
                    _ => None,
                })
                .collect(),
            _ => Vec::new(),
        }
    }
}

/// Extracts a JSON object body. An empty body (e.g. `PATCH .../accept`) is an
/// empty Params rather than an error.
impl<S: Send + Sync> FromRequest<S> for Params {
    type Rejection = AppError;

    async fn from_request(req: Request, state: &S) -> Result<Self, Self::Rejection> {
        let bytes = Bytes::from_request(req, state)
            .await
            .map_err(|_| AppError::bad_request("Could not read request body"))?;
        if bytes.iter().all(|b| b.is_ascii_whitespace()) {
            return Ok(Params::default());
        }
        match serde_json::from_slice::<Value>(&bytes) {
            Ok(Value::Object(map)) => Ok(Params(map)),
            Ok(_) => Ok(Params::default()),
            Err(_) => Err(AppError::bad_request("Request body must be JSON")),
        }
    }
}

/// Query-string helpers: Rails `params[:x].present?`.
pub trait QueryExt {
    fn present(&self, key: &str) -> Option<&str>;
}

impl QueryExt for HashMap<String, String> {
    fn present(&self, key: &str) -> Option<&str> {
        self.get(key).map(|s| s.trim()).filter(|s| !s.is_empty())
    }
}

/// Escape `%`, `_` and `\` for use inside an ILIKE pattern.
pub fn like_pattern(value: &str) -> String {
    let mut escaped = String::with_capacity(value.len() + 2);
    escaped.push('%');
    for c in value.trim().chars() {
        if matches!(c, '%' | '_' | '\\') {
            escaped.push('\\');
        }
        escaped.push(c);
    }
    escaped.push('%');
    escaped
}
