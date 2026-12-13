//! Feature proposals: owners of approved NGOs propose platform features,
//! other NGOs upvote them (one vote per org), admins triage the status.

use std::collections::HashMap;

use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use chrono::{DateTime, Utc};
use serde_json::{Value, json};
use sqlx::{FromRow, PgPool, Postgres, QueryBuilder};

use crate::{
    AppState,
    auth::ApprovedUser,
    error::{AppError, AppResult, check},
    models::{Organization, User},
    params::{Params, QueryExt, like_pattern},
    serializers::iso,
};

pub const AREAS: &[&str] = &[
    "projects",
    "participants",
    "partners",
    "maps",
    "dissemination",
    "reputation",
    "admin",
    "other",
];
pub const AUDIENCES: &[&str] = &["ngos", "participants", "everyone"];
pub const PRIORITIES: &[&str] = &["nice_to_have", "important", "critical"];
pub const STATUSES: &[&str] = &[
    "submitted",
    "under_review",
    "planned",
    "in_progress",
    "shipped",
    "declined",
];
const MAX_LIST_ITEMS: usize = 20;

const SELECT: &str = "SELECT f.id, f.organization_id, f.author_id, f.title, f.area, f.audience, \
    f.priority, f.problem, f.solution, f.user_stories, f.acceptance_criteria, f.status, \
    f.admin_note, f.created_at, f.updated_at, \
    o.name AS org_name, o.country AS org_country, u.name AS author_name, \
    (SELECT count(*) FROM feature_proposal_votes v WHERE v.proposal_id = f.id) AS votes_count \
    FROM feature_proposals f \
    JOIN organizations o ON o.id = f.organization_id \
    JOIN users u ON u.id = f.author_id";

#[derive(Debug, Clone, FromRow)]
struct Proposal {
    id: i64,
    organization_id: i64,
    author_id: i64,
    title: String,
    area: String,
    audience: String,
    priority: String,
    problem: String,
    solution: String,
    user_stories: Vec<String>,
    acceptance_criteria: Vec<String>,
    status: String,
    admin_note: Option<String>,
    created_at: DateTime<Utc>,
    updated_at: DateTime<Utc>,
    org_name: String,
    org_country: String,
    author_name: String,
    votes_count: i64,
}

impl Proposal {
    async fn find(db: &PgPool, id: i64) -> AppResult<Proposal> {
        sqlx::query_as(&format!("{SELECT} WHERE f.id = $1"))
            .bind(id)
            .fetch_optional(db)
            .await?
            .ok_or(AppError::NotFound)
    }

    /// Authors can still edit/withdraw until an admin picks it up.
    fn editable(&self) -> bool {
        self.status == "submitted"
    }
}

/// The writable, author-owned fields.
#[derive(Debug, Clone, Default)]
struct Fields {
    title: String,
    area: String,
    audience: String,
    priority: String,
    problem: String,
    solution: String,
    user_stories: Vec<String>,
    acceptance_criteria: Vec<String>,
}

impl From<&Proposal> for Fields {
    fn from(p: &Proposal) -> Self {
        Fields {
            title: p.title.clone(),
            area: p.area.clone(),
            audience: p.audience.clone(),
            priority: p.priority.clone(),
            problem: p.problem.clone(),
            solution: p.solution.clone(),
            user_stories: p.user_stories.clone(),
            acceptance_criteria: p.acceptance_criteria.clone(),
        }
    }
}

fn clean_list(items: Vec<String>) -> Vec<String> {
    items
        .into_iter()
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .collect()
}

impl Fields {
    fn apply(&mut self, p: &Params) {
        if p.has("title") {
            self.title = p.presence("title").unwrap_or_default();
        }
        if p.has("area") {
            self.area = p.string("area").unwrap_or_default();
        }
        if p.has("audience") {
            self.audience = p.string("audience").unwrap_or_default();
        }
        if p.has("priority") {
            self.priority = p.string("priority").unwrap_or_default();
        }
        if p.has("problem") {
            self.problem = p.presence("problem").unwrap_or_default();
        }
        if p.has("solution") {
            self.solution = p.presence("solution").unwrap_or_default();
        }
        if p.has("user_stories") {
            self.user_stories = clean_list(p.str_array("user_stories"));
        }
        if p.has("acceptance_criteria") {
            self.acceptance_criteria = clean_list(p.str_array("acceptance_criteria"));
        }
    }

