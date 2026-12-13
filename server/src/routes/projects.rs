//! Organization projects and the open-calls board.

use std::collections::{HashMap, HashSet};

use axum::{
    Json,
    extract::{Path, Query, State},
    http::StatusCode,
};
use chrono::Utc;
use serde_json::{Value, json};
use sqlx::{Postgres, QueryBuilder};

use super::funding;
use crate::{
    AppState,
    auth::ApprovedUser,
    error::{AppError, AppResult, check},
    models::{
        Organization, PROJECT_SELECT, Partnership, Project, ProjectFields, User,
        participants_by_project,
    },
    params::{Params, QueryExt, like_pattern},
    serializers,
};

/// GET /api/v1/organizations/:id/projects
pub async fn index(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(org_id): Path<i64>,
) -> AppResult<Json<Value>> {
    let org = Organization::find(&state.db, org_id).await?;
    let insider = funding::can_view_unfunded(&state.db, &user, org.id, None).await?;
    let projects: Vec<Project> = sqlx::query_as(&format!(
        "{PROJECT_SELECT} WHERE p.organization_id = $1 ORDER BY p.starts_on DESC"
    ))
    .bind(org.id)
    .fetch_all(&state.db)
    .await?;
    let projects: Vec<Project> = projects
        .into_iter()
        .filter(|p| insider || p.funded())
        .collect();
    let ids: Vec<i64> = projects.iter().map(|p| p.id).collect();
    let participants = participants_by_project(&state.db, &ids).await?;
    Ok(Json(json!(
        projects
            .iter()
            .map(|p| serializers::project(
                p,
                Some(participants.get(&p.id).map(Vec::as_slice).unwrap_or(&[])),
                false
            ))
            .collect::<Vec<_>>()
    )))
}

/// POST /api/v1/organizations/:id/projects  { project: {...} } (owner only)
pub async fn create(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(org_id): Path<i64>,
    params: Params,
) -> AppResult<(StatusCode, Json<Value>)> {
    let org = Organization::find(&state.db, org_id).await?;
    if !user.owner_of(&state.db, org.id).await? {
        return Err(AppError::forbidden(
            "Only organization owners can create projects",
        ));
    }
    let scoped = params.scoped("project");
    let mut fields = ProjectFields {
        recruitment_status: "closed".into(),
        // New projects start as a grant application unless the org says it is already funded.
        funding_status: scoped
            .presence("funding_status")
            .unwrap_or_else(|| "preparing".into()),
        ..Default::default()
    };
    let mut errors = apply(&mut fields, &scoped);
    errors.extend(fields.validate());
    check(errors)?;

    let id: i64 = sqlx::query_scalar(
        "INSERT INTO projects (organization_id, title, project_type, key_action, venue_country, \
         starts_on, ends_on, description, recruitment_status, spots, objectives, categories, \
         funding_status, submission_deadline, application_url, application_reference, \
         submission_steps_done) \
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) \
         RETURNING id",
    )
    .bind(org.id)
    .bind(&fields.title)
    .bind(&fields.project_type)
    .bind(&fields.key_action)
    .bind(&fields.venue_country)
    .bind(fields.starts_on)
    .bind(fields.ends_on)
    .bind(&fields.description)
    .bind(&fields.recruitment_status)
    .bind(fields.spots)
    .bind(&fields.objectives)
    .bind(&fields.categories)
    .bind(&fields.funding_status)
    .bind(fields.submission_deadline)
    .bind(&fields.application_url)
    .bind(&fields.application_reference)
    .bind(&fields.submission_steps_done)
    .fetch_one(&state.db)
    .await?;
    Ok((StatusCode::CREATED, Json(full_project(&state, id).await?)))
}

/// PATCH /api/v1/projects/:id  { project: {...} } (owner only)
pub async fn update(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
    params: Params,
) -> AppResult<Json<Value>> {
    let project = owned_project(&state, &user, id).await?;
    let mut fields = ProjectFields::from(&project);
    let mut errors = apply(&mut fields, &params.scoped("project"));
    errors.extend(fields.validate());
    check(errors)?;

    sqlx::query(
        "UPDATE projects SET title = $2, project_type = $3, key_action = $4, venue_country = $5, \
         starts_on = $6, ends_on = $7, description = $8, recruitment_status = $9, spots = $10, \
         objectives = $11, categories = $12, submission_deadline = $13, application_url = $14, \
         application_reference = $15, submission_steps_done = $16, updated_at = now() \
         WHERE id = $1",
    )
    .bind(project.id)
    .bind(&fields.title)
    .bind(&fields.project_type)
    .bind(&fields.key_action)
    .bind(&fields.venue_country)
    .bind(fields.starts_on)
    .bind(fields.ends_on)
    .bind(&fields.description)
    .bind(&fields.recruitment_status)
    .bind(fields.spots)
    .bind(&fields.objectives)
    .bind(&fields.categories)
    .bind(fields.submission_deadline)
    .bind(&fields.application_url)
    .bind(&fields.application_reference)
    .bind(&fields.submission_steps_done)
    .execute(&state.db)
    .await?;
    Ok(Json(full_project(&state, project.id).await?))
}

