-- Pre-submission stage: a project is an Erasmus+ grant application until the
-- National Agency approves it (then it has budget and can run) or rejects it.

ALTER TABLE projects
    -- Existing projects already ran or are running, so they count as funded.
    ADD COLUMN funding_status          TEXT        NOT NULL DEFAULT 'approved'
                                       CHECK (funding_status IN ('preparing', 'submitted', 'approved', 'rejected')),
    ADD COLUMN submission_deadline     DATE,
    -- Where the application form is filled in (e.g. the Erasmus+ application platform)
    ADD COLUMN application_url         TEXT,
    -- Form ID / project number returned by the platform
    ADD COLUMN application_reference   TEXT,
    -- Keys of `models::SUBMISSION_STEPS` the owner has ticked off
    ADD COLUMN submission_steps_done   TEXT[]      NOT NULL DEFAULT '{}',
    ADD COLUMN submitted_at            TIMESTAMPTZ,
    ADD COLUMN decided_at              TIMESTAMPTZ,
    -- Awarded grant in whole euros
    ADD COLUMN grant_amount            INTEGER     CHECK (grant_amount >= 0),
    ADD COLUMN decision_note           TEXT;
CREATE INDEX index_projects_on_funding_status ON projects (funding_status);

-- Partner organizations of one project (the consortium), separate from the
-- org-level `partnerships` network.
CREATE TABLE project_partners (
    id              BIGSERIAL PRIMARY KEY,
    project_id      BIGINT      NOT NULL REFERENCES projects (id) ON DELETE CASCADE,
    organization_id BIGINT      NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    status          TEXT        NOT NULL DEFAULT 'invited'
                    CHECK (status IN ('invited', 'confirmed', 'declined')),
    message         TEXT,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    UNIQUE (project_id, organization_id)
);
CREATE INDEX index_project_partners_on_organization_id ON project_partners (organization_id);
