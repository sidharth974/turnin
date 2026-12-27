# Runner service image. It drives the host Docker daemon through the mounted socket: read docs/RUNNER.md
# (security trade-off) before deploying. Run it on a dedicated VM that holds nothing else of value.
FROM node:20-alpine AS build
WORKDIR /app
COPY package.json package-lock.json* ./
RUN npm ci --no-audit --no-fund || npm install --no-audit --no-fund
COPY tsconfig.json tsconfig.build.json ./
COPY src ./src
RUN npx tsc -p tsconfig.build.json

FROM node:20-alpine
RUN apk add --no-cache docker-cli tini
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/dist ./dist
COPY languages.json package.json ./
# The container user must be able to talk to the docker socket: set DOCKER_GID (see docker-compose.yml).
USER node
ENTRYPOINT ["/sbin/tini", "--"]
CMD ["node", "dist/index.js"]
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s CMD wget -qO- http://127.0.0.1:${PORT:-8080}/health || exit 1
