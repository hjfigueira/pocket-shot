# syntax=docker/dockerfile:1
# One image runs both the client (static files) and the WebSocket server.

FROM node:22-bookworm-slim AS build
WORKDIR /app
# toolchain in case better-sqlite3 has no prebuilt binary for the platform
RUN apt-get update && apt-get install -y --no-install-recommends python3 make g++ && rm -rf /var/lib/apt/lists/*
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run typecheck && npm test && npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
# TRUST_PROXY=1: deployed behind one reverse proxy (Traefik/Dokploy) that appends the client IP to X-Forwarded-For.
# Set it to 0 if the container is reached directly, or the header could be forged to dodge rate limits.
ENV NODE_ENV=production PORT=3000 DB_PATH=/data/pocket-shot.db STATIC_DIR=/app/dist/client TRUST_PROXY=1
WORKDIR /app
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
COPY package.json ./
RUN mkdir -p /data && chown node:node /data
USER node
VOLUME ["/data"]
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=10s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/server/server/src/index.js"]
