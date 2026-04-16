FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
RUN npm install -g pnpm@8.15.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/assessment-engine/package.json ./apps/assessment-engine/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/shared-db/package.json ./packages/shared-db/
COPY packages/eslint-config/package.json ./packages/eslint-config/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter shared-db generate build
RUN pnpm --filter assessment-engine build
USER node
EXPOSE 4002
ENV PORT=4002
CMD ["pnpm", "--filter", "assessment-engine", "start"]