/// GET /api/v1/projects/:id — project page. The participant list is shown to members of
/// the host org, its accepted partners and the project's own participants.
pub async fn show(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let project = Project::find(&state.db, id).await?;
    let org = Organization::find(&state.db, project.organization_id).await?;

    let is_member: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id = $1 AND organization_id = $2)",
    )
    .bind(user.id)
    .bind(org.id)
    .fetch_one(&state.db)
    .await?;
    let is_participant: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM project_participants WHERE user_id = $1 AND project_id = $2)",
    )
    .bind(user.id)
    .bind(project.id)
    .fetch_one(&state.db)
    .await?;
    let my_org = user.owned_organization(&state.db).await?;
    let is_owner = my_org.as_ref().is_some_and(|m| m.id == org.id);
    let partnered = match &my_org {
        Some(mine) if mine.id != org.id => Partnership::between(&state.db, mine.id, org.id)
            .await?
            .is_some_and(|p| p.status == "accepted"),
        _ => false,
    };
    let insider = user.admin || is_member || is_participant || partnered;
    let consortium = funding::partner_list(&state.db, project.id).await?;
    if !project.funded()
        && !funding::can_view_unfunded(&state.db, &user, org.id, Some(project.id)).await?
    {
        return Err(AppError::NotFound);
    }

    let participants = if insider {
        participants_by_project(&state.db, &[project.id]).await?
    } else {
        HashMap::new()
    };
    let list = insider.then(|| {
        participants
            .get(&project.id)
            .map(Vec::as_slice)
            .unwrap_or(&[])
    });
    let my_application: Option<(i64, String)> = sqlx::query_as(
        "SELECT id, status FROM project_applications WHERE user_id = $1 AND project_id = $2",
    )
    .bind(user.id)
    .bind(project.id)
    .fetch_optional(&state.db)
    .await?;

    let mut out = serializers::project(&project, list, true);
    out["organization"]["website"] = json!(org.website);
    out["is_owner"] = json!(is_owner);
    out["is_participant"] = json!(is_participant);
    out["partners"] = json!(consortium);
    // The viewer's own org in this consortium, if invited: lets them answer from the page.
    out["viewer_partner"] = match &my_org {
        Some(mine) => sqlx::query_as::<_, (i64, String)>(
            "SELECT organization_id, status FROM project_partners \
             WHERE project_id = $1 AND organization_id = $2",
        )
        .bind(project.id)
        .bind(mine.id)
        .fetch_optional(&state.db)
        .await?
        .map(|(org_id, status)| json!({ "organization_id": org_id, "status": status }))
        .unwrap_or(Value::Null),
        None => Value::Null,
    };
    out["my_application"] = match my_application {
        Some((id, status)) => json!({ "id": id, "status": status }),
        None => Value::Null,
    };
    Ok(Json(out))
}

/// PATCH /api/v1/projects/:id/conclude  { concluded: bool } (owner only, past projects)
pub async fn conclude(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
    params: Params,
) -> AppResult<Json<Value>> {
    let project = owned_project(&state, &user, id).await?;
    if !project.funded() {
        return Err(AppError::invalid("Only approved projects can be concluded"));
    }
    if project.phase(Utc::now().date_naive()) != "past" {
        return Err(AppError::invalid(
            "Only projects that have ended can be marked as concluded",
        ));
    }
    let concluded = params.string("concluded").as_deref() != Some("false");
    sqlx::query(
        "UPDATE projects SET concluded_at = CASE WHEN $2 THEN COALESCE(concluded_at, now()) END, \
         recruitment_status = CASE WHEN $2 THEN 'closed' ELSE recruitment_status END, \
         updated_at = now() WHERE id = $1",
    )
    .bind(project.id)
    .bind(concluded)
    .execute(&state.db)
    .await?;
    Ok(Json(full_project(&state, project.id).await?))
}

