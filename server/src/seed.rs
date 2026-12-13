//! Development seed data: `cargo run -- seed [--reset]`.
//! Logins: admin@example.com / demo@example.com / owner.<org-slug>@example.com
//! / participant<N>@example.com — all with password "password123".

use anyhow::bail;
use chrono::{Duration, Utc};
use fake::{
    Fake,
    faker::{
        address::en::CityName,
        lorem::en::{Paragraph, Sentence},
        name::en::Name,
    },
};
use rand::{Rng, seq::IndexedRandom};
use sqlx::PgPool;

use crate::models::{CATEGORIES, EXPERTISES, SUBMISSION_STEPS, hash_password};

const PASSWORD: &str = "password123";
const KEY_ACTIONS: &[&str] = &["KA1", "KA2", "KA3"];
const PROJECT_TYPES: &[&str] = &[
    "youth_exchange",
    "training_course",
    "strategic_partnership",
    "job_shadowing",
];
const ORG_EXPERTISES: &[&str] = &[
    "youth_work",
    "intercultural_dialogue",
    "non_formal_education",
    "environment",
    "digital_skills",
    "arts",
    "social_inclusion",
    "volunteering",
    "entrepreneurship",
    "youth_policy",
];
const ORG_LANGUAGES: &[&str] = &[
    "EN", "DE", "FR", "ES", "PT", "IT", "PL", "RO", "FI", "SV", "NL", "EL",
];
const USER_LANGUAGES: &[&str] = &[
    "german",
    "french",
    "spanish",
    "portuguese",
    "italian",
    "polish",
    "romanian",
    "finnish",
    "greek",
    "croatian",
    "dutch",
];
const VENUES: &[&str] = &[
    "AT", "BE", "BG", "CY", "CZ", "DE", "DK", "EE", "ES", "FI", "FR", "GR", "HR", "HU", "IE", "IS",
    "IT", "LI", "LT", "LU", "LV", "MK", "MT", "NL", "NO", "PL", "PT", "RO", "RS", "SE", "SI", "SK",
    "TR",
];

fn centroid(country: &str) -> (f64, f64) {
    match country {
        "AT" => (47.52, 14.55),
        "BE" => (50.50, 4.47),
        "DE" => (51.17, 10.45),
        "ES" => (40.46, -3.75),
        "FI" => (61.92, 25.75),
        "FR" => (46.23, 2.21),
        "GR" => (39.07, 21.82),
        "HR" => (45.10, 15.20),
        "IT" => (41.87, 12.57),
        "LT" => (55.17, 23.88),
        "NL" => (52.13, 5.29),
        "PL" => (51.92, 19.15),
        "PT" => (39.40, -8.22),
        "RO" => (45.94, 24.97),
        _ => (50.0, 10.0),
    }
}

const ORGS: &[(&str, &str, &str)] = &[
    ("YouthConnect Portugal", "PT", "approved"),
    ("Green Generation Poland", "PL", "approved"),
    ("Solidarity Corps Deutschland", "DE", "approved"),
    ("Creative Minds Romania", "RO", "approved"),
    ("Nordic Youth Forum", "FI", "approved"),
    ("Horizonte Joven España", "ES", "approved"),
    ("Mladi Most Croatia", "HR", "approved"),
    ("Athens Youth Lab", "GR", "approved"),
    ("Baltic Bridge Lithuania", "LT", "waitlisted"),
];

fn pick(rng: &mut impl Rng, items: &[&str], min: usize, max: usize) -> Vec<String> {
    let n = rng.random_range(min..=max);
    items
        .choose_multiple(rng, n)
        .map(|s| s.to_string())
        .collect()
}

fn slug(name: &str) -> String {
    let ascii: String = name
        .to_lowercase()
        .chars()
        .map(|c| match c {
            'á' | 'à' | 'ã' | 'â' => 'a',
            'é' | 'ê' => 'e',
            'í' => 'i',
            'ó' | 'õ' => 'o',
            'ú' => 'u',
            'ñ' => 'n',
            c => c,
        })
        .collect();
    ascii
        .split(|c: char| !c.is_ascii_alphanumeric())
        .filter(|s| !s.is_empty())
        .collect::<Vec<_>>()
        .join(".")
}

