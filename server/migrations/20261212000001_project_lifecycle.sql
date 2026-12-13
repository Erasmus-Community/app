-- Project lifecycle: objectives, Erasmus+ priority categories and NGO conclusion.

ALTER TABLE projects
    ADD COLUMN objectives   TEXT[]      NOT NULL DEFAULT '{}',
    ADD COLUMN categories   TEXT[]      NOT NULL DEFAULT '{}',
    -- Set by the host NGO once a past project is wrapped up (gates dissemination).
    ADD COLUMN concluded_at TIMESTAMPTZ;
CREATE INDEX index_projects_on_categories ON projects USING gin (categories);
CREATE INDEX index_projects_on_ends_on    ON projects (ends_on);

ALTER TABLE organizations
    ADD COLUMN categories TEXT[] NOT NULL DEFAULT '{}';
CREATE INDEX index_organizations_on_categories ON organizations USING gin (categories);
