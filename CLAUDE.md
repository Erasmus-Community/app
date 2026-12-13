# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```sh
# Start everything (Rust API :3000 + Vite :5173 with /api proxy) → http://localhost:5173
bin/dev

# Individual processes
cargo run                       # API server (runs migrations on boot)
npx vite                        # frontend dev server

# Database
createdb erasmus_dev
cargo run -- migrate            # apply migrations only
cargo run -- seed               # seed an empty DB; `seed --reset` wipes and reseeds
                                # admin@example.com / demo@example.com (password123)

# Checks (no test suite yet)
cargo fmt --check && cargo clippy -- -D warnings
pnpm typecheck                  # tsc --noEmit
pnpm build                      # vite build → web/dist (served by the Rust binary)
```

On this Mac the Command Line Tools linker can't read the default macOS 27 SDK. `bin/dev` detects this and falls back
to the newest SDK that links; for plain `cargo` commands, prefix `SDKROOT=/Library/Developer/CommandLineTools/SDKs/MacOSX26.5.sdk`.

## Architecture

Rust (Axum 0.8 + SQLx 0.8, Postgres) API + React SPA in one repo, one deploy.

**Request flow:** Browser → Rust server. `/api/v1/*` → JSON handlers in `server/src/routes/`. `/up` → health check. Everything else → static files from `STATIC_DIR` (default `web/dist`) with `index.html` fallback for React Router. In dev, Vite on :5173 proxies `/api` to :3000.

**Auth:** encrypted cookie `erasmus_session` holding the user id (`auth::sign_in` / `auth::sign_out`). Guards are extractors in `server/src/auth.rs`, used as handler arguments:
- `MaybeUser` — optional (public endpoints: alumni map, participant map_data)
- `AuthUser` — `require_login` (401) — `/me`, password, org create/show
- `ApprovedUser` — login + admin or member of an approved org (403 with `{error, status}` otherwise) — most endpoints
- `AdminUser` — platform admins

Non-GET `/api` requests must send `X-Requested-With` (CSRF guard in `routes/mod.rs`); `shared/api/client.ts` does this.

**Backend conventions:**
- Runtime-checked SQL (`sqlx::query_as` + `FromRow`), no compile-time macros, so builds don't need a DB. Dynamic filters use `QueryBuilder`.
- `params::Params` reads JSON bodies leniently (strings/numbers/null, `{ project: {...} }` or top-level), mirroring Rails params. Updates only touch keys that are present.
- Validations live on model structs (`models.rs`) and return Rails-style full messages; `error::check(errors)?` turns them into 422 `{ "errors": [...] }`. Single errors use `{ "error": "..." }`.
- JSON shapes live in `serializers.rs` (`me`, `organization(contact)`, `project(participants, with_org)`, `partnership`). Keep them in sync with `web/src/features/*/types.ts`.
- Authorization stays in handlers (`user.owner_of(db, org_id)` etc.).
- Schema changes: add a new file in `server/migrations/` (never edit applied ones).

## Frontend structure

```
web/
  index.html
  src/
    main.tsx                        # entry
    App.tsx                         # BrowserRouter, AuthContext, Nav, Protected, all routes
    styles/application.css          # Tailwind v4 + component classes
    features/
      auth/                         # Login, Register, Waitlist, Landing, Terms + types.ts
      map/                          # AlumniMap, ParticipantMap, OrgHeatmap + types.ts, constants.ts
      organization/                 # RegisterOrganization, OrgProfile
      opportunities/                # OpportunitiesBoard (open calls + my applications)
      participants/                 # ParticipantsDirectory
      partners/                     # PartnersPage
      profile/                      # Account, LocationForm, ParticipantProfile
      proposals/                    # Feature proposals: list + vote, builder (live preview), detail + admin triage
      upcoming/                     # MOCK: UpcomingProjects list + FlightsMap (frontend-only, mockData.ts)
      explore/                      # MOCK: /app/explore hub, org + participant directories/profiles; data/ holds fictional
                                    #   datasets + reference.ts (Erasmus+ taxonomies: OID/PIC, KA codes, Youthpass, CEFR, distance bands)
    shared/
      api/client.ts                 # apiClient (get/post/patch/delete; sends X-Requested-With)
      ui/                           # Button, TextField, Select, TextArea, Checkbox, ...
      constants/countries.ts        # COUNTRIES + countryName()
    types.ts / constants.ts / api.ts  # shims — re-export from features/shared; don't add new code here
