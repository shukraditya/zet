# API Design

## Auth Service (`/auth/*` via gateway proxy)

All auth endpoints live in `services/auth-service` and are exposed through the gateway at `/auth/*`.

### `POST /auth/register`
Create a candidate account.

**Body:** `{ email: string, password: string }`

**Responses:**
- `201` — `{ id, email }`
- `400` — Zod validation error
- `409` — Candidate already exists

---

### `POST /auth/login`
Verify credentials and set an HTTP-only `session` cookie.

**Body:** `{ email: string, password: string }`

**Responses:**
- `200` — `{ id, email }` + `Set-Cookie: session=...`
- `401` — Invalid credentials

---

### `POST /auth/token`
Issue a short-lived cross-app token (requires `session` cookie).

**Body:** `{ target: "assessment" }`

**Responses:**
- `200` — `{ token: string, expiresIn: 90 }`
- `401` — No session or invalid session

---

### `POST /auth/verify-token`
Verify a cross-app token and mark it as used (single-use).

**Body:** `{ token: string }`

**Responses:**
- `200` — `{ valid: true, candidateId, sessionId }`
- `403` — Invalid, expired, or already used

---

## Assessment Engine API Routes

These are Next.js App Router API routes inside `apps/assessment-engine`.

### `GET /api/questions`
Returns all MCQ questions (order by `createdAt`).

**Response:** `{ questions: [{ id, text, options, correctOptionIndex? }] }`

Note: `correctOptionIndex` is included here for simplicity in this assignment; in production it would be split into an admin-only endpoint.

---

### `POST /api/submit`
Save answers and enqueue evaluation.

**Body:** `{ applicationId: string, answers: [{ questionId, selectedOptionIndex }] }`

**Responses:**
- `202` — Submission accepted `{ message, responseId }`
- `400` — Validation error
- `404` — Application not found
- `409` — Already submitted

If Redis is unavailable, the response is still saved with `evaluationStatus = PENDING`. The reconciler will enqueue it later.

---

## API Gateway Native Routes

### `GET /api/candidates`
Returns candidate list with latest scores and funnel counts.

**Response:**
```json
{
  "candidates": [
    { "id", "email", "applicationId", "status", "scorePercent", "evaluatedAt", "createdAt" }
  ],
  "counts": { "applied", "attempted", "evaluated" }
}
```

---

### `GET /api/sse`
Server-Sent Events stream for real-time evaluation completion signals.

**Events:**
- `CONNECTED` — initial handshake
- `EVALUATION_COMPLETE` — `{ type: "EVALUATION_COMPLETE", applicationId }`

The dashboard reconnects automatically if the connection drops.

---

## Observability Endpoints

| Service | Path | Purpose |
|---------|------|---------|
| API Gateway | `/metrics` | Prometheus metrics (latency, SSE connections) |
| Auth Service | `/metrics` | Prometheus metrics (auth counters, latency) |
| Eval Worker | `:3004/metrics` | Prometheus metrics (job duration, success/failure) |
| All services | `/health` | Liveness probe |

## Gateway Proxy Table

| Prefix | Upstream | Purpose |
|--------|----------|---------|
| `/auth/*` | `auth-service:3001` | Registration, login, tokens |
| `/api/questions` | `assessment-engine:4002` | MCQ list |
| `/api/submit` | `assessment-engine:4002` | Submission |

Other assessment-engine and frontend-app routes are served by Next.js directly.
