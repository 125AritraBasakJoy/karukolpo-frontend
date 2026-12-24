# Stage 1: Build Angular production bundle
FROM node:20-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci --legacy-peer-deps

COPY . .
RUN npm run build -- --configuration production

# Stage 2: Serve static bundle with Caddy on :4200
FROM caddy:2-alpine
WORKDIR /srv

COPY Caddyfile.prod /etc/caddy/Caddyfile
COPY --from=builder /app/dist/karukolpo-frontend/browser /srv/dist/karukolpo-frontend/browser

EXPOSE 4200
CMD ["caddy", "run", "--config", "/etc/caddy/Caddyfile", "--adapter", "caddyfile"]
