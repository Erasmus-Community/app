//! Seed data for feature proposals (called from `seed::run`).

use rand::{Rng, seq::IndexedRandom};
use sqlx::PgPool;

struct Sample {
    title: &'static str,
    area: &'static str,
    audience: &'static str,
    priority: &'static str,
    status: &'static str,
    problem: &'static str,
    solution: &'static str,
    stories: &'static [&'static str],
    criteria: &'static [&'static str],
    admin_note: Option<&'static str>,
}

const SAMPLES: &[Sample] = &[
    Sample {
        title: "Shared packing list per project",
        area: "projects",
        audience: "participants",
        priority: "nice_to_have",
        status: "submitted",
        problem: "Every exchange we re-send the same 'what to bring' email and participants still \
                  forget adapters, EHIC cards and traditional food for the intercultural night.",
        solution: "Let the host NGO attach a checklist to a project. Participants tick items off \
                   and the sending NGO sees who is not ready a week before departure.",
        stories: &[
            "As a host NGO I want to publish one packing list so that every group gets the same info",
            "As a participant I want to tick items off so that I know I'm ready",
        ],
        criteria: &[
            "Host NGO can add/remove checklist items on a project",
            "Participants see the list on the project page",
            "Sending NGOs see a readiness count per participant",
        ],
        admin_note: None,
    },
    Sample {
        title: "Youthpass certificate tracking",
        area: "participants",
        audience: "ngos",
        priority: "critical",
        status: "planned",
        problem: "We lose track of which participants already received their Youthpass and have \
                  to chase it months later for the final report.",
        solution: "Add a Youthpass status per participant per project (not started / drafted / \
                   issued) with an export for the final report.",
        stories: &[
            "As a host NGO I want to see who is missing a Youthpass so that I can close the project on time",
        ],
        criteria: &[
            "Status visible on the project participant list",
            "CSV export with participant name, country and Youthpass status",
        ],
        admin_note: Some("Planned for the reporting milestone, right after dissemination."),
    },
    Sample {
        title: "Partner search by missing country",
        area: "partners",
        audience: "ngos",
        priority: "important",
        status: "under_review",
        problem: "When a partner drops out of a KA1 application we need a replacement from a \
                  specific country within days, and the directory only filters by our own criteria.",
        solution: "On a project, mark which countries are missing and show NGOs from those \
                   countries that have capacity, with a one-click partnership request.",
        stories: &[],
        criteria: &[
            "Project owner can list missing countries",
            "Matching NGOs are suggested on the project page",
        ],
        admin_note: None,
    },
    Sample {
        title: "Offline mode for the daily schedule",
        area: "projects",
        audience: "participants",
        priority: "important",
        status: "submitted",
        problem: "Venues in rural areas often have no Wi-Fi, so participants can't check what \
                  session is next.",
        solution: "Make the project schedule available offline once it has been opened once.",
        stories: &[],
        criteria: &[],
        admin_note: None,
    },
    Sample {
        title: "Dissemination gallery on the public NGO page",
        area: "dissemination",
        audience: "everyone",
        priority: "nice_to_have",
        status: "declined",
        problem: "Funders ask for proof of dissemination and we keep sending Drive links.",
        solution: "Show photos and outputs from concluded projects on our public profile.",
        stories: &[],
        criteria: &[],
        admin_note: Some(
            "Folded into the dissemination feature on concluded projects, so closing this one as a duplicate.",
        ),
    },
];

pub async fn run(db: &PgPool, approved_orgs: &[i64]) -> anyhow::Result<()> {
    let mut rng = rand::rng();
    for (i, s) in SAMPLES.iter().enumerate() {
        let Some(&org_id) = approved_orgs.get(i % approved_orgs.len().max(1)) else {
            break;
        };
        let author: i64 = sqlx::query_scalar(
            "SELECT user_id FROM memberships WHERE organization_id = $1 AND role = 'owner'",
        )
        .bind(org_id)
        .fetch_one(db)
        .await?;
        let id: i64 = sqlx::query_scalar(
            "INSERT INTO feature_proposals (organization_id, author_id, title, area, audience, \
             priority, problem, solution, user_stories, acceptance_criteria, status, admin_note, \
             created_at) \
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, \
                     now() - make_interval(days => $13)) RETURNING id",
        )
        .bind(org_id)
        .bind(author)
        .bind(s.title)
        .bind(s.area)
        .bind(s.audience)
        .bind(s.priority)
        .bind(s.problem)
        .bind(s.solution)
        .bind(s.stories)
        .bind(s.criteria)
        .bind(s.status)
        .bind(s.admin_note)
        .bind(rng.random_range(1..60_i32))
        .fetch_one(db)
        .await?;

        // The proposer votes, plus a random handful of other NGOs.
        let n = rng.random_range(0..approved_orgs.len());
        let mut voters: Vec<i64> = approved_orgs
            .choose_multiple(&mut rng, n)
            .copied()
            .collect();
        voters.push(org_id);
        for voter in voters {
            sqlx::query(
                "INSERT INTO feature_proposal_votes (proposal_id, organization_id) \
                 VALUES ($1, $2) ON CONFLICT DO NOTHING",
            )
            .bind(id)
            .bind(voter)
            .execute(db)
            .await?;
        }
    }
    Ok(())
}
