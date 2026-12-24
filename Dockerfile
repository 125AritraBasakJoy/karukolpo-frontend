# syntax=docker/dockerfile:1

# Stage 1: Build Angular production bundle with BuildKit caches
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json .npmrc ./
RUN --mount=type=cache,target=/root/.npm \
    npm ci --legacy-peer-deps --prefer-offline --no-audit --no-fund

COPY angular.json tsconfig.json tsconfig.app.json ngsw-config.json ./
COPY scripts/inject-preloads.mjs ./scripts/
COPY src ./src

ARG BUILD_CONFIG=docker
RUN --mount=type=cache,target=/app/.angular/cache \
    NODE_OPTIONS="--max-old-space-size=4096" npx ng build --configuration ${BUILD_CONFIG}

# Stage 2: Minimal production Caddy static server on :4200
FROM caddy:2-alpine AS runner
WORKDIR /srv

COPY Caddyfile.prod /etc/caddy/Caddyfile
COPY --from=builder /app/dist/karukolpo-frontend/browser /srv/dist/karukolpo-frontend/browser

EXPOSE 4200

HEALTHCHECK --interval=30s --timeout=3s --start-period=5s --retries=3 \
    CMD wget -qO- http://127.0.0.1:4200/ >/dev/null || exit 1

CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
