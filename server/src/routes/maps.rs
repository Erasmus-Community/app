//! Public map endpoints (no login required; "connections"-only pins need one).

use std::collections::{HashMap, HashSet};

use axum::{
    Json,
    extract::{Path, State},
};
use serde_json::{Value, json};
use sqlx::{FromRow, PgPool};

use crate::{
    AppState,
    auth::MaybeUser,
    error::{AppError, AppResult},
    models::{USER_COLUMNS, User, primary_orgs},
};

#[derive(FromRow)]
struct PinProject {
    user_id: i64,
    id: i64,
    title: String,
    project_type: String,
    key_action: String,
    venue_country: Option<String>,
    starts_on: Option<chrono::NaiveDate>,
}

async fn projects_by_user(db: &PgPool, user_ids: &[i64]) -> sqlx::Result<HashMap<i64, Vec<Value>>> {
    let rows: Vec<PinProject> = sqlx::query_as(
        "SELECT pp.user_id, p.id, p.title, p.project_type, p.key_action, p.venue_country, \
         p.starts_on FROM project_participants pp JOIN projects p ON p.id = pp.project_id \
         WHERE pp.user_id = ANY($1) ORDER BY pp.id",
    )
    .bind(user_ids)
    .fetch_all(db)
    .await?;
    let mut map: HashMap<i64, Vec<Value>> = HashMap::new();
    for p in rows {
        map.entry(p.user_id).or_default().push(json!({
            "id": p.id,
            "title": p.title,
            "project_type": p.project_type,
            "key_action": p.key_action,
            "venue_country": p.venue_country,
            "starts_on": p.starts_on,
        }));
    }
    Ok(map)
}

/// GET /api/v1/alumni_map — every visible pin.
pub async fn alumni_map(
    State(state): State<AppState>,
    MaybeUser(viewer): MaybeUser,
) -> AppResult<Json<Value>> {
    let users: Vec<User> = sqlx::query_as(&format!(
        "SELECT {USER_COLUMNS} FROM users \
         WHERE latitude IS NOT NULL AND longitude IS NOT NULL ORDER BY id"
    ))
    .fetch_all(&state.db)
    .await?;

    // Orgs whose members' "connections" pins the viewer may see: own orgs + accepted partners.
    let connected: HashSet<i64> = match &viewer {
        None => HashSet::new(),
        Some(v) => sqlx::query_scalar(
            "WITH mine AS (SELECT organization_id AS id FROM memberships WHERE user_id = $1) \
             SELECT id FROM mine \
             UNION SELECT receiver_id FROM partnerships \
               WHERE status = 'accepted' AND requester_id IN (SELECT id FROM mine) \
             UNION SELECT requester_id FROM partnerships \
               WHERE status = 'accepted' AND receiver_id IN (SELECT id FROM mine)",
        )
        .bind(v.id)
        .fetch_all(&state.db)
        .await?
        .into_iter()
        .collect(),
    };

    let ids: Vec<i64> = users.iter().map(|u| u.id).collect();
    let orgs = primary_orgs(&state.db, &ids).await?;
    let mut memberships: HashMap<i64, Vec<i64>> = HashMap::new();
    for (user_id, org_id) in sqlx::query_as::<_, (i64, i64)>(
        "SELECT user_id, organization_id FROM memberships WHERE user_id = ANY($1)",
    )
    .bind(&ids)
    .fetch_all(&state.db)
    .await?
    {
        memberships.entry(user_id).or_default().push(org_id);
    }
    let mut projects = projects_by_user(&state.db, &ids).await?;

    let visible = |u: &User| -> bool {
        if u.map_visibility == "everyone" {
            return true;
        }
        let Some(v) = &viewer else { return false };
        if v.id == u.id || v.admin {
            return true;
        }
        memberships
            .get(&u.id)
            .is_some_and(|orgs| orgs.iter().any(|o| connected.contains(o)))
    };

    let pins: Vec<Value> = users
        .iter()
        .filter_map(|u| {
            let org = orgs.get(&u.id)?;
            if !visible(u) {
                return None;
            }
            Some(json!({
                "id": u.id,
                "name": u.name,
                "bio": u.bio,
                "current_city": u.current_city,
                "current_country": u.current_country,
                "latitude": u.latitude,
                "longitude": u.longitude,
                "map_visibility": u.map_visibility,
                "organization": org,
                "is_me": viewer.as_ref().is_some_and(|v| v.id == u.id),
                "projects": projects.remove(&u.id).unwrap_or_default(),
            }))
        })
        .collect();
    Ok(Json(json!(pins)))
}

/// GET /api/v1/participants/:id/map_data — only for "everyone"-visible users with a location.
pub async fn participant_map_data(
    State(state): State<AppState>,
    MaybeUser(viewer): MaybeUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let user = User::find(&state.db, id).await?;
    if user.map_visibility != "everyone" || !user.has_location() {
        return Err(AppError::NotFound);
    }
    let org = primary_orgs(&state.db, &[user.id]).await?.remove(&user.id);
    let projects = projects_by_user(&state.db, &[user.id])
        .await?
        .remove(&user.id)
        .unwrap_or_default();
    Ok(Json(json!({
        "id": user.id,
        "name": user.name,
        "bio": user.bio,
        "current_city": user.current_city,
        "current_country": user.current_country,
        "latitude": user.latitude,
        "longitude": user.longitude,
        "organization": org,
        "is_me": viewer.as_ref().is_some_and(|v| v.id == user.id),
        "projects": projects,
    })))
}
