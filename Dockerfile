FROM oven/bun:1 AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
ARG NETWORK_URL=https://yataidon-hiroba.tjadataba.se
ENV NETWORK_URL=$NETWORK_URL
# build-only: vue-tsc does not run on the pinned TypeScript 7; type-check locally
RUN bun run build-only

# public/costumes is not in git: mount it at /srv/costumes (infra compose.yaml)
FROM caddy:2
COPY --from=build /app/dist /srv
COPY Caddyfile /etc/caddy/Caddyfile
