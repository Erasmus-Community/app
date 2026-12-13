//! Row types, shared queries and validations (the former ActiveRecord models).

use std::{collections::HashMap, sync::LazyLock};

use chrono::{DateTime, NaiveDate, Utc};
use regex::Regex;
use serde::Serialize;
use sqlx::{FromRow, PgExecutor, PgPool};

use crate::error::{AppError, AppResult};

pub const KEY_ACTIONS: &[&str] = &["KA1", "KA2", "KA3"];
pub const PROJECT_TYPES: &[&str] = &[
    "youth_exchange",
    "training_course",
    "job_shadowing",
    "strategic_partnership",
    "other",
];
pub const RECRUITMENT_STATUSES: &[&str] = &["closed", "open", "urgent", "full"];
pub const RECRUITING_STATUSES: &[&str] = &["open", "urgent"];
pub const MAP_VISIBILITIES: &[&str] = &["everyone", "connections"];
pub const EXPERTISES: &[&str] = &[
    "youth",
    "sport",
    "digital",
    "inclusion",
    "environment",
    "culture",
    "education",
    "health",
    "entrepreneurship",
    "rural",
];

/// Erasmus+ priority areas used to categorize organizations and projects.
pub const CATEGORIES: &[&str] = &[
    "inclusion",
    "green",
    "digital",
    "participation",
    "health_sport",
    "culture",
    "employability",
    "education",
];

/// Grant application lifecycle: preparing → submitted → approved | rejected.
pub const FUNDING_STATUSES: &[&str] = &["preparing", "submitted", "approved", "rejected"];

/// Checklist the host ticks off before submitting the application.
pub const SUBMISSION_STEPS: &[&str] = &[
    "concept",
    "mandates",
    "budget",
    "timetable",
    "form",
    "declaration",
];

/// "Categories contains unknown values: x, y" when any value is outside `CATEGORIES`.
pub fn unknown_categories(categories: &[String]) -> Option<String> {
    let unknown: Vec<&str> = categories
        .iter()
        .map(String::as_str)
        .filter(|c| !CATEGORIES.contains(c))
        .collect();
    (!unknown.is_empty())
        .then(|| format!("Categories contains unknown values: {}", unknown.join(", ")))
}

static EMAIL_RE: LazyLock<Regex> = LazyLock::new(|| {
    Regex::new(
        r"^[a-zA-Z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?(?:\.[a-zA-Z0-9](?:[a-zA-Z0-9-]{0,61}[a-zA-Z0-9])?)*$",
    )
    .unwrap()
});

fn wrong_length(attr: &str, value: &Option<String>) -> Option<String> {
    match value {
        Some(v) if !v.is_empty() && v.chars().count() != 2 => Some(format!(
            "{attr} is the wrong length (should be 2 characters)"
        )),
        _ => None,
    }
}

// ── Users ──────────────────────────────────────────────────────────────────

pub const USER_COLUMNS: &str = "users.id, users.name, users.email, users.password_digest, \
    users.admin, users.bio, users.current_city, users.current_country, \
    users.latitude::float8 AS latitude, users.longitude::float8 AS longitude, \
    users.map_visibility, users.languages, users.expertises, \
    (SELECT a.updated_at FROM user_avatars a WHERE a.user_id = users.id) AS avatar_updated_at";

#[derive(Debug, Clone, FromRow)]
pub struct User {
    pub id: i64,
    pub name: String,
    pub email: String,
    pub password_digest: String,
    pub admin: bool,
    pub bio: Option<String>,
    pub current_city: Option<String>,
    pub current_country: Option<String>,
    pub latitude: Option<f64>,
    pub longitude: Option<f64>,
    pub map_visibility: String,
    pub languages: Vec<String>,
    pub expertises: Vec<String>,
    pub avatar_updated_at: Option<DateTime<Utc>>,
}

impl User {
    pub async fn find_opt(db: &PgPool, id: i64) -> sqlx::Result<Option<User>> {
        sqlx::query_as(&format!("SELECT {USER_COLUMNS} FROM users WHERE id = $1"))
            .bind(id)
            .fetch_optional(db)
            .await
    }

    pub async fn find(db: &PgPool, id: i64) -> AppResult<User> {
        Self::find_opt(db, id).await?.ok_or(AppError::NotFound)
    }

    pub async fn find_by_email(db: &PgPool, email: &str) -> sqlx::Result<Option<User>> {
        sqlx::query_as(&format!(
            "SELECT {USER_COLUMNS} FROM users WHERE lower(email) = lower($1)"
        ))
        .bind(email.trim())
        .fetch_optional(db)
        .await
    }

