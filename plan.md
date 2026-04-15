# System Plan: Zetheta Distributed Evaluation Platform

> Initial plan document committed before any implementation.

## 1. Architecture Overview

```
┌─────────────────────┐      ┌─────────────────────┐      ┌─────────────────────┐
│  Candidate Portal   │      │  Assessment Engine  │      │ Employer Dashboard  │
│     (Next.js)       │─────▶│     (Next.js)       │      │     (Next.js)       │
└─────────────────────┘      └─────────────────────┘      └─────────────────────┘
         │                              │                           │
         │                              │                           │
         └──────────────┬───────────────┘───────────────────────────┘
                        │
              ┌─────────▼─────────┐
              │   API Gateway     │  ◄── SSE endpoint (/api/sse)
              │    (Fastify)      │  ◄── Reverse proxy, rate limit, CORS
              └─────────┬─────────┘
                        │
         ┌──────────────┼──────────────┐
         │              │              │
┌────────▼──────┐ ┌─────▼──────┐ ┌────▼─────┐
│  Auth Service │ │   Redis    │ │ Postgres │
│   (Fastify)   │ │   (BullMQ) │ │ (Prisma) │
└───────────────┘ └─────┬──────┘ └──────────┘
                        │
              ┌─────────▼──────────┐
              │ Evaluation Worker  │
              │  (BullMQ + Node)   │
              └────────────────────┘
```

## 2. Technology Choices & Reasoning

### Monorepo: pnpm workspaces + Turborepo
**Why:** pnpm deduplicates dependencies across the monorepo with its content-addressable store, keeping install times fast even as the repo grows. Turborepo gives us remote-caching-aware task orchestration and pipeline definitions (e.g. `build` must run before `test`). For a multi-app, multi-service project, this avoids the "install the same React 3 times" problem and gives us a single `turbo run dev` command to start everything locally.

### Frontend: Next.js (3 apps)
**Why:** The assignment requires three independent applications. Next.js provides file-system routing, API routes for lightweight server-side logic, and easy deployment to Vercel. Using one framework for all three apps keeps the learning curve flat and lets us share React components if needed. SSR also means we can validate tokens server-side in API routes before rendering the assessment page.

### Services: Fastify (Node.js)
**Why:** Fastify has lower request latency than Express out of the box (its JSON parser and hook system are optimized). It has first-class support for schema-based request validation, request-id propagation, and built-in metrics hooks. For the API Gateway, where p95 < 200ms is a hard target, Fastify's performance profile is a better fit than Express or NestJS (which adds abstraction overhead).

### Queue: BullMQ on Redis
**Why:** We need retries with exponential backoff, idempotent job deduplication, and a scheduled reconciler for pending rows. BullMQ is a thin, well-tested abstraction over Redis that gives us all of this without hand-writing Lua scripts for delayed queues. The alternative is raw Redis lists + manual retry counters, which is more code and more surface area for bugs. BullMQ also exposes job state (completed/failed/delayed) for free, which satisfies the observability requirement.

### Database: PostgreSQL 16 + Prisma
**Why:** PostgreSQL is the rubric-mandated data store. Prisma gives us type-safe database access via generated TypeScript types, a shared schema file that lives in `packages/shared-db`, and a migration system (`prisma migrate dev`). This means every service sees the same types and schema version without raw SQL drift.

### Real-time: Server-Sent Events (SSE)
**Why:** The Employer Dashboard only *receives* updates; it never sends data upstream over the real-time channel. SSE is HTTP-native, works through most corporate firewalls, and has automatic reconnect with `Last-Event-ID`. WebSockets would require a separate `ws` server, more complex connection management, and heartbeating logic. SSE is the pragmatic choice for a unidirectional server-to-client stream.