    fn validate(&self) -> Vec<String> {
        let mut errors = Vec::new();
        if self.title.is_empty() {
            errors.push("Title can't be blank".into());
        } else if self.title.chars().count() > 120 {
            errors.push("Title is too long (maximum is 120 characters)".into());
        }
        if !AREAS.contains(&self.area.as_str()) {
            errors.push("Area is not included in the list".into());
        }
        if !AUDIENCES.contains(&self.audience.as_str()) {
            errors.push("Audience is not included in the list".into());
        }
        if !PRIORITIES.contains(&self.priority.as_str()) {
            errors.push("Priority is not included in the list".into());
        }
        if self.problem.is_empty() {
            errors.push("Problem can't be blank".into());
        }
        if self.solution.is_empty() {
            errors.push("Proposed solution can't be blank".into());
        }
        if self.user_stories.len() > MAX_LIST_ITEMS {
            errors.push(format!(
                "User stories can't have more than {MAX_LIST_ITEMS} items"
            ));
        }
        if self.acceptance_criteria.len() > MAX_LIST_ITEMS {
            errors.push(format!(
                "Acceptance criteria can't have more than {MAX_LIST_ITEMS} items"
            ));
        }
        errors
    }
}

/// Who is looking: the org they own (if approved) and whether they're an admin.
struct Viewer {
    org: Option<Organization>,
    admin: bool,
}

async fn viewer(state: &AppState, user: &User) -> AppResult<Viewer> {
    let org = user
        .owned_organization(&state.db)
        .await?
        .filter(Organization::approved);
    if org.is_none() && !user.admin {
        return Err(AppError::forbidden(
            "Only owners of an approved organization can view feature proposals",
        ));
    }
    Ok(Viewer {
        org,
        admin: user.admin,
    })
}

fn serialize(p: &Proposal, v: &Viewer, voted: bool) -> Value {
    let is_mine = v.org.as_ref().is_some_and(|o| o.id == p.organization_id);
    json!({
        "id": p.id,
        "title": p.title,
        "area": p.area,
        "audience": p.audience,
        "priority": p.priority,
        "problem": p.problem,
        "solution": p.solution,
        "user_stories": p.user_stories,
        "acceptance_criteria": p.acceptance_criteria,
        "status": p.status,
        "admin_note": p.admin_note,
        "created_at": iso(&p.created_at),
        "updated_at": iso(&p.updated_at),
        "organization": { "id": p.organization_id, "name": p.org_name, "country": p.org_country },
        "author": { "id": p.author_id, "name": p.author_name },
        "votes_count": p.votes_count,
        "voted": voted,
        "is_mine": is_mine,
        "can_edit": (is_mine && p.editable()) || v.admin,
        "can_vote": v.org.is_some(),
    })
}

async fn voted_ids(db: &PgPool, v: &Viewer, ids: &[i64]) -> sqlx::Result<Vec<i64>> {
    let Some(org) = &v.org else {
        return Ok(Vec::new());
    };
    sqlx::query_scalar(
        "SELECT proposal_id FROM feature_proposal_votes \
         WHERE organization_id = $1 AND proposal_id = ANY($2)",
    )
    .bind(org.id)
    .bind(ids)
    .fetch_all(db)
    .await
}

async fn respond(state: &AppState, v: &Viewer, id: i64) -> AppResult<Value> {
    let p = Proposal::find(&state.db, id).await?;
    let voted = !voted_ids(&state.db, v, &[id]).await?.is_empty();
    Ok(serialize(&p, v, voted))
}

/// GET /api/v1/feature_proposals — filters: q, area, status, mine ("true"); sort: top|new.
pub async fn index(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let v = viewer(&state, &user).await?;
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(SELECT);
    qb.push(" WHERE true");
    if let Some(s) = q.present("q") {
        let pattern = like_pattern(s);
        qb.push(" AND (f.title ILIKE ")
            .push_bind(pattern.clone())
            .push(" OR f.problem ILIKE ")
            .push_bind(pattern)
            .push(")");
    }
    if let Some(s) = q.present("area") {
        qb.push(" AND f.area = ").push_bind(s.to_string());
    }
    if let Some(s) = q.present("status") {
        qb.push(" AND f.status = ").push_bind(s.to_string());
    }
    if q.get("mine").map(String::as_str) == Some("true") {
        let org_id = v.org.as_ref().map_or(0, |o| o.id);
        qb.push(" AND f.organization_id = ").push_bind(org_id);
    }
    match q.present("sort") {
        Some("new") => qb.push(" ORDER BY f.created_at DESC"),
        _ => qb.push(" ORDER BY votes_count DESC, f.created_at DESC"),
    };
    qb.push(" LIMIT 300");
    let rows: Vec<Proposal> = qb.build_query_as().fetch_all(&state.db).await?;

    let ids: Vec<i64> = rows.iter().map(|p| p.id).collect();
    let voted = voted_ids(&state.db, &v, &ids).await?;
    Ok(Json(json!(
        rows.iter()
            .map(|p| serialize(p, &v, voted.contains(&p.id)))
            .collect::<Vec<_>>()
    )))
}

/// GET /api/v1/feature_proposals/:id
pub async fn show(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let v = viewer(&state, &user).await?;
    Ok(Json(respond(&state, &v, id).await?))
}

