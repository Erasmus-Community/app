# Architecture & Data Model

## Stack

- Rust API server: [Axum 0.8](https://docs.rs/axum) + [SQLx 0.8](https://docs.rs/sqlx) on PostgreSQL 14+
- React 19 SPA (TypeScript, React Router, Tailwind v4) built with Vite
- One repo, one deploy: the Rust binary serves `/api/v1/*` and the built SPA (`web/dist`) for every other path
- Session auth: encrypted, HttpOnly, SameSite=Lax cookie holding the user id; passwords hashed with bcrypt
- CSRF: state-changing `/api` calls must send `X-Requested-With` (the React client always does)
- Migrations run automatically when the server starts

## Layout

```
server/
  migrations/                 # SQLx migrations (plain SQL)
  src/
    main.rs                   # config (env), pool, migrations, CLI: serve | migrate | seed [--reset]
    auth.rs                   # session cookie + guards: MaybeUser, AuthUser, ApprovedUser, AdminUser
    models.rs                 # row structs, shared queries, validations
    serializers.rs            # JSON shapes (me, organization, project, partnership)
    params.rs                 # lenient Rails-style params over a JSON body
    error.rs                  # AppError → { error } / { errors: [] } responses
    mailer.rs                 # password-reset mail (SMTP, or logged in dev)
    seed.rs                   # development data
    routes/                   # one module per resource; router in routes/mod.rs
web/
  index.html
  src/                        # React app (see CLAUDE.md for feature layout)
```

## Data model

See [database.drawio](database.drawio) for the diagram.

```
users
  name, email (unique on lower(email)), password_digest, admin,
  bio, current_city, current_country(ISO2), latitude, longitude,
  map_visibility: everyone|connections, languages text[], expertises text[],
  reset_password_token (SHA-256 of the emailed token), reset_password_sent_at

user_avatars                     # one image per user, stored in Postgres
  user_id PK/FK, content_type, data bytea

organizations
  name, country(ISO2), oid, website, description,
  status: waitlisted|approved|rejected, key_actions/expertises/languages text[]

memberships                      # user ↔ organization
  user_id, organization_id, role: owner|participant
  unique (user_id, organization_id); a user owns at most one org (partial unique index)

partnerships                     # organization ↔ organization
  requester_id, receiver_id, status: pending|accepted|declined, message
  unique on (LEAST, GREATEST) of the pair; no self-partnerships

projects
  organization_id, title, project_type, key_action, venue_country,
  starts_on, ends_on, description, recruitment_status: closed|open|urgent|full, spots

project_participants             # user ↔ project
project_applications             # user applies to a recruiting project
  status: pending|accepted|declined, message; unique (project_id, user_id)
```

All foreign keys are `ON DELETE CASCADE`.

## Key rules

- Most endpoints require the user to be an admin or a member of an approved organization (`ApprovedUser`). `/me`, org creation/profile and password endpoints only need a login; the alumni map, participant map pins and password reset are public.
- Contact details (OID, member emails) are serialized only for the viewer's own org or an accepted partner.
- "connections"-only map pins are visible to members of the same org or of accepted partner orgs.
- Accepting an application adds a project participant + participant membership in one transaction, and flips the project to `full` once spots run out.
- Deleting your account (GDPR) also deletes an owned organization that has no members left.
