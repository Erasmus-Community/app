mod applications;
mod auth;
mod funding;
mod maps;
mod me;
mod organizations;
mod participants;
mod partnerships;
mod projects;
mod proposals;

use axum::{
    Router,
    extract::{DefaultBodyLimit, Request},
    http::{Method, StatusCode},
    middleware::{self, Next},
    response::{IntoResponse, Response},
    routing::{delete, get, patch, post},
};
use tower_http::{
    services::{ServeDir, ServeFile},
    trace::TraceLayer,
};

use crate::{AppState, error::AppError};

pub fn router(state: AppState) -> Router {
    let api = Router::new()
        // Auth
        .route("/session", post(auth::login).delete(auth::logout))
        .route("/registration", post(auth::register))
        .route("/password", patch(auth::change_password))
        .route(
            "/password_reset",
            post(auth::request_reset).patch(auth::reset_password),
        )
        // Current user
        .route("/me", get(me::show).delete(me::destroy))
        .route("/me/update_location", patch(me::update_location))
        .route(
            "/me/update_profile",
            patch(me::update_profile)
                .layer(DefaultBodyLimit::max(me::MAX_AVATAR_BYTES + 64 * 1024)),
        )
        .route("/me/avatar", delete(me::destroy_avatar))
        .route("/me/applications", get(applications::mine))
        .route("/avatars/{user_id}", get(me::avatar))
        // Organizations
        .route(
            "/organizations",
            get(organizations::index).post(organizations::create),
        )
        .route(
            "/organizations/{id}",
            get(organizations::show).patch(organizations::update),
        )
        .route(
            "/organizations/{id}/participant_origins",
            get(organizations::participant_origins),
        )
        .route(
            "/organizations/{id}/projects",
            get(projects::index).post(projects::create),
        )
        .route("/admin/organizations", get(organizations::admin_index))
        .route(
            "/admin/organizations/{id}/approve",
            patch(organizations::admin_approve),
        )
        .route(
            "/admin/organizations/{id}/reject",
            patch(organizations::admin_reject),
        )
        // Projects & open calls
        .route(
            "/projects/{id}",
            get(projects::show)
                .patch(projects::update)
                .delete(projects::destroy),
        )
        .route("/projects/{id}/conclude", patch(projects::conclude))
        .route("/projects/{id}/funding", patch(funding::transition))
        .route("/projects/{id}/partners", post(funding::invite))
        .route("/projects/{id}/partners/{org_id}", delete(funding::remove))
        .route(
            "/projects/{id}/partners/{org_id}/accept",
            patch(funding::accept),
        )
        .route(
            "/projects/{id}/partners/{org_id}/decline",
            patch(funding::decline),
        )
        .route("/me/project_invitations", get(funding::my_invitations))
        .route(
            "/projects/{id}/applications",
            get(applications::index).post(applications::create),
        )
        .route("/applications/{id}", delete(applications::destroy))
        .route("/applications/{id}/accept", patch(applications::accept))
        .route("/applications/{id}/decline", patch(applications::decline))
        .route("/opportunities", get(projects::opportunities))
        // Partnerships
        .route(
            "/partnerships",
            get(partnerships::index).post(partnerships::create),
        )
        .route("/partnerships/{id}", delete(partnerships::destroy))
        .route("/partnerships/{id}/accept", patch(partnerships::accept))
        .route("/partnerships/{id}/decline", patch(partnerships::decline))
        // Participants & maps
        .route("/participants", get(participants::index))
        .route("/participants/{id}", get(participants::show))
        .route(
            "/participants/{id}/map_data",
            get(maps::participant_map_data),
        )
        .route("/alumni_map", get(maps::alumni_map))
        // Feature proposals (NGO owners propose + vote, admins triage)
        .route(
            "/feature_proposals",
            get(proposals::index).post(proposals::create),
        )
        .route(
            "/feature_proposals/{id}",
            get(proposals::show)
                .patch(proposals::update)
                .delete(proposals::destroy),
        )
        .route(
            "/feature_proposals/{id}/vote",
            post(proposals::vote).delete(proposals::unvote),
        )
        .fallback(|| async { AppError::NotFound })
        .layer(middleware::from_fn(require_ajax_header));

    let static_dir = state.config.static_dir.clone();
    let spa = ServeDir::new(&static_dir).fallback(ServeFile::new(static_dir.join("index.html")));

    Router::new()
        .nest("/api/v1", api)
        .route("/up", get(|| async { StatusCode::OK }))
        .fallback_service(spa)
        .layer(TraceLayer::new_for_http())
        .with_state(state)
}

/// CSRF protection: state-changing API calls must carry `X-Requested-With`.
/// Browsers can't add custom headers to cross-site requests without a CORS
/// preflight (which this server never approves), and the session cookie is
/// SameSite=Lax on top of that.
async fn require_ajax_header(req: Request, next: Next) -> Response {
    let safe = matches!(*req.method(), Method::GET | Method::HEAD | Method::OPTIONS);
    if !safe && !req.headers().contains_key("x-requested-with") {
        return AppError::forbidden("Missing X-Requested-With header").into_response();
    }
    next.run(req).await
}
