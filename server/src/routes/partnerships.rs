//! Partnerships between organizations, from the viewpoint of the org the user owns.

use axum::{
    Json,
    extract::{Path, State},
    http::StatusCode,
};
use serde_json::{Value, json};

use crate::{
    AppState,
    auth::ApprovedUser,
    error::{AppError, AppResult, check},
    models::{Organization, PARTNERSHIP_COLUMNS, Partnership, User},
    params::Params,
    serializers,
};

/// Only owners of an approved organization can manage partnerships.
async fn my_approved_org(state: &AppState, user: &User) -> AppResult<Organization> {
    match user.owned_organization(&state.db).await? {
        Some(org) if org.approved() => Ok(org),
        _ => Err(AppError::forbidden(
            "Only owners of an approved organization can manage partnerships",
        )),
    }
}

async fn serialize(state: &AppState, p: &Partnership, org_id: i64) -> AppResult<Value> {
    let other = Organization::find(&state.db, p.other_id(org_id)).await?;
    Ok(serializers::partnership(p, org_id, &other))
}

/// GET /api/v1/partnerships — partners + incoming/outgoing requests.
pub async fn index(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
) -> AppResult<Json<Value>> {
    let org = my_approved_org(&state, &user).await?;
    let all = Partnership::involving(&state.db, org.id).await?;
    let others: Vec<i64> = all.iter().map(|p| p.other_id(org.id)).collect();
    let orgs = Organization::find_many(&state.db, &others).await?;

    let (mut partners, mut incoming, mut outgoing) = (vec![], vec![], vec![]);
    for p in &all {
        let Some(other) = orgs.get(&p.other_id(org.id)) else {
            continue;
        };
        let item = serializers::partnership(p, org.id, other);
        match p.status.as_str() {
            "accepted" => partners.push(item),
            "pending" if p.receiver_id == org.id => incoming.push(item),
            "pending" => outgoing.push(item),
            _ => {}
        }
    }
    Ok(Json(json!({
        "organization_id": org.id,
        "partners": partners,
        "incoming": incoming,
        "outgoing": outgoing,
    })))
}

/// POST /api/v1/partnerships  { organization_id, message }
pub async fn create(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    params: Params,
) -> AppResult<(StatusCode, Json<Value>)> {
    let org = my_approved_org(&state, &user).await?;
    let target_id = params.id("organization_id").ok_or(AppError::NotFound)?;
    let target = Organization::find(&state.db, target_id).await?;
    if !target.approved() {
        return Err(AppError::NotFound);
    }

    let mut errors = Vec::new();
    if target.id == org.id {
        errors.push("Receiver can't partner with itself".to_string());
    } else if Partnership::between(&state.db, org.id, target.id)
        .await?
        .is_some()
    {
        errors.push("A partnership between these organizations already exists".to_string());
    }
    check(errors)?;

    let p: Partnership = sqlx::query_as(&format!(
        "INSERT INTO partnerships (requester_id, receiver_id, message) VALUES ($1, $2, $3) \
         RETURNING {PARTNERSHIP_COLUMNS}"
    ))
    .bind(org.id)
    .bind(target.id)
    .bind(params.presence("message"))
    .fetch_one(&state.db)
    .await?;
    Ok((
        StatusCode::CREATED,
        Json(serializers::partnership(&p, org.id, &target)),
    ))
}

/// PATCH /api/v1/partnerships/:id/accept (receiver only)
pub async fn accept(
    state: State<AppState>,
    user: ApprovedUser,
    id: Path<i64>,
) -> AppResult<Json<Value>> {
    respond(state, user, id, "accepted").await
}

/// PATCH /api/v1/partnerships/:id/decline (receiver only)
pub async fn decline(
    state: State<AppState>,
    user: ApprovedUser,
    id: Path<i64>,
) -> AppResult<Json<Value>> {
    respond(state, user, id, "declined").await
}

async fn respond(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
    status: &str,
) -> AppResult<Json<Value>> {
    let org = my_approved_org(&state, &user).await?;
    let p: Partnership = sqlx::query_as(&format!(
        "UPDATE partnerships SET status = $3, updated_at = now() \
         WHERE id = $1 AND receiver_id = $2 AND status = 'pending' RETURNING {PARTNERSHIP_COLUMNS}"
    ))
    .bind(id)
    .bind(org.id)
    .bind(status)
    .fetch_optional(&state.db)
    .await?
    .ok_or(AppError::NotFound)?;
    Ok(Json(serialize(&state, &p, org.id).await?))
}

/// DELETE /api/v1/partnerships/:id — withdraw a request or dissolve a partnership (either side).
pub async fn destroy(
    State(state): State<AppState>,
    ApprovedUser(user): ApprovedUser,
    Path(id): Path<i64>,
) -> AppResult<StatusCode> {
    let org = my_approved_org(&state, &user).await?;
    let deleted = sqlx::query(
        "DELETE FROM partnerships WHERE id = $1 AND (requester_id = $2 OR receiver_id = $2)",
    )
    .bind(id)
    .bind(org.id)
    .execute(&state.db)
    .await?
    .rows_affected();
    if deleted == 0 {
        return Err(AppError::NotFound);
    }
    Ok(StatusCode::NO_CONTENT)
}
