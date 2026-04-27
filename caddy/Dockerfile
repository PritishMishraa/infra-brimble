# syntax=docker/dockerfile:1.7

FROM oven/bun:1-alpine AS web-builder
WORKDIR /app

COPY package.json bun.lock ./
COPY apps/web/package.json ./apps/web/
COPY packages/shared/package.json ./packages/shared/

RUN bun install

COPY tsconfig.base.json ./
COPY packages/shared ./packages/shared
COPY apps/web ./apps/web

WORKDIR /app/apps/web
RUN bun run build

FROM caddy:2-alpine

COPY --from=web-builder /app/apps/web/dist /srv
COPY caddy/Caddyfile /etc/caddy/Caddyfile

EXPOSE 80 2019
