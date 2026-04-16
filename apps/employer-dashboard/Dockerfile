FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
RUN npm install -g pnpm@8.15.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY apps/employer-dashboard/package.json ./apps/employer-dashboard/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/shared-db/package.json ./packages/shared-db/
COPY packages/eslint-config/package.json ./packages/eslint-config/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter shared-db generate build
RUN pnpm --filter employer-dashboard build
USER node
EXPOSE 4003
ENV PORT=4003
CMD ["pnpm", "--filter", "employer-dashboard", "start"]
