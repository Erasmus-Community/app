# syntax=docker/dockerfile:1
# docker build -t erasmus_app .
# docker run -p 3000:3000 -e DATABASE_URL=... -e SECRET_KEY=... erasmus_app

FROM node:24-slim AS web
WORKDIR /app
RUN corepack enable
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY tsconfig.json vite.config.ts ./
COPY web ./web
RUN pnpm build

FROM rust:1-slim AS server
WORKDIR /app
COPY Cargo.toml Cargo.lock ./
COPY server ./server
RUN cargo build --release --locked

FROM debian:bookworm-slim
RUN apt-get update -qq && apt-get install -y --no-install-recommends ca-certificates \
    && rm -rf /var/lib/apt/lists/* \
    && useradd --system --uid 1000 app
WORKDIR /app
COPY --from=server /app/target/release/erasmus_app /usr/local/bin/erasmus_app
COPY --from=web /app/web/dist ./web/dist
USER 1000:1000
ENV APP_ENV=production PORT=3000 STATIC_DIR=/app/web/dist
EXPOSE 3000
# Runs pending migrations on boot.
CMD ["erasmus_app"]
