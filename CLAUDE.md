[PROJECT]|name=zet|type=distributed-evaluation-platform|context=zetheta-internship-assignment
|purpose=monorepo-candidate-assessment-platform-with-cross-app-auth,async-pipeline,real-time-dashboard
|deliverables=working-docker-compose,cross-app-token,evaluation-pipeline,real-time-dashboard,docs,tests,security-audit

[ARCHITECTURE]|monorepo-tool=pnpm-workspaces+Turborepo|package-manager=pnpm|runtime=Node-20+
|apps=candidate-portal(Next.js),assessment-engine(Next.js),employer-dashboard(Next.js)
|services=api-gateway(Fastify),auth-service(Fastify),evaluation-worker(BullMQ+Fastify)
|packages=shared-types,utils|orm=Prisma(shared-schema-in-packages/db)
|data=PostgreSQL-16+Redis-7|queue=BullMQ(Redis)|realtime=SSE(preferred-over-WS-for-simplicity)
|cross-app-token=HMAC-JWT-with-jti-nonce+Redis-single-use-claim|token-ttl=90s

[STACK-RATIONALE]|why-ts-everywhere=shared-types-package,unified-tooling,fast-feedback,Prisma-type-safety
|why-Next-apps=SSG/SSR,fast-UI-dev,deployment-flexibility
|why-Fastify=low-latency,built-in-validation,good-observability-hooks
|why-BullMQ=built-in-retries,idempotency-keys,job-progress,Redis-queue
|why-SSE=unidirectional-server-to-client,simpler-than-WS,reconnect-built-in
|why-HMAC-JWT+Redis=server-side-generation(via-auth-service),crypto-binding(jti-nonce),single-use-checked-in-Redis,short-ttl

[CODING-RULES]|lang=TypeScript-strict|format=Prettier|lint=ESLint(shared-config-in-packages/)
|test=Vitest(unit)+Playwright(integration)|logs=Pino(JSON)|metrics=prom-client+Fastify-metrics
|commits=Conventional-Commits(feat|fix|docs|chore|test)|no-squash=true|first-commit=docs/plan.md
|env-management=.env.example-per-service,no-secrets-in-repo|ai-usage=transparent,note-in-README,own-all-code

[SERVICE-PATTERNS]|api-gateway=req-id-header,rate-limit(Redis),route-to-services,health-checks
|auth-service=HMAC-secret-from-env,issue-short-JWTs,verify+revoke-via-Redis-jti,validate-input-with-Zod
|evaluation-worker=BullMQ-processor,idempotent-scoring(via-response-idempotency-key),retry-3x-backoff,store-score-then-publish-SSE-event
|candidate-portal=login-form->session-cookie->start-assessment->fetch-token->redirect-to-engine
|assessment-engine=validate-token(via-auth-service),render-MCQ,submit->save-to-DB->enqueue-job->return-202
|employer-dashboard=SSE-stream-on-evaluation-events,show-funnel-counts,filterable-candidate-table

[CRITICAL-REQUIREMENTS]|cross-app-flow=token-must-be-server-generated,90s-expiry,single-use(checked-in-Redis),bound-to-candidate-id+session-id
|pipeline=async(non-blocking),idempotent,retry-safe,graceful-Redis-degradation(persist-first,enqueue-when-Redis-up)
|db-indexes=candidate_email,application_status,response_candidate_id,score_evaluation_time
|observability=structured-JSON-logs,error-tracking,p95-latency-target-200ms,job-success/failure-rate
|security=no-secrets-in-repo,input-validation-on-all-endpoints,non-root-containers,dependency-audit

[DOCUMENTATION]|root-README=setup+architecture+design-decisions+usage
|docs/=plan.md,schema.md,api-design.md,token-design.md,pipeline-design.md,deployment.md,retrospective.md
|security-audit=npm-audit+document-findings|tests=document-how-to-run

[CI/CD-PATTERNS]|ci=build-test-lint-on-every-PR-push-to-main|workflow-file=.github/workflows/ci.yml
|cd=build-push-Docker-images-to-GHCR-on-push-to-main|workflow-file=.github/workflows/deploy.yml
|image-naming=ghcr.io/<owner>/zet-<service>:latest+sha-<short>
|deploy-step=optional-SSH-to-VPS+docker-compose-pull-up|secrets=SSH_HOST|SSH_USER|SSH_PRIVATE_KEY
|gha-cache=pnpm-store+Docker-buildx-layer-caching

[DEPLOYMENT]|local=docker-compose-up(single-command)
|cloud-bonus=Vercel(apps)+Render(services)or-GCP-Cloud-Run
|gha-deploy=GHCR-image-push+optional-VPS-SSH-deploy
|live-URL=must-be-in-README-if-deployed