    pub fn has_location(&self) -> bool {
        self.latitude.is_some() && self.longitude.is_some()
    }

    pub fn avatar_url(&self) -> Option<String> {
        self.avatar_updated_at
            .map(|t| format!("/api/v1/avatars/{}?v={}", self.id, t.timestamp()))
    }

    /// The organization this user owns (role "owner"), if any.
    pub async fn owned_organization(&self, db: &PgPool) -> sqlx::Result<Option<Organization>> {
        sqlx::query_as(&format!(
            "SELECT {ORG_COLUMNS} FROM organizations o \
             JOIN memberships m ON m.organization_id = o.id \
             WHERE m.user_id = $1 AND m.role = 'owner' ORDER BY m.id LIMIT 1"
        ))
        .bind(self.id)
        .fetch_optional(db)
        .await
    }

    pub async fn is_owner(&self, db: &PgPool) -> sqlx::Result<bool> {
        sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id = $1 AND role = 'owner')",
        )
        .bind(self.id)
        .fetch_one(db)
        .await
    }

    pub async fn owner_of(&self, db: &PgPool, org_id: i64) -> sqlx::Result<bool> {
        sqlx::query_scalar(
            "SELECT EXISTS(SELECT 1 FROM memberships \
             WHERE user_id = $1 AND organization_id = $2 AND role = 'owner')",
        )
        .bind(self.id)
        .bind(org_id)
        .fetch_one(db)
        .await
    }

    /// Profile validations (everything except the password).
    pub async fn validate(&self, db: &PgPool) -> AppResult<Vec<String>> {
        let mut errors = Vec::new();
        if self.name.trim().is_empty() {
            errors.push("Name can't be blank".into());
        }
        if self.email.trim().is_empty() {
            errors.push("Email can't be blank".into());
        } else if !EMAIL_RE.is_match(&self.email) {
            errors.push("Email is invalid".into());
        } else {
            let taken: bool = sqlx::query_scalar(
                "SELECT EXISTS(SELECT 1 FROM users WHERE lower(email) = lower($1) AND id <> $2)",
            )
            .bind(&self.email)
            .bind(self.id)
            .fetch_one(db)
            .await?;
            if taken {
                errors.push("Email has already been taken".into());
            }
        }
        if !MAP_VISIBILITIES.contains(&self.map_visibility.as_str()) {
            errors.push("Map visibility is not included in the list".into());
        }
        errors.extend(wrong_length("Current country", &self.current_country));
        Ok(errors)
    }
}

/// `has_secure_password` rules for a new password.
pub fn validate_password(password: Option<&str>, confirmation: Option<&str>) -> Vec<String> {
    let mut errors = Vec::new();
    match password {
        None | Some("") => errors.push("Password can't be blank".into()),
        Some(p) => {
            if p.chars().count() < 8 {
                errors.push("Password is too short (minimum is 8 characters)".into());
            }
            if p.len() > 72 {
                errors.push("Password is too long (maximum is 72 bytes)".into());
            }
            if let Some(c) = confirmation
                && c != p
            {
                errors.push("Password confirmation doesn't match Password".into());
            }
        }
    }
    errors
}

pub async fn hash_password(password: &str) -> anyhow::Result<String> {
    let password = password.to_owned();
    Ok(tokio::task::spawn_blocking(move || bcrypt::hash(password, bcrypt::DEFAULT_COST)).await??)
}

pub async fn verify_password(password: &str, digest: &str) -> bool {
    let (password, digest) = (password.to_owned(), digest.to_owned());
    tokio::task::spawn_blocking(move || bcrypt::verify(password, &digest).unwrap_or(false))
        .await
        .unwrap_or(false)
}

// ── Organizations ──────────────────────────────────────────────────────────

pub const ORG_COLUMNS: &str = "o.id, o.name, o.country, o.oid, o.website, o.description, \
    o.status, o.key_actions, o.expertises, o.languages, o.categories";

#[derive(Debug, Clone, FromRow)]
pub struct Organization {
    pub id: i64,
    pub name: String,
    pub country: String,
    pub oid: Option<String>,
    pub website: Option<String>,
    pub description: Option<String>,
    pub status: String,
    pub key_actions: Vec<String>,
    pub expertises: Vec<String>,
    pub languages: Vec<String>,
    pub categories: Vec<String>,
}

/// Compact `{ id, name, country }` reference used across listings.
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct OrgRef {
    pub id: i64,
    pub name: String,
    pub country: String,
}

