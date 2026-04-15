# Schema Design

## Models

### Candidate
| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID @id | |
| `email` | String @unique | Login identifier |
| `passwordHash` | String | bcrypt, cost 12 |
| `createdAt` | DateTime | |
| `updatedAt` | DateTime | |

**Index:** `email` (lookup on login)

---

### Application
| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID @id | |
| `candidateId` | String | FK → Candidate |
| `status` | ApplicationStatus | `APPLIED` → `ATTEMPTED` → `EVALUATED` |
| `createdAt` | DateTime | |
| `updatedAt` | DateTime | |

**Indexes:**
- `(candidateId, status)` — dashboard filters
- `(status, createdAt)` — funnel counts and ordering

---

### Question
| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID @id | |
| `text` | String | Question body |
| `options` | String[] | 4 choices |
| `correctOptionIndex` | Int | 0-based answer key |
| `createdAt` | DateTime | |

---

### Response
| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID @id | |
| `applicationId` | String @unique | One response per application |
| `candidateId` | String | Denormalized for quick lookup |
| `answersJson` | Json | Array of `{questionId, selectedOptionIndex}` |
| `submittedAt` | DateTime | |
| `evaluationStatus` | EvaluationStatus | `PENDING` / `QUEUED` / `COMPLETED` / `FAILED` |

**Indexes:**
- `candidateId`
- `evaluationStatus` — reconciler scans every 30s

The `@unique` on `applicationId` enforces idempotency at the DB level.

---

### Score
| Field | Type | Notes |
|-------|------|-------|
| `id` | UUID @id | |
| `responseId` | String @unique | One score per response |
| `applicationId` | String | FK → Application |
| `candidateId` | String | Denormalized |
| `scorePercent` | Float | 0–100 |
| `evaluatedAt` | DateTime | |

**Index:** `(candidateId, evaluatedAt)` — dashboard sorting

The worker uses `Score.upsert({ where: { responseId } })` for idempotent scoring.

## Enums

```prisma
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

## Rationale

- **One Response per Application** prevents duplicate submissions naturally.
- **Denormalized `candidateId`** on Response/Score avoids extra joins in worker and dashboard queries.
- **EvaluationStatus** separates submission persistence (`PENDING`) from queue state (`QUEUED`) and completion (`COMPLETED`). This lets the system survive Redis downtime: Postgres is the source of truth, and the reconciler catches up later.
