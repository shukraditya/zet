# Cross-App Token Design

## Problem

A candidate logs into the **Candidate Portal** (`:4001`) and needs to enter the **Assessment Engine** (`:4002`) without logging in again. Cookies are scoped to origins, so a simple session cookie won’t cross ports in this local setup. We need a token that:

1. Is short-lived
2. Can be verified locally (no round-trip to auth service)
3. Is single-use (prevents replay attacks)
4. Is cryptographically bound to the session

## Token Format

HS256 JWT with payload:

```json
{
  "sub": "<candidate-id>",
  "sid": "<session-jti>",
  "jti": "<token-nonce>",
  "iat": 1234567890,
  "exp": 1234567980
}
```

- **`sub`** — candidate ID
- **`sid`** — session identifier (binds token to original login)
- **`jti`** — unique nonce for single-use enforcement
- **TTL** — 90 seconds

## Flow

```
Candidate Portal                         Auth Service                          Assessment Engine
     |                                       |                                       |
     |-- POST /auth/token (session cookie) -->|                                       |
     |<--------------- {token} ----------------|                                       |
     |                                       |                                       |
     |-- redirect to /?token=... ----------------------------------------------->|
     |                                       |                                       |
     |                                       |                    parse token locally |
     |                                       |                    verify HMAC signature |
     |                                       |                                       |
     |                                       |<-- POST /auth/verify-token {token} ---|
     |                                       |                    check Redis jti state |
     |                                       |--> {valid: true, candidateId, sessionId} |
     |                                       |                    mark jti = used |
```

## Single-Use Enforcement

1. **Issue:** Auth service stores `token:{jti} = pending` in Redis with 90s TTL.
2. **Verify:** Assessment engine calls `POST /auth/verify-token`.
3. **Consume:** Auth service checks Redis:
   - If `pending` → atomically sets `used` with `SET ... EX 300 XX`
   - If `used` or missing → returns 403

The `XX` flag prevents race conditions where two concurrent requests with the same token both pass.

## Why HS256?

All services that need to verify the token share the `HMAC_SECRET` environment variable. This allows the Assessment Engine to validate the signature locally without calling the Auth Service, saving latency. The actual single-use check still requires a Redis round-trip, but signature verification is instant.

## Tradeoffs

| Approach | Pros | Cons |
|----------|------|------|
| HS256 + shared secret | Fast local verification, simple | Secret must be shared across services |
| RS256 + public key | No secret sharing | More complex key management |
| Session cookie + same domain | Simplest | Requires subdomains or same origin |

For this assignment scope, HS256 with a shared secret is the right balance.