impl Organization {
    pub async fn find(db: &PgPool, id: i64) -> AppResult<Organization> {
        sqlx::query_as(&format!(
            "SELECT {ORG_COLUMNS} FROM organizations o WHERE o.id = $1"
        ))
        .bind(id)
        .fetch_optional(db)
        .await?
        .ok_or(AppError::NotFound)
    }

    pub async fn find_many(db: &PgPool, ids: &[i64]) -> sqlx::Result<HashMap<i64, Organization>> {
        let rows: Vec<Organization> = sqlx::query_as(&format!(
            "SELECT {ORG_COLUMNS} FROM organizations o WHERE o.id = ANY($1)"
        ))
        .bind(ids)
        .fetch_all(db)
        .await?;
        Ok(rows.into_iter().map(|o| (o.id, o)).collect())
    }

    pub fn approved(&self) -> bool {
        self.status == "approved"
    }

    pub fn validate(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if self.name.trim().is_empty() {
            errors.push("Name can't be blank".into());
        }
        if self.country.trim().is_empty() {
            errors.push("Country can't be blank".into());
        } else if self.country.chars().count() != 2 {
            errors.push("Country is the wrong length (should be 2 characters)".into());
        }
        let unknown: Vec<&str> = self
            .key_actions
            .iter()
            .map(String::as_str)
            .filter(|k| !KEY_ACTIONS.contains(k))
            .collect();
        if !unknown.is_empty() {
            errors.push(format!(
                "Key actions contains unknown values: {}",
                unknown.join(", ")
            ));
        }
        errors.extend(unknown_categories(&self.categories));
        errors
    }

    pub async fn members(&self, db: &PgPool) -> sqlx::Result<Vec<MemberRef>> {
        sqlx::query_as(
            "SELECT u.id, u.name, u.email FROM users u \
             JOIN memberships m ON m.user_id = u.id \
             WHERE m.organization_id = $1 ORDER BY m.id",
        )
        .bind(self.id)
        .fetch_all(db)
        .await
    }
}

#[derive(Debug, Clone, Serialize, FromRow)]
pub struct MemberRef {
    pub id: i64,
    pub name: String,
    pub email: String,
}

/// "owned organization, else first organization" for many users at once.
pub async fn primary_orgs(db: &PgPool, user_ids: &[i64]) -> sqlx::Result<HashMap<i64, OrgRef>> {
    #[derive(FromRow)]
    struct Row {
        user_id: i64,
        id: i64,
        name: String,
        country: String,
    }
    let rows: Vec<Row> = sqlx::query_as(
        "SELECT DISTINCT ON (m.user_id) m.user_id, o.id, o.name, o.country \
         FROM memberships m JOIN organizations o ON o.id = m.organization_id \
         WHERE m.user_id = ANY($1) \
         ORDER BY m.user_id, (m.role = 'owner') DESC, o.id",
    )
    .bind(user_ids)
    .fetch_all(db)
    .await?;
    Ok(rows
        .into_iter()
        .map(|r| {
            (
                r.user_id,
                OrgRef {
                    id: r.id,
                    name: r.name,
                    country: r.country,
                },
            )
        })
        .collect())
}

// ── Projects ───────────────────────────────────────────────────────────────

pub const PROJECT_SELECT: &str = "SELECT p.id, p.organization_id, p.title, p.project_type, \
    p.key_action, p.venue_country, p.starts_on, p.ends_on, p.description, \
    p.recruitment_status, p.spots, p.objectives, p.categories, p.concluded_at, \
    p.funding_status, p.submission_deadline, p.application_url, p.application_reference, \
    p.submission_steps_done, p.submitted_at, p.decided_at, p.grant_amount, p.decision_note, \
    (SELECT count(*) FROM project_partners x WHERE x.project_id = p.id AND x.status = 'confirmed') \
      AS confirmed_partners_count, \
    (SELECT count(*) FROM project_participants pp WHERE pp.project_id = p.id) AS participants_count, \
    o.name AS org_name, o.country AS org_country \
    FROM projects p JOIN organizations o ON o.id = p.organization_id";