pub async fn run(db: &PgPool, reset: bool) -> anyhow::Result<()> {
    let existing: i64 = sqlx::query_scalar("SELECT count(*) FROM users")
        .fetch_one(db)
        .await?;
    if existing > 0 && !reset {
        bail!("database already has {existing} users; run `seed --reset` to wipe and reseed");
    }
    sqlx::query(
        "TRUNCATE users, user_avatars, organizations, memberships, partnerships, projects, \
         project_participants, project_applications RESTART IDENTITY CASCADE",
    )
    .execute(db)
    .await?;

    let digest = hash_password(PASSWORD).await?;
    let mut rng = rand::rng();

    let create_user = async |rng: &mut rand::rngs::ThreadRng,
                             email: String,
                             name: String,
                             country: &str,
                             admin: bool|
           -> anyhow::Result<i64> {
        let (lat, lng) = centroid(country);
        let id = sqlx::query_scalar(
            "INSERT INTO users (email, name, password_digest, admin, current_city, current_country, \
             latitude, longitude, bio) VALUES ($1, $2, $3, $4, $5, $6, $7::numeric, $8::numeric, $9) \
             RETURNING id",
        )
        .bind(email)
        .bind(name)
        .bind(&digest)
        .bind(admin)
        .bind(CityName().fake_with_rng::<String, _>(rng))
        .bind(country)
        .bind(lat + rng.random_range(-2.5..2.5))
        .bind(lng + rng.random_range(-2.5..2.5))
        .bind(Sentence(10..14).fake_with_rng::<String, _>(rng))
        .fetch_one(db)
        .await?;
        Ok(id)
    };

    create_user(
        &mut rng,
        "admin@example.com".into(),
        "Admin".into(),
        "BE",
        true,
    )
    .await?;
    let demo = create_user(
        &mut rng,
        "demo@example.com".into(),
        "Demo User".into(),
        "PT",
        false,
    )
    .await?;

    let mut approved_orgs = Vec::new();
    for (name, country, status) in ORGS {
        let org_id: i64 = sqlx::query_scalar(
            "INSERT INTO organizations (name, country, status, oid, website, description, \
             key_actions, expertises, languages, categories) \
             VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10) \
             RETURNING id",
        )
        .bind(name)
        .bind(country)
        .bind(status)
        .bind(format!("E{}", rng.random_range(10_000_000..99_999_999)))
        .bind(format!("https://www.{}.org", slug(name).replace('.', "-")))
        .bind(Paragraph(3..4).fake_with_rng::<String, _>(&mut rng))
        .bind(pick(&mut rng, KEY_ACTIONS, 1, 2))
        .bind(pick(&mut rng, ORG_EXPERTISES, 2, 4))
        .bind({
            let mut langs = vec!["EN".to_string()];
            langs.extend(
                pick(&mut rng, ORG_LANGUAGES, 2, 2)
                    .into_iter()
                    .filter(|l| l != "EN"),
            );
            langs
        })
        .bind(pick(&mut rng, CATEGORIES, 1, 3))
        .fetch_one(db)
        .await?;
        let owner_name: String = Name().fake_with_rng(&mut rng);
        let owner = create_user(
            &mut rng,
            format!("owner.{}@example.com", slug(name)),
            owner_name,
            country,
            false,
        )
        .await?;
        sqlx::query(
            "INSERT INTO memberships (user_id, organization_id, role) VALUES ($1, $2, 'owner')",
        )
        .bind(owner)
        .bind(org_id)
        .execute(db)
        .await?;
        if *status == "approved" {
            approved_orgs.push(org_id);
        }
    }

    let countries = [
        "PT", "PL", "DE", "RO", "FI", "ES", "HR", "GR", "AT", "FR", "IT", "NL",
    ];
    let mut participants = Vec::new();
    for i in 0..20 {
        let name: String = Name().fake_with_rng(&mut rng);
        participants.push(
            create_user(
                &mut rng,
                format!("participant{}@example.com", i + 1),
                name,
                countries[i % countries.len()],
                false,
            )
            .await?,
        );
    }
    let mut attendees_pool = participants.clone();
    attendees_pool.push(demo);

    // Projects with attendees (attendees become participant members of the org).
    let today = Utc::now().date_naive();
    for &org_id in &approved_orgs {
        for _ in 0..rng.random_range(2..=3) {
            let starts = today + Duration::days(rng.random_range(-730..=180));
            let ends = starts + Duration::days(rng.random_range(5..=14));
            let objectives: Vec<String> = (0..rng.random_range(2..=4))
                .map(|_| {
                    Sentence(5..9)
                        .fake_with_rng::<String, _>(&mut rng)
                        .trim_end_matches('.')
                        .to_string()
                })
                .collect();
            // Most past projects have been wrapped up by their NGO.
            let concluded_at = (ends < today && rng.random_bool(0.7)).then(Utc::now);
            let title: String = Sentence(4..5).fake_with_rng(&mut rng);
            let project_id: i64 = sqlx::query_scalar(
                "INSERT INTO projects (organization_id, title, project_type, key_action, \
                 venue_country, starts_on, ends_on, description, objectives, categories, \
                 concluded_at) \
                 VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11) RETURNING id",
            )
            .bind(org_id)
            .bind(title.trim_end_matches('.'))
            .bind(*PROJECT_TYPES.choose(&mut rng).unwrap())
            .bind(*KEY_ACTIONS.choose(&mut rng).unwrap())
            .bind(*VENUES.choose(&mut rng).unwrap())
            .bind(starts)
            .bind(ends)
            .bind(Paragraph(2..3).fake_with_rng::<String, _>(&mut rng))
            .bind(objectives)
            .bind(pick(&mut rng, CATEGORIES, 1, 3))
            .bind(concluded_at)
            .fetch_one(db)
            .await?;
            let n = rng.random_range(3..=6);
            for &user_id in attendees_pool.choose_multiple(&mut rng, n) {
                sqlx::query(
                    "INSERT INTO project_participants (project_id, user_id) VALUES ($1, $2)",
                )
                .bind(project_id)
                .bind(user_id)
                .execute(db)
                .await?;
                sqlx::query(
                    "INSERT INTO memberships (user_id, organization_id, role) VALUES ($1, $2, 'participant') \
                     ON CONFLICT DO NOTHING",
                )
                .bind(user_id)
                .bind(org_id)
                .execute(db)
                .await?;
            }
        }
    }

    // Grant applications: each approved org has one in the works and one that was
    // rejected (most Erasmus+ applications are).
    for (i, &org_id) in approved_orgs.iter().enumerate() {
        let others: Vec<i64> = approved_orgs
            .iter()
            .copied()
            .filter(|&o| o != org_id)
            .collect();
        for (status, offset) in [
            (if i % 2 == 0 { "preparing" } else { "submitted" }, 150),
            ("rejected", -120),
        ] {
            let starts = today + Duration::days(offset + rng.random_range(0..=60));
            let deadline = if status == "rejected" {
                today + Duration::days(offset - 150)
            } else {
                today + Duration::days(rng.random_range(10..=45))
            };
            let steps: Vec<&str> = if status == "preparing" {
                SUBMISSION_STEPS[..rng.random_range(1..SUBMISSION_STEPS.len())].to_vec()
            } else {
                SUBMISSION_STEPS.to_vec()
            };
            let title: String = Sentence(3..5).fake_with_rng(&mut rng);
            let project_id: i64 = sqlx::query_scalar(
                "INSERT INTO projects (organization_id, title, project_type, key_action, \
                 venue_country, starts_on, ends_on, description, objectives, categories, \
                 funding_status, submission_deadline, application_url, application_reference, \
                 submission_steps_done, submitted_at, decided_at, decision_note) \
                 VALUES ($1, $2, $3, 'KA1', $4, $5, $6, $7, $8, $9, $10, $11, \
                 'https://webgate.ec.europa.eu/erasmus-esc/index/', $12, $13, \
                 CASE WHEN $10 <> 'preparing' THEN now() - interval '30 days' END, \
                 CASE WHEN $10 = 'rejected' THEN now() - interval '5 days' END, $14) RETURNING id",
            )
            .bind(org_id)
            .bind(title.trim_end_matches('.'))
            .bind(
                *["youth_exchange", "training_course"]
                    .choose(&mut rng)
                    .unwrap(),
            )
            .bind(*VENUES.choose(&mut rng).unwrap())
            .bind(starts)
            .bind(starts + Duration::days(rng.random_range(6..=10)))
            .bind(Paragraph(2..3).fake_with_rng::<String, _>(&mut rng))
            .bind(
                (0..3)
                    .map(|_| {
                        Sentence(5..8)
                            .fake_with_rng::<String, _>(&mut rng)
                            .trim_end_matches('.')
                            .to_string()
                    })
                    .collect::<Vec<_>>(),
            )
            .bind(pick(&mut rng, CATEGORIES, 1, 2))
            .bind(status)
            .bind(deadline)
            .bind(
                (status != "preparing")
                    .then(|| format!("KA152-YOU-{:06}", rng.random_range(0..999_999))),
            )
            .bind(steps)
            .bind((status == "rejected").then_some(
                "Score 58/100 (threshold 60). Evaluators asked for a clearer dissemination plan \
                 and stronger involvement of participants with fewer opportunities.",
            ))
            .fetch_one(db)
            .await?;
            for (j, &partner) in others.choose_multiple(&mut rng, 3).enumerate() {
                let partner_status = match (status, j) {
                    ("preparing", 0) => "confirmed",
                    ("preparing", 1) => "invited",
                    ("preparing", _) => "declined",
                    _ => "confirmed",
                };
                sqlx::query(
                    "INSERT INTO project_partners (project_id, organization_id, status, message) \
                     VALUES ($1, $2, $3, $4)",
                )
                .bind(project_id)
                .bind(partner)
                .bind(partner_status)
                .bind("Would you join our consortium as a sending organization?")
                .execute(db)
                .await?;
            }
        }
    }

    // Participant tags.
    let user_ids: Vec<i64> = sqlx::query_scalar("SELECT id FROM users WHERE NOT admin")
        .fetch_all(db)
        .await?;
    for id in user_ids {
        let mut langs = vec!["english".to_string()];
        langs.extend(pick(&mut rng, USER_LANGUAGES, 1, 2));
        sqlx::query("UPDATE users SET languages = $2, expertises = $3 WHERE id = $1")
            .bind(id)
            .bind(langs)
            .bind(pick(&mut rng, EXPERTISES, 1, 3))
            .execute(db)
            .await?;
    }

    // A few users only visible to their network.
    for &id in participants.choose_multiple(&mut rng, 4) {
        sqlx::query("UPDATE users SET map_visibility = 'connections' WHERE id = $1")
            .bind(id)
            .execute(db)
            .await?;
    }

    // Partnerships: 6 random pairs, the first 4 accepted.
    let mut pairs = Vec::new();
    for (i, &a) in approved_orgs.iter().enumerate() {
        for &b in &approved_orgs[i + 1..] {
            pairs.push((a, b));
        }
    }
    for (i, &(a, b)) in pairs.choose_multiple(&mut rng, 6).enumerate() {
        sqlx::query("INSERT INTO partnerships (requester_id, receiver_id, status, message) VALUES ($1, $2, $3, $4)")
            .bind(a)
            .bind(b)
            .bind(if i < 4 { "accepted" } else { "pending" })
            .bind(Sentence(8..12).fake_with_rng::<String, _>(&mut rng))
            .execute(db)
            .await?;
    }

    // Open calls: future funded projects alternate open / urgent.
    let future: Vec<i64> = sqlx::query_scalar(
        "SELECT id FROM projects WHERE starts_on > CURRENT_DATE \
         AND funding_status = 'approved' ORDER BY id",
    )
    .fetch_all(db)
    .await?;
    for (i, id) in future.iter().enumerate() {
        sqlx::query("UPDATE projects SET recruitment_status = $2, spots = $3 WHERE id = $1")
            .bind(id)
            .bind(if i % 2 == 0 { "open" } else { "urgent" })
            .bind(rng.random_range(4..=10))
            .execute(db)
            .await?;
    }

    // Applications from people who aren't already in the project or owning its org.
    for &user_id in attendees_pool.choose_multiple(&mut rng, 10) {
        let Some(&project_id) = future.choose(&mut rng) else {
            break;
        };
        sqlx::query(
            "INSERT INTO project_applications (project_id, user_id, message) \
             SELECT $1, $2, $3 WHERE NOT EXISTS (SELECT 1 FROM project_participants WHERE project_id = $1 AND user_id = $2) \
             AND NOT EXISTS (SELECT 1 FROM memberships m JOIN projects p ON p.organization_id = m.organization_id \
                             WHERE p.id = $1 AND m.user_id = $2 AND m.role = 'owner') \
             ON CONFLICT DO NOTHING",
        )
        .bind(project_id)
        .bind(user_id)
        .bind(Sentence(10..14).fake_with_rng::<String, _>(&mut rng))
        .execute(db)
        .await?;
    }

    crate::seed_proposals::run(db, &approved_orgs).await?;

    let counts: (i64, i64, i64, i64, i64) = sqlx::query_as(
        "SELECT (SELECT count(*) FROM users), (SELECT count(*) FROM organizations), \
         (SELECT count(*) FROM projects), (SELECT count(*) FROM partnerships), \
         (SELECT count(*) FROM project_applications)",
    )
    .fetch_one(db)
    .await?;
    println!(
        "Seeded: {} users, {} orgs, {} projects, {} partnerships, {} open calls, {} applications",
        counts.0,
        counts.1,
        counts.2,
        counts.3,
        future.len(),
        counts.4
    );
    Ok(())
}
