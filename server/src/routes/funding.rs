//! Pre-submission stage: the project's consortium (partner orgs), the grant
//! application workflow (submit → approved | rejected) and partner invitations.

use axum::{
    Json,
    extract::{Path, State},
};
use chrono::NaiveDate;
use serde_json::{Value, json};
use sqlx::{FromRow, PgPool};

use crate::{
    AppState,
    auth::ApprovedUser,
    error::{AppError, AppResult},
    models::{Organization, Project, User},
    params::Params,
    serializers::iso,
};

/// May `user` see a project that is not funded yet (an application or a rejected one)?
/// Members of the host org, its accepted partners, consortium orgs and admins can.
pub async fn can_view_unfunded(
    db: &PgPool,
    user: &User,
    org_id: i64,
    project_id: Option<i64>,
) -> sqlx::Result<bool> {
    if user.admin {
        return Ok(true);
    }
    sqlx::query_scalar(
        "WITH mine AS (SELECT organization_id AS id FROM memberships \
                       WHERE user_id = $1 AND role = 'owner') \
         SELECT EXISTS(SELECT 1 FROM memberships WHERE user_id = $1 AND organization_id = $2) \
           OR EXISTS(SELECT 1 FROM partnerships WHERE status = 'accepted' \
                     AND ((requester_id = $2 AND receiver_id IN (SELECT id FROM mine)) \
                       OR (receiver_id = $2 AND requester_id IN (SELECT id FROM mine)))) \
           OR EXISTS(SELECT 1 FROM project_partners WHERE project_id = $3 \
                     AND status <> 'declined' AND organization_id IN (SELECT id FROM mine))",
    )
    .bind(user.id)
    .bind(org_id)
    .bind(project_id.unwrap_or(0))
    .fetch_one(db)
    .await
}

#[derive(FromRow)]
struct PartnerRow {
    organization_id: i64,
    name: String,
    country: String,
    status: String,
    message: Option<String>,
}

/// The consortium of a project, confirmed first.
pub async fn partner_list(db: &PgPool, project_id: i64) -> sqlx::Result<Vec<Value>> {
    let rows: Vec<PartnerRow> = sqlx::query_as(
        "SELECT pp.organization_id, o.name, o.country, pp.status, pp.message \
         FROM project_partners pp JOIN organizations o ON o.id = pp.organization_id \
         WHERE pp.project_id = $1 \
         ORDER BY CASE pp.status WHEN 'confirmed' THEN 0 WHEN 'invited' THEN 1 ELSE 2 END, o.name",
    )
    .bind(project_id)
    .fetch_all(db)
    .await?;
    Ok(rows
        .into_iter()
        .map(|r| {
            json!({
                "organization": { "id": r.organization_id, "name": r.name, "country": r.country },
                "status": r.status,
                "message": r.message,
            })
        })
        .collect())
}

async fn host_owned(state: &AppState, user: &User, id: i64) -> AppResult<Project> {
    let project = Project::find(&state.db, id).await?;
    if !user.owner_of(&state.db, project.organization_id).await? {
        return Err(AppError::forbidden(
            "Only the host organization can manage the application",
        ));
    }
    Ok(project)
}

async fn partners_json(state: &AppState, project_id: i64) -> AppResult<Json<Value>> {
    Ok(Json(json!(partner_list(&state.db, project_id).await?)))
}

/// POST /api/v1/projects/:id/partners  { organization_id, message } (host owner, while preparing)
pub async fn invite(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
    params: Params,
) -> AppResult<Json<Value>> {
    let project = host_owned(&state, &user, id).await?;
    if project.funding_status != "preparing" {
        return Err(AppError::invalid(
            "Partners can only be changed while the application is being prepared",
        ));
    }
    let org_id = params
        .id("organization_id")
        .ok_or_else(|| AppError::invalid("Organization can't be blank"))?;
    if org_id == project.organization_id {
        return Err(AppError::invalid(
            "The host organization is already part of the project",
        ));
    }
    let org = Organization::find(&state.db, org_id).await?;
    if !org.approved() {
        return Err(AppError::invalid(
            "Only approved organizations can be invited",
        ));
    }
    // Re-inviting an org that declined resets the invitation.
    sqlx::query(
        "INSERT INTO project_partners (project_id, organization_id, message) VALUES ($1, $2, $3) \
         ON CONFLICT (project_id, organization_id) DO UPDATE \
         SET status = 'invited', message = EXCLUDED.message, updated_at = now() \
         WHERE project_partners.status = 'declined'",
    )
    .bind(project.id)
    .bind(org.id)
    .bind(params.presence("message"))
    .execute(&state.db)
    .await?;
    partners_json(&state, project.id).await
}

