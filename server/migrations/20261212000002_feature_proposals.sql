-- NGOs propose features for the platform; other NGOs upvote; admins triage.

CREATE TABLE feature_proposals (
    id                  BIGSERIAL PRIMARY KEY,
    organization_id     BIGINT      NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    author_id           BIGINT      NOT NULL REFERENCES users (id) ON DELETE CASCADE,
    title               TEXT        NOT NULL,
    area                TEXT        NOT NULL
                        CHECK (area IN ('projects', 'participants', 'partners', 'maps',
                                        'dissemination', 'reputation', 'admin', 'other')),
    audience            TEXT        NOT NULL DEFAULT 'ngos'
                        CHECK (audience IN ('ngos', 'participants', 'everyone')),
    priority            TEXT        NOT NULL DEFAULT 'important'
                        CHECK (priority IN ('nice_to_have', 'important', 'critical')),
    problem             TEXT        NOT NULL,
    solution            TEXT        NOT NULL,
    user_stories        TEXT[]      NOT NULL DEFAULT '{}',
    acceptance_criteria TEXT[]      NOT NULL DEFAULT '{}',
    status              TEXT        NOT NULL DEFAULT 'submitted'
                        CHECK (status IN ('submitted', 'under_review', 'planned',
                                          'in_progress', 'shipped', 'declined')),
    admin_note          TEXT,
    created_at          TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at          TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX index_feature_proposals_on_organization_id ON feature_proposals (organization_id);
CREATE INDEX index_feature_proposals_on_status          ON feature_proposals (status);
CREATE INDEX index_feature_proposals_on_area            ON feature_proposals (area);

-- One vote per organization per proposal.
CREATE TABLE feature_proposal_votes (
    proposal_id     BIGINT      NOT NULL REFERENCES feature_proposals (id) ON DELETE CASCADE,
    organization_id BIGINT      NOT NULL REFERENCES organizations (id) ON DELETE CASCADE,
    created_at      TIMESTAMPTZ NOT NULL DEFAULT now(),
    PRIMARY KEY (proposal_id, organization_id)
);
CREATE INDEX index_feature_proposal_votes_on_organization_id
    ON feature_proposal_votes (organization_id);
