//! Applications to open calls (apply, review, withdraw).

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use serde_json::{Value, json};
use sqlx::PgPool;

use crate::{
    AppState,
    auth::ApprovedUser,
    error::{AppError, AppResult, check},
    models::{APPLICATION_COLUMNS, Project, ProjectApplication, User, close_if_full},
    params::Params,
    serializers::{self, iso},
};

/// POST /api/v1/projects/:id/applications  { message }
pub async fn create(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(project_id): Path<i64>,
    params: Params,
) -> AppResult<(StatusCode, Json<Value>)> {
    let project = Project::find(&state.db, project_id).await?;
    let is_participant: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM project_participants WHERE project_id = $1 AND user_id = $2)",
    )
    .bind(project.id)
    .bind(user.id)
    .fetch_one(&state.db)
    .await?;
    if is_participant {
        return Err(AppError::invalid(
            "You are already a participant in this project",
        ));
    }
    if user.owner_of(&state.db, project.organization_id).await? {
        return Err(AppError::invalid(
            "You can't apply to your own organization's project",
        ));
    }

    let mut errors = Vec::new();
    let already: bool = sqlx::query_scalar(
        "SELECT EXISTS(SELECT 1 FROM project_applications WHERE project_id = $1 AND user_id = $2)",
    )
    .bind(project.id)
    .bind(user.id)
    .fetch_one(&state.db)
    .await?;
    if already {
        errors.push("User has already applied to this project".to_string());
    }
    if !project.recruiting() {
        errors.push("Project is not recruiting participants".to_string());
    }
    check(errors)?;

    let application: ProjectApplication = sqlx::query_as(&format!(
        "INSERT INTO project_applications (project_id, user_id, message) VALUES ($1, $2, $3) \
         RETURNING {APPLICATION_COLUMNS}"
    ))
    .bind(project.id)
    .bind(user.id)
    .bind(params.presence("message"))
    .fetch_one(&state.db)
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(for_applicant(&application, &project)),
    ))
}

/// GET /api/v1/projects/:id/applications (owner only)
pub async fn index(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(project_id): Path<i64>,
) -> AppResult<Json<Value>> {
    let project = Project::find(&state.db, project_id).await?;
    if !user.owner_of(&state.db, project.organization_id).await? {
        return Err(AppError::forbidden(
            "Only organization owners can review applications",
        ));
    }
    let applications: Vec<ProjectApplication> = sqlx::query_as(&format!(
        "SELECT {APPLICATION_COLUMNS} FROM project_applications \
         WHERE project_id = $1 ORDER BY created_at DESC"
    ))
    .bind(project.id)
    .fetch_all(&state.db)
    .await?;
    let mut out = Vec::with_capacity(applications.len());
    for a in &applications {
        out.push(for_owner(&state.db, a).await?);
    }
    Ok(Json(json!(out)))
}

/// PATCH /api/v1/applications/:id/accept (owner only)
/// Adds the applicant as project participant + participant member of the org.
pub async fn accept(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let (mut application, project) = owned_pending(&state, &user, id).await?;
    let mut tx = state.db.begin().await?;
    sqlx::query(
        "UPDATE project_applications SET status = 'accepted', updated_at = now() WHERE id = $1",
    )
    .bind(application.id)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "INSERT INTO project_participants (project_id, user_id) VALUES ($1, $2) \
         ON CONFLICT (project_id, user_id) DO NOTHING",
    )
    .bind(project.id)
    .bind(application.user_id)
    .execute(&mut *tx)
    .await?;
    sqlx::query(
        "INSERT INTO memberships (user_id, organization_id, role) VALUES ($1, $2, 'participant') \
         ON CONFLICT (user_id, organization_id) DO NOTHING",
    )
    .bind(application.user_id)
    .bind(project.organization_id)
    .execute(&mut *tx)
    .await?;
    close_if_full(&mut *tx, project.id).await?;
    tx.commit().await?;
    application.status = "accepted".into();
    Ok(Json(for_owner(&state.db, &application).await?))
}

/// PATCH /api/v1/applications/:id/decline (owner only)
pub async fn decline(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<Json<Value>> {
    let (mut application, _) = owned_pending(&state, &user, id).await?;
    sqlx::query(
        "UPDATE project_applications SET status = 'declined', updated_at = now() WHERE id = $1",
    )
    .bind(application.id)
    .execute(&state.db)
    .await?;
    application.status = "declined".into();
    Ok(Json(for_owner(&state.db, &application).await?))
}

/// GET /api/v1/me/applications — the current user's applications.
pub async fn mine(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
) -> AppResult<Json<Value>> {
    let applications: Vec<ProjectApplication> = sqlx::query_as(&format!(
        "SELECT {APPLICATION_COLUMNS} FROM project_applications \
         WHERE user_id = $1 ORDER BY created_at DESC"
    ))
    .bind(user.id)
    .fetch_all(&state.db)
    .await?;
    let mut out = Vec::with_capacity(applications.len());
    for a in &applications {
        let project = Project::find(&state.db, a.project_id).await?;
        out.push(for_applicant(a, &project));
    }
    Ok(Json(json!(out)))
}

/// DELETE /api/v1/applications/:id — withdraw your own pending application.
pub async fn destroy(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<StatusCode> {
    let deleted = sqlx::query(
        "DELETE FROM project_applications WHERE id = $1 AND user_id = $2 AND status = 'pending'",
    )
    .bind(id)
    .bind(user.id)
    .execute(&state.db)
    .await?
    .rows_affected();
    if deleted == 0 {
        return Err(AppError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}

// ── helpers ────────────────────────────────────────────────────────────────

async fn owned_pending(
    state: &AppState,
    user: &User,
    id: i64,
) -> AppResult<(ProjectApplication, Project)> {
    let application: ProjectApplication = sqlx::query_as(&format!(
        "SELECT {APPLICATION_COLUMNS} FROM project_applications WHERE id = $1 AND status = 'pending'"
    ))
    .bind(id)
    .fetch_optional(&state.db)
    .await?
    .ok_or(AppError::NotFound)?;
    let project = Project::find(&state.db, application.project_id).await?;
    if !user.owner_of(&state.db, project.organization_id).await? {
        return Err(AppError::forbidden(
            "Only organization owners can review applications",
        ));
    }
    Ok((application, project))
}

fn for_applicant(a: &ProjectApplication, project: &Project) -> Value {
    json!({
        "id": a.id,
        "status": a.status,
        "message": a.message,
        "created_at": iso(&a.created_at),
        "project": serializers::project(project, None, true),
    })
}

async fn for_owner(db: &PgPool, a: &ProjectApplication) -> AppResult<Value> {
    let u = User::find(db, a.user_id).await?;
    Ok(json!({
        "id": a.id,
        "status": a.status,
        "message": a.message,
        "created_at": iso(&a.created_at),
        "user": {
            "id": u.id,
            "name": u.name,
            "email": u.email,
            "current_city": u.current_city,
            "current_country": u.current_country,
            "languages": u.languages,
            "expertises": u.expertises,
        },
    }))
}