#[derive(Debug, Clone, FromRow)]
pub struct Project {
    pub id: i64,
    pub organization_id: i64,
    pub title: String,
    pub project_type: String,
    pub key_action: String,
    pub venue_country: Option<String>,
    pub starts_on: Option<NaiveDate>,
    pub ends_on: Option<NaiveDate>,
    pub description: Option<String>,
    pub recruitment_status: String,
    pub spots: Option<i32>,
    pub objectives: Vec<String>,
    pub categories: Vec<String>,
    pub concluded_at: Option<DateTime<Utc>>,
    pub funding_status: String,
    pub submission_deadline: Option<NaiveDate>,
    pub application_url: Option<String>,
    pub application_reference: Option<String>,
    pub submission_steps_done: Vec<String>,
    pub submitted_at: Option<DateTime<Utc>>,
    pub decided_at: Option<DateTime<Utc>>,
    pub grant_amount: Option<i32>,
    pub decision_note: Option<String>,
    pub confirmed_partners_count: i64,
    pub participants_count: i64,
    pub org_name: String,
    pub org_country: String,
}

impl Project {
    pub async fn find(db: &PgPool, id: i64) -> AppResult<Project> {
        sqlx::query_as(&format!("{PROJECT_SELECT} WHERE p.id = $1"))
            .bind(id)
            .fetch_optional(db)
            .await?
            .ok_or(AppError::NotFound)
    }

    /// Approved by the National Agency: has budget and can run.
    pub fn funded(&self) -> bool {
        self.funding_status == "approved"
    }

    /// Steps of `SUBMISSION_STEPS` not ticked off yet.
    pub fn missing_steps(&self) -> Vec<&'static str> {
        SUBMISSION_STEPS
            .iter()
            .copied()
            .filter(|s| !self.submission_steps_done.iter().any(|d| d == s))
            .collect()
    }

    pub fn recruiting(&self) -> bool {
        RECRUITING_STATUSES.contains(&self.recruitment_status.as_str())
    }

    pub fn spots_left(&self) -> Option<i64> {
        self.spots
            .map(|s| (s as i64 - self.participants_count).max(0))
    }

    /// Where the project is in its lifecycle on `today`:
    /// "draft" (no dates yet) | "upcoming" | "ongoing" | "past".
    pub fn phase(&self, today: NaiveDate) -> &'static str {
        match (self.starts_on, self.ends_on) {
            (None, None) => "draft",
            (_, Some(end)) if end < today => "past",
            (Some(start), _) if start > today => "upcoming",
            (None, Some(_)) => "upcoming",
            _ => "ongoing",
        }
    }
}

/// The writable columns of a project, validated before insert/update.
#[derive(Debug, Clone, Default)]
pub struct ProjectFields {
    pub title: String,
    pub project_type: String,
    pub key_action: String,
    pub venue_country: Option<String>,
    pub starts_on: Option<NaiveDate>,
    pub ends_on: Option<NaiveDate>,
    pub description: Option<String>,
    pub recruitment_status: String,
    pub spots: Option<i32>,
    pub objectives: Vec<String>,
    pub categories: Vec<String>,
    pub funding_status: String,
    pub submission_deadline: Option<NaiveDate>,
    pub application_url: Option<String>,
    pub application_reference: Option<String>,
    pub submission_steps_done: Vec<String>,
}

impl From<&Project> for ProjectFields {
    fn from(p: &Project) -> Self {
        ProjectFields {
            title: p.title.clone(),
            project_type: p.project_type.clone(),
            key_action: p.key_action.clone(),
            venue_country: p.venue_country.clone(),
            starts_on: p.starts_on,
            ends_on: p.ends_on,
            description: p.description.clone(),
            recruitment_status: p.recruitment_status.clone(),
            spots: p.spots,
            objectives: p.objectives.clone(),
            categories: p.categories.clone(),
            funding_status: p.funding_status.clone(),
            submission_deadline: p.submission_deadline,
            application_url: p.application_url.clone(),
            application_reference: p.application_reference.clone(),
            submission_steps_done: p.submission_steps_done.clone(),
        }
    }
}

impl ProjectFields {
    pub fn validate(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if self.title.trim().is_empty() {
            errors.push("Title can't be blank".into());
        }
        if !PROJECT_TYPES.contains(&self.project_type.as_str()) {
            errors.push("Project type is not included in the list".into());
        }
        if !KEY_ACTIONS.contains(&self.key_action.as_str()) {
            errors.push("Key action is not included in the list".into());
        }
        errors.extend(wrong_length("Venue country", &self.venue_country));
        if !RECRUITMENT_STATUSES.contains(&self.recruitment_status.as_str()) {
            errors.push("Recruitment status is not included in the list".into());
        }
        if let Some(s) = self.spots
            && s <= 0
        {
            errors.push("Spots must be greater than 0".into());
        }
        if let (Some(start), Some(end)) = (self.starts_on, self.ends_on)
            && end < start
        {
            errors.push("Ends on must be after the start date".into());
        }
        errors.extend(unknown_categories(&self.categories));
        if !FUNDING_STATUSES.contains(&self.funding_status.as_str()) {
            errors.push("Funding status is not included in the list".into());
        } else if self.funding_status != "approved"
            && RECRUITING_STATUSES.contains(&self.recruitment_status.as_str())
        {
            errors.push("Recruitment can only open once the project is approved".into());
        }
        if self
            .submission_steps_done
            .iter()
            .any(|s| !SUBMISSION_STEPS.contains(&s.as_str()))
        {
            errors.push("Submission steps contains unknown values".into());
        }
        if let Some(url) = &self.application_url
            && !(url.starts_with("http://") || url.starts_with("https://"))
        {
            errors.push("Application link must start with http:// or https://".into());
        }
        errors
    }
}

