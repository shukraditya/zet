# Async Evaluation Pipeline

## Overview

When a candidate submits an assessment, the system must:
1. Persist the answers immediately
2. Queue the evaluation job asynchronously
3. Compute the score
4. Update the dashboard in real time

## Submission Flow

```
Assessment Engine
     |
     |-- 1. Save Response (PENDING) ----------------> Postgres
     |
     |-- 2. Try enqueue BullMQ job -----------------> Redis
     |       success: update Response -> QUEUED
     |       failure: leave as PENDING (reconciler catches up)
     |
     |-- 3. Return 202 Accepted to candidate
```

Key design decision: **Postgres is the source of truth**. Even if Redis is down, the candidate gets a 202 and the submission is safe.

## Worker Flow

```
BullMQ Worker
     |
     |-- 1. Fetch Response from Postgres
     |
     |-- 2. Fetch all Questions
     |
     |-- 3. Compute scorePercent = (correct / total) * 100
     |
     |-- 4. Transaction:
     |       Score.upsert(responseId)
     |       Application.status = EVALUATED
     |       Response.evaluationStatus = COMPLETED
     |
     |-- 5. Publish Redis pub/sub:
     |       channel:evaluations -> { type: "EVALUATION_COMPLETE", applicationId }
     |
     |-- 6. Log structured JSON with jobId, candidateId, durationMs
```

## Idempotency

Three layers:
1. **DB unique constraint** on `Response.applicationId` prevents duplicate submissions.
2. **BullMQ `jobId = response.id`** prevents duplicate queue entries.
3. **`Score.upsert({ where: { responseId } })`** inside a Prisma transaction prevents duplicate scoring on worker retry.

## Fault Tolerance: The Reconciler

Every 30 seconds, the worker scans Postgres for rows where `evaluationStatus = PENDING` and enqueues them:

```typescript
setInterval(async () => {
  const pending = await prisma.response.findMany({
    where: { evaluationStatus: "PENDING" },
  });
  for (const row of pending) {
    await evaluationQueue.add("evaluate", { ... }, { jobId: row.id });
    await prisma.response.update({ where: { id: row.id }, data: { evaluationStatus: "QUEUED" } });
  }
}, 30000);
```

This handles:
- Redis downtime at submission time
- Worker crashes after dequeue but before completion
- Network partitions between the API and the queue

## Real-Time Updates

```
Redis pub/sub "channel:evaluations"
     |
     |-- API Gateway SSE subscriber
     |       forwards to all connected EventSource clients
     |
     |-- Employer Dashboard
     |       receives EVALUATION_COMPLETE -> refetches /api/candidates
```

The SSE payload is intentionally a **signal only** (just `applicationId`). The dashboard makes a fresh API call to get the latest state. This avoids stale data and race conditions.

## Retry Policy

BullMQ config:
- `attempts: 3`
- Exponential backoff
- `concurrency: 5`

If all attempts fail, the job moves to the failed set and `Response.evaluationStatus` stays at whatever it was before the transaction. An operator (or a future alert) can inspect the failed job and retry manually.