/// DELETE /api/v1/projects/:id (owner only)
pub async fn destroy(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<StatusCode> {
    let project = owned_project(&state, &user, id).await?;
    sqlx::query("DELETE FROM projects WHERE id = $1")
        .bind(project.id)
        .execute(&state.db)
        .await?;
    Ok(StatusCode::NO_CONTENT)
}

/// GET /api/v1/opportunities — projects currently recruiting, most urgent first.
/// Filters: q, venue_country, project_type, key_action, urgent ("true").
pub async fn opportunities(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Query(q): Query<HashMap<String, String>>,
) -> AppResult<Json<Value>> {
    let mut qb: QueryBuilder<Postgres> = QueryBuilder::new(PROJECT_SELECT);
    qb.push(
        " WHERE p.recruitment_status IN ('open', 'urgent') AND o.status = 'approved' \
         AND p.funding_status = 'approved' \
         AND (p.ends_on IS NULL OR p.ends_on >= CURRENT_DATE)",
    );
    if let Some(v) = q.present("q") {
        qb.push(" AND p.title ILIKE ").push_bind(like_pattern(v));
    }
    if let Some(v) = q.present("venue_country") {
        qb.push(" AND p.venue_country = ")
            .push_bind(v.to_uppercase());
    }
    if let Some(v) = q.present("project_type") {
        qb.push(" AND p.project_type = ").push_bind(v.to_string());
    }
    if let Some(v) = q.present("key_action") {
        qb.push(" AND p.key_action = ").push_bind(v.to_string());
    }
    if let Some(v) = q.present("category") {
        qb.push(" AND ")
            .push_bind(v.to_string())
            .push(" = ANY(p.categories)");
    }
    if q.get("urgent").map(String::as_str) == Some("true") {
        qb.push(" AND p.recruitment_status = 'urgent'");
    }
    qb.push(
        " ORDER BY CASE p.recruitment_status WHEN 'urgent' THEN 0 ELSE 1 END, p.starts_on ASC \
         LIMIT 200",
    );
    let projects: Vec<Project> = qb.build_query_as().fetch_all(&state.db).await?;

    let ids: Vec<i64> = projects.iter().map(|p| p.id).collect();
    let joined: HashSet<i64> = sqlx::query_scalar(
        "SELECT project_id FROM project_participants WHERE user_id = $1 AND project_id = ANY($2)",
    )
    .bind(user.id)
    .bind(&ids)
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .collect();
    let my_apps: HashMap<i64, (i64, String)> = sqlx::query_as::<_, (i64, i64, String)>(
        "SELECT project_id, id, status FROM project_applications \
         WHERE user_id = $1 AND project_id = ANY($2)",
    )
    .bind(user.id)
    .bind(&ids)
    .fetch_all(&state.db)
    .await?
    .into_iter()
    .map(|(project_id, id, status)| (project_id, (id, status)))
    .collect();
    let my_org_id = user.owned_organization(&state.db).await?.map(|o| o.id);

    let out: Vec<Value> = projects
        .iter()
        .map(|p| {
            let mut item = serializers::project(p, None, true);
            item["is_participant"] = json!(joined.contains(&p.id));
            item["is_owner"] = json!(my_org_id == Some(p.organization_id));
            item["my_application"] = match my_apps.get(&p.id) {
                Some((id, status)) => json!({ "id": id, "status": status }),
                None => Value::Null,
            };
            item
        })
        .collect();
    Ok(Json(json!(out)))
}

// ── helpers ────────────────────────────────────────────────────────────────

async fn owned_project(state: &AppState, user: &User, id: i64) -> AppResult<Project> {
    let project = Project::find(&state.db, id).await?;
    if !user.owner_of(&state.db, project.organization_id).await? {
        return Err(AppError::forbidden(
            "Only organization owners can manage projects",
        ));
    }
    Ok(project)
}

async fn full_project(state: &AppState, id: i64) -> AppResult<Value> {
    let project = Project::find(&state.db, id).await?;
    let participants = participants_by_project(&state.db, &[id]).await?;
    Ok(serializers::project(
        &project,
        Some(participants.get(&id).map(Vec::as_slice).unwrap_or(&[])),
        false,
    ))
}

/// Copy the permitted params that are present onto `fields`; returns type errors.
fn apply(fields: &mut ProjectFields, p: &Params) -> Vec<String> {
    let mut errors = Vec::new();
    if p.has("title") {
        fields.title = p.string("title").unwrap_or_default();
    }
    if p.has("project_type") {
        fields.project_type = p.string("project_type").unwrap_or_default();
    }
    if p.has("key_action") {
        fields.key_action = p.string("key_action").unwrap_or_default();
    }
    if p.has("recruitment_status") {
        fields.recruitment_status = p.string("recruitment_status").unwrap_or_default();
    }
    if p.has("venue_country") {
        fields.venue_country = p.opt_string("venue_country");
    }
    if p.has("starts_on") {
        fields.starts_on = p.date("starts_on");
    }
    if p.has("ends_on") {
        fields.ends_on = p.date("ends_on");
    }
    if p.has("description") {
        fields.description = p.string("description");
    }
    if p.has("objectives") {
        fields.objectives = p
            .str_array("objectives")
            .into_iter()
            .map(|o| o.trim().to_string())
            .filter(|o| !o.is_empty())
            .collect();
    }
    if p.has("categories") {
        fields.categories = p.str_array("categories");
    }
    if p.has("submission_deadline") {
        fields.submission_deadline = p.date("submission_deadline");
    }
    if p.has("application_url") {
        fields.application_url = p.presence("application_url");
    }
    if p.has("application_reference") {
        fields.application_reference = p.presence("application_reference");
    }
    if p.has("submission_steps_done") {
        let mut steps = p.str_array("submission_steps_done");
        steps.sort();
        steps.dedup();
        fields.submission_steps_done = steps;
    }
    if p.has("spots") {
        match p.int("spots") {
            Ok(v) => match v.map(i32::try_from).transpose() {
                Ok(spots) => fields.spots = spots,
                Err(_) => errors.push("Spots is too large".into()),
            },
            Err(()) => errors.push("Spots is not a number".into()),
        }
    }
    errors
}
