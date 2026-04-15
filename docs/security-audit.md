# Security Audit Notes

Run: `pnpm audit --audit-level moderate`

## Findings

### Critical / High Severity (Runtime)

**Next.js vulnerabilities**
- **Status**: Partially mitigated. Updated from `14.2.3` to `14.2.35` across all apps.
- **Remaining**: One advisory (`GHSA-h25m-26qc-wcjf`) requires Next.js `>=15.0.8`. Upgrading to Next.js 15 is a major version bump and was deferred to stay within assignment scope.
- **Impact**: DoS via insecure React Server Components. Our apps do not use untrusted external data in Server Components, so practical risk is low.

**Fastify vulnerability**
- **Status**: Fixed. Updated from `4.27.0` to `5.7.2` in `api-gateway` and `auth-service`.

**tar (via bcrypt)**
- **Status**: Unresolved. `bcrypt@5.1.1` depends on `@mapbox/node-pre-gyp@1.0.11` which uses `tar@6.2.1`.
- **Impact**: Build-time dependency only (`node-pre-gyp` is used to download the native bcrypt binding at install time). No runtime exposure.
- **Mitigation**: Acceptable for this scope; can be resolved by switching to `bcryptjs` (pure JS) in production.

**glob (via eslint-config-next)**
- **Status**: Unresolved. `eslint-config-next@14.2.35` -> `@next/eslint-plugin-next@14.2.35` -> `glob@10.3.10`.
- **Impact**: Dev dependency only (linting). No runtime exposure.

## Security Measures Implemented

1. **No secrets committed**: All credentials via `.env.example` and `.env` (gitignored).
2. **Non-root containers**: All Dockerfiles use `USER node`.
3. **Input validation**: Zod schemas on every API endpoint.
4. **Password hashing**: bcrypt with cost factor 12.
5. **Cross-app tokens**: Server-generated HS256 JWTs with 90s TTL, cryptographically bound via `jti` nonce, single-use enforced in Redis.
6. **Rate limiting**: Redis-backed rate limiting on API Gateway.
7. **CORS**: Strictly configured to allow only known app origins.