/// DELETE /api/v1/projects/:id/partners/:org_id — host removes, or the invited org withdraws.
pub async fn remove(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path((id, org_id)): Path<(i64, i64)>,
) -> AppResult<Json<Value>> {
    let project = Project::find(&state.db, id).await?;
    let host = user.owner_of(&state.db, project.organization_id).await?;
    if !host && !user.owner_of(&state.db, org_id).await? {
        return Err(AppError::forbidden("Not allowed to change this consortium"));
    }
    if project.funding_status != "preparing" {
        return Err(AppError::invalid(
            "Partners can only be changed while the application is being prepared",
        ));
    }
    sqlx::query("DELETE FROM project_partners WHERE project_id = $1 AND organization_id = $2")
        .bind(project.id)
        .bind(org_id)
        .execute(&state.db)
        .await?;
    partners_json(&state, project.id).await
}

pub async fn accept(
    state: State<AppState>,
    user: ApprovedUser,
    ids: Path<(i64, i64)>,
) -> AppResult<Json<Value>> {
    respond(state, user, ids, "confirmed").await
}

pub async fn decline(
    state: State<AppState>,
    user: ApprovedUser,
    ids: Path<(i64, i64)>,
) -> AppResult<Json<Value>> {
    respond(state, user, ids, "declined").await
}

/// PATCH /api/v1/projects/:id/partners/:org_id/accept|decline (owner of the invited org)
async fn respond(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path((id, org_id)): Path<(i64, i64)>,
    status: &str,
) -> AppResult<Json<Value>> {
    if !user.owner_of(&state.db, org_id).await? {
        return Err(AppError::forbidden(
            "Only the invited organization's owner can respond",
        ));
    }
    let project = Project::find(&state.db, id).await?;
    if project.funding_status != "preparing" {
        return Err(AppError::invalid(
            "This application has already been submitted",
        ));
    }
    let updated = sqlx::query(
        "UPDATE project_partners SET status = $3, updated_at = now() \
         WHERE project_id = $1 AND organization_id = $2 AND status = 'invited'",
    )
    .bind(project.id)
    .bind(org_id)
    .bind(status)
    .execute(&state.db)
    .await?;
    if updated.rows_affected() == 0 {
        return Err(AppError::NotFound);
    }
    partners_json(&state, project.id).await
}

#[derive(FromRow)]
struct InvitationRow {
    project_id: i64,
    title: String,
    key_action: String,
    project_type: String,
    funding_status: String,
    submission_deadline: Option<NaiveDate>,
    starts_on: Option<NaiveDate>,
    host_id: i64,
    host_name: String,
    host_country: String,
    status: String,
    message: Option<String>,
    created_at: chrono::DateTime<chrono::Utc>,
}

/// GET /api/v1/me/project_invitations — consortium invitations for the org I own.
pub async fn my_invitations(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
) -> AppResult<Json<Value>> {
    let Some(org) = user.owned_organization(&state.db).await? else {
        return Ok(Json(json!([])));
    };
    let rows: Vec<InvitationRow> = sqlx::query_as(
        "SELECT p.id AS project_id, p.title, p.key_action, p.project_type, p.funding_status, \
         p.submission_deadline, p.starts_on, o.id AS host_id, o.name AS host_name, \
         o.country AS host_country, pp.status, pp.message, pp.created_at \
         FROM project_partners pp \
         JOIN projects p ON p.id = pp.project_id \
         JOIN organizations o ON o.id = p.organization_id \
         WHERE pp.organization_id = $1 \
         ORDER BY CASE pp.status WHEN 'invited' THEN 0 ELSE 1 END, pp.created_at DESC",
    )
    .bind(org.id)
    .fetch_all(&state.db)
    .await?;
    Ok(Json(json!(
        rows.into_iter()
            .map(|r| json!({
                "status": r.status,
                "message": r.message,
                "created_at": iso(&r.created_at),
                "organization_id": org.id,
                "project": {
                    "id": r.project_id,
                    "title": r.title,
                    "key_action": r.key_action,
                    "project_type": r.project_type,
                    "funding_status": r.funding_status,
                    "submission_deadline": r.submission_deadline,
                    "starts_on": r.starts_on,
                    "organization": { "id": r.host_id, "name": r.host_name, "country": r.host_country },
                },
            }))
            .collect::<Vec<_>>()
    )))
}

