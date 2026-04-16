FROM node:20-alpine AS base
RUN apk add --no-cache libc6-compat openssl
WORKDIR /app
RUN npm install -g pnpm@8.15.0
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY services/auth-service/package.json ./services/auth-service/
COPY packages/shared-types/package.json ./packages/shared-types/
COPY packages/shared-db/package.json ./packages/shared-db/
COPY packages/eslint-config/package.json ./packages/eslint-config/
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter shared-db generate build
RUN pnpm --filter auth-service build
USER node
EXPOSE 3001
ENV PORT=3001
CMD ["node", "services/auth-service/dist/server.js"]