### Auth: bcrypt + HS256 JWT + Redis
**Why:** bcrypt is the standard for password hashing (salt + slow hash). HS256 (HMAC-SHA256) JWTs are compact, self-contained, and cryptographically signed. By adding a `jti` claim and tracking it in Redis, we can enforce single-use and short expiry simultaneously. The alternative — opaque random tokens stored entirely in Redis — is simpler but requires a Redis round-trip for every validation, which hurts the p95 latency target. The hybrid approach (local signature verification + Redis single-use check) gives us speed and security.

### Logs: Pino (JSON)
**Why:** The rubric requires structured logging. Pino is the fastest JSON logger in the Node ecosystem and integrates cleanly with Fastify. Every service can emit the same schema (`{ service, traceId, level, msg, durationMs }`), making it trivial to aggregate logs in a single stream during local development.

### Metrics: prom-client
**Why:** `prom-client` is the standard Prometheus client for Node.js. It lets us expose a `/metrics` endpoint with histograms (API latency, event processing time) and counters (job success/failure). No external SaaS needed — the rubric only requires that metrics exist and are trackable.

### Testing: Vitest + Playwright
**Why:** Vitest is Jest-compatible but faster, and it works seamlessly with TypeScript and monorepos. Playwright gives us a real browser for the end-to-end test: login → start assessment → answer questions → dashboard updates. This is the only way to verify the cross-app token flow and SSE real-time updates together.

## 3. Cross-Application Token Design

This is the highest-stakes component.

### Token Format
HS256-signed JWT with the following claims:
- `sub`: Candidate UUID
- `sid`: Session UUID
- `jti`: Cryptographic nonce (UUIDv4)
- `iat`: Issued at
- `exp`: Expires in 90 seconds

### Lifecycle
1. **Generation**: Auth Service signs token server-side and stores `jti:pending` in Redis with 90s TTL.
2. **Verification**: Assessment Engine verifies the JWT signature **locally** (shares HMAC secret) for speed, then calls Auth Service (or reads Redis directly) to ensure `jti` is `pending`. On first valid use, mark `jti` as `used`.
3. **Replay resistance**: Any reuse of the same `jti` returns `403 Forbidden`.

### Tradeoff Acknowledged
Passing the token in the query string (`?token=...`) exposes it to browser history, server access logs, and referrer headers. This is mitigated by the 90-second expiry and single-use nature. A POST-based redirect would be more secure but is impractical for a simple cross-app navigation flow.

## 4. Data Flow: Assessment Submission to Real-Time Update

```
Candidate submits answers in Assessment Engine
    │
    ▼
Save Response row to PostgreSQL (status = PENDING)
    │
Attempt to enqueue BullMQ job (idempotencyKey = response.id)
    │
    ├─► Redis up? ──► Job queued, return 202 Accepted
    │
    └─► Redis down? ──► Still return 202, row remains PENDING
    │
Worker picks up job
    │
Compute score, update Application.status to EVALUATED
    │
Insert Score row with ON CONFLICT (responseId) DO NOTHING
    │
Publish signal to Redis pub/sub: channel:evaluations
    │
API Gateway (subscribed) broadcasts to SSE clients
    │
Employer Dashboard receives signal and refetches candidate list
```

## 5. Database Schema

