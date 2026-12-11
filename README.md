# Erasmus+ NGO Hub

Platform for NGOs working on Erasmus+ projects: find partners for Key Action applications, recruit participants for projects (with urgent open calls), and see the alumni network on a map.

Docs: [PRD](docs/PRD.md) · [Architecture & data model](docs/ARCHITECTURE.md) · [Database diagram](docs/database.drawio)

## Stack

Rust (Axum + SQLx) API · React 19 + TypeScript (Vite) · Tailwind CSS v4 · PostgreSQL · cookie-session auth

## Requirements

- Rust (stable) — `curl https://sh.rustup.rs -sSf | sh`
- Node 20+ and pnpm
- PostgreSQL 14+

## Setup

```sh
pnpm install
createdb erasmus_dev
cargo run -- seed      # runs migrations + loads demo data (add --reset to wipe and reseed)
bin/dev                # Rust API on :3000 + Vite on :5173 → open http://localhost:5173
```

Logins after seeding (password `password123`): `admin@example.com` (platform admin), `demo@example.com` (participant), `owner.youthconnect.portugal@example.com` (org owner).

Configuration is read from the environment / `.env` — see [.env.example](.env.example).

## Production

```sh
docker build -t erasmus_app .
docker run -p 3000:3000 -e DATABASE_URL=... -e SECRET_KEY="$(openssl rand -hex 64)" erasmus_app
```

The binary runs pending migrations on boot and serves both the API and the built frontend.
