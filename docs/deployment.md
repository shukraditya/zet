# Deployment

## Local Development

### Option A: Docker Compose (production-like)

```bash
docker compose up --build
```

This builds and starts all 7 services plus Postgres and Redis.

### Option B: Hybrid Dev (faster feedback)

```bash
# 1. Infrastructure only
docker compose up -d postgres redis

# 2. Migrate and seed
pnpm db:migrate
pnpm db:seed

# 3. Run all apps/services
pnpm dev
```

This uses `turbo run dev` to start all workspaces in parallel.

## Environment Variables

Copy `.env.example` to `.env` and fill in:

```bash
# Database
DATABASE_URL=postgresql://zet:zet@localhost:5432/zet?schema=public

# Redis
REDIS_URL=redis://localhost:6379

# Auth secrets (change in production)
JWT_SECRET=...
HMAC_SECRET=...

# Service URLs
API_GATEWAY_URL=http://localhost:3000
AUTH_SERVICE_URL=http://localhost:3001
CANDIDATE_PORTAL_URL=http://localhost:4001
ASSESSMENT_ENGINE_URL=http://localhost:4002
EMPLOYER_DASHBOARD_URL=http://localhost:4003
```

## Docker Notes

- **Non-root containers:** Every Dockerfile ends with `USER node`
- **Standalone output:** Next.js apps use `output: "standalone"` so the Docker image only needs `node_modules` and `.next/standalone`
- **Layer caching:** Dependencies are installed before `COPY . .` to maximize cache hits

## Port Map

| Service | Port | Exposed |
|---------|------|---------|
| API Gateway | 3000 | yes |
| Auth Service | 3001 | yes |
| Candidate Portal | 4001 | yes |
| Assessment Engine | 4002 | yes |
| Employer Dashboard | 4003 | yes |
| Eval Worker Metrics | 3004 | yes |
| Postgres | 5432 | yes |
| Redis | 6379 | yes |

## Health Checks

All services expose `/health`:

```bash
curl http://localhost:3000/health   # gateway
curl http://localhost:3001/health   # auth
curl http://localhost:3004/health   # worker metrics
```

## Scaling Considerations (Future)

- **Eval Worker:** Run multiple worker containers. BullMQ handles concurrency and job distribution.
- **API Gateway:** Place behind an external load balancer. SSE connections are sticky by nature.
- **Postgres:** Read replicas for `/api/candidates` if dashboard query load grows.
- **Redis:** Use Redis Cluster for queue and pub/sub scaling.
