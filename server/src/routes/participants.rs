//! Participant directory and public participant profiles.

use std::collections::HashMap;

use axum::{
    Json,
    extract::{Path, Query, State},
};
use serde_json::{Value, json};
use sqlx::{FromRow, Postgres, QueryBuilder};

use crate::{
    AppState,
    auth::ApprovedUser,
    error::AppResult,
    models::{USER_COLUMNS, User, primary_orgs},
    params::{QueryExt, like_pattern},
};

/// GET /api/v1/participants — members of approved orgs.
/// Filters: q (name), country, language, expertise, organization_id.
pub async fn index(
    State(state): State<AppState>,
    ApprovedUser(me): ApprovedUser,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(format!(
        "SELECT {USER_COLUMNS} FROM users WHERE EXISTS (SELECT 1 FROM memberships m \
         JOIN organizations o ON o.id = m.organization_id \
         WHERE m.user_id = users.id AND o.status = 'approved'"
    ));
    if let Some(org_id) = q
        .present("organization_id")
        .and_then(|v| v.parse::<i64>().ok())
    {
        qb.push(" AND m.organization_id = ").push_bind(org_id);
    }
    qb.push(")");
    if let Some(v) = q.present("q") {
        qb.push(" AND users.name ILIKE ").push_bind(like_pattern(v));
    }
    if let Some(v) = q.present("country") {
        qb.push(" AND users.current_country = ")
            .push_bind(v.to_uppercase());
    }
    if let Some(v) = q.present("language") {
        qb.push(" AND ")
            .push_bind(v.to_string())
            .push(" = ANY(users.languages)");
    }
    if let Some(v) = q.present("expertise") {
        qb.push(" AND ")
            .push_bind(v.to_string())
            .push(" = ANY(users.expertises)");
    }
    qb.push(" ORDER BY users.name LIMIT 200");
    let users: Vec<User> = qb.build_query_as().fetch_all(&state.db).await?;

    let ids: Vec<i64> = users.iter().map(|u| u.id).collect();
    let orgs = primary_orgs(&state.db, &ids).await?;
    let counts: HashMap<i64, i64> = sqlx::query_as::<_, (i64, i64)>(
        "SELECT user_id, count(*) FROM project_participants WHERE user_id = ANY($1) GROUP BY user_id",
    )
    .bind(&ids)
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .collect();

    let out: Vec<Value> = users
        .iter()
        .map(|u| {
            json!({
                "id": u.id,
                "name": u.name,
                "current_city": u.current_city,
                "current_country": u.current_country,
                "languages": u.languages,
                "expertises": u.expertises,
                "projects_count": counts.get(&u.id).copied().unwrap_or(0),
                "is_me": u.id == me.id,
                "organization": orgs.get(&u.id),
            })
        })
        .collect();
    Ok(Json(json!(out)))
}

#[derive(FromRow)]
struct ProfileProject {
    id: i64,
    title: String,
    project_type: String,
    key_action: String,
    venue_country: Option<String>,
    starts_on: Option<chrono::NaiveDate>,
    ends_on: Option<chrono::NaiveDate>,
    description: Option<String>,
    org_id: i64,
    org_name: String,
}

/// GET /api/v1/participants/:id
pub async fn show(
    State(state): State<AppState>,
    ApprovedUser(me): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let user = User::find(&state.db, id).await?;
    let org = primary_orgs(&state.db, &[user.id]).await?.remove(&user.id);
    let projects: Vec<ProfileProject> = sqlx::query_as(
        "SELECT p.id, p.title, p.project_type, p.key_action, p.venue_country, p.starts_on, \
         p.ends_on, p.description, o.id AS org_id, o.name AS org_name \
         FROM project_participants pp JOIN projects p ON p.id = pp.project_id \
         JOIN organizations o ON o.id = p.organization_id \
         WHERE pp.user_id = $1 ORDER BY p.starts_on DESC",
    )
    .bind(user.id)
    .fetch_all(&state.db)
    .await?;

    Ok(Json(json!({
        "id": user.id,
        "name": user.name,
        "bio": user.bio,
        "current_city": user.current_city,
        "current_country": user.current_country,
        "languages": user.languages,
        "expertises": user.expertises,
        "is_me": me.id == user.id,
        "has_location": user.has_location() && user.map_visibility == "everyone",
        "avatar_url": user.avatar_url(),
        "organization": org,
        "projects": projects.iter().map(|p| json!({
            "id": p.id,
            "title": p.title,
            "project_type": p.project_type,
            "key_action": p.key_action,
            "venue_country": p.venue_country,
            "starts_on": p.starts_on,
            "ends_on": p.ends_on,
            "description": p.description,
            "organization": { "id": p.org_id, "name": p.org_name },
        })).collect::<Vec<_>>(),
    })))
}