```

New features go in `features/<name>/` with co-located `types.ts` and `constants.ts`. `useAuth()` gives `{ me, setMe, loading }`; `me` comes from `GET /api/v1/me`.

The map route (`/app/alumni-map`) hides the nav by default. `AppRoutes` owns nav visibility state; `Protected` passes it down.

## Data model key points

See `docs/ARCHITECTURE.md` and `docs/database.drawio`.

- Org membership via `memberships` (role `owner`|`participant`); a user owns at most one org (partial unique index).
- `projects` have a derived `phase` (`draft`|`upcoming`|`ongoing`|`past`, from dates) and `concluded_at`, set by the host NGO
  once a past project is wrapped up. `categories` (projects + orgs) are the Erasmus+ priorities in `models::CATEGORIES`.
- `projects.funding_status` (`preparing` → `submitted` → `approved`|`rejected`; `reopen` goes back to preparing) is the
  Erasmus+ grant application stage. Only `approved` projects recruit, run and can be concluded; unfunded ones are
  visible only to the host's members, accepted partners and consortium orgs (`funding::can_view_unfunded`).
  Submitting needs a confirmed `project_partners` row and every `models::SUBMISSION_STEPS` key ticked off.
- `projects.recruitment_status` (`closed`|`open`|`urgent`|`full`) + `spots` power the open-calls board; `models::close_if_full` flips to `full`.
- Accepting a `project_application` inserts `project_participants` + participant `memberships` in one transaction.
- `partnerships` connect two orgs; unique on `LEAST/GREATEST(requester_id, receiver_id)`. Accepted partners see each other's contact info and "connections"-only map pins.
- `organizations.status` (`waitlisted` → `approved`|`rejected`) gates access; admins bypass.
- Avatars are stored in `user_avatars` (bytea) and served at `/api/v1/avatars/:user_id?v=<timestamp>`.
- All FKs cascade on delete.

## Routes

```
POST   /api/v1/session                        # login
DELETE /api/v1/session                        # logout
POST   /api/v1/registration                   # sign up
GET    /api/v1/me                             # current user + owned org
DELETE /api/v1/me                             # GDPR delete
PATCH  /api/v1/me/update_location             # location + bio + languages/expertises
PATCH  /api/v1/me/update_profile              # name (JSON) and/or avatar (multipart)
DELETE /api/v1/me/avatar
GET    /api/v1/me/applications                # my project applications
GET    /api/v1/avatars/:user_id
GET    /api/v1/organizations                  # approved-org directory (q/country/expertise/key_action/category)
POST   /api/v1/organizations                  # create org (owner = current user)
GET    /api/v1/organizations/:id              # profile + projects + viewer_role + viewer_partnership
PATCH  /api/v1/organizations/:id              # owner only; website/description/key_actions/expertises/languages/categories
GET    /api/v1/organizations/:id/participant_origins
GET    /api/v1/organizations/:id/projects
POST   /api/v1/organizations/:id/projects     # owner only
GET    /api/v1/projects/:id                   # project page (participants for members/partners/participants)
PATCH  /api/v1/projects/:id                   # owner only
PATCH  /api/v1/projects/:id/conclude          # owner only, past funded projects; { concluded: bool }
PATCH  /api/v1/projects/:id/funding           # owner; { action: submit|approve|reject|reopen, grant_amount, decision_note }
POST   /api/v1/projects/:id/partners          # owner, while preparing; { organization_id, message }
DELETE /api/v1/projects/:id/partners/:org_id  # owner or the invited org
PATCH  /api/v1/projects/:id/partners/:org_id/accept|decline  # invited org's owner
GET    /api/v1/me/project_invitations         # consortium invitations for my org
DELETE /api/v1/projects/:id                   # owner only
GET    /api/v1/projects/:id/applications      # owner only
POST   /api/v1/projects/:id/applications      # apply to an open call
PATCH  /api/v1/applications/:id/accept        # owner only
PATCH  /api/v1/applications/:id/decline       # owner only
DELETE /api/v1/applications/:id               # withdraw own pending application
GET    /api/v1/opportunities                  # open calls (urgent first, ended excluded; q/venue_country/project_type/key_action/category/urgent)
GET    /api/v1/partnerships                   # partners + incoming/outgoing (approved owner only)
POST   /api/v1/partnerships                   # { organization_id, message }
PATCH  /api/v1/partnerships/:id/accept        # receiver only
PATCH  /api/v1/partnerships/:id/decline       # receiver only
DELETE /api/v1/partnerships/:id               # either side
GET    /api/v1/participants                   # directory (q/country/language/expertise/organization_id)
GET    /api/v1/participants/:id
GET    /api/v1/participants/:id/map_data      # public
GET    /api/v1/alumni_map                     # public; connections-aware
PATCH  /api/v1/password
POST   /api/v1/password_reset                 # emails a link to {APP_URL}/reset-password?token=
PATCH  /api/v1/password_reset
GET    /api/v1/admin/organizations            # ?status=
PATCH  /api/v1/admin/organizations/:id/approve
PATCH  /api/v1/admin/organizations/:id/reject
GET    /api/v1/feature_proposals              # approved-org owners + admins (q/area/status/mine/sort=top|new)
POST   /api/v1/feature_proposals              # org owner; the proposing org auto-votes
GET    /api/v1/feature_proposals/:id
PATCH  /api/v1/feature_proposals/:id          # author while "submitted"; admin also sets status/admin_note
DELETE /api/v1/feature_proposals/:id          # author while "submitted", or admin
POST   /api/v1/feature_proposals/:id/vote     # one vote per org (DELETE to remove)
GET    /up
```

## CSS

Tailwind v4 via `@tailwindcss/vite`. Custom tokens in `web/src/styles/application.css`: `--color-eu-blue: #1f4e9c`, `--color-eu-yellow: #ffd617`. Component classes in `@layer components`: `.nav`, `.card`, `.btn`, `.btn.secondary`, `.btn.danger`, `.badge`, `.badge.open/.urgent/.pending`, `.container`, `.container.wide`, `.muted`, `.error`, `.row`, `.filters`, `.tabs`, `ul.clean`.