/// POST /api/v1/feature_proposals  { proposal: {...} } — the author's org votes for it.
pub async fn create(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    params: Params,
) -> AppResult<(StatusCode, Json<Value>)> {
    let v = viewer(&state, &user).await?;
    let Some(org) = &v.org else {
        return Err(AppError::forbidden(
            "Only organization owners can submit proposals",
        ));
    };
    let mut fields = Fields {
        audience: "ngos".into(),
        priority: "important".into(),
        ..Default::default()
    };
    fields.apply(&params.scoped("proposal"));
    check(fields.validate())?;

    let mut tx = state.db.begin().await?;
    let id: i64 = sqlx::query_scalar(
        "INSERT INTO feature_proposals (organization_id, author_id, title, area, audience, \
         priority, problem, solution, user_stories, acceptance_criteria) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) RETURNING id",
    )
    .bind(org.id)
    .bind(user.id)
    .bind(&fields.title)
    .bind(&fields.area)
    .bind(&fields.audience)
    .bind(&fields.priority)
    .bind(&fields.problem)
    .bind(&fields.solution)
    .bind(&fields.user_stories)
    .bind(&fields.acceptance_criteria)
    .fetch_one(&mut *tx)
    .await?;
    sqlx::query(
        "INSERT INTO feature_proposal_votes (proposal_id, organization_id) VALUES ($1, $2)",
    )
    .bind(id)
    .bind(org.id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;
    Ok((StatusCode::CREATED, Json(respond(&state, &v, id).await?)))
}

/// PATCH /api/v1/feature_proposals/:id  { proposal: {...} }
/// Authors edit content while "submitted"; admins may edit anything incl. status + admin_note.
pub async fn update(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
    params: Params,
) -> AppResult<Json<Value>> {
    let v = viewer(&state, &user).await?;
    let p = Proposal::find(&state.db, id).await?;
    let is_mine = v.org.as_ref().is_some_and(|o| o.id == p.organization_id);
    if !v.admin && !(is_mine && p.editable()) {
        return Err(AppError::forbidden(
            "Only the proposing organization can edit a proposal before it is reviewed",
        ));
    }
    let params = params.scoped("proposal");
    let mut fields = Fields::from(&p);
    fields.apply(&params);
    let mut errors = fields.validate();

    let mut status = p.status.clone();
    let mut admin_note = p.admin_note.clone();
    if v.admin {
        if params.has("status") {
            status = params.string("status").unwrap_or_default();
            if !STATUSES.contains(&status.as_str()) {
                errors.push("Status is not included in the list".into());
            }
        }
        if params.has("admin_note") {
            admin_note = params.presence("admin_note");
        }
    }
    check(errors)?;

    sqlx::query(
        "UPDATE feature_proposals SET title = $2, area = $3, audience = $4, priority = $5, \
         problem = $6, solution = $7, user_stories = $8, acceptance_criteria = $9, \
         status = $10, admin_note = $11, updated_at = now() WHERE id = $1",
    )
    .bind(p.id)
    .bind(&fields.title)
    .bind(&fields.area)
    .bind(&fields.audience)
    .bind(&fields.priority)
    .bind(&fields.problem)
    .bind(&fields.solution)
    .bind(&fields.user_stories)
    .bind(&fields.acceptance_criteria)
    .bind(&status)
    .bind(&admin_note)
    .execute(&state.db)
    .await?;
    Ok(Json(respond(&state, &v, p.id).await?))
}

/// DELETE /api/v1/feature_proposals/:id — author while "submitted", or an admin.
pub async fn destroy(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<StatusCode> {
    let v = viewer(&state, &user).await?;
    let p = Proposal::find(&state.db, id).await?;
    let is_mine = v.org.as_ref().is_some_and(|o| o.id == p.organization_id);
    if !v.admin && !(is_mine && p.editable()) {
        return Err(AppError::forbidden(
            "Only the proposing organization can withdraw a proposal before it is reviewed",
        ));
    }
    sqlx::query("DELETE FROM feature_proposals WHERE id = $1")
        .bind(p.id)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// POST /api/v1/feature_proposals/:id/vote — idempotent.
pub async fn vote(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    set_vote(state, user, id, true).await
}

/// DELETE /api/v1/feature_proposals/:id/vote — idempotent.
pub async fn unvote(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    set_vote(state, user, id, false).await
}

async fn set_vote(state: AppState, user: User, id: i64, on: bool) -> AppResult<Json<Value>> {
    let v = viewer(&state, &user).await?;
    let Some(org) = &v.org else {
        return Err(AppError::forbidden("Only organization owners can vote"));
    };
    let p = Proposal::find(&state.db, id).await?;
    if on {
        sqlx::query(
            "INSERT INTO feature_proposal_votes (proposal_id, organization_id) VALUES ($1, $2) \
             ON CONFLICT DO NOTHING",
        )
    } else {
        sqlx::query(
            "DELETE FROM feature_proposal_votes WHERE proposal_id = $1 AND organization_id = $2",
        )
    }
    .bind(p.id)
    .bind(org.id)
    .execute(&state.db)
    .await?;
    Ok(Json(respond(&state, &v, p.id).await?))
}
