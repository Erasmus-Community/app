//! Organization directory, profiles, creation and admin approval.

use std::collections::HashMap;

use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use serde_json::{Value, json};
use sqlx::{Postgres, QueryBuilder};

use crate::{
    AppState,
    auth::{AdminUser, ApprovedUser, AuthUser},
    error::{AppError, AppResult, check},
    models::{
        ORG_COLUMNS, Organization, PROJECT_SELECT, Partnership, Project, User,
        participants_by_project,
    },
    params::{Params, QueryExt, like_pattern},
    serializers,
};

/// GET /api/v1/organizations — approved-org directory.
/// Filters: q, country, expertise, key_action. Includes the viewer's partnership with each org.
pub async fn index(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(format!(
        "SELECT {ORG_COLUMNS} FROM organizations o WHERE o.status = 'approved'"
    ));
    if let Some(v) = q.present("q") {
        qb.push(" AND o.name ILIKE ").push_bind(like_pattern(v));
    }
    if let Some(v) = q.present("country") {
        qb.push(" AND o.country = ").push_bind(v.to_uppercase());
    }
    if let Some(v) = q.present("expertise") {
        qb.push(" AND ")
            .push_bind(v.to_string())
            .push(" = ANY(o.expertises)");
    }
    if let Some(v) = q.present("key_action") {
        qb.push(" AND ")
            .push_bind(v.to_string())
            .push(" = ANY(o.key_actions)");
    }
    if let Some(v) = q.present("category") {
        qb.push(" AND ")
            .push_bind(v.to_string())
            .push(" = ANY(o.categories)");
    }
    qb.push(" ORDER BY o.name LIMIT 200");
    let orgs: Vec<Organization> = qb.build_query_as().fetch_all(&state.db).await?;

    let my_org = user.owned_organization(&state.db).await?;
    let mut by_org: HashMap<i64, Partnership> = HashMap::new();
    if let Some(mine) = &my_org {
        for p in Partnership::involving(&state.db, mine.id).await? {
            by_org.insert(p.other_id(mine.id), p);
        }
    }

    let mut out = Vec::with_capacity(orgs.len());
    for org in &orgs {
        let mut item = serializers::organization(&state.db, org, false).await?;
        item["is_mine"] = json!(my_org.as_ref().is_some_and(|m| m.id == org.id));
        item["partnership"] = match (by_org.get(&org.id), &my_org) {
            (Some(p), Some(mine)) => {
                json!({ "id": p.id, "status": p.status, "direction": p.direction(mine.id) })
            }
            _ => Value::Null,
        };
        out.push(item);
    }
    Ok(Json(json!(out)))
}

/// GET /api/v1/organizations/:id — profile + projects + viewer's role and partnership.
pub async fn show(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let org = Organization::find(&state.db, id).await?;
    let viewer_role: Option<String> = sqlx::query_scalar(
        "SELECT role FROM memberships WHERE user_id = $1 AND organization_id = $2",
    )
    .bind(user.id)
    .bind(org.id)
    .fetch_optional(&state.db)
    .await?;

    let my_org = user.owned_organization(&state.db).await?;
    let partnership = match &my_org {
        Some(mine) if mine.id != org.id => Partnership::between(&state.db, mine.id, org.id).await?,
        _ => None,
    };
    let partnered = partnership.as_ref().is_some_and(|p| p.status == "accepted");
    let insider = viewer_role.is_some() || partnered;
    // Applications in preparation and rejected ones stay inside the network.
    let sees_unfunded = insider || user.admin;

    let projects: Vec<Project> = sqlx::query_as(&format!(
        "{PROJECT_SELECT} WHERE p.organization_id = $1 ORDER BY p.starts_on DESC"
    ))
    .bind(org.id)
    .fetch_all(&state.db)
    .await?;
    let projects: Vec<Project> = projects
        .into_iter()
        .filter(|p| sees_unfunded || p.funded())
        .collect();
    let ids: Vec<i64> = projects.iter().map(|p| p.id).collect();
    let participants = if insider {
        participants_by_project(&state.db, &ids).await?
    } else {
        HashMap::new()
    };
    let projects: Vec<Value> = projects
        .iter()
        .map(|p| {
            let list = insider.then(|| participants.get(&p.id).map(Vec::as_slice).unwrap_or(&[]));
            serializers::project(p, list, false)
        })
        .collect();

    let viewer_partnership = match (&partnership, &my_org) {
        (Some(p), Some(mine)) => {
            json!({ "id": p.id, "status": p.status, "direction": p.direction(mine.id) })
        }
        _ => Value::Null,
    };
    let can_request = my_org
        .as_ref()
        .is_some_and(|m| m.approved() && m.id != org.id && partnership.is_none());

    Ok(Json(json!({
        "organization": serializers::organization(&state.db, &org, insider).await?,
        "viewer_role": viewer_role,
        "viewer_partnership": viewer_partnership,
        "can_request_partnership": can_request,
        "projects": projects,
    })))
}

/// GET /api/v1/organizations/:id/participant_origins
/// `{ "DE": 3, "FR": 1, ... }` for members with map_visibility "everyone".
pub async fn participant_origins(
    State(state): State<AppState>,
    _: ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let org = Organization::find(&state.db, id).await?;
    let rows: Vec<(String, i64)> = sqlx::query_as(
        "SELECT u.current_country, count(*) FROM users u \
         JOIN memberships m ON m.user_id = u.id \
         WHERE m.organization_id = $1 AND u.map_visibility = 'everyone' \
           AND u.current_country IS NOT NULL AND u.current_country <> '' \
         GROUP BY u.current_country",
    )
    .bind(org.id)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(json!(rows.into_iter().collect::<HashMap<_, _>>())))
}