/// Participant summary shown on project cards.
#[derive(Debug, Clone, Serialize, FromRow)]
pub struct ParticipantRef {
    #[serde(skip)]
    pub project_id: i64,
    pub id: i64,
    pub name: String,
    pub email: String,
    pub current_city: Option<String>,
    pub current_country: Option<String>,
}

pub async fn participants_by_project(
    db: &PgPool,
    project_ids: &[i64],
) -> sqlx::Result<HashMap<i64, Vec<ParticipantRef>>> {
    let rows: Vec<ParticipantRef> = sqlx::query_as(
        "SELECT pp.project_id, u.id, u.name, u.email, u.current_city, u.current_country \
         FROM project_participants pp JOIN users u ON u.id = pp.user_id \
         WHERE pp.project_id = ANY($1) ORDER BY pp.id",
    )
    .bind(project_ids)
    .fetch_all(db)
    .await?;
    let mut map: HashMap<i64, Vec<ParticipantRef>> = HashMap::new();
    for r in rows {
        map.entry(r.project_id).or_default().push(r);
    }
    Ok(map)
}

/// Flip open/urgent → full once every spot is taken (`Project#close_if_full!`).
pub async fn close_if_full(db: impl PgExecutor<'_>, project_id: i64) -> sqlx::Result<()> {
    sqlx::query(
        "UPDATE projects SET recruitment_status = 'full', updated_at = now() \
         WHERE id = $1 AND spots IS NOT NULL AND recruitment_status IN ('open', 'urgent') \
         AND (SELECT count(*) FROM project_participants WHERE project_id = $1) >= spots",
    )
    .bind(project_id)
    .execute(db)
    .await?;
    Ok(())
}

// ── Partnerships ───────────────────────────────────────────────────────────

#[derive(Debug, Clone, FromRow)]
pub struct Partnership {
    pub id: i64,
    pub requester_id: i64,
    pub receiver_id: i64,
    pub status: String,
    pub message: Option<String>,
    pub created_at: DateTime<Utc>,
}

pub const PARTNERSHIP_COLUMNS: &str = "id, requester_id, receiver_id, status, message, created_at";

impl Partnership {
    pub fn other_id(&self, org_id: i64) -> i64 {
        if self.requester_id == org_id {
            self.receiver_id
        } else {
            self.requester_id
        }
    }

    pub fn direction(&self, org_id: i64) -> &'static str {
        if self.requester_id == org_id {
            "outgoing"
        } else {
            "incoming"
        }
    }

    pub async fn involving(db: &PgPool, org_id: i64) -> sqlx::Result<Vec<Partnership>> {
        sqlx::query_as(&format!(
            "SELECT {PARTNERSHIP_COLUMNS} FROM partnerships \
             WHERE requester_id = $1 OR receiver_id = $1 ORDER BY created_at DESC"
        ))
        .bind(org_id)
        .fetch_all(db)
        .await
    }

    pub async fn between(db: &PgPool, a: i64, b: i64) -> sqlx::Result<Option<Partnership>> {
        sqlx::query_as(&format!(
            "SELECT {PARTNERSHIP_COLUMNS} FROM partnerships \
             WHERE (requester_id = $1 AND receiver_id = $2) \
                OR (requester_id = $2 AND receiver_id = $1) LIMIT 1"
        ))
        .bind(a)
        .bind(b)
        .fetch_optional(db)
        .await
    }
}

// ── Project applications ───────────────────────────────────────────────────

#[derive(Debug, Clone, FromRow)]
pub struct ProjectApplication {
    pub id: i64,
    pub project_id: i64,
    pub user_id: i64,
    pub status: String,
    pub message: Option<String>,
    pub created_at: DateTime<Utc>,
}

pub const APPLICATION_COLUMNS: &str = "id, project_id, user_id, status, message, created_at";
