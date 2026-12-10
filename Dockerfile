# API image: NestJS + data snapshots. Migrations and (first-run) ingest happen on start.
FROM node:22-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/shared/package.json packages/shared/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
RUN npm ci --workspace packages/shared --workspace apps/api --include-workspace-root
COPY packages/shared packages/shared
COPY apps/api apps/api
RUN npm run build -w packages/shared && npm run build -w apps/api

FROM node:22-slim
WORKDIR /app
ENV NODE_ENV=production RAW_DIR=/app/data/raw
COPY --from=build /app/node_modules node_modules
COPY --from=build /app/packages/shared packages/shared
COPY --from=build /app/apps/api/dist apps/api/dist
COPY --from=build /app/apps/api/migrations apps/api/migrations
COPY --from=build /app/apps/api/package.json apps/api/
COPY data/raw data/raw
WORKDIR /app/apps/api
EXPOSE 3000
CMD ["sh", "-c", "npx node-pg-migrate up -m migrations --no-check-order && node dist/ingest/run.js && node dist/main.js"]