/// PATCH /api/v1/projects/:id/funding  { action, grant_amount?, decision_note?, application_reference? }
/// submit: preparing → submitted (needs a confirmed partner and every submission step)
/// approve | reject: submitted → approved | rejected (the National Agency's answer)
/// reopen: submitted | rejected → preparing (fix and resubmit in a later round)
pub async fn transition(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
    params: Params,
) -> AppResult<Json<Value>> {
    let project = host_owned(&state, &user, id).await?;
    let action = params.string("action").unwrap_or_default();
    let from = project.funding_status.as_str();
    let note = params.presence("decision_note");

    match (action.as_str(), from) {
        ("submit", "preparing") => {
            let mut errors = Vec::new();
            if project.confirmed_partners_count == 0 {
                errors.push("At least one partner organization must confirm".to_string());
            }
            let missing = project.missing_steps();
            if !missing.is_empty() {
                errors.push(format!(
                    "Complete the submission checklist first ({} left)",
                    missing.len()
                ));
            }
            crate::error::check(errors)?;
            let reference = params
                .presence("application_reference")
                .or(project.application_reference.clone());
            sqlx::query(
                "UPDATE projects SET funding_status = 'submitted', submitted_at = now(), \
                 application_reference = $2, updated_at = now() WHERE id = $1",
            )
            .bind(project.id)
            .bind(reference)
            .execute(&state.db)
            .await?;
            // Invitations nobody answered are dropped from the submitted consortium.
            sqlx::query(
                "DELETE FROM project_partners WHERE project_id = $1 AND status = 'invited'",
            )
            .bind(project.id)
            .execute(&state.db)
            .await?;
        }
        ("approve", "submitted") => {
            let grant = match params.int("grant_amount") {
                Ok(v) => v.map(i32::try_from).transpose().ok().flatten(),
                Err(()) => return Err(AppError::invalid("Grant amount is not a number")),
            };
            if grant.is_some_and(|g| g < 0) {
                return Err(AppError::invalid("Grant amount can't be negative"));
            }
            sqlx::query(
                "UPDATE projects SET funding_status = 'approved', decided_at = now(), \
                 grant_amount = $2, decision_note = $3, updated_at = now() WHERE id = $1",
            )
            .bind(project.id)
            .bind(grant)
            .bind(note)
            .execute(&state.db)
            .await?;
        }
        ("reject", "submitted") => {
            sqlx::query(
                "UPDATE projects SET funding_status = 'rejected', decided_at = now(), \
                 grant_amount = NULL, decision_note = $2, recruitment_status = 'closed', \
                 updated_at = now() WHERE id = $1",
            )
            .bind(project.id)
            .bind(note)
            .execute(&state.db)
            .await?;
        }
        ("reopen", "submitted" | "rejected") => {
            // Keeps the decision note: evaluator feedback is what the resubmission works from.
            sqlx::query(
                "UPDATE projects SET funding_status = 'preparing', submitted_at = NULL, \
                 decided_at = NULL, grant_amount = NULL, updated_at = now() WHERE id = $1",
            )
            .bind(project.id)
            .execute(&state.db)
            .await?;
        }
        _ => {
            return Err(AppError::invalid(&format!(
                "Can't {action} an application that is {from}"
            )));
        }
    }
    let project = Project::find(&state.db, project.id).await?;
    let mut out = crate::serializers::project(&project, None, true);
    out["partners"] = json!(partner_list(&state.db, project.id).await?);
    Ok(Json(out))
}
