# syntax=docker/dockerfile:1.29.0
FROM node:26-alpine@sha256:454d0b047f8c94058fee4e5c4c05c6ff84eb61989321c334cbb6f343f295a9eb AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV TURBO_TELEMETRY_DISABLED=1
ENV DO_NOT_TRACK=1
RUN npm install -g corepack@0.37.0 && corepack enable
WORKDIR /app

# prune each app into its own isolated subgraph so their deps never mix
FROM base AS pruner
COPY pnpm-lock.yaml ./
# the version the lockfile resolves, so the image prunes with the turbo the repo uses
RUN version=$(sed -n '/^      turbo:$/{n;n;s/.*version: //p;q}' pnpm-lock.yaml) \
  && test -n "$version" \
  && npm install -g "turbo@$version"
COPY . .
RUN turbo prune @ormod/api --docker --out-dir out-api
RUN turbo prune @ormod/web --docker --out-dir out-web

# build the SPA in its own workspace
FROM base AS web
COPY --from=pruner /app/out-web/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile
COPY --from=pruner /app/out-web/full/ .
RUN --mount=type=cache,id=turbo,target=/app/.turbo \
  pnpm build

# build the api in its own workspace, then carve out a prod-only deploy
FROM base AS api
COPY --from=pruner /app/out-api/json/ .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm install --frozen-lockfile
COPY --from=pruner /app/out-api/full/ .
RUN --mount=type=cache,id=turbo,target=/app/.turbo \
  pnpm build
# --no-optional drops the optional peers better-auth and drizzle-orm declare
# (every framework + db driver they can integrate with); pnpm resolves them
# against the workspace and would otherwise ship ~150MB of unused tooling.
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
  pnpm --filter @ormod/api deploy --prod --no-optional /prod/api

FROM node:26-alpine@sha256:454d0b047f8c94058fee4e5c4c05c6ff84eb61989321c334cbb6f343f295a9eb AS runner
ENV NODE_ENV=production
ENV PATH="/app/node_modules/.bin:$PATH"
WORKDIR /app
COPY --from=api /prod/api ./
COPY --from=web /app/apps/web/dist ./web
RUN rm -rf /usr/local/lib/node_modules /usr/local/bin/npm /usr/local/bin/npx
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=5s --start-period=20s --retries=5 CMD wget -qO /dev/null "http://127.0.0.1:${PORT:-3000}/api/health" || exit 1
CMD ["node", "dist/index.js"]