```prisma
model Candidate {
  id            String        @id @default(uuid())
  email         String        @unique
  passwordHash  String
  createdAt     DateTime      @default(now())
  updatedAt     DateTime      @updatedAt
  applications  Application[]
}

model Application {
  id          String     @id @default(uuid())
  candidateId String
  status      ApplicationStatus @default(APPLIED)
  createdAt   DateTime   @default(now())
  updatedAt   DateTime   @updatedAt
  candidate   Candidate  @relation(fields: [candidateId], references: [id])
  responses   Response[]
  scores      Score[]

  @@index([candidateId, status])
  @@index([status, createdAt])
}

model Question {
  id                String   @id @default(uuid())
  text              String
  options           String[] // PostgreSQL text array
  correctOptionIndex Int
  createdAt         DateTime @default(now())
}

model Response {
  id                String            @id @default(uuid())
  applicationId     String            @unique
  candidateId       String
  answersJson       Json
  submittedAt       DateTime          @default(now())
  evaluationStatus  EvaluationStatus  @default(PENDING)
  application       Application       @relation(fields: [applicationId], references: [id])
  score             Score?

  @@index([candidateId])
}

model Score {
  id            String      @id @default(uuid())
  responseId    String      @unique
  applicationId String
  candidateId   String
  scorePercent  Float
  evaluatedAt   DateTime    @default(now())
  response      Response    @relation(fields: [responseId], references: [id])
  application   Application @relation(fields: [applicationId], references: [id])

  @@index([candidateId, evaluatedAt])
}

enum ApplicationStatus {
  APPLIED
  ATTEMPTED
  EVALUATED
}

enum EvaluationStatus {
  PENDING
  QUEUED
  COMPLETED
  FAILED
}
```

## 6. Fault Tolerance Strategy

### Redis Degradation at Submission
- **Policy**: Accept and reconcile later.
- **Mechanism**: If Redis is unavailable, the Assessment Engine still persists the `Response` row with `evaluationStatus = PENDING`. A lightweight repeatable BullMQ job (or cron) scans for `PENDING` rows every 30 seconds and enqueues them.
- **Recovery**: Once Redis returns, pending rows are automatically picked up by the worker pipeline.

### Worker Idempotency & Retries
- BullMQ configured with `attempts: 3`, exponential backoff.
- Score insert uses `ON CONFLICT (responseId) DO NOTHING`.
- **Critical fix**: Score insert + Application status update must occur in a **Prisma transaction**. Otherwise a crash between insert and status update leaves the row scored but the status stale.

### Duplicate Events
- The `responseId` uniqueness constraint on `Score` guarantees duplicate job executions do not create duplicate score records.

## 7. Real-Time Updates (SSE)

- **Endpoint**: `GET /api/sse` on API Gateway.
- **Connection model**: Gateway maintains an in-memory `Set` of connected `Reply.raw` streams. It subscribes to Redis `channel:evaluations` and broadcasts lightweight signals.
- **Payload shape**:
  ```json
  { "type": "EVALUATION_COMPLETE", "applicationId": "..." }
  ```
- **Client behavior**: Dashboard opens EventSource, listens for signals, and calls `GET /api/candidates` to refresh state.
- **Reconnection**: EventSource handles automatic reconnect with `Last-Event-ID` support added if time permits.

## 8. Observability

- **Structured logging**: Pino JSON in every service with consistent fields: `service`, `traceId`, `level`, `msg`, `durationMs`.
- **Request tracing**: API Gateway injects `x-request-id` and propagates it to all downstream services.
- **Metrics**:
  - API latency histogram (target p95 < 200ms)
  - Job success/failure counters
  - Event processing time histogram
  - Exposed on `/metrics` for scraping

## 9. Security Checklist

- [ ] No secrets committed; all config via `.env.example`
- [ ] bcrypt with cost factor ≥ 12
- [ ] Input validation via Zod on every endpoint
- [ ] Rate limiting on `/auth/login` and `/auth/token` (Redis-backed)
- [ ] Docker containers run as non-root (`USER node`)
- [ ] Dependencies pinned and audited (`pnpm audit`)
- [ ] CORS configured strictly per app origin

## 10. Deployment

### Local
Single-command start: `docker compose up --build`

Service startup order:
1. `postgres` and `redis`
2. `auth-service`, `api-gateway`, `evaluation-worker`
3. Next.js apps

### Cloud (Future / Bonus)
- Frontend apps: Vercel
- Backend services: Render or GCP Cloud Run
- Managed DB: Supabase / Neon / Cloud SQL
- Managed Redis: Upstash / Redis Cloud

## 11. Execution Task Breakdown

