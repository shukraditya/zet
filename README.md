# Zetheta

[![CI](https://github.com/shukraditya/zet/actions/workflows/ci.yml/badge.svg)](https://github.com/shukraditya/zet/actions/workflows/ci.yml)
[![CD](https://github.com/shukraditya/zet/actions/workflows/deploy.yml/badge.svg)](https://github.com/shukraditya/zet/actions/workflows/deploy.yml)

Distributed candidate evaluation platform. Three Next.js frontend apps, three Fastify services, one BullMQ worker, PostgreSQL, and Redis.

## Architecture

```
┌─────────────────────┐     ┌─────────────────────┐     ┌─────────────────────┐
│  Candidate Portal   │     │  Assessment Engine  │     │  Employer Dashboard │
│     :4001           │     │     :4002           │     │     :4003           │
└──────────┬──────────┘     └──────────┬──────────┘     └──────────┬──────────┘
           │                           │                           │
           └───────────────────────────┼───────────────────────────┘
                                       │
                           ┌───────────▼───────────┐
                           │    API Gateway :3000  │
                           │  proxy | SSE | rate   │
                           └───────────┬───────────┘
                                       │
           ┌───────────────────────────┼───────────────────────────┐
           │                           │                           │
┌──────────▼──────────┐    ┌───────────▼────────────┐   ┌─────────▼──────────┐
│  Auth Service :3001 │    │  Assessment API :4002  │   │  Eval Worker :3004 │
│  login | token      │    │  questions | submit    │   │  score | publish   │
└─────────────────────┘    └────────────────────────┘   └────────────────────┘
           │                           │                           │
           └───────────────────────────┼───────────────────────────┘
                                       │
                         ┌─────────────▼─────────────┐
                         │   Postgres 16  |  Redis 7 │
                         └───────────────────────────┘
```

## Quick Start

Requirements: Docker, Node >=20, pnpm 8.15.0

```bash
# 1. Install dependencies
pnpm install

# 2. Environment
cp .env.example .env
# Edit .env if you changed any ports

# 3. Start infrastructure
docker compose up -d postgres redis

# 4. Migrate and seed
pnpm db:migrate
pnpm db:seed

# 5. Dev mode (run in separate terminals or use turbo)
pnpm dev
```

Then:
- Candidate Portal: http://localhost:4001
- Assessment Engine: http://localhost:4002
- Employer Dashboard: http://localhost:4003

Seeded candidate: `candidate@zet.com` / `password123`

## CI/CD

Two GitHub Actions workflows run on every push to `main`/`master`:

| Workflow | Trigger | What it does |
|----------|---------|--------------|
| [`ci.yml`](.github/workflows/ci.yml) | Push / PR to `main` | Install deps, lint, build, test |
| [`deploy.yml`](.github/workflows/deploy.yml) | Push to `main` | Build Docker images, push to GHCR, deploy to VPS |

### Deployment

Images are built and pushed to GitHub Container Registry (GHCR) automatically:

```
ghcr.io/shukraditya/zet-api-gateway:latest
ghcr.io/shukraditya/zet-auth-service:latest
ghcr.io/shukraditya/zet-evaluation-worker:latest
ghcr.io/shukraditya/zet-candidate-portal:latest
ghcr.io/shukraditya/zet-assessment-engine:latest
ghcr.io/shukraditya/zet-employer-dashboard:latest
```

To deploy to a VPS, add these repository secrets in GitHub:
- `SSH_HOST` — your server IP or domain
- `SSH_USER` — SSH username
- `SSH_PRIVATE_KEY` — private key for the server

The VPS should have Docker and Docker Compose installed, and the repo cloned at `~/zet`.

## Tests

```bash
# Unit tests (Vitest)
pnpm --filter evaluation-worker test

# E2E (Playwright)
npx playwright test
```

## Production Build

```bash
docker compose up --build
```

All containers run as non-root (`USER node`). Next.js apps build with `output: "standalone"`.

## Security

See [`docs/security-audit.md`](./docs/security-audit.md) for audit findings and mitigations.

Highlights:
- bcrypt cost factor 12
- HTTP-only session cookies
- HS256 cross-app JWTs with single-use `jti` enforced in Redis
- Zod validation on every API surface
- Rate limiting on the gateway
- CORS restricted to known origins

## Docs Index

| Doc | What it covers |
|-----|----------------|
| [`docs/plan.md`](./docs/plan.md) | Original architecture plan and stack rationale |
| [`docs/schema.md`](./docs/schema.md) | Prisma schema, indexes, and status enums |
| [`docs/api-design.md`](./docs/api-design.md) | Gateway routes, auth endpoints, candidates API |
| [`docs/token-design.md`](./docs/token-design.md) | Cross-app token flow: issue, verify, single-use |
| [`docs/pipeline-design.md`](./docs/pipeline-design.md) | Async evaluation: enqueue, worker, reconciler, SSE |
| [`docs/deployment.md`](./docs/deployment.md) | Docker Compose and environment variables |
| [`docs/security-audit.md`](./docs/security-audit.md) | Vulnerability findings and mitigations |
| [`docs/retrospective.md`](./docs/retrospective.md) | What worked, what changed, lessons learned |

## AI Usage Disclosure

This project was built with assistance from Claude (Anthropic). AI was used for:
- Initial architecture planning and monorepo setup
- Code generation for services, API routes, and UI components
- Debugging build errors, dependency version mismatches, and Docker networking
- Writing documentation and test cases

All generated code was reviewed, tested, and committed incrementally.
