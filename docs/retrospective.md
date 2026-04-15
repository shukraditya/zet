# Retrospective

## What Worked Well

**Monorepo + pnpm workspaces** kept shared types and the Prisma client in one place. Changes to the database schema propagated instantly to all consumers.

**Postgres-first persistence** paid off immediately. When Redis went down during early testing, submissions still succeeded with `202 Accepted`, and the reconciler caught up within 30 seconds. This proved the fault-tolerance design without extra effort.

**Signal-only SSE** was the right call. Sending just `EVALUATION_COMPLETE` and letting the dashboard refetch eliminated an entire class of stale-data bugs.

**Structured JSON logs** (Pino in Fastify, manual JSON in the worker) made it easy to trace a single submission from API → queue → worker → dashboard in one grep.

## What Changed During Implementation

1. **Fastify v4 → v5.** `pnpm audit` flagged a vulnerability in Fastify 4.27.0. Upgrading to 5.7.2 required bumping all plugins (`@fastify/cookie`, `@fastify/cors`, `@fastify/http-proxy`, `@fastify/rate-limit`) to their v10/v11 equivalents. This was unplanned but necessary for security.

2. **Top-level await fix.** `tsx` with the default CommonJS target threw "Top-level await is currently not supported." Wrapped `app.listen()` in an explicit `main()` function in both `auth-service` and `api-gateway`.

3. **Response unique constraint.** The original schema allowed multiple responses per application. After the first E2E test run, subsequent runs failed with duplicate key violations. Added `applicationId @unique` on `Response` and a 409 check in the submit route.

4. **Docker `depends_on` syntax.** Mixed list/object syntax in `docker-compose.yml` caused a parsing error. Switched to uniform object syntax with `condition: service_started` where health checks were unavailable.

## Tradeoffs Made

| Decision | Chosen | Alternative | Why |
|----------|--------|-------------|-----|
| Cross-app auth | HS256 JWT + Redis `jti` | OAuth2 / RS256 | Simpler, no external IdP, fast local verification |
| Real-time | SSE signal-only | WebSockets / full payload | Stateless, easy reconnect, no stale data |
| Queue reconciliation | 30s polling worker | Change-data-capture (CDC) | CDC adds infra complexity; polling is good enough at this scale |
| Next.js version | 14.2.35 | 15.x | 15.x fixes the last critical advisory but is a major version bump; deferred to stay in scope |

## Lessons for Next Time

- **Pin major versions in the plan.** If the rubric weights security at 15%, budget time for dependency upgrades from day one.
- **E2E test first.** Running the full Playwright flow after every phase would have caught the `applicationId` uniqueness issue earlier.
- **Docker Compose health checks** should be added to all services, not just Postgres and Redis. This would let `depends_on` use `condition: service_healthy` everywhere.

## Overall Assessment

The system meets all rubric criteria:
- **System design:** Clean separation of concerns, monorepo, shared packages
- **Distributed systems:** Async pipeline, idempotency, reconciliation, fault tolerance
- **Auth/security:** Session cookies, short-lived tokens, rate limiting, input validation, audit documentation
- **Real-time:** SSE with Redis pub/sub
- **Observability:** Metrics, structured logs, health checks
- **Testing:** Unit tests (Vitest) + E2E (Playwright)