### Phase 0: Bootstrap
- [ ] Init git repo
- [ ] Commit this plan as `docs/plan.md`
- [ ] Set up pnpm workspaces, Turborepo, root scripts
- [ ] Create `packages/shared-types`, `packages/shared-db`, `packages/eslint-config`
- [ ] Add `.env.example` per service

### Phase 1: Shared Infrastructure
- [ ] Prisma schema + migration
- [ ] Zod schemas for all API contracts
- [ ] Docker Compose topology
- [ ] Seed script (1 test candidate, 5 questions)

### Phase 2: Auth Service
- [ ] Register/login endpoints
- [ ] Cross-app token generation and verification
- [ ] Redis single-use `jti` tracking

### Phase 3: Candidate Portal
- [ ] Login page
- [ ] Post-login "Start Assessment" flow

### Phase 4: Assessment Engine
- [ ] Token validation on load
- [ ] MCQ UI and answer submission
- [ ] Postgres persistence + job enqueue (with reconcile fallback)

### Phase 5: Evaluation Worker
- [ ] BullMQ processor
- [ ] Scoring logic
- [ ] Idempotent write + transactional status update
- [ ] Redis pub/sub publish
- [ ] Reconciler for PENDING rows

### Phase 6: Employer Dashboard
- [ ] Funnel display + candidate table
- [ ] SSE connection
- [ ] Refetch on evaluation signal

### Phase 7: API Gateway
- [ ] Reverse proxy routes
- [ ] SSE broadcaster
- [ ] Rate limiting + CORS

### Phase 8: Testing & Security
- [ ] Vitest unit tests
- [ ] Playwright E2E test
- [ ] Dependency audit + security notes

### Phase 9: Documentation
- [ ] Root README
- [ ] Intermediate docs: `schema.md`, `api-design.md`, `token-design.md`, `pipeline-design.md`, `deployment.md`, `retrospective.md`

## 12. Identified Risks & Open Questions

1. **SSE scaling**: The in-memory SSE client set in API Gateway does not scale horizontally. For multi-instance deployment, we would need a dedicated SSE service or switch to WebSockets with Redis adapter.
2. **Next.js as Assessment Engine**: Next.js is primarily a frontend framework. Using it for form submission and DB writes requires careful separation of API routes vs. pages. If complexity grows, we may extract the submission logic into a Fastify microservice.
3. **Reconciler polling**: A 30-second polling reconciler is simple but adds latency during Redis outages. An event-driven alternative (local queue spillover) is more complex.
4. **Token in URL**: Query-string tokens are logged in browser history and server logs. We accept this tradeoff given the 90-second TTL, but it is a known security limitation.
5. **Session invalidation**: Session cookies are stateless JWTs. Without a Redis deny-list, we cannot invalidate sessions before expiry. For this scope, we accept that limitation.

## 13. Future Scope (Post-MVP Improvements)

- **Horizontal SSE scaling**: Replace in-memory SSE with a Redis-backed pub/sub mesh or dedicated real-time service (e.g., Socket.io with Redis adapter).
- **Assessment management**: Add an `Assessment` table so multiple exams can exist, and `Application` links to a specific `assessmentId`.
- **Session revocation**: Implement Redis-based session deny-list for logout and session invalidation.
- **Dead-letter queue**: Instead of polling reconciler, use a local in-memory fallback queue when Redis is down, or leverage BullMQ's built-in stalled-job recovery more aggressively.
- **Advanced scoring**: Support partial credit, time-based bonuses, or category-wise scoring breakdowns.
- **Candidate profile**: Expand Candidate model to include name, resume URL, etc.
- **Notification system**: Email or webhook notifications when evaluation completes.
- **Admin panel**: A fourth app for creating questions and managing assessments.
- **Distributed tracing**: Integrate OpenTelemetry for cross-service trace visualization.
- **Cloud deployment**: Vercel + Render/GCP with live URL.
