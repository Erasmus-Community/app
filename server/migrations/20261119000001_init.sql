-- Initial schema for the Rust backend.
-- Mirrors the former Rails schema (2026_07_06_000004) with three differences:
--   * ON DELETE CASCADE replaces Rails `dependent: :destroy`
--   * CHECK constraints guard the enum-like status columns
--   * user_avatars replaces the three Active Storage tables

CREATE TABLE users (
    id                     BIGSERIAL PRIMARY KEY,
    name                   TEXT        NOT NULL,
    email                  TEXT        NOT NULL,
    password_digest        TEXT        NOT NULL,
    admin                  BOOLEAN     NOT NULL DEFAULT false,
    bio                    TEXT,
    current_city           TEXT,
    current_country        VARCHAR(2),
    latitude               NUMERIC(10, 6),
    longitude              NUMERIC(10, 6),
    map_visibility         TEXT        NOT NULL DEFAULT 'everyone'
                           CHECK (map_visibility IN ('everyone', 'connections')),
    languages              TEXT[]      NOT NULL DEFAULT '{}',
    expertises             TEXT[]      NOT NULL DEFAULT '{}',
    -- SHA-256 hex digest of the emailed token (the raw token is never stored)
    reset_password_token   TEXT,
    reset_password_sent_at TIMESTAMPTZ,
    created_at             TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX index_users_on_lower_email          ON users (lower(email));
CREATE UNIQUE INDEX index_users_on_reset_password_token ON users (reset_password_token);
CREATE INDEX index_users_on_current_country ON users (current_country);
CREATE INDEX index_users_on_map_visibility  ON users (map_visibility);
CREATE INDEX index_users_on_languages       ON users USING gin (languages);
CREATE INDEX index_users_on_expertises      ON users USING gin (expertises);

CREATE TABLE user_avatars (
    user_id      BIGINT      PRIMARY KEY REFERENCES users (id) ON DELETE CASCADE,
    content_type TEXT        NOT NULL,
    data         BYTEA       NOT NULL,
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE organizations (
    id          BIGSERIAL PRIMARY KEY,
    name        TEXT        NOT NULL,
    country     TEXT        NOT NULL,
    oid         TEXT,
    website     TEXT,
    description TEXT,
    status      TEXT        NOT NULL DEFAULT 'waitlisted'
                CHECK (status IN ('waitlisted', 'approved', 'rejected')),
    key_actions TEXT[]      NOT NULL DEFAULT '{}',
    expertises  TEXT[]      NOT NULL DEFAULT '{}',
    languages   TEXT[]      NOT NULL DEFAULT '{}',
    created_at  TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at  TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX index_organizations_on_country     ON organizations (country);
CREATE INDEX index_organizations_on_status      ON organizations (status);
CREATE INDEX index_organizations_on_key_actions ON organizations USING gin (key_actions);
CREATE INDEX index_organizations_on_expertises  ON organizations USING gin (expertises);

CREATE TABLE memberships (
    id              BIGSERIAL PRIMARY KEY,
    user_id         BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    organization_id BIGINT      NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    role            TEXT        NOT NULL DEFAULT 'participant'
                    CHECK (role IN ('owner', 'participant')),
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (user_id, organization_id)
);
CREATE INDEX index_memberships_on_organization_id ON memberships (organization_id);
CREATE INDEX index_memberships_on_role            ON memberships (role);
-- A user can own at most one organization.
CREATE UNIQUE INDEX index_memberships_one_owned_org ON memberships (user_id) WHERE role = 'owner';

CREATE TABLE partnerships (
    id           BIGSERIAL PRIMARY KEY,
    requester_id BIGINT      NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    receiver_id  BIGINT      NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    status       TEXT        NOT NULL DEFAULT 'pending'
                 CHECK (status IN ('pending', 'accepted', 'declined')),
    message      TEXT,
    created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
    CHECK (requester_id <> receiver_id)
);
-- One row per org pair, whichever side asked first.
CREATE UNIQUE INDEX index_partnerships_on_org_pair
    ON partnerships (LEAST(requester_id, receiver_id), GREATEST(requester_id, receiver_id));
CREATE INDEX index_partnerships_on_requester_id ON partnerships (requester_id);
CREATE INDEX index_partnerships_on_receiver_id  ON partnerships (receiver_id);
CREATE INDEX index_partnerships_on_status       ON partnerships (status);

CREATE TABLE projects (
    id                 BIGSERIAL PRIMARY KEY,
    organization_id    BIGINT      NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    title              TEXT        NOT NULL,
    project_type       TEXT        NOT NULL,
    key_action         TEXT        NOT NULL,
    venue_country      VARCHAR(2),
    starts_on          DATE,
    ends_on            DATE,
    description        TEXT,
    recruitment_status TEXT        NOT NULL DEFAULT 'closed'
                       CHECK (recruitment_status IN ('closed', 'open', 'urgent', 'full')),
    spots              INTEGER     CHECK (spots > 0),
    created_at         TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at         TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX index_projects_on_organization_id    ON projects (organization_id);
CREATE INDEX index_projects_on_key_action         ON projects (key_action);
CREATE INDEX index_projects_on_project_type       ON projects (project_type);
CREATE INDEX index_projects_on_recruitment_status ON projects (recruitment_status);

CREATE TABLE project_participants (
    id         BIGSERIAL PRIMARY KEY,
    project_id BIGINT      NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, user_id)
);
CREATE INDEX index_project_participants_on_user_id ON project_participants (user_id);

CREATE TABLE project_applications (
    id         BIGSERIAL PRIMARY KEY,
    project_id BIGINT      NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    user_id    BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    status     TEXT        NOT NULL DEFAULT 'pending'
               CHECK (status IN ('pending', 'accepted', 'declined')),
    message    TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, user_id)
);
CREATE INDEX index_project_applications_on_user_id ON project_applications (user_id);
CREATE INDEX index_project_applications_on_status  ON project_applications (status);
