//! JSON shapes returned by the API (the former app/serializers).

use chrono::{DateTime, SecondsFormat, Utc};
use serde_json::{Value, json};
use sqlx::PgPool;

use crate::models::{Organization, ParticipantRef, Partnership, Project, User};

pub fn iso(t: &DateTime<Utc>) -> String {
    t.to_rfc3339_opts(SecondsFormat::Secs, true)
}

/// `contact: true` reveals the OID and the member list (own org or accepted partner).
pub async fn organization(db: &PgPool, org: &Organization, contact: bool) -> sqlx::Result<Value> {
    let mut base = json!({
        "id": org.id,
        "name": org.name,
        "country": org.country,
        "website": org.website,
        "description": org.description,
        "key_actions": org.key_actions,
        "expertises": org.expertises,
        "languages": org.languages,
        "status": org.status,
    });
    if contact {
        base["oid"] = json!(org.oid);
        base["members"] = json!(org.members(db).await?);
    }
    Ok(base)
}

/// Standard response after any auth mutation and for `GET /api/v1/me`.
pub async fn me(db: &PgPool, user: &User) -> sqlx::Result<Value> {
    let org = user.owned_organization(db).await?;
    let organization = match &org {
        Some(o) => organization(db, o, true).await?,
        None => Value::Null,
    };
    Ok(json!({
        "user": {
            "id": user.id,
            "name": user.name,
            "email": user.email,
            "is_owner": org.is_some(),
            "admin": user.admin,
            "current_city": user.current_city,
            "current_country": user.current_country,
            "latitude": user.latitude,
            "longitude": user.longitude,
            "map_visibility": user.map_visibility,
            "bio": user.bio,
            "languages": user.languages,
            "expertises": user.expertises,
            "avatar_url": user.avatar_url(),
        },
        "organization": organization,
    }))
}

/// `participants`: include the member list (owner / participant / partner views).
/// `with_org`: include a compact organization reference (cross-org listings).
pub fn project(p: &Project, participants: Option<&[ParticipantRef]>, with_org: bool) -> Value {
    let mut base = json!({
        "id": p.id,
        "title": p.title,
        "project_type": p.project_type,
        "key_action": p.key_action,
        "venue_country": p.venue_country,
        "starts_on": p.starts_on,
        "ends_on": p.ends_on,
        "description": p.description,
        "recruitment_status": p.recruitment_status,
        "spots": p.spots,
        "spots_left": p.spots_left(),
        "participants_count": p.participants_count,
    });
    if let Some(list) = participants {
        base["participants"] = json!(list);
    }
    if with_org {
        base["organization"] =
            json!({ "id": p.organization_id, "name": p.org_name, "country": p.org_country });
    }
    base
}

/// Serialized from the perspective of `viewer_org_id`; `other` is the counterpart org.
pub fn partnership(p: &Partnership, viewer_org_id: i64, other: &Organization) -> Value {
    json!({
        "id": p.id,
        "status": p.status,
        "direction": p.direction(viewer_org_id),
        "message": p.message,
        "created_at": iso(&p.created_at),
        "organization": {
            "id": other.id,
            "name": other.name,
            "country": other.country,
            "expertises": other.expertises,
            "key_actions": other.key_actions,
        },
    })
}
