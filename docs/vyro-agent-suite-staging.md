# VYRO agent-suite staging runbook

This runbook prepares an isolated validation path for the SI, Vyro AI, AI Support, Live Kod, and Edit Sorce agents.

## Safety boundary

- Keep validation on `feature/vyro-si-agent-suite` using current infrastructure and isolated test identities/data. Do not create a paid Supabase development branch at this stage.
- Do not merge PR #26, deploy the Cloudflare Worker to production, or replace production Edge Functions as part of staging.
- Do not copy production user data into staging. Supabase development branches start without production data.
- Never put service-role keys, GitHub tokens, model-provider keys, or other secrets in Git, CI artifacts, browser code, or chat messages.

## Required staging configuration

### Supabase

1. Do not create a paid development branch for this iteration.
2. Use the current connected project only for read-only inspection; do not deploy functions or apply schema changes to production.
3. Keep function deployment and database migrations deferred until a separate server/staging environment is available.
4. When staging is later provisioned, deploy only `vyro-agent-bridge` and `vyro-agent-runner`, keep JWT verification enabled, and configure secrets in the dashboard secret manager.
5. Verify RLS and role boundaries with isolated owner, approved-operator, and ordinary-user test accounts.

### Cloudflare Worker

1. Create a separate staging Worker or staging environment; do not overwrite the production Worker.
2. Bind the Workers AI service.
3. Configure the staging Supabase URL and publishable key as environment configuration.
4. Add a least-privilege GitHub token as a secret only if Edit Sorce Draft PR execution is part of the test.
5. Verify the token can read repository content, create an isolated branch, write only allowlisted paths, and open Draft PRs. It must not have merge or deployment permissions.

### GitHub Actions

1. Run `.github/workflows/validate-vyro.yml` on the feature branch.
2. Require unit tests, Worker syntax validation, Deno type-checking, and Vite build to pass.
3. For Android, set repository secrets `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable/anon key only, never `service_role`). Optional `GIPHY_API_KEY_ANDROID` controls GIF search.
4. Run `.github/workflows/build-apk.yml` manually from the feature branch or let a relevant source change trigger it. It uses `npm install` because this repository currently has no lockfile. It produces a debug APK and logs its byte size and SHA-256; it does not sign a release APK.
5. Keep the Pages artifact as a short-lived preview artifact; do not publish it as production.

## Acceptance checks

- SI: deterministic arithmetic, algebra, document retrieval, code checks, and safe tool-plan routing.
- Vyro AI: authentication, model eligibility, quota enforcement, conversation history, and online/offline UI fallback.
- AI Support: ordinary-user support flow, ticket creation, and owner inbox visibility.
- Live Kod: owner-only repository report; task proposals remain awaiting owner approval.
- Edit Sorce: owner approval, atomic job claim, allowlisted edits, failure status, and Draft PR creation; no merge or deployment.
- Permissions: ordinary users are denied private agent conversations; operators receive only explicitly granted agent permissions.
- Data isolation: staging tests must not read or write production user records.

## Current staging blockers

- A paid Supabase development branch is intentionally out of scope until the user provisions separate SI and VYRO servers.
- Production Edge Functions are older than the feature-branch source. They must not be updated during this development phase.
- The Cloudflare Worker staging environment and its GitHub secret are not configured.
- An initial APK run failed at `npm ci` because no package lock exists; the workflow was corrected to `npm install`. The retry must still be checked.
- The APK workflow's required GitHub Actions secrets cannot be inspected through repository source; confirm them in Settings → Secrets and variables → Actions before triggering the build.
- Supabase read-only inspection on 2026-12-28 confirmed RLS is enabled on the agent conversations, messages, jobs, operators, AI preferences/model catalog, and support-ticket tables. This is not a substitute for cross-account policy tests.
- Security advisor still reports leaked-password protection disabled. Performance advisor reports seven unindexed foreign keys, five RLS initplan notices, and multiple permissive-policy notices. Do not modify production to clear these notices.

## Stage 3 — five-agent acceptance

See `docs/VYRO_AGENT_ACCEPTANCE_MATRIX_FA.md` for the acceptance matrix. CI currently verifies unit tests, Worker syntax, Deno types, and web build. Live two-account, ticket, GitHub Draft PR, and concurrent-user integration checks remain pending until isolated test credentials and a separate environment exist.

## Stage 4 — Android package pipeline

The Android workflow can build a debug APK from the feature branch and upload it as a short-lived artifact. It now reads the backend URL and publishable key from GitHub Actions secrets instead of hardcoding the production Worker URL. The workflow fails early when required backend secrets are missing and reports APK size plus SHA-256 after a successful build. This is a build pipeline, not proof of a tested APK or a production release.

The chat cache now uses a per-user local key and merges cached messages with the latest remote messages, reducing cross-account cache exposure and preserving locally cached history when synchronization is unavailable. Actual offline behavior still requires device testing.

## Rollout gate

Production migration, Edge Function replacement, Worker deployment, PR merge, and Android release are separate approval gates. Passing CI or staging does not authorize any of them automatically.