/// POST /api/v1/organizations — creates an org (waitlisted) owned by the current user.
pub async fn create(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    params: Params,
) -> AppResult<(StatusCode, Json<Value>)> {
    if user.is_owner(&state.db).await? {
        return Err(AppError::invalid("You already own an organization"));
    }
    let p = params.scoped("organization");
    let org = Organization {
        id: 0,
        name: p.string("name").unwrap_or_default(),
        country: p.string("country").unwrap_or_default(),
        oid: p.string("oid"),
        website: p.string("website"),
        description: p.string("description"),
        status: "waitlisted".into(),
        key_actions: p.str_array("key_actions"),
        expertises: p.str_array("expertises"),
        languages: p.str_array("languages"),
        categories: p.str_array("categories"),
    };
    check(org.validate())?;

    let mut tx = state.db.begin().await?;
    let org_id: i64 = sqlx::query_scalar(
        "INSERT INTO organizations (name, country, oid, website, description, key_actions, \
         expertises, languages, categories) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9) \
         RETURNING id",
    )
    .bind(&org.name)
    .bind(&org.country)
    .bind(&org.oid)
    .bind(&org.website)
    .bind(&org.description)
    .bind(&org.key_actions)
    .bind(&org.expertises)
    .bind(&org.languages)
    .bind(&org.categories)
    .fetch_one(&mut *tx)
    .await?;
    sqlx::query(
        "INSERT INTO memberships (user_id, organization_id, role) VALUES ($1, $2, 'owner')",
    )
    .bind(user.id)
    .bind(org_id)
    .execute(&mut *tx)
    .await?;
    tx.commit().await?;

    let user = User::find(&state.db, user.id).await?;
    Ok((
        StatusCode::CREATED,
        Json(serializers::me(&state.db, &user).await?),
    ))
}

/// PATCH /api/v1/organizations/:id  { organization: {...} } (owner only)
/// Name, country and OID stay fixed after registration (they were reviewed).
pub async fn update(
    State(state): State<AppState>,
    AuthUser(user): AuthUser,
    Path(id): Path<i64>,
    params: Params,
) -> AppResult<Json<Value>> {
    let mut org = Organization::find(&state.db, id).await?;
    if !user.owner_of(&state.db, org.id).await? {
        return Err(AppError::forbidden(
            "Only organization owners can edit the profile",
        ));
    }
    let p = params.scoped("organization");
    if p.has("website") {
        org.website = p.presence("website");
    }
    if p.has("description") {
        org.description = p.presence("description");
    }
    if p.has("key_actions") {
        org.key_actions = p.str_array("key_actions");
    }
    if p.has("expertises") {
        org.expertises = p.str_array("expertises");
    }
    if p.has("languages") {
        org.languages = p.str_array("languages");
    }
    if p.has("categories") {
        org.categories = p.str_array("categories");
    }
    check(org.validate())?;

    sqlx::query(
        "UPDATE organizations SET website = $2, description = $3, key_actions = $4, \
         expertises = $5, languages = $6, categories = $7, updated_at = now() WHERE id = $1",
    )
    .bind(org.id)
    .bind(&org.website)
    .bind(&org.description)
    .bind(&org.key_actions)
    .bind(&org.expertises)
    .bind(&org.languages)
    .bind(&org.categories)
    .execute(&state.db)
    .await?;
    Ok(Json(
        serializers::organization(&state.db, &org, true).await?,
    ))
}

/// GET /api/v1/admin/organizations?status=
pub async fn admin_index(
    State(state): State<AppState>,
    _: AdminUser,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let mut qb: QueryBuilder<Postgres> =
        QueryBuilder::new(format!("SELECT {ORG_COLUMNS} FROM organizations o"));
    if let Some(status) = q.present("status") {
        qb.push(" WHERE o.status = ").push_bind(status.to_string());
    }
    qb.push(" ORDER BY o.created_at DESC");
    let orgs: Vec<Organization> = qb.build_query_as().fetch_all(&state.db).await?;
    let mut out = Vec::with_capacity(orgs.len());
    for org in &orgs {
        out.push(serializers::organization(&state.db, org, true).await?);
    }
    Ok(Json(json!(out)))
}

pub async fn admin_approve(
    state: State<AppState>,
    admin: AdminUser,
    id: Path<i64>,
) -> AppResult<Json<Value>> {
    transition(state, admin, id, "approved").await
}

pub async fn admin_reject(
    state: State<AppState>,
    admin: AdminUser,
    id: Path<i64>,
) -> AppResult<Json<Value>> {
    transition(state, admin, id, "rejected").await
}

async fn transition(
    State(state): State<AppState>,
    _: AdminUser,
    Path(id): Path<i64>,
    status: &str,
) -> AppResult<Json<Value>> {
    let mut org = Organization::find(&state.db, id).await?;
    sqlx::query("UPDATE organizations SET status = $2, updated_at = now() WHERE id = $1")
        .bind(org.id)
        .bind(status)
        .execute(&state.db)
        .await?;
    org.status = status.to_string();
    // TODO: email the owner about approval/rejection once SMTP is configured.
    Ok(Json(
        serializers::organization(&state.db, &org, true).await?,
    ))
}
